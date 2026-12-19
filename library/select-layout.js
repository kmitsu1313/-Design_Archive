(() => {
  const narrow = matchMedia('(max-width: 760px)');
  const desktop = location.pathname.endsWith('/desktop.html');
  function selectLayout(event) {
    const target = new URL(location.href);
    const mobile = narrow.matches || target.searchParams.get('layout') === 'mobile';
    const [route, query] = target.hash.slice(1).split('?');
    const params = new URLSearchParams(query);
    const catalog = route === 'search' || route === 'library';
    const hash = path => path + (params.size ? '?' + params : '');
    if (mobile !== desktop) {
      // Consume the handoff once. A normal visit or reload must still play its entrance.
      const view = params.get('resizeView');
      if (catalog && ['timeline', 'grid', 'list'].includes(view)) {
        window.catalogResize = {view, book: params.get('resizeBook')};
        params.delete('resizeView');
        params.delete('resizeBook');
        target.hash = hash(route);
        history.replaceState(history.state, '', target);
      }
      return;
    }
    // A breakpoint change loads a different document. Pass only the current view and book
    // in the fragment, without changing the defaults for new visits or other tabs.
    if (event && catalog) {
      const view = document.querySelector('.layout-options button.selected')?.dataset.action
        || document.querySelector('.library-view-switch [aria-pressed="true"]')?.dataset.view;
      const book = document.querySelector('.orbit-card8.active')?.hash.slice('#detail/'.length)
        || document.querySelector('[data-timeline-book][aria-current="true"]')?.dataset.timelineBook;
      if (view) params.set('resizeView', view);
      if (book) params.set('resizeBook', book);
    }
    const aliases = mobile ? {search:'library', shelf:'desk'} : {library:'search', desk:'shelf'};
    const next = new URL(mobile ? './' : 'desktop.html', target);
    next.search = target.search;
    next.hash = hash(aliases[route] || route);
    location.replace(next);
  }
  narrow.addEventListener('change', selectLayout);
  selectLayout();
})();
