// ECNU & MCDA — editorial prototype edition.
const palette7=[['#ede8df','#232823'],['#242936','#f0ede4'],['#f1ede2','#262821'],['#cbd9d3','#202e29'],['#843e30','#fff2df'],['#c1cdd0','#233035'],['#183544','#f3f0e7'],['#e8e5ec','#302c38'],['#e2c5cc','#38242b'],['#dfc89f','#382d20'],['#792c28','#fff1df']];
const metadata7=[
['沈榆','2024','上海人民美术出版社','中国自主设计的知识建构、历史经验与理论自觉','本书将设计置于中国社会现代转型的历史进程之中，围绕知识生产、器物实践与文化主体性展开讨论。通过图像材料、工业产品与日常生活之间的联系，考察中国自主设计形成的条件及其思想资源。','设计史研究者，研究关注中国近现代设计、工业文化与设计知识的本土建构。'],
['沈榆','2021','上海人民美术出版社','从器物实践走向现代设计观念','本书以观念的生成和转换为主线，将现代设计的发展放回教育、生产与社会生活的具体语境。研究既关注概念的流动，也重视图像、产品和制度所构成的历史证据，呈现现代设计在中国的多重面向。','长期从事中国设计史与设计理论研究，关注设计观念与社会文化之间的互动。'],
['刘佳 编','2020','中国科学技术出版社','以百年工业实践理解中国设计的现代转型','从工业产品、制造技术到消费生活，本书以跨时期的材料串联中国民族工业设计的演进。通过产品形态与生产条件的对读，讨论设计如何在产业发展与社会需求之间建立联系，并在具体实践中形成自身的方法。','编者关注工业设计史、产品档案与物质文化研究，重视文献材料和实物观察的互证。'],
['Yu Shen · Shaonong Wei','2022','Design & Material Culture','一座城市的制造记忆与日常生活','以上海制造的日常物件为观察入口，本书将产品、品牌、工艺与城市经验并置。从相机、自行车到家用电器，器物既记录技术的更新，也保留人们对生活方式的想象。通过不同尺度的材料，重新理解设计与城市现代性的关系。','编者从设计史与城市文化的交叉视角展开研究，关注工业遗产与日常器物的叙事潜能。'],
['Xianya Xu','2017','libreriauniversitaria.it','从产业身份到展览传播','本书围绕企业博物馆的身份表达与展览传播展开分析。通过收藏、空间和叙事的关系，讨论产业知识如何转化为公众可理解的文化经验，并进一步考察企业历史在当代展示中的组织方式。','作者关注博物馆、展示设计与传播研究，探索产业文化在空间中的呈现方式。'],
['陈澜 著 · 魏劭农 主编','2019','上海人民美术出版社','中国广告设计百年档案','本书选取具有代表性的历史广告，从图像、文案、媒介与商品的关系出发，讨论广告传播从信息告知到观念说服的转变。材料中的日常经验与消费想象，构成理解中国现代视觉文化的重要线索。','作者研究关注广告设计与视觉文化，采用图像分析与历史语境相结合的方法整理传播材料。'],
['徐江','2023','中国科学技术出版社','设计科学的知识结构与关联网络','本书以知识组织为切入点，梳理设计科学的研究议题、概念关系与方法谱系。通过对知识结构的图谱化表达，呈现不同研究方向之间的联系，并讨论设计作为综合性学科的开放边界。','作者从事设计研究与知识组织研究，关注学术文献、研究方法与学科结构之间的关系。'],
['徐江','2022','上海交通大学出版社','设计研究的学术脉络与方法视野','围绕设计研究的学术演进，本书将研究议题、代表性方法与知识网络相互对照。通过结构化的梳理，帮助读者理解不同研究传统的联系，并为进一步的文献阅读和问题建构提供路径。','作者关注设计学术研究的方法与知识体系，重视文献分析、学术史与研究实践的结合。'],
['刘瑛 · 沈榆','2023','上海人民美术出版社','宣传画里的新中国女性形象','本书将女性形象置于新中国宣传画的视觉叙事中，围绕劳动、家庭、教育与公共生活展开阅读。通过人物姿态、画面构成与时代语境之间的关系，讨论图像如何塑造社会角色与生活理想。','作者从设计史与图像文化研究出发，关注宣传画、社会生活和视觉表达之间的关系。'],
['沈榆 · 孙青','2023','上海人民美术出版社','从宣传画里看新中国发展之路','本书以宣传画为历史材料，从生产建设、社会生活与时代精神等层面展开研究。通过图像叙事与历史语境的交叉阅读，呈现新中国发展进程中的视觉表达及其文化内涵。','作者长期参与宣传画的整理与研究，关注中国近现代视觉文化、出版与设计史。'],
['林晶晶','2021','江苏凤凰美术出版社','一部轿车的设计使命','本书以红旗轿车的设计实践为线索，结合历史图像、造型手稿与产品档案，讨论工业设计与国家形象之间的关系。从车身比例到细节构造，设计既回应生产技术的条件，也承载特定时期的文化表达与社会期待。','作者关注中国汽车设计史与工业设计文献，研究强调手稿、实物与历史叙事之间的互证。']
];
referenceBooks.push({id:'hongqi',title:'红旗：一部轿车的设计使命',en:'HONGQI / A DESIGN MISSION',cover:10,type:'图书',topic:'工业设计',code:'11'});
referenceBooks.forEach((d,i)=>{const [author,year,publisher,subtitle,description,bio]=metadata7[i];Object.assign(d,{author,year,publisher,subtitle,description,bio,bg:palette7[i][0],ink:palette7[i][1]});});
collection.splice(0,collection.length,...referenceBooks);shelfBooks.splice(0,shelfBooks.length,...referenceBooks);
let selected7=0,libraryMode7='grid',libraryIndex7=0,observer7;
const dimensions7=atlasDimensions6.concat([[1086,1448]]);
const shelfAtlas7=d=>'assets/books/thumbs/book-'+d.cover+'.webp';
const asset7=d=>current.split('?')[0]==='detail/'+d.id ? 'assets/books/book-'+d.cover+'.webp' : shelfAtlas7(d);
function book(d) { return volume7(referenceBooks.find(x => x.id === d.id) || referenceBooks[0]); }
function introductionMarkup(){
  const spines = [[10,77,2], [0,86,2], [1,64,0], [2,78,0], [3,96,0], [4,72,0], [5,88,0], [6,100,0], [7,80,-6], [9,84,-5]];
  return `<section class="center7"><div class="spine-sculpture7">${spines.map(([index,height,tilt],i)=>{
    const d = referenceBooks[index];
    const [w,h] = dimensions7[d.cover];
    const delay = i > 0 && i < 9 ? `--delay:${(i - 1) * 80}ms;` : '';
    return `<a class="sculpture-book7 reveal7" style="--spine-ratio8:${w*.1/h};${delay}--height:${height}%;--tilt:${tilt}deg" href="#detail/${d.id}">${face7(d,true)}</a>`;
  }).join('')}</div><div class="center-copy7"><div class="center-heading7 reveal7"><span>关于文献中心</span><span lang="en">ABOUT MCDA</span></div>${[['机构','华东师范大学设计学院<br>中国近现代设计文献中心<br><span lang="en">Modern Chinese Design Archives</span>'],['研究视野','以设计文献为线索，连接器物、图像与社会生活，理解中国近现代设计的历史经验。'],['文献与实践','从工业产品、广告与宣传画到造型手稿，让出版、研究与展示形成持续的对话。'],['数字阅览','以数字化整理和多模态交互，为文献建立新的阅读入口，在材料之间发现关联。']].map(([a,b])=>`<div class="center-row7 reveal7"><span>${a}</span><p>${b}</p></div>`).join('')}</div></section>`;}
