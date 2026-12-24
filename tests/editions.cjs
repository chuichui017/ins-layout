#!/usr/bin/env node
'use strict';
// Node 18+ · node work/edition-tests.cjs <skill-directory> · offline
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const skill = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(__dirname, '..');
const cli = path.join(skill, 'scripts', 'layout.cjs');
const designs = [
  [1, 'daisy'], [22, 'spark'], [26, 'ivory'], [296, 'charm'],
  [297, 'bow'], [298, 'player'], [299, 'mail'], [300, 'leaf']
];
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'ins-layout-editions-'));

function run(folder, args, reject = false) {
  const dir = path.join(temp, folder);
  const child = spawnSync(process.execPath, [cli, 'render', '--out', dir, ...args],
    { cwd: temp, encoding: 'utf8', timeout: 30000 });
  if (child.error) throw child.error;
  assert.equal(child.signal, null, folder);
  if (reject) {
    assert.notEqual(child.status, 0, 'Unsupported design accepted --edition');
    assert.ok(!fs.existsSync(dir) || !fs.readdirSync(dir).some(name => name.endsWith('.svg')),
      'Unsupported edition unexpectedly rendered');
  } else {
    assert.equal(child.status, 0, child.stderr || child.stdout);
  }
  return dir;
}

function readPage(dir, index) {
  const stem = path.join(dir, 'page-' + String(index + 1).padStart(3, '0'));
  return { svg: fs.readFileSync(stem + '.svg', 'utf8'), meta: JSON.parse(fs.readFileSync(stem + '.json', 'utf8')) };
}

function checkArt(svg, name, id) {
  const label = 'Edition ' + id + ' · ' + name;
  const asset = fs.readFileSync(path.join(skill, 'assets', 'editions', name + '.png'));
  assert.ok(svg.includes('data-art="' + name + '"'), label + ' missing marker');
  const images = [...svg.matchAll(/<image\b[^>]*>/g)].map(m => m[0]);
  const tagged = images.filter(image => image.includes('data-art="' + name + '"'));
  const matches = (tagged.length ? tagged : images).some(image => {
    const data = image.match(/\bhref="data:image\/png;base64,([^"]+)"/);
    return data && Buffer.from(data[1], 'base64').equals(asset);
  });
  assert.ok(matches, label + ' does not embed the original PNG bytes');
}

try {
  const demo = ['--demo', '--id', designs.map(([id]) => id).join(',')];
  const editions = run('editions', ['--edition', ...demo]);
  const standard = run('standard', demo);
  for (const [index, [id, name]] of designs.entries()) {
    const { svg, meta } = readPage(editions, index);
    const ordinary = readPage(standard, index);
    assert.equal(meta.id, id);
    assert.equal(ordinary.meta.id, id);
    checkArt(svg, name, id);
    assert.ok(!ordinary.svg.includes('data-art='), 'Edition leaked into ordinary template ' + id);
    assert.equal((ordinary.svg.match(/<image\b/g) || []).length, 1, 'Unexpected bitmap in ordinary template ' + id);
    if (id === 22) assert.deepEqual([meta.title, meta.sub], ['Sunday', 'stroll']);
  }

  const foreground = [[[.40, .18], [.55, .17], [.61, .29], [.58, .46], [.40, .47]]];
  const config = path.join(temp, 'portrait.json');
  fs.writeFileSync(config, JSON.stringify({ pages: [{
    id: 22, edition: true, foreground, touch: [.34, .42],
    photos: [{ path: path.join(skill, 'assets', 'look-1.jpg'), face: [.50, .30, .16, .12] }]
  }] }));
  const portrait = readPage(run('masked', ['--config', config]), 0);
  checkArt(portrait.svg, 'spark', 22);
  assert.ok(portrait.svg.includes('data-layer="subject"'), 'Foreground missing from JSON edition');
  assert.deepEqual([portrait.meta.title, portrait.meta.sub], ['Sunday', 'stroll']);
  run('denied', ['--edition', '--id', '18', '--demo'], true);
  const photos=[path.join(skill,'assets','look-1.jpg')];
  const image=path.join(temp,'overlay.png');
  fs.writeFileSync(image,Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFAAH/4zJ5GQAAAABJRU5ErkJggg==','base64'));
  const free={id:'custom',photos,foreground,layers:[
    {kind:'png',file:'overlay.png',at:[.49,.2,.4,-8],plane:'back'},
    {kind:'text',value:'city & sky',at:[.6,.8,.03,-6],font:'mono'},
    {kind:'path',d:'M0 0 Q-10 12 19 3',at:[.12,.24,1,4]}
  ]};
  fs.writeFileSync(config,JSON.stringify({pages:[{id:214,photos},free,{id:296,photos,edition:true},{id:296,photos}]}));
  const batch=run('mixed',['--config',config]);
  const custom=readPage(batch,1);
  assert.match(custom.svg,/data-art="custom"[\s\S]*data-layer="subject"[\s\S]*city &amp; sky/);
  assert(!custom.svg.includes('overlay.png'));
  assert(!custom.svg.includes('data-art="charm"'));
  checkArt(readPage(batch,2).svg,'charm',296);
  for(const i of [0,3])assert(!readPage(batch,i).svg.includes('data-art='));
  run('bad-mix',['--config',config,'--only','2','--edition'],true);
  fs.writeFileSync(config,JSON.stringify({pages:[{...free,layers:[{kind:'path',at:[.2,.5,1,0],d:'M0 0"/><script/>'}]}]}));
  run('bad-path',['--config',config],true);
  console.log('PASS · ordinary, custom and case layouts stay separate on mixed pages');
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}
console.log('PASS · 8 original PNG assets · standard layouts isolated · JSON foreground · edition defaults · unsupported ID rejected');
