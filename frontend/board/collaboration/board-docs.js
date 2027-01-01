/** CP-BOARD-COLUMN-TYPES-16: documents of a Doc column, and rows linked by a Connect boards
 * column. Reads and changes go through signed calls; answers are checked before use. */
import {validUuid} from '../../data.js';
import {BoardUpdateAttachmentStorage} from './board-update-attachments.js';
const bucket = 'work-board-files', IMAGE = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'], IMAGE_LIMIT = 20971520;
const bad = () => { throw new Error('The answer of the server could not be verified. Refresh and try again.'); };
/** Before the database update these calls do not exist. */
export const callMissing = error => Number(error?.status) === 404 || error?.code === 'PGRST202' || /Unsupported column type/i.test(String(error?.message || ''));
export const needsUpdate = () => Object.assign(new Error('This column type needs a database update first. Ask your administrator to apply it.'), {friendly: true});
const call = async (api, name, args, options) => { try { return await api.rpc(name, args, options); } catch (error) { throw callMissing(error) ? needsUpdate() : error; } };
const imagePath = (path, key) => typeof path === 'string' && /^[0-9a-f-]{36}\/[0-9a-f-]{36}\/doc-[0-9a-f-]{36}-[0-9a-f-]{36}$/.test(path) && path.endsWith('-' + key);

export async function loadBoardDoc(api, boardId, itemId, columnId) {
  const r = await call(api, 'wm_board_doc_read_v1', {p_board_id: boardId, p_item_id: itemId, p_column_id: columnId}, {freshRead: true}), d = r?.doc;
  if (r?.boardId !== boardId || r.itemId !== itemId || r.columnId !== columnId || typeof r.canEdit !== 'boolean') bad();
  if (d === null) return {canEdit: r.canEdit, doc: null};
  if (!validUuid(d?.id) || typeof d.title !== 'string' || d.content?.type !== 'doc' || !Number.isSafeInteger(d.revision) || d.revision < 1 || typeof d.images !== 'object' || !d.images ||
    Object.entries(d.images).some(([key, path]) => !imagePath(path, key)) || !Number.isFinite(Date.parse(d.updatedAt))) bad();
  return {canEdit: r.canEdit, doc: {id: d.id, title: d.title, content: d.content, images: d.images, revision: d.revision, updatedAt: d.updatedAt, updatedBy: d.updatedBy || 'Board member'}};
}
/** revision 0 creates the document. Returns the saved revision. */
export async function saveBoardDoc(api, boardId, itemId, columnId, {id, revision, title, content, images}) {
  const r = await call(api, 'wm_board_doc_save_v1', {p_board_id: boardId, p_item_id: itemId, p_column_id: columnId, p_doc_id: id, p_revision: revision, p_title: title, p_content: content, p_images: images}, {retryUnauthorized: false});
  if (r?.docId !== id || r.revision !== revision + 1 || typeof r.title !== 'string') bad();
  return {revision: r.revision, title: r.title, updatedAt: r.updatedAt};
}
export async function removeBoardDoc(api, boardId, itemId, columnId, id) {
  const r = await call(api, 'wm_board_doc_remove_v1', {p_board_id: boardId, p_item_id: itemId, p_column_id: columnId, p_doc_id: id}, {retryUnauthorized: false});
  if (r?.docId !== id || r.removed !== true || !Array.isArray(r.paths)) bad();
  return r.paths.filter(path => typeof path === 'string' && path.startsWith(boardId + '/'));
}
/** Images inside a document, kept with the files of the row. */
export class BoardDocImages extends BoardUpdateAttachmentStorage {
  async upload(columnId, key, file) {
    if (!validUuid(columnId) || !validUuid(key) || !IMAGE.includes(file?.type)) throw Object.assign(new Error('Choose a PNG, JPG, GIF or WebP image.'), {friendly: true});
    if (!file.size || file.size > IMAGE_LIMIT) throw Object.assign(new Error('An image can be up to 20 MB.'), {friendly: true});
    const path = [this.boardId, this.itemId, 'doc-' + columnId + '-' + key].join('/');
    await this.request('object/' + bucket + '/' + path, {method: 'POST', headers: {'Content-Type': file.type, 'x-upsert': 'false'}, body: file});
    return path;
  }
  async read(path) {
    const result = await this.request('object/authenticated/' + bucket + '/' + path), found = await result.blob();
    this.check();
    if (found.size > IMAGE_LIMIT) return null;
    const bytes = new Uint8Array(await found.slice(0, 16).arrayBuffer()), starts = (...b) => b.every((v, i) => bytes[i] === v);
    const type = starts(0x89, 0x50) ? IMAGE[0] : starts(0xff, 0xd8) ? IMAGE[1] : starts(0x52, 0x49, 0x46, 0x46) ? IMAGE[2] : starts(0x47, 0x49, 0x46) ? IMAGE[3] : null;
    return type ? new Blob([found], {type}) : null;
  }
  async remove(paths) {
    if (paths.length) await this.request('object/' + bucket, {method: 'DELETE', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({prefixes: paths})});
  }
}

