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
  link.href = new URL('./monday-board.css?v=team-boards-r143e7-cp-board-inline-mobile-pins-cp-board-autosave-01a-cp-board-toolbar-parity-02b-cp-board-updates-01a', import.meta.url).href;
  link.dataset.apsBoardTeamTheme = 'r143e7';
  doc.head.append(link);
}
