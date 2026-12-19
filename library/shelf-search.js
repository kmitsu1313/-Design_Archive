const ease9='cubic-bezier(.22,1,.36,1)';let selecting9=false,entering9=false;
function slot9(i,selected=selected7){let n=(i-selected+referenceBooks.length)%referenceBooks.length;return n>referenceBooks.length/2?n-referenceBooks.length:n;}
function shelfPose9(el, n) {
  const previous = el.style.getPropertyValue('--slot9');
  const wraps = previous !== '' && Math.abs(n - Number(previous)) > referenceBooks.length / 2;
  if (wraps) el.classList.add('shelf-wrap');
  // At 17vw per slot, the fifth slot is already entirely outside the desktop shelf.
  el.classList.toggle('shelf-offscreen', Math.abs(n) >= 5);

  el.style.setProperty('--slot9', n);
  el.style.setProperty('--scale9', n === 0 ? 1.13 : Math.abs(n) === 1 ? .97 : 1);
  el.style.setProperty('--turn9', (n < 0 ? 7 : n > 0 ? -7 : 0) + 'deg');
  el.style.setProperty('--roll9', (n < 0 ? -1.4 : n > 0 ? 1.4 : 0) + 'deg');

  el.classList.toggle('chosen', n === 0);
  el.style.zIndex = 20 - Math.abs(n);

  if (wraps) {
    // Commit the offscreen position before enabling normal transitions again.
    void getComputedStyle(el).transform;
    el.classList.remove('shelf-wrap');
  }
}
function home7(){const d=referenceBooks[selected7];return `<section class="shelf7 shelf9"><div class="room9" aria-hidden="true"><div class="room-floor9"></div></div><div class="shelf-space7" tabindex="0" aria-label="滚动滚轮、左右滑动或使用方向键选书"><div class="shelf-ledge7"></div><div class="shelf-track7">${referenceBooks.map((b,i)=>`<button class="shelf-item7" data-index9="${i}" onclick="pickBook7('${b.id}')" aria-label="打开 ${esc(b.title)}">${volume7(b)}</button>`).join('')}</div></div><div class="shelf-caption7"><div class="shelf-title7"><small>${String(selected7+1).padStart(2,'0')} / ${referenceBooks.length}</small><div><h1>${d.title}</h1><p>${d.en}</p></div></div><div class="shelf-actions7"><button onclick="moveShelf7(-1)" aria-label="上一本">‹</button><a href="#detail/${d.id}" onclick="event.preventDefault();pickBook7('${d.id}')">OPEN</a><button onclick="moveShelf7(1)" aria-label="下一本">›</button></div><div class="shelf-markers7">${referenceBooks.map((b,i)=>`<button class="${i===selected7?'active':''}" onclick="selectShelf7(${i})" aria-label="选中 ${esc(b.title)}"></button>`).join('')}</div></div></section>`;}
function selectShelf7(i){if(selecting9||entering9)return;const next=(i+referenceBooks.length)%referenceBooks.length;if(next===selected7)return;selecting9=true;const text=$('.shelf-title7');text?.animate([{opacity:1,transform:'translateY(0)'},{opacity:0,transform:'translateY(9px)'}],{duration:210,easing:ease9,fill:'forwards'});selected7=next;$$('#app .shelf-item7').forEach(el=>shelfPose9(el,slot9(+el.dataset.index9)));$$('.shelf-markers7 button').forEach((b,j)=>b.classList.toggle('active',j===next));setTimeout(()=>{if(!text?.isConnected)return;const d=referenceBooks[next];text.innerHTML=`<small>${String(next+1).padStart(2,'0')} / ${referenceBooks.length}</small><div><h1>${d.title}</h1><p>${d.en}</p></div>`;text.getAnimations().forEach(a=>a.cancel());text.animate([{opacity:0,transform:'translateY(-9px)'},{opacity:1,transform:'translateY(0)'}],{duration:530,easing:ease9,fill:'forwards'});$('.shelf-actions7>a').href='#detail/'+d.id;$('.shelf-actions7>a').onclick=e=>{e.preventDefault();pickBook7(d.id)};},reduced()?0:210);setTimeout(()=>selecting9=false,reduced()?0:850);}
function addDetailStage(html) {html=html.replace('<div class="detail-top7">', '<div class="detail-top7 detail-top9">');html=html.replace('<div class="detail-object7">', '<div class="detail-hero9"><div class="room9"><div class="room-floor9"></div></div><div class="detail-object7">');html=html.replace('</div><div class="detail-editorial7">','</div><button class="scroll-cue9" aria-label="向下阅读" onclick="document.querySelector(\'.detail-editorial7\').scrollIntoView({behavior:motion()})">↓</button></div><div class="detail-editorial7">');return html;};
function drawDetailAngle9(){const canvas=$('.detail-object7 canvas');if(canvas){canvas.dataset.angle='-.43';canvas.dataset.tilt='.06';mesh8(canvas,doc(canvas.dataset.model8));}}
function orbitHover9(index){const d=orbitList8[index],host=$('#orbit-info8');if(!d||!host)return;host.getAnimations().forEach(a=>a.cancel());host.animate([{opacity:1},{opacity:0}],{duration:130,easing:ease9}).finished.then(()=>{if(!host.isConnected)return;host.innerHTML=`<small>${d.year} / ${d.author}</small><h3>${d.title}</h3><p>${d.subtitle}</p>`;host.animate([{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'translateY(0)'}],{duration:400,easing:ease9});}).catch(()=>{});}
let facets9={theme:'',author:'',year:''};
function matchesLibraryFacets(book) {
  return (!facets9.theme || book.topic === facets9.theme)
    && (!facets9.author || book.author === facets9.author)
    && (!facets9.year || book.year === facets9.year);
}
function searchResults9(){const form=$('#cross-form9');if(!form)return;const q=form.q.value.toLowerCase().trim(),theme=form.theme.value,author=form.author.value,year=form.year.value;const list=referenceBooks.filter(d=>(!q||`${d.title} ${d.subtitle} ${d.author} ${d.year}`.toLowerCase().includes(q))&&(!theme||d.topic===theme)&&(!author||d.author===author)&&(!year||d.year===year));$('#cross-count9').textContent=`找到 ${list.length} 本图书` ;$('#cross-results9').innerHTML=list.map(d=>`<a href="#detail/${d.id}" onclick="closeSearch()"><span>${d.year}</span><strong>${d.title}</strong><span>↗</span></a>`).join('')||'<p>没有匹配图书，请调整筛选条件。</p>';}
function openSearch(){const dialog=$('#search-dialog');dialog.className='search-dialog frost7 cross-search9';const options=(field,label)=>`<option value="">${label}</option>`+[...new Set(referenceBooks.map(d=>d[field]))].sort().map(v=>`<option value="${esc(v)}" ${facets9[field==='topic'?'theme':field]===v?'selected':''}>${esc(v)}</option>`).join('');dialog.innerHTML=`<button class="close7" onclick="closeSearch()" aria-label="关闭检索">×</button><div class="cross-inner9"><p>CROSS SEARCH / 交叉检索</p><h2>在文献之间，寻找关联。</h2><form id="cross-form9" onsubmit="event.preventDefault();applySearch9()"><div class="cross-query9"><input name="q" autofocus value="${esc(query)}" placeholder="书名、作者、关键词" aria-label="检索关键词"><button>检索 ↗</button></div><div class="cross-filters9"><label>主题<select name="theme">${options('topic','全部主题')}</select></label><label>作者<select name="author">${options('author','全部作者')}</select></label><label>年份<select name="year">${options('year','全部年份')}</select></label><button type="button" onclick="document.querySelector('#cross-form9').q.value='';document.querySelectorAll('#cross-form9 select').forEach(s=>s.value='');searchResults9()">重置</button></div></form><div class="cross-summary9"><span id="cross-count9"></span><button onclick="applySearch9()">在书库查看 ↗</button></div><div id="cross-results9"></div></div>`;$('#cross-form9').oninput=searchResults9;searchResults9();dialog.showModal();}
function applySearch9(){const f=$('#cross-form9');query=f.q.value;facets9={theme:f.theme.value,author:f.author.value,year:f.year.value};closeSearch();if(current.startsWith('search'))render7();else location.hash='search';}

