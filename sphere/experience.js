(()=>{'use strict';
const $=s=>document.querySelector(s),space=$('#space'),field=$('#field'),back=$('#back'),hint=$('#hint'),dialog=$('#detail');
const labels={documents:'文献',images:'图片与物品',books:'图书'},data={documents:ResourceImageData.documents,images:[...new Map(ResourceImageData.images.map(x=>[x.image,x])).values()],books:BookCoverData};
// The shelf texture contains a spine strip to the left of the front cover.
function appendCover(parent,item,img){
 if(!item.shelfCover){parent.append(img);return;}
 const {width,spine}=item.shelfCover;
 const frame=document.createElement('span');
 frame.className='flat-cover-frame';
 frame.style.setProperty('--front-aspect',(width-spine)/640);
 img.style.width=(100*width/(width-spine))+'%';
 frame.append(img);
 parent.append(frame);
}
const introImages = [];
// The opening choreography is authored on a 6.05-second timeline.
// 开屏按原来的动作比例播放；分类进入与返回共用转场时长。
const introDurationMs=5000, categoryTransitionMs=2000;
// 分类平移的时间常数（毫秒）：鼠标拖动和滚轮共用，越小越跟手。
const panSmoothingMs=150;
function thumbnail(src) {
 const filename = src.split('/').pop().replace(/\.[^.]+$/, '.webp');
 return 'assets/thumbnails/' + filename;
}
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
let mode='intro',selected=null,yaw=-.8,pitch=-.1,last=0,start=0,transition=0,from=0,to=0,mix=0,drag=null,moved=false,ready=false,entryFocus={x:0,y:0},portalLeaving=false;
let gestureUntil=0,sphereZoom=1,gestureEnabled=false;
// Camera distance in sphere radii. Use the same projection for drawing and hand targeting.
const cameraDistance=width=>width<650?2.05:3.15;
const pageLayout=window.MCDALayout;
function setSphereZoom(value){
 const min=pageLayout.mobile ? .65 : .75;
 sphereZoom=Math.max(min,Math.min(1.45,value));
 wake();
}
const gestureFresh=()=>gestureEnabled||performance.now()<gestureUntil;
const remote={active:false,lastAt:0,lastAttitude:null,deviceYaw:0,devicePitch:0,deviceRoll:0,calibrating:false};
function shortestAngle(value){return ((value+180)%360+360)%360-180;}
function setRemoteBaseline(attitude){remote.deviceYaw=attitude.r||0;remote.devicePitch=attitude.p;remote.deviceRoll=attitude.r||0;}
function remoteAngularSpeed(offset){const degrees=Math.abs(offset),speed=degrees<10?0:degrees<20?10:degrees<=30?30:70;return Math.sign(offset)*speed*Math.PI/180;}
window.addEventListener('drc:sphere-attitude',e=>{const attitude=e.detail||{};if(mode==='intro'||!Number.isFinite(attitude.y)||!Number.isFinite(attitude.p))return;if(!remote.active||!remote.lastAttitude)setRemoteBaseline(attitude);remote.active=true;remote.lastAt=performance.now();remote.lastAttitude={y:attitude.y,p:attitude.p,r:attitude.r||0};});
window.addEventListener('drc:sphere-calibrate',e=>{const attitude=e.detail||remote.lastAttitude;if(!attitude||!Number.isFinite(attitude.y)||!Number.isFinite(attitude.p))return;setRemoteBaseline(attitude);remote.active=true;remote.lastAt=performance.now();if(!remote.lastAttitude)remote.lastAttitude={y:attitude.y,p:attitude.p,r:attitude.r||0};});
window.addEventListener('drc:sphere-calibration-state',e=>{remote.calibrating=Boolean(e.detail?.active);});
// Each asset has one tile, shared by the sphere and its category.
const items=[];
for(let index=0; index<Math.max(...Object.values(data).map(group=>group.length)); index++){
 for(const [type,group] of Object.entries(data)){
  if(group[index])items.push({...group[index],type,layoutIndex:index,layoutCount:group.length});
 }
}
let introIndex=0;
for(const item of items)item.introRank=item.type!=='documents'&&introIndex<12?introIndex++:-1;
const n=items.length;
let pointerX=0,pointerY=0,parallaxX=0,parallaxY=0,scroll=0,scrollTarget=0,scrollX=0,scrollXTarget=0,clock=0;
items.forEach((item,i)=>{const k=i,total=n;const jitter=Math.sin(i*73.13+4.7);const y=Math.max(-.98,Math.min(.98,1-2*(k+.5)/total+jitter*.023)),r=Math.sqrt(1-y*y),a=k*Math.PI*(3-Math.sqrt(5))+Math.sin(i*17.7)*.14;const radius=1+Math.sin(i*31.1)*.035;item.point=[Math.cos(a)*r*radius,y*radius,Math.sin(a)*r*radius];const b=document.createElement('button');b.style.visibility='hidden';b.style.width='200px';b.style.height=(200*(item.type==='images'?.9:1.3))+'px';b.style.transformOrigin='0 0';b.style.transform='translate3d(-9999px,-9999px,0) scale(.001)';item.sized=true;b.draggable=false;b.className='tile '+(item.type==='books'?'book':item.type==='documents'?'paper':'');if(item.type==='documents'){if(i%3!==0)b.classList.add('paper-stack');if(i%4===0){const clip=document.createElement('span');clip.className='paperclip';clip.setAttribute('aria-hidden','true');b.append(clip);}}b.setAttribute('aria-label',labels[item.type]+'：'+item.title);if(item.placeholder){b.className+=' placeholder';b.disabled=true;b.setAttribute('aria-hidden','true');}const img=new Image();if (item.image) {
 img.fetchPriority = item.introRank >= 0 ? 'high' : 'low';
 img.src = item.shelfCover ? '../library/assets/books/thumbs/'+item.shelfCover.file+'.webp' : thumbnail(item.image);
 if (item.introRank >= 0) introImages.push(img.decode().catch(() => {}));
}
img.alt=item.title;img.draggable=false;img.decoding='async';appendCover(b,item,img);if(item.type==='books'&&!item.shelfCover){const pts=[...(item.imageClip||'').matchAll(/([\d.]+)%\s+([\d.]+)%/g)].map(p=>[+p[1],+p[2]]);const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);const lo=pts.length?Math.min(...ys):0,hi=pts.length?Math.max(...ys):100,cx=pts.length?(Math.min(...xs)+Math.max(...xs))/2:50;img.style.height=10000/(hi-lo)+'%';img.style.transform=`translate(-${cx}%,-${(lo+hi)/2}%)`;img.style.clipPath=item.imageClip||'none';}b.addEventListener('click',event=>{if((moved&&event.detail>0)||mode==='intro'||item.placeholder)return;if(mode==='sphere')openCategory(item.type,item);else if(mode==='category'&&mix>.98)showDetail(item,b,event);});item.hovered=false;item.hoverScale=1;b.addEventListener('pointerenter',()=>{item.hovered=true;});b.addEventListener('pointerleave',()=>{item.hovered=false;$('#hoverLabel').textContent='';});b.addEventListener('focus',()=>{item.focused=true;});b.addEventListener('blur',()=>{item.focused=false;});field.append(b);item.el=b;});
function ease(t){return t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;}function clamp(t){return Math.max(0,Math.min(1,t));}function lerp(a,b,t){return a+(b-a)*t;}
// Sample the whole repeating surface. Screen-space distances include the wrap seam.
const scatterLayouts=new Map();
function scatterLayout(type,w,h){
 const cached=scatterLayouts.get(type);
 if(cached&&cached.w===w&&cached.h===h)return cached;
 const count=data[type].length,aspect=type==='images'?.9:1.3;
 const size=Math.min(w*(w<650?.25:.14),h*(type==='documents'?.19:.245));
 const extent=size*1.12*1.1;
 const width=w+extent+48;
 const height=Math.max(h+extent*aspect+48,count*size*size*aspect*2.7/width);
 let seed=type.charCodeAt(0)*193+count;
 function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
 const points=[];
 for(let i=0;i<count;i++){
  const tileSize=size*(.72+random()*.4);
  let best,score=-1;
  for(let trial=0;trial<64;trial++){
   const x=i?(random()-.5)*width:0,y=i?(random()-.5)*height:0;
   let clearance=Infinity;
   for(const other of points){
    const dx=Math.abs(x-other.x),dy=Math.abs(y-other.y),gap=(tileSize+other.size)*.55;
    const freeX=Math.min(dx,width-dx)-gap,freeY=Math.min(dy,height-dy)-gap*aspect;
    const distance=Math.max(freeX,freeY)<0?Math.max(freeX,freeY):Math.hypot(Math.max(0,freeX),Math.max(0,freeY));
    clearance=Math.min(clearance,distance);
   }
   if(clearance>score||!best){best={x,y,size:tileSize};score=clearance;}
   if(i===0)break;
  }
  points.push(best);
 }
 const layout={w,h,width,height,points};
 scatterLayouts.set(type,layout);
 return layout;
}
function openCategory(type,clicked){if(dialog.open)dialog.close();if(mode==='category'&&type===selected)return;if(clicked){const occupant=items.find(x=>x.type===type&&x.layoutIndex===0);if(occupant){const slot=clicked.layoutIndex;clicked.layoutIndex=occupant.layoutIndex;occupant.layoutIndex=slot;}}entryFocus=clicked?.render?{x:clicked.render.x,y:clicked.render.y}:{x:space.clientWidth/2,y:space.clientHeight/2};items.forEach(item=>{item.flightOrigin=item.render?{...item.render}:null;});selected=type;mode='category';from=mix;to=1;transition=performance.now();scroll=scrollTarget=scrollX=scrollXTarget=0;space.scrollTop=0;back.hidden=false;$('#category').hidden=false;$('#categoryName').textContent=labels[type];$('#count').textContent=String(data[type].length).padStart(2,'0')+' 件资料';hint.textContent='点击资料查看详情';$('#hoverLabel').textContent='';}
function returnSphere(){if(dialog.open)dialog.close();if(mode!=='category')return;for(const item of items)item.returnOrigin=item.render;mode='sphere';from=mix;to=0;transition=performance.now();space.classList.remove('browsing');space.scrollTop=0;back.hidden=true;$('#category').hidden=true;hint.textContent='拖动旋转 · 点击资料进入分类';$('#hoverLabel').textContent='';}
back.addEventListener('click',returnSphere);
window.addEventListener('drc:select-category',e=>{if(mode==='intro')mode='sphere';if(e.detail==='video'){showDetail({type:'images',title:'影像资料',category:'暂无影像资料',image:'',overview:{paragraphs:['影像资料尚未收录。']}},document.querySelector('#space'));return;}openCategory(e.detail);});
window.addEventListener('drc:portal-leave',()=>{portalLeaving=true;});
window.addEventListener('drc:portal-reset',()=>{portalLeaving=false;returnSphere();transition=0;mix=0;});

const detailScroll = document.querySelector('#detail .detail-scroll');
let fadeOut=null,fadeIn=null,pendingDetail=null;
function fadeCurrentDetail(){
 if(fadeOut)return;
 const finish=()=>{
  fadeOut?.cancel();fadeOut=null;
  const next=pendingDetail;pendingDetail=null;
  if(!dialog.open)return;
  if(next){
   renderDetail(...next);
   if(!reduced)fadeIn=dialog.animate([{opacity:0},{opacity:1}],{duration:240,easing:'ease-out'});
  }else dialog.close();
 };
 const opacity=getComputedStyle(dialog).opacity;
 fadeIn?.cancel();fadeIn=null;
 if(reduced){finish();return;}
 fadeOut=dialog.animate([{opacity},{opacity:0}],{duration:180,easing:'ease-out',fill:'forwards'});
 fadeOut.onfinish=finish;
}
function closeDetail(){
 pendingDetail=null;
 if(dialog.open){
  dialog.classList.add('is-closing');
  field.classList.toggle('pointer-detail-closing',dialog._pointerOpened);
  fadeCurrentDetail();
 }
}
function showDetail(item,button,event){
 dialog.classList.remove('is-closing');
 field.classList.remove('pointer-detail-closing');
 if(dialog.open){
  pendingDetail=[item,button,event];
  fadeCurrentDetail();
  return;
 }
 fadeOut?.cancel();fadeOut=null;pendingDetail=null;
 renderDetail(item,button,event);
}
function renderDetail(item,button,event){
const media=$('#detailMedia');media.replaceChildren();const img=new Image();img.draggable=false;img.src=item.shelfCover?'../library/assets/books/thumbs/'+item.shelfCover.file+'.webp':item.originalImage||item.image;img.alt=item.title;if(item.type==='books'&&!item.shelfCover&&item.imageClip)img.style.clipPath=item.imageClip;appendCover(media,item,img);$('#detailTitle').textContent=item.title;$('#detailType').textContent=labels[item.type]+' / '+item.category;const copy=$('#detailCopy');copy.replaceChildren();if(item.overview){if(item.overview.authors){const p=document.createElement('p');p.textContent=item.overview.authors+(item.overview.publisher?' · '+item.overview.publisher:'');copy.append(p);}for(const text of item.overview.paragraphs||[]){const p=document.createElement('p');p.textContent=text;copy.append(p);}}else{const p=document.createElement('p');p.textContent=item.category;copy.append(p);}$('#original').href=item.originalImage||item.image;if(!dialog.open)dialog.show();detailScroll.scrollTop=detailScroll.scrollLeft=0;dialog._pointerOpened=!!event?.detail;dialog._origin=button;const px=event?.clientX??space.clientWidth*.45,py=event?.clientY??space.clientHeight*.45;requestAnimationFrame(()=>{const width=dialog.offsetWidth||450,height=dialog.offsetHeight||200;dialog.style.left=Math.max(12,Math.min(px+20,space.clientWidth-width-12))+'px';dialog.style.top=Math.max(12,Math.min(py-20,space.clientHeight-height-12))+'px';dialog.style.right='auto';dialog.style.bottom='auto';});}
$('#close').onclick=closeDetail;dialog.addEventListener('close',()=>{if(dialog.open)return;
 // A non-modal dialog may restore focus to the first cover even after switching books.
 if(dialog._pointerOpened){
  const focused=document.activeElement;
  if(field.contains(focused)&&focused.matches('.tile'))focused.blur();
 }else dialog._origin?.focus({preventScroll:true});
 field.classList.remove('pointer-detail-closing');});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&dialog.open){closeDetail();return;}if(e.key==='Escape'&&!dialog.open&&mode==='category')returnSphere();if(mode!=='intro'&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();yaw+=(e.key==='ArrowLeft'?-.12:e.key==='ArrowRight'?.12:0);pitch+=(e.key==='ArrowUp'?-.1:e.key==='ArrowDown'?.1:0);}});
