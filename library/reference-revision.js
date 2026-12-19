dimensions7[6]=[989,1261];
// 站点标识与导航分开构造，避免拼装旧版导航再用正则替换。
function libraryBrand() { return '<a href="#home" class="brand7" aria-label="关于中国近现代设计文献中心 · MCDA · Modern Chinese Design Archives"><span class="mcda-logo" aria-hidden="true"></span></a>'; }

libraryRuntime.onBind(function bindLibraryToolbar() {
 const library=document.querySelector('.library7');
 document.body.classList.toggle('library-reference23',!!library);
 if(!library)return;
 const toolbar=library.querySelector('.library-toolbar7');
 if(!toolbar)return;
 const icons=[
 '<path d="M19 5h6v6M9 27H3v-6" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="14" cy="16" r="1.6" fill="currentColor"/>',
 [5,16,27].map(y=>[5,16,27].map(x=>'<circle cx="'+x+'" cy="'+y+'" r="1.8" fill="currentColor"/>').join('')).join(''),
 '<path d="M3 4h26M3 16h26M3 28h26" fill="none" stroke="currentColor" stroke-width="1.7"/>'
 ];
 toolbar.querySelectorAll('button').forEach((b,i)=>{b.innerHTML='<svg viewBox="0 0 32 32" aria-hidden="true">'+icons[i]+'</svg>';b.setAttribute('aria-pressed',String(b.classList.contains('active')));});
 document.querySelector('.site-header .brand7').after(toolbar);
});
function flat8(d){
 if(d.id!=='science')return atlasFront(d);
 return '<svg class="flat8" viewBox="0 0 883 1261" preserveAspectRatio="xMidYMid meet" role="img" aria-label="'+esc(d.title)+'"><image href="assets/books/thumbs/science-front.webp" width="883" height="1261"/></svg>';
};