// ---- Connect boards ----------------------------------------------------------------------
/** {columns: Map columnId -> [{id,name}], cells: Map 'item:column' -> [{id,boardId,name}]} */
export function normalizeConnected(r, boardId) {
  if (r?.boardId !== boardId || !Array.isArray(r.columns) || !Array.isArray(r.links)) bad();
  const columns = new Map(), cells = new Map(), name = value => typeof value === 'string' ? value : null;
  for (const c of r.columns) {
    if (!validUuid(c?.columnId) || !validUuid(c.boardId)) bad();
    columns.set(c.columnId, [...(columns.get(c.columnId) || []), {id: c.boardId, name: name(c.boardName)}]);
  }
  for (const l of r.links) {
    if (!Array.isArray(l) || l.length !== 5 || !l.slice(0, 4).every(validUuid) || !columns.has(l[0])) bad();
    const key = l[1] + ':' + l[0];
    cells.set(key, [...(cells.get(key) || []), {id: l[2], boardId: l[3], name: name(l[4])}]);
  }
  return {columns, cells};
}
export const loadConnected = async (api, boardId) => normalizeConnected(await call(api, 'wm_board_connect_read_v1', {p_board_id: boardId}, {freshRead: true}), boardId);
export async function listConnectBoards(api, boardId) {
  const r = await call(api, 'wm_board_connect_boards_v1', {p_board_id: boardId}, {freshRead: true});
  if (r?.boardId !== boardId || !Array.isArray(r.boards) || r.boards.some(b => !validUuid(b?.id) || typeof b.name !== 'string' || typeof b.canConnect !== 'boolean')) bad();
  return r.boards.map(({id, name, canConnect}) => ({id, name, canConnect}));
}
export const setConnectedBoards = async (api, boardId, columnId, boardIds) =>
  normalizeConnected(await call(api, 'wm_board_connect_setup_v1', {p_board_id: boardId, p_column_id: columnId, p_board_ids: boardIds}, {retryUnauthorized: false}), boardId);
export async function listConnectRows(api, boardId, columnId, query = '') {
  const r = await call(api, 'wm_board_connect_items_v1', {p_board_id: boardId, p_column_id: columnId, p_query: query}, {freshRead: true});
  if (r?.boardId !== boardId || r.columnId !== columnId || !Array.isArray(r.items) || r.items.some(i => !validUuid(i?.id) || !validUuid(i.boardId) || typeof i.title !== 'string')) bad();
  return {more: r.more === true, items: r.items.map(i => ({id: i.id, boardId: i.boardId, title: i.title, group: String(i.group || '')}))};
}
export const setConnectedRows = async (api, boardId, itemId, columnId, itemIds) =>
  normalizeConnected(await call(api, 'wm_board_connect_set_v1', {p_board_id: boardId, p_item_id: itemId, p_column_id: columnId, p_item_ids: itemIds}, {retryUnauthorized: false}), boardId);
