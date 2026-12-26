'use strict';
// Both renderers use the same normalized, top-left canvas. No implicit hero photo.
const fs=require('node:fs');
function ensure(ok,message){if(!ok)throw Error(message)}
function color(value){
  ensure(typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value),'请使用 #RRGGBB 颜色');
  return value;
}
const unit=n=>Number.isFinite(n)&&n>=0&&n<=1;
function spec(page,photos){
  ensure(photos.length,'请提供照片');
  const {id,direction='',frame=1,background='#FFFFFF'}=page;
  ensure(Number.isInteger(frame)&&photos[frame-1],'画幅参照图序号不正确');
  ensure(typeof direction==='string','请用文字描述排版要求');
  if(id==='free'){
    ensure(direction.trim(),'请在 direction 中填写这次的要求');
    ensure(!page.layers,'free 用于起草生成指令，精确图层请用 compose');
  }
  if(id==='grid'){
    ensure(photos.length===4 && !photos.some(p=>p.reference),'四宫格需要四张可入画的照片');
    ensure(!page.layers,'自定义图层请用 compose');
  }
  if(id==='compose')ensure(Array.isArray(page.layers)&&page.layers.length,'请按从后到前的顺序指定 layers');
  return {frame,direction,background:color(background),layers:page.layers};
}
function brief(p){
  return [
    '本次封面任务，按用户描述决定构图和各图用途。素材编号只表示输入顺序，不代表主次。',
    p.direction,
    ...p.photos.map((f,i)=>'图'+(i+1)+(f.reference?'（仅作参考，不在成图中展示该照片）':'')+' '+f.role),
    p.title&&'指定标题 '+p.title,p.sub&&'指定副标题 '+p.sub,p.accent&&'指定色 '+p.accent,
    p.phoneReference?'图'+(p.photos.length+1)+'仅用于核对手机外观，不作版面素材。':'',
    '只使用要求的素材和文字，不额外加标题或贴纸。保持被选物件的实际款式、颜色、纹理与比例。保留原有人物真实摄影质感、肤质、手背纹理和指节褶皱，不磨皮不美颜。手机沿用已确认原图的机身、壳、颜色、轮廓、镜头数量及排列。'
  ].filter(Boolean).join('\n');
}
function gridLayers(){
  return Array.from({length:4},(_,i)=>({kind:'photo',source:i+1,box:[i%2/2,Math.floor(i/2)/2,.5,.5]}));
}
const escape=s=>s.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
function render(p){
  ensure(p.id!=='free','free 请用 prepare 起草指令。精确图层请用 compose');
  const f=p.photos[p.frame-1];
  const [w,h]=p.ratio==='original'?[f.w,f.h]:({'3:4':[1800,2400],'4:5':[1800,2250],'9:16':[1440,2560]})[p.ratio];
  let svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'" aria-label="'+p.name+'"><rect width="100%" height="100%" fill="'+p.background+'"/>';
  let visible=0;
  function text(s,x,y,size,fill){
    ensure(typeof s==='string'&&unit(x)&&unit(y)&&unit(size)&&size>0,'请核对文字、字号及位置');
    return '<text x="'+x*w+'" y="'+y*h+'" text-anchor="middle" dominant-baseline="central" font-family="Arial, PingFang SC, sans-serif" font-weight="bold" font-size="'+size*w+'" fill="'+color(fill)+'">'+escape(s)+'</text>';
  }
  for(const [i,l] of (p.id==='grid'?gridLayers():p.layers).entries()){
    if(l.kind==='text'){
      svg+=text(l.text,l.x,l.y,l.size??.06,l.color??p.accent);
      continue;
    }
    const src=p.photos[l.source-1];
    ensure(Number.isInteger(l.source)&&src&&!src.reference,'图层引用了无效或仅供参考的照片');
    ensure(['cutout','photo'].includes(l.kind),'图层类型请用 photo、cutout 或 text');
    ensure(Array.isArray(l.box)&&l.box.length===4&&l.box.every(unit),'box 应为 [左,上,宽,高]，均为 0 到 1');
    const [x,y,bw,bh]=l.box.map((n,j)=>n*(j%2?h:w));
    const angle=l.angle??0;
    ensure(bw>0&&bh>0&&x+bw<=w+.001&&y+bh<=h+.001&&Number.isFinite(angle),'请检查图层范围或角度');
    const item=l.kind==='cutout';
    let left=0,top=0,sw=src.w,sh=src.h,shape;
    if(item){
      ensure(Array.isArray(l.outline)&&l.outline.length>=3&&l.outline.every(a=>Array.isArray(a)&&a.length===2&&a.every(unit)),'单品需要按来源照片描至少三个轮廓点');
      const pts=l.outline.map(([u,v])=>[u*src.w,v*src.h]);
      const xs=pts.map(a=>a[0]),ys=pts.map(a=>a[1]);
      left=Math.min(...xs);top=Math.min(...ys);sw=Math.max(...xs)-left;sh=Math.max(...ys)-top;
      ensure(sw>0&&sh>0,'轮廓没有宽度或高度');
      shape='<polygon points="'+pts.join(' ')+'"/>';
    }
    ensure(['cover','contain'].includes(l.fit??'cover'),'fit 请用 cover 或 contain');
    const scale=(item||l.fit==='contain'?Math.min:Math.max)(bw/sw,bh/sh);
    const dx=(bw/scale-sw)/2-left,dy=(bh/scale-sh)/2-top;
    if(!item)shape='<rect x="'+(-dx)+'" y="'+(-dy)+'" width="'+bw/scale+'" height="'+bh/scale+'"/>';
    svg+='<g data-source="'+l.source+'" transform="translate('+x+' '+y+') rotate('+angle+' '+bw/2+' '+bh/2+') scale('+scale+') translate('+dx+' '+dy+')">';
    if(item){
      const border=l.border??.006;
      ensure(unit(border),'描边宽度应为画幅宽度的比例');
      svg+='<g fill="none" stroke="'+color(l.stroke??'#FFFFFF')+'" stroke-width="'+(2*border*w/scale)+'" stroke-linejoin="round">'+shape+'</g>';
    }
    const uri='data:'+src.mime+';base64,'+fs.readFileSync(src.path).toString('base64');
    svg+='<clipPath id="clip'+i+'">'+shape+'</clipPath><image width="'+src.w+'" height="'+src.h+'" href="'+uri+'" clip-path="url(#clip'+i+')"/></g>';
    visible++;
  }
  ensure(visible,'至少需要一个照片或单品图层');
  if(p.title)svg+=text(p.title,.5,p.sub ? .46 : .5,Math.min(.082,.9/[...p.title].length),p.accent);
  if(p.sub)svg+=text(p.sub,.5,.55,.055,p.accent);
  return svg+'</svg>';
}
module.exports={spec,brief,render};
