/* One opaque hardcover model travels from every collection view into its detail pose. */
const pickBook7 = (() => { 'use strict'; let requestedSource = null;
function findSource(id){if(requestedSource?.isConnected)return requestedSource;const shelf=[...document.querySelectorAll('#app .shelf-item7')].find(item=>referenceBooks[+item.dataset.index9]?.id===id);if(shelf)return shelf.querySelector('.model8');const anchor=[...document.querySelectorAll('#app a[href="#detail/'+id+'"]')].find(a=>a.querySelector('.model8,.orbit-cube12,.flat8'));return anchor?.querySelector('.model8,.orbit-cube12,.flat8')||document.querySelector('#list-preview8 .flat8');}
async function openBookDetail(id){if(entering9)return;const book=doc(id),source=findSource(id);requestedSource=null;if(!source||reduced()){history.pushState(null,'','#detail/'+id);current='detail/'+id;selected7=referenceBooks.indexOf(book);render7();scrollTo({top:0,behavior:'instant'});return;}
entering9=true;let stage,shelf,target;try{
await texture8(asset7(book));if(!source.isConnected)return;const from=source.getBoundingClientRect(),sourceCanvas=source.querySelector('canvas'),sourceFilter=getComputedStyle(source).filter||'none';const angle=Number(sourceCanvas?.dataset.angle??(source.closest('.orbit-card8')?'-.43':'.12')),tilt=Number(sourceCanvas?.dataset.tilt??'.025');
stage=document.createElement('div');stage.className='entering-book9 continuous-book-r7';Object.assign(stage.style,{left:from.left+'px',top:from.top+'px',width:from.width+'px',height:from.height+'px',opacity:1,filter:sourceFilter});const canvas=document.createElement('canvas');canvas.dataset.continuousFlight='1';canvas.dataset.angle=String(angle);canvas.dataset.tilt=String(tilt);Object.assign(canvas.style,{width:'100%',height:'100%',display:'block'});stage.append(canvas);document.body.append(stage);if(sourceCanvas){canvas.width=sourceCanvas.width;canvas.height=sourceCanvas.height;canvas.getContext('2d').drawImage(sourceCanvas,0,0);}else await mesh8(canvas,book);source.style.visibility='hidden';
shelf=document.querySelector('#app .shelf9');if(shelf){const rect=shelf.getBoundingClientRect();shelf.classList.add('departing10');Object.assign(shelf.style,{top:rect.top+'px',height:rect.height+'px'});document.body.append(shelf);}
history.pushState(null,'','#detail/'+id);current='detail/'+id;selected7=referenceBooks.indexOf(book);document.body.classList.add('continuous-book-active');render7();scrollTo({top:0,behavior:'instant'});target=document.querySelector('#app .detail-object7 .model8');if(!target)return;target.style.visibility='hidden';
const targetCanvas=target.querySelector('canvas');
const to=target.getBoundingClientRect();
// Size the bitmap once. Move the layer with transforms while retaining the projected aspect.
Object.assign(stage.style,{width:to.width+'px',height:to.height+'px',transformOrigin:'0 0',
 transform:'scale('+from.width/to.width+','+from.height/to.height+')'});
const endAngle=Number(targetCanvas.dataset.angle||'-.43'),endTilt=Number(targetCanvas.dataset.tilt||'.06');
if(shelf){
 const options={duration:1000,easing:ease9,fill:'forwards'};
 const exit=shelf.querySelector('.shelf-space7')?.animate([{transform:'translateY(0)',opacity:1},{transform:'translateY(90svh)',opacity:0}],options);
 shelf.querySelector('.shelf-caption7')?.animate([{opacity:1},{opacity:0}],{...options,duration:550});
 shelf.querySelector('.room9')?.animate([{opacity:1},{opacity:0}],{...options,duration:550});
 if(exit)exit.finished.then(()=>shelf.remove(),()=>shelf.remove());
}
stage.animate([{filter:sourceFilter},{filter:getComputedStyle(target).filter||'none'}],{duration:1200,easing:'cubic-bezier(.22,1,.36,1)',fill:'forwards'});
// The fixed layers belong to the transition, not to the detail texture download.
await new Promise(resolve=>{
 let start;
 function step(now){
  if(!target.isConnected||scrollY>2){resolve();return;}
  start??=now;
  const t=Math.min(1,(now-start)/1200),e=t*t*t*(10+t*(-15+6*t));
  const width=from.width+(to.width-from.width)*e,height=from.height+(to.height-from.height)*e;
  stage.style.transform=`translate(${(to.left-from.left)*e}px,${(to.top-from.top)*e}px) scale(${width/to.width},${height/to.height})`;
  canvas.dataset.angle=String(angle+(endAngle-angle)*e);
  canvas.dataset.tilt=String(tilt+(endTilt-tilt)*e);
  if(t===1){resolve();return;}
  mesh8(canvas,book,width/height);
  requestAnimationFrame(step);
 }
 requestAnimationFrame(step);
});}finally{if(target?.isConnected)target.style.visibility='';stage?.remove();shelf?.remove();document.body.classList.remove('continuous-book-active');entering9=false;}};
document.addEventListener('click',event=>{if(event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;const anchor=event.target.closest('#app a[href^="#detail/"]');if(!anchor)return;const id=anchor.getAttribute('href').slice(8);if(!referenceBooks.some(book=>book.id===id))return;event.preventDefault();event.stopImmediatePropagation();requestedSource=anchor.querySelector('.model8,.orbit-cube12,.flat8')||document.querySelector('#list-preview8 .flat8');pickBook7(id);},true);
return openBookDetail;
})();
