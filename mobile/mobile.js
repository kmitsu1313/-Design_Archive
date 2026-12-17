/* Mobile adaptation of the supplied Design Archive. Original files remain in /original. */
(() => {
  'use strict';
  const books = window.ARCHIVE_BOOKS;
  const main = document.querySelector('#main');
  const nav = document.querySelector('.bottom-nav');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const storageKey = 'drc-mobile-reading-desk-v1';
  const icons = {
    home:'<path d="M3 10 12 3l9 7v11h-6v-7H9v7H3z"/>',
    library:'<path d="M4 4h4v16H4zM10 4h4v16h-4zM16 5l4-1 3 15-4 1z"/>',
    desk:'<path d="M3 5h7l2 2 2-2h7v15h-7l-2 2-2-2H3zM12 7v15"/>',
    search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>',
    chevron:'<path d="m9 5 7 7-7 7"/>',
    back:'<path d="m15 5-7 7 7 7"/>',
    plus:'<path d="M12 4v16M4 12h16"/>',
    check:'<path d="m5 12 5 5L20 7"/>',
    timeline:'<circle cx="5" cy="12" r="2"/><path d="M5 3v6m0 6v6M10 12h10"/>',
    grid:'<rect x="4" y="4" width="6" height="6"/><rect x="14" y="4" width="6" height="6"/><rect x="4" y="14" width="6" height="6"/><rect x="14" y="14" width="6" height="6"/>',
    list:'<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r=".8"/><circle cx="4.5" cy="12" r=".8"/><circle cx="4.5" cy="18" r=".8"/>'
  };
  const svg = (name, cls='') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const number = i => String(i).padStart(2,'0');
  let saved = [];
  try { const data = JSON.parse(localStorage.getItem(storageKey) || '[]'); if(Array.isArray(data)) saved = [...new Set(data.filter(id => books.some(b => b.id === id)))]; } catch {}
  let selected = 0, query = '', category = '全部', sort = 'collection', libraryView = 'grid', timelineIndex = 0;
  let route = '', returnRoute = 'home', scrollPositions = new Map(), shelfListener, shelfResize, introObserver;
  let toastTimer, shelfCleanup;
  let spineEntry='';
  window.addEventListener('archive:spine-open',event=>{spineEntry=event.detail?.id||'';});
  const categories = ['全部','工业设计','视觉文化','设计研究'];
  const theme = b => ['informing','flowers','nation'].includes(b.id) ? '视觉文化' : ['science','research','museum','wendao','concept'].includes(b.id) ? '设计研究' : '工业设计';
  const footer = () => '<footer class="archive-footer">ECNU & CDDC<br>DESIGN DOCUMENTATION RESEARCH CENTER / 2026</footer>';

  function bookTheme(b) {
    document.body.classList.toggle('book-color-mode',!!b);
    document.documentElement.classList.toggle('book-color-root',!!b);
    if(!b){document.body.removeAttribute('data-dark-book');document.documentElement.style.removeProperty('--book-paper');return;}
    const rgb=hex=>{const s=hex.replace('#','');const h=s.length===3?s.split('').map(c=>c+c).join(''):s;return [0,2,4].map(i=>parseInt(h.slice(i,i+2),16));};
    const ink=rgb(b.ink),paper=rgb(b.bg),dark=paper[0]*.299+paper[1]*.587+paper[2]*.114<140;
    document.documentElement.style.setProperty('--book-paper',b.bg);
    document.body.style.setProperty('--book-ink',b.ink);
    document.body.style.setProperty('--book-muted',`rgba(${ink.join(',')},.68)`);
    document.body.style.setProperty('--book-rule',`rgba(${ink.join(',')},.18)`);
    document.body.style.setProperty('--book-soft',dark?'rgba(255,255,255,.06)':'rgba(0,0,0,.035)');
    document.body.dataset.darkBook=String(dark);
  }

  function volume(b) {
    return `<span class="volume rendered-volume" style="--ratio:${b.width*(1-b.split)/b.height+.12}"><canvas data-book-id="${b.id}" data-angle=".12" data-tilt=".025" role="img" aria-label="${esc(b.title)}，立体精装书"></canvas></span>`;
  }
  function card(b) {
    return `<a class="book-card" href="#detail/${b.id}"><div class="card-art">${volume(b)}</div><h3>${esc(b.title)}</h3><p>${esc(b.year)} · ${esc(b.author)}</p></a>`;
  }
  function navigation() {
    const active = route.startsWith('detail/') ? returnRoute : route;
    nav.innerHTML = [['home','home','首页'],['library','library','书库'],['desk','desk','阅览台']].map(([id,icon,label]) => `<a href="#${id}" class="${active===id?'active':''}" ${active===id?'aria-current="page"':''}>${svg(icon)}<span>${label}</span>${id==='desk'&&saved.length?`<span class="desk-count">${saved.length}</span>`:''}</a>`).join('');
  }
  function home() {
    return `<div class="home-heading"><h1>文献资料库 <span>DESIGN ARCHIVE</span></h1><span class="tiny">${number(books.length)} 本馆藏</span></div>
      <section class="home-shelf" aria-label="馆藏书架"><div class="shelf-scene"><div class="shelf-rail" aria-hidden="true"></div><div class="shelf-window" aria-label="左右滑动选书" tabindex="0">${Array.from({length:3},(_,cycle)=>books.map((b,i) => `<div class="shelf-slide" data-slide="${cycle*books.length+i}" data-index="${i}" ${cycle!==1?'aria-hidden="true"':''} style="--book-scale:${b.id==='concept'?.94:b.id==='museum'?.84:1}"><a href="#detail/${b.id}" tabindex="${cycle===1?'0':'-1'}" aria-label="查看 ${esc(b.title)}">${volume(b)}</a></div>`).join('')).join('')}</div></div>
      <div id="shelf-caption" class="shelf-caption" aria-live="polite"></div>
      <div class="shelf-pagination"><button data-action="previous" aria-label="上一本">${svg('back','chev')}</button><div class="shelf-dots" aria-hidden="true"></div><button data-action="next" aria-label="下一本">${svg('chevron','chev')}</button></div></section>
      ${introduction()}${footer()}`;
  }
  function introduction() {
    const ids=['hongqi','wendao','concept','industry','shanghai','museum','informing','science','research','nation'];
    const heights=[77,86,64,78,96,72,88,100,80,84];
    const tilts=[2,2,0,0,0,0,0,0,-6,-5];
    const rows=[['机构','华东师范大学设计学院<br>中国近现代设计文献研究中心'],['研究视野','以设计文献为线索，连接器物、图像与社会生活，理解中国近现代设计的历史经验。'],['文献与实践','从工业产品、广告与宣传画到造型手稿，让出版、研究与展示形成持续的对话。'],['数字阅览','以数字化整理和多模态交互，为文献建立新的阅读入口，在材料之间发现关联。']];
    return `<section class="research-center" aria-labelledby="center-title"><div class="center-introduction"><header class="center-heading"><h2 id="center-title">关于研究中心</h2><span>INTRODUCTION</span></header><dl class="center-rows">${rows.map(([label,copy])=>`<div class="intro-row" data-intro-reveal><dt>${label}</dt><dd>${copy}</dd></div>`).join('')}</dl></div><div class="spine-scene"><div class="spine-group" aria-label="轻触书脊，打开图书">${ids.map((id,i)=>{
      const b=books.find(b=>b.id===id),w=b.width*b.split;
      return `<a href="#detail/${id}" class="spine-book" data-book-id="${id}" style="--spine-height:${heights[i]}%;--spine-ratio:${w/b.height};--lean:${tilts[i]}deg" aria-label="翻开 ${esc(b.title)}"><span class="spine-texture"><svg viewBox="0 0 ${w} ${b.height}" preserveAspectRatio="none" aria-hidden="true"><image href="../library/assets/books/thumbs/book-${b.cover}.webp" width="${b.width}" height="${b.height}"/></svg></span></a>`;
    }).join('')}</div><p class="spine-hint"><span aria-hidden="true">＋</span>轻触书脊，翻开一本书</p></div></section>`;
  }
  function bindIntroduction() {
    const center=main.querySelector('.research-center');if(!center)return;
    const rows=[...center.querySelectorAll('[data-intro-reveal]')];
    if(!reduced&&'IntersectionObserver' in window){
      rows.forEach(row=>row.classList.add('will-reveal'));
      const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{
        if(!entry.isIntersecting)return;
        entry.target.classList.add('is-revealed');observer.unobserve(entry.target);
      }),{threshold:.12,rootMargin:'0px 0px -96px 0px'});
      introObserver=observer;rows.forEach(row=>observer.observe(row));
    }
    window.ArchiveSpines?.bind(main);
  }
  function updateShelf() {
    const b = books[selected];
    const caption=document.querySelector('#shelf-caption'),dots=document.querySelector('.shelf-dots');
    if(!caption.firstElementChild){
      caption.innerHTML='<div><span class="eyebrow"></span><h2></h2><p></p></div><a class="open-book">OPEN</a>';
      dots.innerHTML=books.map(()=>'<i></i>').join('');
    }
    if(caption.dataset.index===String(selected))return;
    caption.dataset.index=String(selected);
    caption.querySelector('.eyebrow').textContent=`${number(selected+1)} / ${number(books.length)} · ${b.year}`;
    caption.querySelector('h2').textContent=b.title;
    caption.querySelector('p').textContent=b.subtitle;
    const open=caption.querySelector('a');open.href=`#detail/${b.id}`;open.setAttribute('aria-label',`打开 ${b.title}`);
    [...dots.children].forEach((dot,i)=>dot.classList.toggle('active',i===selected));
    document.querySelectorAll('.shelf-slide').forEach(slide=>slide.classList.toggle('chosen',Number(slide.dataset.index)===selected));
  }
  function bindShelf() {
    const shelf = document.querySelector('.shelf-window');
    const slides=[...shelf.querySelectorAll('.shelf-slide')];
    const controller=new AbortController(),signal=controller.signal;
    const pointers=new Set();
    let centers=[],measuredWidth=0,pending=0,settleTimer=0,requested=null,mouseDown=false,touching=false;
    let mouseStart=0,mouseScroll=0,dragged=false,lastScroll=0,requestStarted=0,resizePending=false;
    const interacting=()=>mouseDown||touching||pointers.size>0||shelf.closest('.home-shelf').classList.contains('is-opening');
    const measure = () => {
      const width=shelf.clientWidth;
      const next=slides.map(slide=>slide.offsetLeft+slide.offsetWidth/2-width/2);
      const changed=!centers.length||next.some((x,i)=>Math.abs(x-centers[i])>.1);
      centers=next;measuredWidth=width;return changed;
    };
    const nearest=(left=shelf.scrollLeft)=>{
      let lo=0,hi=centers.length-1;
      while(lo<hi){const mid=(lo+hi)>>1;if(centers[mid]<left)lo=mid+1;else hi=mid;}
      return lo>0&&left-centers[lo-1]<centers[lo]-left?lo-1:lo;
    };
    const warm = index => {
      for(let i=Math.max(0,index-3);i<=Math.min(slides.length-1,index+3);i++){
        const canvas=slides[i].querySelector('canvas');
        if(canvas&&canvas.dataset.rendered!=='true')window.ArchiveBookRenderer.draw(canvas,books[Number(slides[i].dataset.index)]);
      }
    };
    const jump = (index,offset=0) => {
      warm(index);
      const snap=shelf.style.scrollSnapType;
      shelf.style.scrollSnapType='none';
      shelf.scrollTo({left:centers[index]+offset,behavior:'instant'});
      shelf.style.scrollSnapType=snap;
    };
    const sync=()=>{if(shelf.clientWidth!==measuredWidth)return;const logical=nearest()%books.length;if(selected!==logical){selected=logical;updateShelf();}};
    const settle = () => {
      clearTimeout(settleTimer);
      if(!shelf.isConnected||interacting())return;
      if(shelf.clientWidth!==measuredWidth){armSettle();return;}
      // An old scrollend can arrive just after a new smooth scroll starts.
      if(requested!==null&&Math.abs(shelf.scrollLeft-centers[requested])>1&&performance.now()-requestStarted<1400){
        settleTimer=setTimeout(settle,200);return;
      }
      requested=null;sync();
      const physical=nearest(),offset=shelf.scrollLeft-centers[physical];
      // Restoring mandatory snap off-center would cause an instant second jump.
      if(Math.abs(offset)>1){shelf.style.scrollSnapType='none';moveTo(physical);return;}
      if(physical<books.length||physical>=2*books.length)jump(books.length+selected,offset);
      shelf.style.scrollSnapType='';
      if(resizePending){resizePending=false;measure();jump(books.length+selected);}
    };
    const armSettle=()=>{clearTimeout(settleTimer);settleTimer=setTimeout(()=>{
      if(performance.now()-lastScroll<180){armSettle();return;}settle();
    },200);};
    const moveTo=physical=>{
      requested=physical;requestStarted=performance.now();warm(physical);
      shelf.scrollTo({left:centers[physical],behavior:reduced?'instant':'smooth'});
      armSettle();
    };
    measure();updateShelf();jump(books.length+selected);
    shelfListener = n => {
      let physical=(requested??nearest())+n;
      if(physical<0||physical>=slides.length){
        const current=nearest(),shift=physical<0?-books.length:books.length;
        const rebased=current-shift;
        if(rebased>=0&&rebased<slides.length)jump(rebased,shelf.scrollLeft-centers[current]);
        physical-=shift;
      }
      moveTo(physical);
    };
    shelf.addEventListener('scroll',()=>{
      lastScroll=performance.now();
      if(!pending)pending=requestAnimationFrame(()=>{pending=0;sync();});
      armSettle();
    },{passive:true,signal});
    shelf.addEventListener('scrollend',settle,{signal});
    shelf.addEventListener('archive:shelf-resume',()=>{
      pointers.clear();mouseDown=false;touching=false;dragged=false;requested=null;
      measure();jump(nearest());settle();
    },{signal});
    shelf.addEventListener('keydown',event=>{if(['ArrowLeft','ArrowRight'].includes(event.key)){event.preventDefault();shelfListener(event.key==='ArrowRight'?1:-1);}if(event.key==='Enter'&&event.target===shelf){event.preventDefault();document.querySelector('.open-book').click();}},{signal});
    // Touch uses native momentum scrolling; mouse dragging also works in the desktop preview.
    // Give native scrolling first refusal. Only track a stalled single-finger pan.
    let swipe=null;
    const passive={passive:true,signal};
    const clearSwipe=()=>{swipe=null;};
    const nativeScroll=()=>{if(!swipe?.axis)clearSwipe();};
    window.addEventListener('scroll',nativeScroll,passive);
    shelf.addEventListener('scroll',nativeScroll,passive);
    window.addEventListener('touchcancel',clearSwipe,passive);
    window.addEventListener('touchstart',event=>{
      clearSwipe();
      if(event.touches.length!==1||!main.contains(event.target)||window.visualViewport?.scale>1)return;
      const {clientX:x,clientY:y}=event.touches[0];
      swipe={x,y,left:shelf.scrollLeft,top:scrollY,onShelf:shelf.contains(event.target),
        time:event.timeStamp,dx:0,dy:0,vx:0,vy:0};
    },passive);
    const clampTop=top=>Math.max(0,Math.min(top,document.scrollingElement.scrollHeight-document.scrollingElement.clientHeight));
    const stalled=g=>shelf.isConnected&&shelf.scrollLeft===g.left&&scrollY===g.top&&requested===null;
    window.addEventListener('touchmove',event=>{
      const g=swipe;
      if(!g||event.touches.length!==1)return;
      const dx=g.x-event.touches[0].clientX,dy=g.y-event.touches[0].clientY;
      const dt=Math.max(8,event.timeStamp-g.time);
      g.vx=.5*g.vx+.5*(dx-g.dx)/dt;
      g.vy=.5*g.vy+.5*(dy-g.dy)/dt;
      g.dx=dx;g.dy=dy;g.time=event.timeStamp;
      if(!g.axis){
        if(!stalled(g))return clearSwipe();
        if(Math.max(Math.abs(dx),Math.abs(dy))<12)return;
        g.panStart??=g.time;
        if(g.time-g.panStart<48)return;
        g.axis=Math.abs(dx)>Math.abs(dy)?'x':'y';
        if(g.axis==='x'){
          if(!g.onShelf)return clearSwipe();
          shelf.style.scrollSnapType='none';
        }
      }
      if(g.axis==='x')shelf.scrollLeft=g.left+dx;
      else window.scrollTo(0,clampTop(g.top+dy));
    },passive);
    window.addEventListener('touchend',event=>{
      const g=swipe;
      if(!g||event.touches.length)return;
      const dx=g.x-event.changedTouches[0].clientX,dy=g.y-event.changedTouches[0].clientY;
      if(!g.axis&&Math.max(Math.abs(dx),Math.abs(dy))<36)return clearSwipe();
      const horizontal=g.axis?g.axis==='x':Math.abs(dx)>Math.abs(dy);
      const coast=reduced?0:Math.max(0,1-(event.timeStamp-g.time)/100)*180;
      const momentum=v=>Math.max(-2.5,Math.min(2.5,v))*coast;
      const finish=()=>{
        if(swipe!==g||!shelf.isConnected||interacting()||(!g.axis&&!stalled(g)))return;
        clearSwipe();
        if(horizontal&&g.onShelf){
          const target=g.left+dx+momentum(g.vx);
          let index=nearest(target);
          if(index===nearest(g.left)&&Math.abs(dx)>=36)index+=Math.sign(dx);
          moveTo(Math.max(0,Math.min(slides.length-1,index)));
        }else if(!horizontal){
          window.scrollTo({top:clampTop(g.top+dy+momentum(g.vy)),behavior:reduced?'instant':'smooth'});
        }
      };
      // Quick flicks can end before Safari reports the first scroll.
      if(g.axis)finish();
      else requestAnimationFrame(()=>requestAnimationFrame(finish));
    },passive);
    shelf.addEventListener('touchstart',()=>{touching=true;requested=null;clearTimeout(settleTimer);},{passive:true,signal});
    const touchEnd=event=>{touching=event.touches.length>0;if(!touching)armSettle();};
    shelf.addEventListener('touchend',touchEnd,{passive:true,signal});
    shelf.addEventListener('touchcancel',touchEnd,{passive:true,signal});
    shelf.addEventListener('dragstart',event=>event.preventDefault(),{signal});
    shelf.addEventListener('pointerdown',event=>{
      pointers.add(event.pointerId);requested=null;clearTimeout(settleTimer);
      if(event.pointerType!=='mouse'||event.button!==0)return;
      shelf.scrollTo({left:shelf.scrollLeft,behavior:'instant'});
      mouseStart=event.clientX;mouseScroll=shelf.scrollLeft;mouseDown=true;dragged=false;
    },{signal});
    shelf.addEventListener('pointermove',event=>{
      if(!mouseDown)return;
      const dx=event.clientX-mouseStart;
      if(Math.abs(dx)>5&&!dragged){dragged=true;shelf.setPointerCapture(event.pointerId);shelf.style.scrollSnapType='none';}
      if(dragged){event.preventDefault();shelf.scrollLeft=mouseScroll-dx;}
    },{signal});
    const stopDrag=event=>{
      pointers.delete(event.pointerId);
      if(!mouseDown){armSettle();return;}mouseDown=false;
      if(!dragged){armSettle();return;}
      if(shelf.hasPointerCapture(event.pointerId))shelf.releasePointerCapture(event.pointerId);
      // Keep native snapping disabled until the release animation finishes.
      moveTo(nearest());
    };
    window.addEventListener('pointerup',stopDrag,{signal});window.addEventListener('pointercancel',stopDrag,{signal});
    shelf.addEventListener('click',event=>{if(dragged){event.preventDefault();event.stopPropagation();dragged=false;}},{capture:true,signal});
    shelfResize?.disconnect();
    shelfResize=new ResizeObserver(()=>{
      if(!shelf.isConnected||!measure())return;
      if(interacting()||requested!==null){resizePending=true;return;}
      jump(books.length+selected);
    });
    shelfResize.observe(shelf);
    shelfCleanup=()=>{controller.abort();cancelAnimationFrame(pending);clearTimeout(settleTimer);shelfResize?.disconnect();shelfListener=null;};
  }
  function filteredBooks() {
    const q=query.trim().toLocaleLowerCase();
    let list=books.filter(b => (category==='全部'||theme(b)===category) && `${b.title} ${b.en} ${b.author} ${b.year} ${b.topic} ${b.subtitle}`.toLocaleLowerCase().includes(q));
    if(sort==='newest') list.sort((a,b)=>(parseInt(b.year)||0)-(parseInt(a.year)||0));
    if(sort==='oldest') list.sort((a,b)=>(parseInt(a.year)||0)-(parseInt(b.year)||0));
    return list;
  }
  function library() {
    const views=[['timeline','timeline','时间序列'],['grid','grid','图像书库'],['list','list','书目列表']];
    return `<div class="page-heading"><p class="eyebrow">THE COLLECTION</p><div class="heading-line"><h1>书库</h1><span class="tiny">${number(books.length)} VOLUMES</span></div></div>
      <form class="search-form" role="search">${svg('search')}<input type="search" name="q" value="${esc(query)}" placeholder="书名、作者、年份" aria-label="检索书名、作者、年份" autocomplete="off"><button type="button" data-action="clear" aria-label="清除搜索" ${!query?'hidden':''}>清除</button></form>
      <div class="filter-scroll" role="group" aria-label="文献主题">${categories.map(c=>`<button class="chip" data-category="${c}" aria-pressed="${category===c}">${c}</button>`).join('')}</div>
      <div class="library-view-switch" role="group" aria-label="书库排列方式">${views.map(([id,icon,label])=>`<button data-view="${id}" aria-pressed="${libraryView===id}">${svg(icon)}<span>${label}</span></button>`).join('')}</div>
      <div class="catalog-toolbar"><p id="result-count" role="status"></p><label class="sort"><select aria-label="图书排序"><option value="collection" ${sort==='collection'?'selected':''}>馆藏顺序</option><option value="newest" ${sort==='newest'?'selected':''}>出版时间 · 近到远</option><option value="oldest" ${sort==='oldest'?'selected':''}>出版时间 · 远到近</option></select></label></div>
      <div id="catalog-results"></div>${footer()}`;
  }
  function moveTimeline(step) {
    const list=filteredBooks().slice().sort((a,b)=>(parseInt(a.year)||9999)-(parseInt(b.year)||9999));
    if(!list.length)return;
    scrollTimelineTo(Math.max(0,Math.min(list.length-1,timelineIndex+step)));
    main.querySelector('.timeline-stage')?.focus({preventScroll:true});
  }
  function setTimelineActive(index) {
    const stage=main.querySelector('.timeline-stage');if(!stage)return;
    const items=[...stage.querySelectorAll('[data-timeline-index]')];if(!items.length)return;
    timelineIndex=Math.max(0,Math.min(items.length-1,index));
    const id=items[timelineIndex].dataset.timelineBook,b=books.find(book=>book.id===id);if(!b)return;
    items.forEach((item,i)=>{item.classList.toggle('is-active',i===timelineIndex);if(i===timelineIndex)item.setAttribute('aria-current','true');else item.removeAttribute('aria-current');});
    const years=[...main.querySelectorAll('[data-timeline-year]')];
    years.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.timelineYear===String(b.year))));
    const activeYear=years.find(button=>button.dataset.timelineYear===String(b.year)),yearRail=main.querySelector('.timeline-years');
    if(activeYear&&yearRail)yearRail.scrollTo({left:activeYear.offsetLeft+activeYear.offsetWidth/2-yearRail.clientWidth/2,behavior:reduced?'instant':'smooth'});
    const caption=main.querySelector('.timeline-caption');
    caption.querySelector('.eyebrow').textContent=`${number(timelineIndex+1)} / ${number(items.length)} · ${b.year}`;
    caption.querySelector('h2').textContent=b.title;
    caption.querySelector('.timeline-meta').textContent=`${b.author} · ${b.publisher}`;
    const link=caption.querySelector('.text-link');link.href=`#detail/${b.id}`;link.setAttribute('aria-label',`查看 ${b.title} 详情`);
    main.querySelector('[data-action="timeline-prev"]').disabled=timelineIndex===0;
    main.querySelector('[data-action="timeline-next"]').disabled=timelineIndex===items.length-1;
    stage.dataset.activeBook=b.id;
  }
  function scrollTimelineTo(index,behavior=reduced?'instant':'smooth') {
    const stage=main.querySelector('.timeline-stage');if(!stage)return;
    const items=[...stage.querySelectorAll('[data-timeline-index]')];if(!items.length)return;
    const next=Math.max(0,Math.min(items.length-1,index)),item=items[next];
    setTimelineActive(next);
    stage.scrollTo({left:item.offsetLeft+item.offsetWidth/2-stage.clientWidth/2,behavior});
  }
  function selectTimelineYear(value) {
    const list=filteredBooks().slice().sort((a,b)=>(parseInt(a.year)||9999)-(parseInt(b.year)||9999));
    const index=list.findIndex(book=>String(book.year)===String(value));
    if(index>=0)scrollTimelineTo(index);
  }
  function timelineMarkup(list) {
    list=list.slice().sort((a,b)=>(parseInt(a.year)||9999)-(parseInt(b.year)||9999));
    timelineIndex=Math.max(0,Math.min(list.length-1,timelineIndex));
    const b=list[timelineIndex],years=[...new Set(list.map(book=>book.year))];
    return `<section class="timeline-browser" aria-label="按出版时间浏览"><div class="timeline-years" role="group" aria-label="选择出版年份">${years.map(year=>`<button data-timeline-year="${esc(year)}" aria-pressed="${year===b.year}"><span>${esc(year)}</span></button>`).join('')}</div><div class="timeline-stage" tabindex="0" role="group" aria-label="馆藏时间轴，左右滑动浏览多本图书，也可使用方向键切换" data-active-book="${b.id}"><span class="timeline-rule" aria-hidden="true"></span><div class="timeline-track">${list.map((book,index)=>`<a class="timeline-item${index===timelineIndex?' is-active':''}" href="#detail/${book.id}" data-timeline-book="${book.id}" data-timeline-index="${index}" ${index===timelineIndex?'aria-current="true"':''} aria-label="查看 ${esc(book.title)}，${esc(book.year)}"><span class="timeline-book">${volume(book)}</span></a>`).join('')}</div></div><div class="timeline-caption" aria-live="polite"><p class="eyebrow">${number(timelineIndex+1)} / ${number(list.length)} · ${esc(b.year)}</p><h2>${esc(b.title)}</h2><p class="timeline-meta">${esc(b.author)} · ${esc(b.publisher)}</p><a class="text-link" href="#detail/${b.id}" aria-label="查看 ${esc(b.title)} 详情">查看图书详情 ${svg('chevron')}</a></div><div class="timeline-controls"><button data-action="timeline-prev" ${timelineIndex===0?'disabled':''}>${svg('back')}上一本</button><span>横向滑动书列</span><button data-action="timeline-next" ${timelineIndex===list.length-1?'disabled':''}>下一本${svg('chevron')}</button></div></section>`;
  }
  function bindTimeline() {
    const stage=main.querySelector('.timeline-stage');if(!stage)return;
    const items=[...stage.querySelectorAll('[data-timeline-index]')];
    let frame=0,resizeFrame=0;
    const nearest=()=>{
      const center=stage.getBoundingClientRect().left+stage.clientWidth/2;
      let best=0,distance=Infinity;
      items.forEach((item,index)=>{const rect=item.getBoundingClientRect(),next=Math.abs(rect.left+rect.width/2-center);if(next<distance){best=index;distance=next;}});
      return best;
    };
    stage.addEventListener('scroll',()=>{
      if(frame)return;
      frame=requestAnimationFrame(()=>{frame=0;const index=nearest();if(index!==timelineIndex)setTimelineActive(index);});
    },{passive:true});
    stage.addEventListener('keydown',event=>{
      if(['ArrowLeft','ArrowRight'].includes(event.key)){event.preventDefault();moveTimeline(event.key==='ArrowRight'?1:-1);}
      if(event.key==='Home'){event.preventDefault();scrollTimelineTo(0);}
      if(event.key==='End'){event.preventDefault();scrollTimelineTo(items.length-1);}
    });
    const resize=new ResizeObserver(()=>{cancelAnimationFrame(resizeFrame);resizeFrame=requestAnimationFrame(()=>scrollTimelineTo(timelineIndex,'instant'));});
    resize.observe(stage);
    requestAnimationFrame(()=>scrollTimelineTo(timelineIndex,'instant'));
    return ()=>{cancelAnimationFrame(frame);cancelAnimationFrame(resizeFrame);resize.disconnect();};
  }
  function updateResults() {
    const list=filteredBooks(),results=document.querySelector('#catalog-results');
    results._timelineCleanup?.();results._timelineCleanup=null;
    document.querySelector('#result-count').textContent=`${list.length} 本${query?' · 检索结果':''}`;
    document.querySelectorAll('[data-view]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.view===libraryView)));
    if(!list.length)results.innerHTML=`<div class="empty">${svg('search')}<h2>没有找到相关图书。</h2><p>试试其他书名、作者或年份，<br>也可以浏览全部馆藏。</p><button class="button outline" data-action="reset-filters">重置检索</button></div>`;
    else if(libraryView==='timeline')results.innerHTML=timelineMarkup(list);
    else if(libraryView==='list')results.innerHTML=`<ol class="catalog-list">${list.map(b=>`<li><a href="#detail/${b.id}"><span class="catalog-number">${number(books.indexOf(b)+1)}</span><span class="catalog-list-copy"><span class="catalog-list-year">${esc(b.year)}</span><h2>${esc(b.title)}</h2><span>${esc(b.author)} · ${esc(b.publisher)}</span></span>${svg('chevron')}</a></li>`).join('')}</ol>`;
    else results.innerHTML=`<div class="book-grid catalog-grid">${list.map(card).join('')}</div>`;
    document.querySelector('[data-action="clear"]').hidden=!query;
    window.ArchiveBookRenderer.observe(main);results._timelineCleanup=bindTimeline();
  }
  function detail(b,fromSpine=false) {
    const d=b.details, meta=d.meta||{};
    const intro=d.intro?.length?d.intro:[b.description];
    const paragraphs=lines=>lines.map(p=>`<p>${esc(p)}</p>`).join('');
    const metaRows=[['作者',meta['作者']||b.author],['出版年份',meta['出版年']||b.year],['出版机构',meta['出版社']||b.publisher],['ISBN',meta.ISBN],['装帧',meta['装帧']],['页数',meta['页数']],['定价',meta['定价']]].filter(([,v])=>v);
    const stories = {
      minsheng:['minsheng/mobile.html','进入民生设计交互阅读'],
      hongqi:['hongqi-revised/index.html','进入红旗设计手稿'],
      wendao:['wendao/index.html','进入问道 · 图像叙事']
    };
    const story = stories[b.id];
    const isSaved=saved.includes(b.id);
    return `<div style="--book-paper:${b.bg};--book-ink:${b.ink}"><div class="detail-top" style="color:var(--book-ink)"><a class="back-link" href="#${returnRoute}">${svg('back')}返回${returnRoute==='desk'?'阅览台':returnRoute==='library'?'书库':'书架'}</a><span class="eyebrow" style="color:inherit;opacity:.8">${number(books.indexOf(b)+1)} / DESIGN LITERATURE</span></div><div class="detail-stage">${volume(b)}</div></div>
      <div class="detail-title"><div class="detail-entry-copy"><p class="eyebrow">${esc(theme(b))} / DESIGN ARCHIVE</p><h1>${esc(b.title)}</h1><p class="author">${esc(meta['作者']||b.author)}</p><p class="subtitle">${esc(b.subtitle)}</p></div><div class="detail-actions">${story ? `<a class="button" href="${story[0]}">${story[1]}</a>` : ''}<button class="button ${isSaved?'outline':''}" data-action="save" data-id="${b.id}" aria-pressed="${isSaved}">${svg(isSaved?'check':'plus')}<span>${isSaved?'已加入阅览台':'加入阅览台'}</span></button><a class="button outline" href="#desk">查看阅览台</a></div></div>
      <dl class="meta">${metaRows.map(([label,value])=>`<dt>${esc(label)}</dt><dd>${esc(value)}</dd>`).join('')}</dl>
      <section class="detail-section"><h2><span class="eyebrow">INTRODUCTION</span>内容简介</h2><div class="prose prose-preview" id="book-intro">${paragraphs(intro)}</div><button class="expand" data-action="expand-intro" aria-expanded="false" aria-controls="book-intro"><span>展开全文</span><span aria-hidden="true">＋</span></button></section>
      <section class="detail-section">${d.bio?.length?`<details><summary>作者介绍</summary><div class="prose">${paragraphs(d.bio)}</div></details>`:''}${d.contents?.length?`<details><summary>目录 <span class="tiny">${d.contents.length} 项</span></summary><div class="prose contents">${paragraphs(d.contents)}</div></details>`:''}${d.excerpts?.length?`<details><summary>原文摘录</summary><div class="prose">${d.excerpts.map(p=>`<blockquote class="quote">${esc(p)}</blockquote>`).join('')}</div></details>`:''}${d.reviews?.length?`<details><summary>书本简评与书评</summary><div class="prose">${d.reviews.map(p=>`<blockquote class="quote">${esc(p)}</blockquote>`).join('')}</div></details>`:''}</section>
      <section class="section"><div class="section-head"><h2>关联阅读</h2><a href="#library" class="text-link">全部图书 ${svg('chevron')}</a></div><div class="book-grid">${books.filter(x=>x.id!==b.id).sort((x,y)=>(theme(y)===theme(b))-(theme(x)===theme(b))).slice(0,2).map(card).join('')}</div></section>${footer()}`;
  }
  function bindDetailModel(b) {
    const stage=main.querySelector('.detail-stage');if(!stage)return;
    const model=stage.querySelector('.rendered-volume');let canvas;
    const canRead=['hongqi','wendao','minsheng'].includes(b.id);
    let angle=.12,tilt=.025,start=null,suppressClick=false,frame=0;
    const paint=()=>{frame=0;canvas=model.querySelector('canvas');if(!canvas)return;canvas.dataset.angle=String(angle);canvas.dataset.tilt=String(tilt);window.ArchiveBookRenderer.draw(canvas,b);};
    const schedule=()=>{if(!frame)frame=requestAnimationFrame(paint);};
    stage.tabIndex=0;stage.setAttribute('role',canRead?'button':'group');
    stage.setAttribute('aria-label',`${b.title}立体模型，可拖动旋转${canRead?'，轻触打开仿真翻页':''}`);
    stage.insertAdjacentHTML('beforeend',`<span class="detail-model-hint">${canRead?'拖动旋转 · 轻触翻页':'拖动旋转 · 查看装帧'}</span>`);
    const openReader=()=>{if(!canRead||!window.ArchiveBookReader)return;window.current=`detail/${b.id}`;window.ArchiveBookReader.mount(model);};
    stage.addEventListener('pointerdown',event=>{
      if(event.button!==0||document.body.classList.contains('hk-reader-active'))return;
      start={id:event.pointerId,x:event.clientX,y:event.clientY,lastX:event.clientX,lastY:event.clientY,dragging:false};
    });
    stage.addEventListener('pointermove',event=>{
      if(!start||start.id!==event.pointerId)return;
      if(!start.dragging&&Math.hypot(event.clientX-start.x,event.clientY-start.y)>7){start.dragging=true;stage.setPointerCapture(event.pointerId);suppressClick=true;}
      if(!start.dragging)return;
      event.preventDefault();angle=Math.max(-1.2,Math.min(1.05,angle+(event.clientX-start.lastX)*.007));tilt=Math.max(-.32,Math.min(.38,tilt+(event.clientY-start.lastY)*.004));
      start.lastX=event.clientX;start.lastY=event.clientY;schedule();
    },{passive:false});
    const finish=event=>{
      if(!start||start.id!==event.pointerId)return;
      if(start.dragging&&stage.hasPointerCapture(event.pointerId))stage.releasePointerCapture(event.pointerId);
      if(start.dragging)setTimeout(()=>{suppressClick=false;},0);
      start=null;
    };
    stage.addEventListener('pointerup',finish);stage.addEventListener('pointercancel',finish);
    stage.addEventListener('click',event=>{
      if(suppressClick){event.preventDefault();event.stopPropagation();suppressClick=false;return;}
      if(canRead){event.preventDefault();openReader();}
    });
    stage.addEventListener('keydown',event=>{
      const directions={ArrowLeft:[-.1,0],ArrowRight:[.1,0],ArrowUp:[0,-.06],ArrowDown:[0,.06]};
      if(directions[event.key]){event.preventDefault();const [x,y]=directions[event.key];angle=Math.max(-1.2,Math.min(1.05,angle+x));tilt=Math.max(-.32,Math.min(.38,tilt+y));paint();}
      else if(canRead&&['Enter',' '].includes(event.key)){event.preventDefault();openReader();}
    });
    paint();
  }
  function desk() {
    const list=saved.map(id=>books.find(b=>b.id===id)).filter(Boolean);
    return `<div class="page-heading"><p class="eyebrow">YOUR READING DESK</p><div class="heading-line"><h1>阅览台</h1><span class="tiny">${number(list.length)} 本已保存</span></div><p class="desk-intro">把感兴趣的图书留在这里，<br>继续你的阅读。</p></div>${list.length?`<div class="desk-list">${list.map(b=>`<article class="desk-item"><a href="#detail/${b.id}" class="card-art" aria-label="打开 ${esc(b.title)}">${volume(b)}</a><div class="desk-info"><a href="#detail/${b.id}"><h2>${esc(b.title)}</h2></a><p>${esc(b.year)} · ${esc(b.author)}</p><a class="text-link" href="#detail/${b.id}">继续阅读 ${svg('chevron')}</a><button class="remove" data-action="remove" data-id="${b.id}" aria-label="移除 ${esc(b.title)}">移除</button></div></article>`).join('')}</div><p class="section-note">保存记录保留在当前浏览器。</p>`:`<div class="empty">${svg('desk')}<h2>留一本，下次读。</h2><p>在图书详情页点击「加入阅览台」，<br>就能在这里找到它。</p><a class="button" href="#library">浏览书库</a></div>`}${footer()}`;
  }
  function render(restore=false) {
    const [hash, params] = location.hash.slice(1).split('?');
    const aliases = {search:'library', shelf:'desk'};
    const requested = aliases[hash] || hash || 'home';
    if (requested === 'library' && params) query = new URLSearchParams(params).get('q') || '';
    const showAbout=requested==='about';
    const previous=route;
    if(['home','library','desk'].includes(previous)&&requested.startsWith('detail/')) returnRoute=previous;
    route=showAbout?'home':requested;
    if(!['home','library','desk'].includes(route)&&!books.some(b=>route===`detail/${b.id}`)) route='home';
    const b=books.find(b=>route===`detail/${b.id}`);
    const enterIntroduction=!!b&&spineEntry===b.id;
    spineEntry='';
    shelfCleanup?.();
    shelfCleanup=null;
    introObserver?.disconnect();
    window.ArchiveSpines?.cleanup();
    bookTheme(b);
    main.innerHTML=route==='home'?home():route==='library'?library():route==='desk'?desk():detail(b,enterIntroduction);
    navigation();
    document.title=b?`${b.title} / DRC`:`${({home:'首页',library:'书库',desk:'阅览台'})[route]} / 设计文献研究中心`;
    if(route==='home'){bindShelf();bindIntroduction();}
    window.ArchiveBookRenderer.observe(main);
    if(b) bindDetailModel(b,enterIntroduction);
    if(route==='library') {
      updateResults();
      const input=main.querySelector('input');
      input.addEventListener('input',()=>{query=input.value;updateResults();});
      main.querySelector('form').addEventListener('submit',e=>{e.preventDefault();input.blur();});
      main.querySelector('select').addEventListener('change',e=>{sort=e.target.value;updateResults();});
    }
    if(!restore) window.scrollTo(0,route.startsWith('detail/')&&previous!=='desk'?0:(scrollPositions.get(route)||0));
    if(enterIntroduction) window.scrollTo(0,0);
    if(showAbout&&!restore) main.querySelector('.research-center')?.scrollIntoView({block:'start'});
    if(previous&&previous!==route) main.focus({preventScroll:true});
    if(enterIntroduction) window.dispatchEvent(new CustomEvent('archive:detail-ready',{detail:{id:b.id}}));
  }
  function toast(message) {
    const el=document.querySelector('#toast');el.textContent=message;el.classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('visible'),2400);
  }
  function persist(message) {
    try { localStorage.setItem(storageKey,JSON.stringify(saved)); }
    catch { toast('当前浏览器无法保存，修改仅在本次浏览生效。'); return; }
    toast(message);
  }
  document.addEventListener('click',event=>{
    if(event.target.closest('.skip')){event.preventDefault();main.focus();main.scrollIntoView({block:'start'});return;}
    const anchor=event.target.closest('a[href^="#"]');
    if(anchor) scrollPositions.set(route,scrollY);
    const filter=event.target.closest('[data-category]');
    if(filter){category=filter.dataset.category;document.querySelectorAll('[data-category]').forEach(c=>c.setAttribute('aria-pressed',String(c===filter)));updateResults();return;}
    const view=event.target.closest('[data-view]');
    if(view){libraryView=view.dataset.view;timelineIndex=0;updateResults();main.querySelector(`[data-view="${libraryView}"]`)?.focus({preventScroll:true});return;}
    const year=event.target.closest('[data-timeline-year]');
    if(year){selectTimelineYear(year.dataset.timelineYear);return;}
    const button=event.target.closest('[data-action]');if(!button)return;
    const action=button.dataset.action;
    if(action==='timeline-prev'||action==='timeline-next'){moveTimeline(action==='timeline-next'?1:-1);return;}
    if(action==='previous'||action==='next') shelfListener?.(action==='next'?1:-1);
    if(action==='search') {
      scrollPositions.set(route,scrollY);
      if(route!=='library') location.hash='library';
      requestAnimationFrame(()=>{const input=document.querySelector('input[type="search"]');input?.focus();input?.scrollIntoView({block:'nearest'});});
    }
    if(action==='clear'||action==='reset-filters') {
      query='';if(action==='reset-filters')category='全部';
      document.querySelector('input').value='';
      document.querySelectorAll('[data-category]').forEach(c=>c.setAttribute('aria-pressed',String(c.dataset.category===category)));
      updateResults();document.querySelector('input').focus();
    }
    if(action==='expand-intro') {
      const expanded=button.getAttribute('aria-expanded')!=='true';
      button.setAttribute('aria-expanded',String(expanded));document.querySelector('#book-intro').classList.toggle('prose-preview',!expanded);
      button.innerHTML=`<span>${expanded?'收起全文':'展开全文'}</span><span aria-hidden="true">${expanded?'−':'＋'}</span>`;
    }
    if(action==='save') {
      const id=button.dataset.id;
      if(!saved.includes(id)){saved.push(id);navigation();button.setAttribute('aria-pressed','true');button.classList.add('outline');button.innerHTML=`${svg('check')}<span>已加入阅览台</span>`;persist('已加入阅览台');}else{toast('这本书已在阅览台');}
    }
    if(action==='remove') {
      saved=saved.filter(id=>id!==button.dataset.id);const y=scrollY;render(true);window.scrollTo(0,y);persist('已从阅览台移除');
    }
  });
  window.addEventListener('hashchange',()=>render());
  window.addEventListener('scroll',()=>scrollPositions.set(route,scrollY),{passive:true});
  history.scrollRestoration='manual';
  render();
  // The main site's portal embeds the library. Standalone previews use the ordinary link.
  if (window.frameElement?.id === 'library' || (parent !== window && window.name === 'drc-library')) {
    window.addEventListener('message', event => {
      if (event.source !== parent || event.data?.type !== 'drc:route') return;
      const term = event.data.query || '';
      location.hash = event.data.about ? 'about' : term ? 'library?q=' + encodeURIComponent(term) : 'home';
    });
    parent.postMessage({type:'drc:library-ready'}, '*');
    document.querySelector('.sphere-link').addEventListener('click', event => {
      event.preventDefault();
      parent.postMessage({type:'drc:open-sphere'}, '*');
    });
  }
})();
