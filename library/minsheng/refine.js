(()=>{
const y=document.createElement('span');y.id='current-year';y.textContent='01';document.querySelector('#timeline').append(y);
const names=["共和国诞生：设计启航","社会主义建设：设计探索","改革开放：设计赋能","走进新时代：设计创新"];
const cover=document.querySelector('#chapter-cover')||document.createElement('nav');cover.replaceChildren();cover.id='chapter-cover';cover.setAttribute('aria-label','选择民生设计章节');
const photo='assets/chapter-collage-cutout.svg';
names.forEach((name,i)=>{const b=document.createElement('button');b.className='chapter-strip';b.style.setProperty('--i',i);b.setAttribute('aria-label',`第${i+1}章 ${name}`);const im=document.createElement('img');im.src=photo;im.alt='民生设计器物图像拼接';const label=document.createElement('span');label.textContent="";b.append(im,label);b.onclick=async()=>{if(i!==0){window.hongqiChapter(i+1);return}await window.minshengStart();};window.minshengStart=async()=>{if(cover.dataset.entering)return;cover.dataset.entering='true';try{
const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;
const wait=ms=>new Promise(resolve=>setTimeout(resolve,reduced?0:ms));
cover.classList.add('text-leaving19');
await window.hongqiReady;
window.hongqiEnter();
await wait(120);
cover.classList.add('leaving');
await wait(680);
document.body.classList.add('image-enter19');
document.body.classList.remove('in-directory');
cover.hidden=true;
const pictures=document.querySelector('#pictures');
const imageAnimation=reduced?null:pictures.animate([{translate:'0 65vh',opacity:0},{translate:'0 0',opacity:1}],{duration:700,easing:'cubic-bezier(.22,1,.36,1)',fill:'both'});
const ui=[...document.querySelectorAll('#copy,#date,#bottom,#nodes,#chapters,#start-hint')];
const fades=reduced?[]:ui.map(el=>el.animate([{opacity:0},{opacity:1}],{duration:520,delay:90,easing:'ease-out',fill:'both'}));
document.body.classList.remove('image-enter19');
await Promise.all([...fades,imageAnimation].filter(Boolean).map(a=>a.finished));
[...fades,imageAnimation].filter(Boolean).forEach(a=>a.cancel());
delete cover.dataset.entering;
}catch(error){delete cover.dataset.entering;console.error(error)}};cover.append(b)});
const heading=document.createElement('header');heading.className='directory-heading13';heading.innerHTML='<h1>共和国100个经典民生设计</h1><p>林晶晶 · 江苏凤凰美术出版社 · 2024</p>';cover.append(heading);
const hint=document.createElement('aside');hint.className='directory-hint13';hint.setAttribute('aria-live','polite');cover.append(hint);
const summaries=["1949—1959年 · 17个案例。点击进入本章图像叙事。","1960—1978年 · 31个案例。点击查看原书目录。","1979—2011年 · 27个案例。点击查看原书目录。","2012年至今 · 25个案例。点击查看原书目录。"];
cover.querySelectorAll('.chapter-strip').forEach((b,i)=>{b.onmouseenter=b.onfocus=()=>{hint.innerHTML='<h2>'+names[i]+'</h2><p>'+summaries[i]+'</p>';hint.classList.add('visible');};b.onmouseleave=b.onblur=()=>hint.classList.remove('visible');});document.body.append(cover);document.documentElement.classList.remove('story-boot');document.body.classList.add('in-directory');window.scrollTo({top:0,behavior:'instant'});
const back=document.createElement('button');back.id='directory-return';back.textContent='章节目录';back.onclick=()=>{cover.hidden=false;cover.classList.remove('leaving');document.body.classList.add('in-directory');};/* The compact left menu remains the chapter navigation. */
document.querySelectorAll('#chapters button').forEach((b,i)=>{b.innerHTML='<span>0'+(i+1)+'</span> '+['启航','探索','赋能','创新'][i]+'<i></i>';});
})();