function remotePanSpeed(offset){const degrees=Math.abs(offset),speed=degrees<10?0:degrees<20?180:degrees<=40?450:900;return Math.sign(offset)*speed;}
document.addEventListener('click',event=>{
 if(!dialog.open||dialog.contains(event.target))return;
 // Tiles switch the current card; the video entry opens its own card.
 if(event.target.closest('.tile, [data-category="video"]'))return;
 closeDetail();
});
let remoteContext='';
function updateRemoteContext(){const context=dialog.open?'detail':mode;if(remoteContext===context)return;remoteContext=context;if(remote.lastAttitude)setRemoteBaseline(remote.lastAttitude);}
window.addEventListener('drc:sphere-device-button',()=>{if(mode==='sphere'&&!dialog.open)window.dispatchEvent(new Event('drc:sphere-calibrate-request'));});
window.addEventListener('drc:sphere-disconnected',()=>{remote.active=false;remote.lastAttitude=null;});
window.addEventListener('pointermove',e=>{
 if(e.pointerType==='touch')return;
 pointerX=(e.clientX/space.clientWidth-.5)*2;
 pointerY=(e.clientY/space.clientHeight-.5)*2;
});
document.documentElement.addEventListener('pointerleave',()=>{pointerX=pointerY=0;});
space.addEventListener('wheel',e=>{if(mode==='category'){e.preventDefault();const unit=e.deltaMode===1?16:e.deltaMode===2?space.clientHeight:1;
 scrollTarget-=e.deltaY*unit;scrollXTarget-=e.deltaX*unit;}},{passive:false});
