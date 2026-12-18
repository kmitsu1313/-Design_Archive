// The portal keeps the sphere in a same-origin iframe. Never probe visitors' computers.
(() => {
  if (window.DRCLeapConfig || window.DRCLeap) return; // The local dashboard injects bridge.js.
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  const production = location.origin === 'https://design-archive-ab5.pages.dev';
  if (!local && !production) return;
  let mode;
  try {
    mode = new URLSearchParams(window.top.location.search).get('leap');
  } catch {
    return; // Embedded by another site.
  }
  if (production && mode === '1') {
    const base = 'http://127.0.0.1:8766/__leap/';
    window.DRCLeapConfig = {status: base + 'status', stream: base + 'stream', autoConnect: true};
  } else if (!local || mode !== 'demo') {
    return;
  }
  const style = document.createElement('link');
  style.rel = 'stylesheet';
  style.href = 'hand.css';
  document.head.append(style);
  for (const src of ['hand-input.js', 'hand.js?v=cloudflare1']) {
    const script = document.createElement('script');
    script.async = false;
    script.src = src;
    document.head.append(script);
  }
})();
