(()=>{'use strict';
const $=s=>document.querySelector(s),reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const approachDuration = 1150;
const exitScale = approachDuration / 480;
let active=null,leavingFade=null;window.addEventListener('pageshow',()=>{leavingFade?.cancel();leavingFade=null;});const mobile=()=>!!window.ArchiveBookRenderer;const books={minsheng:{id:'minsheng',title:'共和国100个经典民生设计',code:'12',target:mobile()?'minsheng/mobile.html':'minsheng/index.html',content:()=>window.MINSHENG_READER_CONTENT},hongqi:{id:'hongqi',title:'红旗',code:'11',target:'hongqi-revised/index.html',content:()=>window.HONGQI_READER_CONTENT},wendao:{id:'wendao',title:'问道',code:'01',target:'wendao/index.html',content:()=>window.WENDAO_READER_CONTENT}};const data=()=>active.config.content();
function script(src){return new Promise((resolve,reject)=>{const tag=document.createElement('script');tag.src=src;tag.onload=resolve;tag.onerror=()=>reject(new Error('阅读素材未能载入'));document.head.append(tag);});}
const scripts = new Map();
function loadOnce(src) {
 if (!scripts.has(src)) {
  scripts.set(src, script(src).catch(error => { scripts.delete(src); throw error; }));
 }
 return scripts.get(src);
}
function prepare(id) {
 const files = [id+'-pages.js', 'paper-lite.js', 'reader-model.js?v=lighting36'];
 // Local file URLs need an embedded cover for WebGL. Online, reuse the detail image.
 if (location.protocol === 'file:') files.push(id+'-cover.js');
 return Promise.all(files.map(file => loadOnce('hongqi-reader/'+file)));
}
function insetPage(source,page){if(page.kind==='note')return source;try{const probe=document.createElement('canvas');probe.width=6;probe.height=1;const pc=probe.getContext('2d',{willReadFrequently:true}),spots=[[.01,.01],[.99,.01],[.01,.99],[.99,.99],[.5,.01],[.5,.99]];spots.forEach(([u,v],i)=>pc.drawImage(source,Math.round((source.width-1)*u),Math.round((source.height-1)*v),1,1,i,0,1,1));const pixels=pc.getImageData(0,0,6,1).data,channels=[0,1,2].map(k=>Array.from({length:6},(_,i)=>pixels[i*4+k]).sort((a,b)=>a-b)[3]);if(Math.min(...channels)<210||Math.max(...channels)-Math.min(...channels)>24)return source;const output=document.createElement('canvas');output.width=Math.round(source.width/.92);output.height=Math.round(source.height/.92);const ctx=output.getContext('2d');ctx.fillStyle='rgb('+channels.join(',')+')';ctx.fillRect(0,0,output.width,output.height);ctx.drawImage(source,Math.round((output.width-source.width)/2),Math.round((output.height-source.height)/2));output._readerMargin=.04;return output;}catch{return source;}}
function minshengNote(){const canvas=document.createElement('canvas');canvas.width=1244;canvas.height=1800;const c=canvas.getContext('2d');c.fillStyle='#f6f1e7';c.fillRect(0,0,1244,1800);c.fillStyle='#ac252d';c.font='25px Arial';c.fillText('DESIGN FOR EVERYDAY LIFE / 阅读导引',120,170);c.font='55px "Microsoft YaHei"';c.fillText('共和国100个',120,440);c.fillText('经典民生设计',120,525);c.fillStyle='#665145';c.font='30px "Microsoft YaHei"';['林晶晶 著 · 江苏凤凰美术出版社','原书目录：全书100个案例，四个历史阶段。','正文：第一章，原书001—088页。','17个案例，保留原始图文及页码。','右下角进入目录与交互阅读。'].forEach((t,i)=>c.fillText(t,120,690+i*105));c.font='23px "Microsoft YaHei"';c.fillText('本页为本站阅读导引；内页保留所提供文件的原貌。',120,1630);return canvas.toDataURL('image/jpeg',.93);}
function note(page){if(page.group==='minsheng-note')return minshengNote();if(page.group==='wendao-note')return wendaoNote(page);const canvas=document.createElement('canvas');canvas.width=1244;canvas.height=1800;const ctx=canvas.getContext('2d');ctx.fillStyle='#f6f1e7';ctx.fillRect(0,0,1244,1800);ctx.fillStyle='#a25c48';ctx.font='25px Arial';ctx.fillText('H O N G Q I  /  '+(page.id==='reading-note'?'阅读导引':'资料索引'),130,170);ctx.fillStyle='#6a2c28';ctx.font='76px "Microsoft YaHei"';ctx.fillText('红旗',130,460);ctx.fillStyle='#665145';ctx.font='36px "Microsoft YaHei"';ctx.fillText('一部轿车的设计使命',130,550);ctx.font='26px "Microsoft YaHei"';ctx.fillText('林晶晶 著 · 江苏凤凰美术出版社',130,623);ctx.strokeStyle='#cbb9a4';ctx.beginPath();ctx.moveTo(130,737);ctx.lineTo(1114,737);ctx.stroke();ctx.font='30px "Microsoft YaHei"';const lines=page.id==='reading-note'?['从设计与研发出发，进入红旗轿车的设计故事。','本次节选保留原书图文及页码。','第二章 · 发轫　039—054','第三章 · 演进　131—145','另附资料 · 红旗设计图　01—03']:['本次节选阅读到此结束。','第二章第一节　16 页','第三章第一节　15 页','另附红旗设计图　3 页'];lines.forEach((line,i)=>ctx.fillText(line,130,855+i*106));ctx.font='22px "Microsoft YaHei"';ctx.fillStyle='#a38d7b';ctx.fillText('本页为节选阅读导引',130,1675);return canvas.toDataURL('image/jpeg',.93);}
function wendaoNote(page){const canvas=document.createElement('canvas');canvas.width=1244;canvas.height=1800;const ctx=canvas.getContext('2d');ctx.fillStyle='#f6f1e7';ctx.fillRect(0,0,1244,1800);ctx.fillStyle='#864b38';ctx.font='25px Arial';ctx.fillText('WENDAO / PDF 节选阅读',130,170);ctx.font='66px "Microsoft YaHei"';ctx.fillText('问道中国自主设计',130,440);ctx.fillStyle='#665145';ctx.font='32px "Microsoft YaHei"';const lines=page.id==='wendao-reading-note'?['手艺与协作','本次收录所提供 PDF 的全部 10 页。','原书页码：119—128','保留原始图文和页码，按顺序翻阅。','右下角可进入问道交互阅读。']:['节选阅读结束','本次收录原书 119—128 页。','可返回书籍介绍，或进入问道交互阅读。'];lines.forEach((line,i)=>ctx.fillText(line,130,600+i*110));return canvas.toDataURL('image/jpeg',.93);}
const images = new Map();
function pageImage(page) {
 if (images.has(page.id)) return images.get(page.id);
 const job = (async () => {
  if (page.imageScript) await loadOnce(page.imageScript);
  const image = new Image();
  const url = page.kind === 'note' ? note(page) : page.image ||
    window.hongqiPageImages?.[page.id] || window.minshengImages?.[page.id] ||
    window.wendaoPageImages?.[page.originalPage];
  if (!url) throw new Error('缺少内页 ' + page.id);
  await new Promise((resolve,reject) => {
   image.onload = resolve;
   image.onerror = reject;
   image.src = url;
  });
  await image.decode?.().catch(() => {});
  return insetPage(image,page);
 })().catch(error => {
  images.delete(page.id);
  if (page.imageScript) scripts.delete(page.imageScript);
  throw error;
 });
 images.set(page.id,job);
 return job;
}
function animate(ms, update, easing='smooth') {
 const session = active;
 return new Promise((resolve,reject) => {
  let start;
  async function tick(now) {
   if (active !== session) return resolve();
   start ??= now;
   const t = Math.min(1,(now-start)/(reduced()?1:ms));
   const progress = easing==='page' ? t*t*t*(10+t*(-15+6*t)) : t*t*(3-2*t);
   try {
    await update(progress);
    if (t < 1) requestAnimationFrame(tick);
    else resolve();
   } catch (error) {
    reject(error);
   }
  }
  requestAnimationFrame(tick);
 });
}
function formatPage(page){if(page.group==='minsheng-directory')return page.title;return page.kind==='note'?page.title:page.group==='drawings'?'设计图 '+page.originalPage:'原书 '+String(page.originalPage).padStart(3,'0');}
async function mount(model){if(active)return;const config=books[current.split('?')[0].split('/')[1]];if(!config)return;const canvas=model.querySelector('canvas'),rect=model.getBoundingClientRect(),book=doc(config.id);const holder=model.parentNode,next=model.nextSibling,originalStyle=model.getAttribute('style'),angle=Number(canvas.dataset.angle||'-.43'),tilt=Number(canvas.dataset.tilt||'.06');
const legacyPointers={};try{canvas.onpointercancel?.();}catch{}for(const key of ['onpointerdown','onpointermove','onpointerup','onpointercancel']){legacyPointers[key]=canvas[key];canvas[key]=null;}
const overlay=document.createElement('section');overlay.id='hongqi-reader-overlay';
overlay.style.setProperty('--detail-shadow',getComputedStyle(model).filter);
overlay.setAttribute('role','region');overlay.setAttribute('aria-label',config.title+'翻书阅读');
// Retain the native book colours when opening the reader in dark mode.
overlay.style.setProperty('--hk-bg',book.bg);
overlay.style.setProperty('--hk-ink',book.ink);
overlay.innerHTML='<div class="hk-topline"><button type="button" data-hk-close>← 返回书籍介绍</button><span>11 / DESIGN LITERATURE</span></div><div class="hk-reader-title" hidden><button type="button" data-hk-zoom>放大阅读 ↗</button></div><div class="hk-model-stage"></div><button class="hk-page hk-prev" aria-label="上一页" hidden><svg viewBox="0 0 24 32" aria-hidden="true"><path d="M7 3 20 16 7 29 2 24 10 16 2 8Z" fill="currentColor"/></svg></button><button class="hk-page hk-next" aria-label="下一页" hidden><svg viewBox="0 0 24 32" aria-hidden="true"><path d="M7 3 20 16 7 29 2 24 10 16 2 8Z" fill="currentColor"/></svg></button><p class="hk-reader-hint" role="status">正在准备原书内页</p><div class="hk-reader-footer" hidden><nav class="hk-chapter-links" aria-label="阅读章节"></nav><p class="hk-page-source"></p><div class="hk-reader-bottom"><span class="hk-spread-count"></span><button type="button" data-hk-fold>合上书籍</button></div></div><a class="hk-interactive-link" href="hongqi-revised/index.html" hidden>进入红旗交互阅读 ↗</a><dialog class="hk-zoom"><button class="hk-zoom-close" aria-label="关闭放大阅读">×</button><div class="hk-zoom-pages"></div></dialog>';
if (mobile()) {
  // Keep the zoom control in the same row as Back, clear of the chapter and page controls.
  overlay.querySelector('.hk-topline').append(overlay.querySelector('.hk-reader-title'));
}
window.MCDATheme?.mount(overlay.querySelector('.hk-topline'));
overlay.querySelector('.hk-topline span').textContent=config.code+' / DESIGN LITERATURE';const interactive=overlay.querySelector('.hk-interactive-link');interactive.href=config.target;interactive.textContent='进入'+(config.id==='minsheng'?'民生设计':config.title)+'交互阅读 ↗';if(config.id==='wendao'){let leaving=false;interactive.onclick=async event=>{event.preventDefault();if(leaving)return;leaving=true;if(!reduced()&&document.body.animate){leavingFade=document.body.animate([{opacity:1},{opacity:0}],{duration:320,easing:'ease-in-out',fill:'forwards'});await leavingFade.finished.catch(()=>{});}location.href=config.target;};}document.body.append(overlay);const stage=overlay.querySelector('.hk-model-stage');stage.append(model);model.classList.add('hk-original-model');Object.assign(model.style,{position:'fixed',left:rect.left+'px',top:rect.top+'px',width:rect.width+'px',height:rect.height+'px',margin:0,aspectRatio:'auto'});const scroll=window.scrollY;document.body.classList.add('hk-reader-active');
const canvasOriginalStyle=canvas.getAttribute('style');
if (!reduced()) {
 overlay.animate([{backgroundColor:'transparent'},{backgroundColor:getComputedStyle(overlay).backgroundColor}],
                 {duration:approachDuration*.45,easing:'ease-in-out'});
}
active={readerLight:0,origin:rect,legacyPointers,canvasOriginalStyle,config,overlay,model,canvas,book,holder,next,originalStyle,angle,tilt,scroll,open:0,state:'preparing',spread:0,busy:true,turn:null,left:null,right:null,focusHeight:readingHeight(book),ratio:rect.width/rect.height};const session=active;canvas._bookSession=session;
overlay.querySelector('[data-hk-close]').onclick=returnToDetail;overlay.querySelector('.hk-prev').onclick=()=>move(-1);overlay.querySelector('.hk-next').onclick=()=>move(1);overlay.querySelector('[data-hk-fold]').onclick=closeBook;overlay.querySelector('[data-hk-zoom]').onclick=zoom;overlay.querySelector('.hk-zoom-close').onclick=()=>overlay.querySelector('.hk-zoom').close();
try{await prepare(config.id);if(!active||active.overlay!==overlay)return;const [left,right]=await Promise.all(data().pages.slice(0,2).map(pageImage));if(!active||active.overlay!==overlay)return;Object.assign(active,{left,right,spreads:data().pages.length/2});for(const chapter of data().chapters){const button=document.createElement('button');button.textContent=chapter.title+'　'+chapter.range.replace('原书 ','');button.onclick=()=>goTo(chapter.spread);button.dataset.chapter=chapter.id;overlay.querySelector('.hk-chapter-links').append(button);}
if(config.id==='minsheng'){const catalog=document.createElement('button');catalog.textContent='全书目录';catalog.onclick=()=>{location.href=(mobile()?'minsheng/mobile.html':'minsheng/index.html')+'#directory';};overlay.querySelector('.hk-chapter-links').append(catalog);}active.footerHeight=footerHeight(active);active.focusHeight=readingHeight(book,active.footerHeight);await window.warmBookReaderR12?.(canvas,book,active,{width:Math.max(rect.width,active.focusHeight*active.ratio*2),height:Math.max(rect.height,active.focusHeight)});if(active!==session)return;await draw();if(active!==session)return;active.state='approaching';const h=active.focusHeight,w=h*active.ratio,target={left:(innerWidth-w)/2,top:readingTop(h,active.footerHeight),width:w,height:h};await animate(approachDuration,t=>{const a=session;if(active!==a)return;a.readerLight=t;for(const name of ['left','top','width','height'])model.style[name]=(rect[name]+(target[name]-rect[name])*t)+'px';canvas.dataset.angle=String(angle*(1-t));canvas.dataset.tilt=String(tilt+(-.12-tilt)*t);return draw();});if(active!==session)return;active.state='focused';active.busy=false;overlay.querySelector('.hk-reader-hint').textContent='再次点击书本，翻开阅读';model.focus({preventScroll:true});preload(0);
}catch(error){if(active===session){session.busy=false;overlay.querySelector('.hk-reader-hint').textContent='内页未能载入，请返回后重试';}console.error(error);}}
function footerHeight(a){const el=a.overlay.querySelector('.hk-reader-footer'),hidden=el.hidden,visibility=el.style.visibility;el.style.visibility='hidden';el.hidden=false;const height=el.getBoundingClientRect().height;el.hidden=hidden;el.style.visibility=visibility;return height>30&&height<200?height:88;}
function footerBottom(){return innerWidth<=700?65:16;}
function readingHeight(book,footer=88){const size=bookModelSize12(book),flatRatio=size.width/size.height;const before=Math.min(innerHeight*.62,innerWidth*.78/(flatRatio*2))*1.06;return Math.min(before*4/3,innerWidth*.88/(flatRatio*2)*1.06,Math.max(120,innerHeight-64-footerBottom()-footer-40));}
function readingTop(height,footer=88){return (64+innerHeight-footerBottom()-footer-40-height)/2;}
function dimensions(a){const height=a.focusHeight,width=height*a.ratio*(1+a.open);Object.assign(a.model.style,{left:(innerWidth-width)/2+'px',top:readingTop(height,a.footerHeight)+'px',width:width+'px',height:height+'px'});}
function draw(){const a=active;if(!a||!window.drawHongqiReader)return Promise.resolve();a.drawWidth=parseFloat(a.model.style.width);a.drawHeight=parseFloat(a.model.style.height);return Promise.resolve(drawHongqiReader(a.canvas,a.book,a));}

function readingUI(on){const a=active;if(!a)return;for(const sel of ['.hk-reader-title','.hk-reader-footer','.hk-page','.hk-interactive-link'])a.overlay.querySelectorAll(sel).forEach(el=>el.hidden=!on);a.overlay.querySelector('.hk-reader-hint').hidden=on;a.overlay.classList.toggle('is-reading',on);updateInfo();}
function updateInfo(){const a=active;if(!a?.spreads)return;const pages=data().pages.slice(a.spread*2,a.spread*2+2);a.overlay.querySelector('.hk-page-source').textContent=pages.map(formatPage).join(' / ');a.overlay.querySelector('.hk-spread-count').textContent=String(a.spread+1).padStart(2,'0')+' / '+String(a.spreads).padStart(2,'0');a.overlay.querySelector('.hk-next').disabled=a.spread===a.spreads-1;a.overlay.querySelector('.hk-prev').setAttribute('aria-label',a.spread?'上一页':'合上书籍');a.overlay.querySelectorAll('[data-chapter]').forEach(button=>button.classList.toggle('selected',pages.some(p=>p.group===button.dataset.chapter)));}
async function preload(index) {
 const session = active;
 const nearby = data().pages.slice(Math.max(0,index*2-2),index*2+4);
 const keep = new Set(nearby.map(page => page.id));
 const loaded = await Promise.all(nearby.map(page => pageImage(page).catch(() => null)));
 if (active !== session || session.spread !== index) return;
 if (!session.busy) window.warmBookTexturesR13?.(session.canvas,loaded.filter(Boolean));
 for (const key of images.keys()) {
  if (images.size <= 12) break;
  if (!keep.has(key)) images.delete(key);
 }
}
async function openBook(){const a=active;if(!a||a.busy||a.state!=='focused')return;a.busy=true;a.state='opening';a.overlay.querySelector('.hk-reader-hint').textContent='正在翻开封面';await animate(1500,t=>{if(active!==a)return;a.open=t;a.canvas.dataset.tilt=String(-.12+.06*t-.10*Math.sin(Math.PI*t));dimensions(a);return draw();});if(active!==a)return;a.state='reading';a.busy=false;readingUI(true);}
async function closeBook(){const a=active;if(!a||a.busy)return;if(a.spread!==0)await goTo(0);if(active!==a)return;a.busy=true;a.state='closing';readingUI(false);a.overlay.querySelector('.hk-reader-hint').textContent='正在合上书籍';await animate(1200,t=>{if(active!==a)return;a.open=1-t;a.canvas.dataset.tilt=String(-.12+.06*(1-t)-.10*Math.sin(Math.PI*t));dimensions(a);return draw();});if(active!==a)return;a.state='focused';a.busy=false;a.overlay.querySelector('.hk-reader-hint').textContent='再次点击书本，翻开阅读';}
function showPageError(session) {
 const label = session.overlay.querySelector('.hk-page-source');
 label.textContent = '页面加载失败，请重新翻页';
}
async function move(direction){const a=active;if(!a||a.busy||a.state!=='reading')return;if(a.spread===0&&direction<0){await closeBook();return;}await goTo(a.spread+direction);}
async function goTo(target){const a=active;if(!a||a.busy||a.state!=='reading'||target<0||target>=a.spreads||target===a.spread)return;a.busy=true;try{const pages=data().pages;const [left,right]=await Promise.all(pages.slice(target*2,target*2+2).map(pageImage));if(active!==a)return;window.warmBookTexturesR13?.(a.canvas,[left,right]);const forward=target>a.spread;a.turn={direction:forward?1:-1,target,progress:forward?0:1,front:forward?a.right:right,back:forward?left:a.left};if(forward)a.right=right;else a.left=left;await animate(1000,t=>{if(active!==a)return;a.turn.progress=forward?t:1-t;return draw();},'page');if(active!==a)return;Object.assign(a,{left,right,turn:null,spread:target});await draw();updateInfo();preload(target);}catch(error){if(active===a)showPageError(a);}finally{if(active===a)a.busy=false;}}
async function zoom() {
 const session = active;
 if (!session || session.state !== 'reading' || session.busy) return;
 const dialog = session.overlay.querySelector('.hk-zoom');
 const pages = dialog.querySelector('.hk-zoom-pages');
 const paper = await window.loadBookPaperR11();
 if (active !== session || dialog.open || session.busy) return;
 const spread = data().pages.slice(session.spread*2,session.spread*2+2);
 // Draw from the two decoded pages. Avoid encoding and decoding another pair of PNGs.
 for (const [index,source] of [session.left,session.right].entries()) {
  const surface = document.createElement('canvas');
  surface.width = source.width;
  surface.height = source.height;
  const ctx = surface.getContext('2d');
  ctx.drawImage(source,0,0);
  ctx.globalCompositeOperation = 'multiply';
  ctx.globalAlpha = .5;
  ctx.drawImage(paper,0,0,surface.width,surface.height);
  surface.setAttribute('role','img');
  surface.setAttribute('aria-label',formatPage(spread[index]));
  pages.append(surface);
 }
 dialog.addEventListener('close', () => pages.replaceChildren(), {once:true});
 dialog.showModal();
}

async function returnToDetail() {
 if (!active || active.state === 'returning') return;
 if (reduced()) return unmount();

 // Invalidate pending page loads and animation callbacks without releasing the WebGL surface.
 const session = {...active, state:'returning', busy:true};
 active = session;
 pointer = null;
 const {model, canvas, overlay, origin} = session;
 const startLight = session.readerLight;
 const startBackground = getComputedStyle(overlay).backgroundColor;
 for (const animation of overlay.getAnimations()) animation.cancel();
 overlay.style.backgroundColor = startBackground;
 canvas._bookSession = session;
 // Keep the overlay as a click shield until the detail model is restored.
 for (const control of overlay.children) {
  control.inert = true;
  if (!control.matches('.hk-model-stage') && !control.hidden) {
   control.animate([{opacity:getComputedStyle(control).opacity},{opacity:0}],
                   {duration:Math.round(180 * exitScale),fill:'forwards'});
  }
 }
 try {
  if (canvas.dataset.readerReady === 'r12') {
   const start = model.getBoundingClientRect();
   const angle = Number(canvas.dataset.angle);
   const tilt = Number(canvas.dataset.tilt);
   const open = session.open;
   const turn = session.turn;
   const progress = turn?.progress;
   const duration = open > 0 ? Math.round(760 * exitScale) : approachDuration;
   await animate(duration, t => {
    // Settle a partially turned leaf before folding the cover, without fetching page one.
    if (turn && session.turn) {
     const end = progress < .5 ? 0 : 1;
     turn.progress = progress + (end-progress)*Math.min(1,t/.18);
     if (t >= .18) {
      if (end === 0) session.right = turn.front;
      else session.left = turn.back;
      session.turn = null;
     }
    }
    const offset = turn ? .18 : 0;
    const fold = Math.max(0,Math.min(1,(t-offset)/(.72-offset)));
    session.open = open * (1-fold);
    const travel = open > 0 ? Math.max(0,(t-.28)/.72) : t;
    const height = start.height + (origin.height-start.height)*travel;
    const width = (start.width/(1+open)*(1-travel) + origin.width*travel)*(1+session.open);
    const center = start.left+start.width/2;
    model.style.width = width+'px';
    model.style.height = height+'px';
    model.style.left = (center+(origin.left+origin.width/2-center)*travel-width/2)+'px';
    model.style.top = (start.top+(origin.top-start.top)*travel)+'px';
    canvas.dataset.angle = String(angle+(session.angle-angle)*travel);
    canvas.dataset.tilt = String(tilt+(session.tilt-tilt)*travel);
    const tint = Math.min(1,(1-t)/.45)*100;
    session.readerLight = startLight*(1-travel);
    overlay.style.backgroundColor = 'color-mix(in srgb, '+startBackground+' '+tint+'%, transparent)';
    return draw();
   });
  } else {
   await overlay.animate([{opacity:1},{opacity:0}],{duration:220,fill:'forwards'}).finished;
  }
 } finally {
  if (active === session) unmount();
 }
}

function unmount(){const a=active;if(!a)return;active=null;pointer=null;delete a.canvas._bookSession;delete a.canvas.dataset.readerReady;Object.assign(a.canvas,a.legacyPointers);const dialog=a.overlay.querySelector('.hk-zoom');if(dialog.open)dialog.close();a.model.classList.remove('hk-original-model');if(a.canvasOriginalStyle===null)a.canvas.removeAttribute('style');else a.canvas.setAttribute('style',a.canvasOriginalStyle);if(a.originalStyle===null)a.model.removeAttribute('style');else a.model.setAttribute('style',a.originalStyle);a.canvas.dataset.angle=String(a.angle);a.canvas.dataset.tilt=String(a.tilt);if(a.next?.parentNode===a.holder)a.holder.insertBefore(a.model,a.next);else a.holder.append(a.model);a.overlay.remove();document.body.classList.remove('hk-reader-active');window.disposeBookReaderR10?.(a.canvas);mesh8(a.canvas,a.book);a.model.focus({preventScroll:true});}
// 手机端直接调用 ArchiveBookReader.mount，只有桌面端需要绑定详情页。
if (!mobile()) libraryRuntime.onBind(function bindReaderEntry() {
 const id=current.split('?')[0].split('/')[1];if(!current.startsWith('detail/')||!books[id])return;const model=$('#app .detail-object7 .model8');if(!model)return;model.setAttribute('role','button');model.setAttribute('tabindex','0');model.setAttribute('aria-label','靠近并翻开'+books[id].title+'书籍');model.style.cursor='pointer';model.addEventListener('pointerenter',()=>prepare(id).catch(()=>{}));model.addEventListener('focus',()=>prepare(id).catch(()=>{}));model.addEventListener('click',()=>{if(active){if(active.state==='focused')openBook();}else mount(model);});model.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();if(active)openBook();else mount(model);}});
});
let pointer=null;
document.addEventListener('pointerdown',event=>{const a=active;if(!a||a.busy||event.button!==0||!event.target.closest('.hk-original-model'))return;if(mobile()&&a.state==='focused'){pointer={a,x:event.clientX,y:event.clientY,focused:true,moved:false};try{a.model.setPointerCapture(event.pointerId);}catch{}return;}if(a.state!=='reading')return;pointer={a,x:event.clientX,y:event.clientY,latest:event.clientX,direction:event.clientX>=innerWidth/2?1:-1,moved:false,ready:null};try{a.model.setPointerCapture(event.pointerId);}catch{}});
document.addEventListener('pointermove',event=>{const g=pointer;if(!g||active!==g.a)return;if(g.focused){if(Math.hypot(event.clientX-g.x,event.clientY-g.y)>=7)g.moved=true;return;}g.latest=event.clientX;if(Math.hypot(event.clientX-g.x,event.clientY-g.y)<7&&!g.moved)return;if(!g.moved){g.moved=true;const a=g.a,target=a.spread+g.direction;if(target<0||target>=a.spreads){g.invalid=true;return;}a.busy=true;g.oldLeft=a.left;g.oldRight=a.right;g.target=target;g.ready=Promise.all(data().pages.slice(target*2,target*2+2).map(pageImage)).then(([left,right])=>{if(active!==a||pointer!==g)return;g.left=left;g.right=right;window.warmBookTexturesR13?.(a.canvas,[left,right]);a.turn={direction:g.direction,target,front:g.direction===1?a.right:right,back:g.direction===1?left:a.left,progress:g.direction===1?0:1};if(g.direction===1)a.right=right;else a.left=left;updateDrag(g);}).catch(()=>{if(active===a){a.busy=false;pointer=null;showPageError(a);}});}updateDrag(g);});
function updateDrag(g){const a=g.a;if(!a.turn)return;const amount=Math.max(0,Math.min(1,(g.x-g.latest)*g.direction/Math.max(1,a.model.getBoundingClientRect().width*.65)));g.amount=amount;a.turn.progress=g.direction===1?amount:1-amount;draw();}
async function releasePointer(event,cancel=false){const g=pointer;if(!g)return;try{if(g.a.model.hasPointerCapture(event.pointerId))g.a.model.releasePointerCapture(event.pointerId);}catch{}if(g.focused){if(Math.hypot(event.clientX-g.x,event.clientY-g.y)>=7)g.moved=true;pointer=null;if(!g.moved&&!cancel)await openBook();return;}if(g.ready)await g.ready;if(pointer!==g||active!==g.a)return;pointer=null;const a=g.a;if(!g.moved){if(!cancel)move(g.direction);return;}if(g.invalid)return;if(!a.turn){a.busy=false;return;}const commit=!cancel&&(g.amount||0)>.18,from=a.turn.progress,to=commit?(g.direction===1?1:0):(g.direction===1?0:1);await animate(500,t=>{if(active!==a)return;a.turn.progress=from+(to-from)*t;return draw();},'page');if(active!==a)return;Object.assign(a,{left:commit?g.left:g.oldLeft,right:commit?g.right:g.oldRight,turn:null,spread:commit?g.target:a.spread});await draw();a.busy=false;updateInfo();preload(a.spread);}
document.addEventListener('pointerup',event=>releasePointer(event));document.addEventListener('pointercancel',event=>releasePointer(event,true));
document.addEventListener('keydown',event=>{if(!active||event.target.closest('dialog')||event.ctrlKey||event.metaKey)return;if(event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();returnToDetail();}else if(active.state==='reading'&&['ArrowLeft','ArrowRight'].includes(event.key)){event.preventDefault();event.stopImmediatePropagation();move(event.key==='ArrowRight'?1:-1);}},{capture:true});
window.ArchiveBookReader={
 mount(model){
  if(active){
   if(active.state==='focused')return openBook();
  }else return mount(model);
 },
 prepare
};
window.addEventListener('hashchange',()=>{if(active)unmount();});window.addEventListener('resize',()=>{if(active&&!active.busy){active.footerHeight=footerHeight(active);active.focusHeight=readingHeight(active.book,active.footerHeight);delete active.canvas._bookFixedSize;dimensions(active);draw();}});
})();
