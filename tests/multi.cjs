'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'ins-multi-'));
const pics=[1,3,4,5].map(n=>path.join(root,'assets','look-'+n+'.jpg'));
const [a,b,c,d]=pics;
const run=(args,ok=true)=>{
  const r=spawnSync(process.execPath,[path.join(root,'scripts','layout.cjs'),...args],{encoding:'utf8'});
  if(ok)assert.equal(r.status,0,r.stderr);
  else assert.notEqual(r.status,0);
  return r.stdout;
};
const read=f=>fs.readFileSync(path.join(tmp,f),'utf8');
const config=(pages,cmd,dir,ok=true)=>{
 const file=path.join(tmp,'config.json');
 fs.writeFileSync(file,JSON.stringify({pages}));
 run([cmd,'--config',file,'--out',path.join(tmp,dir)],ok);
};
try {
 const pick=JSON.parse(run(['mix','--prefer','doodle,note,headphones,auto',...pics]));
 assert.deepEqual(pick.pages.slice(0,3).map(p=>p.family),['doodle','note','headphones']);
 const multi={id:'free',creative:true,photos:[{path:a,role:'只借颜色',reference:true},b,c,d,a],frame:3,
  direction:'按图三的比例，图二和图四上下各半，避免贴纸，不放标题。'};
 config([multi,{...multi,photos:[c,d],frame:1,direction:'两张并列，无主次，铺满。'}],'prepare','req');
 const req=JSON.parse(read('req/page-001.seedream.json'));
 assert.equal(req.request.watermark,false);
 assert.deepEqual(req.image_order,[a,b,c,d,a]);
 assert(req.request.prompt.includes(multi.direction));
 assert.match(req.request.prompt,/仅作参考.*只借颜色/);
 for(const n of ['001','002']){
   const prompt=JSON.parse(read('req/page-'+n+'.seedream.json')).request.prompt;
   assert.doesNotMatch(prompt,/第一张为主图|仅印下列|指定色|指定标题|必须拼贴/);
 }
 const badge={kind:'cutout',source:2,box:[.1,.3,.27,.37],outline:[[.2,.3],[.3,.2],[.75,.85],[.19,.6]],angle:-9};
 const page={id:'compose',creative:true,photos:[{path:a,reference:true},b,c],frame:3,
  layers:[{kind:'photo',source:3,box:[0,0,1,1]},badge,{...badge,box:[.5,.4,.2,.2]},{kind:'text',text:'<3 & Vlog',x:.5,y:.5}]};
 const dual={id:'compose',creative:true,photos:[d,b],layers:[{kind:'photo',source:1,box:[0,0,1,.5]},{kind:'photo',source:2,box:[0,.5,1,.5]}]};
 config([page,dual,{id:22,photos:[a]},{id:'grid',creative:true,title:'我的 Vlog',photos:pics}],'render','mix');
 const first=read('mix/page-001.svg');
 assert.equal((first.match(/data-source="2"/g)||[]).length,2);
 assert(!first.includes(fs.readFileSync(a).toString('base64')));
 assert(first.includes('&lt;3 &amp; Vlog')&&first.includes('<polygon'));
 assert.deepEqual([...read('mix/page-002.svg').matchAll(/data-source="(\d+)"/g)].map(m=>m[1]),['1','2']);
 assert(!read('mix/page-002.svg').includes('<polygon'));
 const grid=read('mix/page-004.svg');
 assert.equal(grid.split('<image ').length-1,4);
 assert(grid.includes('我的 Vlog')&&grid.includes('width="1800" height="2400"'));
 config([{...page,layers:[{...badge,source:1}]}],'render','invalid',false);
 config([{...page,layers:[{...badge,outline:[[1,2]]}]}],'render','invalid',false);
 config([{id:'grid',creative:true,photos:[a,b]}],'render','invalid',false);
 config([multi],'render','invalid',false);
 console.log('PASS: preferred families, open-ended briefs, reference-only, variable input counts, split pages, outline stickers, grid, invalid input');
}finally{fs.rmSync(tmp,{recursive:true,force:true})}
