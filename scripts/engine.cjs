'use strict';
const ratios={'3:4':1200,'4:5':1125,'9:16':1600};
// Default output is one full-frame photo. New templates must opt in to this list.
function isFullBleed(t){
 return !!t && t.count===1 && (t.fullBleed===true||(t.id>=1&&t.id<=10)||[18,20,37,39].includes(t.id)||(t.id>=21&&t.id<=30));
}
function canvasH(ratio,p){
 return !ratio||ratio==='original'?900*p.h/p.w:Object.hasOwn(ratios,ratio)?ratios[ratio]:0;
}
const number=id=>'INS-'+String(id).padStart(3,'0');
const esc=str=>String(str??'').replace(/[&<>"']/g,s=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[s])).replace(/[\0-\x08\x0b\x0c\x0e-\x1f]/g,'');
const fonts={
 fine:'Bodoni 72, Didot, Times New Roman, serif',
 pen:'SignPainter, Brush Script MT, Snell Roundhand, cursive',
 sans:'Helvetica Neue, Arial, PingFang SC, Microsoft YaHei, sans-serif',
 heavy:'Arial Black, Helvetica Neue, Arial, PingFang SC, sans-serif',
 mono:'SFMono-Regular, Menlo, Consolas, monospace',
 serif:'Georgia, Times New Roman, Songti SC, serif',
 hand:'Bradley Hand, Chalkboard SE, Comic Sans MS, Kaiti SC, cursive'
};
const clamp=(v,m,M)=>Math.min(M,Math.max(v,m));
let sequence=0;
function layout(t,photos,options={}){
 if(!t || !photos.length) throw Error('请提供版式与原图');
 const clean=isFullBleed(t);
 if(!clean && options.creative!==true) throw Error('相框、拼贴和副图需明确选择创意版式');
 if(photos.length!==t.count)throw Error('该款需要 '+t.count+' 张原图');
 const native=!options.ratio||options.ratio==='original';
 let W=900,H=canvasH(options.ratio,photos[0]);
 if(!Number.isFinite(H)||H<=0) throw Error('支持原比例、3:4、4:5 和 9:16');
 const uid='x'+(++sequence)+'_',defs=[],assets=new Set();
 const ink='#1b1b1d',paper='#fffdf6',accent=/^#[0-9a-f]{6}$/i.test(options.accent)?options.accent:t.accent;
 const text=(str,x,y,size,fill,weight=500,anchor='start',family='sans',extra='')=>`<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" font-weight="${weight}" text-anchor="${anchor}" font-family="${fonts[family]||fonts.sans}" ${extra}>${esc(str)}</text>`;
 const rect=(x,y,w,h,r,fill,extra='')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${extra}/>`;
 const circle=(x,y,r,fill,extra='')=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${extra}/>`;
 const path=(d,s,w,f='none',extra='')=>`<path d="${d}" stroke="${s}" stroke-width="${w}" fill="${f}" ${extra}/>`;
 const line=(x,y,u,v,s,w,extra='')=>path('M'+x+' '+y+'L'+u+' '+v,s,w,'none',extra);
 const group=(s,trans='',extra='')=>`<g ${trans?'transform="'+trans+'"':''} ${extra}>${s}</g>`;
 const star=(x,y,r,f,n=5,rot=0)=>path(Array.from({length:2*n},(_,i)=>{
  let a=Math.PI*(i/n+rot/180-.5),rr=r*(i%2?(n===4?.25:.43):1);
  return (i?'L':'M')+(x+rr*Math.cos(a))+' '+(y+rr*Math.sin(a))
 }).join('')+'Z','none',0,f);
 function projection(p,w,h){
   if(native&&w===W&&h===H&&p===photos[0]){
    const [u,v,a,b]=p.face||[.5,.32,.19,.20];
    return {x:0,y:0,iw:W,ih:H,fx:W*u,fy:H*v,fw:W*a,fh:H*b,z:W/p.w};
   }
   const face=p.face||[.5,.32,.19,.20],z=Math.max(w/p.w,h/p.h),iw=p.w*z,ih=p.h*z;
   const [x,y]=[clamp((w-iw)*face[0],w-iw,0),clamp((h-ih)*face[1],h-ih,0)];
   return {x,y,iw,ih,fx:iw*face[0]+x,fy:ih*face[1]+y,fw:iw*face[2],fh:ih*face[3],z};
 }
 function photo(i,x,y,w,h,r=0,rot=0,mode='cover'){
  if(clean && (i!==0||x!==0||y!==0||w!==W||h!==H||r||rot))throw Error('满版只允许原图铺满，不能插入副图');
  const j=i%photos.length,p=photos[j],pid=uid+'img'+j,cid=uid+'clip'+defs.length;
  if(!assets.has(j)){
    defs.push(`<image id="${pid}" width="${p.w}" height="${p.h}" preserveAspectRatio="none" xlink:href="${esc(p.src)}"/>`);
    assets.add(j);
  }
  const proj=projection(p,w,h);
  defs.push(`<clipPath id="${cid}">${rect(x,y,w,h,r,'white')}</clipPath>`);
  const inner=`<g clip-path="url(#${cid})"><use xlink:href="#${pid}" transform="translate(${x+proj.x} ${y+proj.y}) scale(${proj.z})"/></g>`;
  return group(inner,rot?`rotate(${rot} ${x+w/2} ${y+h/2})`:'',`data-photo="${i+1}"`);
 }
 const c={W,H,uid,tilt:clamp(Number(options.tilt??photos[0].tilt??0)||0,-45,45),...projection(photos[0],W,H),ink,paper,a:options.a??t.a,b:options.b??t.b,accent,photo,text,rect,circle,group,path,line,star};
 const id=t.id;
 // Foreground fragments use the same original photo and crop as the base.
 function restore(polys){
  if(!polys?.length)return '';
  const clip=uid+'front';
  defs.push('<clipPath id="'+clip+'">'+polys.map(points=>'<polygon points="'+points.map(([x,y])=>[x*W,y*H].join(',')).join(' ')+'"/>').join('')+'</clipPath>');
  return group(photo(0,0,0,W,H),'','clip-path="url(#'+clip+')" data-layer="subject"');
 }
 const ext=id>270?specialLayouts:id>200?portraitLayouts:id>110?collageLayouts:id>40?objectLayouts:null;
 function freeLayout(){
  function paint(v){
    const [x,y,size,angle]=v.at,w=W*size;
    let content;
    if(v.kind==='text')content=text(v.value,0,0,w,v.color,v.weight,'middle',v.font);
    else if(v.kind==='png'){
      const h=w*v.h/v.w;
      content='<image data-art="custom" x="'+(-w/2)+'" y="'+(-h/2)+'" width="'+w+'" height="'+h+'" xlink:href="'+esc(v.href)+'"/>';
    }else content=group(path(v.d,v.stroke?v.color:'none',v.stroke,v.fill?v.color:'none'),'scale('+size+')');
    return group(content,'translate('+x*W+' '+y*H+') rotate('+angle+')');
  }
  const plane=n=>options.layers.filter(v=>v.plane===n).map(paint).join('');
  return photo(0,0,0,W,H)+group(plane('back'),'','data-layer="behind"')+restore(options.foreground)+group(plane('front'),'','data-layer="front"');
 }
 let body=id==='custom'?freeLayout():options.edition ? editionLayout(id,c,options,restore) : ext?ext(id,c,options,restore):options.interaction && Object.hasOwn(interactionBriefs,id)
   ? interactionLayout(id,c,options,restore)
   : (id<=10?music:id<=20?uiLayouts:id<=30?typeLayouts:journal)(id,c);
 let size=options.ratio==='9:16'?1.2:4/3;
 return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${native?photos[0].w:Math.round(W*size)}" height="${native?photos[0].h:Math.round(H*size)}" viewBox="0 0 ${W} ${H}" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="${esc(number(id)+' '+t.name)}"><defs>${defs.join('')}</defs><g id="${uid}layout">${body}</g></svg>`;
}


function music(id,c){
  const {W,H,fx,fy,fw,fh,ink,a,b,accent:ac,photo,text,rect,path,line,circle,star,group}=c
  const clamp=(v,l,r)=>Math.max(l,Math.min(r,v))
  const white='#FFFFFF', dark='#15141B'
  const dx=fw*.535, ear=fy+fh*.14, radius=clamp(fw/190,.66,1.52)
  const angle=c.tilt*Math.PI/180, ex=s=>clamp(fx+s*dx*Math.cos(angle),10,W-10), ey=s=>ear+s*dx*Math.sin(angle)
  const cast=(content,x,y,deg=0,sc=1,opacity=1)=>group(content,`translate(${x} ${y}) rotate(${deg}) scale(${sc})`,`opacity="${opacity}"`)
  const luma=/^#[0-9a-f]{6}$/i.test(ac)?[.299,.587,.114].reduce((n,k,i)=>n+k*parseInt(ac.slice(1+i*2,3+i*2),16),0):255
  const control=luma>140?dark:white
  const ty=(str,x,y,maxSize,col,width,w=600,anchor='start',family='sans')=>{
    if(!str) return ''
    const measure=Array.from(str).reduce((n,g)=>n+(/[^\u0000-\u007f]/.test(g)?1.03:/[A-ZMWmw]/.test(g)?.81:/[ il.,!]/.test(g)?.32:.59),0)
    return text(str,x,y,Math.min(maxSize,width/Math.max(measure,.2)),col,w,anchor,family)
  }
  const reserved=[]
  function place(w,h,x,y){
    const boxes=[[fx-dx-38,fy-fh*.68-24,dx*2+76,fh*1.3+48],...reserved]
    const cost=([u,v])=>boxes.reduce((sum,[i,j,p,q],k)=>sum+(k===0?4:1)*Math.max(0,Math.min(u+w,i+p)-Math.max(u,i))*Math.max(0,Math.min(v+h,j+q)-Math.max(v,j)),.4*Math.abs(u-x)+.55*Math.abs(v-y))
    const points=[[x,y],[W-w-x,y],[x,H-h-y],[W-w-x,H-h-y],[38,38],[W-w-38,38],[38,H-h-38],[W-w-38,H-h-38]]
    const p=points.map(([i,j])=>[clamp(i,18,W-w-18),clamp(j,18,H-h-18)]).sort((a,b)=>cost(a)-cost(b))[0]
    reserved.push([p[0]-12,p[1]-12,w+24,h+24])
    return p
  }
  const clear=(x,y,r)=>((x-fx)/(dx+r))**2+((y-fy)/(.64*fh+r))**2>1&&!reserved.some(([i,j,w,h])=>x>i-r&&x<i+w+r&&y>j-r&&y<j+h+r)
  const cloud=(pts,paint)=>pts.map(([x,f,r,deg=0],i)=>clear(x,H*f,r)?paint(x,H*f,r,deg,i):'').join('')
  const note=(x,y,r,col,deg=0)=>cast(path('M-12 10 V-11 L12 -17 V4 M-12 -6 L12 -12',col,3)+path('M-13 7 C-24 4 -26 19 -15 15 Q-10 13 -12 7 M11 1 C0 -2 -2 13 9 9 Q14 7 11 1','none',0,col),x,y,deg,r/20)
  const curl=(x,y,r,col,rot)=>cast(path('M2 0 Q0 -4 -2 0 C-4 6 6 7 7 1 C10 -10 -8 -13 -11 -3 C-16 12 5 20 15 8',col,2.7),x,y,rot,r/16)
  const heart=(x,y,r,col,deg=0)=>cast(path('M0 -7 C-20 -30 -31 0 0 19 C31 0 20 -30 0 -7 Z','none',0,col),x,y,deg,r/20)
  const wire=(d,col,size)=>path(d,col,size)
  // A graphic record label keeps the music controls without repeating the portrait.
  const disc=(x,y,w,h,r)=>{
    const cx=x+w/2,cy=y+h/2,R=Math.min(w,h)*.438
    return rect(x,y,w,h,r,'#282629')+circle(cx,cy,R,'#141316')+
      [.52,.62,.73,.88,.96].map(k=>circle(cx,cy,k*R,'none','stroke="#ffffff" stroke-opacity=".18" stroke-width="1"')).join('')+
      circle(cx,cy,R*.415,ac)+star(cx,cy,R*.26,control,4)
  }
  const cover=(x,y,s,r=5)=>s<35?circle(x+s/2,y+s/2,s/2,ac):disc(x,y,s,s,r)
  function keys(x,y,s,col){
    return cast(path('M-36 0 L-24 -8 V8 Z M-24 0 L-12 -8 V8 Z M36 0 L24 -8 V8 Z M24 0 L12 -8 V8 Z','none',0,col)+rect(-5.5,-8,4,16,1,col)+rect(1.5,-8,4,16,1,col),x,y,0,s)
  }
  const track=(x,y,w,col,f=.34)=>line(x,y,x+w,y,col,4,'opacity=".33"')+line(x,y,x+w*f,y,col,4)+circle(x+w*f,y,4,col)
  const smallCard=(x,y,title,sub,color=white)=>cast(
      rect(0,0,226,76,13,color)+cover(8,8,60,7)+
      ty(title,81,32,22,color===white?dark:control,134,750)+ty(sub,81,57,18,color===white||control===dark?'#484549':'#F8F8F8',134,450),x,y)
  // Headband curves around the hairline. The soft cable travels along the outer cheek.
  function band(color,s,weight=7){
    const L=ex(-1),R=ex(1),top=fy-.72*fh
    return path(`M${L} ${ey(-1)} C${L-dx*.18} ${fy-.65*fh} ${fx-dx*.46} ${top} ${fx} ${top} S${R+dx*.18} ${fy-.65*fh} ${R} ${ey(1)}`,color,weight)+
      [-1,1].map(side=>cast(rect(-15,-30,30,62,15,color)+rect(side===s?-23:-18,-22,39,45,16,color)+path('M-10 -16 Q-17 2 -6 15',ink,2,'none','opacity=".1"'),ex(side),ey(side),-14*side+c.tilt,radius)).join('')
  }
  function loop(pinX,pinY,s,col,width){
    const X=ex(s), bend=clamp(X+120*s,20,W-20)
    const peak=Math.min(H-24,ear+.84*fh+88),end=pinY>ear+fh*.5?pinY-30:peak
    return wire(`M${X} ${ey(s)} C${X+s*15} ${ear+fh*.44} ${bend} ${ear+fh*.7} ${bend} ${peak} S${pinX} ${end} ${pinX} ${pinY}`,col,width)
  }
  function buds(x,y,col,stroke,spin=false){
    const s=x<fx?-1:1, mx=clamp(fx+s*dx*.18,22,W-22), my=Math.min(H-45,fy+.76*fh+75)
    const low=Math.min(H-24,my+85)
    const bx=clamp(mx+s*Math.max(70,dx*.7),24,W-24)
    return [-1,1].map(z=>wire(`M${ex(z)} ${ey(z)} Q${ex(z)} ${my-50} ${mx} ${my}`,col,stroke)).join('')+
      wire(`M${mx} ${my} C${mx+44*s} ${low-15} ${bx} ${low} ${bx} ${my+24} `+
          (spin?`c0 -42 ${s*62} -42 ${s*58} -3 c-5 40 ${s*-47} 28 ${s*-58} 3 `:'')+
          `C${bx} ${y<ear?my-80:my+64} ${x} ${y<ear?Math.max(y+60,my-150):y-55} ${x} ${y}`,col,stroke)
  }
  let svg=photo(0,0,0,W,H,0,0,'focus')
  if(id===1){
    const [x,y]=place(225,267,54,H*.069)
    const pin=x+112
    svg+=buds(pin,y+271,white,4.6,true)+[-1,1].map(s=>star(ex(s),ey(s),22*radius,ac,5,-s*14)).join('')
    svg+=cast(rect(0,0,225,267,14,ac)+disc(10,10,205,162,6)+
      ty(a,12,194,16,control,124,750)+ty(b,211,194,14,control,74,550,'end','mono')+
      track(15,207,195,control,.58)+keys(112,236,1.38,control)+heart(25,236,8,control)+
      [0,1,2].map(i=>circle(190+i*7,236,2,control)).join('')+rect(103,265,18,23,5,white),x,y)
    svg+=cloud([[74,.39,42,-20],[770,.7,42,14],[135,.87,24,17],[200,.804,14,-22]],(u,v,r,d,i)=>i===0?note(u,v,r,white,d):i===1?cast(rect(-37,-47,74,94,2,'#B9DEFF')+star(0,0,36,white,5,-16),u,v,d):curl(u,v,r,white,d))
  }else if(id===2){
    const [x,y]=place(385,149,65,H*.085), s=x+192<fx?-1:1
    const pink=ac, deep=luma>155?'#432035':control
    svg+=loop(x+171,y+153,s,pink,5)+band(pink,s,7)
    svg+=cast(rect(0,0,385,149,24,pink)+
      ty(a,192,35,23,deep,310,760,'middle')+ty(b,192,58,16,deep,280,500,'middle')+
      track(59,80,265,deep,.31)+text('0:54',15,85,12,deep,550,'start','mono')+text('−2:14',370,85,12,deep,550,'end','mono')+
      keys(192,115,2.24,deep)+star(36,115,12,deep,5,12)+heart(350,115,11,deep)+rect(160,147,22,17,3,pink),x,y)
    svg+=cloud([[82,.52,22],[188,.44,9],[630,.31,11],[775,.49,18],[635,.59,13],[287,.67,10],[814,.73,12],[111,.77,16],[328,.83,11],[670,.84,14],[792,.9,10],[186,.94,15],[530,.939,13],[68,.915,11]],(u,v,r,d,i)=>i%4===1?curl(u,v,r,pink,28):star(u,v,r,pink,5,i*11))
  }else if(id===3){
    const [x,y]=place(226,76,48,H*.085),[u,v]=place(226,76,W-274,H*.846)
    for(const [cx,cy,title,sub,k] of [[x,y,a,'01',-1],[u,v,b,'02',1]]){
      const s=cx+113<fx?-1:1,X=ex(s),Y=ey(s)+k*fh*.08
      const start=cx+113, end=cy<ear?cy+75:cy+1
      const px=clamp(X+139*s,12,W-12)
      svg+=wire(`M${start} ${end} C${start} ${end-k*87} ${px} ${end-k*86} ${px} ${(end+Y)/2} S${X+s*48} ${Y+66} ${X} ${Y}`,ac,3)
      svg+=star(X,Y,15*radius,ac,5,12)+smallCard(cx,cy,title,`Track ${sub}`,ac)
    }
  }else if(id===4){
    const [x,y]=place(252,242,W-315,H*.145),s=x+126<fx?-1:1
    svg+=loop(x+136,y+247,s,ac,5)+band(ac,s,5)
    const shade=luma>115?'#272727':'#F6F5F4'
    svg+=cast(rect(0,0,252,242,36,shade,'fill-opacity=".94" stroke="#FFFFFF" stroke-opacity=".48" stroke-width="2"')+
      circle(63,59,42,'#09090A')+[20,27,34,39].map(r=>circle(63,59,r,'none','stroke="#595956" stroke-width="1"')).join('')+
      cover(49,45,28,14)+circle(63,59,3,white)+circle(203,53,23,'#494949')+
      path('M191 56 v-5 a12 12 0 0 1 24 0 v5 M192 53 v7 M214 53 v7',ac,3)+
      ty(a,24,133,24,ac,210,720)+ty(b,24,159,20,luma>115?'#C9C9C8':ink,210,500)+keys(126,202,2.33,ac),x,y)
    const m=x<W/2-126?W-139:139
    svg+=cloud([[m,.2,54,8],[m+67,.127,28,18],[m+77,.216,21,-10],[80,.87,22],[746,.84,39,-14],[810,.802,24,7],[679,.877,21,-12]],(u,v,r,d,i)=>i<3?star(u,v,r,ac,5,d):i===3?curl(u,v,r,ac,d):note(u,v,r,ink,d))
  }else if(id===5){
    const [x,y]=place(196,300,77,H*.102),[u,v]=place(127,194,W-210,H*.779)
    svg+=loop(x+115,y+304,x+100<fx?-1:1,ac,3.6)
    svg+=cast(rect(0,0,196,300,13,'#063638')+cover(11,11,174,5)+ty(a,13,212,20,white,164,740)+ty(b,13,233,15,ac,165,500)+track(16,250,164,ac)+keys(98,274,1.45,white)+rect(96,298,36,16,7,ac),x,y)
    svg+=cast(path('M21 176 C-34 135 -37 197 -5 198 S175 147 146 185 Q130 210 66 194',white,5)+
      rect(0,0,127,194,14,'#E6E6E3','stroke="#C4C4C4" stroke-width="2"')+
      rect(10,10,107,83,6,'#212122')+disc(14,14,99,75,2)+
      circle(63.5,142,43,white)+circle(63.5,142,17,'#E4E4E1')+
      text('MENU',63,114,8,'#858585',650,'middle')+keys(63.5,142,.98,'#747474')+
      rect(60,173,2,7,1,'#777')+rect(65,173,2,7,1,'#777'),u,v)
    svg+=heart(ex(x+100<fx?-1:1),ey(x+100<fx?-1:1),14*radius,ac,-16)
  }else if(id===6){
    const [u,v]=place(248,341,W-292,H*.047),[x,y]=place(385,146,49,H*.224)
    svg+=buds(u+141,v+341,white,3)
    svg+=cast(disc(0,0,248,229,16)+rect(0,234,248,107,16,'#333D41','fill-opacity=".85"')+
      heart(31,262,11,ac)+ty(b,122,269,19,white,146,650,'middle')+track(16,283,216,white,.67)+keys(124,314,1.49,white),u,v)
    svg+=cast(rect(0,0,385,146,16,white,'fill-opacity=".93"')+
      path('M38 26 l-12 12 12 12 M226 31 v19 h23 V31 M237 41 V19 M229 27 l8 -8 8 8',ink,3)+
      [0,1,2].map(i=>circle(273+i*9,39,2.4,ink)).join('')+circle(343,38,19,ac)+path('M335 38 l6 6 11 -14',ink,3)+
      ty(a,22,90,24,ink,345,680)+ty(b,22,119,18,'#575959',340,470),x,y)
    svg+=cast([0,1,2,3].map(row=>Array.from({length:10},(_,i)=>circle(i*15,row*13,2.4,ink)).join('')).join(''),x+55,y-14,-8)
    svg+=star(u+6,v+59,32,ac,5,-20)+star(u+227,v+214,35,ac,5,8)
  }else if(id===7){
    const [x,y]=place(226,76,148,H*.732)
    svg+=buds(x+221,y+38,ac,4)+smallCard(x,y,a,b)
    svg+=[-1,1].map(s=>star(ex(s),ey(s),18*radius,ac,5,-s*9)).join('')
    svg+=cloud([[94,.164,39,-5],[343,.118,36,7],[731,.159,42,-14],[312,.335,36,15],[802,.385,32,-23],[86,.54,42,4],[281,.473,31,-8],[735,.721,44,9],[844,.592,33,-14],[124,.746,37,15],[357,.884,34,11],[675,.916,39,-4],[701,.474,41,-12],[143,.633,55,-7],[109,.348,41,9],[775,.859,28,-8]],(u,v,r,d,i)=>i===12?heart(u,v,r,ac,d):i>12?star(u,v,r,ac,4,d):cast(text('<3',0,0,r,ac,550,'middle','mono'),u,v,d))
  }else if(id===8){
    const [x,y]=place(224,295,W*.357,H*.705),s=x+112<fx?-1:1,X=ex(s)
    const t=clamp(fw/275,.58,1.55), top=fy-.74*fh
    svg+=wire(`M${X} ${ey(s)+68*t} C${X} ${ear+fh*.63} ${x+303} ${y-72} ${x+299} ${y+42} S${x+217} ${y+99} ${x+203} ${y+124}`,ac,3.6)
    for(let k=-2;k<=2;k++){
      svg+=wire(`M${ex(-1)+6*k} ${ey(-1)} C${ex(-1)-34+k*9} ${top-fh*.23} ${ex(1)+34} ${top-fh*.23+k*8} ${ex(1)+7*k} ${ey(1)}`,ac,k===1?6:2.5)
    }
    for(const side of [-1,1]){
      let phones=''
      for(let i=0;i<5;i++){
        const w=59-i*11,h=83-i*12
        phones+=cast(wire(`M0 ${-h} Q${w*1.13} ${-h} ${w} 1 Q${w} ${h} 0 ${h} Q${-w} ${h-3} ${-w} 0 Q${-w-5} ${-h} 0 ${-h}`,ac,2.4),0,0,4-i*2)
      }
      phones+=star(-side*37,46,12,'#FFE24D',5,11)+star(side*58,-30,15,'#FFA382',5,12)
      svg+=cast(phones,ex(side)+side*23*t,ey(side),9*side+c.tilt,t)
    }
    svg+=cast([55,75,89,97].map(r=>path(`M1 ${123-r} a${r} ${r} 0 1 0 0 ${2*r}`,ac,2.7)).join('')+
      rect(0,0,224,295,12,white)+cover(12,12,200,6)+ty(a,14,245,22,ink,190,760)+ty(b,14,270,18,ink,190,470),x,y)
    svg+=cloud([[65,.564,22,-24],[141,.627,26,15],[74,.697,17,-8],[238,.605,14,-10],[783,.56,33,15],[823,.597,20,-25]],(u,v,r,d,i)=>i>3?star(u,v,r,ac,5,d):note(u,v,r,'#A5F279',d))
  }else if(id===9){
    const s=fx<=W/2?1:-1,X=ex(s),[x,y]=place(368,122,s>0?66:W-442,H*.771)
    const mx=clamp(fx+dx*.33*s,40,W-40),my=fy+fh*.73
    svg+=wire(`M${X} ${ey(s)} Q${X+dx*.1*s} ${my} ${mx} ${my} Q${fx-dx*.6*s} ${my} ${ex(-s)} ${ey(-s)+fh*.16} M${mx} ${my} C${mx+5*s} ${my+210} ${fx+s*dx*1.35} ${my-94} ${s>0?W+60:-60} ${Math.min(H+9,my+220)}`,ac,7)
    svg+=cast(path('M0 8 C-28 0 -14 -50 5 -25 C24 0 -6 5 -8 -14 M6 10 C47 -39 76 0 54 6 Q35 10 45 -4',ac,6),X,ey(s),0,s>0?1:-1)
    const flower=(x,y,r,col,hue)=>cast(Array.from({length:5},(_,i)=>cast(circle(0,-12,10,col),0,0,i*72)).join('')+circle(0,0,7,hue),x,y,-11,r/22)
    svg+=cast(ty(a,0,61,64,white,298,900,'start','heavy')+ty(b,199,99,35,white,119,550,'middle','hand')+flower(-9,-5,27,'#FFE766',white)+flower(316,82,28,'#FFEA61',white)+flower(291,-10,15,white,ac),x,y,-3)
  }else if(id===10){
    const [x,y]=place(124,57,52,H*.567)
    svg+=cast(ty(b,0,37,35,ac,113,900,'start','heavy'),x,y,-12)
    svg+=cloud([[714,.09,91,11],[224,.196,76,-6],[89,.33,74,10],[808,.41,54,-6],[398,.472,57,7],[704,.596,73,-10],[355,.763,64,-12],[39,.832,81,10],[749,.864,81,3],[217,.953,126,6],[626,1.015,174,-9]],(u,v,r,d)=>cast(ty(a,0,0,r,ac,r*2.4,900,'middle','heavy'),u,v,d))
  }
  return svg
}

function uiLayouts(id,c) {
  const {W,H,fx,fy,fw,fh,ink,paper,a,b,accent,photo,text,rect,path,line,circle,star,group}=c
  const white='#ffffff',black='#101114',blue='#097ff8',gray='#7b7d84'
  const full=()=>photo(0,0,0,W,H,0,0,'focus')
  const clamp=(x,min,max)=>Math.max(min,Math.min(max,x))
  const at=(x,y,s)=>group(s,`translate(${x} ${y})`)
  const symbol=(d,x,y,s,color=black,fill='none',sw=2.5)=>group(path(d,color,sw,fill),`translate(${x} ${y}) scale(${s})`)
  const panel=(x,y,w,h,r,fill=white,o=.95)=>rect(x-3,y+5,w+6,h+5,r+3,black,'opacity=".07"')+rect(x,y+3,w,h,r,black,'opacity=".10"')+rect(x,y,w,h,r,fill,`opacity="${o}"`)
  const framed=(i,x,y,w,h,r=0,p=5)=>panel(x-p,y-p,w+2*p,h+2*p,r+p,white,1)+photo(i,x,y,w,h,r)
  const len=s=>[...String(s)].reduce((w,g)=>w+(/[\u2E80-\uFFFF]/.test(g)?1.06:/[MW@%]/.test(g)?.95:/[I .il!'|]/.test(g)?.32:/[A-Z0-9]/.test(g)?.71:.60),0)
  const fit=(s,size,w)=>Math.min(size,w/Math.max(len(s),1))
  const type=(str,x,y,sz,color,w,maxW,anchor='middle',face='sans',extra='')=>text(str,x,y+fit(str,sz,maxW)*.335,fit(str,sz,maxW),color,w,anchor,face,extra)
  const label=(s,x,y,color=white)=>type(s,x,y,19,color,500,152,'middle','sans',color===white?'paint-order="stroke" stroke="#091721" stroke-opacity=".27" stroke-width="2"':'')
  const front=hex=>/^#[0-9a-f]{6}$/i.test(hex)&&(.299*parseInt(hex.slice(1,3),16)+.587*parseInt(hex.slice(3,5),16)+.114*parseInt(hex.slice(5),16))>164?black:white
  const near=(x,y,w,h)=>fx+fw*.62>x && fx-fw*.62<x+w && fy+fh*.64>y && fy-fh*.64<y+h
  const safeY=(x,y,w,h,pad=28)=>{
    if(!near(x,y,w,h)) return y
    const hi=fy-fh*.66-h-20,lo=fy+fh*.66+20
    return hi>pad && (Math.abs(hi-y)<Math.abs(lo-y)||lo+h>H-pad)?hi:clamp(lo,pad,H-h-pad)
  }
  const heart='M12 22 C10 20 1 14 1 8 A5.8 5.8 0 0 1 12 5 A5.8 5.8 0 0 1 23 8 C23 14 14 20 12 22Z'
  const up='M5 5 V19 H1 V5 Z M7 6 C12 3 11 -3 14 -3 Q17 -3 15 5 H21 Q24 5 23 8 L20 18 Q20 20 17 20 H7 Z'
  const folder=(x,y,w,title='',color=white)=>{
    let s=path('M0 9 Q0 2 7 2 H30 L39 10 H92 Q100 10 100 18 V72 Q100 78 93 78 H7 Q0 78 0 71Z','#298dd9',1,'#238fdc')
    s+=rect(4,14,92,57,4,'#dbf5ff')+rect(.5,17,99,61,5,[14,19].includes(id)?accent:'#76caff','stroke="#439bd4" stroke-width="1"')
    s+=rect(1,17,98,3,1.5,'#c1edff')+rect(1,71,98,6,3,'#2594d8','opacity=".18"')+line(5,79,94,79,'#083e62',1.3,'opacity=".2"')
    return group(s,`translate(${x} ${y}) scale(${w/100})`)+(title?label(title,x+w*.5,y+w*.8+19,color):'')
  }
  const bubble=(s,x,y,fill=accent,txt=front(fill),maxW=330,r=0)=>{
    const w=clamp(len(s)*32+52,128,maxW),h=62
    const tail=path(r?`M${w-30} 56 Q${w-12} 69 ${w+6} 64 Q${w-5} 58 ${w-2} 36`:'M30 56 Q10 69 -6 64 Q5 58 2 36','none',0,fill)
    return at(x-(r?w:0),y,tail+rect(0,0,w,h,29,fill)+type(s,w*.5,h*.5,32,txt,600,w-36))
  }
  const focus=(x,y,w,h,color,r=13,sw=5)=>{
    const L=Math.min(52,w*.32,h*.32)
    return [[1,1],[-1,1],[1,-1],[-1,-1]].map(([u,v])=>path(`M${x-u*(w/2-L)} ${y-v*h/2} h${-u*(L-r)} q${-u*r} 0 ${-u*r} ${v*r} v${v*(L-r)}`,color,sw)).join('')
  }
  const menu=(x,y,w,h,titles)=>{
    const icons=['M12 16 V1 M6 7 L12 1 L18 7 M4 10 H1 V24 H23 V10 H20','M12 1 V17 M6 11 L12 17 L18 11 M1 17 V23 H23 V17','M1 2 H23 V17 H13 L6 23 V17 H1 Z M6 10 H17']
    let s=panel(0,0,w,h*titles.length,23,'#f9f9fb',.94)
    titles.forEach((v,i)=>{
      if(i)s+=line(16,i*h,w-16,i*h,'#c5c5c9',1.2)
      const z=h/68
      s+=type(v,.34*h,(i+.5)*h,.37*h,black,500,w-h*1.42,'start')+symbol(icons[i],w-.72*h,(i+.5)*h-z*12,z,black,'none',2.2)
    })
    return at(x,y,s)
  }
  const dots=(x,y,r=5)=>['#ff665f','#ffbd44','#29c940'].map((f,i)=>circle(x+i*r*3.2,y,r,f)).join('')
  const status=()=>type('9:41',85,53,29,black,700,120)+rect(324,20,252,64,32,black)+circle(540,52,12,'#222332')+circle(540,52,5,'#343b61')+
      [0,1,2,3].map(i=>rect(720+i*10,64-7-i*5,7,7+i*5,2,black)).join('')+rect(785,41,52,24,7,'none','stroke="#787981" stroke-width="2"')+rect(789,45,39,16,4,black)+rect(840,48,4,10,2,gray)
  const dock=()=>{
    let d=panel(57,0,786,112,37,'#eaeaf2',.76)
    const colors=['#3ed668',white,'#ff375c','#2386fc',white,white,'#9284f0']
    const apps=[
      rect(13,18,54,42,21,white)+path('M22 48 L17 65 L35 55','none',0,white),
      circle(40,40,34,'#1996f3')+Array.from({length:24},(_,i)=>group(line(40,9,40,i%2?11:14,white,1.3),`rotate(${i*15} 40 40)`)).join('')+path('M22 61 L34 34 L58 19 L46 46Z','none',0,white)+path('M34 34 L58 19 L46 46Z','none',0,'#ff484b'),
      path('M29 59 V22 L59 15 V53 M29 29 L59 22',white,5)+circle(22,59,9,white)+circle(52,53,9,white),
      rect(12,21,56,39,6,white)+path('M12 22 L40 43 L68 22','#2386fc',3),
      ['#ef6349','#fd942d','#ffe117','#9dd136','#16afca','#656bd2','#a861c5','#fc5396'].map((f,i)=>group(rect(32,7,16,31,8,f,'opacity=".9"'),`rotate(${i*45} 40 40)`)).join(''),
      rect(0,0,80,25,15,'#ffcf38')+rect(0,15,80,9,0,'#ffcf38')+[35,48,61].map(y=>line(9,y,71,y,'#bbbcc4',1)).join(''),
      Array.from({length:4},(_,i)=>rect(13+(i%2)*30,13+Math.floor(i/2)*30,24,24,6,white,'opacity=".9"')).join('')
    ]
    colors.forEach((f,i)=>{d+=at(95+105*i,16,rect(0,0,80,80,19,f)+apps[i])})
    return at(0,H-144,d)
  }
  let s=''
  if(id===11){
    const y=138,h=H-y-270
    s=full()+rect(0,0,W,H,0,'#1f2430','opacity=".52"')+panel(44,y,812,h,34,white,.18)+photo(0,44,y,812,h,34)
    const muted='#85868b'
    s+=panel(44,29,690,87,44)+symbol(heart,82,54,1.65,muted,muted,0)+symbol(up,187,59,1.55,muted,muted,0)+group(symbol(up,0,0,1.55,muted,muted,0),'translate(334 88) rotate(180)')
    s+=type('HA',423,61,22,muted,900,72)+type('HA',423,83,22,muted,900,72)+type('!!',545,72,47,muted,900,70)+type('?',662,72,46,muted,900,70)
    const bx=fx<405?818:85,by=clamp(fy/H+fh/H*.61,.48,.59)
    s+=bubble(a,bx,y+h*by,accent,front(accent),321,bx>450)+bubble(b,bx>450?85:818,y+h*.773,accent,front(accent),325,bx<450)
    s+=menu(44,H-241,466,70,['Share photo','Save image','Comment'])
  }
  if(id===12){
    s=rect(0,0,W,H,0,white)+status()
    const y=H*.156,h=H*.645
    s+=photo(0,147,y,605,h,9)+folder(40,103,130,b,ink)+folder(675,H*.77,143)
    const shots=[[1,682,H*.185,180],[2,46,H*.579,188],[3,510,H*.772,159]]
    for(const [i,x,t,w] of shots){
      s+=framed(i,x,t,w,w*1.26,1,4)+type('IMG_0'+(6+i)+'.jpg',x+w/2,t+w*1.26+24,17,black,500,w)
    }
    s+=bubble(a,833,H*.556,accent,front(accent),400,1)
    s+=symbol('M0 16 L27 3 L17 29 L13 19 Z',47,H*.438,2.3,accent,accent,1)
    s+=type('LOCATION',83,H*.438+92,12,ink,600,133,'middle','mono')
  }
  if(id===13){
    const hero=full()
    s=''
    const flip=fx<450, x=flip?504:26, k=flip?34:644, h=Math.min(331,H*.245)
    const y=clamp(fy-fh*.54-216,20,44)
    s+=panel(x,y,370,208,21)+type(a,x+20,y+40,32,black,750,290,'start')+type('Saved place',x+20,y+76,21,gray,500,298,'start')
    s+=type('•••',x+335,y+35,20,black,700,42)
    ;['Route','Save','More'].forEach((v,i)=>{s+=rect(x+20+112*i,y+101,105,57,11,i?'#eaebef':accent)+type(v,x+72+112*i,y+130,20,i?blue:front(accent),650,93)})
    s+=line(x+20,y+174,x+350,y+174,'#dddde2',1.4)+type('MY PLACES',x+20,y+191,14,gray,600,163,'start','mono')
    const scale=clamp((Math.max(fx,W-fx)-fw*.61-26)/370,.65,1)
    s=hero+group(s,`translate(${flip?874*(1-scale):26*(1-scale)} ${y*(1-scale)}) scale(${scale})`)
    s+=framed(1,k,safeY(k,H*.055,222,h),222,h,4,3)
    s+=framed(2,x+(flip?131:0),Math.max(y+230,H*.29),239,h,4,3)
    s+=menu(flip?40:592,H*.647,268,48,['Share','Save','Notes'])
    const t=H-134
    s+=panel(51,t,72,72,36)+type('+',87,t+35,49,ink,400,52)
    s+=panel(142,t,705,72,36)+type(b,182,t+36,28,black,550,552,'start')
    s+=circle(809,t+36,29,accent)+symbol('M1 10 L12 0 L23 10 M12 1 V25',795,t+21,1.2,front(accent),'none',3.2)
  }
  if(id===14){
    s=full()
    const flip=fx<450,l=flip?650:42,r=flip?42:650
    const h=Math.min(319,H*.23),y=safeY(l,H*.268,208,h)
    s+=framed(1,l,y,208,h,5,5)+framed(2,r,H*.544,208,h,5,5)
    s+=folder(r+22,safeY(r+22,H*.076,128,136),128,a)
    s+=folder(l+18,Math.min(H-334,Math.max(y+h+42,H*.655)),139,'Outfits')
    const mx=flip?545:38,my=safeY(mx,H*.14,317,55)
    s+=panel(mx,my,317,55,14)+['Copy','Share','More'].map((w,i)=>type(w,mx+53+105*i,my+28,20,ink,540,92)+(i?line(mx+105*i,my+8,mx+105*i,my+47,'#d1d1d5',1.5):'')).join('')
    const tx=flip?53:755,ty=safeY(tx,H*.282,90,218)
    s+=rect(tx,ty,90,218,45,white,'opacity=".42"')+rect(tx,ty+90,90,128,45,white)+rect(tx,ty+90,90,60,0,white)+circle(tx+45,ty+164,12,'#ffbb22')
    for(let i=0;i<8;i++)s+=group(line(tx+45,ty+143,tx+45,ty+138,'#ffbb22',3.5),`rotate(${i*45} ${tx+45} ${ty+164})`)
    s+=panel(r-19,H-238,244,58,15)+symbol('M12 25 C11 23 3 16 3 10 A9 9 0 1 1 21 10 C21 16 13 23 12 25Z',r-3,H-226,1.3,blue,blue,1)+circle(r+12.6,H-213,4.4,white)+type(b,r+128,H-209,25,ink,620,166)
    s+=focus(fx,fy,Math.min(fw*1.26,400),Math.min(fh*1.2,460),'#ffd124',22,5)+dock()
  }
  if(id===15){
    s=rect(0,0,W,H,0,white)
    const titleSz=Math.min(H*.112,143),y=H*.195
    s+=type(a,450,H*.085,titleSz,black,440,733)
    const sizeB=fit(b,titleSz,633),bw=Math.max(256,sizeB*len(b)+48),bh=titleSz*1.12
    s+=type(b,450,y,sizeB,black,790,633)+rect(450-bw/2,y-bh/2,bw,bh,0,'none',`stroke="${accent}" stroke-width="6"`)
    for(const v of [-1,1]) for(const u of [-1,1]) s+=rect(434+bw*u/2,y+v*bh/2-16,32,32,1,accent)
    s+=symbol('M1 1 L23 15 L15 17 L19 25 L13 28 L9 19 L2 25 Z',450+bw/2-5,y-bh/2+2,2.8,black,white,1.6)
    s+=photo(0,138,H*.496,630,H*.444,4)
    ;[[1,62,.295],[2,281,.323],[3,509,.292]].forEach(([i,x,t])=>{
      s+=framed(i,x,H*t,165,H*.143,2,3)+type('PICT0'+(77+i)+'.jpg',x+82,H*(t+.143)+21,17,black,480,145)
    })
    s+=folder(706,H*.392,124)+folder(54,H*.764,148)
    s+=panel(73,H*.525,257,52,14)+type('Copy',139,H*.525+26,19,ink,560,98)+line(200,H*.525+6,200,H*.525+46,'#ced0d3',1.2)+type('Share',264,H*.525+26,19,ink,560,98)
    s+=rect(262,H-51,376,36,12,'#ebebed')+rect(451,H-49,185,32,10,white)+type('Off',358,H-33,16,gray,550,70)+type('On',544,H-33,16,black,650,70)
  }
  if(id===16){
    s=rect(0,0,W,H,0,'#f3f3f4')
    s+=type('‹  Calendar',43,52,28,accent,520,278,'start')+type('+',844,50,54,accent,420,51)
    s+=type(a,40,132,59,ink,700,593,'start')+type('MONTH   /   WEEK',841,132,20,gray,600,225,'end','mono')
    const col=121,row=(H-535)/5
    ;[...'SMTWTFS'].forEach((d,i)=>{s+=type(d,89+i*col,209,22,ink,630,96)})
    for(let i=0;i<35;i++){
      const x=89+col*(i%7),y=247+row*Math.floor(i/7)
      s+=line(x-col*.5,y,x+col*.5,y,'#d0d2d5',1)
      if(i<=30)s+=type(i+1,x,y+39,27,i===27?accent:gray,560,77)
    }
    const py=H*.225,ph=H-py-289
    s+=panel(161,py-46,577,ph+46,22,'#e4e4e8')+dots(187,py-23,6)+type('Preview',450,py-24,17,gray,600,130)
    s+=photo(0,161,py,577,ph,4)+folder(67,py+50,139)
    s+=group(framed(1,685,H-517,141,167,0,10),`rotate(13 756 ${H-432})`)
    let keys=path('M78 0 H822 L909 296 H-9Z','#bbc1ce',1,'#b8bfcd')
    const rows=['QWERTYUIOP','ASDFGHJKL','⇧ZXCVBNM⌫',['123','space','return']]
    rows.forEach((arr,i)=>{
      const widths=i===3?[154,441,194]:Array.from(arr,()=>i===0?62:i===1?68:77)
      let x=(900-widths.reduce((p,n)=>p+n+9,0)+9)*.5
      widths.forEach((w,j)=>{
        const y=i*65+14,shade=(i===2 && (j===0||j===8))||(i===3&&j!==1)
        keys+=rect(x,y+2,w,54,8,'#808798')+rect(x,y,w,53,8,shade?'#99a2b2':white)+type(arr[j],x+w*.5,y+26,24,ink,480,w-8)
        x+=w+9
      })
    })
    s+=at(0,H-293,keys)
    const tw=clamp(len(b)*39+28,152,558)
    s+=panel(94,H-415,263,55,13)+type('Copy      Share',226,H-388,21,ink,530,235)
    s+=rect(96,H-353,tw,58,0,'#9edbff')+type(b,108+tw*.5-12,H-325,39,black,530,tw-17)
    ;[0,1].forEach(i=>{const x=96+tw*i;s+=line(x,H-354,x,H-296,accent,4)+circle(x,H-354+59*i,9,accent)})
  }
  if(id===17){
    s=rect(0,0,W,H,0,white)+panel(88,44,724,75,24,'#e8e9ee')+type('AA',132,82,21,gray,530,46)+type(a,450,82,29,black,500,561)
    s+=symbol('M20 10 A10 10 0 1 0 19 18 M20 3 V10 H12',757,66,1.2,gray,'none',2)
    s+=photo(0,132,H*.228,581,H*.585,15)+framed(1,531,H*.525,296,H*.215,4,4)
    s+=folder(636,143,136)+folder(51,H*.737,148)
    ;[b,'Quiet hours','Personal'].forEach((v,i)=>{
      const y=H*.173+78*i,fill=i===0?accent:'#26272e',t=i===0?front(accent):white
      s+=rect(46,y,301,65,32,fill,`opacity="${i===0?.94:.75}"`)
      if(i===0)s+=path(`M88 ${y+16} a17 17 0 1 0 14 24 a18 18 0 0 1 -14 -24`,'none',0,t)
      if(i===1)s+=symbol('M2 16 H22 L19 12 V8 A7 7 0 0 0 5 8 V12 Z M9 20 H15 M0 0 L23 22',72,y+21,1.06,t,'none',2.8)
      if(i===2)s+=circle(86,y+26,8,t)+rect(72,y+36,28,13,6,t)
      s+=type(v,120,y+32,24,t,620,174,'start')+type('›',318,y+30,32,t,400,25)
    })
    s+=menu(615,H*.712,219,46,['Share','Save','Comment'])+dock()
  }
  if(id===18){
    s=full()
    const first=safeY(148,H*.105,604,151),last=H-224
    s+=panel(148,first,604,151,40,'#f7f7fa',.96)+type(a,450,first+53,41,black,700,565)+type(b,450,first+105,25,black,500,553)
    s+=panel(148,last,604,93,29,'#f7f7fa')+line(450,last+2,450,last+91,'#c9c9ce',2)
    s+=type('Decline',299,last+47,33,accent,510,240)+type('Accept',601,last+47,33,accent,680,240)
    const badge=(x,y)=>at(x,y,rect(0,0,78,49,12,black)+path('M31 46 L40 57 L49 46','none',0,black)+symbol(heart,11,12,1,white,white,0)+type('1',54,24,24,white,650,20))
    ;[[111,.545],[695,.39],[715,.65]].forEach(([x,t])=>{
      const y=safeY(x,H*t,78,55)
      if(!((y<first+162&&y+61>first)||(y<last+93&&y+61>last))) s+=badge(x,y)
    })
  }
  if(id===19){
    s=full()
    const left=fx<247?722:40,rx=left===40?686:-81
    ;['Selfies','Archive','Outfits','Favorites'].forEach((v,i)=>{
      const y=H*(.072+i*.206)
      if(!near(left,y,134,141))s+=folder(left,y,134,v)
    })
    const y=safeY(rx,H*.42,295,H*.38)
    s+=panel(rx,y,295,H*.35+41,9,'#fafafa',1)+dots(rx+16,y+15,4)
    s+=type(b,rx+(left===40?121:182),y+15,14,black,520,144)+photo(1,rx+7,y+31,281,H*.35,1)
    const tx=left===40?211:218,ty=H*.699
    s+=at(tx,ty,path('M0 0 H59 L85 26 V111 H0Z','#ceced0',1,white)+path('M59 0 V26 H85','#c8cad0',2,'#dddfe6')+label('Notes',43,137))
    const w=clamp(len(a)*43+84,247,397),x=(W-w)*.5,t=safeY(x,H*.326,w,92)
    s+=at(x,t,path('M42 80 Q25 94 -7 95 Q7 81 6 60','none',0,white)+rect(0,0,w,92,44,white)+type(a,w*.5,45,43,black,550,w-52))
  }
  if(id===20){
    s=full()
    const pill=(x,y,w,msg,icon)=>{
      const h=72
      let p=panel(0,0,w,h,36,'#dfe3e6')
      for(let i=0;i<8;i++)p+=rect(2,2,w-4,h-4-i*4.1,Math.min(35,(h-4-i*4.1)/2),white,'opacity=".22"')
      p+=line(31,5,w-31,5,white,2.3,'opacity=".93"')
      if(icon===1)p+=symbol('M0 3 H5 C12 3 14 21 20 21 H25 M21 17 L25 21 L21 25 M0 21 H5 C11 21 14 3 20 3 H25 M21 0 L25 3 L21 7',22,22,1.13,accent,'none',2.6)
      if(icon===2)p+=path('M14 36 L36 15 V57Z','none',0,'#a6abb2')
      p+=type(msg,w*.5+(icon?16:0),h*.5,30,accent,670,w-(icon?77:34))
      return at(x-w*.5,y,p)
    }
    const firstY=fy-fh*.6 > H*.51?H*.084:Math.min(Math.max(fy+fh*.61+30,H*.275),H*.554)
    s+=pill(426,firstY,309,a,1)+pill(492,firstY+H*.114,258,b,2)+pill(176,firstY+H*.187,238,'Journal',0)+pill(725,firstY+H*.206,283,'Walk around',0)+pill(431,firstY+H*.316,273,'Hit play',0)
  }
  return s
}

// Lettering layouts use real text nodes. Width estimates are only for breaking lines.
function typeLayouts(id, c) {
  const { W, H, fx, fy, fw, fh, accent, paper, ink, photo, text, path, circle, star, group } = c;
  const a = String(c.a || '').trim(), b = String(c.b || '').trim();
  const out = [photo(0, 0, 0, W, H, 0, 0, 'focus')];
  const clip = (v, low, high) => Math.max(low, Math.min(high, v));
  const units = s => Array.from(s).reduce((u, l) => u + (
    /\s/u.test(l) ? .28 : /[liI1'’!|.,:;]/.test(l) ? .31 : /[WwMm@]/.test(l) ? .9 :
    /[A-Z]/.test(l) ? .72 : /[\x20-\x7f]/.test(l) ? .57 : 1
  ), 0);
  const label = (s, x, y, size, width, color = accent, bold = 700, family = 'sans', ratio = 1, attr = '') => {
    if (!s || size <= 0) return '';
    const length = Math.min(width, size * units(s) * ratio);
    const fs = Math.min(size, length / (Math.max(.1, units(s)) * ratio * .83));
    return text(s, x, y + fs * .335, fs, color, bold, 'middle', family,
      'textLength="' + length + '" lengthAdjust="spacingAndGlyphs" ' + attr);
  };
  const rotate = (body, angle, x, y) => group(body, 'rotate(' + angle + ' ' + x + ' ' + y + ')');
  const tokens = s => s.trim() ? s.trim().split(/\s+/u) : [];
  // Split at words where possible, otherwise break long titles at grapheme boundaries.
  function split(s, n, breakWord = false) {
    if (!s) return [];
    let list = tokens(s), glue = ' ';
    if (list.length === 1 && (breakWord || /[\u3000-\u9fff\uac00-\ud7a3]/u.test(s))) {
      list = typeof Intl !== 'undefined' && Intl.Segmenter ?
        Array.from(new Intl.Segmenter('zh', {granularity:'grapheme'}).segment(s), v => v.segment) : Array.from(s);
      glue = '';
    }
    const lines = [];
    for (let remaining = Math.min(n, list.length); remaining > 1; remaining--) {
      const target = units(list.join(glue)) / remaining;
      let k = 1;
      while (k <= list.length - remaining &&
        Math.abs(units(list.slice(0, k+1).join(glue)) - target) <
        Math.abs(units(list.slice(0, k).join(glue)) - target)) k++;
      lines.push(list.splice(0,k).join(glue));
    }
    return lines.concat(list.join(glue));
  }
  const face = {x0:fx-fw*.55-22, x1:fx+fw*.55+22, y0:fy-fh*.55-20, y1:fy+fh*.55+20};
  const hits = (x0,x1,y0,y1) => x1 > face.x0 && x0 < face.x1 && y1 > face.y0 && y0 < face.y1;
  // Pack the design into one uninterrupted strip. Preserve its ideal size when possible.
  function band(height, x0, x1, preferred, high = false) {
    const boundary = 38;
    let yrange = [boundary, H-boundary];
    const target = clip(preferred, boundary + height/2, H-boundary-height/2);
    if (hits(x0, x1, target-height/2, target+height/2)) {
      const upper = face.y0-boundary, lower = H-boundary-face.y1;
      const up = high ? upper >= .44*height || upper > lower :
        (lower < .83*height && upper > lower) || (upper >= height && target < fy);
      yrange = up ? [boundary, face.y0] : [face.y1, H-boundary];
    }
    const dh = Math.min(height, Math.max(36, yrange[1] - yrange[0]));
    return {cy:clip(target, yrange[0]+dh/2, yrange[1]-dh/2), k:dh/height};
  }
  // Solid paper star with either printer's stripes or an inset running stitch.
  function patch(x,y,r,rot,color,stripe) {
    const poly = radius => Array.from({length:10}, (_,i) => {
      const t = (i*.2-.5)*Math.PI, d = radius*(i%2?.445:1);
      return [d*Math.cos(t),d*Math.sin(t)];
    });
    const outline = p => 'M' + p.map(q => q.join(',')).join('L') + 'Z';
    const p = poly(r);
    let body = path(outline(p), '#9F355E', 3, color);
    if (stripe) {
      for(let y0 = -r+9; y0 < .82*r; y0 += 10) {
        const cuts=[];
        p.forEach(([x1,y1],i) => {
          const [x2,y2] = p[(i+1)%p.length];
          if ((y1 > y0) !== (y2 > y0)) cuts.push(x1+(x2-x1)*(y0-y1)/(y2-y1));
        });
        cuts.sort((a,b)=>a-b);
        for(let j=0; j+1<cuts.length; j+=2) {
          body += path('M'+cuts[j]+','+y0+'H'+cuts[j+1], '#933455', 3, 'none', 'opacity=".55"');
        }
      }
    } else {
      body += path(outline(poly(r*.82)), '#FFE4D9', 2.2, 'none', 'stroke-dasharray="5 6"');
    }
    return group(body,'translate('+x+' '+y+') rotate('+rot+')');
  }

  if (id === 21) {
    const lines = [...split(a,2),...split(b,1)];
    const x = fx < W*.38 ? W-247 : 247;
    const {cy,k} = band(335,x-218,x+218,H*.73);
    const fs = k * Math.min(75, 440/Math.max(1,...lines.map(units)), 258/Math.max(1,lines.length));
    const step = fs*1.08;
    lines.forEach((s,i) => out.push(label(s,x,cy+(i-lines.length/2)*step,fs,428,accent,830,'heavy')));
    out.push(label('>>',x,cy+lines.length*step/2+9*k,fs*.99,145,accent,800,'heavy'));
  }
  if (id === 22) {
    const {cy,k} = band(645,36,W-36,H*.29,true);
    const pieces = split(a,4,true), v=split(b,2);
    if (tokens(b).length >= 2) v.splice(0,v.length,tokens(b)[0],tokens(b).slice(1).join(' '));
    const baseline = cy - 305*k;
    if (pieces.length === 4) {
      // Treat each letter as an independent, editable piece of type.
      const cells = [[235,331,482,386],[440,135,293,248],[573,281,416,303],[731,465,334,254]];
      pieces.forEach((s,i) => {
        const [x,y,size,width] = cells[i];
        out.push(label(s,450+(x-450)*(.70+.30*k),baseline+y*k,size*k,width,accent,630));
      });
      out.push(label(v[0],452,baseline+457*k,161*k,202,'#FFCEF8',750,'heavy'));
    } else {
      out.push(label(a,450,baseline+227*k,335*k,795,accent,700,'heavy'));
      out.push(label(v[0],450,baseline+455*k,120*k,560,'#FFCEF8',750,'heavy'));
    }
    out.push(label(v[1],450,baseline+596*k,42*k,610,accent,700));
  }
  if (id === 23) {
    const {cy,k}=band(235,25,854,H*.51);
    const small = Math.min(83*k, 600/Math.max(.1,units(b)));
    const large = Math.min(142*k, 625/Math.max(.1,units(a)));
    const edge = 157+large*units(a);
    out.push(label(b,30+small*units(b)/2,cy-68*k,small,600,accent,440));
    out.push(label(a,157+large*units(a)/2,cy+42*k,large,625,accent,860,'heavy'));
    const x=edge+36*k, y=cy+42*k-large*.24;
    out.push(circle(x,y,25*k,'none','stroke="'+accent+'" stroke-width="'+4*k+'"'));
    for(let i=0;i<3;i++) {
      out.push(rotate(path('M'+(x-13*k)+','+y+'h'+26*k,accent,4*k),i*60,x,y));
    }
  }
  if (id === 24) {
    const lines = [...split(a,2), ...split(b,1)];
    const x = fx < 450 ? 672 : 221;
    const {cy,k} = band(531,x-169,x+169,H*.505);
    lines.forEach((s,i) => {
      const y = cy+(i-(lines.length-1)/2)*180*k;
      out.push(label(s,x,y,(i===lines.length-1 ? 156:144)*k,330,accent,550,'sans',.75));
    });
  }
  if (id === 25) {
    const lines = [...split(a,3),...split(b,3)];
    const {cy,k} = band(708,50,850,H*.54);
    const step = k*Math.min(134, 679/Math.max(1,lines.length));
    const size = Math.min(step*.97,564/Math.max(1,...lines.map(units)));
    out.push(patch(130,cy-126*k,101*k,-12,'#DD7899',false));
    out.push(patch(773,cy+18*k,115*k,12,'#E988AB',false));
    lines.forEach((s,i) => {
      const shift = (i-(lines.length-1)/2)*step;
      const w = Math.abs(shift+126*k)<134*k || Math.abs(shift-18*k)<139*k ? 446 : 588;
      out.push(label(s,450,cy+shift,size,w,accent,690));
    });
  }
  if (id === 26) {
    const lines=split(a,3,true);
    const {cy,k}=band(595,82,819,H*.48);
    const size = Math.min(164, 385/Math.max(1,...lines.map(units)))*k;
    out.push(patch(450+208*k,cy-150*k,131*k,9,'#EF899E',true));
    out.push(patch(450-209*k,cy+148*k,113*k,-11,'#FF6D7B',false));
    lines.forEach((s,i) => {
      const ty=cy+(i-(lines.length-1)/2)*size*.91;
      const tx=450+[1,23,-15][i]*k;
      out.push(rotate(label(s,tx,ty,size,401,accent,900,'heavy',1.02,
        'stroke="'+accent+'" stroke-width="'+3*k+'" stroke-linejoin="round"'),[-7,5,-9][i],tx,ty));
    });
    out.push(star(450-200*k,cy-140*k,60*k,accent,8,8));
    out.push(star(450+195*k,cy+65*k,56*k,accent,9,-6));
    const captionY = hits(130,770,.86*H,.975*H) ? cy+266*k : .913*H;
    out.push(label(b,450,captionY,32,616,paper,570,'mono'));
  }
  if (id === 27) {
    const rows = [...split(a,2), ...split(b,1)];
    const side = fx < 440 ? 1 : 0;
    const {cy,k}=band(712,36,865,H*.46);
    const fs = Math.min(164*k, 705/Math.max(1,...rows.map(units)));
    rows.forEach((s,i) => {
      const left = i === rows.length-1 ? (side?47:168) : (side?142:47);
      const width = Math.min(850-left,units(s)*fs);
      const y = cy+(i-(rows.length-1)/2)*251*k;
      out.push(label(s,left+width/2,y,fs,width,accent,705));
    });
  }
  if (id === 28) {
    const size = clip(fw*.132, 34, 66);
    const from = fy + fh*.17;
    const step = Math.min(size*1.29,(H-from-size*.89)/7.3);
    const shifts=[0,.14,-.12,.24,-.05,.09,-.2,.21];
    if (step > 0) for (const side of [-1,1]) {
      const total = Math.max(1,Math.min(8,Math.floor(8*step/(size*.99))));
      for(let i=0;i<total;i++) {
        const x = clip(fx+side*(fw*.395+size*shifts[i]+i*2),42,W-42);
        const y = from+Math.max(size,step)*i;
        out.push(rotate(label(a,x,y,size*(.81+i*.04),Math.min(size*1.4,fw*.32),accent,680),
          side*[-5,13,-17,7,-1,22,4,-16][i],x,y));
      }
    }
    const side = fx >= 450 ? -1 : 1;
    const x = side===1 ? 727:173;
    let y = clip(fy-fh*.6,96,H*.32);
    if (hits(x-131,x+131,y-58,y+58)) y = face.y0 > 170 ? face.y0-67 : Math.min(H-145,face.y1+122);
    let dots='';
    for(let row=-4;row<=4;row++) for(let col=-11;col<=11;col++) {
      const dx=10*col+(row%2)*5,dy=10*row;
      if ((dx/116)**2+(dy/47)**2<1) dots+=circle(dx,dy,1.7,'#215053','opacity=".3"');
    }
    const bubble='<ellipse rx="121" ry="54" fill="'+accent+'"/>'+dots+label(b,0,0,36,203,ink,590,'mono');
    out.push(group(bubble,'translate('+x+' '+y+') rotate('+(side*7)+')'));
    out.push(circle(x-side*84,y+67,19,accent),circle(x-side*127,y+97,11,accent));
  }
  if (id === 29) {
    const words = [...split(a,2),...split(b,3)];
    const sizes = [74,70,72,72,68], centers = [270,700,159,635,333];
    const occupied=[];
    words.forEach((s,i) => {
      let x=centers[i], y=H*(.122 + i*.73/Math.max(1,words.length-1)), w=339;
      if (hits(x-w/2,x+w/2,y-43,y+43)) {
        const left=face.x0-50, right=W-face.x1-50;
        const useLeft = (i%2 ? right<135 && left>right : left>=135 || left>right);
        w = Math.max(30,Math.min(w, useLeft ? left : right));
        if(w<92) {
          const {cy}=band(85,0,W,y);
          y=cy; w=334;
        } else x = useLeft ? face.x0-w/2-9 : face.x1+w/2+9;
      }
      x = clip(x,32+w/2,W-32-w/2);
      const fs = Math.min(sizes[i], w/Math.max(1,units(s)));
      occupied.push([x,y,fs*units(s)/2+38,fs/2+38]);
      out.push(label(s,x,y,fs,w,accent,560));
    });
    let n=0;
    for(const [x,t] of [[770,.13],[97,.35],[518,.87],[112,.68],[740,.48],[750,.78],[146,.91],[320,.56]]) {
      const y=t*H;
      if(n===3) break;
      if (hits(x-33,x+33,y-33,y+33) || occupied.some(([u,v,dx,dy])=>Math.abs(x-u)<dx && Math.abs(y-v)<dy)) continue;
      out.push(star(x,y,[32,29,34][n],accent,5,[11,-7,14][n++]));
    }
  }
  if (id === 30) {
    const glyphs = split(a,24,true);
    // Segment multi-word titles too. Use a narrower span with short titles.
    const letters = tokens(a).length > 1 ? Array.from(a) : glyphs;
    const n=letters.length;
    const span=Math.min(2.98, .47*Math.max(1,n-1));
    let cx=clip(fx,403,W-403), cy=clip(fy+fh*.25,461,H-174);
    let rx=329, ry=334;
    const intersects = () => letters.some((l,i)=>{
      const t=span*(i/Math.max(1,n-1)-.5);
      const x=cx+rx*Math.sin(t),y=cy-ry*Math.cos(t);
      return hits(x-56,x+56,y-56,y+56);
    });
    if(intersects()){
      const {cy:y,k} = band(522,25,W-25,H*.36,true);
      cx=W/2; cy=y+173*k; ry=329*k; rx=331*k;
    }
    const fs=clip(rx*span/Math.max(1,n-1)*1.05,16,131);
    letters.forEach((s,i) => {
      const t=n===1?0:span*(i/(n-1)-.5);
      const x=cx+rx*Math.sin(t), y=cy-ry*Math.cos(t);
      out.push(rotate(label(s,x,y,fs,fs,accent,840,'heavy'),t*180/Math.PI,x,y));
    });
    const ty=hits(43,510,H-161,H-45) ? 75 : H-92;
    out.push(label(b,260,ty,52,436,paper,550,'hand'));
    for (const [x,y,ang] of [[123,cy-326,10],[74,cy+95,-13],[811,cy+108,22]]) {
      if(y>44 && y<H-154 && !hits(x-28,x+28,y-28,y+28)) out.push(star(x,y,26,'#FFF29F',5,ang));
    }
  }
  return out.join('');
}

function journal(id,c){
 const {W,H,fx,fy,fw,fh,ink,paper,a,b,accent:A,photo:P,text:T,rect:R,path:D,line:L,circle:C,star:S,group:G}=c;
 const wh='#fff',k='#151618',rot=(s,d,x,y)=>G(s,`rotate(${d} ${x} ${y})`),move=(s,x,y)=>G(s,`translate(${x} ${y})`);
 const fit=(s,x,y,size,max,col=ink,bold=600,anchor='start',face='sans',att='')=>{
   if(!s)return '';
   const len=[...s].reduce((z,ch)=>z+(/[^\x00-\x7f]/.test(ch)?1.03:/[itrl j.]/.test(ch)?.33:/[A-Z]/.test(ch)?.78:.59),0);
   return T(s,x,y,Math.min(size,max/Math.max(.3,len)),col,bold,anchor,face,att);
 };
 const heart=(x,y,size,col)=>G(D('M0 13C-38 -13 -8 -26 0 -12 C9 -26 38 -13 0 13Z','none',0,col),`translate(${x} ${y}) scale(${size/32})`);
 const dot=(x,y)=>[0,1,2].map(i=>C(x+12*i,y,3,ink)).join('');
 const frame=(index,x,y,w,h,d,label='')=>rot(R(x+3,y+5,w,h,1,'#17191a','opacity=".16"')+R(x,y,w,h,1,wh)+P(index,x+12,y+12,w-24,h-64,1)+fit(label,x+w/2,y+h-17,25,w-26,ink,500,'middle','hand'),d,x+w/2,y+h/2);
 let s='';
 const titlebar=(x,y,w,label)=>R(x,y,w,73,12,wh)+C(x+42,y+36,25,A)+S(x+42,y+36,17,wh,4)+fit(label,x+81,y+45,24,w-153,k,650)+dot(x+w-51,y+37);
 switch(id){
 case 31:{
  let m=H*.53;
  s=P(0,0,0,W,m)+P(1,0,m,W,H-m);
  for(let j=0;j<9;j++){let u=j/8; s+=S(620-358*u+29*Math.sin(u*6.28),m+H*(u-.5)*.46,15+15*Math.sin(u*3.14),A,5,-18+j*23)}
  s+=fit(a,643,m-.222*H,34,220,wh,700,'start','hand')+fit(b,222,m+.24*H,34,191,wh,700,'end','hand');
  break}
 case 32:{
  s=R(0,0,W,H,0,wh);
  for(let j=0;j<4;j++)s+=P(j,j%2*452,Math.floor(j/2)*(H/2+2),448,H/2-2);
  s+=R(237,H*.301+4,430,H*.398,12,k,'opacity=".14"')+R(235,H*.301,430,H*.398,12,wh)+titlebar(237,H*.301,426,a)+P(0,235,H*.301+69,430,H*.398-130)+heart(268,H*.699-31,34,A)+fit(b,302,H*.699-23,22,310,k,600)+dot(603,H*.699-30);break}
 case 33:{
  let m=H*.5;
  s=R(0,0,W,H,0,wh)+P(0,0,0,W,m-72)+P(1,0,m+72,W,m-72);
  s+=move(heart(42,0,37,A)+D('M81 13l5 -9a17 17 0 1 1 9 10Z M130 -14H170L141 18L139 -1Z M139 -1L170 -14 M840 19V-17H870V19L855 9Z',ink,3)+dot(790,0),0,m-34);
  s+=P(0,24,m+2,52,52,26)+fit(a,90,m+22,23,600,ink,700)+fit(b,90,m+50,22,640,ink,400);break}
 case 34:{
  let x=fx>450?42:610, side=x===42?600:42;
  s=P(0,0,0,W,H)+R(0,0,W,H,0,'#11100E','opacity=".16"')+frame(1,x,66,236,274,x<100?-6:6,'film 01')+frame(2,side,H-363,244,295,side<100?-7:5,'film 02');
  let baseline=clamp(Math.max(fy+fh*.65+115,H*.57),442,H-390);
  s+=fit(a,450,baseline,174,828,A,400,'middle','serif','font-style="italic" paint-order="stroke" stroke="#221B15" stroke-opacity=".2" stroke-width="3" letter-spacing="-3"')+fit(b,453,baseline+60,30,530,wh,500,'middle','mono','letter-spacing="1"');
  s+=L(43,baseline+51,155,baseline+51,wh,1)+L(740,baseline+51,855,baseline+51,wh,1);break}
 case 35:{
  s=P(0,0,0,W,H)+R(33,45,834,58,13,'#f7f7f6')+R(200,55,510,38,7,'#E6E6E8')+fit(a,455,82,23,446,ink,500,'middle');
  ['#F96B59','#F6C34A','#32CB6A'].forEach((v,i)=>s+=C(61+i*25,75,8,v));
  let right=fx<450;
  s+=frame(1,right?636:41,142,223,258,right?8:-8,'01')+frame(2,right?52:608,H-479,231,272,-6,'02');
  const writeTag=(u,x,y)=>R(x,y,265,43,12,A)+fit(u,x+132,y+29,26,238,wh,600,'middle');
  s+=writeTag(a,right?41:568,H*.44)+writeTag(b,right?69:536,H*.44+50)+R(0,H-147,900,147,0,'#f2f2f5')+R(33,H-134,834,65,19,wh)+T('ᴀA',54,H-92,25,ink)+fit(b,449,H-92,27,615,k,500,'middle')+T('↻',809,H-90,33,ink);
  s+=move(D('M113 0l-18 17 18 17 M268 0l18 17 -18 17 M435 13v22h36v-22 M453 -3v26 M441 9l12-12 12 12 M601 8q22-6 30 5q12-11 31-5v26q-19-5-31 3q-9-8-30-3Z M631 13v24',A,3)+R(793,2,29,26,5,'none',`stroke="${A}" stroke-width="3"`)+R(784,10,29,26,5,'#f2f2f5',`stroke="${A}" stroke-width="3"`),0,H-54);break}
 case 36:{
  s=R(0,0,W,H,0,'#f4f3ee')+R(26,23,848,H-46,34,wh)+fit(a,62,98,64,615,k,700)+T('＋',829,99,54,A,500,'end');
  for(let i=0;i<7;i++){let x=109+i*114;s+=T('MTWTFSS'[i],x,151,19,i===2?A:'#828287',500,'middle','mono')+(i===2?C(x,189,29,A):'')+T(String(12+i),x,199,28,i===2?wh:k,500,'middle')}
  let step=(H-407)/9;
  for(let i=0;i<10;i++){let y=260+step*i;s+=L(131,y,843,y,'#DCDDE1',1)+T(('0'+(9+i)).slice(-2)+':00',108,y+6,19,i===4?A:'#73747A',500,'end')}
  s+=L(130,260+4*step,843,260+4*step,A,1.7)+C(131,260+step*4,5,A);
  for(let i=0;i<3;i++){let x=i===1?490:151,y=246+step*i*3.21; s+=rot(P(i,x,y,329,step*3.05,24)+R(x+12,y+17,64,34,17,wh)+T('0'+(i+1),x+44,y+41,21,A,700,'middle','mono'),[-3,4,-2][i],x+164,y+step*1.525)}
  s+=fit(b,450,H-56,26,634,A,550,'middle');break}
 case 37:{
   s=P(0,0,0,W,H)+titlebar(86,70,705,a)+R(83,H-222,707,92,10,wh)+fit(b,163,H-164,31,486,k,650)+heart(724,H-173,39,A);
   const flower=(x,y,r,col)=>{for(let i=0;i<5;i++){let u=i*Math.PI*.4;s+=C(x+Math.cos(u)*r*.54,y+Math.sin(u)*r*.54,r*.43,col)}s+=C(x,y,r*.28,'#FFE572')};
   flower(788,141,63,A);flower(77,H-187,58,'#ffffee');flower(168,178,30,A);flower(817,H-247,46,A);
   s+=S(90,239,31,wh,4)+S(738,H-278,37,wh,4)+S(709,53,24,wh,4);break}
 case 38:{
   s=P(0,0,0,W,H)+frame(1,46,H-470,257,352,-9,b)+frame(2,207,H-596,217,244,7,'02');
   s+=move(D('M0 0Q64 -28 46 -60C30 -85 7 -31 113 -50 M95 -63L116 -51L100 -32',wh,4)+heart(127,-76,29,A),83,H-645);
   s+=fit(a,862,H-187,77,455,wh,900,'end','heavy')+fit(b,860,H-109,68,465,A,900,'end','heavy')+S(770,H-314,38,A,4)+S(821,H-360,19,wh,4);break}
 case 39:{
  s=P(0,0,0,W,H);
  const y=fy-.55*fh>334?60:H-356;
  s+=move(rot(D('M25 141 q184 -16 606 5',A,21)+fit(a,21,128,109,662,wh,950,'start','heavy','letter-spacing="-2"')+R(34,190,545,86,0,'none',`stroke="${wh}" stroke-width="2"`)+fit(b,302,253,62,494,wh,800,'middle'),-4,330,130),44,y);
  for(const x of [34,579])for(const v of [190,276])s+=move(rot(R(x-7,v-7,14,14,2,wh),-4,330,130),44,y);
  s+=S(738,y+195,52,'#FFDF4F',4)+S(802,y+135,24,wh,4);
  for(let x=729;x<820;x+=49)s+=rot(R(x,y+32,42,67,21,wh)+C(x+11,y+65,11,k),9,x+19,y+61);
  break}
 case 40:{
  let x=fx<450?683:61;
  s=P(0,0,0,W,H)+rot(R(x,H*.12,151,469,2,k)+[0,1,2].map(j=>P(0,x+9,H*.12+11+150*j,133,143)).join(''),x<100?-9:9,x+76,H*.12+230);
  s+=move(R(351,0,418,76,38,A)+fit(a,560,49,32,376,wh,600,'middle')+R(125,86,650,88,44,wh)+fit(b,166,141,29,435,ink,450)+L(613,109,613,151,A,3)+C(729,130,33,A)+D('M729 147 V114 M713 130 L729 114L745 130',wh,5),0,H*.69);break}
 }
 return s;
}

// Both the browser and the CLI use these scene-specific instructions.
const interactionBriefs={
  1:'让随身听在画面下部配合手势，耳机线从双耳边缘垂下，经过手或配件时有一小段被遮住，再从另一侧出现接入播放器。耳塞贴耳，线不切过眼唇。',
  18:'上下呼应的隔空投送通知。邀请框与选择条分离，手指或物件的尖端压过按钮边缘，选择处有一圈触碰反馈。文字始终可读。',
  20:'把圆角标签分布在人物左右与不同高度，手或随身物触到的那枚有点亮反馈。从手势沿身体外轮廓走到另一侧，允许衣袖遮住一枚标签的边，不盖住字。',
  22:'大字横跨画幅上部，接近头发或手臂处让人物压在局部字形前面。其余字保持清晰，副标题换到衣服或下半画面形成前后层次。',
  26:'用横跨照片的杂志剪贴字，字与衣袖或手指产生局部遮挡。让配饰或花朵作为字间的连接点，再把短副题放到另一高度。',
  29:'把短句拆成词组，沿人物两侧错落散开。手写线从手势或道具延伸，经过衣服时先从人物后经过，再在前景露出，形成有起点与终点的一条线。'
};
function interactionPrompt(p){
  if(!p.interaction)return '';
  const pt=p.touch?'互动落点在成片左起'+Math.round(p.touch[0]*100)+'%、上起'+Math.round(p.touch[1]*100)+'%附近，以照片真实手势或道具边缘为准。':'观察主图中真实的手势、视线和配饰，选择一个明确的接触点。';
  return [interactionBriefs[p.id]||'保留版式的阅读顺序，使局部装饰和人物或道具发生一次清楚的前后遮挡。',pt,
    '按成片需要安排前景、主体、背景。展现同一个人的原动作，允许衣服局部承载文字，保持五官和关键指尖可辨，避免把所有元素挤在同一角。',
    p.direction||''].join('\n').trim();
}

// One anchored gesture per layout. Behind / subject / front are independent SVG layers.
// Coordinates coming from touch and foreground are normalized on the final crop.
function interactionLayout(id,c,o,restore){
 const {W,H,fx,fy,fw,fh,photo,text,path,circle,line,group,rect,star,accent:a}=c;
 const title=String(c.a).trim(),sub=String(c.b).trim();
 const paper='#FFFEF6',blue='#72F9F4',ink='#152339',cream='#FFF6BD';
 const at=(s,x,y,r=0,k=1)=>group(s,`translate(${x} ${y}) rotate(${r}) scale(${k})`);
 const pt=o.touch,fg=o.foreground?.length>0;
 const side=fx>=450?-1:1;
 const x=pt?pt[0]*W:clamp(fx+side*(fw*.64+65),110,W-110);
 const y=pt?pt[1]*H:clamp(id===22?fy-fh*.76:fy+fh*.67+H*.20,100,H-170);
 const units=s=>[...s].reduce((n,g)=>n+(/[^\u0000-\u007F]/.test(g)?1.06:/[wWmM@%]/.test(g)?.90:/[ilI .,'!]/.test(g)?.31:/[A-Z]/.test(g)?.72:.57),0);
 const type=(s,X,Y,size,max,col=paper,f='sans',w=700,r=0,extra='')=>{
  const em=Math.min(size,max/Math.max(.2,units(s)));
  return s?at(text(s,0,em*.31,em,col,w,'middle',f,extra),X,Y,r):'';
 };
 const rim='paint-order="stroke fill" stroke="#210D11" stroke-width="3" stroke-opacity=".32"';
 const italic='font-style="italic" '+rim;
 const gleam=(X,Y,r,col=cream,ang=0)=>at(path('M0 -24 Q2 -2 18 0Q2 2 0 24Q-2 2 -18 0Q-2 -2 0 -24Z','none',0,col),X,Y,ang,r/20);
 const heart=(X,Y,s,col,ang=0)=>at(path('M0 18C-5 12 -24 1 -18 -12Q-12 -23 0 -11Q13 -23 18 -12C24 1 5 12 0 18Z','none',0,col),X,Y,ang,s/20);
 const badge=(X,Y,w,r=0)=>{
   if(o.sticker){
    const h=w*o.sticker.h/o.sticker.w;
    return at(`<image x="${-w/2}" y="${-h/2}" width="${w}" height="${h}" xlink:href="${o.sticker.href}"/>`,X,Y,r);
   }
   return at(Array.from({length:6},(_,i)=>at(circle(0,-24,20,'#F34D53'),0,0,i*60)).join('')+circle(0,0,13,cream),X,Y,r,w/100);
 };
 const inFace=(cx,cy,w,h)=>Math.abs(cx-fx)<w*.5+fw*.60+8&&Math.abs(cy-fy)<h*.5+fh*.62+8;
 const shiftY=(cx,cy,w,h)=>{
   const ys=[cy,fy-fh*.67-h/2-18,fy+fh*.67+h/2+18].map(n=>clamp(n,h/2+20,H-h/2-20));
   const score=t=>Math.abs(t-cy)+(inFace(cx,t,w,h)?2*H:0);
   return ys.sort((m,n)=>score(m)-score(n))[0];
 };
 const base=photo(0,0,0,W,H);
 let back='',front='';
 if(id===29){
   // A flowing path switches from behind the waist to the front of the outfit.
   const f=clamp(fx,290,610),mid=clamp(fy+fh*.52+H*.17,H*.42,H*.75);
   const ext=clamp((H-mid)*.52,140,320);
   const cx=clamp(x,148,W-148),cy=shiftY(cx,clamp(y-.2*H,121,H-125),265,153);
   if(o.sticker)front+=badge(cx,cy,287);
   else {
     const sy=cy+35;
     back+=path(`M${cx} ${sy} Q${x-74} ${y-65} ${x} ${y}`,a,4);
     front+=star(cx,cy,44,cream,5,12)+gleam(cx+58,cy-26,13);
   }
   front+=star(x-26,y-14,10,cream,5,-13)+gleam(x+35,y-37,17,paper);
   const L=clamp(f-300,70,330),R=clamp(f+244,510,840);
   back+=path(`M${x} ${y} C${x-128} ${y-100} ${Math.max(-68,L-284)} ${mid-192} ${Math.max(37,L-146)} ${mid-103} S${R+25} ${mid-126} ${R-5} ${mid-4} Q${R-26} ${mid+90} ${L} ${mid+ext*.48}`,paper,4.2);
   front+=path(`M${L} ${mid+ext*.48} C${L-151} ${mid+ext*.5} ${L-134} ${mid+ext*.78} ${L} ${mid+ext*.81} S${R+51} ${mid+ext*.43} ${R-54} ${mid+ext+65}`,paper,4.2);
   front+=star(R-54,mid+ext+65,32,cream,5,8)+gleam(R-107,mid+ext+85,13);
   const words=[title,sub].filter(Boolean).join(' ').split(/\s+/);
   if(words.length>4)words.splice(3,words.length-3,words.slice(3).join(' '));
   const points=[[L+24,mid-207,85,245,-12],[R-18,mid-143,70,138,11],[L-52,mid+86,67,195,-8],[R-177,mid+ext*.97,88,339,-10]];
   words.forEach((word,i)=>{
     const [tx,ty,size,w,rot]=points[i],xx=clamp(tx,w/2+30,870-w/2);
     front+=type(word,xx,shiftY(xx,ty,w,size),size,w,i===3?cream:paper,'sans',800,rot,rim);
   });
   front+=gleam(L-93,mid-271,19,a)+gleam(L-60,mid-286,10,paper)+star(R-17,mid+51,18,a,5,20);
 } else if(id===22){
   // Set a large single headline and let the hand cross its baseline.
   let fs=Math.min(343,773/Math.max(.5,units(title)));
   let by=clamp((pt?y:fy-fh*.72)+fs*.145,fs*.79+26,H-52);
   let center=439;
   const covered=(cx,cy)=>o.foreground?.some(poly=>{
     let inPoly=false;
     for(let i=0,j=poly.length-1; i<poly.length; j=i++){
       const [ax,ay]=poly[i],[bx,by]=poly[j],v=cy/H;
       if((ay>v)!==(by>v) && cx/W < (bx-ax)*(v-ay)/(by-ay)+ax) inPoly=!inPoly;
     }
     return inPoly;
   });
   const headCovered=fg && [0,-1,1].every(sign=>covered(fx+sign*.30*fw,fy)&&covered(fx,fy+sign*.26*fh));
   if(!headCovered){
     // Fit the title into the band nearest the contact point before changing sides.
     const top=fy-fh*.65-12,bottom=fy+fh*.65+12;
     const min=26, max=H-45;
     const bands=[[min,top],[bottom,max]].filter(([l,r])=>r-l>56);
     if(bands.length){
       const cost=([l,r])=>Math.max(l-y,0,y-r)+(r-l<120?110:0);
       const [l,r]=bands.sort((a,b)=>cost(a)-cost(b))[0];
       fs=Math.min(fs,(r-l)/.82);
       const aim=pt?y:fy-fh*.72;
       if(pt && y<fy && y>l+80)fs=Math.min(fs,(y-l)/.71);
       by=clamp(aim+fs*.10,l+fs*.79,r);
       const half=Math.min(421,units(title)*fs*.53);
       center=clamp(450+(x-450)*.28,half+24,876-half);
     }
   }
   back+=text(title,center,by,fs,a,900,'middle','serif','letter-spacing="-4" '+rim);
   const sx=clamp(fx+60,290,635),sy=shiftY(sx,by>H*.56?H*.16:Math.max(H*.635,by+158),450,150);
   const subInk=parseInt(a.slice(1,3),16)>220 ? paper : blue;
   front+=type(sub,sx,sy,162,436,subInk,'serif',400,-13,italic);
   if(sub)front+=at(path('M-177 92 Q-32 43 169 76 Q71 64 -25 98',subInk,4),sx,sy,-13);
   if(pt&&!headCovered&&!inFace(x,y-20,15,20))front+=gleam(x,y-21,16,paper);
 } else if(id===20){
   const dark=(parseInt(a.slice(1,3),16)*.299+parseInt(a.slice(3,5),16)*.587+parseInt(a.slice(5),16)*.114)<142;
   const selected=dark?blue:a,txt=dark?a:ink;
   const panel=(cx,cy,w,h,col,body,rot=0)=>at(rect(-w/2-1,4-h/2,w+2,h+4,h/2,'#07162A','opacity=".22"')+
     rect(-w/2,-h/2,w,h,h/2,col,'opacity=".97" stroke="#FFFFFF" stroke-width="1.6"')+
     path(`M${-w/2+34} ${-h/2+6}H${w/2-34}`,paper,2,'none','opacity=".8"')+body,cx,cy,rot);
   const X=clamp(x,162,738),Y=shiftY(X,y>H*.54?y+87:y-201,275,74);
   back+=path(`M${X} ${Y}Q${x-28} ${(Y+y)/2} ${x} ${y}`,selected,3);
   front+=panel(X,Y,281,75,'#FFFFFF',circle(-100,0,9,'#19C37D')+type(title,12,0,33,189,txt));
   front+=at(path('M-12 -28l-6 -17 M-33 -16l-12 -9 M6 -26l8 -17',selected,4.6),x,y);
   const waist=shiftY(fx,clamp(fy+fh*.65+H*.155,H*.44,H*.72),W,103);
   const flip=fx<450?-1:1,xx=clamp(fx-flip*231,205,695);
   const body=path('M-142 -1l10 11 23 -25',txt,5)+type(sub,15,0,37,209,txt);
   back+=panel(xx,waist,378,91,selected,body,-5*flip);
   const right=clamp(fx+flip*193,93,807);
   back+=panel(right,waist+65,149,91,'#F5F7F9',rect(-17,-16,11,32,3,txt)+rect(6,-16,11,32,3,txt),8*flip);
   const cx=right+18*flip,cy=waist+86;
   front+=at(path('M0 0L3 62L19 46L31 71L45 64L32 40L52 37Z',paper,5,ink),cx,cy,-6);
 }
 else if(id===26){
   const fs=Math.min(242,813/Math.max(.5,units(title)));
   const cy=shiftY(450,clamp(y+fs*.56,H*.38,H*.81),820,fs*.95);
   const lineY=cy+fs*.29;
   back+=text(title,450,lineY,fs,a,800,'middle','serif','letter-spacing="-3" '+rim);
   const bx=clamp(x,82,818),by=clamp(y+7,85,H-90);
   back+=badge(bx,by,153,-14);
   const end=x>450?201:691;
   front+=type(sub,end,lineY+64,69,343,'#E72534','serif',500,-7,'font-style="italic" paint-order="stroke" stroke="#fff4d5" stroke-width="3.5"');
   front+=gleam(bx+72,by-46,21,cream,9)+gleam(bx+96,by-79,10,paper);
   front+=gleam(end+(x>450?164:-177),lineY+82,13,a);
   const bloomX=x>450?129:783;
   front+=badge(bloomX,shiftY(bloomX,cy-fs*.52-10,115,115),96,16);
 } else if(id===1){
   const t=c.tilt*Math.PI/180,dx=fw*.534;
   const ears=[-1,1].map(k=>[clamp(fx+dx*k*Math.cos(t),19,W-19),fy+.135*fh+k*dx*Math.sin(t)]);
   const joinX=clamp(fx+side*fw*.055,75,825),joinY=clamp(fy+fh*.88+41,120,H-164);
   const px=x<450?733:167,py=shiftY(px,H-168,276,258);
   const k=px>x?1:-1;
   const cable=(d)=>path(d,'#4D2533',7,'none','opacity=".20"')+path(d,paper,4.8);
   for(const [i,[u,v]] of ears.entries()){
     back+=cable(`M${u} ${v+9} C${u+(2*i-1)*7} ${v+75} ${joinX+(2*i-1)*22} ${joinY-71} ${joinX} ${joinY}`);
     front+=at(star(0,0,23,paper,5,10)+star(0,0,17,a,5,10)+line(0,12,0,27,paper,6),u,v,(i?11:-10)+c.tilt);
   }
   const r=clamp(fw*.133,22,59);
   back+=cable(`M${joinX} ${joinY} C${joinX} ${y-62} ${x+k*64} ${y-152} ${x+k*r} ${y-37} Q${x} ${y-57} ${x-k*r} ${y}`);
   // Two visible arcs, linked behind the tapped finger.
   if(fg)front+=cable(`M${x-k*r} ${y-16} Q${x-5*k} ${y-54} ${x+k*r} ${y-22}`);
   front+=at(rect(-4,-13,8,26,4,paper),joinX,joinY);
   front+=cable(`M${x-k*r} ${y} Q${x} ${y-42} ${x+k*r} ${y-1} C${x+k*137} ${y+127} ${px-57*k} ${py-247} ${px+12*k} ${py-99}`);
   front+=gleam(x+k*90,y-14,13,a);
   const card=rect(-115,-117,232,244,24,'#361628','opacity=".23"')+rect(-116,-123,232,243,23,a,'stroke="#FFFFFF" stroke-width="4"')+
    rect(-101,-107,202,120,12,'#361D28')+badge(0,-47,113,-8)+
    gleam(-76,-70,12)+gleam(70,-33,8)+type(title,-26,38,25,133,ink)+type(sub,67,38,14,56,ink)+
    line(-89,62,89,62,paper,4)+line(-89,62,-19,62,ink,4)+circle(-18,62,5,ink)+
    path('M-7 78V103L12 90Z M-42 82L-58 91L-42 100Z M42 82L58 91L42 100Z','none',0,ink);
   front+=at(card,px,py,7*k);
 } else if(id===18){
   const X=fx>=450?215:685;
   const Y=shiftY(X,fy-.06*H,353,149);
   const red=a;
   const h=clamp(y+45,83,H-90),u=clamp(x,82,818);
   const msg=rect(-175,-70,350,148,26,'#210816','opacity=".20"')+rect(-175,-74,350,148,26,'#FFFDF9','opacity=".97"')+
    type(title,0,-17,43,308,ink)+type(sub,0,30,25,306,ink,'sans',500);
   front+=at(msg,X,Y);
   const bend=clamp(2*u-X+(X<450?330:-330),45,855);
   for(const t of [.15,.31,.55,.78]){
    const px=(1-t)**2*X+2*t*(1-t)*bend+t*t*u,py=Y+(h-Y)*t;
    if(!inFace(px,py,46,46)&&Math.abs(py-Y)>99)back+=heart(px,py,14+20*t,paper,t*49-26)+heart(px,py,11+20*t,red,t*49-26);
   }
   const ring=(r,k,op)=>circle(u,h,r,'none',`stroke="${paper}" stroke-width="${k}" opacity="${op}"`);
   back+=ring(94,2,.48)+ring(75,3,.86)+circle(u,h,58,red)+heart(u,h,29,paper);
   front+=at(path('M-10 -68l-6 -23 M-32 -53l-20 -16 M19 -65l10 -24',paper,4.4),u-48,h+7,-26);
 }
 return base+group(back,'','data-layer="behind"')+restore(o.foreground)+group(front,'','data-layer="front"');
}

// Still life. Fixed artwork proportions, an independent object anchor, and native photo bounds.
function objectLayouts(id,c,options={},restore=()=>''){
 const {W,H,photo,group:G,text,rect:R,circle:O,path:P,line:L,star:S,accent:C,paper:F,ink:D}=c;
 const A=String(c.a),B=String(c.b),u=Math.min(1,H/1000),pt=options.touch;
 const px=pt?pt[0]*W:c.fx,py=pt?pt[1]*H:clamp(c.fy+c.fh*.45,H*.49,H*.61);
 const x=clamp(px,335*u,W-335*u),y=clamp(py,402*u,H-402*u);
 const g=(s,i=0,j=0,r=0,k=1)=>G(s,'translate('+i+' '+j+') rotate('+r+') scale('+k+')');
 const m=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join(''),dash='stroke-dasharray="9 10"';
 const p=(d,h=C,w=5,f='none',e='')=>P(d,h,w,f,e);
 const oval=(i,j,w,h,col=C,pen=4,fill='none',e='')=>'<ellipse cx="'+i+'" cy="'+j+'" rx="'+w+'" ry="'+h+'" fill="'+fill+'" stroke="'+col+'" stroke-width="'+pen+'" '+e+'/>';
 const units=s=>[...s].reduce((a,z)=>a+(/[^\x00-\x7F]/.test(z)?1.06:/[il.,' !]/.test(z)?.35:/[WMwm]/.test(z)?.95:/[A-Z]/.test(z)?.75:.6),0);
 const t=(s,i,j,z=50,w=490,h=F,f='sans',r=0,b=700,ex='')=>{
  const size=Math.min(z,w/Math.max(.5,units(s)));
  const extra=(f==='script'?'font-style="italic" ':'')+(ex||(h===D?'':'paint-order="stroke fill" stroke="#1a1324" stroke-opacity=".25" stroke-width="2.2"'));
  return s?g(text(s,0,size*.3,size,h,b,'middle',f==='script'?'serif':f,extra),i,j,r):'';
 };
 const title=(i,j,z=80,w=550,h=C,f='heavy',r=0,b=900,e='')=>t(A,i,j,z,w,h,f,r,b,e);
 const sub=(i,j,z=39,w=330,h=F,f='hand',r=0,b=600)=>t(B,i,j,z,w,h,f,r,b);
 const note=(i,j,r=0)=>g(title(0,0,61,380,C,'serif',0,500)+sub(0,59,34,330),i,j,r);
 const arc=(s,r,z,col=C,rev=false,spread=126,f='heavy')=>{
  let chars=[...s],q=Math.min(spread,chars.length*23),sz=Math.min(z,q*Math.PI*r/180/Math.max(1,chars.length)*1.08);
  return m(chars.length,i=>g(t(chars[i],0,rev?r:-r,sz,sz*1.2,col,f,0,850),0,0,(rev?-1:1)*q*((i+.5)/chars.length-.5)));
 };
 const heart=(i,j,k=1,h=C,r=0)=>g(p('M0 24C-12 14-37-6-21-19Q-9-29 0-14Q13-30 23-16C35 0 13 14 0 24Z',h,3,h),i,j,r,k);
 const joy=(i=0,j=0,k=1,h=F)=>g(oval(-38,-7,7,15,h,1,h)+oval(38,-7,7,15,h,1,h)+p('M-16 17Q0 38 16 17',h,6),i,j,0,k);
 const bow=(i,j,k=1,col=C)=>g(p('M0 0C-81-96-121 49 0 0C82-87 124 55 0 0M0 0Q-12 37-50 63M0 0Q16 53 69 38',col,6)+O(0,0,10,col),i,j,-9,k);
 const ray=(i,j,r=0)=>g(p('M0 0L-11-31M17 1L31-28M36 13L58-1',C,6),i,j,r);
 const plus=(i,j,h=C)=>L(i-12,j,i+12,j,h,3)+L(i,j-12,i,j+12,h,3);
 const ring=(r,h=C,w=3,ex='')=>O(0,0,r,'none','stroke="'+h+'" stroke-width="'+w+'" '+ex);
 const frame=(a,b,w,h,r,col=F,d=3,ex='')=>R(a,b,w,h,r,'none','stroke="'+col+'" stroke-width="'+d+'" '+ex);
 const ticks=(n,r,l,h=C)=>m(n,i=>g(L(0,-r,0,-r+(i%3?l:l*1.7),h,i%3?2:4),0,0,360*i/n));
 const split=s=>{let v=s.trim().split(/\s+/);if(v.length===1)v=[...s];let n=Math.ceil(v.length/2),j=/\s/.test(s)?' ':'';return [v.slice(0,n).join(j),v.slice(n).join(j)]};
 const [a1,a2]=split(A),fg=options.foreground||[];
 const badge=(n,r)=>p(m(n*2,i=>{let a=Math.PI*i/n,b=i%2?r:r*.9;return (i?'L':'M')+b*Math.cos(a)+' '+b*Math.sin(a)})+'Z',C,2,C);
 const sparks=(i,j)=>g(S(0,0,34,C,4)+S(43,39,15,F,4,-7)+O(-27,47,6,F),i,j);
 const scoop=(idx,i,j,w,h,slope=0,round=0)=>g(R(-w/2-4,-h/2-4,w+8,h+8,round+4,F)+photo(idx,-w/2,-h/2,w,h,round),i,j,slope);
 let base='',front='',s='',post='',rot=0;
 if(![41,45,49].includes(id))base=photo(0,0,0,W,H);
 switch(id){
 case 41:{
  const mid=H*.5;
  return photo(0,0,0,W,mid)+photo(1,0,mid,W,mid)+g(title(0,0,64,720,F,'sans',0,600)+sub(131,110,54,260,C,'hand',-4)+m(3,i=>R(56,155+48*i,24,24,3,'none','stroke="'+C+'" stroke-width="3"')+L(102,167+48*i,263-i*27,167+48*i,F,3))+p('M59 166l9 8 24-30'),450,mid,0,u);
 }
 case 42:
  s=title(0,-31,190,769,C,'heavy')+sub(214,72,67,300,'#ffaba7','script',-13)+S(319,-164,22,F,4)+L(-316,46,-218,46,C,5);break;
 case 43:
  s=title(-110,-93,169,515,C,'script',-11,400)+sub(62,86,163,561,C,'script',-10,400)+p('M-304 168C-244 111 49 219 239 119Q336 68 266 72Q231 73 202 102',C,3)+m(15,i=>L(-91+i*13,248,-91+i*13,248+(i%4?8:19),F,2));break;
 case 44:
  s=p('M-94 0Q-107-21-96-75C-135-133-68-159-49-121Q0-134 37-117C70-174 137-128 94-78Q105-32 95 0Z',D,6,F)+joy(0,-69,.81,D)+title(-156,-221,62,297,C,'hand',-16)+sub(186,248,43,265,F,'hand',-9)+ray(123,-89,23)+joy(-71,183,.66)+sparks(-226,89);
  post=[-72,72].map(i=>oval(i,1,29,24,D,5,F)+p('M'+(i-6)+' 8v12m13-12v12',D,3)).join('');break;
 case 45:{
  const forms=[ring(131,C,4,dash),p('M0-148L153 80H-153Z',C,4,'none',dash),frame(-137,-106,274,212,11,C,4,dash),oval(0,0,156,95,C,4,'none',dash)+L(-173,136,167,-130,C,4,dash)];
  return m(4,i=>{let xx=i%2*450,yy=Math.floor(i/2)*H/2;return photo(i,xx,yy,450,H/2)+g(forms[i],xx+225,yy+H/4,0,u)})+g(R(-217,-35,434,70,35,C)+title(-86,0,36,204,D)+sub(114,0,33,147,D,'mono'),450,H/2,0,u);
 }
 case 46:
  s=p('M-134-17C201-24 169-126-43-94C-223-67-61-8 80-108S68-222-36-179C-116-144-42-119 32-191S26-262-12-239Q-51-224 0-281',F,6)+S(0,-296,32,'#ffdb64')+m(12,i=>O(109*Math.cos(i*1.83)*(1-i/16),-46-18*i,8,[C,'#ffdc70','#79e6a2'][i%3]))+oval(0,0,146,33,F,5,'none',dash)+note(-72,266,-4);break;
 case 47:
  s=joy()+p('M-88-5Q-130-10-156-86l-5 21m5-21 13 8M90 18Q129 58 157-9l9 18M157-9l-14 5M-36 81l-19 35-18-11M36 81l23 30 17-17',F,5)+title(-174,-222,57,267,F,'hand',-13)+sub(162,235,54,267,C,'hand',8)+p('M-211-178q-75 16-23 104l-16-5m16 5 2-19M192 177q67-35 12-86l18 5m-18-5 3 15',F,4)+sparks(-221,131)+heart(199,-153,.65);break;
 case 48:
  s=oval(0,-134,119,42)+oval(0,146,119,42,C,4,'none',dash)+p('M-119-134V146Q0 230 119 146V-134M-5-134H119M165-134h28m-14 0V146m-14 0h28')+L(0,-134,0,146,C,3,dash)+t('r',47,-157,30,70,C,'script')+t('h',206,0,35,65,C,'script')+title(-101,-281,60,373,C,'hand',-5)+sub(114,278,67,299,C,'hand',6);break;
 case 49:{
  const h=H*.68,j=H*.2,w=371;
  return R(0,0,W,H,0,'#fff7e7')+photo(0,450-w,j,2*w,h)+R(0,j-1,450,h+2,0,'#fff7e7')+g(p('M0-133C-155-133-186-71 0-70M-129-102L-106 106Q-87 151 0 151M-123-56C-270-132-231 116-106 65M-118-30C-211-87-207 72-111 44',C,7,'none','stroke-dasharray="13 2"')+S(-66,-4,27,C,6)+S(-32,73,16,C,6)+heart(-248,-177,.9,'#f1828d',-20),450,j+h/2,0,u*1.3)+g(title(0,0,92,577,C,'hand',-4),370,H*.113,0,u)+g(sub(0,0,40,594,D,'hand',2),412,H*.94,0,u);
 }
 case 50:
  return base+scoop(1,188,H*.241,265,H*.232,-5)+scoop(2,708,H*.484,261,H*.212,4)+scoop(3,242,H*.782,302,H*.193,-1)+g(title(0,0,55,346,F,'sans'),559,H*.247,0,u)+g(sub(0,0,55,345,F,'sans'),623,H*.755,0,u);
 case 51:{
  const border='paint-order="stroke fill" stroke="'+C+'" stroke-width="28"';
  s=title(0,-43,117,575,D,'serif',0,800,border)+t(B,31,56,122,559,D,'serif',0,800,border)+p('M209 66l13 89 22-27 31 43 15-10-29-42 36-7Z',D,5,F)+g(R(-44,-29,88,58,5,F)+p('M-44-26L0 7 44-26',D,3)+heart(0,0,.75,'#ff3750'),-179,-215,-13)+sparks(223,-164);rot=-7;break;
 }
 case 52:{
  const coords=[[157,.335],[727,.45],[252,.76]];
  return base+p('M157 '+H*.335+' L727 '+H*.45+' L252 '+H*.76+' L415 '+H*.25,F,4,'none',dash)+m(3,i=>{const [xx,q]=coords[i];return scoop(i+1,xx,q*H,143*u,143*u,0,27*u)+g(p('M0 21Q-42-21 0-26Q42-21 0 21Z',C,1,C)+O(0,-8,7,F),xx+70*u,q*H-75*u,0,u)})+g(R(-257,-36,514,72,36,F)+g(ring(13,D),-216,0)+L(-205,10,-193,22,D,4)+title(10,0,37,371,D,'sans'),450,H*.118,0,u)+g(sub(0,0,44,340,F),616,H*.819,-5,u);
 }
 case 53:s=p('M-299-303c61 21 10 87 85 97s7 70 91 93 31 89 119 114 30 84 108 94 38 86 108 109 47 63 90 85',C,9)+heart(178,-190,1,C,9)+heart(-172,189,.72,F,-17)+title(117,-94,72,303,C,'serif',20)+sub(-98,112,71,311,F,'script',23);break;
 case 54:s=title(0,-245,49,422,C,'sans',0,500)+sub(0,-185,35,459,F,'sans',0,400)+O(0,-93,6,C)+L(0,-147,0,-107,C,2);break;
 case 55:
  s=title(-7,-247,109,655,C)+sub(138,229,92,349,F,'script',-9)+sparks(230,-118);
  post=fg.length?'':p('M-282 293L-217 159-206 104-148 65A166 166 0 1 1-101 130L-154 206-206 318M-236 190L-163 238',F,6);
  if(fg.length)front=fg.map(poly=>p(poly.map(([i,j],k)=>(k?'L':'M')+(i*W)+' '+(j*H)).join('')+'Z',F,6*u)).join('');
  break;
 case 56:s=t(a1,-114,-278,111,455,C,'heavy',-4,900)+t(a2,68,-172,87,477,C,'heavy',4,900)+arc(B,103,38,C,false,155)+m(2,i=>g(oval(0,0,20,15,C,1,C)+[-19,0,19].map((v,j)=>O(v,j===1?-28:-19,7,C)).join(''),-210+i*67,210+i*63,23));break;
 case 57:s=oval(0,67,246,103,C,4)+p('M-150-85L130-42 23-181Z M-150-85v123l280 43V-42M-93-76Q-95-101-111-107',C,5)+p('M-150 38L23-63V-181M23-63L130 81',C,3,'none',dash)+t('θ',-72,-101,37,65,C,'script')+title(120,-263,69,322,C,'hand',12)+sub(-72,263,55,425,C,'hand',-7);break;
 case 58:s=t(a1,-162,-82,113,271,C,'serif',7,400)+t(a2,162,-82,113,271,C,'serif',-7,400)+p('M0-216V171M-8 173Q-116 122-281 148M8 173Q116 122 281 148',C,3)+sub(148,101,31,268,F,'script',-7);break;
 case 59:s=title(0,-278,194,676,C,'serif',0,500)+sub(112,276,63,356,F,'script',-14)+p('M52 332Q129 286 261 268',F,3);break;
 case 60:s=p('M-276-120v67q24 27 48 0v-67m-24 0v237M252-33V117',C,6)+oval(252,-76,31,53,C,5)+title(0,-19,93,410,C,'script',0,400)+sub(0,64,39,350,F,'mono');break;
 case 61:s=arc(A,211,64,C)+arc(B,228,39,F,true,127,'mono')+p('M257-264V-116l-96 94',F,9)+g(R(-26,-12,52,24,4,C),158,-18,-42)+O(257,-264,24,C)+O(257,-264,9,D)+ring(171,C,2);break;
 case 62:{
  const v=px>=450?-1:1;
  s=title(v*237,-20,144,633,C,'serif',v*90,400)+sub(-v*31,263,40,336,F,'sans',0,500)+sparks(-v*138,-156);break;
 }
 case 63:s=g(badge(22,156)+title(0,11,99,230,D,'script',0,800)+arc(B,103,25,D,false,146,'mono'),px>=450?-134:134,-83,-13)+ray(42,-227,40);break;
 case 64:s=g(p('M-315-71H315M-315 66H315M-315 75H315M121-48V44',C,3)+title(-103,-5,76,405,C,'serif')+sub(219,3,34,151,F,'mono'),0,236);break;
 case 65:s=title(-49,-144,124,538,C,'script',-9,500)+p('M-291-26C-146-100 57-33 183-116',C,4)+bow(205,-125,1.04)+sub(107,252,41,367,F,'serif',0,400);break;
 case 66:{
  const xx=px>450?x-158*u:x+158*u;
  const len=clamp(y/u,270,H/u-216);
  return base+g(p('M-71 0H71V'+len+'l-71-58-71 58Z',C,1,C)+title(0,len*.43,84,len*.68,D,'serif',90,500)+p('M-54 '+(len-33)+'l54-44 54 44',F,2)+sub(0,len+50,35,299,F,'script',3),xx,0,0,u)+restore(fg);
 }
 case 67:s=p('M-89 0q18 23 40 0M48 0q18 23 40 0M-93 12l-5 8M89 12l5 8',F,6)+oval(0,43,13,20,F,4)+m(3,i=>t('z',105+56*i,-49-i*65,40+19*i,85,C,'hand',-8+9*i))+g(R(-181,-45,362,100,10,C)+title(0,-10,40,310,D,'mono')+sub(0,27,28,298,D,'script'),-21,208,-7);break;
 case 68:s=p('M-134-3Q-184 56-79 113M134-3Q184 56 79 113',F,6)+joy(0,-58,.75)+g(R(-88,-53,176,106,8,F)+p('M-84-45L0 12 84-45M-85 50l56-56M85 50L29-6',D,3)+heart(0,5,.93,C),0,94,-6)+p('M85 83Q213 59 225-100T132-223',C,4,'none',dash)+title(-66,-228,65,383,C,'script',-4)+sub(-24,205,40,290,F,'hand');break;
 case 69:s=joy(-114,23,1.14)+g(p('M-38-10l24 12-24 12M24-9l23 12-23 12M-5 25q13 17 23-2',F,6),119,15,11)+p('M-101-73Q-73-145 10-184Q88-175 112-72',F)+p('M6-186Q-99-244-103-167Q-41-128 6-186',C,5,C)+title(-172,-269,66,249,C,'hand',-13)+sub(161,-236,63,235,F,'hand',10);break;
 case 70:s=g(oval(-62,0,51,38,F,4,D)+oval(62,0,51,38,F,4,D)+p('M-11-4h22M-80-9l10-8M45-9l10-8M-13 49q18 18 34 1',F,6),0,-22,-8)+m(3,i=>g(p('M-196 0q35-49 70 0t70 0t70 0t70 0t70 0t70 0',i===1?F:C,6),i*13-28,147+i*33,-6))+title(35,-225,82,525,C,'script',-11)+sub(66,259,40,320,F,'hand',-5);break;
 case 71:s=g(oval(0,0,254,72,C,7)+oval(0,0,284,81,F,2)+O(206,-43,41,C)+joy(208,-42,.64,D),0,0,-21)+title(-82,-224,59,399,F,'hand',-3)+sub(58,202,93,382,C,'serif',-10)+sparks(-191,157);
  post=g(p('M-254 0C-254 95 254 95 254 0',C,7),0,0,-21);break;
 case 72:s=p('M-92 0V-100C-90-245 94-247 97-99Q91-52 119-8Q87 6 55-21Q36 14 3-6Q-22 20-45-7Q-74 7-92 0Z',F,3,F)+joy(0,-109,.88,D)+m(4,i=>O(138+18*i,-51-i*52,7+5*i,'none','stroke="'+C+'" stroke-width="4"'))+title(-111,-271,81,299,C,'hand',-11)+sub(-25,186,66,483,F,'script',8);break;
 case 73:s=p('M-42 36Q-40 145-149 93l5 39M35 35Q50 105 139 148l33-24M-145-11h-107m125 31h-74m65-85h-84',F,8)+title(32,-156,104,523,C,'heavy',-14,900,'font-style="italic"')+sub(85,246,46,339,F,'hand',-12);break;
 case 74:s=p('M-135 2Q-135-154-2-159Q135-162 135 2',C,9)+R(-154,-41,53,101,24,C)+R(101,-41,53,101,24,C)+joy(0,12,1.15)+m(3,i=>g(oval(0,0,19,13,F,1,F)+p('M16 0v-68l38 7',F,7),i?175+42*i:-231,-50-(i%2)*69,-15+i*19,.75))+title(-19,213,81,438,C,'script',-5)+sub(34,290);break;
 case 75:s=p('M-86-59L-119-158-46-110 0-191 50-108 119-158 81-54ZM-82-34L81-31',C,7)+[-118,0,118].map(i=>O(i,i?-164:-195,10,C)).join('')+[-1,1].map(d=>G(p('M58 164Q207 138 231 8',F,4)+m(6,i=>g(oval(0,0,9,24,F,1,F),92+i*26,136-i*i*4.7,-18+i*11)),'scale('+d+' 1)')).join('')+note(0,253);break;
 case 76:s=m(17,i=>L(-149,-216+i*27,-121+(i%4?0:29),-216+i*27,C,i%4?2:5))+p('M-153 0H140L201-71H301',F,4)+O(140,0,7,C)+p('M-150 214Q0 291 150 214',C,4,'none',dash)+title(194,-119,53,214,C,'hand',-8)+sub(214,-22,35,188,F,'hand');break;
 case 77:s=m(5,i=>g(ring(126+24*i,i%2?F:C,i%2?2:5,'stroke-dasharray="'+(126+24*i)*4.5+' 460"'),0,0,i*49))+p('M-286-155L-122-240H31M283 161L145 239H-7',F,3)+title(-73,-289,61,339,C,'mono')+sub(76,286,42,357,F,'script');break;
 case 78:s=m(9,i=>g(L(0,0,0,364,C,i%2?2:5),24,-114,58-i*14))+p('M-75-53Q22 72 117-48',F,4)+O(24,-114,24,C)+title(0,-211,90,527,C,'serif')+sub(96,294,44,371,F,'script');break;
 case 79:s=frame(-206,-136,412,272,5,C,4,dash)+m(4,i=>plus(i%2?206:-206,i>1?136:-136))+p('M-205-174H206M-205-204v61M206-204v61M-205-174l17-9m-17 9 17 9M206-174l-17 9m17-9-17-9M248-135V135m-9-18 9 18 9-18M239-117l9-18 9 18',F,3)+title(-52,-248,51,421,C,'mono')+sub(42,225,41,383,F,'mono');break;
 case 80:s=ticks(12,227,23)+p('M-14 11L142-132 8 12Z',C,2,C)+O(0,0,13,F)+ring(248,F,2,dash)+title(51,294,70,443,C,'serif',4)+sub(139,353,40,279,F,'mono');break;
 case 81:s=m(6,i=>g(O(0,-93,93,'none','stroke="'+C+'" stroke-width="3.5"'),0,0,60*i))+ring(186,F,2,dash)+O(106,90,6,F)+p('M106 90L179 226H302',F,3)+title(57,273,72,438,C,'script',-4)+sub(-101,336,35,371,F,'mono');break;
 case 82:s=p('M0-202L205-106V106L0 202-205 106V-106ZM-205-106L0-9 205-106M0-9V202',C,5)+p('M0-202V9L-205 106M0 9L205 106M-283-141L274 139M277-144L-281 141',F,3,'none',dash)+title(-107,46,53,182,C,'mono',25)+sub(111,43,34,179,F,'mono',-25);break;
 case 83:s=p('M-135 97L0-147 135 97Z',F,5)+p('M-294 61L-64-30L63-36',F,8)+m(5,i=>L(63,-36,306,12+i*25,[C,'#abefbb','#ffe480','#ffad89','#ff8fab'][i],7))+title(-55,-245,73,447,C,'serif',-6)+sub(99,228,43,392,F,'mono',4);break;
 case 84:s=p('M-95 0C-27-68-180-83-91-158M82 0C156-68 21-80 91-131M-11 5C-91-63 32-93 4-143C-90-200-41-264 2-211C42-277 107-223 4-143',C,6)+oval(0,8,147,27,F,3,'none',dash)+title(-46,-302,72,441,C,'script',-9)+sub(55,197,43,411,F,'hand',6);break;
 case 85:s=p('M0 0C103 96 204-4 131-36S101 53 192-111',F,4)+g(p('M0-89L66-17 0 89-66-17Z',C,5,C)+p('M0-89V89M-66-17H66',F,4),192,-199,11)+bow(166,-62,.34,F)+bow(59,29,.3)+title(-103,-99,85,324,C,'script',-10)+sub(-107,174,45,359,F,'hand',8);break;
 case 86:{
  const flower=(i,j,k)=>g(m(6,n=>g(oval(0,-21,13,21,C,1,C),0,0,n*60))+O(0,0,11,'#f48f49'),i,j,0,k);
  s=p('M0 0Q108-168 200-174M0 0Q-4-104-159-149',F,4)+g(oval(0,0,17,42,F,1,F),84,-125,-19)+g(oval(0,0,16,36,F,1,F),-87,-95,-68)+flower(202,-176,1.23)+flower(-152,-151,.84)+m(3,i=>oval(-216+i*26,118-16*i,5,10,C,2,C))+title(0,-234,66,302,C,'script',-5)+sub(106,178,63,316,F,'hand',-9);break;
 }
 case 87:s=p('M-153-103C-122-276 120-276 153-103Q111-154 70-103Q35-154 0-103Q-35-154-70-103Q-111-154-153-103ZM0-231V-278M-70-103Q-59-214 0-231Q59-214 70-103',C,6)+m(16,i=>g(L(0,0,-14,31,i%2?F:C,4),(i%2?-1:1)*(182+(i*47%100)),(i*103%277)-167))+title(-18,197,88,546,C,'script',-8)+g(arc(B,174,38,F,true,95,'hand'),31,119,8);break;
 case 88:{
  const cube=(i,j,r,k)=>g(p('M-54-21L4-49 54-27V24L0 55-54 27ZM-54-21L1 3 54-27M1 3V55',C,5)+p('M-28-22L0-35M-42-8V13L-16 26',F,4),i,j,r,k);
  s=cube(-147,-74,21,.81)+cube(54,-153,-11,1.42)+cube(216,-222,17,.53)+ray(146,-19,47)+m(5,i=>oval(-103+i*61,-233+i*i*5,4+i,10+i,C,2,C))+title(-81,116,101,436,C,'heavy',-9)+sub(69,212,51,377,F,'script',7);break;
 }
 case 89:s=g(frame(-145,-185,290,370,4,C,12,'stroke-dasharray="4 17"')+frame(-123,-163,246,326,4,C,3),0,0,-6)+g(ring(89,F,4)+ring(77,F,2)+arc(B,55,20,F,false,199,'mono')+heart(0,17,.77,F),165,-123,19)+m(3,i=>g(p('M-79 0q20-16 40 0t40 0t40 0t40 0',F,3),-3,-117+i*14,4))+title(-38,279,75,508,C,'script',-6);break;
 case 90:s=p('M-4 3C-163-249-305-20-4 3C168-210 272 4-4 3M-4 3C-14 99-182 140-101 282M-4 3Q134 221 220 135M-8 7Q-83 96-177 85M14 7L142 144',C,8)+g(R(-23,-18,46,36,10,C),0,0,18)+title(-18,195,77,411,F,'script',-10)+sub(97,291,41,316,C,'hand',-9);break;
 case 91:s=p('M0 0Q12-127 95-95T249-228',C,3,'none',dash)+m(5,i=>g(p('M0 0Q-23-18 0-65',F,3)+m(8,j=>g(L(0,0,0,-29,C,2)+O(0,-29,3,C),0,-64,j*23-81)),-208+i*98,-102-34*i+Math.sin(i*2)*41,26+i*9,1.22-i*.13))+title(-49,142,91,443,C,'script',-8)+sub(103,240,44,377,F,'hand',8);break;
 case 92:{
  const marks=[[-243,-167],[-103,-93],[0,0],[115,-99],[204,-56],[265,99],[71,173],[-177,114]];
  s=p(m(marks.length,i=>(i?'L':'M')+marks[i].join(' ')),F,2)+m(marks.length,i=>S(...marks[i],i===2?46:15+(i%3)*5,i%2?F:C,4,i*7))+title(84,-225,79,427,C,'script',-7)+sub(-62,263,46,414,F,'serif',4);break;
 }
 case 93:s=p('M-214-93V-180H-127M214 93V180H127',C,5)+title(-47,-223,55,326,F,'sans',0,400)+sub(21,219,34,288,C,'mono')+O(183,219,4,C)+O(202,219,4,C);break;
 case 94:s=t('“',-198,-166,251,142,C,'serif',0,400)+t('”',231,138,251,142,C,'serif',0,400)+title(-82,145,75,391,F,'serif',0,400)+sub(12,220,43,337,C,'script');break;
 case 95:s=g(R(-273,-70,546,140,4,C)+m(29,i=>R(-248+i*6,-42,1+(i*17%11)%4,79,0,D))+title(89,-23,49,297,D,'mono')+sub(89,28,29,292,D,'mono')+L(-54,-52,-54,52,D,2),0,226,-3);break;
 case 96:s=m(4,i=>g(plus(158,158,F),0,0,i*90))+ring(94,C,4,'stroke-dasharray="110 38"')+O(0,0,4,C)+g(R(-137,-38,274,76,8,D)+title(0,0,39,238,C,'mono')+sub(0,75,30,287,F,'mono'),0,246);break;
 case 97:s=p('M-60-56L-112-185H-290M68 0L196-80H288M-39 98L80 226H280',F,3)+O(-60,-56,8,C)+O(68,0,8,C)+O(-39,98,8,C)+title(-160,-229,59,264,C,'serif')+sub(154,274,38,260,F,'mono')+t('↗',238,-121,55,59,C);break;
 case 98:s=O(180,-189,59,C)+g(p('M0-111V122M-59-111V122M59-111V122M-70 6H70',F,3),129,-169,31)+m(3,i=>L(40+i*61,-53,-55+i*61,107,C,3))+title(-104,188,70,382,C,'serif',0,500)+sub(-133,258,35,329,F,'sans',0,400);break;
 case 99:s=t('*',0,0,92,91,C,'serif')+g(L(-284,-51,284,-51,C,2)+t('*',-269,14,58,41,C,'serif')+title(-123,-6,58,232,F,'serif',0,400)+sub(145,4,29,245,C,'mono'),0,246);break;
 case 100:s=m(4,i=>g(p('M0-157C-154-182-209-48-143 52C-84 150-13 207 75 122C163 36 183-78 104-105Q64-145 0-157Z',i%2?C:F,3),-8*i,6*i,i*4,.79+.19*i))+title(-21,-293,65,433,C,'script',-3)+sub(44,314,39,323,F,'serif');break;
 case 101:s=p('M0 0C-105-98 15-203 79-196S36 21-82 94',F,5)+g(p('M-196 0L-139-78H197V78H-139Z',C,1,C)+O(-143,0,13,D)+O(-143,0,7,F)+title(35,-24,61,280,D,'serif')+sub(35,34,34,267,D,'mono'),57,141,19);break;
 case 102:{
  const fridge=(str,j,col)=>{
   const words=/\s/.test(str)?str.split(/\s+/):[...str],n=words.length,slot=583/Math.max(1,n),r=Math.min(1,slot/114);
   return m(n,i=>g(R(-slot*.47,-43*r,slot*.94,86*r,3,i%2===0?col:F)+t(words[i],0,0,59*r,slot*.82,D,'serif'),slot*(i-(n-1)*.5),j+Math.sin(i*2)*9,i%2===0?-7:5));
  };s=fridge(A,-200,C)+fridge(B,204,'#f6b2c8')+S(-227,81,33,C,5,-11)+heart(190,-61,1,C,17);break;
 }
 case 103:{
  const chars=[...A],n=Math.max(1,chars.length),w=550/n,r=Math.min(62,w*.47);
  s=p('M-286-188Q0-10 286-188',F,5)+m(chars.length,i=>{let v=(i+.5)/n;return g(O(0,0,r,i%2?F:C)+t(chars[i],0,0,r*1.23,r*1.44,D,'heavy'),(2*v-1)*286,-188+356*v*(1-v),31-62*v)})+g(p('M0 0v114',F,3)+heart(0,124,.75,C),286,-188)+sub(134,51,65,334,F,'script',-9);break;
 }
 case 104:s=ring(247,C,5)+ring(229,F,3)+p('M-266 0H266M0-266V266M0 0L155-194',F,3)+p('M0 0V-245A245 245 0 0 1 155-190Z',C,1,C,'opacity=".27"')+title(0,152,102,328,C)+sub(0,312,37,398,F,'mono');break;
 case 105:s=g(p('M-176-119H176V119'+m(16,()=> 'l-11-12-11 12')+'Z',C,1,C)+title(0,-48,58,290,D,'mono')+L(-141,-5,141,-5,D,2,'stroke-dasharray="4 6"')+sub(0,49,35,278,D,'mono'),-5,200,-6);break;
 case 106:{
  const w=Math.min(480,units(A)*84);
  s=g(title(-14,0,84,480,F,'mono')+R(w/2+12,-34,35,75,2,C)+p('M-232 68v21h28l-11 11m11-11-11-11',C,4)+sub(-14,91,34,338,F,'mono'),0,-214,-4);break;
 }
 case 107:s=oval(0,0,210,143,C,2,C)+oval(0,0,193,128,F,4)+title(0,-12,69,354,F,'script',-6)+g(arc(B,97,23,F,true,148,'mono'),0,0,0,.98)+heart(3,-83,.56,F);rot=-7;break;
 case 108:s=p('M0 0Q147 163-50 204T-70 30',C,4,'none',dash)+g(frame(-153,-108,306,216,8,C,5)+g(frame(-147,-102,294,204,3,F,2),0,0,3)+title(0,-36,52,242,F,'hand')+sub(0,31,45,238,C,'hand'),-112,-91,-12)+O(0,0,9,C);break;
 case 109:{
  const n=Math.max(1,[...A].length);
  s=g(m(n,i=>g(L(0,-200,0,0,C,3),0,0,142*((i+.5)/n-.5)))+arc(A,245,68,C,false,142)+p('M-104-38Q0-153 104-38M-86-32Q0-126 86-32M0 0v70',F,4)+sub(2,130,38,372,F,'script'),0,55);break;
 }
 case 110:s=p('M-307 61Q0 93 315 59M-310 76Q0 84 313 41',F,4)+g(m(17,i=>g(O(0,-63,24,C),0,0,i*360/17))+ring(62,'#6d1822',5)+ring(57,'#ffaaaa',2)+heart(0,1,1.27,F),109,79,-11)+title(-51,-89,82,490,F,'script',-6)+sub(-65,228,47,403,C,'hand',4);break;
 default:throw Error('未知静物版式 '+id);
 }
 // Preserve the drawn subject as a layer. Some motifs continue above its contour.
 const shift=(id===42?417:338)*u,xx=clamp(x,shift,W-shift);
 const anchor=pt&&Math.hypot(px-xx,py-y)>62*u?L(xx,y,px,py,C,2*u,dash)+O(px,py,6*u,C):'';
 return base+g(s,xx,y,rot,u)+anchor+restore(fg)+g(post,xx,y,rot,u)+front;
}

// Composition space is 900×1200. Photos are always projected at the actual canvas ratio.
function collageLayouts(id,c,options={},restore){
 const {H,ink:K,paper:W,accent:A,a,b,group:G}=c,h=H/1200,j=Math.min(h,1),U='#fff',N='none',blue='#3382ED',gray='#E8E9E9',m='#706C65';
 const rep=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
 const tr=(v,x,y,r=0,z=1)=>G(v,'translate('+x+' '+y*h+') rotate('+r+') scale('+z+')');
 const turn=(v,d,x,y)=>d?G(v,'rotate('+[d,x,y*h].join(' ')+')'):v;
 const P=(i,x=0,y=0,w=900,l=1200,r=0,d=0)=>c.photo(i,x,y*h,w,l*h,r*j,d);
 const R=(x,y,w,l,o=U,r=0,al=1)=>c.rect(x,y*h,w,l*h,r*j,o,'opacity="'+al+'"');
 const C=(x,y,r,o=K)=>c.circle(x,y*h,r*j,o);
 const L=(x,y,u,v,o=K,w=2,q='')=>c.line(x,y*h,u,v*h,o,w,q);
 const D=(d,o=K,w=3,f=N,q='')=>G(c.path(d,o,w,f,q),'scale(1 '+h+')');
 const star=(x,y,r,o=A,n=4)=>c.star(x,y*h,r*j,o,n);
 const clipName=c.uid||'collage'+id+'_';
 let no=0;
 function clip(v,shape){const key=clipName+'cut'+(++no);return '<defs><clipPath id="'+key+'">'+shape+'</clipPath></defs>'+G(v,'','clip-path="url(#'+key+')"')}
 const cut=(v,d)=>clip(v,c.path(d,N,0,U,'transform="scale(1 '+h+')"'));
 const fg=options.foreground||[],mask=fg.map(ps=>'<polygon points="'+ps.map(([x,y])=>[x*900,y*H].join(',')).join(' ')+'"/>').join('');
 const front=(v,alt='')=>mask?clip(v,mask):alt;
 const full=()=>P(0);
 const B=(o=W)=>R(0,0,900,1200,o);
 const shade=(v=.35)=>R(0,0,900,1200,K,0,v);
 const outline='paint-order="stroke" stroke="#1c1510" stroke-width="3" stroke-opacity=".27"';
 const contrast=parseInt(A.slice(1,3),16)*.299+parseInt(A.slice(3,5),16)*.587+parseInt(A.slice(5),16)*.114>145?K:U;
 function T(u,x,y,z,w,o=K,f='sans',wt=600,g='middle',att=''){
  if(!u)return '';
  const n=Array.from(String(u)).reduce((q,k)=>q+(/[MW@]/.test(k)?1:/[ijl. ]/.test(k)?.37:/[A-Z]/.test(k)?.81:k.charCodeAt(0)>127?1.05:.63),0);
  return c.text(u,x,y*h,Math.min(z*j,w/(n||1)),o,wt,g,f,att)
 }
 const I=(u,x,y,z,w,o=K)=>T(u,x,y,z,w,o,'serif',400,'middle','font-style="italic"');
 const mono=(u,x,y,z,w,o=K)=>T(u,x,y,z,w,o,'mono',500);
 const pro=(u,x,y,z,w,o=U)=>T(u,x,y,z,w,o,'heavy',880,'middle',outline);
 const tag=(u,x,y,w,o=U,col=K,z=27)=>u?R(x-w/2,y-27,w,54,o,23)+T(u,x,y+9,z,w-28,col):'';
 const label=(u,v,o=K,y=1084)=>T(u,450,y,73,795,o,'serif',500)+mono(v,450,y+55,24,760,o);
 const two=(u,v,x,y,w=390,o=U)=>T(u,x,y,44,w,o)+I(v,x,y+48,33,w,o);
 const pin=(x,y,o=A)=>C(x+4,y+6,14,K)+C(x,y,14,o)+C(x-4,y-4,4,U);
 const lineSel=(x,y,w,l,o=blue)=>R(x,y,w,2,o)+R(x,y+l,w,2,o)+R(x,y,2,l,o)+R(x+w,y,2,l,o)+rep(4,i=>R(x-7+(i%2)*w,y-7+Math.floor(i/2)*l,16,16,o));
 const cam=(x,y,w,l,o=A)=>D('M'+x+' '+(y+34)+'v-34h34M'+(x+w-34)+' '+y+'h34v34M'+x+' '+(y+l-34)+'v34h34M'+(x+w-34)+' '+(y+l)+'h34v-34',o,7);
 const card=(i,x,y,w,l,d=0,txt='',o=U)=>turn(R(x+4,y+7,w,l,K,3,.16)+R(x,y,w,l,o,2)+P(i,x+10,y+10,w-20,l-(txt?62:20))+T(txt,x+w/2,y+l-17,25,w-22,K,'hand',500),d,x+w/2,y+l/2);
 const round=(i,x,y,r)=>P(i,x-r*j,y-r*j/h,r*2*j,r*2*j/h,r);
 const dot=(x,y)=>rep(3,i=>C(x+22*i,y,7,['#F46957','#F3BD45','#57BE74'][i]));
 const icon=(x,y,v,o=U,r=30)=>C(x,y,r,o)+T(v,x,y+9,26,r*1.5,o===U?K:U);
 const player=(x,y,dark=false)=>{
  const o=dark?U:K,bg=dark?'#272623':'#F8F8F6';
  return R(x-236,y-99,472,198,bg,28,.94)+T(a,x,y-51,30,390,o)+mono(b,x,y-19,19,386,o)+L(x-197,y+4,x+197,y+4,o,2)+L(x-197,y+4,x-60,y+4,o,7)+C(x-60,y+4,6,o)+tr(c.path('M-15 -19L18 0L-15 19Z M-120 -16v32l-29 -16ZM120 -16v32l29 -16Z',N,0,o)+c.path('M-150 -15v30 M150 -15v30',o,5),x,y+50,0,j)
 };
 const folder=(x,y,w)=>R(x,y,w*.46,w*.31,'#3993DA',7)+R(x,y+w*.1,w,w*.62,'#79CAFF',10)+R(x,y+w*.14,w,w*.04,'#B5E6FF',3);
 const appbar=()=>R(85,1064,730,90,U,34,.82)+rep(7,i=>icon(150+i*100,1109,['+','↗','♡','✳','✓','–','♪'][i],[blue,'#6FC078','#EE634B','#C761B2','#488BDF','#4CA297','#E84F56'][i]));
 const calendar=()=>B()+T(a,57,113,72,730,K,'sans',760,'start')+rep(7,i=>mono('MTWTFSS'[i],83+i*122,190,25,100,m))+rep(6,i=>L(24,221+122*i,876,221+122*i,'#CBCBCB',1))+rep(6,i=>L(145+122*i,221,145+122*i,831,gray,1));
 const keys=()=>R(0,868,900,332,'#D2D6DC')+['QWERTYUIOP','ASDFGHJKL','ZXCVBNM'].map((row,i)=>[...row].map((q,k)=>{let x=450+(k-(row.length-1)/2)*(78+i*7);return R(x-35,892+93*i,70,77,U,9)+T(q,x,944+93*i,33,56,K,'sans',440)}).join('')).join('')+R(285,1166,330,7,K,4);
 const quad=()=>rep(4,i=>P(i,(i%2)*450,Math.floor(i/2)*600,450,600));
 const stamp=(i,x,y,w,l)=>R(x,y,w,l,U)+rep(13,k=>C(x+8+k*(w-16)/12,y,5,W)+C(x+8+k*(w-16)/12,y+l,5,W))+rep(14,k=>C(x,y+8+k*(l-16)/13,5,W)+C(x+w,y+8+k*(l-16)/13,5,W))+P(i,x+15,y+15,w-30,l-30);
 const touch=(x,y)=>options.touch?[900*options.touch[0],1200*options.touch[1]]:[x,y];
 const paper=(x,y,w,l,o=W)=>R(x+4,y+5,w,l,K,4,.14)+R(x,y,w,l,o,5);
 const dash='stroke-dasharray="9 13"';
 const strips=(n,x,y,w,l,dx,dy)=>rep(n,i=>P(i,x+dx*i,y+dy*i,w,l));
 const check=(x,y)=>icon(x,y,'✓',blue,18);
 let s='';
 switch(id){
 case 111:s=quad()+rep(18,i=>C([36,101,389,504,566,856][i%6],(i*271)%1130+35,10+i%3*4,A))+player(450,600,true);break;
 case 112:{
  const [x,y]=touch(508,411);
  s=B(A)+P(0,0,0,900,635)+P(1,220,761,460,333,24)+R(220,761,460,333,K,24,.17)+D('M'+x+' '+y+' C'+(x+15)+' 710 812 604 779 802Q759 922 659 917',W,6)+tr(c.rect(-23,-70,46,74,22,N,'stroke="'+W+'" stroke-width="4"')+c.path('M-34 -30v10a34 34 0 0 0 68 0v-10 M0 14v14M-22 28h44',W,5)+c.path('M-20 -42h40 M-22 -29h44 M-20 -16h40',W,2),x,y,-12,j)+R(249,912,402,160,U,24,.88)+T(a,450,977,43,361)+mono(b,450,1029,26,352)+star(755,715,42,U);break}
 case 113:s=B()+P(0,74,52,474,1083)+turn(T(a,52,591,56,900),-90,52,591)+rep(3,i=>P(i+1,582,72+345*i,268,290)+icon(558,185+i*345,'0'+(i+1),A,33))+I(b,708,1162,44,300);break;
 case 114:s=B('#B0845D')+rep(184,i=>C(6+i*173%894,9+i*263%1185,1+i%3,'#876143'))+rep(4,i=>card(i,i%2?460:42,i<2?50:605,398,526,[-5,6,5,-6][i]))+turn(paper(178,506,544,187)+T(a,450,593,53,462,A,'hand')+I(b,450,651,41,480,K)+pin(465,523),-4,450,600);break;
 case 115:s=full()+turn(R(53,322,353,654,'#28231C',15,.96)+P(1,72,345,314,358)+T(a,224,770,39,302,U)+I(b,225,820,32,296,U)+L(87,873,377,873,U)+T('◀   ▶   ▸',227,941,26,275,U),-7,229,640)+rep(3,i=>paper(685,281+i*219,177,202,U)+R(692,288+i*219,163,141,[A,'#928B76','#302E29'][i])+mono('0'+(i+1),730,471+i*219,22,60))+front(full());break;
 case 116:s=P(0,0,0,466,1200)+P(1,466,0,434,600)+P(2,466,600,434,600)+player(462,605);break;
 case 117:{
  const main=P(0,53,54,521,985);
  s=B('#282922')+R(28,111,570,1008,K,64)+clip(main,R(53,149,521,890,U,26))+cam(79,188,470,808,U)+front(main,clip(main,R(168,54,290,265,U,85)))+C(307,1079,31,U)+rep(3,i=>card(i+1,570,78+366*i,278,330,[6,-6,4][i],'0'+(i+1))+pin(713,77+366*i))+tag(a,310,905,363)+mono(b,453,1171,28,785,U);break}
 case 118:s=P(0,0,0,566,1200)+P(1,566,0,334,1200)+turn(tag(a,566,358,378,A,contrast),-90,566,358)+tag(b,589,1088,405);break;
 case 119:{
  const detail=P(1,170,145,598,921);
  s=full()+shade(.22)+star(686,472,212,A,9)+R(132,179,558,905,K,66)+clip(detail,R(157,205,510,801,U,41))+front(detail,clip(detail,R(277,145,361,246,U,122)))+R(320,1039,189,13,U,7)+turn(tag(a,236,158,323,A,contrast),-10,236,158)+tag(b,665,1080,366)+star(116,911,48,U);break}
 case 120:s=P(0,0,0,900,604)+P(3,0,896,900,304)+R(0,576,900,337)+card(1,34,622,258,255,-5)+card(2,619,456,242,541,5)+T(a,453,731,57,276,A)+I(b,451,809,35,287,A);break;
 case 121:s=quad()+paper(74,501,752,192,U)+R(246,530,548,133,A,9)+R(245,530,8,133,contrast)+T(a,282,592,46,472,contrast,'sans',700,'start')+T(b,282,637,27,472,contrast,'sans',500,'start')+R(110,557,96,85,gray,8)+R(110,558,96,21,K)+rep(6,i=>C(136+22*(i%3),598+19*Math.floor(i/3),4,K));break;
 case 122:s=full()+shade(.49)+T(a,450,148,62,673,U,'serif')+rep(7,i=>mono('MTWTFSS'[i],153+i*99,385,21,78,U))+rep(35,i=>{let x=106+i%7*99,y=406+Math.floor(i/7)*98,t=[3,16,26].indexOf(i);return t<0?R(x,y,93,92,U,1,.09)+C(x+46,y+46,3,W):R(x,y,93,92,A)+P(t+1,x+3,y+3,87,86)})+mono(b,450,1022,29,810,U);break;
 case 123:s=P(0,0,0,900,562)+P(1,0,562,900,638)+pro(a,450,495,115,739)+I(b?'( '+b+' )':'',450,576,71,703,A);break;
 case 124:{
  const [x,y]=touch(Math.min(884,c.fx+Math.min(75,c.fw*.49)),Math.min(662,Math.max(64,c.fy/h*.6)));
  s=B(A)+P(0,0,0,900,746)+D('M'+x+' '+y+' C'+x+' '+(y+207)+' 219 637 301 826S218 1041 617 1016',U,4)+C(x,y,11,U)+P(1,570,804,259,265)+L(573,1095,831,1095,contrast)+C(648,1095,7,contrast)+T(a,63,867,47,422,contrast,'serif',560,'start')+mono(b,699,1145,23,292,contrast);break}
 case 125:s=full()+tr(R(308,503,497,358,U,23)+R(308,538,497,4,A)+T(a,349,637,54,413,K,'serif',500,'start')+C(365,722,17,A)+T(b,406,735,31,355,K,'hand',540,'start')+L(347,795,751,795,gray)+R(103,265,535,297,U,24)+dot(126,295)+rep(3,i=>P(i+1,126+i*166,334,152,181,8))+D('M801 744q63 130 -43 204l35 3M758 948l8 -34',W,4),0,185);break;
 case 126:s=quad()+R(267,537,366,62,A,4,.89)+T(a,450,583,41,349,contrast)+R(291,605,318,67,K,18,.62)+D('M326 657q-33-38 0-38q33 0 0 38Z',U,3)+C(326,632,4,U)+T(b,468,650,29,249,U);break;
 case 127:s=full()+shade(.28)+card(1,88,169,339,348,-4)+round(2,635,350,164)+card(3,404,592,398,406,5)+star(789,189,35)+star(111,563,48,U)+star(290,951,38)+tag(a,427,556,355)+T(b,423,1107,44,739,W,'hand');break;
 case 128:s=full()+rep(2,i=>R(596,164+i*386,256,360,A,30)+P(i+1,603,171+i*386,242,346,24))+R(118,1013,664,118,K,50,.72)+icon(277,1071,'+',U,36)+icon(450,1071,'×','#E64C40',42)+icon(625,1071,'♪',U,36)+tag(a,225,112,384,A,contrast)+tag(b,257,914,375);break;
 case 129:s=B('#365044')+R(129,228,642,699,gray,19)+dot(156,263)+T(a,450,275,28,354)+P(0,144,304,612,514)+icon(451,869,'◎','#DA413B',37)+P(1,42,98,143,154,31)+P(2,710,55,133,133,28)+P(3,622,897,170,171,31)+folder(123,952,156)+folder(482,75,126)+tag(b,451,1111,422);break;
 case 130:s=P(0,0,0,447,1200)+R(447,0,6,1200)+P(1,453,0,447,1200)+tag(a,224,109,348)+tag(b,675,109,352,A,contrast);break;
 case 131:s=B('#202022')+T(a,55,97,49,728,U,'sans',630,'start')+rep(3,i=>P(i,19+296*i,159,272,411,20))+check(566,538)+P(3,38,603,467,574,187)+star(590,756,52)+I(b,688,953,55,346,U)+L(525,992,860,992,A);break;
 case 132:{
  const main=P(0,182,75,536,921);
  s=B('#18191A')+P(1,0,338,249,647,20)+P(2,651,338,249,647,20)+clip(main,R(201,295,498,701,U,26))+front(main,clip(main,R(280,83,340,416,U,164)))+check(667,958)+mono(a,145,125,25,242,U)+icon(830,97,'×')+R(0,1030,900,170,'#2A2C2E')+rep(3,i=>icon(93+113*i,1114,['↗','+','♡'][i],[blue,'#56BF83','#DB4F56'][i],38))+T(b,623,1129,36,395,U);break}
 case 133:s=full()+(mask?fg.map(z=>D(z.map(([x,y],i)=>(i?'L':'M')+900*x+' '+1200*y).join(' ')+'Z',A,4)).join(''):D('M268 191Q58 359 142 687 M751 458Q854 670 698 907',A,4,N,dash))+turn(T(a,218,136,43,371,A,'hand',550,'middle',outline),-9,218,136)+T(b,666,1028,45,394,A,'hand',550,'middle',outline)+D('M744 946q-23-55 -89-32l17-23M655 914l28 10',A,4)+star(92,779,38);break;
 case 134:s=B(A)+R(42,34,816,86,W,45)+dot(84,75)+T(a,470,93,43,560)+paper(38,166,283,454)+round(1,179,352,127)+I(b,180,556,36,241)+P(0,343,150,523,482)+P(2,37,663,679,396)+card(3,566,777,282,346,10,'♡')+R(42,1134,818,31,W,15);break;
 case 135:s=full()+shade(.24)+turn(stamp(2,90,190,351,401),-9,270,397)+card(3,496,596,295,372,12)+rep(25,i=>R(94+i%5*59,660+Math.floor(i/5)*59,59,59,i%2?blue:W))+card(1,226,278,457,608,0,b)+turn(tag(a,498,133,541,A,contrast),-7,498,133)+star(698,863,72);break;
 case 136:{
  const main=P(0,141,84,618,905);
  s=calendar()+clip(main,R(164,199,572,648,U,48))+keys()+lineSel(303,197,283,332,A)+front(main,clip(main,R(263,94,371,298,U,166)))+tag(b,280,807,477,A,contrast)+folder(711,363,136)+icon(88,497,'+',blue,46);break}
 case 137:s=P(0,0,0,900,504)+P(1,0,504,900,696)+[a,b].map((v,i)=>paper(55,329+218*i,213,203,U)+R(62,336+218*i,199,138,i?'#614632':A)+T(v,160,512+218*i,23,181)).join('');break;
 case 138:s=full()+R(0,0,900,141)+T(a,55,98,64,778,K,'sans',730,'start')+card(1,90,201,452,514,-3)+card(2,326,521,455,527,3)+tag(b,291,789,438)+R(0,1099,900,101,U)+rep(4,i=>icon(136+i*209,1151,['+','♡','□','⌕'][i],i==2?blue:m,29));break;
 case 139:s=full()+R(62,69,776,158,U,24)+T(a,97,176,80,657,K,'sans',750,'start')+R(62,930,776,191,U,24)+I(b,469,1047,46,499)+lineSel(641,361,153,210)+P(1,644,364,147,204)+P(2,65,500,167,228)+P(3,668,795,167,200)+D('M137 500L143 384H267M717 571V689H622',U,3)+front(full());break;
 case 140:s=B()+P(0,0,0,900,833)+card(1,50,773,298,374,-9)+card(2,374,791,291,357,5)+tag(a,231,668,371)+tag(b,583,741,430,A,contrast)+star(786,1026,50);break;
 case 141:s=B(gray)+P(0,0,101,900,998)+tr(R(118,406,664,493,U,38)+T(a,199,480,42,459,K,'sans',600,'start')+T(b,201,532,26,479,m,'sans',500,'start')+icon(726,469,'×',m,23)+rep(3,i=>P(i+1,140+i*208,571,201,301,19)+check(315+i*208,839)),0,117);break;
 case 142:{
  const main=turn(P(0,215,89,571,903),9,490,573);
  s=calendar()+clip(main,R(275,191,509,653,U,83))+keys()+turn(lineSel(310,205,333,351,K),-5,511,423)+front(main,clip(main,R(329,108,305,341,U,145)))+tag(b,324,840,530,A,contrast)+tag('Copy   ·   Share',208,763,309,U,K,23);break}
 case 143:{
  const main=P(0,111,93,695,1025);
  s=B()+R(95,45,710,78,gray,35)+T(a,450,99,38,628)+P(1,103,300,404,427)+P(2,366,609,435,347)+clip(main,R(251,183,423,766,U,154))+folder(53,774,132)+folder(679,171,149)+appbar()+front(main,clip(main,R(224,832,321,224,U,100)))+tag(b,229,240,362,A,contrast);break}
 case 144:{
  // The primary image extends behind the divider. The very same projection is unmasked at the bag.
  const giver=P(0,0,0,900,789);
  s=clip(giver,R(0,0,900,513))+P(1,0,662,900,538)+R(0,512,900,151)+T('♡   ○   ↗',116,566,38,199,K)+T(a,39,622,35,387,K,'sans',680,'start')+T(b,853,622,29,283,K,'hand',540,'end')+front(giver,turn(D('M393 526H546L569 672Q573 703 542 704H395Q366 704 368 678ZM427 541Q413 336 471 351Q522 366 513 541',K,9)+D('M393 529H546L563 692H378Z',K,4,A)+D('M445 551q22-23 47 0',K,4),-15,460,525));break}
 case 145:s=B()+P(1,0,0,246,1200)+P(2,251,0,422,1200)+P(3,678,0,222,1200)+R(151,242,598,762,U,12)+T(a,452,301,38,514)+P(0,152,333,596,587)+C(197,962,13,A)+T(b,459,972,29,468);break;
 case 146:s=B()+T(a,450,145,91,798,K,'sans',410)+lineSel(128,191,645,139,A)+T(b,451,294,89,587,K,'heavy',800)+P(0,312,480,509,654)+rep(3,i=>card(i+1,76+35*(i%2),373+i*254,208,228,[-6,4,-3][i],'0'+(i+1)))+folder(713,382,132);break;
 case 147:s=full()+shade(.19)+card(1,c.fx<450?579:41,44,280,263)+card(2,39,733,238,293,-4)+card(3,607,718,250,313,5)+I(a,450,630,92,820,A)+mono(b,450,1111,30,782,U)+front(full());break;
 case 148:s=full()+shade(.15)+paper(45,55,383,163,U)+T(a,233,121,49,332)+rep(3,i=>icon(127+i*105,177,['↗','+','♡'][i],blue,23))+card(1,552,93,288,379)+card(2,44,420,315,403)+tag(b,470,1072,682)+front(full());break;
 case 149:s=full()+shade(.32)+tag('♡   ✳   ↑   ↓   !   ?',364,139,571,U,K,37)+P(1,96,259,708,651,45)+tag(a,239,302,343,A,contrast)+tag(b,655,834,381,A,contrast)+R(106,942,441,173,U,26,.96)+T('Copy',165,1011,31,321,K,'sans',450,'start')+L(139,1034,518,1034,gray)+T('Share',165,1087,31,310,K,'sans',450,'start');break;
 case 150:s=full()+card(1,42,322,242,317)+card(2,627,666,227,310)+cam(Math.max(15,Math.min(656,c.fx-109)),Math.max(24,Math.min(943,c.fy/h-121)),216,239)+folder(657,96,137)+folder(87,788,120)+R(801,366,44,246,K,23,.41)+R(801,472,44,140,U,23)+appbar()+tag(a,218,201,331)+tag(b,549,980,320)+front(full());break;
 case 151:{
  const main=P(0,21,31,840,1137);
  s=B()+R(343,41,212,35,K,18)+P(1,422,284,379,587)+clip(main,R(138,109,413,939,U,157))+P(2,32,622,209,256)+P(3,594,820,248,281)+folder(54,156,122)+folder(385,926,141)+tag(a,643,192,381)+tag(b,597,742,482,A,contrast)+front(main);break}
 case 152:s=full()+R(57,57,786,1086,U,31)+T(a,107,149,52,674,K,'sans',610,'start')+rep(9,i=>L(164,215+i*104,808,215+i*104,gray)+mono(String(i+1).padStart(2,'0'),119,226+i*104,19,64,m))+P(0,449,218,317,423,47)+P(1,184,393,261,341,44)+P(2,391,705,311,312,35)+L(164,693,803,693,A)+C(163,693,9,A)+I(b,449,1101,37,679,A);break;
 case 153:s=full()+card(1,593,71,239,341,8,'01')+card(2,69,713,255,326,-8,'02')+tag(a,244,417,396,A,contrast)+R(0,1067,900,133,gray)+R(47,1093,806,79,U,26)+T(b,448,1147,33,682)+T('↗',798,1147,36,61);break;
 case 154:s=full()+cut(P(1,292,0,608,1200),'M614 0H900V1200H290Z')+L(614,0,290,1200,A,7)+turn(tag(a,450,600,480,A,contrast),-Math.atan2(H,324)*180/Math.PI,450,600)+tag(b,685,1101,365);break;
 case 155:{
  const edge='M0 566Q138 438 302 574T621 590T900 546';
  s=P(0,0,0,900,708)+cut(P(1,0,395,900,805),edge+'V1200H0Z')+D(edge,A,11)+tr(D(edge,U,3),0,22)+pro(a,202,402,77,325)+I(b,451,1112,54,744,U);break}
 case 156:{
  const line='M900 257l-74 112 -39 -4 -57 109 -77 36 -13 84 -124 11 -98 119 -50 -3 -126 144 -57 2 -34 98 -151 126';
  s=full()+cut(P(1,18,300,882,900),line+'V1200H900Z')+D(line,W,23)+turn(tag(a,250,222,405,A,contrast),-9,250,222)+I(b,628,1123,60,488,U);break}
 case 157:s=B()+cut(P(0,0,0,370,955),'M0 0H258L370 955H0Z')+cut(P(1,259,0,373,955),'M266 0H629L563 955H378Z')+cut(P(2,569,0,331,955),'M639 0H900V955H571Z')+R(50,1018,99,57,A)+label(a,b,K,1075);break;
 case 158:s=B('#F2EFE2')+cut(P(0,27,191,711,366),'M27 557A355 355 0 0 1 737 557Z')+cut(P(1,161,639,711,372),'M161 639A355 355 0 0 0 871 639Z')+T(a,201,611,44,364)+I(b,706,611,37,351)+L(396,594,515,594,A,5)+star(777,201,69)+star(123,1001,43);break;
 case 159:s=full()+shade(.22)+turn(D('M56 593A395 192 0 1 0 845 593 A395 192 0 1 0 56 593Z',W,3),-31,450,593)+round(1,198,733,156)+round(2,673,436,174)+star(706,676,28)+star(403,442,42)+star(434,804,19)+pro(a,450,151,94,797,A)+mono(b,450,1119,29,783,W);break;
 case 160:s=B()+T(a,450,207,163,834,K,'heavy',920)+rep(4,i=>P(i,30+212*i,263+[111,0,98,175][i],203,[595,765,608,544][i]))+R(31,1068,185,8,A)+mono(b,648,1119,33,431);break;
 case 161:s=B('#191918')+rep(3,i=>P(i,75,35+338*i,750,321,9)+rep(7,n=>R(21,54+44*n+i*338,32,18,W,3)+R(845,54+44*n+i*338,32,18,W,3))+mono('0'+(i+1),113,331+338*i,23,56,A))+T(a,58,1136,56,463,A,'sans',640,'start')+mono(b,661,1135,24,338,U);break;
 case 162:s=B('#241F1B')+P(0,31,115,411,974,12)+P(1,456,115,412,974,12)+rep(14,i=>R(30+61*i,48,41,28,W,4)+R(30+61*i,1131,41,28,W,4))+turn(mono(a,21,598,21,775,A),-90,21,598)+turn(mono(b,887,601,17,767,A),90,887,601);break;
 case 163:s=full()+shade(.22)+turn(paper(114,67,345,1030,U)+rep(3,i=>P(i+1,130,84+321*i,314,307))+mono(b,287,1071,24,291),-8,288,575)+turn(T(a,661,634,74,381,W,'hand',650,'middle',outline),7,661,634)+star(705,496,57,A)+star(599,737,22,A);break;
 case 164:s=B('#D9D9CC')+D('M0 82Q375 206 900 134 M0 708Q551 562 900 705',K,3)+card(0,66,125,343,461,6)+card(1,499,155,316,376,-6)+card(2,315,631,369,461,-5)+rep(3,i=>turn(R([214,639,461][i],[95,117,597][i],32,100,A,6),-8,[214,639,461][i],[95,117,597][i]))+I(a,182,926,51,305)+mono(b,446,1150,26,741);break;
 case 165:{
  const r=286*j;
  s=B('#E3DFD2')+C(577,525,290,K)+rep(9,i=>c.circle(577,525*h,r-11*j*i,N,'stroke="#55514B" stroke-width="1.3"'))+round(1,577,525,156)+C(577,525,19,W)+R(46,244,520,601,K,0,.19)+P(0,37,231,516,606)+R(37,831,516,8,A)+label(a,b,K,985);break}
 case 166:s=full()+shade(.44)+R(66,267,768,643,'#252423',45)+R(92,299,716,444,A,23)+T(a,451,389,58,637,contrast,'heavy',830)+R(146,438,608,243,K,116)+round(1,269,558,102)+round(2,627,558,102)+C(269,558,23,U)+C(627,558,23,U)+D('M269 558Q464 690 627 558',W,4)+mono(b,448,826,29,624,W)+rep(4,i=>C(96+i%2*706,302+574*Math.floor(i/2),8,U));break;
 case 167:s=B('#222128')+rep(54,i=>{const n=71+46*Math.sin(i*.83)+44*Math.cos(i*.45);return L(28+16*i,565-n,28+16*i,565+n,A,8)})+rep(4,i=>{const l=[428,711,584,355][i];return P(i,52+206*i,561-l/2,176,l,88)})+T(a,450,149,77,807,U)+L(96,1014,804,1014,W,3)+L(96,1014,489,1014,A,8)+C(489,1014,13,A)+mono(b,451,1106,29,635,W);break;
 case 168:s=B('#96816A')+paper(35,98,833,996)+P(0,68,322,348,398)+P(1,473,127,368,933)+R(439,101,23,988,K,0,.07)+rep(9,i=>L(440,154+i*106,461,154+i*106,K,5))+T(a,244,241,52,344,K,'serif')+I(b,243,851,40,331,A);break;
 case 169:s=B()+rep(21,i=>L(27,83+i*54,875,83+i*54,A,1.5))+L(113,0,113,1200,'#D48882',2)+rep(7,i=>C(55,120+i*157,17,'#7B766A'))+card(0,175,184,466,664,-4)+card(1,567,526,288,305,8)+card(2,247,790,308,331,5)+[301,667,358].map((x,i)=>turn(R(x,[159,518,747][i],161,44,'#DCC98A',0,.78),-7,x,[158,518,747][i])).join('')+T(a,486,112,56,641,K,'hand')+I(b,713,1052,36,257);break;
 case 170:s=B()+rep(4,i=>stamp(i,67+i%2*394,154+449*Math.floor(i/2),368,423))+turn(c.circle(450,587*h,103*j,N,'stroke="'+A+'" stroke-width="6"')+rep(4,i=>L(387,554+i*19,516,554+i*19,A,4)),-18,450,587)+T(a,447,100,63,737,K,'serif')+mono(b,447,1131,26,737,A);break;
 case 171:s=B()+P(0,28,31,844,643)+L(564,736,564,1148,m)+rep(4,i=>L(79,892+67*i,512,892+67*i,m,1))+T(a,293,821,53,426,A,'hand')+turn(stamp(1,638,736,195,219),6,735,845)+I(b,724,1085,29,265);break;
 case 172:s=full()+shade(.23)+R(300,0,300,1200,U,0,.13)+L(300,0,300,1200,W,1)+L(600,0,600,1200,W,1)+D('M163 496C55 696 804 444 675 866',W,6,N,dash)+round(1,162,379,129)+round(2,652,908,166)+icon(360,595,'+',A)+tag(a,631,159,383,A,contrast)+tag(b,219,1077,364);break;
 case 173:s=full()+shade(.23)+rep(3,i=>{const x=64+265*i,y=[348,265,442][i];return turn(D('M'+(x+123)+' 0V'+(y+55),K,4)+R(x,y,239,573,W,29)+C(x+119,y+52,18,K)+P(i+1,x+12,y+99,215,383)+mono('0'+(i+1),x+119,y+544,27,139),[4,-2,3][i],x+119,y+51)})+tag(a,325,126,467,A,contrast)+pro(b,451,1130,47,772);break;
 case 174:s=B('#D5CBB7')+rep(2,i=>R(35+435*i,201,402,724,A,96)+R(49+435*i,218,374,696,K,81)+P(i,59+435*i,230,354,673,71)+R(71+435*i,937,328,12,U,6))+L(0,1007,900,1007,m,2)+T(a,450,129,62,805)+I(b,450,1124,41,770);break;
 case 175:s=B('#DDDCD6')+rep(3,i=>R(23+i*292,213,271,532,U,137)+R(38+i*292,234,241,487,K,120)+P(i,47+i*292,249,223,452,112))+L(0,819,900,819,m,2)+L(0,826,900,826,U,4)+T(a,450,1008,115,806,K,'heavy',850)+mono(b,450,1093,27,723);break;
 case 176:s=B()+L(44,59,856,59,K,7)+L(44,71,856,71,K,2)+T(a,450,221,133,806,K,'serif',710)+L(44,258,856,258,K,3)+mono(b,450,303,27,745,A)+L(44,326,856,326,K,2)+P(0,44,351,505,763)+L(570,351,570,1115,K,1)+P(1,588,569,269,545)+star(722,461,63,A,8)+L(44,1144,856,1144,K,6);break;
 case 177:s=B()+turn(T(a,113,630,139,1060,A,'heavy',930),-90,113,630)+P(0,225,37,643,644)+P(1,225,694,311,393)+P(2,548,694,320,393)+mono(b,546,1151,29,633);break;
 case 178:s=B()+T(a,46,155,104,807,K,'serif',410,'start')+P(0,42,214,444,851)+rep(3,i=>L(517,218+i*278,857,218+i*278,K,2)+T('0'+(i+1),571,337+i*278,53,97,A,'serif')+P(i+1,639,235+i*278,216,237))+I(b,443,1149,47,780);break;
 case 179:s=B()+P(0,42,55,397,759)+P(1,459,391,397,755)+T('“',664,270,276,310,A,'serif')+T('”',222,1051,267,310,A,'serif')+I(a,649,323,55,356)+I(b,224,1116,55,346);break;
 case 180:s=full()+turn(R(-104,701,1110,279,A)+P(1,43,726,211,227)+P(2,268,726,211,227)+two(a,b,675,830,344,contrast),-10,450,839);break;
 case 181:s=B()+rep(4,i=>P(i,13+i%2*484,14+Math.floor(i/2)*645,390,529))+T(a,450,626,82,789,K,'serif',480)+turn(mono(b,448,895,26,372,A),-90,448,895);break;
 case 182:s=B('#E8DFD0')+rep(3,i=>{const x=39+278*i,y=[327,166,327][i];return cut(P(i,x,y,263,954-y),'M'+x+' 954V'+(y+133)+'a131.5 133 0 0 1 263 0V954Z')+mono('0'+(i+1),x+130,994,22,128,A)})+T(a,451,1109,74,769,K,'serif',420)+I(b,451,1162,37,778,A);break;
 case 183:s=B(A)+round(0,450,342,273)+cut(P(1,0,704,900,496),'M0 704Q450 820 900 704V1200H0Z')+T(a,451,683,73,794,contrast,'serif',470)+tag(b,451,1118,479);break;
 case 184:s=B('#1C1B1C')+P(0,42,233,199,484)+P(1,253,244,394,687)+P(2,659,485,199,479)+D('M210 174H26V350M690 1024H874V850',A,10)+pro(a,450,132,87,795,U)+mono(b,451,1108,32,682,A);break;
 case 185:s=B()+rep(4,i=>P(i,20+i*217,445-i*113,208,638)+mono('0'+(i+1),123+i*217,1121-i*113,23,123,A))+T(a,232,141,68,426,K,'serif')+I(b,662,1105,38,388);break;
 case 186:s=P(0,0,0,900,594)+P(1,0,600,900,600)+R(0,594,900,7,A)+D('M732 384 C933 665 106 490 236 643S330 556 155 856',A,7)+turn(D('M681 249Q620 372 747 411L776 366L728 346L715 304L739 273Z',K,4,A),-15,717,359)+turn(D('M113 786Q40 909 183 948L207 903L159 883L146 841L170 810Z',K,4,A),161,152,869)+tag(a,227,484,367,A,contrast)+tag(b,695,1057,338,A,contrast);break;
 case 187:{
  const [x,y]=touch(492,815);
  s=full()+D('M198 433Q226 690 '+x+' '+y+' M699 372Q737 562 '+x+' '+y,U,4)+P(1,53,67,284,368,141)+P(2,567,51,262,326,135)+D('M193 429l-19 29h37Z M699 369l-18 32h37Z',N,0,A)+C(x,y,7,U)+label(a,b,U,1055);break}
 case 188:s=B('#E3DED4')+card(0,100,63,548,620,-4,a)+card(1,289,546,514,594,5,b)+turn(D('M337 705V449a60 60 0 0 1 120 0v240a39 39 0 0 1 -78 0v-204a17 17 0 0 1 34 0v160',A,15),16,390,563);break;
 case 189:s=full()+tr(cut(P(1,11,127,434,405),'M41 188L430 127L371 178L432 170L388 201L434 406L389 394L428 440L48 528L90 480L21 489L70 450L13 322L58 321L24 299Z'),-58,149)+cut(P(2,473,673,409,415),'M477 741L838 678L814 710L868 695L828 776L882 924L837 934L855 987L515 1088L556 1025L487 1045L516 958L473 824L531 821Z')+turn(tag(a,219,630,366,A,contrast),-11,219,630)+tag(b,619,1098,422);break;
 case 190:s=B('#EDEBDD')+rep(4,i=>{let x=75+i%2*381,y=195+Math.floor(i/2)*391;return cut(P(i,x,y,365,403),'M'+(x+181)+' '+(y+376)+' C'+(x-203)+' '+(y+75)+' '+(x+121)+' '+(y-67)+' '+(x+181)+' '+(y+72)+' C'+(x+251)+' '+(y-67)+' '+(x+550)+' '+(y+75)+' '+(x+181)+' '+(y+376)+'Z')})+T(a,450,140,75,683,A,'serif')+C(450,578,40,A)+star(450,578,26,U)+I(b,450,1094,58,677,A);break;
 case 191:s=B('#F0E7D8')+D('M58 596L450 240L842 596V1041H58Z',K,2,'#C9B495')+card(0,94,199,413,637,-13)+card(1,371,263,414,589,10)+D('M58 596L450 810L842 596V1041H58Z','#C1AF94',3,'#FAF3DD')+D('M58 1041L450 795L842 1041','#C1AF94',3,'#EEE1C3')+T('♥',450,855,134,218,A)+I(a,450,132,76,768,A)+mono(b,451,1132,32,705);break;
 case 192:s=full()+shade(.13)+T(a,450,163,83,793,U,'sans',350)+rep(2,i=>R(80,685+i*187,740,167,W,46,.93)+P(i+1,99,699+i*187,194,139,26)+mono('0'+(i+1),364,747+i*187,30,94)+L(331,776+i*187,728,776+i*187,m)+L(331,803+i*187,621,803+i*187,m))+I(b,450,1127,51,677,U);break;
 case 193:s=B('#E0E4E5')+paper(36,74,828,1049,U)+dot(62,112)+R(213,90,433,53,gray,14)+T(a,438,125,28,395)+rep(3,i=>P(i+1,61,200+i*306,225,260,15)+C(308,326+306*i,7,A))+P(0,328,194,507,818,8)+I(b,579,1089,35,474);break;
 case 194:s=full()+clip(P(1),R(453,0,447,1200))+L(453,0,453,1200,W,6)+C(453,579,66,A)+T('↔',453,604,68,102,contrast)+tag(a,222,1092,348)+tag(b,675,1092,348);break;
 case 195:s=full()+cam(61,115,778,949,W)+L(309,114,309,1064,W,1)+L(576,114,576,1064,W,1)+C(303,877,123,A)+round(1,303,877,116)+C(599,877,123,U)+round(2,599,877,116)+tag(a,448,128,491,A,contrast)+mono(b,450,1129,30,817,U);break;
 case 196:s=B(W)+strips(3,0,0,298,372,301,0)+rep(3,i=>pro(String(3-i),75+i*301,339,80,105,A))+P(3,0,378,900,822)+tag(a,450,376,512,A,contrast)+pro(b,450,1115,83,815,U);break;
 case 197:s=B('#F5EACF')+L(0,544,900,544,K,22)+rep(2,i=>C(235+430*i,558,208,K)+round(i,235+430*i,558,190))+T(a,451,211,106,819,A,'heavy',880)+D('M212 857Q452 1088 692 857',K,11)+I(b,450,1105,48,747);break;
 case 198:s=strips(3,0,0,300,1200,300,0)+shade(.14)+L(0,735,900,735,W,3)+rep(3,i=>C(150+300*i,735,17,A))+pro(a,450,661,99,817)+mono(b,450,810,33,738,U);break;
 case 199:s=B('#24483D')+rep(4,i=>{const x=69+i*178,y=i===0||i===3?290:204;return turn(R(x,y,228,535,U,20)+P(i,x+12,y+72,204,393,13)+T(['♥','♠','♦','♣'][i],x+40,y+48,37,59,i%2?K:A)+mono('0'+(i+1),x+183,y+509,25,54),-15+10*i,x+114,y+266)})+label(a,b,U,1058);break;
 case 200:s=B(A)+P(0,0,0,900,507)+P(1,0,694,900,506)+C(108,595,67,contrast)+R(35,595,145,80,A)+C(783,599,60,contrast)+C(804,572,53,A)+T(a,305,615,45,246,contrast,'serif')+L(450,543,450,658,contrast)+I(b,590,615,45,241,contrast);break;
 default:throw Error('拼贴编号超出范围');
 }
 return G(s,'','data-layout="collage-'+id+'"');
}

// Independent full-photo plates. Compose in local coordinates, then fit each
// rotated unit into a real patch of negative space on the final crop.
function portraitLayouts(id,c,options={},restore){
 const {H,fx,fy,fw,fh,accent:A,photo,group:g,text,path:p,line:l,circle:o,rect:r,star:s}=c;
 const W='#FFFDF3',K='#15131A',P='#F46190',C='#5DEBF5',Y='#FFE67F',I='font-style="italic"',B='heavy',D='hand',F='serif',M='mono',N='sans';
 const a=String(c.a??'').trim(),b=String(c.b??'').trim(),arr=t=>Array.from(t),many=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('');
 const tilt=(str,x,y,z=0,k=1)=>g(str,'translate('+x+' '+y+') rotate('+z+') scale('+k+')');
 const marks=(n,fn)=>many(n,i=>fn(i,2*Math.PI*i/n));
 const oval=(x,y,u,v,col,w=3,fill='none',e='')=>'<ellipse cx="'+x+'" cy="'+y+'" rx="'+u+'" ry="'+v+'" stroke="'+col+'" stroke-width="'+w+'" fill="'+fill+'" '+e+'/>';
 const bold='paint-order="stroke fill" stroke="#190A1F" stroke-opacity=".23" stroke-width="2"';
 const units=t=>arr(t).reduce((n,ch)=>n+(/[^\x00-\x7f]/.test(ch)?1.02:/[ .,'ijlI!]/.test(ch)?.3:/[MWmw]/.test(ch)?.92:/[A-Z]/.test(ch)?.71:.57),0);
 // textLength bounds long user copy without replacing it with outlines.
 function T(t,x,y,h,w,col=W,font=B,weight=900,angle=0,attr=''){
  if(!t)return '';
  const u=Math.max(.2,units(t)),len=Math.min(w,h*u*(font===D?1.1:1.03)),em=Math.min(h,1.22*len/u);
  return tilt(text(t,0,em*.32,em,col,weight,'middle',font,'textLength="'+len+'" lengthAdjust="spacingAndGlyphs" '+(attr.includes('stroke')?attr:bold+' '+attr)),x,y,angle)
 }
 const sub=(x,y,w=310,col=W,h=29,z=0)=>T(b,x,y,h,w,col,M,600,z);
 const pen=(t,x,y,size,w,col=W,z=0)=>T(t,x,y,size,w,col,D,600,z,I);
 const split=(t)=>{const words=t.split(/\s+/),k=words.length>1,parts=k?words:arr(t),n=Math.ceil(parts.length/2);return [parts.slice(0,n).join(' '.repeat(+k)),parts.slice(n).join(' '.repeat(+k))]};
 const [u,v]=split(a),initial=arr(a)[0]||'',rest=arr(a).slice(1).join('');
 const curve=(t,x,y,w,arc,h,col,font,wt=600)=>{
   const chars=arr(t),n=chars.length;if(n<2)return T(t,x,y,h,w,col,font,wt);
   const step=w/n;
   return many(n,i=>{const f=2*(i+.5)/n-1;return T(chars[i],x+w*f/2,y+f*f*arc,h,step*.98,col,font,wt,Math.atan(4*arc*f/w)*180/Math.PI)})
 };
 const heart=(x,y,j,col=A,z=0)=>tilt(p('M0 18C-4 13 -24 1 -18 -12Q-10 -23 0 -10Q11 -23 18 -12C25 0 5 14 0 18Z','none',0,col),x,y,z,j/19);
 const spark=(x,y,j,col=A)=>s(x,y,j,col,4);
 const burst=(x,y,j,col=A)=>tilt(marks(12,(i,z)=>l(32*Math.cos(z),32*Math.sin(z),(i%2?42:54)*Math.cos(z),(i%2?42:54)*Math.sin(z),col,4)),x,y,0,j/54);
 const pearl=(x,y,j,col=A)=>o(x,y,j,col)+o(x-j*.28,y-j*.33,j*.26,W);
 const eyes=(x,y,k=1,col=K)=>tilt(o(-11,0,3,col)+o(11,0,3,col)+p('M-5 5Q0 12 5 5',col,2.2),x,y,0,k);
 const bow=(x,y,k,col=A,z=0)=>tilt(p('M0 0Q-34 -24 -28 -4Q-30 12 0 0Q38 -20 28 0Q25 12 0 0',col,4,col)+o(0,0,4,W),x,y,z,k);
 const cross=(x,y,col=W)=>l(x-12,y,x+12,y,col,3)+l(x,y-12,x,y+12,col,3);
 const dash='stroke-dasharray="7 11"';
 const side=Math.abs(fx-450)<90?(id%2?1:-1):(fx>=450?-1:1),near=450+side*194;
 // Offset print effects share one editable title instead of duplicating copy.
 const alias=c.uid+'lettering';
 const stamp=(x,y,col,attr='')=>'<use xlink:href="#'+alias+'" x="'+x+'" y="'+y+'" color="'+col+'" '+attr+'/>';
 const master=markup=>'<defs><g id="'+alias+'">'+markup+'</g></defs>';
 const touch=options.touch,mask=options.foreground;
 let count=0,out=photo(0,0,0,900,H);
 // x,y are desired centre and relative height, w,h are half-extents.
 function plate(x,y,w,h,z,art){
   const target=touch&&count===0,flank=target?touch[0]*900:x,level=target?touch[1]*H:y*H;
   count++;
   const rad=z*Math.PI/180,co=Math.abs(Math.cos(rad)),si=Math.abs(Math.sin(rad));
   const ww=w*co+h*si,hh=h*co+w*si,margin=Math.min(24,H*.036);
   const zones=[[margin,margin,900-margin,fy-fh*.57-9],[margin,fy+fh*.57+9,900-margin,H-margin],[margin,margin,fx-fw*.58-12,H-margin],[fx+fw*.58+12,margin,900-margin,H-margin]];
   const compact={digital:.61,print:.67,sticker:.73,note:.72,doodle:.82};
   const maxScale=Math.min(compact[options.family]||1,Math.sqrt(H/790));
   const candidates=[];
   for(const [left,top,right,bottom] of zones){
    const k=Math.min(maxScale,(right-left)/(2*ww),(bottom-top)/(2*hh));if(k<=0)continue;
    const X=clamp(flank,left+k*ww,right-k*ww),Y=clamp(level,top+k*hh,bottom-k*hh);
    candidates.push({x:X,y:Y,k,cost:Math.hypot(flank-X,level-Y)+(maxScale-k)*(target?390:645)})
   }
   const q=candidates.sort((m,n)=>m.cost-n.cost)[0]||{x:450,y:H*.88,k:Math.min(.8,H*.08/h)};
   out+=tilt(art,q.x,q.y,z,q.k);
 }
 const right=450+side*148;
 switch(id){
 case 201:
   plate(450,.12,419,151,0,T(a,0,-8,234,807,A,F,500)+l(-400,108,400,108,A,2));
   plate(450,.915,279,25,0,spark(-252,0,17,A)+sub(0,0,409,W,32)+spark(252,0,17,A));break;
 case 202:
   plate(427,.74,394,157,-10,T(a,-24,-18,230,688,A,F,400,0,I)+p('M-344 90C-105 58 231 152 366 -45',W,4)+sub(204,127,301));break;
 case 203:
   plate(464,.48,402,114,0,p('M-311 -100Q-422 4 -311 100 M311 -100Q422 4 311 100',A,5)+o(-307,63,11,A)+T(a,0,-19,129,541,W)+sub(0,70,416,A,31));break;
 case 204:
   plate(right,.16,289,151,-14,p('M-252 -21Q0 -205 252 -21',W,3)+many(21,i=>{const t=i*.1-1,y=-113+92*t*t;return l(252*t,y,252*t+t*5,y+(i%5?10:20),W,2)})+curve(b,0,-138,470,83,24,A,M)+T(a,0,43,147,493,A,F,500,0,I));break;
 case 205:
   plate(near,.58,297,183,0,T(initial,-150,-1,282,249,A,F,500)+T(rest,126,45,115,319,W,F,500,0,I)+sub(110,-66,308,A,27)+l(-43,-36,263,-36,A,2));break;
 case 206:
   plate(450,.74,407,176,0,T(u,-111,-73,131,559,W,F,500)+T(v,115,57,143,558,A,F,600,0,I)+l(62,-153,-100,140,W,4)+sub(261,-109,248,W,22));break;
 case 207:
   plate(near,.53,282,185,6,oval(-130,47,120,120,A,3)+oval(-130,47,104,104,A,1.5)+o(-51,-80,23,A)+oval(-159,-127,30,30,W)+o(-216,-52,9,W)+T(a,65,49,101,390,W,F,600)+pen(b,117,-62,52,288,A,-12));break;
 case 208:
   plate(450,.64,411,175,0,T(a,0,-19,219,787,'none',B,900,0,'stroke="'+A+'" stroke-width="4"')+T(b,74,60,66,558,W,F,600,-7,I)+l(-340,104,-181,104,W,5));break;
 case 209:
   plate(450,.83,366,152,-7,tilt(oval(0,0,334,85,A,3)+oval(12,3,337,77,W,1.8),0,-24,-3)+pen(a,0,-27,137,598,W,-5)+sub(0,118,364,A,23));break;
 case 210:{
   const n=arr(a).length;
   plate(450,.14,406,177,0,many(n,i=>{const f=(i+.5)/n;return T(arr(a)[i],-367+725*(f*.66+.34*f*f),-59+127*f,92+98*f,(.66+.68*f)*708/n,A)})+T(b,-168,115,44,392,W,F,500,0,I));break}
 case 211:{
   const n=arr(a).length;
   plate(450+side*302,.41,89,271,0,many(n,i=>T(arr(a)[i],0,-226+(i+.5)*413/n,Math.min(80,389/n),100,W,F,500))+l(-56,195,56,195,A,3)+sub(0,232,165,A,21));break}
 case 212:
   plate(near,.68,268,164,0,many(3,i=>tilt(r(-5,-129,10,258,4,A,'fill-opacity="'+(.94-i*.24)+'"'),-193+i*25,-14,19))+T(a,77,-9,99,346,W,F,500)+sub(59,102,301,A,26));break;
 case 213:
   plate(450,.10,365,109,0,p('M-348 -13V-91H-258 M348 13V91H258',A,6)+T(a,0,-9,100,577,W,F,600)+o(-277,85,6,A)+sub(-97,84,306,W,23));break;
 case 214:
   plate(450,.65,377,140,0,p('M-356 12H-79L27 -45H343',A,10)+o(-283,12,19,K)+o(-283,12,13,W)+o(262,-45,19,K)+o(262,-45,13,W)+T(a,-186,-68,67,326,W,N,800)+sub(156,49,380,A,29));break;
 case 215:
   plate(right,.74,310,186,-4,many(15,i=>tilt(l(0,0,0,i%3?-96:-124,A,2),-157,-8,-65+i*9))+T(a,118,-15,88,331,W,F,600)+many(2,i=>tilt(p('M-282 50q74 -27 145 0t140 0t145 0t140 0',A,3),0,18*i))+pen(b,43,128,52,376,W));break;
 case 216:{
   const n=arr(a).length;
   plate(450+side*279,.35,132,232,0,many(n,i=>T(arr(a)[i],i%2?-15:77,-166+Math.floor(i/2)*302/Math.max(1,Math.ceil(n/2)-1)+(i%2?48:0),Math.min(78,308/(Math.ceil(n/2)+1)),80,W,F,700))+sub(-101,34,264,A,29,-90)+o(-99,-181,25,A)+o(-99,-181,7,W));break}
 case 217:
   plate(450,.14,343,111,0,many(63,i=>o(-308+i%21*30,40+Math.floor(i/21)*22,1.9,A))+many(4,i=>spark(-234+i*156,10,10,A))+T(a,0,-54,71,586,W,N,500)+sub(0,71,312,W,28));break;
 case 218:
   plate(450,.85,400,91,0,[-1,1].map(d=>many(5,i=>l(d*286,(i-2)*5,d*382,(i-2)*21,A,2))).join('')+T(a,0,-28,82,521,A,F,600)+T(b,0,49,34,442,W,F,400,0,I));break;
 case 219:{
   const n=arr(a).length;
   plate(near,.58,281,209,0,many(n,i=>{const x=-234+(i+.5)*468/n,y=[56,-7,98,14][i%4];return l(x,-181,x,y-54,A,2)+o(x,y-55,5,A)+T(arr(a)[i],x,y,80,396/n,W,F,600)})+sub(111,179,306,A,22));break}
 case 220:
   plate(near,.18,253,156,0,o(-100,-27,104,A)+T(a,42,-4,132,352,W,N,900,0,'paint-order="stroke fill" stroke="#392B28" stroke-width="3"')+spark(187,-96,22,W)+spark(218,-118,8,A)+sub(59,117,362,A,24));break;
 case 221:
   plate(right,.48,274,178,-9,oval(8,8,118,87,A,4)+tilt(oval(0,0,122,79,A,2),4,8,12)+p('M-172 94Q-188 14 -107 16L-121 2M-107 16L-124 34',W,4)+pen(a,28,-116,61,421,W,2)+pen(b,58,131,42,372,A,4));break;
 case 222:
   plate(near,.57,249,150,-8,p('M-181 78L-221 -72C-234 -122 -152 -136 -156 -70C-127 -138 -58 -85 -99 -37L-171 67L-205 -67Q-214 -117 -170 -87L-162 -61',A,6)+pen(a,77,-29,66,313,W,-7)+pen(b,61,62,44,287,A,7)+heart(200,99,14,A,15));break;
 case 223:
   plate(450,.84,401,156,-8,p('M-369 44C-158 -166 -253 130 86 -35C304 -137 229 60 355 -31',A,9)+p('M-370 58C-153 -153 -250 142 91 -23C305 -126 242 76 358 -15',A,2)+bow(-339,23,.81,A,-39)+bow(351,-21,.87,A,-38)+pen(a,-58,-72,84,496,W,7)+pen(b,131,88,47,343,W,-3));break;
 case 224:
   plate(near,.61,286,163,-3,pen(a,-91,-75,80,312,W)+p('M-232 -52L43 -97L-193 -72L-9 -53L-167 -102',A,6)+pen(b,15,62,74,494,W,-10)+p('M-89 145 Q129 85 251 89',A,4));break;
 case 225:
   plate(near,.47,286,207,5,p('M-148 20C-280 -12 -300 -142 -159 -168C38 -223 113 -62 -5 -8Q-27 10 -53 13L-42 42L-108 15',A,4)+pen(a,-99,-72,66,286,W,-5)+p('M-44 47C30 133 146 -22 213 68L193 58M213 68L209 44',A,4,'none',dash)+pen(b,104,131,74,322,A,-11));break;
 case 226:
   plate(450,.12,389,141,0,p('M-367 45H-275L-250 17L-233 59L-197 -12L-172 50L-143 26H-91C-52 26 -28 61 0 61C71 -4 74 -60 37 -58C18 -59 0 -32 0 -20C-48 -123 -119 -11 0 61H71L96 35L119 72L148 -3L173 32L219 24H366',A,5)+pen(a,-184,-77,72,351,W,-5)+pen(b,194,100,44,330,W,-4));break;
 case 227:
   plate(right,.60,275,213,4,p('M0 -94C-167 -293 -200 -73 -106 -85Q-34 -86 0 -94C148 -284 206 -62 96 -78Q27 -79 0 -94C-73 -67 -65 59 -238 30M0 -94C26 -27 68 137 235 111',A,6)+o(0,-94,11,W)+pen(a,-111,95,81,292,W,-10)+pen(b,61,170,42,371,A,0));break;
 case 228:
   plate(450,.70,348,154,-7,curve(a,-39,-49,524,64,68,W,D,700)+tilt(o(0,0,60,A)+eyes(0,-3,2.5)+p('M-38 17Q0 64 37 17',K,4),266,19,21)+pen(b,42,92,62,350,A,8));break;
 case 229:
   plate(near,.60,267,198,0,burst(-48,-31,117,A)+o(-48,-31,52,A)+eyes(-48,-31,2)+curve(a,-26,119,420,-94,65,W,D)+pen(b,124,-118,36,245,W,9));break;
 case 230:
   plate(450,.18,373,157,-4,p('M-308 -29L-66 46L9 -59L85 7L322 -91',W,3,'none',dash)+s(-307,-30,52,A,5,-11)+spark(-69,48,17,A)+spark(9,-56,25,W)+spark(85,7,14,A)+spark(321,-93,34,A)+pen(a,-100,-92,61,362,A,-6)+pen(b,122,82,47,342,W,5));break;
 case 231:
   plate(450,.67,354,210,-6,tilt(oval(0,0,337,76,A,4),0,-9,-22)+tilt(oval(0,0,333,85,W,2.5),0,-9,17)+T(a,0,-18,145,553,A,B,900,0,I)+pearl(257,-131,27)+spark(-287,127,40,W)+sub(139,154,323,W,25));break;
 case 232:
   plate(450,.69,393,171,-8,master(T(a,0,0,173,704,'currentColor',B,900,0,'paint-order="stroke fill"'))+stamp(0,-20,A,'stroke="#4B1650" stroke-width="29"')+stamp(0,-26,A,'stroke="#FFF6EC" stroke-width="14"')+tilt(r(-42,-4,84,8,4,W),-240,-73,-7)+spark(321,-121,25,W)+pearl(-229,99,32)+pearl(-166,82,15)+sub(118,105,406,W,35));break;
 case 233:{
   const pix=['0110110','1111111','1111111','0111110','0011100','0001000'];
   plate(450,.71,364,121,0,pix.map((row,i)=>many(7,j=>+row[j]?r(-336+j*17,-68+17*i,17,17,0,A):'')).join('')+T(a,34,-38,103,449,W,M,800)+sub(26,56,395,A,36)+p('M303 21L349 53L303 84Z','none',0,A)+r(282,20,11,66,0,A));break}
 case 234:
   plate(right,.16,331,201,-12,g(s(0,0,188,A,19,3),'scale(1.46 1)')+T(a,0,-16,104,391,K,B,900,0,I)+sub(0,54,287,K,22)+[-1,1].map(d=>many(2,i=>tilt(p('M0 -62Q33 0 0 62',W,6),d*(273+i*28),0,d===1?0:180))).join(''));break;
 case 235:
   plate(450,.58,356,187,0,p('M-327 -141Q0 83 327 -141',W,3)+many(23,i=>{const t=(i-11)/11;return tilt(r(-8,-8,16,16,1,i%3?A:W),327*t,-29-112*t*t,45)})+spark(0,-25,28,A)+T(a,0,61,110,471,W,F,600)+sub(0,149,353,A));break;
 case 236:
   plate(options.family ? near : 450,options.family ? .65 : .84,360,128,0,p('M-337 -97H-279L-250 -64V6H-337ZM-279 -97V-64H-250',A,5)+T(a,70,-43,97,522,W,M,800)+many(15,i=>r(-334+45*i,32,35,22,3,i<11?A:W,'opacity="'+(i<11?1:.34)+'"'))+sub(-78,97,441,W,options.family ? 32 : 26)+p('M273 77L299 93L273 109M307 77L333 93L307 109',A,5));break;
 case 237:
   plate(right,.70,281,189,0,many(37,i=>tilt(l(0,-204,0,i%6?-186:-160,A,i%6?3:6),-28,48,-102+i*5.5))+T(a,-34,22,140,238,W)+l(-27,79,206,116,A,6)+o(-27,79,12,W)+sub(99,150,247,W,25));break;
 case 238:
   plate(450,.82,409,147,-7,master(T(a,0,0,131,660,'currentColor',B,900,0,I))+[-1,1,0].map(i=>stamp(47+i*9,-10+i*4,i===1?'#FF3169':i===-1?A:W)).join('')+many(3,i=>p('M'+(-301-i*32)+' -57l-33 44l33 44Z','none',0,A))+sub(166,100,406,A,32));break;
 case 239:{
   const pix=['1100000','1111000','1111111','0111111','0001111','0011100','0001000'];
   const wing=pix.map((row,i)=>many(7,j=>+row[j]?r(j*18,i*18,18.1,18.1,0,i<3?A:'#E3B1FB'):'')).join('');
   plate(450,.14,392,146,0,tilt(wing,-378,-114)+g(wing,'translate(378 -114) scale(-1 1)')+T(a,0,0,154,483,A,F,700,0,I)+spark(-192,100,22,W)+sub(0,113,307,W,26)+spark(204,94,29,W));break}
 case 240:
   plate(450,.48,405,116,0,p('M-341 -79H-289V-29H-239V21H-289V73H-341V21H-393V-29H-341Z','none',0,A)+o(-316,-4,10,K)+T(a,0,-20,134,402,W,B,900,0,I)+sub(0,74,367,A,29)+pearl(280,41,42,P)+pearl(350,-43,42,A));break;
 case 241:
   plate(450,.73,396,172,-8,T(a,-31,-17,212,629,A,B,900,0,I)+many(3,i=>p('M'+(-374+29*i)+' '+(-61+36*i)+'l707 -26l-590 39Z','none',0,K))+sub(60,122,493,W,32));break;
 case 242:
   plate(450,.68,392,154,-17,T(a,-22,-64,135,717,A)+l(-369,16,364,16,W,6)+sub(-115,76,476,W,34)+p('M162 78H330V45M298 71L330 42L360 71',A,7));break;
 case 243:
   plate(450,.74,401,206,0,T(u,-58,-85,167,649,A)+T(v,-14,64,174,620,W)+sub(354,16,273,A,29,-90));break;
 case 244:
   plate(right,.16,319,189,-6,p('M-269 -6H-109L-37 -85H248M199 -127L251 -85L199 -47M-109 -6L-37 99H266M220 63L269 99L220 137',A,8)+T(a,-99,-118,66,352,W,B,900,-10)+sub(106,54,296,W,24,7)+o(-267,-6,13,W));break;
 case 245:
   plate(450,.13,381,160,0,many(84,i=>o(-350+(i%12)*29,-125+29*Math.floor(i/12),12-(i%12)*.88,A))+T(a,69,-18,180,564,W)+sub(152,100,379,A,30));break;
 case 246:
   plate(450,.77,379,189,0,many(5,i=>p('M'+(-169+69*i)+' -93h36l'+(-61+34*i)+' 165h-86Z','none',0,A))+T(a,0,85,183,522,W,B,900,0,'stroke="'+K+'" stroke-width="5" paint-order="stroke fill"')+sub(0,-139,330,W,26));break;
 case 247:
   plate(450,.66,396,187,-7,many(3,i=>tilt(p('M-321 90H-103C63 90 -18 -87 148 -87H331M-337 78V102M346 -99V-75',A,6),i*14-14,i*21-21))+T(a,-172,-33,113,365,W,B,900,0,I)+sub(180,59,334,W,31));break;
 case 248:
   plate(450,.16,381,178,-8,curve(a,0,-82,642,91,165,A,B,900)+many(5,i=>tilt(l(0,0,0,49+i*11,W,5),-288+i*25,45-i*5,16))+sub(121,124,442,W,35));break;
 case 249:
   plate(450,.69,397,170,0,master(T(a,0,0,179,666,'currentColor',B,900))+many(17,i=>stamp(17-i*3,-56+i*4,i===16?A:K))+sub(88,124,510,W,31));break;
 case 250:
   plate(right,.69,346,145,-4,p('M-151 -109A118 118 0 1 0 -110 -66',A,4)+tilt(p('M0 -126L-31 0H31Z','none',0,A)+p('M0 126L-31 0H31Z','none',0,W)+o(0,0,9,K),-207,-5,35)+T(a,116,-24,101,423,W)+l(-208,76,290,76,A,3)+sub(78,107,372,W,27));break;
 case 251:
   plate(near,.46,258,161,-14,oval(0,0,233,135,A,6)+oval(-6,5,215,116,A,2)+curve(b,0,-82,289,38,27,W,M)+T(a,0,22,91,363,A,F,900)+many(3,i=>s(-35+i*35,87,11,W,5)));break;
 case 252:
   plate(450,.83,365,166,0,[C,P,A].map((color,i)=>o(-266+i*34,-127,23,color,'fill-opacity=".88"')).join('')+T(a,0,2,204,674,A,F,700)+cross(-302,127)+cross(302,127)+sub(0,127,461,W,31));break;
 case 253:
   plate(right,.14,340,153,-8,oval(-178,0,131,131,A,4)+oval(-178,0,115,115,A,2)+heart(-178,0,61,A,10)+many(3,i=>tilt(p('M-116 42q51 -31 101 0t97 0t105 0t96 0',A,3),0,i*18))+T(a,125,-49,80,362,W,F,500,-3,I)+sub(175,112,268,W,25));break;
 case 254:{
   const rough=many(54,i=>'L'+(-317+i*12)+' '+(72+Math.sin(i*4)*7));
   plate(450,.68,352,123,-8,p('M-317 -77V68'+rough+'L319 -69L84 -79L61 -70Z','none',0,A)+T(a,-73,-12,88,425,K,F,600,0,I)+many(23,i=>r(166+i*5,-48,i%4?1.5:4.4,70,0,K))+sub(133,107,327,W,24));break}
 case 255:
   plate(450,.82,343,130,0,T(a,-57,-56,83,520,W,M,700)+p('M240 -97V-20H179L200 -40M179 -20L201 -1',A,5)+sub(-15,69,529,W,46)+r(273,34,27,66,0,A));break;
 case 256:
   plate(right,.52,318,182,7,o(-106,-4,147,A,'opacity=".91"')+o(111,31,128,'#FFE7B9','opacity=".83"')+many(9,i=>l(-232+i*28,-115,-205+i*28,94,'#3869EF',3))+T(a,11,-27,151,534,K)+sub(56,96,337,K,28));break;
 case 257:
   plate(450,.69,363,148,0,tilt(r(-88,-88,176,176,1,'none','stroke="'+A+'" stroke-width="3"'),-218,0,45)+T(initial,-218,-4,127,142,A,F,600)+T(rest,127,-43,120,425,W,F,500)+l(-49,28,319,28,A,2)+T(b,126,77,43,372,W,F,500,0,I));break;
 case 258:
   plate(450,.83,373,145,-3,p('M-348 -92H227V57'+many(29,i=>'l-10 14l-10 -14')+'Z','none',0,A)+T(a,-59,-18,114,530,K,M,900)+l(248,-84,248,46,W,3,dash)+sub(308,5,233,W,30,90));break;
 case 259:
   plate(right,.73,309,145,3,p(marks(28,(i,z)=>(i?'L':'M')+(-166+Math.cos(z)*(117+7*Math.sin(i*3)))+' '+(Math.sin(z)*(111+9*Math.sin(i*4))))+'Z',A,6,A)+oval(-167,0,91,91,'#FDCD8C',3)+p('M-214 63Q-158 9 -136 -66M-185 28Q-235 24 -223 -9Q-194 -5 -185 28M-153 -26Q-188 -39 -174 -67Q-147 -63 -153 -26M-171 9Q-132 -29 -112 -4Q-125 20 -171 9','#FCDD98',4)+pen(a,113,-16,104,366,W,-8)+p('M-16 84Q111 47 273 69',W,3)+sub(118,105,278,W,22));break;
 case 260:
   plate(450,.69,375,168,0,many(13,i=>tilt(p('M0 0L-97 -195Q-33 -214 0 -194Z',A,2),-122,88,-52+i*7))+T(a,98,-13,146,510,W,F,700)+sub(149,109,334,A,29));break;
 case 261:
   plate(near,.49,243,169,-4,p('M-79 42Q-111 -3 -100 -83L-49 -49Q10 -62 45 -49L99 -84Q112 -6 80 41',K,4,A)+eyes(-1,0,1.9)+p('M-59 12L-123 -3M-58 23L-130 30M55 10L124 -4M54 24L129 29',K,3)+l(-156,41,154,41,W,5)+[-1,1].map(d=>oval(d*63,42,25,19,K,3,A)).join('')+pen(a,25,-118,61,232,W,8)+pen(b,0,116,41,409,W,-6));break;
 case 262:
   plate(right,.61,294,175,-8,p('M-260 -23C-244 -147 -33 -178 -5 -23Q-29 -58 -68 -23Q-97 -63 -136 -23Q-172 -60 -204 -23Q-238 -59 -260 -23Z',K,3,A)+p('M-137 -24V98Q-137 153 -87 131Q-71 126 -71 103',W,6)+many(7,i=>l(-264+i*76,-135+i%2*58,-270+i*76,-114+i%2*58,W,3))+pen(a,132,-15,76,256,W,4)+pen(b,122,68,39,278,A,8));break;
 case 263:
   plate(450,.17,372,186,-4,p('M-345 129C-122 160 -120 17 -204 44C-280 99 -43 205 172 -60',W,4,'none',dash)+p('M121 -60L343 -135L254 38L216 -40L174 3L183 -34Z',K,3,A)+p('M184 -34L343 -135L216 -40L173 3',K,3)+pen(a,-100,-78,96,362,A,-8)+pen(b,134,106,42,367,W,2));break;
 case 264:{
   const bloom=(x,y,k,col)=>tilt(marks(7,(i,z)=>o(29*Math.cos(z),29*Math.sin(z),19,col))+o(0,0,20,Y)+eyes(0,1,.8),x,y,0,k);
   plate(right,.63,301,218,2,p('M-4 196Q61 1 -58 -117M8 124Q8 43 142 35M-4 148Q-129 166 -180 67','#AFDA87',7)+bloom(-58,-127,1.4,A)+bloom(151,32,1.09,W)+bloom(-177,67,.8,A)+pen(a,143,-89,79,266,W,-7)+pen(b,-148,-18,35,249,W,4));break}
 case 265:
   plate(near,.61,271,205,3,p('M-88 -171Q-119 -100 -123 38',W,3)+bow(-93,-153,.98,A,17)+tilt(s(0,0,114,A,5,-8)+eyes(0,-3,1.45),-125,78)+pen(a,107,-70,89,266,W,-7)+pen(b,135,31,37,242,A,8)+spark(164,108,28,W));break;
 case 266:
   plate(near,.43,286,185,-8,p('M-107 -32C-210 -227 -304 -91 -179 -20C-283 43 -166 125 -107 -32C-47 94 51 31 -41 -25C30 -182 -91 -166 -107 -32Z',W,4,A)+p('M-108 -2Q-125 -49 -99 -86M-105 -43Q-152 -77 -151 -99',K,5)+o(-99,-86,5,K)+o(-151,-99,5,K)+p('M-149 57C-225 161 -24 177 238 127',A,4,'none',dash)+pen(a,137,-43,78,232,W)+pen(b,93,83,38,338,W,-4));break;
 case 267:
   plate(450,.19,349,199,-3,p('M121 1C130 149 -214 60 -292 160',W,4)+bow(61,65,.78,A,-17)+bow(-94,98,.93,W,-11)+bow(-227,124,1.08,A,-23)+p('M103 -121L198 -174L264 -90L136 11Z',W,4,A)+p('M103 -121L264 -90L198 -174L136 11Z',W,3,W)+pen(a,-102,-69,81,362,W,-9)+pen(b,115,151,41,395,A,4));break;
 case 268:
   plate(450,.70,347,167,-5,many(2,i=>tilt(p('M-317 53q55 -36 110 0t110 0t110 0t110 0t110 0t85 -5',A,4),0,34*i))+p('M-311 -50L-250 -15Q-156 -136 -49 -9Q-155 99 -250 -15L-304 21Z',K,3,A)+o(-107,-22,7,K)+oval(-38,-97,14,14,W)+oval(-2,-126,25,25,W)+pen(a,151,-42,76,303,W,5)+pen(b,71,132,39,395,W,1));break;
 case 269:
   plate(right,.48,298,175,-5,heart(-151,69,72,'#F67891')+p('M-155 30Q-169 -47 -160 -76M-159 -42Q-249 -46 -258 -116Q-188 -121 -159 -42M-160 -76Q-131 -161 -62 -146Q-79 -90 -160 -76',A,6,A)+eyes(-151,66,1.8)+pen(a,101,-48,72,343,W,-4)+pen(b,107,36,41,302,A,4)+p('M-10 91Q137 50 242 99',W,3));break;
 case 270:
   plate(right,.18,332,218,-3,p('M-191 -207C-344 -158 -285 23 -122 -58C-233 -41 -237 -157 -191 -207Z',A,3,A)+p('M-236 -62V143H-123V-57M-250 143H-108',W,4)+s(-179,91,59,A,5,8)+eyes(-179,91,.91)+spark(-89,-123,27,W)+spark(-36,-161,13,A)+pen(a,112,-49,79,406,W,-8)+pen(b,112,74,37,359,A,3));break;
 default:throw Error('未收录该人像编号');
 }
 return out+(mask?.length&&restore?restore(mask):'');
}

// Scene studies. Coordinates are in the original projection, including manual depth masks.
function specialLayouts(id,c,o,restore) {
 const {W,H,fx,fy,fw,fh,ink,photo,rect,circle,line,path,group,text,star,a,b,accent:k,uid}=c;
 const w='#FFFCF3',d='#211C1A',q=Math.min(1,H/970),thin='paint-order="stroke" stroke="#181415" stroke-width="1.6" stroke-opacity=".42"';
 const at=(s,x,y,r=0,z=1)=>group(s,'translate('+x+' '+y+') rotate('+r+') scale('+z+')');
 const tx=(s,x,y,n,col=w,max=790,font='heavy',extra='',weight=700)=>{
   const units=Array.from(String(s)).reduce((m,ch)=>m+(ch.charCodeAt(0)>255?1.02:/[MW@%]/.test(ch)?.93:/[il .!]/.test(ch)?.34:.65),0)
   const length=Math.min(units*n,max);
   return s?text(s,x,y,Math.min(n,max*1.11/Math.max(.1,units)),col,weight,'middle',font,extra+' textLength="'+length+'" lengthAdjust="spacingAndGlyphs"'):''
 };
 const note=(s,x,y,n,r=0,col=w,m=380)=>at(tx(s,0,0,n,col,m,'hand',thin+' font-style="italic"'),x,y,r,q);
 const pill=(s,x,y,width,h=65,fill=w,col=d,r=0,rad=h/2)=>at(rect(-width/2,-h/2,width,h,rad,fill)+tx(s,0,h*.17,h*.52,col,width-24,'sans'),x,y,r,q)
 const spark=(x,y,r=30,col=w)=>star(x,y,q*r,col,4,9)
 const heart=(x,y,s=1,col=k,r=0)=>at(path('M0 26 C-73 -17 -17 -49 0 -19 C23 -48 66 -16 0 26Z',w,2,col),x,y,r,s*q);
 const sm=(x,y,z=.9,col=d,wink=false)=>at(circle(-19,-7,5,col)+(wink?path('M13 -4q7 -9 14 0',col,5):circle(19,-7,5,col))+path('M-10 6Q0 20 10 6',col,4),x,y,0,z);
 const rays=(x,y,r=0)=>at(path('M-12 -9l-35 -26 M0 -23l-7 -38 M16 -16l24 -30',w,6),x,y,r,q);
 const z=o.touch, X=z?z[0]*W:fx,Y=z?z[1]*H:fy;
 const bg=()=>photo(0,0,0,W,H), depth=(back,front='')=>bg()+group(back,'','data-layer="behind"')+restore(o.foreground)+group(front,'','data-layer="front"');
 const two=(r=.5,j=1)=>photo(0,0,0,W,r*H)+photo(j,0,H*r,W,(1-r)*H);
 const grid=(u=.5,v=.5,t=u)=>photo(0,0,0,W*u,H*v)+photo(1,W*u,0,W*(1-u),H*v)+photo(2,0,H*v,W*t,H*(1-v))+photo(3,W*t,H*v,W*(1-t),H*(1-v));
 const frame=(i,x,y,ww,hh,deg=0,col=w,pad=10,r=2,foot=0)=>at(rect(-ww/2-pad,-hh/2-pad,ww+pad*2,hh+2*pad+foot,r+pad,col)+photo(i,-ww/2,-hh/2,ww,hh,r),x,y,deg);
 const screen=(i,x,y,tall,deg,color,scale=1)=>{
  const ww=tall?305:590,hh=tall?465:295;
  return at(rect(-ww/2,-hh/2,ww,hh,38,color)+rect(9-ww/2,9-hh/2,ww-18,hh-18,30,d)+photo(i,tall?-135:-208,tall?-168:-128,tall?270:416,tall?339:256,12)+circle(tall?0:250,tall?197:0,19,w)+circle(tall?0:250,tall?197:0,24,'none','stroke="white" stroke-width="2"')+circle(tall?-83:-245,tall?-200:0,7,k),x,y,deg,scale*q)
 };
 const camera=(i,x,y,rot,sc=1)=>at(rect(-330,-180,660,360,25,'#C6C5BB')+rect(-312,-160,464,320,13,d)+photo(i,-298,-146,436,292,6)+circle(236,-8,66,'#888987')+circle(236,-8,57,'#E8E8DD')+circle(236,-8,27,'#94968F')+rect(186,-143,93,32,14,d)+circle(236,109,18,'#E9E9E8')+circle(200,-128,7,k)+star(-299,127,42,k,5,12),x,y,rot,q*sc);
 const fish=(x,y,r)=>at(path('M-49 0L-95 -37Q-80 0 -95 35ZM-53 0Q-8 -57 53 0Q-8 57 -53 0','none',0,k)+circle(24,-3,5,d)+circle(73,-25,8,'none','stroke="white" stroke-width="3"'),x,y,r,q)
 const triple=(u=.33,v=.66)=>photo(0,0,0,W,H*u)+photo(1,0,H*u,W,H*(v-u))+photo(2,0,H*v,W,H*(1-v));
 const label=(s,x,y,r)=>pill(s,x,y,320,73,w,'#CC321B',r,3)
 const bar=(y,s)=>at(rect(-335,-33,670,66,14,w)+circle(-294,0,20,k)+tx(s,0,10,30,d,480,'sans')+[-1,0,1].map(j=>circle(286+j*14,0,4,d)).join(''),450,y,0,q)
 const pen=(s,x,y,n,r,col,max)=>at(tx(s,0,0,n,col,max,'hand',thin+' font-style="italic" style="font-family:SignPainter, Brush Script MT, Snell Roundhand, Kaiti SC, cursive"',500),x,y,r,q);
 const within=(v,m,L=W)=>clamp(v,m,L-m);
 const stroke=(lineD,n=4)=>path(lineD,'#1B0E10',n+2,'none','opacity=".2"')+path(lineD,w,n);
 let g='';
 switch(id){
 case 271:
  return bg()+frame(1,156,.54*H,210,.18*H,-6,w,8,70)+frame(2,184,.81*H,230,.19*H,6,w,8,65)+frame(3,740,.74*H,226,.23*H,-6,w,9,58)
    +at(tx(a,0,0,108,w,518,'heavy','paint-order="stroke" stroke="#222" stroke-width="6"'),295,.16*H,-5,q)+pill(b,247,.24*H,318,66,k,d,-7)+pill('↗  ···',750,.105*H,182,53)+rays(700,.59*H,40)
 case 272:return triple()+fish(204,.20*H,25)+fish(731,.81*H,164)+label(a,683,.283*H,6)+label(b,211,.64*H,-7)+spark(541,.656*H)
 case 273:return bg()+screen(1,492,.27*H,false,-5,w)+screen(2,395,.735*H,false,7,w)+sm(113,.31*H,1.25*q)+sm(764,.77*H,1.2*q)+note(a,633,.116*H,74,6,k)+note(b,198,.557*H,70,-13)+rays(210,.115*H,-16)
 case 274:{
  const px=clamp(z?X:fx,138*q,W-224*q),py=clamp(z?Y:H*.49,134*q,H-100*q);
  return depth(at(path('M-89 -61 Q-104 56 9 22L0 4 M8 22l-22 8 M122 50q96 -120 -2 -111l28 16M120 -61l24 -8',w,5)+spark(159,90,30,k)+sm(-22,-27,1,w),px,py,-14,q),note(a,650,.18*H,115,9,k,408)+pill(b,224,.81*H,336,64,k,d,-11)+rays(131,.33*H,5))}
 case 275:return bg()+screen(1,267,.30*H,true,-17,k)+screen(2,647,.706*H,true,12,w)+pill(a,636,.18*H,325,81,w,d,3)+pill(b,227,.82*H,325,81,w,d,-3)+heart(460,.48*H,1.25)
 case 276:return bg()+screen(1,450,.48*H,false,0,k,1.35)+note(a,393,.249*H,84,-6,k,630)+note(b,593,.733*H,51,2,w,465)+spark(797,.26*H,42)
 case 277:return bg()+frame(1,299,.279*H,393,.278*H,-9,k,18,54)+frame(2,612,.741*H,400,.28*H,8,k,18,54)+pill(a,690,.19*H,218,95,w,d,12)+pill(b,222,.68*H,268,88,w,d,-12)+rays(681,.515*H,70)+heart(277,.51*H)
 case 278:return bg()+frame(1,580,.275*H,314,.215*H,11,w,12,0,35*q)+frame(2,252,.46*H,319,.231*H,-11,w,12,0,36*q)+frame(3,513,.719*H,339,.26*H,9,w,15,0,39*q)+at(tx(a,0,0,110,k,641,'heavy','paint-order="stroke" stroke="white" stroke-width="18"'),421,.173*H,-7,q)+pill(b,586,.899*H,381,73,w,k,-5)+spark(186,.737*H,48)+spark(738,.5*H,33,k)
 case 279:return bg()+camera(1,473,.254*H,-8,.93)+camera(2,424,.742*H,9,.94)+pill(a,382,.487*H,300,77,w,d,7)+note(b,674,.55*H,41,7)+heart(177,.566*H,1.2)
 case 280:return grid()+at(tx(a,0,0,98,k,364,'hand',thin)+tx(b,56,68,68,w,279,'hand',thin),320,H*.49,-7,q)+sm(285,.341*H,q,w)+rays(670,.256*H,26)+spark(152,.73*H)+heart(786,.83*H,.9)
 case 281:return grid()+at(rect(-195,-39,390,78,15,k)+path('M-145 22Q-190 -27 -145 -27Q-100 -27 -145 22','none',0,w)+circle(-145,-9,8,k)+tx(a,25,19,54,w,252,'hand'),450,H*.5,-3,q)+note(b,673,.89*H,67,10)+[0,1,2,3].map(i=>at(path('M-90 -5 Q0 -66 88 -5',w,5)+spark(-112,12,15),i%2?691:231,(i<2?.19:.734)*H,i*68,q)).join('')
 case 282:return depth(tx(a,450,H*.123,97*q,w,755,'heavy','paint-order="stroke" stroke="#181616" stroke-width="8"')+pill(b,z?clamp(X,192,708):210,z?clamp(Y,79*q,H-79*q):.232*H,324,70,k,d,-7)+rays(clamp(fx+fw*.8,68*q,W-68*q),clamp(fy+fh*.86,68*q,H-68*q),82))
 case 283:return depth(at(tx(a,0,0,69,k,797,'sans',thin,600)+tx(b,0,75,69,k,789,'sans',thin,600),z?clamp(X,399*q,900-399*q):450,z?clamp(Y,102*q,H-117*q):.466*H,0,q))
 case 284:return two(.53)+[1,2].map(i=>line(300*i,0,300*i,.53*H,w,1,'opacity=".6"')+line(0,H*.53*i/3,W,H*.53*i/3,w,1,'opacity=".6"')).join('')+circle(450,.264*H,64*q,'none','stroke="white" stroke-width="2"')+pill(a,234,.474*H,297,60,k,w)+at(rect(-245,-36,490,72,36,w)+tx(b,-21,13,36,d,359,'sans')+circle(203,0,26,k)+tx('↑',203,12,38,w,42),560,.56*H,0,q)
 case 285:return bg()+frame(1,325,.31*H,490,.447*H,0,w,4,9)+rect(76,H*.087-19,498,39,6,'#DFDEDB')+[0,1,2].map(i=>circle(100+20*i,H*.087,6,['#F95654','#F5C740','#57BD77'][i])).join('')+frame(2,542,.655*H,240,.238*H,4,w,8)+pill(a,622,.43*H,456,66,k,d)+note(b,545,.831*H,38,3)
 case 286:return depth(at(rect(-241,-112,482,224,6,w)+tx(a,-24,-41,47,d,354,'sans')+circle(195,-60,23,k)+tx('↑',195,-49,31,w,31)+line(-211,-8,211,-8,'#ccc',2)+tx(b,0,58,40,d,406,'sans','',450),z?clamp(X,256,644):493,z?clamp(Y,133*q,H-133*q):H*.65,0,q))
 case 287:return two()+pill(a,450,.413*H,421,75,w,d)+pill(b,450,.5*H,421,75,'#171717C7',w)+at(rect(-209,-32,418,64,32,'#2228')+line(-152,0,153,0,w,4)+circle(49,0,18,k),450,.586*H,0,q)
 case 288:{
 const cp=uid+'love';
 return bg()+frame(1,433,.497*H,504,.535*H,0,w,6)+frame(2,209,.21*H,194,.19*H,-8,w,5)+'<defs><clipPath id="'+cp+'">'+at(path('M0 148 C-330 -111 -74 -206 0 -83 C78 -206 323 -115 0 148Z','none',0,'white'),675,H*.732,0,q)+'</clipPath></defs>'+group(photo(3,675-178*q,.732*H-163*q,356*q,332*q),'','clip-path="url(#'+cp+')"')+note(a,595,.168*H,65,6)+note(b,259,.869*H,70,-8)+spark(721,.25*H,66)+spark(103,.57*H,26)}
 case 289:return rect(0,0,W,H,0,'#292A28')+photo(0,66,H*.12,455,H*.397)+frame(1,683,.381*H,243,.189*H,3,w,6)+frame(2,345,.663*H,231,.19*H,-4,w,7)+photo(3,501,H*.561,333,.349*H)+note(a,270,H*.093,44,0)+note(b,304,.843*H,37,-4)+star(646,.175*H,54*q,k,5,12)+path('M38 '+(.232*H)+'v-62h72 M855 '+(.798*H)+'v71h-75',w,6)
 case 290:return grid(.34,.577,.676)+at(path('M-207 0L183 -17M-120 71L167 64',k,75)+tx(a,0,15,103,'#295CB5',407,'hand')+tx(b,40,99,86,'#295CB5',350,'hand'),573,.126*H,4,q)+at(rect(-152,-53,304,106,10,w)+circle(-107,-15,21,k)+[0,1,2].map(i=>rect(-71,-28+i*21,165-23*i,9,4,'#999')).join(''),225,.52*H,-6,q)+star(723,.70*H,52*q,k,5,8)
 case 291:return two(.49,2)+camera(1,450,.486*H,0,1.25)+note(a,324,.224*H,58,-9)+note(b,651,.785*H,62,14)
 case 292:return triple()+note(a,211,.107*H,57,-8)+pill(b,578,.9*H,362,67,w,d,-3,3)+[0,1,2,3,4,5].map(i=>spark(101+(i%2)*690,H*(.136+i*.143),21+i*4)).join('')+path('M50 '+H*.417+'q76 145 188 109 M760 '+H*.377+'q-4 70 86 88',w,4,'none','stroke-dasharray="7 9"')
 case 293:return bg()+bar(H*.146,a)+bar(H*.842,b)+at(['001010','010100','000000','111110','122212','122212','111110','011100'].map((row,i)=>[...row].map((v,j)=>+v?rect(18*j,18*i,18,18,0,+v===1?d:k):'').join('')).join(''),640,H*.747,0,q)+heart(712,H*.15,1.2,k)
 case 294:return depth(at([-1,1].map(sign=>group(path('M0 0C-233 -333 -227 37 -70 13C-253 144 -66 181 0 0Z',w,5,k,'fill-opacity=".48"')+path('M0 0L-140 -100M0 0L-108 87',w,3),'scale('+sign+' 1)')).join(''),clamp(z?X:fx,206*q,W-206*q),clamp(z?Y:fy+fh,176*q,H-176*q),0,q),bar(.12*H,a)+bar(.86*H,b)+heart(690,H*.84,1.25))
 case 295:return depth(at(tx(a,0,0,232,w,809,'serif',thin),450,H*.37,0,q)+at(rect(-216,-33,432,66,0,'#FF8DD1')+star(0,0,32,d,4),196,.536*H,42,q)+pill(b,z?clamp(X,318,582):527,z?clamp(Y,89*q,H-89*q):.817*H,625,103,k,d,-3,1))
 case 296:{
  const ty=clamp(fy-.34*fh,.18*H,.28*H),px=within(z?X:.582*W,74*q),py=clamp(z?Y:.56*H,32*q,H-150*q);
  const fs=Math.min(259,(ty-14)/q);
  const gl=uid+'enamel';
  const charm='<defs><radialGradient id="'+gl+'" cx=".32" cy=".24" r=".85"><stop stop-color="#FFB2B6"/><stop offset=".26" stop-color="'+k+'"/><stop offset=".84" stop-color="'+k+'"/><stop offset="1" stop-color="#540F15"/></radialGradient></defs>'+
   circle(0,0,14,'none','stroke="#F3DDC2" stroke-width="4"')+line(0,14,0,56,w,3)+circle(0,44,8,'none','stroke="#D4B999" stroke-width="3"')+
   at(path('M0 42C-87 -8 -27 -61 0 -22C31 -58 87 -4 0 42Z','#891E2C',2,'url(#'+gl+')'),0,87,-14)+star(50,38,17,w,4,7)+star(63,52,8,w,4);
  return depth(at(tx(a,0,0,fs,k,748,'serif','style="font-family:Bodoni 72, Didot, Times New Roman, serif"'),450,ty,0,q)+pen(b,669,ty+106*q,59,-8,k,248)+at(path('M-138 13Q-37 -17 102 -3Q66 -3 32 12',k,3),696,ty+119*q,-7,q)+at(charm,px,py,-8,q))}
 case 297:{
  const x=within(z?X:341,28*q),y=within(z?Y:.774*H,28*q,H);
  const ribbon=path('M'+x+' '+y+' C255 '+(.76*H)+' 141 '+(.726*H)+' 164 '+(.658*H)+' C180 '+(.61*H)+' 246 '+(.64*H)+' 216 '+(.67*H)+' C173 '+(.708*H)+' 54 '+(.628*H)+' 120 '+(.557*H)+' Q151 '+(.52*H)+' 274 '+(.501*H)+' C450 '+(.481*H)+' 752 '+(.469*H)+' 717 '+(.375*H)+' Q710 '+(.339*H)+' '+within(fx+fw*1.47,45*q)+' '+within(fy-.18*fh,25*q,H),k,5);
  const bow=at(path('M0 0Q-51 -47 -44 -14Q-46 25 0 0Q43 -38 47 -8Q53 27 0 0L-13 30M0 0L15 27','#831326',4,k)+circle(0,0,8,k),within(fx-.31*fw,62*q),within(fy-.5*fh,60*q,H),-22,q);
  return depth(ribbon,heart(x,y,.49,w)+bow+pen(a,412,.595*H,134,-7,w,415)+pen(b,565,.68*H,128,-8,w,221)+at(path('M-118 20 Q-5 -22 118 -11 Q43 -9 -29 12',w,4),568,.695*H,-3,q)+heart(332,H*.654,.6,k,-18)+heart(705,H*.572,.45,k,10)+rays(within(fx-fw*.69,69*q),within(fy,69*q,H),-60)+spark(650,H*.502,21)+spark(679,H*.493,10))
 }
 case 298:{
  const x=within(z?X:734,142*q),y=clamp(z?Y:H*.627,198*q,H-173*q);
  const ax=within(fx-fw*.56,34*q),bx=within(fx+fw*.56,34*q),ay=within(fy,36*q,H),by=within(fy+fh*.07,36*q,H);
  const mx=within(fx+fw*.45,45*q),my=within(fy+fh*1.56,35*q,H);
  const cable=stroke('M'+ax+' '+ay+' C'+ax+' '+Math.min(H,ay+120*q)+' '+(mx*.68+ax*.32)+' '+(my*.79+ay*.21)+' '+mx+' '+my+'M'+bx+' '+by+' Q'+within(bx+48*q,20*q)+' '+my+' '+mx+' '+my+' C'+mx+' '+(my*.6+y*.4)+' '+within(x-42*q,20*q)+' '+(my*.75+y*.25)+' '+(x+25*q)+' '+(y-131*q));
  const player=at(rect(-92,-143,184,286,9,'#DBDADA','stroke="#999" stroke-width="5"')+rect(-80,-130,160,111,3,d)+circle(-39,-79,33,k)+[29,25,21,17].map(r=>circle(-39,-79,r,'none','stroke="#FFBEB8" stroke-opacity=".54"')).join('')+circle(-39,-79,12,w)+circle(-39,-79,3,k)+tx(b,33,-86,16,w,65,'sans')+heart(32,-59,.31)+line(-66,-33,69,-33,w,2)+circle(-31,-33,3,w)+circle(0,60,59,k)+circle(0,60,19,w)+tx('▶',0,66,18,d,28)+tx('◀',-41,65,11,w,13)+tx('▶',41,65,11,w,13),x,y,11,q)
  const titleX=x<450?556:354;
  return depth(cable,heart(ax,ay,.52)+heart(bx,by,.52)+pen(a,titleX,.495*H,89,-6,w,363)+at(path('M-153 0Q-36 -20 142 5',w,3),titleX,.51*H,-5,q)+player+spark(x-105*q,y-160*q,20)+spark(x-132*q,y+145*q,10))
 }
 case 299:{
  const x=within(z?X:fx,33*q),y=within(z?Y:.446*H,35*q,H);
  const lx=x>450?250:631,ly=clamp(y+.166*H,120*q,H-84*q);
  if(o.family==='message'){
   const dir=x>450?-1:1,px=dir===1?290:610;
   const scale=.84*q,py=clamp(fy-.64*fh-108*scale,104*scale,.16*H);
   const tx0=px-dir*85*scale,ty0=py+52*scale,dx=(x-tx0)*dir,dy=y-ty0;
   const card=at(rect(-205,-70,410,150,27,d,'opacity=".12"')+rect(-205,-75,410,150,27,w)+at(rect(-55,-39,110,78,4,'#EAE5DC')+path('M-54 -39L0 4L54 -39M-54 39L-7 -3M54 39L7 -3','#BFB7AE',3)+heart(0,-8,.36),-115,0,-8)+tx(a,53,-5,40,d,224,'sans')+tx('1 love letter',53,29,22,d,193,'sans','',400),px,py,-6*dir,scale);
   const pathD='M0 0 C-95 '+(.35*dy)+' -40 '+(.51*dy)+' 8 '+(.43*dy)+' C61 '+(.32*dy)+' -73 '+(.28*dy)+' -104 '+(.55*dy)+' Q-126 '+(.84*dy)+' '+dx+' '+dy;
   const route=group(path(pathD,k,4,'none','stroke-dasharray="9 13"')+heart(-44,.24*dy,.44)+heart(-86,.69*dy,.38)+heart(7,.43*dy,.32),'translate('+tx0+' '+ty0+') scale('+dir+' 1)');
   const sign=at(tx(b,0,0,79,w,295,'pen',thin,400)+path('M-126 20Q-24 -3 113 11Q71 11 32 24',w,3),lx,ly,-9,q);
   return depth(route,card+heart(x,y,.62)+sign+spark(x+35*dir*q,y-18*q,13));
  }
  const flight=path('M302 '+(.205*H)+' C176 '+(.248*H)+' 201 '+(.355*H)+' 272 '+(.327*H)+' C327 '+(.304*H)+' 182 '+(.269*H)+' 147 '+(.357*H)+' C112 '+(.444*H)+' 382 '+(.506*H)+' '+x+' '+y,k,4.5,'none','stroke-dasharray="9 14"')+heart(249,.241*H,.51)+heart(164,.404*H,.44)+heart(255,.311*H,.39);
  const mail=at(rect(-205,-75,410,150,27,w)+at(rect(-55,-39,110,78,4,'#E1DED7')+path('M-54 -39L0 4L54 -39M-54 39L-7 -3M54 39L7 -3','#A9A49E',3)+heart(0,-8,.36),-115,0,-7)+tx(a,53,-5,40,d,224,'sans')+tx('1 love letter',53,29,22,d,193,'sans','',400),385,.161*H,-6,q);
  return depth(flight,mail+heart(x,y,.58)+pen(b,lx,ly,73,-9,w,272)+at(path('M-133 0Q-18 -28 109 0Q84 -24 80 1Q78 32 109 0L153 -10L137 9M153 -10L130 -18',w,4),lx,ly+12*q,0,q)+rays(within(x+56*q,83*q),within(y-14*q,83*q,H),60))
 }
 case 300:{
  // The two face stickers follow separate, normalized anchors, including after cropping.
  const left=z?[X,Y]:[.4*W,H*.529],right=o.touch2?[o.touch2[0]*W,o.touch2[1]*H]:[.528*W,H*.534];
  const scale=clamp(fw/131,.35,1.75)*q;
  const anchors=[left,right],labels=[];
  const targets=anchors.map(([xx,yy],i)=>{
    const margin=Math.min(1,Math.max(0,Math.min(xx,W-xx)/(44*scale)),Math.max(0,yy/(67*scale)),Math.max(0,(H-yy)/(24*scale)));
    const size=scale*margin,sg=(anchors[0][0]===anchors[1][0]?i:xx>anchors[1-i][0])?1:-1;
    const end=within(xx+sg*34*size,32*q),ey=within(yy+(i?-24:22)*size,33*q,H);
    let cx=within(xx+sg*184*q,162*q),cy=within(yy+(i?-144:41)*q,106*q,H);
    if(Math.abs(cx-xx)<124*q)cy=within(yy+(yy>H*.5?-141:127)*q,117*q,H);
    if(i===1&&Math.abs(anchors[0][0]-xx)<.22*W&&Math.abs(anchors[0][1]-yy)<.22*H)cy=within(yy+(yy>H*.5?-141:155)*q,109*q,H);
    if(i&&Math.abs(labels[0][0]-cx)<263*q&&Math.abs(labels[0][1]-cy)<112*q){
      cy=within(labels[0][1]+(labels[0][1]<H*.5?166:-166)*q,105*q,H);
    }
    labels.push([cx,cy]);
    const dx=end-cx,dy=ey-(cy+20*q),angle=Math.atan2(dy,dx)*180/Math.PI;
    const arrow=at(path('M-18 -12L0 0L-19 9',w,4),end,ey,angle,q);
    const route='M'+cx+' '+(cy+21*q)+' C'+within(cx-sg*44*q,15*q)+' '+within(cy+76*q,14*q,H)+' '+within(cx+.6*dx-sg*22*q,16*q)+' '+within(cy+23*q,16*q,H)+' '+(cx+.42*dx)+' '+(cy+22*q+.4*dy)+' Q'+(cx+.28*dx)+' '+(cy+36*q+.71*dy)+' '+end+' '+ey;
    g+=pen(i?b:a,cx,cy,58,i?-8:-11,w,245)+stroke(route,3.6)+arrow;
    const face=(i?path('M-15 -3L-10 0L-15 2',d,3):circle(-12,0,3,d))+circle(12,0,3,d)+path('M-5 5Q0 11 5 5',d,2.6)+path('M-20 4l-2 4M-16 5l-2 4M17 5l-2 4M21 4l-2 4','#DE5024',2);
    const leaf=group(path('M0 0Q-5 -33 36 -26Q31 2 0 0Z','#19421C',2,'#638D3F')+path('M1 0L24 -18M13 -9L12 -18M18 -13L25 -12','#294D23',2),'translate(0 -23) scale('+(i?-1:1)+' 1)');
    return at(face+leaf,xx,yy,i?8:-8,size);
  });
  return depth(g,targets.join('')+spark(within((left[0]+right[0])/2,22*q),within((left[1]+right[1])/2-6*q,22*q,H),10,k))
 }
 default:throw Error('未知版式 '+id);
 }
}

// Case-specific foreground and type styles. All coordinates are in a 900-unit frame.
function editionLayout(id,c,o,restore){
 const {W,H,fx,fy,fw,fh,tilt,a,b,accent:k,photo,text,rect,circle:dot,group,path}=c;
 const white='#fffdf3',cream='#fff4d0',ink='#211917',q=Math.min(1,H/1125);
 const at=(s,x,y,r=0,z=1)=>group(s,'translate('+x+' '+y+') rotate('+r+') scale('+z+')');
 const pt=(p,x,y)=>p?[W*p[0],H*p[1]]:[x,y];
 const art=(n,x,y,w,r=0)=>{
   if(!['spark','ivory','charm','bow','mail','player','daisy','leaf'].includes(n))throw Error('未知作品素材');
   const href=typeof editionArt!=='undefined'?editionArt[n]:'data:image/png;base64,'+require('node:fs').readFileSync(require('node:path').join(__dirname,'../assets/editions',n+'.png')).toString('base64');
   if(!href)throw Error('缺少透明素材 '+n);
   const h=w*({player:1.25,charm:1.25,mail:.8,bow:.8}[n]||1);
   return at('<image data-art="'+n+'" x="'+(-w/2)+'" y="'+(-h/2)+'" width="'+w+'" height="'+h+'" xlink:href="'+href+'"/>',x,y,r);
 };
 const glint=(x,y,r,f=white,rot=0)=>at(path('M0 -23 Q2 -3 16 -1 Q2 1 0 24 Q-3 1 -17 0 Q-2 -2 0 -23Z','none',0,f),x,y,rot,r/20);
 const heart=(x,y,r,f=k,rot=0)=>at(path('M0 18C-7 12 -24 1 -18 -12 Q-11 -24 0 -11 Q11 -24 18 -12 C24 0 7 13 0 18Z','none',0,f),x,y,rot,r/20);
 const outline='paint-order="stroke fill" stroke="#392017" stroke-width="1.8" stroke-opacity=".18"';
 const lettering=(word,x,y,size,font='pen',color=white,angle=0,weight=400,extra=outline)=>word?at(text(word,0,0,size,color,weight,'middle',font,extra),x,y,angle):'';
 const fitted=(word,size,span,factor=.53)=>Math.min(size,span/Math.max(1,[...word].reduce((u,l)=>u+(/[^\x00-\x7F]/.test(l)?1:/[iIftrl .]/.test(l)?factor*.62:/[mwMW]/.test(l)?factor*1.48:factor),0)));
 const coords=(v,defaults)=>v?[v[0]*W,v[1]*H,v[2]*W,v[3]]:defaults;
 const mark=(word,spec,defaults,color=white,font='pen',under=true)=>{
  if(!word)return '';
  const [x,y,s,r]=coords(spec,defaults),w=Math.min(s*word.length*(font==='pen'?.192:.24),s*2.45);
  const note=lettering(word,0,0,s,font,color,0,400);
  return at(note+(under?path('M'+(-w)+' '+(.235*s)+' Q'+(-w*.18)+' '+(.025*s)+' '+w+' '+(.12*s)+' Q'+(w*.5)+' '+(.11*s)+' '+(-w*.07)+' '+(.285*s),color,Math.max(1.8,s*.024)):''),x,y,r);
 };
 const wire=d=>path(d,'#271f1a',6.4,'none','opacity=".24"')+path(d,white,4.4);
 let back='',front='';
 if(id===22||id===296){
  const red=id===296;
  const fs=fitted(a,(red?288:228)*q,red?798:816,red?.524:.588);
  const y=o.foreground?.length?clamp(fy-.32*fh,.76*fs+18,H*.35):Math.max(40,Math.min(fy-fh*.64-12,.22*H));
  const [x,by,size,r]=coords(o.headline,[446,y,Math.min(fs,(y-13)/.76),0]);
  back=lettering(a,x,by,size,red?'fine':'serif',k,r,700,'letter-spacing="'+(-size*.042)+'" '+outline);
  if(red){
   if(a==='Rouge'&&by-size*.69>78)back+=lettering('THE RED EDIT',450,Math.min(84,(by-size*.7)*.64),17,'sans',k,0,600,'letter-spacing="5"');
   const [u,v]=pt(o.touch,524,H*.56);
   back+=mark(b,o.signature,[fx>540?220:681,by+109*q,fitted(b,69,224,.40),-10],k);
   back+=at(art('charm',0,75,170),u,v,-9,q);
   front+=glint(u+55*q,v+42*q,16*q)+glint(u+73*q,v+57*q,7*q);
  }else{
   const [u,v]=pt(o.touch,fx>410?286:618,Math.min(H*.6,fy+.95*fh));
   front+=at(art('spark',0,0,47,-11)+glint(25,-12,8)+glint(-22,21,9),u,v,0,q);
   front+=mark(b,o.signature,[fx>555?322:529,H*.683,fitted(b,152,403,.54)*q,-12],white,'serif');
  }
 }else if(id===26){
  const [u,v]=pt(o.touch,337,H*.58);
  const [x,y,s,angle]=coords(o.headline,[clamp(u+24,244,656),v-42*q,fitted(a,213,487)*q,-6]);
  back=lettering(a,x,y,s,'fine',white,angle,700,'letter-spacing="'+(-s*.042)+'" '+outline);
  front=art('ivory',u,v+21*q,132*q,9)+mark(b,o.signature,[clamp(u+116,150,750),v+106*q,fitted(b,96,280,.44)*q,-10],k);
  front+=glint(x+162*q,y-.81*s,18*q)+glint(x+182*q,y-.87*s,8*q)+glint(u-146*q,v+15*q,9*q,k);
 }else if(id===297){
  const [x,y]=pt(o.touch,341,.774*H),sy=H/1600;
  back=group(path('M'+x+' '+y/sy+' C255 1215 141 1162 164 1053 C180 976 246 1024 216 1072 C173 1132 54 1004 120 891 Q151 832 274 801 C450 770 752 751 717 600 Q710 542 '+(fx+fw*.8)+' '+(fy/sy-35),k,4.5),'scale(1 '+sy+')');
  const u=fx-.31*fw,v=fy-.49*fh;
  front=art('bow',u,v,97*q,-20)+heart(x,y,16,white,-21)+mark(a,o.headline,[411,.597*H,fitted(a,175,511,.42)*q,-8],white,'pen',false)+mark(b,o.signature,[566,.68*H,fitted(b,181,315,.45)*q,-8]);
  front+=heart(336,.655*H,20,k,-16)+heart(706,.571*H,15,k,11)+glint(650,.505*H,15)+glint(674,.494*H,7)+at(path('M-30 0L-53 -8M-21 -27L-35 -56M-38 26L-66 36',white,4),fx-.5*fw,fy);
 }else if(id===299){
  const [u,v]=pt(o.touch,fx,.445*H),right=u>450;
  const [x,y,r,ang]=coords(o.headline,[right?374:562,.164*H,37*q,-6]);
  const card=rect(-204,-70,408,153,30,'#6E3C31','opacity=".12"')+rect(-204,-76,408,152,30,'#FFFDF7','opacity=".95" stroke="#FFFFFF" stroke-width="1.5"')+art('mail',-111,1,131,-7)+lettering(a,48,-4,fitted(a,37,222,.57),'sans',ink,0,700,'')+lettering('1 love letter',48,31,24,'sans',ink,0,400,'');
  const dir=right?1:-1,dy=v-y;
  back=at(path('M-80 49 C-199 '+(.31*dy)+' -207 '+(.72*dy)+' -132 '+(.56*dy)+' C-69 '+(.42*dy)+' -212 '+(.36*dy)+' -235 '+(.65*dy)+' Q-246 '+dy+' '+((u-x)*dir)+' '+dy,k,4.7,'none','stroke-dasharray="9 14"')+heart(-146,.3*dy,19,k,-11)+heart(-214,.82*dy,15,k,16),x,y).replace('scale(1)','scale('+dir+' 1)');
  front=at(card,x,y,ang,r/37)+heart(u,v,13,k)+mark(b,o.signature,[right?257:630,Math.min(H-80,v+.17*H),fitted(b,79,309,.43)*q,-8])+glint(u+37,v-12,12);
 }else if(id===1||id===298){
  const silver=id===298;
  const [u,v]=pt(o.touch,fx<495?(silver?726:682):193,H*(silver?.627:.78));
  const z=q*(silver?.96:.95), sign=u>fx?1:-1;
  const side=sign>0?-1:1,ang=tilt*Math.PI/180;
  const ear=i=>[fx+Math.cos(ang)*fw*.51*i-Math.sin(ang)*fh*.083,fy+Math.sin(ang)*fw*.51*i+Math.cos(ang)*fh*.083];
  const [x,y]=ear(side),[rx,ry]=ear(-side),jx=fx+sign*.36*fw,jy=fy+fh*.6+Math.max(50,(v-fy-fh*.6)*.26);
  if(silver){
   back+=wire('M'+x+' '+y+' C'+x+' '+(y+94*q)+' '+(jx-46*sign)+' '+(jy-93*q)+' '+jx+' '+jy+' M'+rx+' '+ry+' C'+rx+' '+(ry+110*q)+' '+(jx+116*sign)+' '+(jy-56*q)+' '+jx+' '+jy+' C'+(jx+28*sign)+' '+(jy+98*q)+' '+(u-66*sign)+' '+(jy+12)+' '+(u-52*sign)+' '+((jy+v)/2)+' S'+(u-44*sign)+' '+(v-206*z)+' '+(u+24*z)+' '+(v-139*z));
   const bud=(a,b,theta)=>at(path('M1 6L1 27',cream,6.2)+heart(0,0,19,white)+heart(0,0,15,k),a,b,theta,q);
   const disc=dot(-37,-83,37,k)+[13,20,29].map(r=>dot(-37,-83,r,'none','stroke="#fff" stroke-opacity=".4" stroke-width=".9"')).join('')+dot(-37,-83,12,white)+dot(-37,-83,4,ink);
   const screen=disc+lettering(b,42,-94,fitted(b,14,69),'sans',white,0,600,'')+heart(40,-64,10,k)+path('M-69 -38H72',white,1.3)+dot(-24,-38,3,white);
   const notes=(x,y,r,a)=>at(path('M-10 10V-12L12 -19V4 M-10 -5L12 -12',white,4)+dot(-15,10,6,white)+dot(7,5,6,white),x,y,a,r*q);
   front+=bud(x,y,4)+bud(rx,ry,-13)+at(art('player',0,0,318)+screen,u,v,10,z)+mark(a,o.headline,[sign>0?392:544,.493*H,fitted(a,101,408,.43)*q,-7]);
   front+=notes(clamp(fx+fw*.99,40,W-42),fy+.58*fh,1.16,20)+notes(clamp(fx-1.27*fw,42,W-42),fy+.89*fh,.89,-14)+glint(u-61*sign*z,v-183*z,18*q)+glint(u-37*sign*z,v-198*z,7*q);
  }else{
   const l=u-66*sign*z,t=v-156*z;
   back+=wire('M'+x+' '+y+' C'+(x-47*sign)+' '+(y+146*q)+' '+(l-165*sign)+' '+(t+32*q)+' '+(l-32*sign)+' '+t+' C'+(l+30*sign)+' '+(t-16*q)+' '+(l-10*sign)+' '+(t-78*q)+' '+(l-49*sign)+' '+(t-39*q)+' C'+(l-85*sign)+' '+t+' '+l+' '+(t+68*q)+' '+u+' '+(v-88*z));
   const player=rect(-119,-124,238,262,29,'#362C1E','opacity=".28"')+rect(-120,-130,238,262,29,'#FFF5C6','stroke="#fffdf0" stroke-width="3"')+rect(-105,-114,208,125,16,'#535236')+art('daisy',-1,-52,114,-19)+glint(-70,-70,12)+glint(68,-22,8,cream)+lettering(a,-29,45,fitted(a,27,146),'serif','#30321d',0,700,'font-style="italic"')+lettering(b||'02:17',74,44,fitted(b||'02:17',14,51),'sans','#545634')+path('M-94 65 H93','#c5bb8c',3)+path('M-94 65 H-35','#515334',3.5)+dot(-35,65,5,'#515334')+path('M-8 84 V113 L14 98Z M-46 87 L-62 98 L-46 110Z M46 87 L62 98 L46 110Z','none',0,'#383d25')+path('M-64 87V110 M64 87V110','#383d25',4);
   front+=at(player,u,v,9,z)+at(rect(-5,-1,10,28,5,white)+dot(0,-4,11,white)+dot(-3,-6,4.3,cream),x,y,10,q);
  }
 }else if(id===300){
  const points=[pt(o.touch,360,.529*H),pt(o.touch2,475,.534*H)];
  points.forEach(([x,y],i)=>{
   const dir=(points[0][0]<=points[1][0]?1:-1)*(i?1:-1);
   const z=clamp(fw/131,.4,1.5)*q;
   const [u,v,size,r]=coords(i?o.signature:o.headline,[clamp(x+dir*(i?218:177),151,749),clamp(y+(i?-144:41)*q,85,H-115),fitted(i?b:a,65,301,.424)*q,i?-8:-11]);
   const eyes=(i?path('M-15 -3L-10 0L-15 2','#402912',2.8):dot(-12,0,2.8,'#402912'))+dot(12,0,2.8,'#402912')+path('M-5 5 Q0 11 5 5','#402912',2.4)+path('M-20 4l-2 4M-16 5l-2 4M17 5l-2 4M21 4l-2 4','#de5024',1.8);
   const end=x+dir*34*z,ey=y+(i?-24:22)*z;
   const d='M'+u+' '+(v+25*q)+' C'+(u-dir*36*q)+' '+(v+67*q)+' '+(u-dir*102*q)+' '+(v+15*q)+' '+(u-dir*77*q)+' '+(v+11*q)+' Q'+(u-dir*58*q)+' '+(v+21*q)+' '+end+' '+ey+' m'+dir*22*z+' '+(i?-5:5)*z+' L'+end+' '+ey+' l'+(dir*4*z)+' '+(i?-21:21)*z;
   back+=path(d,'#44351e',6,'none','opacity=".3"')+path(d,white,3.6)+at(art('leaf',0,0,37),x-dir*13*z,y-35*z,-6,z)+at(eyes,x,y,dir*9,z);
   front+=lettering(i?b:a,u,v,size,'pen',white,r)+glint(x-dir*33*z,y-40*z,10*z,cream)+glint(x+dir*53*z,y-16*z,8*z);
  });
 }else throw Error('该编号没有作品元素');
 if(o.ornament){
  const [n,x,y,s,r]=o.ornament;
  front+=art(n,x*W,y*H,s*W,r);
 }
 return photo(0,0,0,W,H)+group(back,'','data-layer="behind"')+restore(o.foreground)+group(front,'','data-layer="front"');
}


const templates=[{"id":1,"ref":"D58","name":"粉色有线耳机","category":"随身听","count":1,"accent":"#FFCADC","a":"Pink tape","b":"side A","fit":"单人俯拍或街头半身，头侧有一块干净的地面或天空。","rule":"全幅照片。人物头侧的空处放一张淡粉色方形迷你播放器，封面用星形黑胶图案，下排黑色控制键。双耳点上粉色小星，细白耳机线自然垂到胸前，打一个松结后接到播放器底端，边缘点缀少量粉笔星和音符。","edition":{"name":"听见花开","reference":"examples/outfit-4.png","art":"daisy","titles":["In bloom",""]},"fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":2,"ref":"D59","name":"花园点播","category":"随身听","count":1,"accent":"#FF9ABB","a":"Sunlit walk","b":"on repeat","fit":"户外、花园或街头背影，头顶及人物两侧有留白。","rule":"上方空处摆一张糖果粉横向播放器，深色小标题、细进度条和播放键分三行。用同色系亮粉线画一副跨过头发的耳机，软线回接播放器。人物下方与两侧疏密错落地撒细小粉星和蜗线，保留环境原色。","fullBleed":true,"module":"人像","touchable":false,"maskable":false},{"id":3,"ref":"D60","name":"双声道","category":"随身听","count":1,"accent":"#FFFFFF","a":"Side A","b":"Side B","fit":"好友合照或俯拍自拍，适合把两首歌放在画面对角。","rule":"两枚白色迷你曲目签分列左上、右下空处，内嵌黑胶唱片图标、黑色短标题和灰色小字。极细白线从各自标签边缘绕过脸颊外侧，做出共享耳机的垂线和一点松弛的弧度，耳边各有一颗白星。","fullBleed":true,"module":"人像","touchable":false,"maskable":false},{"id":4,"ref":"D61","name":"黑胶小窗","category":"随身听","count":1,"accent":"#F8F7F1","a":"After hours","b":"slow mix","fit":"低饱和或黑白穿搭，适合侧身站姿和街角蹲姿。","rule":"深炭灰圆角播放器悬在头侧，放袖珍黑胶唱片、两行白字和极简倒退暂停前进键。奶白色单线勾勒头戴耳机并从外侧自然弯到卡片下方，另一角聚三颗白星，页脚留两笔旋涡和音符。","fullBleed":true,"module":"人像","touchable":false,"maskable":false},{"id":5,"ref":"D62","name":"薄荷随身听","category":"随身听","count":1,"accent":"#55E6CD","a":"Green light","b":"my playlist","fit":"人物偏小的全身穿搭，背景高低两端都留有空间。","rule":"高处置深青色竖长音乐面板，上半区放唱片图形，下面排短歌名、进度和控制键。一道薄荷绿线从插口垂下再轻绕到耳边，对角低处放一只白银色复古随身听，带小屏、圆形转盘和一截绕线。","fullBleed":true,"module":"人像","touchable":false,"maskable":false},{"id":6,"ref":"D63","name":"收藏夹来信","category":"随身听","count":1,"accent":"#FFE28D","a":"From my favorites","b":"For you","fit":"阳光下的旅行照或户外抓拍，人物头顶有较多环境。","rule":"上方一端放带金色勾号的白色备忘录卡片，另一端放黑胶图标，下接半透明雾灰音乐控制条。细白耳机线从控制条垂下回接耳侧，辅以淡黄色手剪纸星和点阵胶带。保留主体姿势，两个小窗都避开脸。","fullBleed":true,"module":"人像","touchable":false,"maskable":false},{"id":7,"ref":"D65","name":"冰蓝心跳","category":"随身听","count":1,"accent":"#7CEDFC","a":"Blue crush","b":"stereo","fit":"浅色系自拍或对镜穿搭，脸部和手机轮廓清楚。","rule":"薄荷蓝星形耳塞挂在两边耳畔，细线在颈下交汇，沿衣物自然下垂接入下方小白曲目签。周围零散排布浅蓝色小于号与数字三组成的爱心、四角星和一枚实心小心形，留出面部与手机区域。","fullBleed":true,"module":"人像","touchable":false,"maskable":false},{"id":8,"ref":"D66","name":"电波涂鸦","category":"随身听","count":1,"accent":"#40E7EC","a":"Wave club","b":"on air","fit":"近景半身或室内低光自拍，适合突出头部轮廓。","rule":"用多道松动的青色彩铅线绕头画大耳罩和头梁，耳罩内圈层层收紧，沿边撒几颗跳色小星。耳机线弯向下方白色唱片卡，卡片旁露出几圈唱片纹路，沿弧线写绿色音符和短线，眼睛鼻子嘴保持清楚。","fullBleed":true,"module":"人像","touchable":false,"maskable":false},{"id":9,"ref":"D55","name":"夏日花线","category":"手绘","count":1,"accent":"#A4F4EE","a":"SUMMER","b":"days","fit":"明亮的脸部特写、侧脸或俯拍，适合清爽的浅色画面。","rule":"一条浅薄荷色手绘耳机线在靠外的一侧打卷，从耳边垂下，另一支沿脸外缘汇到肩颈，再弯出画幅。下方空处写一行白色圆润手写短词，用两三朵五瓣小黄花与一枚白色线描花点缀，留出大面积原照。","fullBleed":true,"module":"人像","touchable":false,"maskable":false},{"id":10,"ref":"D64","name":"桃红心符","category":"手绘","count":1,"accent":"#FF0BB8","a":"<3","b":"XO","fit":"大头自拍、对镜照或有鲜艳配饰的近景。","rule":"照片铺满，以高饱和桃红色粗体小于号和数字三组合成心符，像贴纸一样环绕人物边缘。大小变化明显，朝向微微倾斜，底边两枚放大并局部出血，面部中央保持干净，给小角标签留极少空间。","fullBleed":true,"module":"人像","touchable":false,"maskable":false},{"id":11,"ref":"D16","name":"回应菜单","category":"消息","count":1,"accent":"#007df7","a":"Street chic","b":"Off duty","fit":"街头半身照或有空间放标签的穿搭全身照。","rule":"同一张人像压暗铺底，再把明亮的圆角照片叠回中上部，露出窄窄的深色四边。顶端放白色横向表情栏，穿搭两侧加两枚蓝底白字的短气泡，底端左侧接三行毛玻璃操作菜单。","fullBleed":false,"module":"拼贴","touchable":false,"maskable":false},{"id":12,"ref":"D17","name":"蓝调桌面","category":"桌面","count":4,"accent":"#138bf8","a":"Out of office","b":"Looks","fit":"一张穿搭主图和三张同色系的小图或细节。","rule":"白色手机桌面顶部保留紧凑的状态栏和黑色胶囊。将一张穿搭主图放在中央，右上、左下和底部错落放三张有文件名的小快照，留白处点缀蓝色文件夹，主图下段浮一条蓝色消息。","fullBleed":false,"module":"拼贴","touchable":false,"maskable":false},{"id":13,"ref":"D18","name":"地图来信","category":"消息","count":3,"accent":"#1684fc","a":"City walk","b":"Meet me here","fit":"一张远景人像配一张侧面人像和一张街景。","rule":"用一张留有环境的全身街拍做整页背景，左上放白底地点卡片，左右用两张竖版小照片记录同一地点。下方点缀简洁的清单菜单，靠近底边放带蓝色发送箭头的白色输入栏，保留中央人物。","fullBleed":false,"module":"拼贴","touchable":false,"maskable":false},{"id":14,"ref":"D19","name":"取景桌面","category":"桌面","count":3,"accent":"#69c3ff","a":"My places","b":"Outside","fit":"轮廓清楚的全身街拍配两张侧面或背影。","rule":"全幅街拍保留主体，沿面部外侧加四角黄色对焦框。两张细白边照片错落置于画面两侧，用浅蓝文件夹、亮度条、位置气泡和底部半透明应用栏，构成可操作的手机桌面感。","fullBleed":false,"module":"拼贴","touchable":false,"maskable":false},{"id":15,"ref":"D21","name":"文字选区","category":"桌面","count":4,"accent":"#1399ff","a":"Today is","b":"Yellow","fit":"四张同色穿搭，包含全景、人像和服装局部。","rule":"纸白背景上方用极大黑字排成两行，第二行一个色彩词加蓝色编辑选框、拖拽方点和鼠标指针。下方三枚错位缩略图带细小文件名，再压住一张宽版街拍主图边沿，以蓝色文件夹呼应。","fullBleed":false,"module":"拼贴","touchable":false,"maskable":false},{"id":16,"ref":"D23","name":"日历键盘","category":"桌面","count":2,"accent":"#199eff","a":"August","b":"Almost Friday","fit":"一张半身人像和一张质感细节照。","rule":"淡灰日历铺底，大号英文月份配极细日期网格，把主照片做成桌面窗口压在日历上。边缘放一枚蓝色文件夹和一张倾斜白边快照，底部铺透视键盘，键盘上方有蓝色选中的短句和光标。","fullBleed":false,"module":"拼贴","touchable":false,"maskable":false},{"id":17,"ref":"D26","name":"专注模式","category":"桌面","count":2,"accent":"#36a6ff","a":"Where to next?","b":"Focus","fit":"一张竖版穿搭主图和一张配饰或动作细节。","rule":"白色手机主屏，顶端灰色搜索栏，主图与细节照按对角线错开。左上叠三条小型胶囊专注模式，右下加微型分享菜单。蓝色文件夹与底部七枚彩色应用图标相呼应，保留充足白边。","fullBleed":false,"module":"拼贴","touchable":false,"maskable":false},{"id":18,"ref":"D35","name":"隔空来信","category":"消息","count":1,"accent":"#007aff","a":"AirDrop","b":"A photo for you","fit":"人物居中、头顶和底部有空间的俯拍或街拍。","rule":"保持一整张俯拍人像，上端悬浮白色圆角分享邀请，粗体标题下仅有一句邀请语。下方另放一条等宽双按钮，细灰线分隔蓝字。三枚黑色小爱心标记贴近人物外缘，给脸和身体动作留白。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":19,"ref":"D40","name":"近况文件夹","category":"桌面","count":2,"accent":"#60bdfd","a":"Life lately","b":"Little things","fit":"一张行走视角或环境照搭配一张日常随拍。","rule":"整页使用有留白的生活照片，沿左边缘排出蓝色桌面文件夹、白纸文档和小号白色文件名。中段留一个白底黑字聊天气泡，右边出画一角的电脑相册窗口露出另一张日常随拍，保持疏松留白。","fullBleed":false,"module":"拼贴","touchable":false,"maskable":false},{"id":20,"ref":"D43","name":"今日待办","category":"消息","count":1,"accent":"#285182","a":"Random","b":"To do","fit":"有大面积地面或天空留白的单人生活照片。","rule":"主图铺满画面，保持地面、路面等肌理。将五枚有珠光高光和浅灰下边缘的白色胶囊标签错落排在留白区，字用深蓝粗体，首个按钮带随机播放符号，第二个带三角指示，保持各标签独立。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":21,"ref":"D14","name":"角落宣言","category":"大字","count":1,"accent":"#C6EA9B","a":"JUST A GIRL","b":"ON THE GO","fit":"俯拍、斜构图或一角有深色留白的全身照。","rule":"保留主图铺满画幅。把主副标题拆作三行紧排的浅青苹果绿粗体短句，在左下方的空地内居中对齐，字块约占半幅宽，最下另起一行放两枚向右的尖括号。让字块避开人物的脸和手，不加色块。","fullBleed":true,"module":"人像","touchable":false,"maskable":false},{"id":22,"ref":"D29","name":"错落字母墙","category":"大字","count":1,"accent":"#FFF8BE","a":"Open","b":"to new ideas","fit":"头顶有大面积墙面或天空的中远景，短标题最合适。","rule":"以人物头顶留白为海报墙。将短主标题拆成独立的奶油色超大字母，首字放大，第二字抬到最高处，后半逐个落低并轻微相叠。粉色连接词嵌入凹处，其余副题收小居中。空间不足时将整组文字挪到脸下。","edition":{"name":"周日出门","reference":"examples/outfit-2.png","art":"spark","titles":["Sunday","stroll"]},"fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":23,"ref":"D30","name":"荧光重音","category":"大字","count":1,"accent":"#C2FF11","a":"Create","b":"i need to","fit":"暗调街头、工作抓拍或侧身人物，适合强调一个动词。","rule":"让照片占满画布，在人物脸下偏左处放荧光黄绿色短语。第一行用较轻的小字，第二行向右错进，主词放大加粗，紧靠主词右上放一枚细圆圈内的星号。两行间距紧凑，保留上下大片纪实场景。","fullBleed":true,"module":"人像","touchable":false,"maskable":false},{"id":24,"ref":"D31","name":"窄行蓝调","category":"大字","count":1,"accent":"#89E3FF","a":"Full time","b":"DIVA","fit":"近景自拍、车内闪光照，脸侧或颈下有狭长留白。","rule":"将两段文字排成细长的三行竖向字柱。每行一个短词，用清淡天蓝色的窄无衬线字体，末行略放大。字柱锁在脸侧或肩膀外缘，行距宽松，文字不加底、不描边，保留闪光感和画面纹理。","fullBleed":true,"module":"人像","touchable":false,"maskable":false},{"id":25,"ref":"D32","name":"星星旁白","category":"大字","count":1,"accent":"#FFF18A","a":"wait this is so cool","b":"I need to capture it","fit":"地面有层次的坐姿、俯拍人像或日常抓拍。","rule":"把一句口语拆成五至六行短句，在脸下的主图中轴排成柠檬黄色粗字列，横向不超过三分之二画幅。左右放两枚大小、旋转角度和高度不同的玫瑰粉五角星，带深粉缝线和薄纸边缘，避开眼睛与高光。","fullBleed":true,"module":"人像","touchable":false,"maskable":false},{"id":26,"ref":"D33","name":"月份剪贴字","category":"大字","count":1,"accent":"#FFF5C5","a":"september","b":"a fresh start","fit":"植物、窗景、旅行和生活片段，主标题推荐一个月份。","rule":"用奶油色圆厚体将月份或一个短词分成三段紧密叠排，基线交替微倾，形成一枚不规则字贴。右上配一颗有横线纹理的莓红剪纸星，左下放粉色星，细小奶黄光芒穿插其间。副题以极小白字置于下方。","edition":{"name":"柔软时刻","reference":"examples/outfit-1.png","art":"ivory","titles":["Soft","hours"]},"fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":27,"ref":"D34","name":"桃粉阶梯","category":"大字","count":1,"accent":"#FF82C2","a":"I choose","b":"Myself","fit":"主体偏右的全身照、装置艺术合照、灰色街景。","rule":"在深浅中性的原片上叠加醒目的桃粉色无衬线大字。第一行只有一个短词，第二行从同一侧展开，末行向内错进一截，三行从上到下走出阶梯。用宽松行距穿过背景留白，绕开人物面部。","fullBleed":true,"module":"人像","touchable":false,"maskable":false},{"id":28,"ref":"D36","name":"眼泪打字机","category":"手绘","count":1,"accent":"#76F3F2","a":"泪","b":"oh no","fit":"单人正脸近照，先标定脸框，主标题用一个字或符号。","rule":"在两侧脸颊边缘各排一串水绿色短字，模拟从眼下滴落的眼泪。每个字大小、倾斜、横向偏移略有变化，绕开眼鼻嘴。头侧再放带网点纹理的浅蓝椭圆思绪泡，下接两颗小圆泡，副标题用深色小字居中。","fullBleed":true,"module":"人像","touchable":false,"maskable":false},{"id":29,"ref":"D39","name":"星间散句","category":"手绘","count":1,"accent":"#C8FBF4","a":"photo ideas","b":"for cool girls","fit":"近脸、半身或侧脸自拍，适合四到六个短词。","rule":"将主副标题按词拆开，以浅薄荷色中等粗细小字，从上到下在脸部轮廓外围左右交替摆放。保留可读的顺序，沿空隙穿插三枚小五角星，像随手写下的散句。原片铺满，避免词块盖住五官。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":30,"ref":"D38","name":"天空拱门","category":"大字","count":1,"accent":"#86DDF6","a":"SEPTEMBER","b":"little habits","fit":"人物上方有空气感的半身照，或中心明确的静物照。","rule":"让明亮蓝色粗体短标题逐字分布在一条宽阔的上拱弧线上，两端稍向外张开，字形随弧线转动。给弧心留出足够空白容纳人物或主体。边缘点缀三枚淡黄小星星，副题用细小白色手写体落在下角，仅保留原片内容。","fullBleed":true,"module":"人像","touchable":false,"maskable":false},{"id":31,"ref":"D37","name":"星星接力","category":"组照","count":2,"accent":"#6CF3FF","a":"from here","b":"to there","fit":"上下两张动作照，手势或视线能互相呼应。","rule":"两张照片等高上下无缝拼接，一串薄荷色的五角星从第一张的手部附近顺着弧线穿过分界，到下图的手边收束。两端只放手写小注，留住动作。","fullBleed":false,"module":"拼贴","touchable":false,"maskable":false},{"id":32,"ref":"D22","name":"动态连拍","category":"组照","count":4,"accent":"#ff495e","a":"street notes","b":"four frames","fit":"同场景四个动作，人物在中央，两侧背景简洁。","rule":"以四次抓拍拼成等大的田字格，极细白线分隔。中央浮一张略窄的竖版白色社交卡，照片从上至下呼应，卡片角落留细小红心与镜头序号。","fullBleed":false,"module":"拼贴","touchable":false,"maskable":false},{"id":33,"ref":"D24","name":"两帧之间","category":"组照","count":2,"accent":"#F44242","a":"same street","b":"two moods","fit":"两张同一套衣服的照片，一张全身，一张近景。","rule":"上下两张照片铺满，中缝位置嵌入横贯全宽的小白条，实心红心配极简评论、分享、收藏图标，下面是两行小字和微型圆头像。保留两张照片完整面部。","fullBleed":false,"module":"拼贴","touchable":false,"maskable":false},{"id":34,"ref":"D20","name":"街头画报","category":"组照","count":3,"accent":"#FFF9EB","a":"Off duty","b":"street journal","fit":"同套穿搭三张，第一张竖构图，搭配两张动作或细节。","rule":"满版人物照为底，右上放白边小卡，左下压一张小角度扭转的胶片，背景中段用大号倾斜的细衬线英文横穿。小卡互相错位，头脸上面保持干净。","fullBleed":false,"module":"拼贴","touchable":false,"maskable":false},{"id":35,"ref":"D47","name":"浏览器漫游","category":"组照","count":3,"accent":"#087AFF","a":"city walk","b":"weekend looks","fit":"全身街拍与两张细节，背景有建筑线条。","rule":"整张街拍铺底，顶部压一条浅色浏览器窗口，左边放几条紧凑的蓝色高亮文字，两个拍立得分布在右上及左下，底部为地址栏和细线蓝色图标。","fullBleed":false,"module":"拼贴","touchable":false,"maskable":false},{"id":36,"ref":"D48","name":"一日穿搭表","category":"组照","count":3,"accent":"#F44537","a":"A day out","b":"three looks","fit":"一天中三个造型或三个不同动作，按时间传图。","rule":"象牙色日历纸铺底，红色圆点标记选中格，下面有纤细小时格线和三个时间刻度。三张剪影感照片沿左、右、左阶梯交错，轻微倾斜，红色小注与服装边缘错开。","fullBleed":false,"module":"拼贴","touchable":false,"maskable":false},{"id":37,"ref":"D52","name":"花朵留言","category":"手账","count":1,"accent":"#FFC1D7","a":"fresh flowers","b":"just for you","fit":"穿搭照或手持花束的照片，头顶和膝盖处留空。","rule":"一张全幅人像留在原地，星形标记与短名在上方白色窄条，另一条评论放下方。几朵大小不同的粉色剪纸花和小银星压住两端，右上角轻斜手写字作为呼应。","fullBleed":true,"module":"人像","touchable":false,"maskable":false},{"id":38,"ref":"D02","name":"细节放大镜","category":"手账","count":3,"accent":"#FF95B7","a":"Silver notes","b":"close up","fit":"主图是穿搭半身，两张特写拍首饰、袖口或手袋。","rule":"主图满版，左下两张白边随手拍卡片上下搭接，短标题旁边用手绘弧箭头标记细节。右下放双行白色和粉色的粗标题，粉色星芒和手绘爱心点到为止。","fullBleed":false,"module":"拼贴","touchable":false,"maskable":false},{"id":39,"ref":"D03","name":"选中这一刻","category":"手账","count":1,"accent":"#FF80AE","a":"LOOK BOOK","b":"my style","fit":"单张人像，头顶或身侧有空间，适合做穿搭封面。","rule":"保留整张原照，在留白位置叠大号白色粗黑体标题，用粉色下划线和带四角控制柄的旋转选框圈住副标题。两枚卡通眼睛看向标题，点缀两颗黄星。","fullBleed":true,"module":"人像","touchable":false,"maskable":false},{"id":40,"ref":"D45","name":"输入中","category":"手账","count":1,"accent":"#0A84FF","a":"Little things","b":"I keep coming back to","fit":"随身物、桌面平铺、手作记录，或安静的日常照。","rule":"以实拍图铺底，画面下半部压一蓝一白的短消息，白框内有打字光标和蓝色发送箭头。边侧搭一条细长的三格黑边相纸，照片取自同一张原片，做出随手存档的感觉。","fullBleed":false,"module":"静物","touchable":false,"maskable":false},{"id":41,"ref":"S01","name":"早晨两幕","category":"手账","count":2,"accent":"#FFF1BA","a":"slow morning","b":"to do","fit":"咖啡机与拿杯俯拍各一张。","rule":"两张照片上下铺满，标题卡在分界，手写短句和待办方格落在下张的留白。","fullBleed":false,"module":"静物"},{"id":42,"ref":"S02","name":"杯沿藏字","category":"杂志","count":1,"accent":"#FFDD75","a":"Sunday","b":"coffee","fit":"两杯饮品前后错落。","rule":"点前杯杯沿让大标题横跨两杯，描出前杯轮廓后杯沿压住字底，花体小字补在另一侧。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":43,"ref":"S03","name":"桌面花体","category":"杂志","count":1,"accent":"#FFF4D9","a":"Life","b":"Lately","fit":"饮料、眼镜和口红的桌面近景。","rule":"两行纤细斜体交错落下，细长尾笔从物件之间穿过，在下缘留一行短刻度。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":44,"ref":"S04","name":"零食小剧场","category":"拟人","count":1,"accent":"#FFE269","a":"Crunch!","b":"one more","fit":"薯片袋或一堆小零食。","rule":"点最上方的零食边缘，小熊从后面探头，两只爪子搭住边缘，下面一块画出小表情。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":45,"ref":"S05","name":"甜点几何四格","category":"组照","count":4,"accent":"#FFF0CA","a":"Sweet","b":"study","fit":"四张俯拍的不同点心。","rule":"参考九格改为四格，分别用圆、三角、方框和切线标记甜点，标题沿交点排开。","fullBleed":false,"module":"静物"},{"id":46,"ref":"S06","name":"杯口小树","category":"手绘","count":1,"accent":"#FF595E","a":"Merry","b":"little things","fit":"暗色背景里的手持杯。","rule":"点杯口，绕圈的热气向上收拢成树，顶端悬星，彩灯点亮树身，短句落在下方。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":47,"ref":"S07","name":"餐桌旁白","category":"拟人","count":1,"accent":"#FFCE7F","a":"cheers","b":"stay cool","fit":"俯拍杯盘交错的餐桌。","rule":"给主盘加笑脸和舞动的四肢，两句手写旁白各有一根弯箭头，散开几颗糖粒。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":48,"ref":"S08","name":"桌面几何题","category":"几何","count":1,"accent":"#FF8EE5","a":"volume","b":"πr²h","fit":"直筒杯或玻璃水瓶。","rule":"点杯子重心，粉笔圆柱贴着杯身，半径、轴线和高度用虚实线区分，公式浮在角落。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":49,"ref":"S09","name":"半杯蜡笔画","category":"手绘","count":1,"accent":"#3151B6","a":"Latte","b":"a little sketch","fit":"单只马克杯正面，杯子居中。","rule":"保留右侧半杯实拍，左侧在奶油色纸上接出蜡笔杯耳和花纹，调整主体中心与杯身高度对齐。","fullBleed":false,"module":"静物"},{"id":50,"ref":"S10","name":"咖啡里的日常","category":"组照","count":4,"accent":"#FFF8D8","a":"my own","b":"way","fit":"一张咖啡主图配三张日常细节。","rule":"主图满版，三张细边小照片呈之字形错落，短句跟着照片留白分开。","fullBleed":false,"module":"静物"},{"id":51,"ref":"S11","name":"键盘贴纸字","category":"杂志","count":1,"accent":"#FFEA93","a":"Working","b":"on it","fit":"手持饮料和键盘之间有留白。","rule":"两行窄衬线斜排成轮廓贴字，光标压在字尾，小信封斜插到上方。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":52,"ref":"S12","name":"点心地图","category":"组照","count":4,"accent":"#F95136","a":"sweet stops","b":"here","fit":"一张俯拍点心配三张沿途近景。","rule":"圆角相片分散在主盘四周，细线和定位针连成路线，搜索框在顶边。","fullBleed":false,"module":"静物"},{"id":53,"ref":"S13","name":"两双鞋的距离","category":"手绘","count":1,"accent":"#FFF6DB","a":"movie","b":"date","fit":"两双鞋、扶梯或台阶俯拍。","rule":"手绘波浪线沿对角线在两双鞋之间滑过，线的两侧各放一个词和小爱心。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":54,"ref":"S14","name":"包里有什么","category":"极简","count":1,"accent":"#FFFDF5","a":"IN MY BAG","b":"daily essentials","fit":"打开的包置于画面下半部。","rule":"两级短标题对准包口上方的空白，一颗小圆点和细竖线沿中心指向提手。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":55,"ref":"S15","name":"手持白描","category":"手绘","count":1,"accent":"#FFCF70","a":"Fresh","b":"from here","fit":"拿杯碟的俯拍，主体边界清楚。","rule":"圈出手和杯碟后描一圈白线，粗字在上，花体落在斜对角，星光点在杯边。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":56,"ref":"S16","name":"早安小狗","category":"杂志","count":1,"accent":"#FFBD38","a":"GOOD MORNING","b":"little one","fit":"俯拍小狗和咖啡，顶部留白。","rule":"两行圆体由大变小，最后的短句沿狗狗头顶弯成半弧，小爪印点在下方。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":57,"ref":"S17","name":"蛋糕角度题","category":"几何","count":1,"accent":"#FF96CF","a":"angle","b":"of sweetness","fit":"切片蛋糕、圆盘或杯子。","rule":"以点心为顶点画三棱柱，虚线画出剖面，外盘用椭圆勾边，点出角度。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":58,"ref":"","name":"书页呼吸","category":"杂志","count":1,"accent":"#FFECAB","a":"Still Life","b":"in good company","fit":"翻开的书或两页杂志。","rule":"标题在页缝两边分词，中心细线模仿装订，副题低低地贴在一页下沿。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":59,"ref":"","name":"花市长刊","category":"杂志","count":1,"accent":"#FAACC2","a":"BLOOM","b":"field notes","fit":"枝条向上伸展的花束。","rule":"窄高刊头顶格横跨，用前景描边让花梢盖住字底，副题在右下角斜签。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":60,"ref":"","name":"刀叉之间","category":"杂志","count":1,"accent":"#E6FD8D","a":"Supper","b":"for two","fit":"摆好刀叉的深色晚餐照片。","rule":"标题安放在餐具之间，细描叉勺分列两端，副题以小号字放在标题正下方。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":61,"ref":"","name":"薄雾唱片行","category":"杂志","count":1,"accent":"#BCDAF8","a":"Slow Side","b":"now playing","fit":"圆盘、唱片、杯碟的俯视图。","rule":"标题沿圆周上缘排，底弧写小字，留声机唱针从右上切入，唱片中央留给实物。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":62,"ref":"","name":"浴室香调","category":"杂志","count":1,"accent":"#FFFAF0","a":"NUDE","b":"skin ritual","fit":"香水或护肤品竖瓶靠在一侧。","rule":"主标题沿靠近空白的一侧竖排，副题横向穿过底部，瓶身用两颗细星呼应。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":63,"ref":"","name":"糖纸弧标","category":"杂志","count":1,"accent":"#FB654D","a":"Oh!","b":"sweet thing","fit":"一件鲜艳小物旁有大块桌面。","rule":"大波浪齿圆标偏离物件，粗斜体放在圆心，弧形副题沿上缘收拢。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":64,"ref":"","name":"留白小报","category":"杂志","count":1,"accent":"#FFEDA7","a":"WEEKEND","b":"at home","fit":"桌角、墙边投影或窗台。","rule":"标题压在下方双线报头中，短副题在最右端用窄字跨过分隔线。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":65,"ref":"","name":"早餐开场","category":"杂志","count":1,"accent":"#FFD454","a":"Bonjour","b":"table for one","fit":"面包、陶盘或鲜花旁边光线柔和。","rule":"一句大花体略微倾斜，长下划线穿到茶匙旁，末尾接一只手绘蝴蝶结。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":66,"ref":"","name":"折角书签","category":"杂志","count":1,"accent":"#ED6B55","a":"Page","b":"saved for later","fit":"书本顶边或包装袋吊牌。","rule":"一枚窄缎带从上缘垂下，标题旋转顺着带身，下方两线标出书签折角和副题。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":67,"ref":"","name":"吐司犯困","category":"拟人","count":1,"accent":"#FFBB87","a":"five more","b":"minutes","fit":"方吐司或抱枕的正面。","rule":"两只闭眼与小嘴点在物体正面，睡意沿右上方向逐渐放大，文案像一张压低的被角。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":68,"ref":"","name":"酸奶来信","category":"拟人","count":1,"accent":"#FF94AE","a":"for you","b":"open me","fit":"酸奶盖、信封和小包装。","rule":"给物体画两只向前的小手捧着爱心信封，虚线印出寄送轨迹，副题在封口附近。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":69,"ref":"","name":"两颗樱桃","category":"拟人","count":1,"accent":"#FF6276","a":"hi","b":"hello","fit":"一对相邻小水果或同款耳机。","rule":"两组不同表情一左一右，手绘弧线在上方交汇成叶片，短词在两边对话。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":70,"ref":"","name":"柠檬冲浪","category":"拟人","count":1,"accent":"#AFF0FF","a":"surf club","b":"easy does it","fit":"柑橘、圆形杯垫或玻璃水珠。","rule":"物体戴上椭圆墨镜，下方连出三道弯浪，浪尖挂住副题。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":71,"ref":"","name":"餐盘星球","category":"拟人","count":1,"accent":"#FCBD6E","a":"my little","b":"planet","fit":"俯拍一个圆盘或球状水果。","rule":"环带从圆物后绕到前面，小卫星带笑脸绕行，两行字放在轨道前后。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":72,"ref":"","name":"奶泡幽灵","category":"拟人","count":1,"accent":"#FFF2D3","a":"Boo!","b":"just foam","fit":"暗背景上的拿铁杯口。","rule":"点在杯口，一只小幽灵从杯沿探出，泡泡逐个飘散，花体小字沿上升方向展开。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":73,"ref":"","name":"小包出逃","category":"拟人","count":1,"accent":"#FFF280","a":"gotta go","b":"on my way","fit":"横向小包、鞋盒或小玩具。","rule":"物体底部加一双跑步小腿，身后短线表现速度，斜标题顺着前进方向倾斜。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":74,"ref":"","name":"眼镜听歌","category":"拟人","count":1,"accent":"#FE93B5","a":"in tune","b":"all day","fit":"耳机盒或圆形配饰。","rule":"弧形耳机和两枚耳罩包围物件，表情和浮动音符由中心向两边扩散。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":75,"ref":"","name":"布丁加冕","category":"拟人","count":1,"accent":"#FFCF4F","a":"royal","b":"treat","fit":"布丁、冰淇淋或杯子顶端。","rule":"点物件顶部安放手写皇冠，左右两段细月桂向上托起，下方一行衬线字。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":76,"ref":"","name":"玻璃杯刻度","category":"几何","count":1,"accent":"#BDF8FA","a":"Refill","b":"please","fit":"清透杯、水壶或渐变玻璃。","rule":"刻度沿着容器一边排列，强调线从液面延伸到手写短句，底部用虚线勾出弧线。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":77,"ref":"","name":"唱片同心线","category":"几何","count":1,"accent":"#FFAB79","a":"Repeat","b":"one more time","fit":"俯拍的圆底容器或黑胶。","rule":"多圈细线围绕物心，各自留出不同缺口，题字插在两段切线之间。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":78,"ref":"","name":"午后三角光","category":"几何","count":1,"accent":"#FFDA6A","a":"Sunroom","b":"in the shade","fit":"窗前的三角光斑和硬阴影。","rule":"扇形光线沿透视方向向下散开，用小圆弧标注入射角，标题放在扇面上方。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":79,"ref":"","name":"书桌平面图","category":"几何","count":1,"accent":"#A7F1FF","a":"Desk plan","b":"in progress","fit":"俯拍电脑或方形桌面用品。","rule":"长宽箭头、虚线坐标和四个十字标出矩形物件，等宽小标题作为图签。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":80,"ref":"","name":"盘中日晷","category":"几何","count":1,"accent":"#FFE0A2","a":"High noon","b":"sun dial","fit":"一只带长勺的圆形碗盘。","rule":"围着盘沿画十二枚刻度，指针顺着勺子延伸，标题在斜下方与刻度呼应。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":81,"ref":"","name":"花瓣标本","category":"几何","count":1,"accent":"#E1FB94","a":"Botanica","b":"petal study","fit":"一朵花头、六瓣花或自然纹理。","rule":"用圆规相交的花瓣追随花芯，细折线从侧面引出拉丁式斜体图注。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":82,"ref":"","name":"折纸方糖","category":"几何","count":1,"accent":"#FFBDDE","a":"Fold","b":"along the line","fit":"方形蛋糕、礼物盒或魔方。","rule":"立方体的三面用实线勾出，折痕和透视边用虚线延伸，字贴在不同斜面上。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":83,"ref":"","name":"折射实验","category":"几何","count":1,"accent":"#94D9FF","a":"Light play","b":"through glass","fit":"水晶、香氛瓶和强光倒影。","rule":"一道入射线穿入三角棱镜，另一端分出几束柔和彩线，标题贴在光路之外。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":84,"ref":"","name":"手冲水汽","category":"手绘","count":1,"accent":"#FFF2D0","a":"slow pour","b":"take your time","fit":"刚冲好的热饮或香薰蜡烛。","rule":"从杯沿向上画三根水汽，其中一根绕成心形，手写字顺着水汽飘动。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":85,"ref":"","name":"指尖风筝","category":"手绘","count":1,"accent":"#FE8269","a":"fly away","b":"little string","fit":"手指、线头或细柄配饰。","rule":"从真实指尖向空白处放出一只菱形小风筝，尾线上间隔系两枚蝴蝶结。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":86,"ref":"","name":"橘子花园","category":"手绘","count":1,"accent":"#FFF3C2","a":"Freshly","b":"picked","fit":"水果或花器阵列。","rule":"从实物伸出两枝小叶并开花，手写标题散落在枝杈之间，三颗种子补足远端。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":87,"ref":"","name":"雨点书桌","category":"手绘","count":1,"accent":"#B4E7FF","a":"rain check","b":"stay in","fit":"窗边饮料、桌面物件或雨天街景。","rule":"在主体上方画小雨伞，让雨线只落在伞外，下端配一行轻巧的弯字。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":88,"ref":"","name":"冰块出走","category":"手绘","count":1,"accent":"#99EAFF","a":"On ice","b":"keep it cool","fit":"冰饮、透明玻璃杯或冰桶。","rule":"从触点向外飞出三枚透明冰块，水滴和飞溅线沿着同一方向散开。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":89,"ref":"","name":"莓果邮票","category":"手绘","count":1,"accent":"#FFD4DA","a":"With love","b":"sent by hand","fit":"小玩具或单颗莓果的特写。","rule":"用邮票齿孔环绕小物，斜盖圆形邮戳，手写寄语和三道波纹跨过邮戳。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":90,"ref":"","name":"花瓶缎结","category":"手绘","count":1,"accent":"#EE8F9F","a":"tied up","b":"a little gift","fit":"花束扎口、瓶颈或礼盒。","rule":"点瓶颈系一只长尾缎带，丝带尾部垂到两侧，花体标题斜签在下摆。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":91,"ref":"","name":"蒲公英航线","category":"手绘","count":1,"accent":"#ECE6FF","a":"floating","b":"in the breeze","fit":"小花、首饰或羽毛在一角。","rule":"从物件边缘向留白方向飞出五朵大小渐变的绒毛，弧线末端落一行轻字。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":92,"ref":"","name":"银饰星座","category":"手绘","count":1,"accent":"#F8DF9E","a":"Starlit","b":"tiny treasures","fit":"珠宝、耳钉或散落的胸针。","rule":"细线沿实物串成星座，亮星落在接触点，左右留出两端标注。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":93,"ref":"","name":"留一格阳光","category":"极简","count":1,"accent":"#FFE68B","a":"Quiet","b":"corner","fit":"大面积中性背景中的小摆件。","rule":"取景框只保留两个对角，标题贴住一边，另一边留俩细点和副题。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":94,"ref":"","name":"双引号时间","category":"极简","count":1,"accent":"#FFF0CF","a":"A pause","b":"for myself","fit":"安静的床头柜、书本或咖啡。","rule":"大号衬线引号分置画面对角，正文沿下侧空白横排，中间留给物件。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":95,"ref":"","name":"包装背面","category":"极简","count":1,"accent":"#E0FD86","a":"OBJECT","b":"everyday use","fit":"浅色单品包装或大面积深色桌面。","rule":"短条码与等宽字形成一个横向标签，紧贴物件一端，下方只有细小签名。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":96,"ref":"","name":"负片焦点","category":"极简","count":1,"accent":"#FFD45C","a":"in focus","b":"still frame","fit":"相机、小型数码产品或胶片。","rule":"四道极细十字围出中心，内圈留出对焦缺口，下方深色小底托住标题。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":97,"ref":"","name":"箭头清单","category":"极简","count":1,"accent":"#FFB386","a":"pack light","b":"essentials","fit":"包里散落的几件物品。","rule":"三条带圆点的细引线从不同角度靠近主体，标题和小注各占一端。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":98,"ref":"","name":"晨光窗格","category":"极简","count":1,"accent":"#FFEFC0","a":"first light","b":"at home","fit":"俯拍有窗影的布面、桌面或木纹。","rule":"右上小太阳与几道斜线形成窗棂，标题顺着光线落到对角。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":99,"ref":"","name":"香氛脚注","category":"极简","count":1,"accent":"#DBFFEC","a":"Scent","b":"after the rain","fit":"香氛、洗护品或冷色小物。","rule":"让星号贴住物件，第二个星号在下方细线脚注处出现，副题轻轻右对齐。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":100,"ref":"","name":"岛屿等高线","category":"极简","count":1,"accent":"#FFEDBE","a":"Silhouette","b":"soft curves","fit":"不规则形状的首饰盒或小石头。","rule":"三条错位的有机曲线围住主体，短标题安放在曲线外侧。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":101,"ref":"","name":"打孔行李牌","category":"拼字","count":1,"accent":"#FB852B","a":"Take me","b":"somewhere","fit":"旅行用品、包扣、手柄或行李箱。","rule":"从提手拉出一根细线，末端连斜切角吊牌，标题和小字落在牌内。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":102,"ref":"","name":"磁贴冰箱诗","category":"拼字","count":1,"accent":"#F9DE77","a":"little things","b":"make me smile","fit":"冰箱门或磁性白板。","rule":"把短句拆成词块，沿上方和下方分别排开，少量旋转形成磁贴感。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":103,"ref":"","name":"软糖字串","category":"拼字","count":1,"accent":"#FF87A4","a":"candy","b":"shop","fit":"色彩活泼的糖果、手串或玩具。","rule":"标题逐字穿成一串圆珠，顺着弧形细线垂下，副题挂在串珠末端。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":104,"ref":"","name":"放映倒数","category":"拼字","count":1,"accent":"#FCDA84","a":"PLAY","b":"press to begin","fit":"黑暗背景、投影机和观影小物。","rule":"圆形倒数盘与斜扫线围着静物展开，粗标题沿圆底，副题低调居中。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":105,"ref":"","name":"小票末行","category":"拼字","count":1,"accent":"#FFF0C0","a":"Takeaway","b":"thank you","fit":"外带饮料、外卖袋和收银台。","rule":"窄纸条从物件下方伸出，底缘保留锯齿，点线与等宽标题模仿收据。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":106,"ref":"","name":"键盘回车键","category":"拼字","count":1,"accent":"#BEED98","a":"Deskside","b":"still typing","fit":"笔记本、打字机或键盘。","rule":"等宽大字排在键盘留白处，亮色光标跟随字尾，第二行像回车后的小提示。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":107,"ref":"","name":"果酱标签","category":"拼字","count":1,"accent":"#FF765D","a":"homemade","b":"small batch","fit":"果酱瓶、罐头或圆筒形包装。","rule":"双层椭圆衬底横贴罐身，主字斜跨，底弧用短字补齐。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":108,"ref":"","name":"杯垫黑板","category":"拼字","count":1,"accent":"#EBFFBB","a":"Today","b":"special","fit":"咖啡、点心或有粉笔纹理的桌面。","rule":"两次手绘框围住菜单式标题，虚线路径从菜单连接到今日单品。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":109,"ref":"","name":"三折字扇","category":"拼字","count":1,"accent":"#FFD665","a":"SUNSHINE","b":"folded notes","fit":"折扇、书页、纸张或花束。","rule":"标题逐字张开成扇骨，底部两段弧线把字尾连起，落款沿把手安排。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":110,"ref":"","name":"封蜡手札","category":"拼字","count":1,"accent":"#BC4548","a":"dear diary","b":"signed with love","fit":"信封、文具和书页。","rule":"一根横向细绳绕过圆形蜡封，章内压一颗心，花体标题在绳上方略偏左。","fullBleed":true,"module":"静物","touchable":true,"maskable":true},{"id":111,"ref":"C01","name":"唱片四格","category":"随身听","count":4,"accent":"#F6BBD8","a":"In rotation","b":"outfit mix","fit":"自拍、配饰、包、全身依次放入。","rule":"田字格交点压一枚深色播放器，粉色圆点沿边缘散开。","fullBleed":false,"module":"拼贴"},{"id":112,"ref":"C02","name":"话筒接力","category":"跨图互动","count":2,"accent":"#BFD8FF","a":"ON AIR","b":"little interlude","fit":"首图手持物件，次图作为唱片封套。点选连线端点。","rule":"手绘话筒线从上图延伸至浅蓝下页的播放卡，可点选线头位置。","fullBleed":false,"module":"拼贴","touchable":true},{"id":113,"ref":"C03","name":"单品编号册","category":"穿搭标注","count":4,"accent":"#EAC3E0","a":"Head to toe","b":"look closer","fit":"全身、上衣、下装、鞋子依次放入。","rule":"全身照沿左侧通栏，三个带号码的小方格逐件呼应。","fullBleed":false,"module":"拼贴"},{"id":114,"ref":"C04","name":"软木板留言","category":"手账拼贴","count":4,"accent":"#7E40AF","a":"Take a note","b":"four little things","fit":"四张同主题随拍，人物保持居中。","rule":"四张白边相纸斜插于颗粒纸面，中间别上备忘纸条和图钉。","fullBleed":false,"module":"拼贴"},{"id":115,"ref":"C05","name":"街角调色盘","category":"随身听","count":2,"accent":"#A79674","a":"On repeat","b":"street tones","fit":"环境人像配一张唱片封面。可沿主体描前景。","rule":"斜放唱片卡与三张配色纸签围绕主图，可描前景压住卡片。","fullBleed":false,"module":"拼贴","maskable":true},{"id":116,"ref":"C06","name":"合拍三重奏","category":"随身听","count":3,"accent":"#BCD4F4","a":"Two sides","b":"on shuffle","fit":"一张长景全身照搭两张近景。","rule":"左侧整张铺底半幅，右侧两张近景上下排，播放键横跨三张相片。","fullBleed":false,"module":"拼贴"},{"id":117,"ref":"C07","name":"取景器相纸","category":"人物破框","count":4,"accent":"#F2D875","a":"Captured","b":"in the moment","fit":"第一张为竖版人像，另加三个动作。可沿主体描前景。","rule":"大图套入取景框，侧边排列三张夹住的相纸，描出主图头部可突破框线。","fullBleed":false,"module":"拼贴","maskable":true},{"id":118,"ref":"C08","name":"同色对拍","category":"撞色组照","count":2,"accent":"#FF5A3A","a":"Color study","b":"a perfect pair","fit":"穿搭与同色物件各一张。","rule":"左侧大幅人像，右侧竖条特写接续服饰色，短标题放在竖缝上。","fullBleed":false,"module":"拼贴"},{"id":119,"ref":"C09","name":"手机弹出照","category":"人物破框","count":2,"accent":"#67ECCD","a":"Pop out!","b":"hello again","fit":"街景或桌面为底，第二张为人物近景。可沿主体描前景。","rule":"二图置入放射星芒前的手机，通过描前景把朝外伸的动作恢复到边框上。","fullBleed":false,"module":"拼贴","maskable":true},{"id":120,"ref":"C10","name":"穿搭剪报栏","category":"手账拼贴","count":4,"accent":"#143DB5","a":"How are you?","b":"off duty","fit":"同色系半身、细节、全身和静物。","rule":"上图通栏，下图作底，两张跨在白色剪报条上，标题在纸带中间。","fullBleed":false,"module":"拼贴"},{"id":121,"ref":"C11","name":"日程四格","category":"日历拼贴","count":4,"accent":"#F1CE71","a":"Day off","b":"on the agenda","fit":"同色调穿搭与两张日常物件。","rule":"用细线划分四张日常照，交点浮一张白底日程卡和日历页签。","fullBleed":false,"module":"拼贴"},{"id":122,"ref":"C12","name":"月历小窗","category":"日历拼贴","count":4,"accent":"#FFDD92","a":"Little moments","b":"month in frames","fit":"一张环境远景配三张有纪念意义的近景。","rule":"七列空白日历上仅标记三段实拍记忆，暗色底图完整保留。","fullBleed":false,"module":"拼贴"},{"id":123,"ref":"C13","name":"包里的今天","category":"上下组照","count":2,"accent":"#EB4E97","a":"my day","b":"inside out","fit":"第一张包内物品，第二张当天的穿搭。","rule":"细节与全身上下对齐，大标题与括号副题跨越拼缝。","fullBleed":false,"module":"拼贴"},{"id":124,"ref":"C14","name":"耳机连线","category":"跨图互动","count":2,"accent":"#E9BDCC","a":"In my ears","b":"press play","fit":"一张上半身耳侧照和一张氛围照。点选连线端点。","rule":"细线从上图耳侧绕进下页小唱片，首端可按照片点选。","fullBleed":false,"module":"拼贴","touchable":true},{"id":125,"ref":"C15","name":"便笺叠窗","category":"相册窗口","count":4,"accent":"#EBCB64","a":"In the works","b":"notes to self","fit":"一张桌面和三张当天的工作片段。","rule":"三张文件缩图压在备忘纸窗口上，清单标记与箭头落在旁边。","fullBleed":false,"module":"拼贴"},{"id":126,"ref":"C16","name":"城市四格定位","category":"旅行组照","count":4,"accent":"#FFE98C","a":"Meet me","b":"out & about","fit":"街头穿搭、城市建筑、足尖、近脸。","rule":"照片无缝四拼，中间用轻量荧光笔标题与小定位符号聚焦。","fullBleed":false,"module":"拼贴"},{"id":127,"ref":"C17","name":"小店晚记","category":"手账拼贴","count":4,"accent":"#E25D3F","a":"Café notes","b":"tiny discoveries","fit":"室内空间配三张器物或日常特写。","rule":"首图降亮度，方窗与圆形剪贴错开，星星缝在纸边。","fullBleed":false,"module":"拼贴"},{"id":128,"ref":"C18","name":"三方来电","category":"相册窗口","count":3,"accent":"#F7DB62","a":"Hello there","b":"still here","fit":"一张大头照和两张表情自拍。","rule":"竖版通话界面沿右侧错落两个小窗，底端留出通话按键。","fullBleed":false,"module":"拼贴"},{"id":129,"ref":"C19","name":"桌面相机窗","category":"相册窗口","count":4,"accent":"#69AAFB","a":"Photo booth","b":"a few favorites","fit":"一张主图加三张日常抓拍。","rule":"桌面浮动主相机窗口，三枚相片文件和文件夹绕窗排列。","fullBleed":false,"module":"拼贴"},{"id":130,"ref":"C20","name":"姿势对照页","category":"左右组照","count":2,"accent":"#AFF0AA","a":"Take one","b":"take two","fit":"同一场景同套衣服的两种动作。","rule":"两幅等宽照片用一条窄线分开，顶端各放一个小型标签。","fullBleed":false,"module":"拼贴"},{"id":131,"ref":"C21","name":"黑底选片集","category":"相册窗口","count":4,"accent":"#BAD7FF","a":"My selection","b":"one more frame","fit":"三张连拍加一张坐姿或动作照。","rule":"深色相册顶部横放三张选片，下部贴入大号圆弧剪影和文字。","fullBleed":false,"module":"拼贴"},{"id":132,"ref":"C22","name":"探出选片框","category":"人物破框","count":3,"accent":"#4597FA","a":"My album","b":"select a favorite","fit":"首图人物居中，两张副图在两边。可沿主体描前景。","rule":"中间相片上缘弧形探出，描出头发或肩膀可精细替换弧线。","fullBleed":false,"module":"拼贴","maskable":true},{"id":133,"ref":"C23","name":"街拍轮廓笔记","category":"穿搭标注","count":1,"accent":"#FFFFF3","a":"Little details","b":"look here","fit":"带包或手持小物的单人街拍。可沿主体描前景。","rule":"按手描前景走白色轮廓，未描时用分段弧线与箭头留出人体。","fullBleed":false,"module":"拼贴","maskable":true},{"id":134,"ref":"C24","name":"穿搭主页","category":"相册窗口","count":4,"accent":"#B7B1A5","a":"Favorites","b":"daily edit","fit":"一张主图、头像、横幅和一张随手拍。","rule":"模拟主页导航，纵横图片交错，最下层斜搭一张相纸。","fullBleed":false,"module":"拼贴"},{"id":135,"ref":"C25","name":"旅行叠片","category":"旅行组照","count":4,"accent":"#F25940","a":"Day trip","b":"keepsakes","fit":"风景底图配一张人像和两张旅途特写。","rule":"邮票齿孔、方格纸和相片环绕正中大幅主卡。","fullBleed":false,"module":"拼贴"},{"id":136,"ref":"C26","name":"日历键盘岛","category":"人物破框","count":1,"accent":"#207BDE","a":"Today","b":"make a plan","fit":"居中人像，头顶和脚下稍留空间。可沿主体描前景。","rule":"日历背景放选区与前倾键盘，手描可让手臂或衣摆压过前景。","fullBleed":false,"module":"拼贴","maskable":true},{"id":137,"ref":"C27","name":"双色搭配签","category":"上下组照","count":2,"accent":"#F9E9AA","a":"Two tones","b":"in balance","fit":"同套穿搭半身和坐姿照各一。","rule":"上小下大交界压两张配色签，文字落在各自色纸上。","fullBleed":false,"module":"拼贴"},{"id":138,"ref":"C28","name":"相簿气泡","category":"相册窗口","count":3,"accent":"#A4C7D3","a":"Albums","b":"handle with care","fit":"一张安静背景和两张动作相反的人像。","rule":"相簿界面内斜对角贴两张窄边照片，接缝落一枚气泡。","fullBleed":false,"module":"拼贴"},{"id":139,"ref":"C29","name":"今日大卡片","category":"人物破框","count":4,"accent":"#3177E1","a":"Today","b":"the edit","fit":"一张全身街拍配三张同款近景。可沿主体描前景。","rule":"白框推荐页上叠连线和缩图，恢复主图轮廓时穿过上下栏。","fullBleed":false,"module":"拼贴","maskable":true},{"id":140,"ref":"C30","name":"聊天相纸","category":"手账拼贴","count":3,"accent":"#3388EE","a":"Coffee break?","b":"on my way","fit":"一张环境人像配两张表情或道具照。","rule":"主图下缘错落两张小相纸，对话气泡从上方接到下方。","fullBleed":false,"module":"拼贴"},{"id":141,"ref":"C31","name":"白底多选窗","category":"相册窗口","count":4,"accent":"#207AF3","a":"Photo picks","b":"my shortlist","fit":"手持细节照配三张同地点人像。","rule":"主图居中，白色选择窗内三张竖片平铺，选框落在相片边缘。","fullBleed":false,"module":"拼贴"},{"id":142,"ref":"C32","name":"选区与键盘","category":"人物破框","count":1,"accent":"#61C9FF","a":"My calendar","b":"type a caption","fit":"一张人物偏右的侧身照。可沿主体描前景。","rule":"上半页偏转人像用选择线定位，下半页弧形键盘，手描轮廓可越过字符键。","fullBleed":false,"module":"拼贴","maskable":true},{"id":143,"ref":"C33","name":"跨步文件夹","category":"人物破框","count":3,"accent":"#50B9FC","a":"On the go","b":"out of office","fit":"全身动作照配两张配饰近景。可沿主体描前景。","rule":"白底桌面与双图阶梯，主体从小窗口跨出，支持手描腿部和衣角。","fullBleed":false,"module":"拼贴","maskable":true},{"id":144,"ref":"C34","name":"隔空递包","category":"跨图互动","count":2,"accent":"#EE614E","a":"Special delivery","b":"catch it!","fit":"上图向下递包，下图抬手，包放在上图中下部。按画面上的位置描出上图包袋。","rule":"用横栏连接两个人的手势，画出上图包袋的轮廓让它穿过分隔栏，未描时用线绘包提示位置。","fullBleed":false,"module":"拼贴","maskable":true},{"id":145,"ref":"C35","name":"连拍弹窗","category":"动作组照","count":4,"accent":"#ED5646","a":"In motion","b":"favorite frame","fit":"四张同一套连拍，首张为主推图。","rule":"三条不同宽度照片竖向撑满，以正中相册卡浮出一张重点动作。","fullBleed":false,"module":"拼贴"},{"id":146,"ref":"C36","name":"色彩文件页","category":"穿搭标注","count":4,"accent":"#249CEB","a":"Today is","b":"color day","fit":"主图加三张同色系近景。","rule":"大标题下方带四角拖拽点，三个文件缩图围绕正面大图。","fullBleed":false,"module":"拼贴"},{"id":147,"ref":"C37","name":"街头画中画","category":"人物破框","count":4,"accent":"#FFEFCC","a":"A day in town","b":"my street diary","fit":"全身照加三张街景或同款人像。可沿主体描前景。","rule":"衬线花体横跨主图，相片分成上窗和两侧纸片，手描可让人物压住字。","fullBleed":false,"module":"拼贴","maskable":true},{"id":148,"ref":"C38","name":"旅行地点卡","category":"旅行组照","count":3,"accent":"#9CBFED","a":"Postcard","b":"weekend away","fit":"室外人像配两张同地点动作照。可沿主体描前景。","rule":"用地图卡、对角线两张照片与底部输入框围住人物，可描前景穿插。","fullBleed":false,"module":"拼贴","maskable":true},{"id":149,"ref":"C39","name":"街头回应","category":"相册窗口","count":2,"accent":"#188DE0","a":"City look","b":"casual mood","fit":"街头远景和一张坐姿近照。","rule":"第一张为暗底，中央照片浮在回应栏和功能条之间，气泡左右呼应。","fullBleed":false,"module":"拼贴"},{"id":150,"ref":"C40","name":"取景桌面屏","category":"人物破框","count":3,"accent":"#FFCF39","a":"In focus","b":"my camera roll","fit":"正面街拍与左右两个动作细节。可沿主体描前景。","rule":"取景角标、亮度条、文件夹与应用栏绕过全身，手描可恢复主图。","fullBleed":false,"module":"拼贴","maskable":true},{"id":151,"ref":"C41","name":"桌面归档册","category":"人物破框","count":4,"accent":"#439DF4","a":"Blue files","b":"saved today","fit":"全身照、半身照与两张配饰照。可沿主体描前景。","rule":"白底文件界面上双层窗口错位，手描可将人物压过缩图。","fullBleed":false,"module":"拼贴","maskable":true},{"id":152,"ref":"C42","name":"穿搭日程轴","category":"日历拼贴","count":3,"accent":"#E95D5C","a":"My schedule","b":"three looks","fit":"同一人三套穿搭或三种动作。","rule":"大圆角日历浮在照片背景，三张服装卡片交错落在分时线上。","fullBleed":false,"module":"拼贴"},{"id":153,"ref":"C43","name":"路边搜索页","category":"相册窗口","count":3,"accent":"#2D86E9","a":"Find my look","b":"in the city","fit":"穿搭主图配鞋包和街头动作。","rule":"一张主图左右压拍立得，侧边飘一枚搜索建议，底部收搜索框。","fullBleed":false,"module":"拼贴"},{"id":154,"ref":"","name":"斜切双色","category":"撞色组照","count":2,"accent":"#FEF8AA","a":"In between","b":"two worlds","fit":"相反色调的两张竖图。","rule":"用斜线将两张图裁成互补梯形，标题沿斜边行走。","fullBleed":false,"module":"拼贴"},{"id":155,"ref":"","name":"潮汐曲线","category":"上下组照","count":2,"accent":"#B6EEFD","a":"Tidal","b":"blue hour","fit":"一张海边远景和一张人像。","rule":"两张照片以柔和波浪衔接，双线沿潮痕弯曲。","fullBleed":false,"module":"拼贴"},{"id":156,"ref":"","name":"撕掉一角","category":"手账拼贴","count":2,"accent":"#FCD961","a":"Unfold","b":"torn edges","fit":"两张有明显明暗差异的片子。","rule":"将第二张照片从右下角沿白色撕纸边缘揭出。","fullBleed":false,"module":"拼贴"},{"id":157,"ref":"","name":"扇形折页","category":"左右组照","count":3,"accent":"#DCE26E","a":"Walk by","b":"street studies","fit":"三张同方向走路的全身照。","rule":"三条斜切竖幅往下张开，标题放底部留白。","fullBleed":false,"module":"拼贴"},{"id":158,"ref":"","name":"阴阳半圆","category":"撞色组照","count":2,"accent":"#FC8B59","a":"In sync","b":"light & shade","fit":"一冷一暖两张近景。","rule":"两幅照片上下嵌成错位互补的半圆，标题沿中轴。","fullBleed":false,"module":"拼贴"},{"id":159,"ref":"","name":"球形星图","category":"旅行组照","count":3,"accent":"#EDDFBD","a":"Orbit","b":"near & far","fit":"天空背景加两张街头细节。","rule":"两个圆形窗口分置椭圆轨道两端，星点标出走向。","fullBleed":false,"module":"拼贴"},{"id":160,"ref":"","name":"大字田野","category":"左右组照","count":4,"accent":"#FF6046","a":"Get outside","b":"four views","fit":"人物偏小的四张出游照。","rule":"四条窄竖照片按高低错落排在巨型标题下。","fullBleed":false,"module":"拼贴"},{"id":161,"ref":"","name":"灯箱小样","category":"胶片组照","count":3,"accent":"#E5F68C","a":"Lightbox","b":"contact prints","fit":"三张颜色丰富的生活片段。","rule":"黑底三排宽胶片，每张两侧留齿孔与卷号。","fullBleed":false,"module":"拼贴"},{"id":162,"ref":"","name":"半格相机","category":"胶片组照","count":2,"accent":"#F3A950","a":"Double take","b":"half frame","fit":"左右视线相对的两张照片。","rule":"黑色胶片夹住两张并排窄图，上下齿孔贯穿。","fullBleed":false,"module":"拼贴"},{"id":163,"ref":"","name":"冲印店长条","category":"胶片组照","count":4,"accent":"#AB3A2D","a":"Say cheese","b":"photo booth","fit":"三张自拍加环境底图。","rule":"三张自拍装入斜放的白色连拍纸条，右边空出手写位置。","fullBleed":false,"module":"拼贴"},{"id":164,"ref":"","name":"水洗相纸","category":"胶片组照","count":3,"accent":"#E98251","a":"Air dry","b":"sunlit","fit":"三张阳光下的随拍。","rule":"两根斜线连三张夹起的相纸，上二下一。","fullBleed":false,"module":"拼贴"},{"id":165,"ref":"","name":"方形唱套","category":"随身听","count":2,"accent":"#F8845C","a":"Side A","b":"side B","fit":"一张人像一张纹理特写。","rule":"圆形唱片从方形封套右侧滑出，底部落两行封面字。","fullBleed":false,"module":"拼贴"},{"id":166,"ref":"","name":"双盘混音","category":"随身听","count":3,"accent":"#E1FE74","a":"Mix tape","b":"keep rolling","fit":"两张脸部特写和一张氛围照。","rule":"深色底图上两张照片作为磁带卷轴，细线连接两轮。","fullBleed":false,"module":"拼贴"},{"id":167,"ref":"","name":"波形进度","category":"随身听","count":4,"accent":"#E2A4CE","a":"Sound waves","b":"on the move","fit":"四张不同动作，主体靠中。","rule":"四根圆角竖片与波形高低对齐，底部一条播放线。","fullBleed":false,"module":"拼贴"},{"id":168,"ref":"","name":"书脊对页","category":"手账拼贴","count":2,"accent":"#B05441","a":"First page","b":"next chapter","fit":"一组室内场景与人物。","rule":"左页小幅横图右页通栏，书订沿中线分布。","fullBleed":false,"module":"拼贴"},{"id":169,"ref":"","name":"打孔笔记","category":"手账拼贴","count":3,"accent":"#99ADC7","a":"Blue notes","b":"things I kept","fit":"三张文具、衣服或生活细节。","rule":"横线纸左侧打孔，主图与两张纸胶带小图交错。","fullBleed":false,"module":"拼贴"},{"id":170,"ref":"","name":"复古邮册","category":"旅行组照","count":4,"accent":"#A44539","a":"Postage","b":"sent with love","fit":"四张旅行风光或室外合照。","rule":"四张邮票成册摆放，圆形邮戳盖在接缝上。","fullBleed":false,"module":"拼贴"},{"id":171,"ref":"","name":"寄出的风景","category":"旅行组照","count":2,"accent":"#B63D40","a":"Wish you were here","b":"a little hello","fit":"宽景旅行照配一张细节。","rule":"上半幅放风景，下半幅留横线与右上邮票。","fullBleed":false,"module":"拼贴"},{"id":172,"ref":"","name":"折叠路线图","category":"旅行组照","count":3,"accent":"#225ABB","a":"This way","b":"take a turn","fit":"一张远景搭两张站点近景。","rule":"纸张折痕叠在主图，虚线路线连接两个定位窗。","fullBleed":false,"module":"拼贴"},{"id":173,"ref":"","name":"行李吊牌","category":"旅行组照","count":4,"accent":"#FFBB42","a":"In transit","b":"travel light","fit":"机场或车站和三张出发前的细节。","rule":"三枚带圆孔的错位长行李签搭在出行背景上。","fullBleed":false,"module":"拼贴"},{"id":174,"ref":"","name":"车窗对望","category":"旅行组照","count":2,"accent":"#577388","a":"Passing by","b":"a window seat","fit":"城市远景与车窗人像。","rule":"双层圆角车窗并排，模拟列车内壁。","fullBleed":false,"module":"拼贴"},{"id":175,"ref":"","name":"航站楼","category":"旅行组照","count":3,"accent":"#FFC44E","a":"Take off","b":"see you soon","fit":"三张动作方向相同的旅途照。","rule":"三张图裁成竖椭圆舷窗，大标题落在底部机舱线。","fullBleed":false,"module":"拼贴"},{"id":176,"ref":"","name":"报纸头条","category":"编辑画报","count":2,"accent":"#A63028","a":"Weekend","b":"front page","fit":"一张重点人像与一张物件。","rule":"粗细双线夹住报头，主图和窄幅图共享基线。","fullBleed":false,"module":"拼贴"},{"id":177,"ref":"","name":"纵排刊名","category":"编辑画报","count":3,"accent":"#DA4A32","a":"Studio","b":"three looks","fit":"一张首选造型和两张补充动作。","rule":"通栏刊名竖立左边，右边一大两小接排。","fullBleed":false,"module":"拼贴"},{"id":178,"ref":"","name":"目录页","category":"编辑画报","count":4,"accent":"#DF6344","a":"Contents","b":"the collection","fit":"四个独立主题或造型。","rule":"一张图占左侧，右侧三个小方图沿编号纵排。","fullBleed":false,"module":"拼贴"},{"id":179,"ref":"","name":"交错引号","category":"编辑画报","count":2,"accent":"#E2EA70","a":"She said","b":"I said","fit":"两位好友近照或两种表情。","rule":"两张竖幅对角错位，空角放反向巨型引号。","fullBleed":false,"module":"拼贴"},{"id":180,"ref":"","name":"封面腰封","category":"编辑画报","count":3,"accent":"#FE4F40","a":"Field notes","b":"in detail","fit":"全身照配两张单品细节。","rule":"斜色纸带压过整张照片下半部，两张缩图跟随纸带旋转。","fullBleed":false,"module":"拼贴"},{"id":181,"ref":"","name":"天窗十字","category":"编辑画报","count":4,"accent":"#D5654D","a":"Crossroads","b":"anywhere","fit":"四张构图简洁的建筑或穿搭。","rule":"四个角落照片让出贯穿画面的十字形留白。","fullBleed":false,"module":"拼贴"},{"id":182,"ref":"","name":"窄门长廊","category":"编辑画报","count":3,"accent":"#893D2C","a":"Doorways","b":"a quiet view","fit":"三张门口或室内全身照。","rule":"拱顶长窗左右低中间高，脚边保留细编号。","fullBleed":false,"module":"拼贴"},{"id":183,"ref":"","name":"圆孔封套","category":"编辑画报","count":2,"accent":"#D9DCD6","a":"Peek","b":"through here","fit":"一张大特写和一张全身。","rule":"纸张上部开圆窗，下图从弧口下方通幅展开。","fullBleed":false,"module":"拼贴"},{"id":184,"ref":"","name":"大括号段落","category":"编辑画报","count":3,"accent":"#C2EA73","a":"Together","b":"same place","fit":"三张姿势呼应的半身照。","rule":"中间宽照片，两侧窄图上下错位，括号括住画面。","fullBleed":false,"module":"拼贴"},{"id":185,"ref":"","name":"长短楼梯","category":"动作组照","count":4,"accent":"#E95541","a":"Step by step","b":"on the way","fit":"四张递进动作，从静止到迈步。","rule":"四幅窄片的上沿与下沿同步逐级上升。","fullBleed":false,"module":"拼贴"},{"id":186,"ref":"","name":"留声对角线","category":"跨图互动","count":2,"accent":"#F6ED52","a":"Call me","b":"I'm here","fit":"两张朝向相反的人像。","rule":"上下图各露一张脸，弯曲的电话线连起两个手绘听筒。","fullBleed":false,"module":"拼贴"},{"id":187,"ref":"","name":"气球牵引","category":"跨图互动","count":3,"accent":"#EF91BD","a":"Up up","b":"floating","fit":"主角抬手，另备两张表情近景。点选连线端点。","rule":"两张椭圆气球照延伸细线到主图手部，可点选线尾。","fullBleed":false,"module":"拼贴","touchable":true},{"id":188,"ref":"","name":"回形针","category":"手账拼贴","count":2,"accent":"#4473CD","a":"Pinned","b":"a note for you","fit":"两张不同尺度的场景。","rule":"上下叠放大相纸，巨型回形针竖跨两张。","fullBleed":false,"module":"拼贴"},{"id":189,"ref":"","name":"涂改笔记","category":"手账拼贴","count":3,"accent":"#F4D837","a":"Rewind","b":"a closer look","fit":"一张街景和两张局部照片。","rule":"局部照片裁成不规则刷痕，落在主图两角。","fullBleed":false,"module":"拼贴"},{"id":190,"ref":"","name":"四叶草","category":"手账拼贴","count":4,"accent":"#659A60","a":"Lucky day","b":"good things","fit":"四张主体紧凑的日常特写。","rule":"四枚心形照片以中央圆点为心向四方打开。","fullBleed":false,"module":"拼贴"},{"id":191,"ref":"","name":"一封回信","category":"手账拼贴","count":2,"accent":"#D24D5A","a":"Dear you","b":"with love","fit":"两张相近色调的照片。","rule":"双相纸从纸信封伸出，封口用一颗心固定。","fullBleed":false,"module":"拼贴"},{"id":192,"ref":"","name":"锁屏叠卡","category":"相册窗口","count":3,"accent":"#CDE4FF","a":"Highlights","b":"just now","fit":"一张大背景与两张生活片段。","rule":"两张通知卡沿底部叠置，细标题居中放在上缘。","fullBleed":false,"module":"拼贴"},{"id":193,"ref":"","name":"浏览历史","category":"相册窗口","count":4,"accent":"#3DB186","a":"Recently","b":"open again","fit":"四张按时间排列的画面。","rule":"左边历史缩略栏，右边预览大窗，标签页依序连接。","fullBleed":false,"module":"拼贴"},{"id":194,"ref":"","name":"滑动解锁","category":"相册窗口","count":2,"accent":"#C7FE84","a":"Slide","b":"new view","fit":"同一角度两套服装或两个时间点。","rule":"两张图同位重叠，用可见的中线手柄展示切换效果。","fullBleed":false,"module":"拼贴"},{"id":195,"ref":"","name":"相机焦段","category":"相册窗口","count":3,"accent":"#F6C94C","a":"In frame","b":"focus","fit":"第一张宽景，后两张由远到近。","rule":"底图加取景线，底部用两个圆形特写展示景别变化。","fullBleed":false,"module":"拼贴"},{"id":196,"ref":"","name":"倒数时刻","category":"动作组照","count":4,"accent":"#FFFFED","a":"Ready?","b":"go!","fit":"三个预备动作和一张大动作。","rule":"三张连续窄图配倒数，第四张定格占据下半页。","fullBleed":false,"module":"拼贴"},{"id":197,"ref":"","name":"圆点双眼","category":"撞色组照","count":2,"accent":"#FD715D","a":"Look twice","b":"I see you","fit":"一对居中的脸或两件近似单品。","rule":"并排圆形照片组成圆镜片，镜腿延伸到画面两边。","fullBleed":false,"module":"拼贴"},{"id":198,"ref":"","name":"竖幅三连","category":"动作组照","count":3,"accent":"#EAF775","a":"Triptych","b":"same energy","fit":"三张同地点动作，背景较暗。","rule":"三张竖图无缝对齐，贯穿中央的细线以圆点标出三帧。","fullBleed":false,"module":"拼贴"},{"id":199,"ref":"","name":"多米诺纸牌","category":"手账拼贴","count":4,"accent":"#A12E33","a":"Deal me in","b":"lucky hand","fit":"四张不同造型，主体靠上。","rule":"四张圆角纸牌扇形错开，下方留出整行标题。","fullBleed":false,"module":"拼贴"},{"id":200,"ref":"","name":"朝夕交界","category":"上下组照","count":2,"accent":"#F6E6BE","a":"Daylight","b":"after dark","fit":"同一地点的早晚照片。","rule":"中间纸带上半圆太阳和月牙相望，上下两幅风景呼应。","fullBleed":false,"module":"拼贴"},{"id":201,"ref":"","name":"午夜刊头","category":"时装刊物","count":1,"accent":"#FFEFCC","a":"Minuit","b":"AFTER DARK","fit":"傍晚街拍，点帽顶或头发上沿。","rule":"通栏大衬线字做刊头，下沿加细横线，短题与双星共享页脚。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":202,"ref":"","name":"斜体长裙","category":"时装刊物","count":1,"accent":"#FFB9D9","a":"Flair","b":"on the move","fit":"长裙或大衣，点裙摆中段。","rule":"拉长的斜体横穿裙摆，下方短题靠右，笔锋画成向上的长尾。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":203,"ref":"","name":"双生括号","category":"时装刊物","count":1,"accent":"#FFF5DB","a":"STILL","b":"IN MOTION","fit":"简约黑白穿搭，点腰线。","rule":"用两枚巨大的细圆括号围住紧凑粗字和细字，句点落在开口内。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":204,"ref":"","name":"弧线剪裁","category":"时装刊物","count":1,"accent":"#DEF8A6","a":"Form","b":"soft tailoring","fit":"西装肖像，点肩线的空白一侧。","rule":"沿弯曲布尺排一行副题，衬线主标题嵌在弧心。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":205,"ref":"","name":"露肩字母","category":"时装刊物","count":1,"accent":"#FF6F45","a":"Modern","b":"A PORTRAIT","fit":"人物半身特写，点肩头。","rule":"首字母独立放大，余下的小写字靠着它落下，短题排列在右上。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":206,"ref":"","name":"双行折页","category":"时装刊物","count":1,"accent":"#EAE1FF","a":"Night Shift","b":"OFF THE CLOCK","fit":"夜景人像，点外套背部。","rule":"标题折成左上与右下两段，细斜杠和小号眉题平衡两侧。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":207,"ref":"","name":"香槟气泡","category":"时装刊物","count":1,"accent":"#FFE4BC","a":"MUSE","b":"in bloom","fit":"暖光近景，点耳饰外侧。","rule":"标题旁的大小同心圆与银点如气泡升高，副题斜靠上方。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":208,"ref":"","name":"空心剪影","category":"时装刊物","count":1,"accent":"#D7F5FE","a":"SILK","b":"against the light","fit":"逆光轮廓，点腰部或背景明暗交界。","rule":"放大空心主字，斜体副题从字脚穿过，配一条短色线。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":209,"ref":"","name":"缎面签名","category":"时装刊物","count":1,"accent":"#FFDA7A","a":"atelier","b":"LITTLE DETAILS","fit":"侧身近照，点袖口或手腕。","rule":"流动签名压着双重椭圆笔触，等宽副题独立靠下。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":210,"ref":"","name":"重心偏移","category":"时装刊物","count":1,"accent":"#FF8F77","a":"EASY","b":"dressed down","fit":"全身时装照，点裤腿旁或腰带。","rule":"粗体字由窄变宽并逐字下沉，细斜体小题靠近起首。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":211,"ref":"","name":"纵写短诗","category":"日系文字","count":1,"accent":"#F9DE67","a":"风穿过","b":"a little walk","fit":"身旁有窄长空隙，点留白中心。","rule":"三五个字竖排，旁边用短横线和细小英文收尾。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":212,"ref":"","name":"日光裂隙","category":"日系文字","count":1,"accent":"#FFF8DA","a":"晴れ間","b":"SUN BREAK","fit":"树影或窗边肖像，点光线落下的位置。","rule":"把三道狭长阳光投在题字旁，细字沿光线底端展开。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":213,"ref":"","name":"书页标点","category":"日系文字","count":1,"accent":"#B7F6A5","a":"散步途中","b":"a quiet street","fit":"街边回眸，点肩膀外留白。","rule":"细线直角引号错位围住短句，圆点和小号罗马字贴在左下方。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":214,"ref":"","name":"薄荷地铁","category":"日系文字","count":1,"accent":"#A7FFE2","a":"下一站","b":"take the slow train","fit":"车站或栏杆前，点抬起的手。","rule":"路线从圆点穿到下一站，标题与副题分别紧靠起点和终点。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":215,"ref":"","name":"小岛风向","category":"日系文字","count":1,"accent":"#FFE9AB","a":"海の音","b":"SEA BREEZE","fit":"海边背影，点风吹起的衣角。","rule":"扇形细线作风向标，标题靠着弧线，手写副题压在浪线上。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":216,"ref":"","name":"唱片腰封字","category":"日系文字","count":1,"accent":"#FF655D","a":"放课后","b":"SIDE B","fit":"复古校服，点帽檐或包的外侧。","rule":"两列错高的纵向字配小圆盘，英文字母沿另一列转向。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":217,"ref":"","name":"手帖格点","category":"日系文字","count":1,"accent":"#FFE8E5","a":"今日の私","b":"as I am","fit":"浅色针织，点袖口外侧。","rule":"四颗小菱形为疏朗的横排主字断句，下方铺很浅的格点和细字。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":218,"ref":"","name":"暮色放映厅","category":"日系文字","count":1,"accent":"#FEE58F","a":"昨日的事","b":"after the rain","fit":"电影感抓拍，点深色衣摆附近。","rule":"衬线字幕下悬一行小斜体，左右有两组向内的细光束。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":219,"ref":"","name":"雨后汉字","category":"日系文字","count":1,"accent":"#9ADFFF","a":"雨停了","b":"clouds passing","fit":"打伞或湿地街拍，点伞沿。","rule":"每个字从长短不齐的雨丝下方垂落，短句靠在最后一滴旁。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":220,"ref":"","name":"圆月夜跑","category":"日系文字","count":1,"accent":"#FFD6A2","a":"夜行","b":"under the moon","fit":"夜街、路灯或夜跑照，点亮光旁。","rule":"一个月盘切入横排粗字，月下排细长的小字和星点。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":221,"ref":"","name":"奶油批注","category":"手写心情","count":1,"accent":"#FFF6B3","a":"my favorite","b":"this little detail","fit":"配饰或包包，点想强调的物件。","rule":"松动的手绘双圈留出中心，手写批注一上一下，尖箭头落在圈里。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":222,"ref":"","name":"回形针情书","category":"手写心情","count":1,"accent":"#FFADCE","a":"to myself","b":"with love","fit":"有口袋的外套，点口袋上缘。","rule":"心形回形针从口袋冒出，短句贴着倾斜的夹口，两行字方向略不同。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":223,"ref":"","name":"轻盈飘带","category":"手写心情","count":1,"accent":"#ADF5FF","a":"just floating","b":"on my way","fit":"轻快步行，点手臂或包带。","rule":"一条手绘带子以不同高度穿过前后两行文字，末梢收成两个小结。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":224,"ref":"","name":"涂改再写","category":"手写心情","count":1,"accent":"#FF947D","a":"fine","b":"more than fine","fit":"表情丰富的半身像，点肩下背景。","rule":"第一行细字被松散彩笔划过，第二行大手写字向右上扬。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":225,"ref":"","name":"手写对话","category":"手写心情","count":1,"accent":"#FFE6A6","a":"hey you","b":"it's me","fit":"侧脸或镜自拍，点手机旁。","rule":"两句字由一条手画引线斜向连接，第一句有不闭合的气泡线。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":226,"ref":"","name":"心跳弯道","category":"手写心情","count":1,"accent":"#FFA2C3","a":"dear life","b":"one more beat","fit":"并肩照、心形项链，点手边。","rule":"波形线从主字下穿过，中心绕成手绘爱心和细小副题。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":227,"ref":"","name":"毛线蝴蝶结","category":"手写心情","count":1,"accent":"#FFF3E6","a":"softly","b":"tied together","fit":"辫子、领口或包带，点系结处。","rule":"松弛的蝴蝶结两条尾带通向大小不一的手写字。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":228,"ref":"","name":"翻转笑脸","category":"手写心情","count":1,"accent":"#FFEE66","a":"little things","b":"big smiles","fit":"微笑抓拍，点手心附近。","rule":"笑脸沿手写主字拐弯，短句以反向倾角收尾。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":229,"ref":"","name":"手心晴天","category":"手写心情","count":1,"accent":"#FFDE6F","a":"a warm day","b":"pocket sunshine","fit":"伸手或仰头，点手掌上方。","rule":"手绘太阳带不规则短射线，主句从太阳底下弯过，副题贴在一侧。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":230,"ref":"","name":"心愿折线","category":"手写心情","count":1,"accent":"#D0C4FF","a":"a small wish","b":"keep it close","fit":"街头闭眼、许愿手势，点手指方向。","rule":"手绘星用虚线折起来，放远主副题的间距，用小星结尾。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":231,"ref":"","name":"银色轨道","category":"千禧复古","count":1,"accent":"#E4FAFF","a":"ORBIT","b":"in my world","fit":"银饰、反光镜面，点金属饰品外沿。","rule":"两道交叉轨道环绕斜体主字，实心小行星从轨道引出副题。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":232,"ref":"","name":"果冻透明字","category":"千禧复古","count":1,"accent":"#FF88D0","a":"JUICY","b":"a little extra","fit":"彩色穿搭，点明亮上衣中间。","rule":"主字有暗紫外缘和高光，斜下方加入发亮圆珠与小题。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":233,"ref":"","name":"像素游戏","category":"千禧复古","count":1,"accent":"#ABFF47","a":"PLAYER","b":"ready to go","fit":"球帽街拍，点双手之间。","rule":"点阵爱心、阶梯形光标与等宽标题排成游戏开场。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":234,"ref":"","name":"星芒来电","category":"千禧复古","count":1,"accent":"#BCB3FF","a":"RING","b":"call me back","fit":"接电话或对镜拍，点手机旁。","rule":"锯齿形爆闪里嵌两行倾斜字，外侧留两道声波。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":235,"ref":"","name":"水钻链条","category":"千禧复古","count":1,"accent":"#9DFEFF","a":"SHINE","b":"after hours","fit":"项链或斜挎带，点链子中段。","rule":"细小菱钻顺弧线串起，主字下坠成吊坠，副题像刻字。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":236,"ref":"","name":"软盘进度","category":"千禧复古","count":1,"accent":"#EDA8FF","a":"SAVING","b":"one good day","fit":"复古电子风，点手指附近。","rule":"小型文件符号、分段读条与右端尖角在标题下对齐。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":237,"ref":"","name":"紫外刻度","category":"千禧复古","count":1,"accent":"#DDA4FF","a":"UV","b":"night mode","fit":"低光街拍，点外套反光面。","rule":"扇形密刻度在黑体字背后展开，一枚指针单独朝向副题。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":238,"ref":"","name":"磁带错位","category":"千禧复古","count":1,"accent":"#7BFFFF","a":"REWIND","b":"slow it down","fit":"运动模糊、滑板抓拍，点运动方向。","rule":"青红错位阴影衬托倾斜粗字，三段倒带符号接在左侧。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":239,"ref":"","name":"像素翅膀","category":"千禧复古","count":1,"accent":"#FFF1FF","a":"Angel","b":"online again","fit":"白色穿搭，点脖颈下方。","rule":"两个阶梯像素翅膀托起斜体标题，星点与小写细字垂下。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":240,"ref":"","name":"掌机方向键","category":"千禧复古","count":1,"accent":"#FAFF57","a":"NEXT","b":"new chapter","fit":"运动风、手持小物，点手边。","rule":"十字方向键和两枚圆形键分居标题两端，副题落在两键之间。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":241,"ref":"","name":"喷漆切口","category":"街头海报","count":1,"accent":"#FC643B","a":"RUN","b":"take the long way","fit":"跑动或夸张步伐，点地面空隙。","rule":"三道速度切口横越压扁的主字，下方加一小排等宽字。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":242,"ref":"","name":"斜坡街角","category":"街头海报","count":1,"accent":"#E2FF37","a":"CITY WALK","b":"round the corner","fit":"斜坡、楼梯或天桥，点扶手附近。","rule":"在大斜线上方排粗体主字，线下挤入短题和折向箭头。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":243,"ref":"","name":"水泥粗体","category":"街头海报","count":1,"accent":"#FFBB38","a":"DOWN TOWN","b":"ON FOOT","fit":"混凝土建筑街拍，点下方路面。","rule":"两层特粗大字做不齐边排列，末端正好嵌进垂直短题。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":244,"ref":"","name":"越野方向","category":"街头海报","count":1,"accent":"#BAFCA2","a":"DETOUR","b":"out of office","fit":"背影或越野穿搭，点背包外侧。","rule":"一枚分岔路标把两行斜向文字引向相反方向。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":245,"ref":"","name":"模版喷点","category":"街头海报","count":1,"accent":"#FFA5A5","a":"DUST","b":"in the wind","fit":"工装、颗粒感照片，点布料暗部。","rule":"用大小变化的网点铺出单侧渐变，宽主字和窄副题形成偏移。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":246,"ref":"","name":"路面标记","category":"街头海报","count":1,"accent":"#FFE579","a":"GO","b":"follow the light","fit":"低机位全身街拍，点鞋边地面。","rule":"透视梯形斑马线向远处收窄，主字压在近处，副题靠近消失点。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":247,"ref":"","name":"逆向跑道","category":"街头海报","count":1,"accent":"#B8F5FF","a":"PACE","b":"my own speed","fit":"运动场、骑行，点运动鞋边。","rule":"三根平行弯道绕过两个错位的字组，线末用短杠收口。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":248,"ref":"","name":"轮滑起跳","category":"街头海报","count":1,"accent":"#FF7842","a":"AIR","b":"off the ground","fit":"跳跃、滑板，点腾空的位置。","rule":"文字跟随起跳弧线，几道垂直推力线托起第一枚大字。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":249,"ref":"","name":"贴地长影","category":"街头海报","count":1,"accent":"#FFEC91","a":"LATE","b":"past sunset","fit":"夕阳逆光剪影，点地面阴影。","rule":"粗体后拖出倾斜长投影，小字沿影子下沿横排。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":250,"ref":"","name":"指北路线","category":"街头海报","count":1,"accent":"#FF7450","a":"NORTH","b":"the way home","fit":"远行、路牌或山景，点消失点。","rule":"指南针细线穿过有缺口的圆盘，副题沿针尾延伸到主字下方。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":251,"ref":"","name":"印章误差","category":"印刷设计","count":1,"accent":"#FF685B","a":"KEPT","b":"a good memory","fit":"有质感的深色外套，点袖口旁。","rule":"双线椭圆和弧排字做成轻微错版章，中央一行有力主字。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":252,"ref":"","name":"油墨活字","category":"印刷设计","count":1,"accent":"#FFEFBF","a":"EDIT","b":"a personal note","fit":"黑白街拍，点明暗交界。","rule":"衬线活字上方用三色校准圆点，下方由十字套准线接住小题。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":253,"ref":"","name":"邮路心印","category":"印刷设计","count":1,"accent":"#FFB1BD","a":"With love","b":"from here","fit":"旅行穿搭，点包旁小块空白。","rule":"圆邮戳里藏一颗心，三条波纹掠过印章和斜体落款。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":254,"ref":"","name":"撕纸标签","category":"印刷设计","count":1,"accent":"#D9FF7D","a":"keep this","b":"one for later","fit":"休闲衬衣，点口袋或包。","rule":"不齐纸沿斜压在标题下方，右侧附一小段条码纹和行间字。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":255,"ref":"","name":"打字机光标","category":"印刷设计","count":1,"accent":"#FFF3D4","a":"Remember","b":"this feeling","fit":"书店或咖啡馆肖像，点外套暗面。","rule":"等宽打字排成两行，换行箭头夹在两个段落之间，末尾有实心光标。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":256,"ref":"","name":"丝网套色","category":"印刷设计","count":1,"accent":"#FF675F","a":"POP","b":"in full color","fit":"饱和原色穿搭，点大块纯色布料。","rule":"蓝色网版略微错开，红色圆片和浅色圆片相切，主字穿过套色区。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":257,"ref":"","name":"铅字首章","category":"印刷设计","count":1,"accent":"#FFE3B7","a":"Chapter","b":"between seasons","fit":"风衣或毛衣，点垂下的衣角。","rule":"首字嵌在细线菱形里，余下主字与小号衬线副题像开篇段落。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":258,"ref":"","name":"打印机出纸","category":"印刷设计","count":1,"accent":"#FAFFE6","a":"ON FILE","b":"today in pictures","fit":"都市办公穿搭，点手提包一角。","rule":"标题的部分底色做成走纸锯齿，短题与虚齿线在右边露出。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":259,"ref":"","name":"封蜡书信","category":"印刷设计","count":1,"accent":"#D3494A","a":"Yours,","b":"always","fit":"复古穿搭，点手指外侧。","rule":"不规则封蜡配一小片橄榄枝，长手签沿右下角收笔。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":260,"ref":"","name":"折扇扉页","category":"印刷设计","count":1,"accent":"#FFE093","a":"FOLIO","b":"open air","fit":"户外坐姿，点腿侧留白。","rule":"细线像翻页一样从同一点展开，衬线大字紧贴展开的扇面。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":261,"ref":"","name":"口袋猫咪","category":"趣味涂鸦","count":1,"accent":"#FFF0AC","a":"peek!","b":"a tiny friend","fit":"胸前口袋、帽边或手提包，点开口。","rule":"小猫从线后探头，两爪扒在边缘，头顶和脚边错落摆两行手写字。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":262,"ref":"","name":"雨伞小调","category":"趣味涂鸦","count":1,"accent":"#99EBF9","a":"drizzle","b":"still smiling","fit":"雨天街拍，点手上方。","rule":"手绘伞面沿弧线展开，小雨点环绕，伞柄外留一行俏皮副题。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":263,"ref":"","name":"纸飞机航线","category":"趣味涂鸦","count":1,"accent":"#F9F7DC","a":"away","b":"catch the breeze","fit":"开阔街景，点抬手方向。","rule":"纸飞机从卷曲的虚线路径飞出，主标题伏在路径上方。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":264,"ref":"","name":"小花从袖口开","category":"趣味涂鸦","count":1,"accent":"#FFB2C6","a":"Bloom","b":"right here","fit":"针织衫、长袖，点袖口。","rule":"一枝弯花茎串起大小花朵，标题与细字从枝条两侧长出来。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":265,"ref":"","name":"偷走一颗星","category":"趣味涂鸦","count":1,"accent":"#FFDF70","a":"mine","b":"a lucky star","fit":"举手、指尖或手心，点手部附近。","rule":"一根细绳吊住拟人星星，线端系结，旁边轻轻写下两句。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":266,"ref":"","name":"蝴蝶停一停","category":"趣味涂鸦","count":1,"accent":"#ECB7FA","a":"Stay","b":"a little longer","fit":"披肩长发或抬肩，点肩上方。","rule":"两片不对称翅膀和弯触角停在标题旁，细线绕过副题。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":267,"ref":"","name":"风筝尾巴","category":"趣味涂鸦","count":1,"accent":"#FFAA80","a":"blue sky","b":"higher and higher","fit":"户外大天空，点风吹向的一侧。","rule":"双色风筝的线尾系三个小结，文字随弯曲的线从上落下。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":268,"ref":"","name":"玻璃小鱼","category":"趣味涂鸦","count":1,"accent":"#88F3EA","a":"swim","b":"go with the flow","fit":"水边、海蓝穿搭，点衣摆旁。","rule":"小鱼从两道手绘波浪间穿过，标题接着一串气泡浮起来。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":269,"ref":"","name":"发芽的心","category":"趣味涂鸦","count":1,"accent":"#B4F392","a":"growing","b":"day by day","fit":"草地、绿植或书店，点包口。","rule":"两片芽从心形种子探出，斜体主字在叶子侧边，副题向下收束。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":270,"ref":"","name":"月亮秋千","category":"趣味涂鸦","count":1,"accent":"#FFE18B","a":"Goodnight","b":"see you tomorrow","fit":"晚归街拍，点夜空或肩头留白。","rule":"新月垂下两根细绳，星星坐在秋千上，手写落款停在月旁。","fullBleed":true,"module":"人像","touchable":true,"maskable":true},{"id":271,"ref":"D01","name":"穿搭封面","category":"生活手账","module":"拼贴","fullBleed":false,"count":4,"accent":"#FF75A0","a":"穿搭灵感","b":"我的衣橱","fit":"主图全身，另选外套、包和鞋三张特写。","rule":"侧边错落三枚白边细节，粗标题横向压住上边沿，右上收进短工具条。","touchable":false,"maskable":false},{"id":272,"ref":"D04","name":"金鱼游过三格","category":"生活手账","module":"拼贴","fullBleed":false,"count":3,"accent":"#FF8335","a":"Day out","b":"together","fit":"三张同场景竖照。","rule":"金鱼从顶格游到末格，胶带短句贴在两道接缝。","touchable":false,"maskable":false},{"id":273,"ref":"D05","name":"横屏碰一碰","category":"生活手账","module":"拼贴","fullBleed":false,"count":3,"accent":"#FFDF42","a":"Double","b":"take","fit":"桌面或食物作底，搭两张双人照。","rule":"两只横向取景框反方向倾斜，涂鸦笑脸把两格串起来。","touchable":false,"maskable":false},{"id":274,"ref":"D06","name":"餐桌探险","category":"生活手账","module":"静物","fullBleed":true,"count":1,"accent":"#4BC9EB","a":"Yum!","b":"a little more","fit":"俯拍多道菜，点选最想突出的那道。","rule":"弯箭头、星花与小标牌环绕盘子，字母倾斜错位。","touchable":true,"maskable":true},{"id":275,"ref":"D07","name":"双机晚餐","category":"生活手账","module":"拼贴","fullBleed":false,"count":3,"accent":"#FF8A70","a":"Table for two","b":"good company","fit":"桌面全景和两张朋友近照。","rule":"左上与右下各压一台竖屏相机，小爱心落在两台相机之间。","touchable":false,"maskable":false},{"id":276,"ref":"D08","name":"餐盘放映机","category":"生活手账","module":"拼贴","fullBleed":false,"count":2,"accent":"#FFE45D","a":"Good food","b":"better company","fit":"横向人像配桌面主图。","rule":"中间横屏黄边取景器，白色快门配手写字。","touchable":false,"maskable":false},{"id":277,"ref":"D09","name":"双人小剧场","category":"生活手账","module":"拼贴","fullBleed":false,"count":3,"accent":"#F83432","a":"You","b":"and me","fit":"背景配两张端碗或持杯的照片。","rule":"粗红小方框沿对角线错位，角上叠漫画气泡。","touchable":false,"maskable":false},{"id":278,"ref":"D10","name":"探店贴纸簿","category":"生活手账","module":"拼贴","fullBleed":false,"count":4,"accent":"#8E3722","a":"Lunch club","b":"with friends","fit":"环境照和三张不同动作。","rule":"沿中线排斜放的三张即影即有相纸，外圈散落星星。","touchable":false,"maskable":false},{"id":279,"ref":"D11","name":"数码相机派对","category":"生活手账","module":"拼贴","fullBleed":false,"count":3,"accent":"#FEA541","a":"Say cheese","b":"good times","fit":"主图为食物，另两张为暖调人物。","rule":"上下两台银色数码相机，镜头按钮朝右，中心留椭圆手写标签。","touchable":false,"maskable":false},{"id":280,"ref":"D12","name":"约会四拍","category":"生活手账","module":"拼贴","fullBleed":false,"count":4,"accent":"#FAC7C9","a":"About","b":"today","fit":"咖啡、票根、场景和晚餐各一张。","rule":"四格接缝偏左放手写标题，每格一个小线稿。","touchable":false,"maskable":false},{"id":281,"ref":"D13","name":"四站漫游","category":"生活手账","module":"拼贴","fullBleed":false,"count":4,"accent":"#EA5633","a":"Around","b":"town","fit":"出门途中拍下四处不同景物。","rule":"十字中心放定位，四角转动的手写弧线标出方向。","touchable":false,"maskable":false},{"id":282,"ref":"D15","name":"毛衣粉笔字","category":"日常剪贴","module":"人像","fullBleed":true,"count":1,"accent":"#FF7AAB","a":"穿搭博主","b":"今日笔记","fit":"俯拍自拍，顶部背景简单。可沿衣服描前景。","rule":"粗白字横跨上方，粉笔荧光签和放射短线指向衣领。","touchable":true,"maskable":true},{"id":283,"ref":"D28","name":"正中独白","category":"日常剪贴","module":"静物","fullBleed":true,"count":1,"accent":"#FFBDD5","a":"I like long walks","b":"and slow days","fit":"第一视角地面、影子或静物。","rule":"两行粉色窄字居中，靠近主体时把句子移到空白处。","touchable":true,"maskable":true},{"id":284,"ref":"D41","name":"取景器问答","category":"日常剪贴","module":"拼贴","fullBleed":false,"count":2,"accent":"#1180FF","a":"The little","b":"things in life","fit":"一张物品俯拍配一张正在使用的照片。","rule":"上层细网格对焦，下层是动作，两条消息沿接缝错开。","touchable":false,"maskable":false},{"id":285,"ref":"D42","name":"日常小窗口","category":"日常剪贴","module":"拼贴","fullBleed":false,"count":3,"accent":"#FCF8EC","a":"An ordinary day","b":"my desk","fit":"背景静物，搭人像和局部各一张。","rule":"上左大窗口，右下小相片，文字气泡连起两张照片。","touchable":false,"maskable":false},{"id":286,"ref":"D44","name":"桌面新消息","category":"日常剪贴","module":"静物","fullBleed":true,"count":1,"accent":"#639ADD","a":"New message","b":"For you","fit":"笔记本或桌面的静物留白。","rule":"便笺浮在桌面上，发送键和细线分隔两行文字。","touchable":true,"maskable":true},{"id":287,"ref":"D46","name":"晨间模式","category":"日常剪贴","module":"拼贴","fullBleed":false,"count":2,"accent":"#B7CB65","a":"Morning","b":"Slow start","fit":"同一饮品的制作前后或两段晨间记录。","rule":"上下两图之间叠一组明暗切换的专注模式按钮。","touchable":false,"maskable":false},{"id":288,"ref":"D49","name":"心形相册","category":"日常剪贴","module":"拼贴","fullBleed":false,"count":4,"accent":"#FD737D","a":"My little","b":"universe","fit":"主图铺满，搭一张人像两张小物。","rule":"人像在中央，角落方图和心形裁片由星星串联。","touchable":false,"maskable":false},{"id":289,"ref":"D50","name":"夜色拾光","category":"日常剪贴","module":"拼贴","fullBleed":false,"count":4,"accent":"#F6C463","a":"Blue hour","b":"small things","fit":"夜景为主，三张细节照片。","rule":"炭黑底，大幅夜景与小相纸阶梯状散布，配直角线稿和星芒。","touchable":false,"maskable":false},{"id":290,"ref":"D51","name":"咖啡馆来信","category":"日常剪贴","module":"拼贴","fullBleed":false,"count":4,"accent":"#FCED4C","a":"Coffee","b":"Shop","fit":"室内、人物、咖啡和窗外各一张。","rule":"非对称四块照片交错，刷痕大字对着光线，便签压在接缝。","touchable":false,"maskable":false},{"id":291,"ref":"D53","name":"相机夹心","category":"日常剪贴","module":"拼贴","fullBleed":false,"count":3,"accent":"#E7BC47","a":"Picture day","b":"snap","fit":"人物、静物、合照三张。","rule":"两个人像上下铺满，中间插一台横向数码相机显示静物。","touchable":false,"maskable":false},{"id":292,"ref":"D54","name":"三幕聚会","category":"日常剪贴","module":"拼贴","fullBleed":false,"count":3,"accent":"#FFF5D7","a":"Good friends","b":"good times","fit":"两张合照夹一张俯拍餐桌。","rule":"上中下三幕，涂鸦从桌边向上下延伸，底端贴手写条。","touchable":false,"maskable":false},{"id":293,"ref":"D56","name":"像素咖啡馆","category":"日常剪贴","module":"拼贴","fullBleed":false,"count":1,"accent":"#F9A447","a":"Friends only","b":"Coffee break","fit":"坐姿或户外全身照，手边留空。","rule":"社交页眉和底栏漂浮在主图上，像素杯靠在信息条边缘。","touchable":false,"maskable":false},{"id":294,"ref":"D57","name":"蝴蝶相框","category":"日常剪贴","module":"拼贴","fullBleed":false,"count":1,"accent":"#FFCCDC","a":"A little magic","b":"after dark","fit":"暗调人像，点肩膀放置蝴蝶翅膀。","rule":"弧形薄翼伸向肩部两侧，圆角社交条与爱心贴在上下边沿。","touchable":true,"maskable":true},{"id":295,"ref":"D67","name":"荧光设计刊","category":"日常剪贴","module":"人像","fullBleed":true,"count":1,"accent":"#B9F363","a":"Design","b":"everyday life","fit":"亮色近景，人物或饮料压住大字的一部分。","rule":"纤细高反差大字对着主体，粉色斜条与荧光小标题对撞。","touchable":true,"maskable":true},{"id":296,"ref":"","name":"红鞋日记","category":"作品同款","module":"人像","fullBleed":true,"count":1,"accent":"#BA092C","a":"Rouge","b":"on repeat","fit":"全身照顶部有留白，点包扣放爱心挂坠，描帽顶遮字。","rule":"红色衬线字压在帽顶后方，带手写副题与一枚心形包挂。","touchable":true,"maskable":true,"edition":{"name":"豹纹与红鞋","reference":"examples/red-1.png","art":"charm","titles":["Rouge","on repeat"]}},{"id":297,"ref":"","name":"带我一起","category":"作品同款","module":"静物","fullBleed":true,"count":1,"accent":"#C20D32","a":"Take me","b":"too!","fit":"宠物在上、鞋在下，定位宠物脸再点自己的鞋尖。","rule":"红丝线从宠物身后回绕到鞋尖，丝带旁点缀爱心。","touchable":true,"maskable":true,"edition":{"name":"带我一起","reference":"examples/red-2.png","art":"bow","titles":["Take me","too!"]}},{"id":298,"ref":"","name":"爱心单曲循环","category":"作品同款","module":"人像","fullBleed":true,"count":1,"accent":"#C3092C","a":"On repeat","b":"Side A","fit":"正面半身或全身照，定位脸和播放器落点。","rule":"红心耳机从脸侧延伸到银色随身听，标题像手写签名。","touchable":true,"maskable":true,"edition":{"name":"单曲循环","reference":"examples/red-3.png","art":"player","titles":["On repeat","Side A"]}},{"id":299,"ref":"","name":"一封爱心来信","category":"作品同款","module":"人像","fullBleed":true,"count":1,"accent":"#BA0926","a":"AirDrop","b":"for you","fit":"上方有空白，点选背包、项链或手的位置。","rule":"斜信封通知框发出绕行的心形虚线，末端接在物品上。","touchable":true,"maskable":true,"edition":{"name":"爱心来信","reference":"examples/red-4.png","art":"mail","titles":["AirDrop","for you"]}},{"id":300,"ref":"","name":"橘子一人一个","category":"作品同款","module":"人像","fullBleed":true,"count":1,"accent":"#FFE4A5","a":"one for me","b":"one for you","fit":"先点左手中的橘子，再点右手中的橘子。调整主体宽度匹配果实大小。","rule":"左边笑脸右边眨眼，叶片贴果顶，白色手写箭头分别从两侧伸向实物。","touchable":true,"maskable":true,"edition":{"name":"一人一个","reference":"examples/outfit-3.png","art":"leaf","titles":["one for me","one for you"]}}];

// Shared by the offline gallery and the CLI. Each row is one visual idea, not
// a frequency weight. Only use flexible templates here. Props which require
// particular subjects or two precise anchors stay available by explicit ID.
const mixFamilies = [
  // key, label, general photos, still life (when different), extra portraits
  ['headphones','耳机与随身听',[],[],[1,2,3,4,5,6,7,8,9,298]],
  ['message','消息与来信',[286,299],[68,286],[18,37]],
  ['doodle','手绘轨迹',[226,230,263,267],[85,91,92,263,267]],
  ['sticker','轻贴纸',[228,265,266,269,270],[81,265,266,269],[261,264]],
  ['note','手写批注',[221,222,223,225,227],[66,90,94,221,227]],
  ['print','印章与纸签',[251,253,254,259],[89,101,110,253]],
  ['digital','像素与取景器',[233,236,255],[93,96,104]],
  ['headline','杂志大字',[201,208,210,239,248],[43,64,109],[22,27,30,205,295]]
];
// A starting box for tall outfit shots only. Explicit anchors always win.
function mixFace(kind,photo){
  return kind==='portrait' && photo.h/photo.w>=1.62 ? [.5,.25,.18,.105] : undefined;
}
function chooseMix(inputs, {previous=[], seed}={}) {
  if (!Array.isArray(inputs) || !inputs.length) throw Error('随机排版需要照片');
  let rand=Math.random;
  if (seed!=null) {
    // Reproducible replays without storing users’ images or a global history.
    let state=1;
    for (const ch of String(seed)) state=(Math.imul(state,31)+ch.codePointAt(0))>>>0;
    rand=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  }
  function shuffle(arr){
    const a=arr.slice();
    for(let i=a.length-1;i>0;i--){
      const j=Math.floor(rand()*(i+1));[a[i],a[j]]=[a[j],a[i]];
    }
    return a;
  }
  const rows=inputs.map(({kind='portrait'})=>{
    if(!['portrait','general','still'].includes(kind))throw Error('题材可选 portrait、general 或 still');
    return mixFamilies.map(([family,label,all,still=all,people=[]])=>{
      const ids=(kind==='still'?still:kind==='portrait'?all.concat(people):all)
        .filter(id=>{const t=templates[id-1];return t && t.id===id && t.count===1 && isFullBleed(t)});
      return {family,label,ids};
    }).filter(row=>row.ids.length);
  });
  inputs.forEach(({prefer},i)=>{
    if(prefer&&!rows[i].some(r=>r.family===prefer))throw Error('第 '+(i+1)+' 张题材不支持 '+prefer);
  });
  const selected=[],lastUse=new Map(),priorIds=new Set(previous.map(p=>p.id));
  for(let start=0;start<rows.length;start+=4){
    const end=Math.min(start+4,rows.length);
    const order=shuffle(Array.from({length:end-start},(_,j)=>j+start));
    const used=new Set();
    // Reserve one music design on a suitable portrait. Don't deduce ears
    // from a filename or use them on still life, a turned back or a hood.
    const eligible=order.filter(i=>rows[i].some(r=>r.family==='headphones'));
    // Give the agent's visual choices priority; randomize only among equal candidates.
    order.sort((a,b)=>Number(!!inputs[b].prefer)-Number(!!inputs[a].prefer));
    const available=eligible.filter(i=>!inputs[i].prefer);
    const audio=order.length===4
      ? eligible.find(i=>inputs[i].prefer==='headphones')??available.find(i=>previous[i]?.family!=='headphones' && (i!==start || selected[start-1]?.family!=='headphones'))??available[0]??-1
      : -1;
    if(audio!==-1)order.splice(0,order.length,audio,...order.filter(i=>i!==audio));
    for(const i of order){
      const candidates=shuffle(rows[i]).filter(r=>!used.has(r.family));
      const different=r=>r.family!==previous[i]?.family && (i!==start||r.family!==selected[start-1]?.family);
      const fresh=candidates.filter(different);
      const row=i===audio?candidates.find(r=>r.family==='headphones'):
        candidates.find(r=>r.family===inputs[i].prefer)??(fresh.length?fresh:candidates).sort((a,b)=>(lastUse.get(a.family)??-1)-(lastUse.get(b.family)??-1))[0];
      if(!row)throw Error('缺少可用的单图风格，请检查模板库');
      const pool=shuffle(row.ids);
      const id=pool.find(n=>!priorIds.has(n))??pool.find(n=>n!==previous[i]?.id)??pool[0];
      selected[i]={id,family:row.family,label:row.label};
      used.add(row.family);priorIds.add(id);
      lastUse.set(row.family,start);
    }
  }
  return selected;
}

module.exports={templates,layout,ratios,isFullBleed,canvasH,number,interactionPrompt,interactionBriefs,chooseMix,mixFace};
