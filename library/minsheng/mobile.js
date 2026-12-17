(() => {
  const {chapters, cases} = window.MINSHENG_STORY;
  const byId = id => document.getElementById(id);
  const number = value => String(value).padStart(2, '0');
  const directory = byId('directory');
  const viewer = byId('viewer');
  const area = byId('image-area');
  const image = byId('large');
  const sections = [];
  let selected, page;

  function element(tag, text) {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  }

  function showDirectory(index) {
    const groups = [...directory.querySelectorAll('details')];
    groups.forEach((group, i) => { group.open = i === index; });
    directory.showModal();
    directory.scrollTop = 0;
  }

  for (const [i, chapter] of chapters.entries()) {
    const group = document.createElement('details');
    group.append(element('summary', '第' + '一二三四'[i] + '章　' + chapter.title));
    if (i) group.append(element('p', '本章已收录目录，正文暂未提供。'));
    for (const [index, item] of chapter.items.entries()) {
      const row = element(item.available ? 'a' : 'div', item.title);
      row.append(element('small', item.page));
      if (item.available) {
        row.href = '#case-' + index;
        row.onclick = () => directory.close();
      }
      group.append(row);
    }
    byId('chapters').append(group);
  }

  function setZoom(expanded) {
    area.classList.toggle('expanded', expanded);
    byId('zoom').textContent = expanded ? '还原' : '放大';
    area.scrollTo(0, 0);
  }

  function showImage(item, originalPage = null) {
    selected = item;
    page = originalPage;
    const original = page !== null;
    const title = original ? '原书第 ' + page + ' 页' : item.title;
    byId('caption').textContent = title;
    byId('prev').hidden = byId('forward').hidden = !original;
    byId('prev').disabled = page <= item.page;
    byId('forward').disabled = page >= item.end;
    setZoom(false);
    image.alt = title;
    image.removeAttribute('src');
    if (!viewer.open) viewer.showModal();
    if (!original) {
      image.src = item.image;
      return;
    }
    const key = 'ms-page-' + page;
    if (window.minshengImages?.[key]) {
      image.src = window.minshengImages[key];
      return;
    }
    const script = document.createElement('script');
    script.src = 'pages/' + key + '.js';
    script.onload = () => {
      if (page === originalPage) image.src = window.minshengImages[key];
      script.remove();
    };
    script.onerror = () => {
      if (page === originalPage) image.alt = '原页加载失败，请重新打开';
      script.remove();
    };
    document.head.append(script);
  }

  for (const [index, item] of cases.entries()) {
    const section = document.createElement('article');
    section.id = 'case-' + index;
    const figure = document.createElement('figure');
    const enlarge = document.createElement('button');
    enlarge.setAttribute('aria-label', '放大' + item.title);
    const photo = new Image();
    photo.alt = item.title;
    photo.loading = index ? 'lazy' : 'eager';
    photo.src = item.image;
    enlarge.append(photo);
    enlarge.onclick = () => showImage(item);
    const caption = element('figcaption', number(index + 1) + '　' + item.kicker);
    caption.append(element('span', '放大 ↗'));
    figure.append(enlarge, caption);
    section.append(figure, element('h2', item.title), element('small', '本站导读'));
    for (const paragraph of item.paragraphs) section.append(element('p', paragraph));
    const source = element('button', '阅读原书　' + item.page + '–' + item.end + ' 页 ↗');
    source.className = 'source';
    source.onclick = () => showImage(item, item.page);
    section.append(source);
    byId('cases').append(section);
    sections.push(section);
  }

  byId('contents').onclick = () => showDirectory(0);
  byId('next').onclick = () => showDirectory(1);
  byId('prev').onclick = () => showImage(selected, page - 1);
  byId('forward').onclick = () => showImage(selected, page + 1);
  byId('zoom').onclick = image.onclick = () => setZoom(!area.classList.contains('expanded'));
  for (const dialog of [directory,viewer]) {
    dialog.querySelector('.bar button').onclick = () => dialog.close();
  }
  const progress = byId('progress');
  function updateProgress() {
    const active = sections.findLastIndex(section => section.getBoundingClientRect().top < innerHeight * .5);
    progress.textContent = number(Math.max(1, active + 1)) + ' / ' + cases.length;
  }
  addEventListener('scroll', updateProgress, {passive:true});
  addEventListener('resize', updateProgress);
  updateProgress();
  if (location.hash === '#directory') showDirectory(0);
})();