field.addEventListener('dragstart',e=>e.preventDefault());

const touches=new Map();
let pinch=null;
function separation(){
 const [a,b]=touches.values();
 return Math.max(12,Math.hypot(a.x-b.x,a.y-b.y));
}
function startDrag(id,x,y){
 drag={x,y,startX:x,startY:y,id};
 space.classList.add('dragging');
}
space.addEventListener('pointerdown',e=>{
 if(e.button!==0||mode==='intro'||(!e.isPrimary&&!touches.size))return;
 // A wide tablet can use desktop navigation and still send real touch contacts.
 if(e.pointerType==='touch'&&mode==='sphere'&&!dialog.open){
  touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(touches.size>1){
   // Keep ordinary taps on their tiles. Once pinching, neither finger may open a tile.
   moved=true;
   for(const id of touches.keys())space.setPointerCapture(id);
   if(touches.size===2)pinch={distance:separation(),zoom:sphereZoom};
   return;
  }
 }
 if(!e.isPrimary)return;
 moved=false;
 if(dialog.open){
  if(e.target.closest('.tile'))return;
  closeDetail();
  space.setPointerCapture(e.pointerId);
 }

 startDrag(e.pointerId,e.clientX,e.clientY);
});
window.addEventListener('pointermove',e=>{
 const touch=touches.get(e.pointerId);
 if(touch){
  touch.x=e.clientX;touch.y=e.clientY;
  if(pinch){
   if(touches.size===2&&mode==='sphere'&&!dialog.open){
    // Perspective already magnifies nearby tiles faster than the sphere as a whole.
    setSphereZoom(pinch.zoom*Math.pow(separation()/pinch.distance,.65));
   }
   return;
  }
 }
 if(!drag||drag.id!==e.pointerId)return;
 const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
 if(Math.hypot(e.clientX-drag.startX,e.clientY-drag.startY)>4)moved=true;
 if(mode==='category'){
  scrollXTarget+=dx;scrollTarget+=dy;
 }else{
  yaw+=dx*.005;pitch=Math.max(-1,Math.min(1,pitch-dy*.004));
 }
 drag.x=e.clientX;drag.y=e.clientY;
});
function endDrag(){
 touches.clear();pinch=null;drag=null;space.classList.remove('dragging');
}
function releasePointer(e){
 if(touches.delete(e.pointerId)&&touches.size){
  // Rebase on the remaining contacts, even when the primary finger lifted first.
  if(touches.size===1){
   pinch=null;
   const [[id,p]]=touches;
   startDrag(id,p.x,p.y);
  }else if(touches.size===2)pinch={distance:separation(),zoom:sphereZoom};
  return;
 }
 if(drag?.id===e.pointerId)endDrag();
}
window.addEventListener('pointerup',releasePointer);
window.addEventListener('pointercancel',releasePointer);
window.addEventListener('blur',endDrag);
pageLayout.addEventListener('change',endDrag);
const groups=Object.fromEntries(Object.keys(data).map(type=>[type,items.filter(item=>item.type===type)]));
const portal=$('#archiveNext'),ax=Math.sin(40*Math.PI/180),ay=Math.cos(40*Math.PI/180);
function tiltPoint(q,ct,st){
 const dot=ax*q[0]+ay*q[1];
 return [q[0]*ct+ay*q[2]*st+ax*dot*(1-ct),q[1]*ct-ax*q[2]*st+ay*dot*(1-ct),q[2]*ct+(ax*q[1]-ay*q[0])*st];
}
items.forEach((item,i)=>{
 item.restPoint=tiltPoint(item.point,Math.cos(Math.PI*4/3),Math.sin(Math.PI*4/3));
 item.worldScale=.23*.7*(.91+.16*(.5+.5*Math.sin(i*19.1)));
});
const wrap=value=>value-Math.floor(value+.5);
function drawTile(item,sx,sy,size,opacity,depth,w,h,dt,intro,burst){
 item.render={x:sx,y:sy,size,opacity,depth};
 const edge=clamp(Math.min(sx/(w*.14),(w-sx)/(w*.14),sy/(h*.16),(h-sy)/(h*.16)));
 opacity*=lerp(1,.90+.10*ease(edge),intro?burst:1);
 const hover=item.gestureFocused?1.12:mode==='category'&&mix>.995&&!drag&&(item.hovered||item.focused)?1.10:1;
 item.hoverScale+=(hover-item.hoverScale)*(reduced?1:1-Math.exp(-dt/90));
 if(Math.abs(hover-item.hoverScale)>1e-6)settling=true;
 size*=item.hoverScale;
 const b=item.el,bh=size*(item.type==='images'?.9:1.3);
 const visible=opacity>.01&&sx+size/2>0&&sx-size/2<w&&sy+bh/2>0&&sy-bh/2<h;
 const interactive=visible&&!intro&&!item.placeholder&&(mix<=.3||item.type===selected);
 if(item.visible!==visible){b.style.visibility=visible?'visible':'hidden';item.visible=visible;}
 if(item.interactive!==interactive){b.tabIndex=interactive?0:-1;b.style.pointerEvents=interactive?'':'none';item.interactive=interactive;}
 if(opacity>.01){
  b.style.transform='translate('+(sx-size/2)+'px,'+(sy-bh/2)+'px) scale('+(size/200)+')';
  if(item.opacity!==opacity){b.style.opacity=opacity;item.opacity=opacity;}
 }
 item.depthKey=Math.round((10000-depth)*1000);
}
function updateOrder(batch){
 // Stable sort preserves DOM order at equal depth, including the opening stack.
 const ordered=batch.filter(item=>item.visible).sort((a,b)=>a.depthKey-b.depthKey);
 ordered.forEach((item,rank)=>{
  if(item.rank!==rank){item.el.style.zIndex=String(rank);item.rank=rank;}
 });
}
let stableType=null,stableWidth=0,stableHeight=0,queued=false,settling=false,parked=false;
let frameVisible = true, searchOpen = false;
window.addEventListener('message', event => {
 if (event.source !== parent || event.data?.type !== 'drc:sphere-visible') return;
 frameVisible = event.data.visible;
 if (frameVisible) wake();
});
window.addEventListener('drc:sphere-search', event => {
 searchOpen = event.detail;
 if (!searchOpen) wake();
});
function wake(){
 if(frameVisible&&!searchOpen&&!queued&&ready&&!document.hidden&&!portalLeaving){if(parked){last=performance.now();parked=false;}queued=true;requestAnimationFrame(frame);}
}
for(const event of ['pointermove','pointerdown','pointerup','pointercancel','pointerover','pointerout','focusin','focusout','click','keydown','wheel','resize','blur','drc:sphere-attitude','drc:sphere-calibrate','drc:sphere-calibration-state','drc:sphere-disconnected','drc:select-category','drc:portal-reset']){
 window.addEventListener(event,wake,{passive:true});
}
document.addEventListener('visibilitychange',wake);
dialog.addEventListener('close',wake);
function frame(now){
 queued=false;
 if (!frameVisible || searchOpen) { parked=true; return; }
 if(!ready||document.hidden||portalLeaving)return;
 settling=false;
if(!start)start=now;const dt=Math.min(40,now-(last||now));last=now;updateRemoteContext();const w=space.clientWidth,h=space.clientHeight,M=Math.min(w,h),camEnd=cameraDistance(w),R=M*.72,f=M*1.065,introTime=(now-start)*6.05/introDurationMs;
const remoteFresh=remote.active&&now-remote.lastAt<=500;if(remote.active&&!remoteFresh){remote.active=false;remote.lastAttitude=null;}if(!reduced&&!dialog.open&&!drag&&!gestureFresh())clock+=dt;
const smooth=1-Math.exp(-dt/180);
if(!gestureEnabled){parallaxX+=(pointerX-parallaxX)*smooth;parallaxY+=(pointerY-parallaxY)*smooth;}
const panFollow=1-Math.exp(-dt/panSmoothingMs);
scroll+=(scrollTarget-scroll)*panFollow;scrollX+=(scrollXTarget-scrollX)*panFollow;
if(mode==='intro'&&(introTime>=6.05||reduced))mode='sphere';if(remoteFresh&&!gestureFresh()&&!remote.calibrating&&!drag&&!dialog.open&&mode==='sphere'&&remote.lastAttitude){yaw+=remoteAngularSpeed(shortestAngle(remote.lastAttitude.r-remote.deviceYaw))*dt/1000;pitch+=remoteAngularSpeed(shortestAngle(remote.lastAttitude.p-remote.devicePitch))*dt/1000;}if(!drag&&!reduced&&!dialog.open&&!transition&&(mode==='sphere'||mode==='intro')&&!remoteFresh&&!remote.calibrating&&!gestureFresh())yaw+=dt*.000025*ease(clamp((introTime-5.5)/.55));
if(remoteFresh&&!gestureFresh()&&!remote.calibrating&&!drag&&dialog.open&&remote.lastAttitude){const xSpeed=remotePanSpeed(shortestAngle(remote.lastAttitude.r-remote.deviceYaw)),ySpeed=remotePanSpeed(shortestAngle(remote.lastAttitude.p-remote.devicePitch));if(detailScroll.scrollWidth>detailScroll.clientWidth)detailScroll.scrollLeft+=xSpeed*dt/1000;detailScroll.scrollTop+=ySpeed*dt/1000;}
if(transition){const t=clamp((now-transition)/(reduced?1:categoryTransitionMs));mix=lerp(from,to,ease(t));if(t===1)transition=0;}
const hidePortal=mode!=='category'||selected!=='books'||mix<.995;
if(portal&&portal.hidden!==hidePortal)portal.hidden=hidePortal;
const stable=mode==='category'&&mix===1&&!transition;
const fast=stable&&stableType===selected&&stableWidth===w&&stableHeight===h;
stableType=stable?selected:null;stableWidth=w;stableHeight=h;
const batch=fast?groups[selected]:items;
if(fast){
 const layout=scatterLayout(selected,w,h);
 for(const item of batch){
  const pt=layout.points[item.layoutIndex],u=wrap((pt.x+scrollX)/layout.width+clock/1000*.009);
  const x=w/2+u*layout.width-parallaxX*12;
  const y=h/2+wrap((pt.y+scroll)/layout.height+clock/1000*.0025)*layout.height-parallaxY*9;
  const depth=R*(1.6+.20*Math.pow(u*2,2)+.06*Math.sin(item.layoutIndex*2.3));
  drawTile(item,x,y,pt.size,1,depth,w,h,dt,false,1);
 }
}else{
const intro=mode==='intro',burst=intro?ease(clamp((introTime-1.3)/1.15)):1;
// Camera retreat and centre-axis rotation happen together during sphere formation.
const travel=intro?ease(clamp((introTime-2.75)/3.3)):1;
const returning=mode==='sphere'&&transition&&from>0;
const cameraZ=intro?R*lerp(1.85,camEnd,travel):camEnd*R*(returning?1:1-mix)/(mode==='sphere'?sphereZoom:1);
// 240 degrees around an axis tilted 40 degrees through the sphere centre.
const turn=(reduced?1:ease(clamp((introTime-2.35)/3.7)))*Math.PI*4/3;
const ct=Math.cos(turn),st=Math.sin(turn);
const viewPitch=pitch;const cy=Math.cos(yaw),sn=Math.sin(yaw),cp=Math.cos(viewPitch),sp=Math.sin(viewPitch);
items.forEach(item=>{const p=turn===Math.PI*4/3?item.restPoint:tiltPoint(item.point,ct,st);let x=(p[0]*cy+p[2]*sn)*R,z=(-p[0]*sn+p[2]*cy)*R,y=p[1]*R;const yy=y*cp-z*sp;z=y*sp+z*cp;y=yy;
// V2 camera approach to stable, staggered positions on a broad curved surface.
const slot=item.layoutIndex;
let gx=0,gy=0,depth=0,point;
if(!intro&&mix>0){
const layout=scatterLayout(item.type,w,h);point=layout.points[slot];
const u=wrap((point.x+scrollX)/layout.width+clock/1000*.009);
gx=u*layout.width;gy=wrap((point.y+scroll)/layout.height+clock/1000*.0025)*layout.height;
depth=R*(1.6+.20*Math.pow(u*2,2)+.06*Math.sin(slot*2.3));
}
if(!returning&&!intro&&mix>0){x=lerp(x,gx*depth/f,mix);y=lerp(y,gy*depth/f,mix);z=lerp(z,-depth,mix);}
const distance=cameraZ-z,near=R*.055,projection=f/Math.max(near,distance);
let sx=w/2+x*projection,sy=h/2+y*projection;
// Constant world sizes after the opening burst; perspective alone changes their apparent size.
const worldSize=M*item.worldScale;let size=(point?lerp(worldSize,point.size*depth/f,mix):worldSize)*projection,opacity=clamp((distance-near)/(R*.12));
const active=item.type===selected;
if(intro){const rank=item.introRank,reveal=rank<0?ease(clamp((introTime-1.6)/.6)):ease(clamp((introTime-rank*.125)/.15));const stackSize=M*.19,stackX=w/2+Math.sin(Math.max(0,rank)*2.3)*7,stackY=h/2+Math.cos(Math.max(0,rank)*2.3)*5;
// The burst establishes the shell once; it never becomes a flat gallery.
sx=lerp(stackX,sx,burst);sy=lerp(stackY,sy,burst);size=lerp(stackSize*(.7+.3*reveal),size,burst);opacity=reveal*lerp(rank>=0?1:0,opacity,burst);
}
const strength=.65+Math.min(2,projection)*.35;sx-=parallaxX*12*strength;sy-=parallaxY*9*strength;
// A single rotating zoom carries the sphere into the collection.
// Existing selected items remain in the flow; only other types move out of view.
if(returning&&item.returnOrigin){
 // Blend from the last displayed collection frame into the live, draggable sphere.
 const origin=item.returnOrigin,remaining=mix/from;
 sx=lerp(sx,origin.x,remaining);sy=lerp(sy,origin.y,remaining);
 size=lerp(size,origin.size,remaining);opacity=lerp(opacity,origin.opacity,remaining);
}else if(!intro&&mix>0){
 const origin=item.flightOrigin||{x:w/2,y:h/2,size:M*.1,opacity:1};
 const targetX=w/2+gx-parallaxX*12,targetY=h/2+gy-parallaxY*9;
 const targetSize=point.size;
 const angle=mix*.72,c=Math.cos(angle),s=Math.sin(angle);
 const dx=origin.x-entryFocus.x,dy=origin.y-entryFocus.y;
 const pivotX=lerp(entryFocus.x,w/2,mix),pivotY=lerp(entryFocus.y,h/2,mix);
 if(!active){
  sx=pivotX+(dx*c-dy*s)*(1+mix);sy=pivotY+(dx*s+dy*c)*(1+mix);
  size=origin.size;opacity=origin.opacity*(1-ease(clamp(mix*2)));
 }else{
  const zoom=1+mix*1.7,settle=ease(mix);
  const orbitX=pivotX+(dx*c-dy*s)*zoom,orbitY=pivotY+(dx*s+dy*c)*zoom;
  sx=lerp(orbitX,targetX,settle);sy=lerp(orbitY,targetY,settle);
  size=origin.size*Math.pow(targetSize/Math.max(1,origin.size),mix);opacity=1;
 }
}
drawTile(item,sx,sy,size,opacity,intro&&burst===0?R*(3.2-item.introRank*.006):distance,w,h,dt,intro,burst);
});
}
updateOrder(batch);
const parallaxPending=gestureEnabled?0:Math.abs(pointerX-parallaxX)+Math.abs(pointerY-parallaxY);
const smoothing=parallaxPending+Math.abs(scroll-scrollTarget)+Math.abs(scrollX-scrollXTarget);
if((!gestureEnabled&&!reduced&&!dialog.open&&!drag)||mode==='intro'||transition||(!reduced&&introTime<6.05)||(!gestureEnabled&&remoteFresh)||settling||smoothing>1e-5)wake();
else parked=true;
}

