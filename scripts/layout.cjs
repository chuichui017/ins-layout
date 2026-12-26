#!/usr/bin/env node
'use strict';
// No network, image encoders or dependencies. Original files are embedded byte for byte.
const fs = require('node:fs'), path = require('node:path');
const { layout, number, templates, ratios, isFullBleed, interactionBriefs, interactionPrompt, chooseMix, mixFace } = require('./engine.cjs');
const compose=require('./compose.cjs');
const modes=new Map([['grid','四宫格'],['compose','自由图层'],['free','自然语言设计']]);
const help = `node layout.cjs list [--id 1,INS-008] [--json]
node layout.cjs render --out DIR a.jpg b.jpg c.jpg d.jpg
node layout.cjs mix --kind portrait,still,portrait,general a.jpg b.jpg c.jpg d.jpg > plan.json
可选 --prefer headphones,note,auto,sticker 按照片指定风格偏好，详见 references/multi.md。
没有指定编号时逐张随机，默认人像 portrait。静物用 still，人物耳侧不适合放线或题材不明时用 general。
可加 --seed 复现分配或 --previous 上次输出目录或计划文件 换款。mix 只将可编辑计划写到标准输出，render 直接排版。
node layout.cjs render --id 22 --out DIR [--demo | photo1.jpg photo2.png photo3.webp]
node layout.cjs render --edition --id 22 --touch 0.32,0.25 --out DIR photo.jpg
作品元素 --edition 支持 001、022、026、296–300，内置透明贴纸。遮挡轮廓请按原图在计划中传 foreground。
node layout.cjs render --creative --id grid --title "My Vlog" --ratio 3:4 --out DIR a.png b.png c.png d.png
自由图层 compose 和自然语言 free 见 references/multi.md。free 使用 prepare --config，支持任意图序和用途。
node layout.cjs prepare --id 1 --out DIR photo.jpg
node layout.cjs render --config plan.json --out DIR [--only 2 --replace]
图册之外的单张排版可在 JSON 计划里用 id 为 custom，传 layers 文字、透明 PNG 和线条，详见 references/interaction.md。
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
  const flags = new Set(['demo','replace','json','help','interaction','creative','edition']);
  const keys = new Set(['id','out','ratio','title','sub','accent','face','config','only','tilt','touch','touch2','phone-reference','seed','previous','kind','prefer']);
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
  if(modes.has(value)) return {id:value,name:modes.get(value),count:value==='grid'?4:undefined,a:'',b:'',accent:'#FFFFFF'};
  if(value==='custom')return {id:'custom',name:'自定义满版',count:1,category:'自由排版',fullBleed:true,maskable:true,a:'',b:'',accent:'#FFFDF3',fit:'用 JSON 的 layers 排入自己的文字和透明素材'};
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
function layersFor(p,base){
  check(Array.isArray(p.layers)&&p.layers.length,'自定义满版需要非空 layers');
  return p.layers.map(v=>{
    check(v&&['png','text','path'].includes(v.kind),'图层 kind 仅支持 png、text、path');
    const {kind,at,plane='front',color='#FFFDF3'}=v;
    check(['front','back'].includes(plane)&&/^#[0-9a-f]{6}$/i.test(color),'请指定 front 或 back 以及十六进制颜色');
    check(Array.isArray(at)&&at.length===4&&at.every(Number.isFinite)&&at[2]>0&&at[2]<=2&&Math.abs(at[3])<=360,'at 应为 [x,y,尺寸,角度]');
    normPoint(at.slice(0,2));
    const common={kind,at,plane,color};
    if(kind==='png'){
      check(typeof v.file==='string'&&v.file.trim(),'透明贴纸缺少 file');
      const file=path.resolve(base,v.file),raw=fs.readFileSync(file);
      const info=dimensions(raw,file);
      check(info.mime==='image/png'&&([4,6].includes(raw[25])||raw.includes('tRNS')),'图层需要带透明通道的 PNG');
      return {...common,file,w:info.w,h:info.h};
    }
    if(kind==='text'){
      const {font='sans',weight=500,value}=v;
      check(typeof value==='string'&&value.trim()&&['fine','pen','serif','sans','mono','hand','heavy'].includes(font)&&Number.isInteger(weight)&&weight>=100&&weight<=900,'请核对文字、字体和字重');
      return {...common,font,value,weight};
    }
    const {d,stroke=2,fill=false}=v;
    check(typeof d==='string'&&/^[Mm][MmZzLlHhVvCcSsQqTtAa0-9.,+ \t\n-]+$/.test(d)&&Number.isFinite(stroke)&&stroke>=0&&typeof fill==='boolean','检查路径和线宽');
    return {...common,d,stroke,fill};
  });
}
function scene(p,o,base) {
  const edition=o.edition??p.edition??false;
  check(typeof edition==='boolean','edition 应为布尔值');
  const style={};
  if(p.id==='custom'){
    check(!edition&&!p.sticker&&!p.touch&&!p.touch2&&!o.touch&&!o.touch2,'自定义版请将素材与位置都写入 layers');
    check(!p.title&&!p.sub&&!o.title&&!o.sub,'自定义版文案请写到对应的文字图层');
    style.layers=layersFor(p,base);
  }else check(p.layers==null,'layers 需搭配 id 为 custom');
  if(edition){
    const spec=template(p.id).edition;
    check(spec,'作品元素 edition 仅支持 001、022、026、296–300');
    style.reference=spec.reference;
    style.art=spec.art;
    check(fs.existsSync(path.resolve(__dirname,'..',spec.reference)),'安装包缺少对应成品 '+spec.reference);
    check(p.sticker==null,'作品元素使用内置透明素材，自定义 sticker 请用普通互动模式');
    style.edition=true;
    for(const k of ['headline','signature','ornament']){
      if(p[k]==null)continue;
      const v=p[k],n=k==='ornament'?1:0;
      check(Array.isArray(v)&&v.length===4+n&&v.slice(n).every(Number.isFinite)&&v[n+2]>0&&v[n+2]<=1&&Math.abs(v[n+3])<=90,'检查 '+k+' 的坐标、宽度和旋转角度');
      normPoint(v.slice(n,n+2));
      if(n)check(['ivory','spark','bow','charm','daisy','leaf'].includes(v[0]),'未知配饰');
      style[k]=v;
    }
  }
  const touch=o.touch===undefined?p.touch:o.touch.split(',').map(v=>v.trim()===''?NaN:Number(v));
  const touch2=o.touch2===undefined?p.touch2:o.touch2.split(',').map(v=>v.trim()===''?NaN:Number(v));
  if(touch2!=null){normPoint(touch2);check(template(p.id).id===300,'第二个互动点仅适用于 300');}
  const interaction=p.id==='custom'||edition||(o.interaction??(o.touch!==undefined||o.touch2!==undefined?true:(p.interaction??(touch!=null||touch2!=null||!!p.foreground?.length))));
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
  return {interaction,touch,touch2,direction,foreground,sticker,...style};
}
function readJson(file) {return JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''));}
const stem=i=>'page-'+String(i).padStart(3,'0');
const json=obj=>JSON.stringify(obj,null,2)+'\n';
// A saved mix has concrete IDs. Reopening the plan or editing a single
// page never rolls the other photos again.
function randomPages(o) {
  check(!o.creative&&!o.edition&&!o.interaction&&!o.touch&&!o.touch2&&!o.only,'指定拼贴、作品、互动点或只重做一页时，请提供 --id 或 --config');
  const files=o.demo?demo:o.files;
  check(files.length,'请提供需要逐张排版的照片');
  const kinds=(o.kind??'portrait').split(',').map(v=>v.trim());
  check(kinds.length===1||kinds.length===files.length,'--kind 请填一个题材或按照片顺序逐一指定');
  const pref=o.prefer?.split(',').map(v=>v.trim()==='auto'?'':v.trim());
  check(!pref||pref.length===files.length,'--prefer 需要逐张指定偏好，自动选用 auto');
  const inputs=files.map((_,i)=>({prefer:pref?.[i],kind:kinds.length===1?kinds[0]:kinds[i]}));
  let previous=[];
  if(o.previous){
    const dir=fs.statSync(o.previous).isDirectory();
    const file=dir?path.join(o.previous,'plan.json'):o.previous;
    if(dir&&fs.existsSync(path.join(o.previous,stem(1)+'.json'))){
      previous=inputs.map((_,i)=>{
        const old=path.join(o.previous,stem(i+1)+'.json');
        if(!fs.existsSync(old))return {};
        const {id,family}=readJson(old);
        return {id,family};
      });
    }else{
      check(fs.existsSync(file),'找不到上次的 plan.json 或逐页 JSON');
      previous=readJson(file).pages;
      check(Array.isArray(previous)&&previous.length&&previous.every(p=>p&&p.id),'请提供包含 pages 的上一次排版计划');
    }
  }
  const styles=chooseMix(inputs,{seed:o.seed,previous});
  return styles.map(({id,family,label},i)=>{
    const photo=typeof files[i]==='string'?{path:path.resolve(files[i])}:files[i];
    return {id,family,label,kind:inputs[i].kind,photos:[photo]};
  });
}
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
  } else if(o.id===undefined){
    pages=randomPages(o).map((p,i)=>({...p,idx:i+1}));
  } else {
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
    const special=modes.has(t.id);
    const ratio=o.ratio??p.ratio??(t.id==='grid'?'3:4':'original'), accent=o.accent??p.accent??t.accent;
    const titles=(o.edition??p.edition)?t.edition?.titles:null;
    const title=o.title??p.title??titles?.[0]??t.a, sub=o.sub??p.sub??titles?.[1]??t.b;
    check(typeof ratio==='string'&&(ratio==='original'||Object.hasOwn(ratios,ratio)),'比例限原比例、3:4、4:5 或 9:16');
    check(typeof accent==='string'&&/^#[0-9a-f]{6}$/i.test(accent),'强调色应为 #RRGGBB');
    check(typeof title==='string'&&typeof sub==='string','标题和副题请用字符串');
    const label='第 '+idx+' 页 '+number(t.id);
    const creative=!isFullBleed(t);
    check(!creative || o.creative===true || p.creative===true,label+' 包含拼贴、相框或副图。请明确选择 --creative 或 creative:true，否则使用满版编号 022');
    check(Array.isArray(p.photos)&&(t.count===undefined?p.photos.length>0:p.photos.length===t.count),label+' 需要 '+(t.count??'至少一')+' 张照片，实际 '+(p.photos?.length||0)+' 张');
    const photos=p.photos.slice(0,t.count).map((item,i)=>{
      const entry=typeof item==='string'?{path:item}:item;
      check(typeof entry?.path==='string'&&entry.path.trim(),label+' 第 '+(i+1)+' 张照片缺少路径');
      const file=path.resolve(base,entry.path);
      if(!info.has(file)) {
        check(fs.statSync(file).isFile(),'需要照片文件 '+file);
        info.set(file,dimensions(fs.readFileSync(file),file));
      }
      const face=(i===0?(o.face??p.face):null)??entry.face??mixFace(p.kind,info.get(file));
      const tilt=Number((i===0?(o.tilt??p.tilt):null)??entry.tilt??0);
      check(Number.isFinite(tilt)&&Math.abs(tilt)<=45,'耳机倾斜角度须在 -45 到 45 之间');
      const use={};
      if(special){
        check(entry.reference==null||typeof entry.reference==='boolean','reference 需要布尔值');
        check(entry.role==null||typeof entry.role==='string','role 请用自然语言说明用途');
        use.role=entry.role??'';use.reference=entry.reference===true;
      }
      return {...use,path:file,tilt,...info.get(file),face:face==null?undefined:faceBox(face)};
    });
    let phoneReference;
    if(p.phoneReference||o['phone-reference']){
      phoneReference=o['phone-reference']?path.resolve(o['phone-reference']):path.resolve(base,p.phoneReference);
      dimensions(fs.readFileSync(phoneReference),phoneReference);
    }
    if(special){
      check(!o.edition&&!p.edition&&!o.interaction&&!p.interaction,'自由模式请在图层或描述中指定互动');
      return {page:idx,phoneReference,creative,id:t.id,code:number(t.id),name:t.name,ratio,accent:t.id==='free'?o.accent??p.accent:accent,title,sub,photos,...compose.spec(p,photos)};
    }
    const mix=p.family?{family:p.family,label:p.label,kind:p.kind}:{};
    return {page:idx,phoneReference,creative,id:t.id,code:number(t.id),name:t.name,...mix,ratio,accent,title,sub,photos,...scene(p,o,base)};
  });
}
function prepare(p) {
  check(!['compose','grid'].includes(p.id),'四格和图层请使用 render');
  const {w,h}=p.photos[(p.frame??1)-1];
  const gcd=(a,b)=>b?gcd(b,a%b):a;
  const d=gcd(w,h),x=w/d,y=h/d;
  const minScale=Math.ceil(Math.sqrt(921600/(x*y)));
  const maxScale=Math.floor(Math.sqrt(8294400/(x*y)));
  const k=Math.max(minScale,Math.min(maxScale,d));
  if(p.ratio==='original')check(k<=maxScale && x<=16*y && y<=16*x,'原比例无法匹配 Seedream 的像素或宽高限制，保留原图排版，先说明限制再确认是否调整');
  const size=p.ratio==='original'?(x*k)+'x'+(y*k):{'3:4':'1728x2304','4:5':'1792x2240','9:16':'1440x2560'}[p.ratio];
  const prompt=p.id==='free'?compose.brief(p):[
    p.creative?'按用户明确选定的创意版式使用 '+p.photos.length+' 张照片，按本次构图安排各图用途。':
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
  if(modes.has(p.id))return compose.render(p);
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
  const layers=p.layers?.map(v=>v.kind==='png'?{...v,href:'data:image/png;base64,'+fs.readFileSync(v.file).toString('base64')}:v);
  const svg=layout(tpl,photos,{...p,a:p.title,b:p.sub,sticker,layers});
  if(p.edition){
    check(svg.includes('data-art="'+p.art+'"'),'缺少作品元素 '+p.art);
    if(p.foreground.length)check(svg.includes('data-layer="subject"'),'缺少前景层');
  }
  return svg;
}
function main([cmd,...rest]) {
  if(!cmd||cmd==='--help'||cmd==='help'||rest.includes('--help')) return console.log(help);
  check(['list','mix','render','prepare'].includes(cmd),'支持 list、mix、render 和 prepare');
  const o=args(rest);
  if(o.id!==undefined||o.config||cmd==='list'){
    check(o.seed===undefined&&o.previous===undefined&&o.kind===undefined&&o.prefer===undefined,'随机参数仅用于没有编号或计划的 mix、render 或 prepare');
  }
  if(cmd==='mix'){
    check(Object.keys(o).every(k=>['files','demo','seed','kind','prefer','previous','json'].includes(k)),'mix 只接收照片与随机参数，指定编号或计划请用 render');
    const planned=plan(o,process.cwd());
    const pages=planned.map(({id,family,label,kind,name,photos})=>({id,family,label,kind,name,photos:photos.map(({path,face,tilt})=>({path,face,tilt}))}));
    return console.log(json({ratio:'original',pages}));
  }
  if(cmd==='list') {
    const rows=(o.id?o.id.split(',').map(template):templates).map(t=>({...t,fullBleed:isFullBleed(t),interaction:interactionBriefs[t.id]}));
    return console.log(o.json?json(rows):rows.map(t=>[number(t.id),t.category,t.name,t.count+' 张',t.fullBleed?'单张满版':'创意版式',t.fit].join('\t')).join('\n'));
  }
  check(cmd==='prepare'||!o['phone-reference'],'手机换机需用 prepare 生成请求草稿并交给 Seedream，render 只做文档排版');
  check(o.out,'请用 --out 指定输出目录');
  const dir=path.resolve(o.out), pages=plan(o,dir), files=[];
  check(cmd!=='prepare'||!pages.some(p=>p.layers),'自定义图层请使用 render');
  check(cmd!=='prepare'||!pages.some(p=>p.edition),'作品元素请用 render 排版。prepare 只起草生图请求，不会附带作品图层。');
  fs.mkdirSync(dir,{recursive:true});
  for(const p of pages) {
    const name=path.join(dir,stem(p.page));
    if(cmd==='prepare') files.push([name+'.seedream.json',()=>json(prepare(p))]);
    else files.push([name+'.svg',()=>render(p)],[name+'.json',()=>json(p)]);
  }
  const inputs=pages.flatMap(p=>[...p.photos.map(f=>f.path),...(p.layers||[]).filter(x=>x.kind==='png').map(x=>x.file),...(p.sticker?[p.sticker]:[]),...(p.phoneReference?[p.phoneReference]:[])]);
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
