/* Earlier editions install templates and handlers; paint once they are all registered. */
window.archiveBootPending = true;
window.finishArchiveBoot25 = function () {
  if (!window.archiveBootPending) return;
  window.archiveBootPending = false;
  try {
    render7();
  } finally {
    document.documentElement.classList.remove('archive-boot25');
  }
  parent.postMessage({type:'drc:library-ready'}, '*');
};
window.addEventListener('load', window.finishArchiveBoot25, {once:true});
