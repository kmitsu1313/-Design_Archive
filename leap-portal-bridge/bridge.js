/* Local bootstrap: one input owner per sphere iframe. */
(() => {
  'use strict';
  if (!document.getElementById('space') || window.DRCLeap) return;
  function load(src) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src; script.onload = resolve; script.onerror = reject;
      document.head.append(script);
    });
  }
  const style = document.createElement('link');
  style.rel = 'stylesheet'; style.href = '/__leap/hand.css'; document.head.append(style);
  load('/__leap/hand-input.js').then(() => {
    if (!window.DRCSphere) throw Error('球体手势接口未载入，请核对 sphere/experience.js');
    return load('/__leap/hand.js');
  }).catch(error => {
    const message = document.createElement('p');
    message.style.cssText = 'position:fixed;bottom:20px;right:20px;background:white;color:#a33;padding:12px;border:1px solid #ddd;z-index:4000;font:12px sans-serif';
    message.textContent = error.message || '手势模块未加载'; document.body.append(message);
  });
})();
