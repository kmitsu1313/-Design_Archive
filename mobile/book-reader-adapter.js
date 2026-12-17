/* Bridge the existing desktop R14 reader to the mobile book models. */
(() => {
  'use strict';
  const renderer=window.ArchiveBookRenderer;
  if(!renderer)return;
  window.doc=id=>(window.ARCHIVE_BOOKS||[]).find(book=>book.id===id);
  window.bookModelSize12=book=>({...renderer.modelSize(book),split:book.split});
  window.mesh8=(canvas,book)=>{
    delete canvas.dataset.readerReady;
    delete canvas.dataset.renderSignature;
    renderer.draw(canvas,book);
  };
  // R14 owns only the reading overlay on mobile; desktop routing stays inert.
  window.bind7=()=>{};
  window.render7=()=>{};
  window.current=window.current||'';
})();
