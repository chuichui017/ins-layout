#!/usr/bin/env node
// Package a local, portable proof of the pages for inspection and document export.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const dir=path.resolve(process.argv[2]||'.');
const files=fs.readdirSync(dir).filter(s=>/^page-\d+\.svg$/.test(s)).sort((a,b)=>a.localeCompare(b,'en',{numeric:true}));
if(!files.length)throw Error('用 node proof.cjs 排版输出目录。目录里需要有 page-001.svg 等文件。');
const frames=files.map(file=>{
 const src=fs.readFileSync(path.join(dir,file),'utf8');
 const label=src.match(/aria-label="([^"]+)"/)?.[1]||'';
 const safe=label.replace(/[^a-zA-Z0-9\u4e00-\u9fa5 -]/g,'');
 return `<section><img alt="${safe}" src="data:image/svg+xml;base64,${Buffer.from(src).toString('base64')}"><p>${file.slice(5,-4)}　${safe}</p><button>保存 PNG</button><button>保存 SVG</button></section>`;
});
const html=`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>INS 排版预览</title>
<style>body{background:#f7f6f0;color:#191b17;font:15px Helvetica,Arial,sans-serif;margin:4vw}h1{font:italic bold 30px Georgia;color:#cb3a27}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,335px),1fr));gap:28px 16px}section{max-width:620px}img{display:block;max-width:100%;max-height:78vh}button{font:inherit;border:1px solid #27281e;border-radius:40px;background:none;margin-right:10px;padding:9px 17px;cursor:pointer}button:first-of-type{background:#191b17;color:white}footer{margin-top:36px;font-size:12px}</style>
<h1>Photo Club　/　${frames.length}</h1><main>${frames.join('')}</main><footer>源文件包含原图。对外发布建议选 PNG。</footer>
<script>
const save=(url,n)=>{const a=document.createElement('a');a.href=url;a.download=n;document.body.append(a);a.click();a.remove()};
document.querySelectorAll('section').forEach(s=>{
 const im=s.querySelector('img'),[png,svg]=s.querySelectorAll('button'),name=s.querySelector('p').textContent.trim();
 svg.onclick=()=>save(im.src,name+'.svg');
 png.onclick=async()=>{
 try{await im.decode();const c=document.createElement('canvas');c.width=im.naturalWidth;c.height=im.naturalHeight;
 c.getContext('2d').drawImage(im,0,0);const b=await new Promise(resolve=>c.toBlob(resolve,'image/png'));const u=URL.createObjectURL(b);save(u,name+'.png');setTimeout(()=>URL.revokeObjectURL(u),15000)}
 catch{png.textContent='暂时无法保存 PNG'}
 };
});
</script></html>`;
let i=1,dest;
do {dest=path.join(dir,'preview'+(i===1?'':'-'+i)+'.html');i++}while(fs.existsSync(dest));
fs.writeFileSync(dest,html,{flag:'wx',mode:0o600});console.log(dest);

