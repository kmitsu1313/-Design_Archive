// Run in the head so a saved dark theme is already set when a page first paints.
(() => {
  'use strict';
  const key = 'mcda:theme';
  const outer = window.frameElement?.ownerDocument;
  const portal = outer?.documentElement.hasAttribute('data-theme') ? outer : document;

  function preferredTheme() {
    if (portal !== document) return portal.documentElement.dataset.theme;
    try { return localStorage.getItem(key) === 'dark' ? 'dark' : 'light'; }
    catch { return 'light'; }
  }

  function label(button, dark) {
    const action = dark ? '浅色模式' : '深色模式';
    button.setAttribute('aria-label', '切换到' + action);
    button.querySelector('.theme-label').textContent = action;
  }

  function apply(doc, theme) {
    const dark = theme === 'dark';
    doc.documentElement.dataset.theme = theme;
    const meta = doc.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = dark ? '#111214' : '#ffffff';
    doc.querySelectorAll('.theme-toggle').forEach(button => label(button, dark));
  }

  let motionTimer;
  function toggle(event) {
    // A theme change is not an outside click on the open collection card.
    event.stopPropagation();
    const root = document.documentElement;
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    // Animate only the current view, leaving page entry and book transitions alone.
    if (matchMedia('(prefers-reduced-motion: no-preference)').matches) {
      const duration = 1300;
      clearTimeout(motionTimer);
      root.style.setProperty('--theme-duration', duration + 'ms');
      root.classList.add('theme-changing');
      motionTimer = setTimeout(() => {
        root.classList.remove('theme-changing');
        root.style.removeProperty('--theme-duration');
      }, duration);
    }
    try { localStorage.setItem(key, next); } catch { /* Keep the session usable without storage. */ }
    // The portal keeps inactive views alive. Update them before the next crossfade.
    apply(portal, next);
    for (const frame of portal.querySelectorAll('iframe')) {
      const doc = frame.contentDocument;
      if (doc?.documentElement?.hasAttribute('data-theme')) apply(doc, next);
    }
  }

  function mount(container) {
    if (!container || container.querySelector('.theme-toggle')) return;
    const button = document.createElement('button');
    button.className = 'theme-toggle';
    button.type = 'button';
    button.innerHTML = `<svg viewBox="0 0 32 32" aria-hidden="true" fill="none">
      <circle cx="16" cy="16" r="11.5" stroke="currentColor" stroke-width="1.8"/>
      <path d="M16 4.5a11.5 11.5 0 0 0 0 23Z" fill="currentColor"/>
    </svg><span class="theme-label" aria-hidden="true"></span>`;
    label(button, document.documentElement.dataset.theme === 'dark');
    button.addEventListener('click', toggle);
    container.append(button);
  }

  apply(document, preferredTheme());
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) apply(document, event.newValue === 'dark' ? 'dark' : 'light');
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) apply(document, preferredTheme());
  });
  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('[data-theme-tools]').forEach(mount);
  }, { once: true });
  window.MCDATheme = { mount };
})();
