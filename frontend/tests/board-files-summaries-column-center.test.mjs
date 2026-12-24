import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {groupColumnSummaryMarkup, statusDoneLabelIds} from '../board/inline/inline-items.js';
import {filesColumnPath, validFilesColumnPath, filesList, selectColumnFiles, filesCellMarkup,
  BoardFilesColumnStorage, FILE_SOURCES, formatFileSize} from '../board/presentation/files-column.js';
import {renderColumnCenter, COLUMN_CENTER_CATEGORIES} from '../board/presentation/column-center.js';

const board = '7d1e2f30-4a5b-4c6d-8e9f-0a1b2c3d4e5f';
const item = '11111111-0000-4000-8000-000000000201';
const fileCol = '11111111-0000-4000-8000-000000000108';
const fileId = 'aaaaaaaa-0000-4000-8000-000000000001';
const user = 'bbbbbbbb-0000-4000-8000-000000000001';
const status = {id: 'c1c1c1c1-0000-4000-8000-000000000001', data_type: 'status', system_key: null, config: {labels: [
  {id: 'done', name: 'Done', color: '#00c875'}, {id: 'stuck', name: 'Stuck', color: '#e2445c'}]}};
const check = {id: 'c1c1c1c1-0000-4000-8000-000000000002', data_type: 'checkbox', system_key: null, config: {}};
const text = {id: 'c1c1c1c1-0000-4000-8000-000000000003', data_type: 'text', system_key: null, config: {}};
const items = [{id: 'i1'}, {id: 'i2'}, {id: 'i3'}, {id: 'i4'}, {id: 'gone', archived_at: '2026-12-01T00:00:00Z'}];
const values = [
  {item_id: 'i1', column_id: status.id, value: 'done'}, {item_id: 'i2', column_id: status.id, value: 'done'},
  {item_id: 'i3', column_id: status.id, value: 'stuck'}, {item_id: 'gone', column_id: status.id, value: 'done'},
  {item_id: 'i1', column_id: check.id, value: true}, {item_id: 'i3', column_id: check.id, value: true},
  {item_id: 'gone', column_id: check.id, value: true}, {item_id: 'i1', column_id: text.id, value: 'hello'}];
const columns = [status, check, text].map(c => ({key: 'col:' + c.id}));
const detail = {columns: [status, check, text], values};

test('Status summary is a battery whose segments name label, count and share', () => {
  const out = groupColumnSummaryMarkup({items, columns, detail});
  const bar = out['col:' + status.id];
  assert.match(bar, /class="mb147-battery" data-action="board-summary-status"/);
  assert.match(bar, /data-aps-board-tip="Done 2\/4  50%"/);
  assert.match(bar, /data-aps-board-tip="Stuck 1\/4  25%"/);
  assert.match(bar, /data-aps-board-tip="Empty 1\/4  25%"/);
  assert.ok(!/style=/.test(bar));
});

