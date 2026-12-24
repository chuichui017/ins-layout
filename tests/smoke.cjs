#!/usr/bin/env node
'use strict';
// Node 18+ · node tests/smoke.cjs [path/to/ins-layout] · offline, no personal photos.
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const skill = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(__dirname, '..');
const cli = path.join(skill, 'scripts/layout.cjs');
const { templates, isFullBleed, canvasH, layout, interactionBriefs } = require(path.join(skill, 'scripts/engine.cjs'));

// Two distinct, fixed 1x1 PNG fixtures. Check byte-for-byte embedding, not just filenames.
const pixels = [
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNgYAAAAAMAASsJTYQAAAAASUVORK5CYII='
];
const photo = (w, h) => ({ w, h, face: [.54, .26, .16, .14], src: 'test-input.png' });
const samples = [photo(960, 1280), photo(1440, 2560), photo(1001, 1513)];
const defaults = templates.filter(t => isFullBleed(t));
const creative = templates.filter(t => !isFullBleed(t));
assert.ok(defaults.some(t => t.id === 22), '22 must be available by default');
assert.ok(creative.some(t => t.id === 31), '31 must require creative mode');

function attr(tag, name) {
  const found = tag?.match(new RegExp('\\s' + name + '="([^"]*)"'));
  assert.ok(found, 'Missing SVG attribute ' + name + ' in ' + tag);
  return found[1];
}

function checkFull(svg, p, label, masked = false) {
  const root = svg.match(/<svg\b[^>]*>/)?.[0];
  assert.deepEqual([+attr(root, 'width'), +attr(root, 'height')], [p.w, p.h], label);
  const [x, y, w, h] = attr(root, 'viewBox').trim().split(/[ ,]+/).map(Number);
  assert.deepEqual([x, y, h], [0, 0, canvasH('original', p)], label);
  assert.ok(w > 0 && Math.abs(h - w * p.h / p.w) <= 1, label + ' changed aspect ratio');
  assert.doesNotMatch(svg, /NaN|Infinity|undefined/, label);
  assert.equal((svg.match(/<image\b/g) || []).length, 1, label + ' extra image');
  assert.ok(svg.includes('href="' + p.src + '"'), label + ' changed image source');
  // A single embedded bitmap can still appear in multiple frames via SVG <use>.
  const photoId = attr(svg.match(/<image\b[^>]*>/)?.[0], 'id');
  const uses = [...svg.matchAll(/<use\b[^>]*>/g)].map(m => m[0]).filter(use => attr(use, 'xlink:href') === '#' + photoId);
  assert.equal(uses.length, masked ? 2 : 1, label + ' unexpected photo copies');
  for (const use of uses) {
    assert.equal(use, uses[0], label + ' shifted foreground');
    const transform = attr(use, 'transform').match(/^translate\((\S+) (\S+)\) scale\((\S+)\)$/);
    assert.ok(transform, label + ' invalid photo transform');
    const [, dx, dy, scale] = transform.map(Number);
    assert.ok(Math.abs(dx) <= 1 && Math.abs(dy) <= 1 &&
      Math.abs(scale * p.w - w) <= 1 && Math.abs(scale * p.h - h) <= 1, label + ' cropped photo');
  }
  const clip = svg.match(/<clipPath\b[^>]*>\s*(<rect\b[^>]*>)/)?.[1];
  assert.deepEqual(['x', 'y', 'width', 'height'].map(name => +attr(clip, name)), [0, 0, w, h], label);
  if (masked) {
    assert.match(svg, /<clipPath\b[^>]*>\s*<polygon\b/, label);
    assert.match(svg, /data-layer="behind"[\s\S]*data-layer="subject"[\s\S]*<use\b[\s\S]*data-layer="front"/, label);
  }
}