function moveShelf7(n){selectShelf7(selected7+n);}
function detailTemplate(d){return `<section class="detail7" style="--paper7:${d.bg};--ink7:${d.ink}"><div class="detail-top7"><a href="#home">← 返回书架</a><span>${d.code} / DESIGN LITERATURE</span></div><div class="detail-object7">${volume7(d,true)}</div><div class="detail-editorial7"><aside class="detail-meta7"><p>${d.en}</p><h1>${d.title}</h1><p>${d.author} 著</p><dl><dt>出版年份</dt><dd>${d.year}</dd><dt>出版机构</dt><dd>${d.publisher}</dd><dt>文献主题</dt><dd>${d.subtitle}</dd><dt>装帧</dt><dd>精装 / 图文研究</dd></dl><button class="save-book7" onclick="saveBook7('${d.id}')">加入阅览台 ＋</button>${d.id==='hongqi'||d.id==='industry'?`<a class="case-link7" href="${d.id==='hongqi'?'hongqi.html?chapter=ca71':'#read/chair'}">${d.id==='hongqi'?'进入红旗设计手稿':'进入工业设计 · 相机结构'}<span>↗</span></a>`:''}</aside><article class="detail-text7"><section class="reveal7"><span>01 / 书本介绍</span><h2>${d.subtitle}</h2><p>${d.description}</p></section><section class="reveal7"><span>02 / 内容导读</span><h2>从文献出发，重新理解设计</h2><p>本书通过历史材料的整理与视觉分析，将设计置于技术、文化与社会之间加以考察。阅读时，可以从具体的图像与器物入手，对照其生产语境、使用方式与传播路径，逐步建立对研究主题的整体认识。</p><p>文献既是历史的记录，也是提出问题的起点。图像的选择、材料的编排与叙述的结构，共同构成理解设计实践的方法。由此，个别案例得以进入更广阔的知识网络，形成跨越时间的对话。</p></section><section class="reveal7"><span>03 / 作者与研究</span><h2>${d.author}</h2><p>${d.bio}</p></section><section class="reveal7"><span>04 / 阅读线索</span><div class="contents7"><p>设计的历史语境</p><p>图像、器物与日常生活</p><p>生产技术与视觉表达</p><p>文献研究的方法与延伸</p></div></section></article></div><section class="related7 reveal7"><div class="related-heading7"><h2>关联阅读</h2><a href="#search">全部图书 ↗</a></div><div>${referenceBooks.filter(b=>b!==d).slice(0,4).map(b=>`<a href="#detail/${b.id}"><div>${volume7(b)}</div><h3>${b.title}</h3><p>${b.year} / ${b.author}</p></a>`).join('')}</div></section></section>`;}
function saveBook7(id){if(!saved.some(x=>x.id===id)){saved.push({id,route:'detail/'+id,note:'',y:0,time:Date.now()});persist();}const b=$('.save-book7');if(b)b.textContent='已加入阅览台 ✓';}
function desk7(){const list=saved.map(x=>referenceBooks.find(d=>d.id===x.id)).filter(Boolean);return `<section class="desk7"><header><p>READING DESK</p><h1>阅览台</h1></header>${list.length?`<div class="library-grid7">${list.map(d=>`<div class="library-card7"><a href="#detail/${d.id}"><div>${volume7(d)}</div><h2>${d.title}</h2></a><button onclick="saved=saved.filter(x=>x.id!=='${d.id}');persist();render7()">移除 ×</button></div>`).join('')}</div>`:'<p class="desk-empty7">把感兴趣的图书留在这里，继续你的阅读。<a href="#search">浏览书库 ↗</a></p>'}</section>`;}
function closeSearch() { archiveNavigation.closeSearch(); }
function observe7(){observer7?.disconnect();observer7=new IntersectionObserver(entries=>entries.forEach(e=>{if(e.isIntersecting){e.target.classList.add('visible7');observer7.unobserve(e.target)}}),{threshold:.12});$$('.reveal7').forEach(el=>observer7.observe(el));}
libraryRuntime.onBind(function bindPageControls() {
  const shelf=$('.shelf-space7');if(shelf){let x=0;shelf.onpointerdown=e=>x=e.clientX;shelf.onpointerup=e=>{if(Math.abs(e.clientX-x)>50)moveShelf7(Math.sign(x-e.clientX));};shelf.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();moveShelf7(e.key==='ArrowRight'?1:-1)}};shelf.onwheel=e=>{if(Math.abs(e.deltaX)>Math.abs(e.deltaY)||e.shiftKey){e.preventDefault();moveShelf7(Math.sign(e.deltaX||e.deltaY))}};}const orbit=$('.library-orbit7');if(orbit){let stamp=0;const step=n=>{libraryIndex7=Math.max(0,Math.min(10,libraryIndex7+n));render7()};orbit.onwheel=e=>{e.preventDefault();if(Date.now()-stamp>350){stamp=Date.now();step(Math.sign(e.deltaY||e.deltaX))}};orbit.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();step(e.key==='ArrowRight'?1:-1)}};}observe7();
});
function renderLibraryPage() {
  document.body.classList.remove('is-reader', 'is-archive', 'read-dark');
  const path = current.split('?')[0];
  const book = referenceBooks.find(item => item.id === path.split('/')[1]);
  document.body.classList.toggle('custom7', !/^(read|topic|gallery|source)\//.test(path));
  $('.site-header').innerHTML = archiveNavigation.header();
  if (path === 'home') app.innerHTML = home7();
  else if (path === 'search') app.innerHTML = library7();
  else if (path === 'shelf') app.innerHTML = desk7();
  else if (path.startsWith('detail/') && book) app.innerHTML = details7(book);
  else return renderCaseRoute();

  const titles = { home: '首页', search: '书库', shelf: '阅览台' };
  document.title = (book?.title || titles[path] || '文献阅览') + ' / ECNU & MCDA';
  libraryRuntime.bindPage();
}

// 初次渲染由 stable-entry.js 在所有模块就绪后触发。
function render7() {
  if (window.archiveBootPending) return;
  renderLibraryPage();
  syncDetailTheme();
}
const render = render7;
function changeRoute(){const next=location.hash.slice(1)||'home';const update=()=>{current=next;if(next.includes('?'))query=new URLSearchParams(next.split('?')[1]).get('q')||'';render7();scrollTo({top:0,behavior:'instant'});};if(document.startViewTransition&&!reduced())document.startViewTransition(update);else update();}
window.addEventListener('hashchange',changeRoute);
$('footer').innerHTML='<div class="footer7"><span>ECNU & MCDA</span><span>中国近现代设计文献中心</span><span>Modern Chinese Design Archives / 2026</span></div>';
startArchive();
