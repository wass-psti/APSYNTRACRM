/** APSYNTRA ordinary board visual skin: standalone board-folder integration.
 * No mutation of signed board data, authorization, routes or backend.
 */
export function installMondayBoardTheme(doc = globalThis.document) {
  if (!doc?.head || doc.head.querySelector('link[data-aps-board-monday-ui]')) return;
  const link = doc.createElement('link');
  link.rel = 'stylesheet';
  link.href = new URL('./monday-board.css?v=139', import.meta.url).href;
  link.dataset.apsBoardMondayUi = 'v1';
  doc.head.append(link);

  // Essential-column pickers load after the board skin so their tokens win.
  const essentials = doc.createElement('link');
  essentials.rel = 'stylesheet';
  essentials.href = new URL('./essential-columns.css?v=140', import.meta.url).href;
  essentials.dataset.apsBoardEssentialColumns = 'v1';
  doc.head.append(essentials);
}