test("What's Done shows only done labels and leaves the rest empty", () => {
  const out = groupColumnSummaryMarkup({items, columns, detail, statusModes: new Map([['col:' + status.id, 'done']])});
  const bar = out['col:' + status.id];
  assert.match(bar, /data-mb147-mode="done"/);
  assert.match(bar, /Done 2\/4  50%/);
  assert.doesNotMatch(bar, /Stuck/);
  assert.match(bar, /mb147-gap" data-mb144-share="50"/);
  assert.deepEqual([...statusDoneLabelIds([{id: 'x', name: 'Completed'}, {id: 'y', name: 'Open'}])], ['x']);
  assert.deepEqual([...statusDoneLabelIds([{id: 'a', name: 'Done'}, {id: 'b', name: 'Shipped', done: true}])], ['b']);
});

test('Checkbox counts checked over active items; text columns stay blank', () => {
  const out = groupColumnSummaryMarkup({items, columns, detail});
  assert.match(out['col:' + check.id], />2 \/ 4</);
  assert.equal(out['col:' + text.id], undefined);
  assert.deepEqual(groupColumnSummaryMarkup({items: [], columns, detail}), {});
});

test('team boards leave text summaries blank and the item column empty', () => {
  const app = readFileSync('frontend/app.js', 'utf8');
  assert.match(app, /teamDesign\?Object\.fromEntries\(columns\.map\(c=>\[c\.key,''\]\)\):groupColumnSummaries/);
  assert.match(app, /statusModes:boardStatusSummaryModes\(detail\?\.board\?\.id\)/);
  assert.match(app, /case 'board-summary-status':\{openStatusSummaryChooser\(button\);break;\}/);
  const presentation = readFileSync('frontend/board/presentation/presentation.js', 'utf8');
  assert.match(presentation, /board-frozen-column board-summary-lead/);
});

test('Files paths stay inside the board folder and only well-formed files are shown', () => {
  const path = filesColumnPath(board, item, fileCol, fileId);
  assert.equal(path, board + '/' + item + '/file-' + fileCol + '-' + fileId);
  assert.equal(validFilesColumnPath(path, board), true);
  assert.equal(validFilesColumnPath(path.replace('/file-', '/../file-'), board), false);
  assert.equal(validFilesColumnPath(path, item), false);
  assert.throws(() => filesColumnPath(board, item, 'nope', fileId));
  const good = {id: fileId, path, name: 'Report.pdf', size: 1200, mime: 'application/pdf'};
  assert.deepEqual(filesList([good, {...good, id: user}, {...good, name: ''}, null], board), [good]);
  const cell = filesCellMarkup([good], {boardId: board});
  assert.match(cell, /data-kind="pdf"/);
  assert.match(cell, /aria-label="1 file: Report.pdf"/);
  assert.ok(!/style=/.test(cell));
  assert.match(filesCellMarkup(null, {boardId: board}), /is-empty/);
  assert.equal(formatFileSize(2048), '2.0 KB');
});

test('picked files are limited to 20 MB each and 50 per cell', () => {
  const file = (name, size, type = 'text/plain') => ({name, size, type});
  assert.equal(selectColumnFiles([file('a.txt', 10)]).length, 1);
  assert.equal(selectColumnFiles([file('a.bin', 10, '')])[0].mime, 'application/octet-stream');
  assert.throws(() => selectColumnFiles([file('big.mov', 20 * 1024 * 1024 + 1)]), /larger than 20 MB/);
  assert.throws(() => selectColumnFiles([file('a.txt', 1)], 50), /at most 50 files/);
  assert.throws(() => selectColumnFiles([file('bad\u0001.txt', 1)]), /name/);
});

test('uploads use the signed session, never overwrite, and record who uploaded', async () => {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({url, method: options.method, headers: options.headers, credentials: options.credentials});
    return {ok: true, status: 200, json: async () => ({})};
  };
  const auth = {isSignedIn: true, userId: user, token: async () => 'signed-token'};
  const storage = new BoardFilesColumnStorage(auth, board, item, {baseUrl: 'https://example.invalid', apiKey: 'k', fetchImpl});
  const picked = selectColumnFiles([{name: 'Report.pdf', size: 5, type: 'application/pdf'}]);
  const [entry] = await storage.upload(fileCol, picked);
  assert.equal(entry.path, board + '/' + item + '/file-' + fileCol + '-' + picked[0].id);
  assert.equal(entry.uploaded_by, user);
  assert.equal(calls[0].method, 'POST');
  assert.equal(calls[0].url, 'https://example.invalid/storage/v1/object/work-board-files/' + entry.path);
  assert.equal(calls[0].headers['x-upsert'], 'false');
  assert.equal(calls[0].headers.Authorization, 'Bearer signed-token');
  assert.equal(calls[0].credentials, 'omit');
  await storage.remove([entry.path, 'other/path']);
  assert.equal(calls[1].method, 'DELETE');
});

test('the Add file menu lists the reference sources and only From Computer uploads today', () => {
  assert.deepEqual(FILE_SOURCES.map(s => s.label), ['From Computer', 'From Webcam', 'Doc', 'From Link',
    'From Google Drive', 'From Dropbox', 'From Box', 'From OneDrive & SharePoint']);
  assert.deepEqual(FILE_SOURCES.filter(s => s.ready).map(s => s.id), ['computer']);
});

test('the Column Center adds only types the board can store', () => {
  const html = renderColumnCenter({available: new Set(['status', 'files', 'number', 'priority_preset'])});
  assert.deepEqual(COLUMN_CENTER_CATEGORIES.map(c => c.label), ['Featured', 'Essentials', 'Super useful', 'AI-powered',
    'Team Power-Up', 'Board Power-Up', 'Combos', 'Marketplace apps']);
  assert.match(html, /data-cc-add="files"/);
  assert.match(html, /data-cc-add="priority_preset"/);
  assert.doesNotMatch(html, /data-cc-add="formula"/);
  assert.match(html, /Formula is coming soon/);
  assert.doesNotMatch(html, /monday|style=/i);
  const app = readFileSync('frontend/app.js', 'utf8');
  assert.match(app, /openColumnCenter\(document,\{returnFocus:trigger,/);
});

test('the Files migration widens the type check and validates uploaded objects', () => {
  const sql = readFileSync('supabase/migrations/20261225090000_board_files_column.sql', 'utf8');
  assert.match(sql, /'url','email','timeline','files'\]\)\)/);
  assert.match(sql, /if c\.data_type = 'files' then/);
  assert.match(sql, /from storage\.objects o where o\.bucket_id = 'work-board-files' and o\.name = t/);
  assert.match(sql, /wm_internal\.work_board_item_belongs_to_board/);
  assert.match(sql, /20971520/);
  const manifest = readFileSync('supabase/migration-source-manifest.json', 'utf8');
  assert.match(manifest, /20261225090000_board_files_column\.sql/);
});