assert.equal(templates.length, 300);
assert.equal(new Set(templates.map(t=>t.name)).size, 300);
assert.equal(defaults.length,169);
const ids=JSON.parse(fs.readFileSync(path.join(skill,'references','sources.json'),'utf8'));
assert.equal(ids.length,113);
assert.ok(ids.every(x=>x.ids.length && x.ids.every(i=>templates[i-1].id===i)));
for(const t of templates){
 const files=Array.from({length:t.count},(_,i)=>({...samples[0],src:'photo'+i+'.png'}));
 const svg=layout(t,files,{creative:!isFullBleed(t)});
 assert.equal((svg.match(/<image\b/g)||[]).length,t.count,'photo count ' +t.id);
 assert.doesNotMatch(svg,/NaN|Infinity|undefined/);
}
for (const t of defaults) {
  assert.equal(t.count, 1, 'Template ' + t.id + ' should take one photo');
  for (const p of samples) {
    const label = 'Template ' + t.id + ' at ' + p.w + 'x' + p.h;
    assert.equal(canvasH(undefined, p), canvasH('original', p), label);
    checkFull(layout(t, [p]), p, label);
    checkFull(layout(t, [p], { ratio: 'original', creative: false }), p, label);
    if (interactionBriefs?.[t.id]) {
      const interaction = { interaction: true, touch: [.6, .34] };
      checkFull(layout(t, [p], interaction), p, label + ' interaction');
      const foreground = [[[.56, .3], [.64, .3], [.61, .39]]];
      checkFull(layout(t, [p], { ...interaction, foreground }), p, label + ' foreground', true);
    }
  }
}
for (const t of creative) {
  const inputs = Array.from({ length: t.count }, (_, i) => ({ ...samples[0], src: 'input-' + i + '.png' }));
  assert.throws(() => layout(t, inputs), 'Template ' + t.id + ' available without opt-in');
  assert.throws(() => layout(t, inputs, { creative: false }), 'Template ' + t.id + ' ignored creative=false');
  assert.match(layout(t, inputs, { creative: true }), /<svg\b/);
}

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'ins-layout-smoke-'));
function run(command, id, folder, args, allowFailure = false) {
  const out = path.join(temp, folder);
  const result = spawnSync(process.execPath, [cli, command, '--id', String(id), '--out', out, ...args],
    { cwd: temp, encoding: 'utf8', timeout: 20000 });
  if (result.error) throw result.error;
  assert.equal(result.signal, null);
  if (allowFailure) {
    assert.notEqual(result.status, 0, 'CLI silently allowed creative template ' + id);
    assert.match(result.stderr, /creative/i);
    assert.ok(!fs.existsSync(out) || !fs.readdirSync(out).some(name => name.endsWith('.svg')));
  } else assert.equal(result.status, 0, result.stderr || result.stdout);
  return out;
}
try {
  const files = ['z first.png', 'a second.png'];
  files.forEach((name, i) => fs.writeFileSync(path.join(temp, name), Buffer.from(pixels[i], 'base64')));
  const out = run('render', 22, 'batch', files);
  const pages = fs.readdirSync(out).filter(name => name.endsWith('.svg')).sort();
  assert.deepEqual(pages, ['page-001.svg', 'page-002.svg']);
  pages.forEach((name, i) => checkFull(fs.readFileSync(path.join(out, name), 'utf8'),
    { w: 1, h: 1, src: 'data:image/png;base64,' + pixels[i] }, name));
  run('render', 31, 'blocked', files, true);
  const duo=run('render',300,'dual',['--interaction','--touch','0.38,0.53','--touch2','0.57,0.52',files[0]]);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(duo,'page-001.json'))).touch2,[.57,.52]);
  const optIn = run('render', 31, 'opt-in', ['--creative', ...files]);
  const collage = fs.readFileSync(path.join(optIn, 'page-001.svg'), 'utf8');
  assert.ok(pixels.every(data => collage.includes(data)), 'Template 31 should include both inputs');
  const plan = run('prepare', 22, 'plan', [files[0]]);
  const prepared = JSON.parse(fs.readFileSync(path.join(plan, 'page-001.seedream.json'), 'utf8'));
  assert.equal(prepared.request.watermark, false, 'Seedream watermark must be explicitly false');
  const demo = path.join(skill, 'assets', 'look-3.jpg');
  const ref = path.join(skill, 'assets', 'look-5.jpg');
  const phone = run('prepare', 22, 'phone', ['--phone-reference', ref, demo]);
  const job = JSON.parse(fs.readFileSync(path.join(phone, 'page-001.seedream.json'), 'utf8'));
  assert.deepEqual(job.image_order,[demo,ref]);
  assert.equal(job.request.size,'1440x1920');
  assert.equal(job.request.watermark,false);
  assert.match(job.request.prompt,/仅作手机/);
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}
console.log('PASS · ' + defaults.length + ' full-bleed templates · ' + creative.length +
  ' opt-in templates · original size · input order · watermark=false');
