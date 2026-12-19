// 书架和详情共用 hardcover-renderer.js 的绘制入口与贴图缓存。
const textures8=new Map();
libraryMode7=window.catalogResize?.view || 'timeline';
libraryIndex7=2;
function atlasFront(d){const [w,h]=dimensions7[d.cover];return `<svg class="flat8" viewBox="0 0 ${w*.9} ${h}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${esc(d.title)}"><svg width="${w*.9}" height="${h}" viewBox="${w*.1} 0 ${w*.9} ${h}" preserveAspectRatio="none" overflow="hidden"><image href="${asset7(d)}" width="${w}" height="${h}"/></svg></svg>`;}
function volume7(d,shared=false){const [w,h]=dimensions7[d.cover];return `<span class="model8" style="--ratio8:${w*.9/h+.12};${shared?'view-transition-name:active-volume;':''}" role="img" aria-label="${esc(d.title)}，立体精装书"><canvas data-model8="${d.id}" aria-hidden="true"></canvas></span>`;}
function texture8(url){if(!textures8.has(url))textures8.set(url,new Promise(resolve=>{const im=new Image();im.onload=()=>resolve(im);im.src=url}));return textures8.get(url);}
let listPreview8=null,orbitList8=[],wheelStamp8=0;
function preview8(d){return `<div class="list-picture8">${flat8(d)}</div><div class="preview-copy8"><h3>${d.title}</h3><p>${d.subtitle} / ${d.year}</p><a href="#detail/${d.id}">查看文献 ↗</a></div>`;}
function showPreview8(id){if(listPreview8===id)return;listPreview8=id;const d=doc(id),host=$('#list-preview8');if(!host)return;host.innerHTML=preview8(d);if(!reduced())host.animate([{opacity:.2,transform:'translateY(14px)'},{opacity:1,transform:'translateY(0)'}],{duration:480,easing:'cubic-bezier(.22,1,.36,1)'});$$('.list-row8').forEach(a=>a.classList.toggle('active',a.dataset.id===id));}
function setOrbit8(index){libraryIndex7=clamp(index,0,orbitList8.length-1);const current=orbitList8[libraryIndex7];$$('.orbit-card8').forEach((el,i)=>{const offset=i-libraryIndex7;
    el.style.setProperty('--orbit-turn9', `${-21+i%3*3}deg`);
    el.style.setProperty('--order17', 100-i);
    el.onpointerenter=event=>{
      if(event.pointerType!=='touch' && !event.buttons)orbitHover9(i);
    };
    el.onfocus=()=>{if(el.matches(':focus-visible'))orbitHover9(i);};
    el.style.setProperty('--offset8',offset);el.style.setProperty('--fade12',Math.max(.18,1-Math.max(0,offset)*.145));el.classList.toggle('outside12',Math.abs(offset)>5);el.classList.toggle('active',offset===0);el.style.pointerEvents=Math.abs(offset)>5?'none':'';});const years=[...new Set(orbitList8.map(d=>d.year))],yi=years.indexOf(current.year);$$('.wheel-year8').forEach((el,i)=>{const angle=(yi-i)*.40;el.style.setProperty('--angle8',angle+'rad');el.classList.toggle('active',i===yi);});$('#orbit-status8').textContent=current.year+' / '+String(libraryIndex7+1).padStart(2,'0')+' — '+orbitList8.length;$('#orbit-info8').innerHTML=`<small>${current.year} / ${current.author}</small><h3>${current.title}</h3><p>${current.subtitle}</p>`;}