// Narrow input adapter shared by Leap and future accessibility controls.
const normalizedAngle=value=>Math.atan2(Math.sin(value),Math.cos(value));
const gestureReady=()=>ready&&mode!=='intro'&&!transition&&!searchOpen&&frameVisible&&!portalLeaving&&!document.hidden&&!remote.calibrating&&!drag;
function gestureFocus(id){
 for(let i=0;i<items.length;i++){
  const item=items[i],focused=i===id;
  if(Boolean(item.gestureFocused)!==focused){item.gestureFocused=focused;item.el.classList.toggle('leap-focused',focused);}
 }
 wake();
}
window.DRCSphere=Object.freeze({
 getState(){return{mode:dialog.open?'detail':mode,category:selected,ready:gestureReady(),transitioning:Boolean(transition),yaw,pitch,zoom:sphereZoom,scrollX,scrollY:scroll,searchOpen,visible:frameVisible&&!portalLeaving};},
 setHandPresent(present){const now=performance.now(),previous=gestureUntil>now;gestureUntil=present?now+350:0;if(!gestureEnabled||previous!==Boolean(present))wake();},
 setGestureEnabled(enabled){enabled=Boolean(enabled);if(enabled===gestureEnabled)return;if(enabled)parallaxX=parallaxY=0;gestureEnabled=enabled;if(!enabled)gestureUntil=0;wake();},
 viewport(){const rect=space.getBoundingClientRect();return{left:rect.left,top:rect.top,width:rect.width,height:rect.height};},
 freezePan(){if(scrollXTarget===scrollX&&scrollTarget===scroll)return;scrollXTarget=scrollX;scrollTarget=scroll;wake();},
 targets(){
  if(!gestureReady()||dialog.open)return[];
  const camera=Math.min(space.clientWidth,space.clientHeight)*.72*cameraDistance(space.clientWidth)/sphereZoom;
  return items.flatMap((item,id)=>item.visible&&item.interactive&&!item.placeholder&&item.render?[{id,title:item.title,type:item.type,x:item.render.x,y:item.render.y,size:item.render.size,opacity:item.render.opacity,rank:item.rank||0,front:mode==='category'||item.render.depth<camera}]:[]);
 },
 focus:gestureFocus,
 rotate(dx,dy){if(!gestureReady()||mode!=='sphere'||dialog.open||![dx,dy].every(Number.isFinite))return false;yaw=normalizedAngle(yaw+Math.max(-.18,Math.min(.18,dx)));pitch=normalizedAngle(pitch+Math.max(-.18,Math.min(.18,dy)));wake();return true;},
 pan(dx,dy){
  if(!gestureReady()||![dx,dy].every(Number.isFinite))return false;
  dx=Math.max(-160,Math.min(160,dx));dy=Math.max(-160,Math.min(160,dy));
  if(dialog.open){detailScroll.scrollLeft-=dx;detailScroll.scrollTop-=dy;}
  else if(mode==='category'){scrollXTarget+=dx;scrollTarget+=dy;}
  else return false;
  wake();return true;
 },
 zoom(factor){if(!gestureReady()||mode!=='sphere'||dialog.open||!Number.isFinite(factor)||factor<=0)return false;setSphereZoom(sphereZoom*factor);return true;},
 confirm(id){
  if(!gestureReady()||dialog.open)return false;
  const item=Number.isInteger(id)?items[id]:null;
  if(!item||!item.visible||!item.interactive||item.placeholder)return false;
  if(mode==='sphere')openCategory(item.type,item);
  else if(mode==='category'){scrollXTarget=scrollX;scrollTarget=scroll;showDetail(item,item.el);}
  else return false;
  gestureFocus(null);wake();return true;
 },
 openDetail(id){if(!gestureReady()||mode!=='sphere'||dialog.open)return false;const item=Number.isInteger(id)?items[id]:null;if(!item||!item.visible||!item.interactive||item.placeholder)return false;showDetail(item,item.el);gestureFocus(null);wake();return true;},
 back(){if(!gestureReady())return false;gestureFocus(null);if(dialog.open)closeDetail();else if(mode==='category')returnSphere();else return false;wake();return true;},
 reset(){if(!gestureReady())return false;if(dialog.open)closeDetail();if(mode==='category')returnSphere();yaw=-.8;pitch=-.1;sphereZoom=1;gestureFocus(null);wake();return true;}
});


Promise.all(introImages).then(()=>{ready=true;wake();});
if(new URLSearchParams(location.search).get('device')==='1'){const deviceScript=document.createElement('script');deviceScript.src='remote-control.js';document.head.append(deviceScript);}
})();