function openShelfFromSphere(){
  // The portal reuses the same frame, which may still be showing a book or search results.
  if(current!=='home'){
    history.pushState(null,'','#home');
    current='home';
    render7();
  }
  window.scrollTo({top:0,behavior:'instant'});
  const shelf=document.querySelector('#app .shelf9');
  if(!shelf||reduced())return;
  shelf.classList.remove('books-resizing');
  shelf.classList.add('shelf-gather');
  void shelf.offsetWidth;
  shelf.classList.remove('shelf-gather');
}

function onShelfWheel(event){
  // Leave browser zoom and scrolling inside the search / introduction dialogs alone.
  if(event.ctrlKey||event.metaKey||event.defaultPrevented||document.querySelector('dialog[open]'))return;
  const delta=Math.abs(event.deltaX)>Math.abs(event.deltaY)?event.deltaX:event.deltaY;
  if(!delta)return;
  event.preventDefault();
  moveShelf7(Math.sign(delta));
}

libraryRuntime.onBind(function bindShelfWheel(){
  if(document.querySelector('#app .shelf9')){
    document.addEventListener('wheel',onShelfWheel,{passive:false});
  }
},()=>document.removeEventListener('wheel',onShelfWheel));

libraryRuntime.onBind(function bindShelfAndOrbit() {
$$('#app .shelf-item7').forEach(el=>{shelfPose9(el,slot9(+el.dataset.index9));const c=el.querySelector('canvas');c.dataset.angle='.12';mesh8(c,doc(c.dataset.model8));});drawDetailAngle9();const meta=$('.detail-meta7');if(meta){meta.classList.add('reveal7');observer7.observe(meta);}const shelf=$('.shelf-space7');if(shelf){let tsx=0,tsy=0,tActive=false,tSwipe=false;const sec=shelf.closest('.shelf9');
  // Commit the final transforms before enabling ordinary book-to-book transitions.
  void sec.offsetWidth;
  sec.classList.add('shelf-placed');
  shelf.addEventListener('touchstart',e=>{const t=e.changedTouches[0];tsx=t.clientX;tsy=t.clientY;tActive=true;tSwipe=false;},{passive:true});shelf.addEventListener('touchmove',e=>{if(!tActive)return;const t=e.changedTouches[0],dx=t.clientX-tsx,dy=t.clientY-tsy;if(!tSwipe&&Math.abs(dx)>14&&Math.abs(dx)>Math.abs(dy)*1.3){tSwipe=true;sec?.classList.add('dragging');}if(tSwipe){e.preventDefault();sec?.style.setProperty('--drag9',(dx*.35)+'px');}},{passive:false});const tEnd=e=>{if(!tActive)return;tActive=false;if(!tSwipe)return;tSwipe=false;const t=e.changedTouches[0],dx=t.clientX-tsx;sec?.classList.remove('dragging');sec?.style.setProperty('--drag9','0px');if(Math.abs(dx)>48)moveShelf7(dx<0?1:-1);};shelf.addEventListener('touchend',tEnd,{passive:true});shelf.addEventListener('touchcancel',()=>{tActive=false;tSwipe=false;sec?.classList.remove('dragging');sec?.style.setProperty('--drag9','0px');},{passive:true});}
});

function syncDetailTheme() {
  const book = current.startsWith('detail/') ? doc(current.split('/')[1]) : null;
  document.body.classList.toggle('detail-mode9', !!book);
  for (const key of ['bg', 'ink']) {
    const property = '--detail-' + key + '9';
    if (book) document.body.style.setProperty(property, book[key]);
    else document.body.style.removeProperty(property);
  }
}