// Millimetres. A missing dimension is a model estimate, never a measured value.
const bookSizes12 = {
 concept:{w:168,h:235}, shanghai:{w:190,h:250,depth:23.9}, museum:{h:210},
 science:{w:170,h:240}, // ISBN 9787504682291, catalogued as 24 × 17 cm.
 minsheng:{frontRatio:.71} // Approximate 32-kai proportions; trim dimensions are unconfirmed.
};
function bookModelSize12(book) {
 const [atlasWidth,atlasHeight]=dimensions7[book.cover];
 const spineWidth=[109,100,123,86,80,92,106,108,106,107,115,96][book.cover];
 const size=bookSizes12[book.id]||{};
 const height=size.h||250;
 return {width:size.w||height*(size.frontRatio||(atlasWidth-spineWidth)/atlasHeight),height,depth:size.depth||height*spineWidth/atlasHeight,split:spineWidth/atlasWidth,estimated:!size.w||!size.h||!size.depth};
}
function orbitCuboid8(book) {
 const {height}=bookModelSize12(book);
 return volume7(book).replace('style="', 'style="--height-mm23:'+height+';')
   .replace('<canvas ', '<canvas data-angle="-.43" data-tilt=".06" ');
}
function stepOrbit8(n){setOrbit8(libraryIndex7+n);}
function library7(){const q=query.trim().toLowerCase(),list=referenceBooks.filter(matchesLibraryFacets).filter(d=>`${d.title} ${d.author} ${d.en} ${d.year}`.toLowerCase().includes(q));const toolbar=`<header class="library-toolbar7">${[['timeline','╱','时间序列'],['grid','⊞','图像书库'],['list','☰','书目列表']].map(([m,s,a])=>`<button aria-label="${a}" class="${libraryMode7===m?'active':''}" onclick="libraryMode7='${m}';render7()">${s}</button>`).join('')}</header>`;if(!list.length)return `<section class="library7">${toolbar}<p class="library-empty7">没有找到相关图书。</p></section>`;
 if(libraryMode7==='grid')return `<section class="library7 grid-flat8">${toolbar}<div class="flat-grid8">${list.map(d=>`<a href="#detail/${d.id}"><div>${flat8(d)}</div><h2>${d.title}</h2><p>${d.year} / ${d.author}</p></a>`).join('')}</div></section>`;
 if(libraryMode7==='list'){listPreview8=list.some(d=>d.id===listPreview8)?listPreview8:list[0].id;return `<section class="library7">${toolbar}<div class="list-layout8"><div class="list-table8">${list.map(d=>`<a class="list-row8 ${d.id===listPreview8?'active':''}" data-id="${d.id}" href="#detail/${d.id}" onmouseenter="showPreview8('${d.id}')" onfocus="showPreview8('${d.id}')"><small>${d.year}</small><h2>${esc(d.title)}<small class="row-meta22">${esc(d.author)}</small></h2><span class="list-publisher">${esc((typeof bookDetailsContent !== "undefined" && bookDetailsContent[d.id]?.meta?.["出版社"]) || d.publisher || "—")}</span><span class="list-enter">进入图书 ↗</span></a>`).join('')}</div><aside id="list-preview8">${preview8(doc(listPreview8))}</aside></div></section>`;}
 orbitList8=[...list].sort((a,b)=>(Number(a.year)||Infinity)-(Number(b.year)||Infinity));libraryIndex7=clamp(libraryIndex7,0,orbitList8.length-1);const years=[...new Set(orbitList8.map(d=>d.year))];return `<section class="library7">${toolbar}<div class="orbit8" tabindex="0" aria-label="年代书流：滚轮、左右滑动或方向键切换"><div class="year-wheel8"><div class="wheel-circle8"></div>${years.map(year=>`<button class="wheel-year8" onclick="setOrbit8(orbitList8.findIndex(d=>d.year==='${year}'))"><i></i>${year}</button>`).join('')}</div><div class="orbit-flow8"><div class="orbit-world12">${orbitList8.map(d=>`<a class="orbit-card8" href="#detail/${d.id}">${orbitCuboid8(d)}</a>`).join('')}</div></div><aside id="orbit-info8"></aside><div class="orbit-controls8"><button onclick="stepOrbit8(-1)" aria-label="上一本">←</button><span id="orbit-status8"></span><button onclick="stepOrbit8(1)" aria-label="下一本">→</button></div></div></section>`;};

libraryRuntime.onBind(function bindModelsAndTimeline() {
 $$('#app canvas[data-model8]').forEach(c=>mesh8(c,doc(c.dataset.model8)));
 const orbit=$('.orbit8');
 if(!orbit)return;
 const restored=orbitList8.findIndex(book=>book.id===window.catalogResize?.book);
 setOrbit8(restored>=0?restored:libraryIndex7);
 orbit.onwheel=e=>{
  if(e.ctrlKey||e.metaKey||e.defaultPrevented)return;
  const delta=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;
  if(!delta)return;
  e.preventDefault();
  if(Date.now()-wheelStamp8>280){
   wheelStamp8=Date.now();
   stepOrbit8(Math.sign(delta));
  }
 };
 orbit.onkeydown=e=>{
  if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
  e.preventDefault();
  stepOrbit8(['ArrowRight','ArrowDown'].includes(e.key)?1:-1);
 };
});
// Book-spine sculpture: preserve the printed glyph proportions instead of stretching atlas slices.
function face7(d,spine=false){if(!spine)return flat8(d);const [w,h]=dimensions7[d.cover];return `<svg viewBox="0 0 ${w*.1} ${h}" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><image href="${asset7(d)}" width="${w}" height="${h}"/></svg>`;}
let resizeTimer8;
window.addEventListener('resize',()=>{
 clearTimeout(resizeTimer8);
 const view=app.firstElementChild;
 if(!view?.querySelector('canvas[data-model8]'))return;
 // CSS lays out the existing view. Rebinding it would replay its entrance and discard local state.
 view.classList.add('books-resizing');
 resizeTimer8=setTimeout(()=>{
  view.classList.remove('books-resizing');
  if(view!==app.firstElementChild)return;
  // The reader owns any models it has moved out of this view.
  for(const canvas of view.querySelectorAll('canvas[data-model8]')){
   const {renderWidth,renderHeight}=bookCanvasSize8(canvas);
   if(canvas.width===renderWidth&&canvas.height===renderHeight)continue;
   mesh8(canvas,doc(canvas.dataset.model8));
  }
 },200);
});
