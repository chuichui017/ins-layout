#!/usr/bin/env node
'use strict';
// Node 18+ · node tests/mix.cjs [path/to/ins-layout]
const assert=require('node:assert/strict'), fs=require('node:fs'), os=require('node:os'), path=require('node:path');
const {spawnSync}=require('node:child_process');
const root=process.argv[2]?path.resolve(process.argv[2]):path.resolve(__dirname,'..');
const {templates,chooseMix,isFullBleed}=require(path.join(root,'scripts/engine.cjs'));
const styles=new Set(), ids=new Map(), audioAt=new Set(), bigCounts=new Set();
const groups=['portrait,portrait,portrait,portrait','portrait,still,general,portrait','still,still,still,still','general,general,general,general','still,general,portrait,still'];
function check(input,pages){
  assert.equal(pages.length,input.length);
  assert.equal(new Set(pages.map(p=>p.family)).size,pages.length);
  assert.equal(new Set(pages.map(p=>p.id)).size,pages.length);
  const audio=pages.filter(p=>p.family==='headphones'),big=pages.filter(p=>p.family==='headline');
  if(pages.length===4)assert.equal(audio.length,Number(input.some(p=>p.kind==='portrait')));
  assert.ok(big.length<=1);
  if(input.every(p=>p.kind==='portrait')&&input.length===4){
    audioAt.add(pages.indexOf(audio[0]));bigCounts.add(big.length);
  }
  pages.forEach(({id,family},i)=>{
    if(family==='headphones')assert.equal(input[i].kind,'portrait');
    const t=templates[id-1];
    assert.ok(isFullBleed(t)&&t.count===1);
    if(ids.has(id))assert.equal(ids.get(id),family);
    if([90,223,227].includes(id))assert.equal(family,'note');
    ids.set(id,family);styles.add(family);
  });
}
for(const group of groups){
  const input=group.split(',').map(kind=>({kind}));
  const onlyOne=input.filter(f=>f.kind==='portrait').length===1;
  for(let seed=0;seed<1000;seed++){
    const first=chooseMix(input,{seed}), next=chooseMix(input,{seed,previous:first});
    assert.deepEqual(first,chooseMix(input,{seed}));
    check(input,first);check(input,next);
    next.forEach((p,i)=>{
      assert.ok(!first.some(q=>q.id===p.id));
      if(!(onlyOne&&p.family==='headphones'))assert.notEqual(p.family,first[i].family);
    });
    if(seed<4)for(let n=1;n<=3;n++)check(input.slice(0,n),chooseMix(input.slice(0,n),{seed}));
  }
}
assert.equal(audioAt.size,4);assert.equal(bigCounts.size,2);assert.equal(styles.size,8);
assert.throws(()=>chooseMix([{kind:'unknown'}]));
const d=fs.mkdtempSync(path.join(os.tmpdir(),'ins-layout-mix-'));
const photos=[1,3,4,5].map(n=>path.join(root,'assets','look-'+n+'.jpg'));
function run(args,fails=false){
  const r=spawnSync(process.execPath,[path.join(root,'scripts/layout.cjs'),...args],{cwd:d,encoding:'utf8',timeout:30000});
  if(r.error)throw r.error;
  assert.equal(r.signal,null);
  assert.equal(r.status===0,!fails,r.stderr);
  return r.stdout;
}
function read(dir){
  const folder=path.join(d,dir);
  return fs.readdirSync(folder).filter(x=>x.endsWith('.json')).sort().map(f=>JSON.parse(fs.readFileSync(path.join(folder,f),'utf8')));
}
try {
  const opts=['--seed','37','--kind',groups[1],...photos];
  const plan=JSON.parse(run(['mix',...opts]));
  fs.writeFileSync(path.join(d,'plan.json'),JSON.stringify(plan));
  run(['render','--out','first',...opts]);
  const pages=read('first');
  assert.deepEqual(pages.map(p=>p.id),plan.pages.map(p=>p.id));
  check(groups[1].split(',').map(kind=>({kind})),pages);
  pages.forEach((p,i)=>{
    assert.equal(p.photos.length,1);assert.equal(p.photos[0].path,photos[i]);assert.equal(p.ratio,'original');
    const svg=fs.readFileSync(path.join(d,'first','page-00'+(i+1)+'.svg'),'utf8');
    assert.ok(svg.includes(fs.readFileSync(photos[i]).toString('base64')));
    assert.ok(svg.includes('width="'+p.photos[0].w+'"')&&svg.includes('height="'+p.photos[0].h+'"'));
  });
  const again=ref=>JSON.parse(run(['mix','--previous',ref,...opts])).pages;
  const second=again('first');
  assert.deepEqual(second,again('plan.json'));assert.deepEqual(second,again('.'));
  second.forEach((p,i)=>assert.notEqual(p.family,pages[i].family));
  run(['render','--id','4','--out','same',...photos]);
  assert.deepEqual(read('same').map(p=>p.id),[4,4,4,4]);
  run(['render','--id','147','--out','reject',...photos],true);
  run(['render','--id','147','--out','creative','--creative',...photos]);
  assert.deepEqual(read('creative').map(p=>p.photos.length),[4]);
  run(['mix','--kind','still,portrait',...photos],true);
  console.log('PASS: 5000 four-photo batches + rerolls, '+ids.size+' templates in 8 families, original photo/order, explicit style and collage.');
} finally {fs.rmSync(d,{recursive:true,force:true})}
