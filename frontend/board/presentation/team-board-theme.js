/** The updates panel's own sheets refine the board skin, so the skin always goes
 * before them, also when it is loaded again while a panel sheet is present. */
function addSkin(doc, link) {
  const panel = doc.head.querySelector('link[data-board-rich-style],link[data-board-attachment-style]');
  if (panel) doc.head.insertBefore(link, panel); else doc.head.append(link);
}
/** Load the supplied ordinary-board stylesheet only while a board is visible. */
export function syncTeamBoardTheme(enabled, doc = globalThis.document) {
  if (!doc?.head) return;
  const current = doc.head.querySelector('link[data-aps-board-team-theme]');
  if (!enabled) {
    current?.remove();
    return;
  }
  if (current) return;
  const link = doc.createElement('link');
  link.rel = 'stylesheet';
  link.href = new URL('./monday-board.css?v=team-boards-r143e7-cp-board-inline-mobile-pins-cp-board-autosave-01a-cp-board-toolbar-parity-02b-cp-board-updates-10c-cp-board-fullcell-01-cp-board-updates-10d-pdf-cp-board-column-menu-discussion-parity-09-polish-03-perf-01', import.meta.url).href;
  link.dataset.apsBoardTeamTheme = 'r143e7';
  addSkin(doc, link);
}

/** Revision 144: the Essential-column stylesheets (pickers, chips, avatars,
 * footers) load and unload with the board skin. They were previously only
 * installed by monday-board-theme.js, which never ran because the skin above
 * is already present, so the Essentials revision shipped unstyled. */
const ESSENTIAL_SHEETS = [
  ['essential-columns.css?v=144', 'columns'],
  ['essential-monday.css?v=156', 'monday'],
  ['board-views.css?v=16', 'views']
];
export function syncEssentialColumnsTheme(enabled, doc = globalThis.document) {
  if (!doc?.head) return;
  for (const [file, key] of ESSENTIAL_SHEETS) {
    const current = doc.head.querySelector('link[data-aps-board-essentials="' + key + '"]');
    if (!enabled) {
      current?.remove();
      continue;
    }
    if (current) continue;
    const link = doc.createElement('link');
    link.rel = 'stylesheet';
    link.href = new URL('./' + file, import.meta.url).href;
    link.dataset.apsBoardEssentials = key;
    addSkin(doc, link);
  }
}

/** Start Board-only styles while its authorized skeleton is still mounted. */
export function prepareTeamBoardTheme(doc=globalThis.document, timeoutMs=1800){
 if(!doc?.head)return Promise.resolve(false);
 syncTeamBoardTheme(true,doc);
 syncEssentialColumnsTheme(true,doc);
 const links=[doc.head.querySelector('link[data-aps-board-team-theme]'),
  ...ESSENTIAL_SHEETS.map(([,key])=>doc.head.querySelector('link[data-aps-board-essentials="'+key+'"]'))].filter(Boolean);
 return new Promise(resolve=>{
  const cleanup=[];
  let remaining=links.length,complete=false;
  function finish(result){
   if(complete)return;complete=true;clearTimeout(timer);
   for(const fn of cleanup)fn();resolve(result);
  }
  const timer=setTimeout(()=>finish(false),timeoutMs);
  function loaded(){if(--remaining===0)finish(true);}
  for(const link of links){
   if(link.sheet){loaded();continue;}
   const failed=()=>{link.remove();finish(false);};
   link.addEventListener('load',loaded,{once:true});
   link.addEventListener('error',failed,{once:true});
   cleanup.push(()=>{link.removeEventListener('load',loaded);link.removeEventListener('error',failed);});
  }
  if(!links.length)finish(false);
 });
}
