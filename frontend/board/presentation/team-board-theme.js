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
  link.href = new URL('./monday-board.css?v=team-boards-r143e7-cp-board-inline-mobile-pins-cp-board-autosave-01a-cp-board-toolbar-parity-02b-cp-board-updates-10c-cp-board-fullcell-01-cp-board-updates-10d-video', import.meta.url).href;
  link.dataset.apsBoardTeamTheme = 'r143e7';
  doc.head.append(link);
}

/** Revision 144: the Essential-column stylesheets (pickers, chips, avatars,
 * footers) load and unload with the board skin. They were previously only
 * installed by monday-board-theme.js, which never ran because the skin above
 * is already present, so the Essentials revision shipped unstyled. */
const ESSENTIAL_SHEETS = [
  ['essential-columns.css?v=144', 'columns'],
  ['essential-monday.css?v=148', 'monday']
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
    doc.head.append(link);
  }
}
