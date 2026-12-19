// 桌面书架按脚本加载顺序注册功能。先逆序清理上一页，再顺序绑定新页面。
// 在模块初始化时注册一次，避免每次渲染重复添加监听器或覆盖全局函数。
const libraryRuntime = (() => {
  const bindings = [];
  const cleanups = [];

  function onBind(bind, cleanup) {
    bindings.push({ bind, cleanup });
  }

  function bindPage() {
    while (cleanups.length) cleanups.pop()();
    for (const { bind, cleanup } of bindings) {
      bind();
      if (cleanup) cleanups.push(cleanup);
    }
  }

  return { onBind, bindPage };
})();

/* Earlier editions install templates and handlers; paint once they are all registered. */
window.archiveBootPending = true;
window.finishArchiveBoot25 = function () {
  if (!window.archiveBootPending) return;
  window.archiveBootPending = false;
  const root = document.documentElement;
  if (window.catalogResize) root.classList.add('books-resizing');
  try {
    render7();
  } finally {
    if (window.catalogResize) {
      // Commit the restored book and year positions before enabling navigation transitions.
      void root.offsetWidth;
      root.classList.remove('books-resizing');
      delete window.catalogResize;
    }
    root.classList.remove('archive-boot25');
  }
  parent.postMessage({type:'drc:library-ready'}, '*');
};
window.addEventListener('load', window.finishArchiveBoot25, {once:true});
