const archiveNavigation = (()=>{'use strict';const icons={"images":"<svg viewBox=\"0 0 32 32\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><rect x=\"5\" y=\"5\" width=\"22\" height=\"22\" rx=\"4\"/><circle cx=\"12\" cy=\"12\" r=\"1\"/><path d=\"M9 23c4-9 9-4 14-11\"/></svg>","books":"<svg viewBox=\"0 0 32 32\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><rect x=\"6\" y=\"8\" width=\"21\" height=\"21\" rx=\"2\"/><path d=\"M6 8V4h18v4M11 14h11M11 19h7\"/></svg>","documents":"<svg viewBox=\"0 0 32 32\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M7 5h13l6 7v15H7zM12 14h8M12 19h8\"/></svg>","video":"<svg viewBox=\"0 0 32 32\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><rect x=\"5\" y=\"6\" width=\"18\" height=\"18\" rx=\"2\"/><path d=\"M23 12l6-4v14l-6-4M10 29l4-5 4 5M9 20h9\"/></svg>","collection":"<svg viewBox=\"0 0 32 32\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M5 5h8v8H5zM19 5h8v8h-8zM5 19h8v8H5zM19 19h8v8h-8z\"/></svg>","search":"<svg viewBox=\"0 0 32 32\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><circle cx=\"14\" cy=\"14\" r=\"10\"/><path d=\"M21 21l8 8\"/></svg>","planet":"<svg viewBox=\"0 0 32 32\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><circle cx=\"16\" cy=\"16\" r=\"10\"/><ellipse cx=\"16\" cy=\"16\" rx=\"17\" ry=\"4.5\" transform=\"rotate(-35 16 16)\"/></svg>","arrange":"<svg viewBox=\"0 0 32 32\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M5 5h8v8H5zM19 5h8v8h-8zM5 20h8M5 26h8M19 19h8v8h-8z\"/></svg>","shelf":"<svg viewBox=\"0 0 32 32\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><rect x=\"4\" y=\"4\" width=\"5\" height=\"24\" rx=\"1\"/><rect x=\"12\" y=\"4\" width=\"5\" height=\"24\" rx=\"1\"/><path d=\"M20 5l4-1 7 23-5 1z\"/></svg>","timeline":"<svg viewBox=\"0 0 32 32\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M5 11V5h6M21 5h6v6M5 21v6h6M21 27h6v-6\"/><circle cx=\"16\" cy=\"16\" r=\"1\"/></svg>","grid":"<svg viewBox=\"0 0 32 32\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M6 6h1M15 6h1M24 6h1M6 15h1M15 15h1M24 15h1M6 24h1M15 24h1M24 24h1\" stroke-width=\"3\"/></svg>","list":"<svg viewBox=\"0 0 32 32\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M10 6h18M10 16h18M10 26h18M4 6h1M4 16h1M4 26h1\"/></svg>"},isLibrary=!!document.querySelector('.site-header');const button=(id,label)=>'<button type="button" data-action="'+id+'" aria-label="'+label+'">'+icons[id]+'<span class="nav-label">'+label+'</span></button>';const categories=()=>'<div class="category-strip">'+[['books','书籍'],['images','图片'],['documents','文献'],['video','视频']].map(([id,label],i)=>'<button type="button" data-category="'+id+'" style="--i:'+i+'" aria-label="'+label+'">'+icons[id]+'<span class="nav-label">'+label+'</span></button>').join('')+'</div>';const right=()=>'<nav class="drc-navigation '+(isLibrary?'':'invert-ui')+'" aria-label="资料导航">'+categories()+button('collection','集合')+button('search','搜索')+button('planet','球形空间')+'</nav>';const layouts=()=>'<div class="layout-picker" aria-label="排列方式">'+button('arrange','排列方式')+'<div class="layout-options">'+[['shelf','书架'],['timeline','时间序列'],['grid','图像书库'],['list','书目列表']].map(([id,label])=>button(id,label)).join('')+'<a href="#shelf" aria-label="阅览台" title="阅览台">'+icons.books+'</a></div></div>';

function installSearchExit(dialog, shelf) {
 if (!shelf) {
   const notifySphere = () => window.dispatchEvent(new CustomEvent('drc:sphere-search', {detail:dialog.open}));
   new MutationObserver(notifySphere).observe(dialog, {attributes:true, attributeFilter:['open']});
 }
 const dismiss = () => {
   if (!dialog.open || dialog.hasAttribute('data-search-closing')) return;
   const close = () => HTMLDialogElement.prototype.close.call(dialog);
   if (matchMedia('(prefers-reduced-motion: reduce)').matches) { close(); return; }
   // Start the exit at the displayed pose, even if the entrance is still running.
   const style = getComputedStyle(dialog);
   const start = {opacity:style.opacity, transform:style.transform};
   if (shelf) {
     const backdropOpacity = getComputedStyle(dialog, '::backdrop').opacity;
     dialog.style.setProperty('--search-backdrop-opacity', backdropOpacity);
   }
   dialog.setAttribute('data-search-closing', '');
   const end = {opacity:0, transform:shelf ? 'translateX(35px)' : 'scale(.97)'};
   const exit = dialog.animate([start, end], {
     duration:shelf ? 500 : 220, easing:'ease-in-out', fill:'both'
   });
   dialog.addEventListener('close', () => exit.cancel(), {once:true});
   exit.finished.then(() => { if (dialog.open) close(); }, () => {});
 };
 dialog.addEventListener('close', () => dialog.removeAttribute('data-search-closing'));
 dialog.addEventListener('cancel', event => { event.preventDefault(); dismiss(); });
 dialog.addEventListener('keydown', event => {
   if (event.key !== 'Escape') return;
   event.preventDefault();
   event.stopPropagation();
   dismiss();
 });
 return dismiss;
}
let dismissSearch;
if(isLibrary){
  dismissSearch=installSearchExit(document.querySelector('#search-dialog'),true);
  // A wide touch screen uses the desktop toolbar but cannot rely on hover.
  function setPickerOpen(picker, open) {
    picker.classList.toggle('tap-open', open);
    picker.querySelector('[data-action="arrange"]').setAttribute('aria-expanded', String(open));
  }
  document.addEventListener('pointerdown', event => {
    const picker = document.querySelector('.layout-picker.tap-open');
    if (picker && !picker.contains(event.target)) setPickerOpen(picker, false);
  });
let introductionObserver=null,returnToSphere=false,introductionTrigger=null;
let centerVisit=history.state?.centerVisit || null;
window.addEventListener('popstate', () => {
 const previous = centerVisit;
 if (history.state?.centerVisit) centerVisit = history.state.centerVisit;
 // Opening the same book behind the dialog creates two entries with the same hash.
 if (previous && !history.state?.centerVisit && previous.origin === previous.target) {
   centerVisit = null;
   openCenterIntroduction(previous.fromSphere);
 }
});
window.openCenterIntroduction=function(fromSphere=false){
 returnToSphere=fromSphere;introductionTrigger=document.activeElement;
 let panel=document.querySelector('#center-introduction');
 if(!panel){panel=document.createElement('dialog');panel.id='center-introduction';panel.setAttribute('aria-label','关于文献中心');panel.innerHTML='<button class="introduction-close" type="button" aria-label="关闭介绍">×</button><div class="introduction-scroll">'+introductionMarkup()+document.querySelector('footer').innerHTML+'</div>';document.body.append(panel);
 window.MCDATheme?.mount(panel);
 // Only converging edges need extra room, up to the shorter spine's top.
 let previousSpine;
 const spines = panel.querySelectorAll('.sculpture-book7');
 // Spread the existing 560 ms entrance stagger across the final shelf order.
 for (const [index, spine] of spines.entries()) {
   spine.style.setProperty('--delay', (560 * index / Math.max(1, spines.length - 1)) + 'ms');
   const angle = parseFloat(spine.style.getPropertyValue('--tilt')) * .45;
   const height = parseFloat(spine.style.getPropertyValue('--height'));
   const slope = Math.tan(angle * Math.PI / 180);
   spine.style.setProperty('--lean', angle + 'deg');
   if (previousSpine) {
     const overlap = Math.min(previousSpine.height, height) * (previousSpine.slope - slope);
     spine.style.setProperty('--spine-clearance', Math.max(0, overlap) + 'cqh');
   }
   previousSpine = {height, slope};
 }
 const dismiss = async () => {
   if (panel.hasAttribute('data-closing')) return;
   panel.setAttribute('data-closing', '');
   introductionObserver?.disconnect();
   const sphereOrigin = returnToSphere;
   const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
   if (!reducedMotion) {
     // Reverse the entrance stagger separately in the text column and the shelf.
     const entrance = panel.getAnimations({subtree:true});
     entrance.forEach(animation => animation.pause());
     const moving = [...panel.querySelectorAll('.visible7')].map(item => {
       const style = getComputedStyle(item);
       return {item, transform:style.transform, opacity:Number(style.opacity),
               delay:parseFloat(style.getPropertyValue('--delay')) || 0};
     }).filter(item => item.opacity > 0);
     const exits = [];
     let lastStart = 0;
     for (const group of [panel.querySelector('.center-copy7'), panel.querySelector('.spine-sculpture7')]) {
       const items = moving.filter(({item}) => group?.contains(item));
       const lastDelay = Math.max(0, ...items.map(({delay}) => delay));
       for (const {item, transform, opacity, delay} of items) {
         const stagger = (lastDelay-delay)*.75;
         lastStart = Math.max(lastStart, stagger);
         exits.push(item.animate([{transform, opacity}, {transform:'translateY(28px)', opacity:0}], {
           duration:320, delay:stagger, easing:'cubic-bezier(.45,0,.8,.6)', fill:'forwards'
         }));
       }
     }
     const fadeStart = exits.length ? lastStart+40 : 0;
     const fadeDuration = sphereOrigin ? 500 : 320;
     panel.addEventListener('close', () => exits.forEach(animation => animation.cancel()), {once:true});
     await new Promise(resolve => setTimeout(resolve, fadeStart));
     if (!panel.open) return;
     if (!sphereOrigin) {
       const fade = panel.animate([{opacity:getComputedStyle(panel).opacity},
                                   {opacity:0}],
                                  {duration:fadeDuration,easing:'ease-in-out',fill:'forwards'});
       panel.addEventListener('close', () => fade.cancel(), {once:true});
       await fade.finished.catch(() => {});
     }
   }
   if (!panel.open) return;
   if (sphereOrigin) parent.postMessage({type:'drc:open-sphere'}, '*');
   else panel.close();
 };
 panel.querySelector('.introduction-close').onclick=dismiss;
 // Repeated native close requests can become non-cancelable. Own Escape
 // while this modal is on top so its frame stays visible until handoff.
 window.addEventListener('keydown', event => {
   if (event.key !== 'Escape' || !panel.open || document.activeElement?.closest('dialog[open]') !== panel && document.querySelectorAll('dialog:modal').length > 1) return;
   event.preventDefault();
   event.stopImmediatePropagation();
   dismiss();
 }, true);
 panel.addEventListener('cancel',e=>{e.preventDefault();dismiss();});
 panel.addEventListener('close', () => {
   if (panel.open) return;
   panel.removeAttribute('data-closing');
   introductionObserver?.disconnect();
   // A native close in the dedicated frame must also reveal the sphere.
   if (returnToSphere && document.documentElement.classList.contains('introduction-only')) {
     parent.postMessage({type:'drc:open-sphere'}, '*');
   }
   returnToSphere = false;
   introductionTrigger?.focus();
 });
 panel.addEventListener('click', event => {
   const book = event.target.closest('.sculpture-book7');
   if (panel.hasAttribute('data-closing')) { event.preventDefault(); return; }
   if (!book || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
   event.preventDefault();
   const origin = current;
   const target = book.hash.slice(1);
   centerVisit = {origin, target, fromSphere:returnToSphere};
   document.documentElement.classList.remove('introduction-only');
   history.pushState({centerVisit}, '', book.hash);
   current = target;
   render7();
   scrollTo(0, 0);
   panel.close();
 });}
 if(panel.open)return;panel.querySelector('.introduction-scroll').scrollTop=0;
 panel.querySelectorAll('.reveal7').forEach(el=>el.classList.remove('visible7'));panel.showModal();
 introductionObserver?.disconnect();introductionObserver=new IntersectionObserver(entries=>entries.forEach(e=>{if(e.isIntersecting){e.target.classList.add('visible7');introductionObserver.unobserve(e.target);}}),{root:panel.querySelector('.introduction-scroll'),threshold:.12});
 panel.querySelectorAll('.reveal7').forEach(el=>introductionObserver.observe(el));
};
libraryRuntime.onBind(function bindNavigation() {
 if (centerVisit && history.state?.centerVisit && current === centerVisit.target) {
   document.documentElement.classList.remove('introduction-only');
   document.querySelector('#center-introduction[open]')?.close();
 }
 if (centerVisit && current === centerVisit.target) {
   const back = document.querySelector('.detail-top7 a[href="#home"]');
   if (back) {
     back.href = '#' + centerVisit.origin;
     back.textContent = '← 返回关于文献中心';
     back.onclick = event => { event.preventDefault(); history.back(); };
   }
 } else if (centerVisit) {
   const visit = centerVisit;
   centerVisit = null;
   if (current === visit.origin) {
     document.documentElement.classList.toggle('introduction-only', visit.fromSphere);
     openCenterIntroduction(visit.fromSphere);
   }
 }
 const navigation=document.querySelector('.site-header > .drc-navigation');
 if(navigation){
   document.body.append(navigation);
   window.MCDATheme?.mount(navigation);
   // The two expanded menus would compete for the same space on a narrow desktop.
   const picker=document.querySelector('.layout-picker');
   const makeRoom=()=>{
     if(innerWidth>1120||!navigation.classList.contains('collection-open'))return;
     navigation.classList.remove('collection-open');
     navigation.querySelector('[data-action="collection"]').setAttribute('aria-expanded','false');
   };
   picker?.addEventListener('pointerenter',makeRoom);
   picker?.addEventListener('focusin',makeRoom);
   picker?.querySelector('[data-action="arrange"]').addEventListener('click', event => {
     if (event.pointerType === 'touch' || !matchMedia('(hover: hover)').matches) {
       setPickerOpen(picker, !picker.classList.contains('tap-open'));
     }
   });
 }
 document.body.classList.toggle('shelf-home-only',current==='home');
 const mode=current==='home'?'shelf':libraryMode7;
 document.querySelectorAll('.layout-picker [data-action]').forEach(b=>b.classList.toggle('selected',b.dataset.action===mode));
}, () => document.querySelector('body > .drc-navigation')?.remove());
window.addEventListener('message',e=>{if(e.source!==parent)return;if(e.data?.type==='drc:introduction-hidden'){returnToSphere=false;document.querySelector('#center-introduction')?.close();return;}if(e.data?.type!=='drc:route')return;if(e.data.about){openCenterIntroduction(!!e.data.fromSphere);requestAnimationFrame(()=>requestAnimationFrame(()=>parent.postMessage({type:'drc:introduction-ready',requestId:e.data.requestId},'*')));return;}query=e.data.query||'';libraryMode7='timeline';if(query){location.hash='search';if(current==='search')render7();}else if(e.data.fromSphere){openShelfFromSphere();}else{location.hash='home';}});}else{document.querySelector('.sphere-menu')?.remove();document.body.insertAdjacentHTML('beforeend',right());window.MCDATheme?.mount(document.querySelector('body > .drc-navigation'));document.querySelector('.sphere-brand').addEventListener('click',e=>{e.preventDefault();parent.postMessage({type:'drc:open-library',about:true},'*');});}

// Use outer window pixels: the library reserves a scrollbar gutter, the sphere does not.
let sharedViewportWidth=0;
function positionSharedNavigation(width){const value=Number(width)||sharedViewportWidth||window.innerWidth;if(!Number.isFinite(value))return;sharedViewportWidth=value;document.documentElement.style.setProperty('--drc-nav-right-edge',(value*(value<=600?.95:.969))+'px');}
positionSharedNavigation(window.innerWidth);
window.addEventListener('message',event=>{if(event.source===parent&&event.data?.type==='drc:viewport'){positionSharedNavigation(event.data.width);}});
window.addEventListener('resize',()=>positionSharedNavigation(parent===window?window.innerWidth:sharedViewportWidth));
if(parent!==window)parent.postMessage({type:'drc:viewport-request'},'*');
function openBooks(q){if(isLibrary){query=q||'';location.hash=q?'search':'home';render7();}else{window.dispatchEvent(new CustomEvent('drc:request-library',{detail:q}));}}
document.addEventListener('click',e=>{if(isLibrary&&e.target.closest('.brand7')){e.preventDefault();openCenterIntroduction();return;}const category=e.target.closest('.drc-navigation [data-category]');if(category){if(category.dataset.category==='books')openBooks();else if(isLibrary)parent.postMessage({type:'drc:open-sphere',category:category.dataset.category},'*');else window.dispatchEvent(new CustomEvent('drc:select-category',{detail:category.dataset.category}));return;}const b=e.target.closest('[data-action]');if(!b)return;const a=b.dataset.action;if(a==='collection'){const nav=b.closest('.drc-navigation'),on=nav.classList.toggle('collection-open');b.setAttribute('aria-expanded',on);return;}if(a==='planet'){if(isLibrary&&parent===window){location.href='../index.html';return;}if(isLibrary)parent.postMessage({type:'drc:open-sphere'},'*');else window.dispatchEvent(new Event('drc:portal-reset'));return;}if(a==='search'){if(isLibrary){openSearch();return;}let box=document.querySelector('#sphere-search');if(!box){box=document.createElement('dialog');box.id='sphere-search';box.innerHTML='<form><input name="query" aria-label="搜索资料" placeholder="搜索书名、作者、关键词"><button type="submit">搜索</button><button type="button" data-dismiss>×</button></form>';document.body.append(box);box.querySelector('[data-dismiss]').onclick=installSearchExit(box, false);box.querySelector('form').onsubmit=e=>{e.preventDefault();const q=box.querySelector('input').value.trim();box.close();openBooks(q);};}box.showModal();box.querySelector('input').focus();return;}if(isLibrary&&['shelf','timeline','grid','list'].includes(a)){if(a==='shelf'){location.hash='home';if(current==='home')render7();}else{libraryMode7=a;location.hash='search';if(current==='search')render7();}return;}});
if(!isLibrary){const card=document.querySelector('#detail');let drag=null;card.addEventListener('pointerdown',e=>{if(e.button!==0||e.target.closest('a,button'))return;const r=card.getBoundingClientRect();drag={x:e.clientX,y:e.clientY,left:r.left,top:r.top};card.setPointerCapture(e.pointerId);e.stopPropagation();});card.addEventListener('pointermove',e=>{if(!drag)return;e.stopPropagation();card.style.left=Math.max(8,Math.min(innerWidth-card.offsetWidth-8,drag.left+e.clientX-drag.x))+'px';card.style.top=Math.max(8,Math.min(innerHeight-card.offsetHeight-8,drag.top+e.clientY-drag.y))+'px';});const end=()=>drag=null;card.addEventListener('pointerup',end);card.addEventListener('pointercancel',end);}
return isLibrary ? {
  header: () => libraryBrand() + layouts() + right(),
  closeSearch: dismissSearch
} : null;
})();
