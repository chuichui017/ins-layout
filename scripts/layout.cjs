#!/usr/bin/env node
'use strict';
// No network, image encoders or dependencies. Original files are embedded byte for byte.
const fs = require('node:fs'), path = require('node:path');
const { layout, number, templates, ratios, isFullBleed, interactionBriefs, interactionPrompt } = require('./engine.cjs');
const help = `node layout.cjs list [--id 1,INS-008] [--json]
node layout.cjs render --id 22 --out DIR [--demo | photo1.jpg photo2.png photo3.webp]
node layout.cjs prepare --id 1 --out DIR photo.jpg
node layout.cjs render --config plan.json --out DIR [--only 2 --replace]
node layout.cjs render --out DIR --only 2 --id 8 --replace
可选 --ratio original|3:4|4:5|9:16 --face 中心X,中心Y,宽,高 --tilt -20 --title 主标题 --sub 副标题 --accent '#RRGGBB'
人物互动 --interaction [--touch 0.53,0.40]，坐标按成片宽高从左上角量起。运行 list --json 查看 touchable / maskable，300 可用 --touch2 指定第二个物件。
默认逐张单独排版，保留原比例和尺寸。相框、拼贴或副图需显式 --creative。脸框为正常显示方向的 0–1 相对值，命令行只指定首张。
计划示例 {"ratio":"original","pages":[{"id":1,"photos":[{"path":"a.jpg","face":[0.45,0.32,0.18,0.2]}]},{"id":31,"creative":true,"photos":["a.jpg","b.jpg"]}]}
计划中的图片相对 JSON 文件定位。页码从 1 开始，--only 可单独重做一页。已有输出须显式 --replace。
prepare 可用 --phone-reference phone.png 附加确认过的手机参考。只对手机入镜的页使用。prepare 仅写入提示词、参数及传图顺序，不会发送文件或调用生图服务。`;
const demo = [
  [1,[.455,.265,.16,.132]], [3,[.515,.275,.177,.142]],
  [4,[.48,.65,.49,.3]], [5,[.49,.33,.088,.074]]
].map(([id,face])=>({path:path.resolve(__dirname,'../assets/look-'+id+'.jpg'),face,tilt:({1:-23,3:-21})[id]||0}));
const check = (pass,msg) => { if(!pass) throw Error(msg); };
function args(argv) {
  const opts={files:[]};
  const flags = new Set(['demo','replace','json','help','interaction','creative']);
  const keys = new Set(['id','out','ratio','title','sub','accent','face','config','only','tilt','touch','touch2','phone-reference']);
  for(let i=0;i<argv.length;i++) {
    const v=argv[i];
    if(v==='--'){opts.files.push(...argv.slice(i+1));break;}
    if(!v.startsWith('--')){opts.files.push(v);continue;}
    const k=v.slice(2);
    check(flags.has(k)||keys.has(k),'未知选项 '+v);
    check(!Object.hasOwn(opts,k),'选项重复 '+v);
    if(flags.has(k)) opts[k]=true;
    else {
      check(i+1<argv.length&&!argv[i+1].startsWith('--'),'选项缺少值 '+v);
      opts[k]=argv[++i];
    }
  }
  return opts;
}
function template(value) {
  const tag=String(value).trim().replace(/^INS-/i,'');
  const t=/^\d+$/.test(tag)&&templates.find(v=>v.id===Number(tag));
  check(t,'不存在的版式编号 '+value+'，用 list 查看可用编号');
  return t;
}
// TIFF IFD0 orientation, shared by JPEG APP1, PNG eXIf and WebP EXIF.
function exif(b) {
  if(b.toString('latin1',0,6)==='Exif\0\0') b=b.subarray(6);
  const endian=b.toString('ascii',0,2);
  if(b.length<8||!['II','MM'].includes(endian)) return 1;
  const u16=i=>endian==='II'?b.readUInt16LE(i):b.readUInt16BE(i);
  const u32=i=>endian==='II'?b.readUInt32LE(i):b.readUInt32BE(i);
  const p=u32(4);
  if(u16(2)!==42||p+2>b.length) return 1;
  const end=Math.min(p+2+u16(p)*12,b.length);
  for(let i=p+2;i+12<=end;i+=12)
    if(u16(i)===274&&u16(i+2)===3&&u32(i+4)===1) return u16(i+8);
  return 1;
}
function dimensions(b,file) {
  let mime,w,h,orientation=1;
  const tag=i=>b.toString('latin1',i,i+4);
  if(b.length>=24&&b.toString('hex',0,8)==='89504e470d0a1a0a'&&tag(12)==='IHDR') {
    mime='image/png'; w=b.readUInt32BE(16); h=b.readUInt32BE(20);
    for(let p=8;p+12<=b.length;) {
      const end=p+8+b.readUInt32BE(p);
      if(end+4>b.length) break;
      if(tag(p+4)==='eXIf') orientation=exif(b.subarray(p+8,end));
      p=end+4;
    }
  } else if(b[0]===255&&b[1]===216) {
    mime='image/jpeg';
    for(let p=2;p+3<b.length;) {
      if(b[p++]!==255) break;
      while(b[p]===255) p++;
      const marker=b[p++];
      if(marker===218||marker===217||p+2>b.length) break;
      if(marker===1||(marker>=208&&marker<=216)) continue;
      const len=b.readUInt16BE(p);
      if(len<2||p+len>b.length) break;
      if(marker===225&&tag(p+2)==='Exif') orientation=exif(b.subarray(p+2,p+len));
      if(marker>=192&&marker<=207&&![196,200,204].includes(marker)&&len>=8) {
        h=b.readUInt16BE(p+3); w=b.readUInt16BE(p+5);
      }
      p+=len;
    }
  } else if(tag(0)==='RIFF'&&tag(8)==='WEBP') {
    mime='image/webp';
    for(let p=12;p+8<=b.length;) {
      const key=tag(p), len=b.readUInt32LE(p+4), start=p+8;
      if(start+len>b.length) break;
      if(key==='EXIF') orientation=exif(b.subarray(start,start+len));
      if(key==='VP8X'&&len>=10) {
        w=1+b.readUIntLE(start+4,3); h=1+b.readUIntLE(start+7,3);
      } else if(!w&&key==='VP8 '&&len>=10) {
        w=b.readUInt16LE(start+6)&0x3fff; h=b.readUInt16LE(start+8)&0x3fff;
      } else if(!w&&key==='VP8L'&&len>=5&&b[start]===47) {
        const v=b.readUInt32LE(start+1);
        w=1+(v&0x3fff); h=1+((v>>>14)&0x3fff);
      }
      p=start+len+(len&1);
    }
  }
  check(w&&h,'无法识别图片尺寸，请提供有效 JPG、PNG 或 WebP 文件 '+file);
  if(orientation>=5&&orientation<=8) [w,h]=[h,w];
  return {w,h,mime,orientation};
}
function faceBox(v) {
  if(typeof v==='string') v=v.split(',').map(x=>x.trim()===''?NaN:Number(x));
  check(Array.isArray(v)&&v.length===4&&v.every(x=>Number.isFinite(x)&&x>=0&&x<=1)&&v[2]>0&&v[3]>0,
    '脸框需填写相对值 中心X,中心Y,宽,高，宽和高必须为正');
  return v;
}
function normPoint(v) {
  check(Array.isArray(v)&&v.length===2&&v.every(n=>Number.isFinite(n)&&n>=0&&n<=1),'坐标要写为成片内的 [x,y]，每项 0 至 1');
  return v;
}
function scene(p,o,base) {
  const touch=o.touch===undefined?p.touch:o.touch.split(',').map(v=>v.trim()===''?NaN:Number(v));
  const touch2=o.touch2===undefined?p.touch2:o.touch2.split(',').map(v=>v.trim()===''?NaN:Number(v));
  if(touch2!=null){normPoint(touch2);check(template(p.id).id===300,'第二个互动点仅适用于 300');}
  const interaction=o.interaction??(o.touch!==undefined||o.touch2!==undefined?true:(p.interaction??(touch!=null||touch2!=null||!!p.foreground?.length)));
  check(typeof interaction==='boolean','interaction 应为布尔值');
  if(!interaction) return {};
  if(touch!=null) normPoint(touch);
  const direction=p.direction??'';
  check(typeof direction==='string','direction 应为本页的构图说明');
  const foreground=p.foreground??[];
  if(o.ratio && p.ratio && o.ratio!==p.ratio && (foreground.length||p.touch||p.touch2))throw Error('互动点和轮廓按成片定位。切换比例时，请在计划里同步更新 ratio、touch 和 foreground');
  check(Array.isArray(foreground)&&foreground.every(poly=>Array.isArray(poly)&&poly.length>=3&&poly.every(normPoint)),'foreground 应为由至少 3 个点组成的多边形列表');
  let sticker;
  if(p.sticker!=null){
    check(typeof p.sticker==='string' && p.sticker.trim(),'请填写透明贴纸的 PNG 文件名');
    const file=path.resolve(base,p.sticker);
    check(fs.statSync(file).isFile(),'贴纸应为 PNG 文件');
    const d=dimensions(fs.readFileSync(file),file);
    check(d.mime==='image/png','贴纸应为 PNG 文件');
    sticker=file;
  }
  return {interaction,touch,touch2,direction,foreground,sticker};
}
function readJson(file) {return JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''));}
const stem=i=>'page-'+String(i).padStart(3,'0');
const json=obj=>JSON.stringify(obj,null,2)+'\n';
function plan(o,dir) {
  const only=o.only===undefined?null:Number(o.only);
  check(only===null||(Number.isSafeInteger(only)&&only>0),'--only 应为正整数页码');
  check(!(o.demo&&o.files.length),'示例照片和个人照片不能混用');
  let pages, base=process.cwd();
  if(o.config) {
    check(!o.id&&!o.files.length&&!o.demo,'--config 与 --id、--demo、命令行照片不能同时使用');
    const doc=readJson(o.config);
    base=path.dirname(path.resolve(o.config));
    check(Array.isArray(doc?.pages)&&doc.pages.length,'计划缺少 pages 数组');
    check(only===null||only<=doc.pages.length,'--only 页码超出计划');
    pages=doc.pages.map((p,i)=>({...doc,...p,idx:i+1})).filter(p=>!only||p.idx===only);
  } else {
    check(o.id,'请用 --id 指定版式，或用 --config 指定计划');
    const ids=o.id.split(',');
    check(!only||ids.length===1,'--only 只允许一个版式编号');
    let photos=o.demo?demo:o.files,ratio,prev={};
    if(!photos.length&&only) {
      const old=readJson(path.join(dir,stem(only)+'.json'));
      photos=old.photos; ratio=old.ratio;
      if(old.interaction && (!o.ratio || o.ratio===ratio)){
        if(template(ids[0]).id===old.id)prev=old;
        else if(interactionBriefs[template(ids[0]).id])prev={interaction:true,touch:old.touch,foreground:old.foreground};
      }
    }
    if(!o.demo && photos.length>1 && ids.every(id=>isFullBleed(template(id)))){
      check(!only,'一次重做一页只接收一张原片');
      check(ids.length===1||ids.length===photos.length,'请提供一个满版编号或给每张照片指定一个编号');
      pages=photos.map((file,i)=>({id:ids.length===1?ids[0]:ids[i],idx:i+1,photos:[file],ratio}));
    }else{
      pages=ids.map((id,i)=>({...prev,id,idx:only||i+1,photos:o.demo?photos.slice(0,template(id).count):photos,ratio}));
    }
  }
  const info=new Map();
  return pages.map(p=>{
    const t=template(p.id), idx=p.idx;
    const ratio=o.ratio??p.ratio??'original', accent=o.accent??p.accent??t.accent;
    const title=o.title??p.title??t.a, sub=o.sub??p.sub??t.b;
    check(typeof ratio==='string'&&(ratio==='original'||Object.hasOwn(ratios,ratio)),'比例限原比例、3:4、4:5 或 9:16');
    check(typeof accent==='string'&&/^#[0-9a-f]{6}$/i.test(accent),'强调色应为 #RRGGBB');
    check(typeof title==='string'&&typeof sub==='string','标题和副题请用字符串');
    const label='第 '+idx+' 页 '+number(t.id);
    const creative=!isFullBleed(t);
    check(!creative || o.creative===true || p.creative===true,label+' 包含拼贴、相框或副图。请明确选择 --creative 或 creative:true，否则使用满版编号 022');
    check(Array.isArray(p.photos)&&p.photos.length===t.count,label+' 需要 '+t.count+' 张照片，实际 '+(p.photos?.length||0)+' 张');
    const photos=p.photos.slice(0,t.count).map((item,i)=>{
      const entry=typeof item==='string'?{path:item}:item;
      check(typeof entry?.path==='string'&&entry.path.trim(),label+' 第 '+(i+1)+' 张照片缺少路径');
      const file=path.resolve(base,entry.path);
      if(!info.has(file)) {
        check(fs.statSync(file).isFile(),'需要照片文件 '+file);
        info.set(file,dimensions(fs.readFileSync(file),file));
      }
      const face=(i===0?(o.face??p.face):null)??entry.face;
      const tilt=Number((i===0?(o.tilt??p.tilt):null)??entry.tilt??0);
      check(Number.isFinite(tilt)&&Math.abs(tilt)<=45,'耳机倾斜角度须在 -45 到 45 之间');
      return {path:file,tilt,...info.get(file),face:face==null?undefined:faceBox(face)};
    });
    let phoneReference;
    if(p.phoneReference||o['phone-reference']){
      phoneReference=o['phone-reference']?path.resolve(o['phone-reference']):path.resolve(base,p.phoneReference);
      dimensions(fs.readFileSync(phoneReference),phoneReference);
    }
    return {page:idx,phoneReference,creative,id:t.id,code:number(t.id),name:t.name,ratio,accent,title,sub,photos,...scene(p,o,base)};
  });
}
function prepare(p) {
  const {w,h}=p.photos[0];
  const gcd=(a,b)=>b?gcd(b,a%b):a;
  const d=gcd(w,h),x=w/d,y=h/d;
  const minScale=Math.ceil(Math.sqrt(921600/(x*y)));
  const maxScale=Math.floor(Math.sqrt(8294400/(x*y)));
  const k=Math.max(minScale,Math.min(maxScale,d));
  if(p.ratio==='original')check(k<=maxScale && x<=16*y && y<=16*x,'原比例无法匹配 Seedream 的像素或宽高限制，保留原图排版，先说明限制再确认是否调整');
  const size=p.ratio==='original'?(x*k)+'x'+(y*k):{'3:4':'1728x2304','4:5':'1792x2240','9:16':'1440x2560'}[p.ratio];
  const prompt=[
    p.creative?'按用户明确选定的创意版式使用 '+p.photos.length+' 张照片，第一张为主图。':
      '仅把图一做成一张满版照片，'+(p.ratio==='original'?'原画幅 '+w+'×'+h+'、原构图，不裁剪不扩图。':'按指定 '+p.ratio+' 等比裁切。')+
      '从边到边保持一张照片，所有排版只在照片内。禁止边框、侧栏、版外说明、色卡、拼贴、小窗副图、重现人物。后续参考只用于保持细节一致。',
    '保留照片中原有人物的面部特征、姿态、穿着、环境和光影。真实摄影，保留脸部、身体和手背自然纹理及指节褶皱，不磨皮、不美颜。手机入镜时严格匹配确认的手机原图和壳、机身颜色、轮廓、镜头数量与排列。仅调整版面及装饰，避开五官，不添加食物拼贴、无关人物、水印或署名。',
    p.phoneReference?'第 '+(p.photos.length+1)+' 张仅作手机外观参考，严守同一部手机、同一外壳，照原图复现颜色、轮廓、相机模组、镜头数量和镜像排列。参考图的衣服和场景不得引入，不在版面上展示参考图。':'',
    p.interaction&&interactionBriefs[p.id]?'版式主题为'+p.name+'。':template(p.id).rule,
    interactionPrompt(p),
    '使用指定强调色 '+p.accent+'。仅印下列两段文字，每段只出现一次，空字段留空，逐词核对。按钮或贴纸已使用的字句不再单独排一遍。主标题 '+JSON.stringify(p.title)+'，副标题 '+JSON.stringify(p.sub)+'。'
  ].filter(Boolean).join('\n');
  return {page:p.page,code:p.code,image_order:[...p.photos.map(x=>x.path),...(p.phoneReference?[p.phoneReference]:[])],
    request:{model:'seedream-5.5',prompt,size,output_format:'png',response_format:'url',watermark:false},
    note:'尚未提交。按 image_order 顺序将原图转为 Data URI 或可访问 URL 数组，填入 request.image 后，使用 seedream_generate 并通过 seedream_get_job 查询结果。'};
}
function render(p) {
  check(!p.interaction||Object.hasOwn(interactionBriefs,p.id)||template(p.id).touchable||template(p.id).maskable,'该款不支持互动。可用 list --json 查看各款的 touchable、maskable 字段。' );
  const tpl=template(p.id);
  check(!p.touch||tpl.touchable,'该版式不支持落点');
  check(!p.foreground?.length||tpl.maskable,'该版式不支持前景轮廓');
  const photos=p.photos.map(f=>({...f,src:'data:'+f.mime+';base64,'+fs.readFileSync(f.path).toString('base64')}));
  let sticker;
  if(p.sticker){
    const bytes=fs.readFileSync(p.sticker);
    sticker={...dimensions(bytes,p.sticker),href:'data:image/png;base64,'+bytes.toString('base64')};
  }
  return layout(template(p.id),photos,{creative:p.creative,ratio:p.ratio,a:p.title,b:p.sub,accent:p.accent,interaction:p.interaction,touch:p.touch,touch2:p.touch2,foreground:p.foreground,sticker});
}
function main([cmd,...rest]) {
  if(!cmd||cmd==='--help'||cmd==='help'||rest.includes('--help')) return console.log(help);
  check(['list','render','prepare'].includes(cmd),'支持 list、render 和 prepare');
  const o=args(rest);
  if(cmd==='list') {
    const rows=(o.id?o.id.split(',').map(template):templates).map(t=>({...t,fullBleed:isFullBleed(t),interaction:interactionBriefs[t.id]}));
    return console.log(o.json?json(rows):rows.map(t=>[number(t.id),t.category,t.name,t.count+' 张',t.fullBleed?'单张满版':'创意版式',t.fit].join('\t')).join('\n'));
  }
  check(cmd==='prepare'||!o['phone-reference'],'手机换机需用 prepare 生成请求草稿并交给 Seedream，render 只做文档排版');
  check(o.out,'请用 --out 指定输出目录');
  const dir=path.resolve(o.out), pages=plan(o,dir), files=[];
  fs.mkdirSync(dir,{recursive:true});
  for(const p of pages) {
    const name=path.join(dir,stem(p.page));
    if(cmd==='prepare') files.push([name+'.seedream.json',()=>json(prepare(p))]);
    else files.push([name+'.svg',()=>render(p)],[name+'.json',()=>json(p)]);
  }
  const inputs=pages.flatMap(p=>[...p.photos.map(f=>f.path),...(p.sticker?[p.sticker]:[]),...(p.phoneReference?[p.phoneReference]:[])]);
  if(o.config) inputs.push(path.resolve(o.config));
  const sources=new Set(inputs.map(f=>fs.realpathSync(f)));
  for(const [file] of files) {
    const existing=fs.lstatSync(file,{throwIfNoEntry:false});
    if(existing) {
      check(existing.isFile()&&!sources.has(fs.realpathSync(file)),'拒绝覆盖输入文件、目录或链接 '+file);
      check(o.replace,'文件已存在，请更换输出目录或显式指定 --replace '+file);
    }
  }
  // Stage first. Use exclusive hard links for new files to avoid racing a concurrent run.
  const stage=fs.mkdtempSync(path.join(dir,'.ins-layout-'));
  try {
    for(const [file,make] of files) fs.writeFileSync(path.join(stage,path.basename(file)),make(),{flag:'wx',mode:0o600});
    for(const [file] of files) {
      const tmp=path.join(stage,path.basename(file));
      if(o.replace) fs.renameSync(tmp,file);
      else fs.linkSync(tmp,file);
      console.log(file);
    }
  } finally {
    fs.rmSync(stage,{recursive:true,force:true});
  }
}
try {main(process.argv.slice(2));}
catch(e) {console.error('ins-layout · '+e.message);process.exitCode=1;}
