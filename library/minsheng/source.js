(()=>{'use strict';const $=s=>document.querySelector(s);let page=1,start=1,end=88;function show(){const image=$('#ms-source-image');
 const key='ms-page-'+page;
 image.removeAttribute('src');
 if (window.minshengImages?.[key]) {
  image.src=window.minshengImages[key];
 } else {
  const script=document.createElement('script');
  script.src='pages/'+key+'.js';
  script.onload=()=>{
   if ('ms-page-'+page===key) image.src=window.minshengImages[key];
   script.remove();
  };
  script.onerror=()=>{
   if ('ms-page-'+page===key) image.alt='原页加载失败，请重新打开';
   script.remove();
  };
  document.head.append(script);
 }
 image.alt='原书第'+page+'页';$('#ms-source-page').textContent=String(page).padStart(3,'0')+' / '+String(end).padStart(3,'0');$('#ms-source-prev').disabled=page<=start;$('#ms-source-next').disabled=page>=end;}
$('#ms-source-open').onclick=()=>{const key=$('#large').dataset.key||'c01',item=window.MINSHENG_STORY.cases[Number(key.slice(1))-1];if(!item)return;page=start=item.page;end=item.end;$('#ms-source-title').textContent=item.title;show();$('#ms-source').showModal();};$('#ms-source-prev').onclick=()=>{page=Math.max(start,page-1);show();};$('#ms-source-next').onclick=()=>{page=Math.min(end,page+1);show();};$('#ms-source-close').onclick=()=>$('#ms-source').close();
})();
