(() => {
  'use strict';

  const mobile = matchMedia('(max-width: 760px)');
  const sphere = document.querySelector('#sphere');
  const library = document.querySelector('#library');
  const frames = new Set();
  const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
  const resetDelay = 50;
  let center = null;
  let requestId = 0;
  let busy = false;
  let queuedReturn = false;

  // 双击本地 HTML 时来源可能为 null，接收消息时按已注册的窗口识别发送方。
  function send(frame, type, data = {}) {
    frame.contentWindow.postMessage({ type, ...data }, '*');
  }

  function sendViewport(frame) {
    send(frame, 'drc:viewport', { width: window.innerWidth });
  }

  function register(frame) {
    frames.add(frame);
    frame.addEventListener('load', () => {
      if (frame.isConnected) sendViewport(frame);
    });
  }

  function activate(target, focus = true) {
    send(sphere, 'drc:sphere-visible', { visible: target === sphere });
    for (const frame of frames) {
      const active = frame === target;
      frame.classList.toggle('active', active);
      frame.inert = !active;
      if (active) frame.removeAttribute('aria-hidden');
      else frame.setAttribute('aria-hidden', 'true');
    }
    if (focus) target.contentWindow.focus();
  }

  // iframe 的 load 可能只是布局重定向，等子页面发出 ready 再切换。
  function createSlot(frame, url) {
    let resolve;
    const ready = new Promise(done => { resolve = done; });
    function warm() {
      if (!frame.hasAttribute('src')) frame.src = url;
      return ready;
    }
    return { frame, warm, resolve };
  }

  register(sphere);
  register(library);
  const archive = createSlot(library, 'library/index.html#home');
  window.addEventListener('resize', () => frames.forEach(sendViewport));

  async function openLibrary({ about, query }) {
    busy = true;
    await archive.warm();
    send(library, 'drc:route', { about: !!about, query, fromSphere: true });
    activate(library);
    send(sphere, 'drc:library-visible');
    busy = false;
  }

  // 桌面首次打开才创建独立研究中心，后续复用。手机使用书架内的 #about。
  async function openCenter() {
    busy = true;
    if (!center) {
      const frame = document.querySelector('#center-template').content.firstElementChild.cloneNode(true);
      document.body.append(frame);
      register(frame);
      center = createSlot(frame, 'library/index.html?introduction=1#home');
    }
    const slot = center;
    slot.opening = true;
    await slot.warm();
    if (slot !== center) return;

    const prepared = new Promise(resolve => { slot.prepared = resolve; });
    send(slot.frame, 'drc:route', { about: true, fromSphere: true, requestId: ++requestId });
    await prepared;
    slot.prepared = null;
    if (slot !== center) return;

    activate(slot.frame, false);
    await waitForFade(slot.frame);
    if (slot !== center) return;
    slot.frame.contentWindow.focus();
    slot.opening = false;
    busy = false;
    if (queuedReturn) {
      queuedReturn = false;
      await returnSphere(slot.frame);
    }
  }

  // 直接等待 CSS 转场，包含减少动态效果模式及动画被打断的情况。
  function waitForFade(frame) {
    return Promise.allSettled(frame.getAnimations().map(animation => animation.finished));
  }

  async function returnSphere(source, category) {
    busy = true;
    if (source === library) {
      send(sphere, 'drc:reset-sphere', { category });
      await delay(resetDelay);
      activate(sphere);
    } else {
      document.body.classList.add('returning-from-center');
      activate(sphere);
      await waitForFade(source);
      document.body.classList.remove('returning-from-center');
      if (source.isConnected) send(source, 'drc:introduction-hidden');
    }
    busy = false;
  }

  // 桌面窗口缩窄时释放第三层，解除正在等待的握手，避免留下空白页。
  mobile.addEventListener('change', () => {
    if (!mobile.matches || !center) return;
    const slot = center;
    const visible = slot.frame.classList.contains('active');
    center = null;
    frames.delete(slot.frame);
    slot.frame.remove();
    slot.resolve();
    slot.prepared?.();
    if (visible || slot.opening) {
      queuedReturn = false;
      if (visible) activate(sphere);
      busy = false;
    }
  });

  window.addEventListener('message', event => {
    const source = [...frames].find(frame => frame.contentWindow === event.source);
    if (!source) return;
    const data = event.data;
    switch (data?.type) {
      case 'drc:viewport-request':
        sendViewport(source);
        break;
      case 'drc:library-ready':
        if (source === library) archive.resolve();
        if (source === center?.frame) center.resolve();
        break;
      case 'drc:introduction-ready':
        if (source === center?.frame && data.requestId === requestId) center.prepared?.();
        break;
      case 'drc:warm-library':
        if (source === sphere) archive.warm();
        break;
      case 'drc:open-library':
        if (source !== sphere || busy) return;
        if (data.about && !mobile.matches) openCenter();
        else openLibrary(data);
        break;
      case 'drc:open-sphere':
        if (source === sphere) return;
        if (!busy) returnSphere(source, data.category);
        else if (source === center?.frame) queuedReturn = true;
        break;
    }
  });

  if (new URLSearchParams(location.search).get('view') === 'library') {
    archive.warm().then(() => activate(library, false));
  }
})();
