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
}
