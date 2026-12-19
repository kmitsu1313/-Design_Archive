// Decide the initial layout before the page paints. Embedded views share the
// portal's decision, including when they first load inside the 40px buffer.
(() => {
  'use strict';
  const portal = window.frameElement?.ownerDocument.defaultView?.MCDALayout;
  const coarse = matchMedia('(pointer: coarse)');
  const hover = matchMedia('(hover: hover)');
  const forceMobile = new URLSearchParams(location.search).get('layout') === 'mobile';
  const layout = new EventTarget();
  window.MCDALayout = layout;

  function update() {
    const touchFirst = coarse.matches && !hover.matches;
    const shortSide = Math.min(screen.width, screen.height);
    const phone = touchFirst && shortSide > 0 && shortSide <= 540;
    const breakpoint = touchFirst ? 900 : 760;
    const narrow = layout.mobile ? innerWidth < breakpoint + 40 : innerWidth <= breakpoint;
    const mobile = forceMobile || (portal ? portal.mobile : phone || narrow);
    if (layout.mobile === mobile) return;
    layout.mobile = mobile;
    document.documentElement.dataset.layout = mobile ? 'mobile' : 'desktop';
    layout.dispatchEvent(new Event('change'));
  }

  update();
  if (portal) {
    const connect = () => {
      portal.addEventListener('change', update);
      update();
    };
    connect();
    window.addEventListener('pagehide', () => portal.removeEventListener('change', update));
    window.addEventListener('pageshow', connect);
  } else {
    window.addEventListener('resize', update);
    window.addEventListener('pageshow', update);
    screen.orientation?.addEventListener('change', update);
    coarse.addEventListener('change', update);
    hover.addEventListener('change', update);
  }
})();
