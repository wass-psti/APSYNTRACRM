import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
import {headerSortMarkup, savedHeaderSort, saveHeaderSort} from '../board/presentation/column-sort.js';
import {boardHorizontalRange} from '../board/presentation/horizontal-rail.js';
import {personColor, PERSON_INITIALS_COLOR} from '../board/columns/essential-formats.js';
import {renderColumnMenu} from '../board/presentation/column-menu-monday.js';
import {FILE_SOURCES} from '../board/presentation/files-column.js';
import {COLUMN_CENTER_CATEGORIES} from '../board/presentation/column-center.js';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const app = read('../app.js');
const css = read('../board/presentation/essential-monday.css');
const memoryStorage = () => { const m = new Map(); return {getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v))}; };

test('team boards drop the Issues tab and its route; other boards keep it', () => {
  assert.match(app, /usesTeamBoardDesign\(b,'items'\)\?\[\]:\[\{key:'issues'/);
  assert.match(app, /parts\[2\]==='issues'&&!usesTeamBoardDesign\(/);
});

test('Add new group uses a Lucide plus icon, not a glyph', () => {
  assert.match(app, /essentialIcon\('plus',16\)\+'Add new group/);
  assert.doesNotMatch(app, /＋Add new group/);
});

test('header sort: hover button cycles asc then desc, with clear and save only while unsaved', () => {
  const col = {key: 'col:a', title: 'Numbers'};
  const sortable = k => k !== 'actions';
  assert.equal(headerSortMarkup(col, null), '');
  assert.equal(headerSortMarkup({key: 'actions'}, {sortable}), '');
  const idle = headerSortMarkup(col, {key: null, sortable});
  assert.match(idle, /data-action="board-header-sort"/);
  assert.match(idle, /data-direction="asc"/);
  assert.match(idle, /data-aps-board-tip="Sort"/);
  assert.doesNotMatch(idle, /clear|save/);
  const unsaved = headerSortMarkup(col, {key: 'col:a', direction: 'asc', unsaved: true, sortable});
  assert.match(unsaved, /is-active/);
  assert.match(unsaved, /data-direction="desc"/);
  assert.match(unsaved, /board-header-sort-clear[^>]*>clear</);
  assert.match(unsaved, /board-header-sort-save[^>]*>save</);
  const saved = headerSortMarkup(col, {key: 'col:a', direction: 'desc', unsaved: false, sortable});
  assert.doesNotMatch(saved, /board-header-sort-(clear|save)/);
  assert.match(saved, /aria-pressed="true"/);
  const hostile = headerSortMarkup({key: 'col:"x', title: '<b>'}, {sortable});
  assert.doesNotMatch(hostile, /<b>|"x"/);
});

test('header sort save is scoped per person and board and rejects malformed entries', () => {
  const s = memoryStorage();
  assert.equal(savedHeaderSort('u|w|b', s), null);
  saveHeaderSort('u|w|b', {key: 'col:a', direction: 'desc'}, s);
  assert.deepEqual(savedHeaderSort('u|w|b', s), {key: 'col:a', direction: 'desc'});
  assert.equal(savedHeaderSort('u|w|other', s), null);
  saveHeaderSort('u|w|b', null, s);
  assert.equal(savedHeaderSort('u|w|b', s), null);
  s.setItem('aps.board.headerSort.v1', JSON.stringify({x: {key: 'col:a', direction: 'sideways'}}));
  assert.equal(savedHeaderSort('x', s), null);
  s.setItem('aps.board.headerSort.v1', '{not json');
  assert.equal(savedHeaderSort('x', s), null);
});

test('People initials use the single blue avatar colour', () => {
  assert.equal(PERSON_INITIALS_COLOR, '#0073ea');
  assert.equal(personColor('anyone'), '#0073ea');
  assert.match(css, /\[data-mb140-paint="#0073ea"\]\s*\{\s*background:\s*#0073ea;\s*color:\s*#fff/);
  assert.match(app, /function peopleAvatarContent\(/);
});

test('horizontal rail range matches the widest group, and scroll sync has a leader guard', () => {
  assert.equal(boardHorizontalRange([{scrollWidth: 1900, clientWidth: 944}, {scrollWidth: 1700, clientWidth: 944}]), 956);
  assert.equal(boardHorizontalRange([]), 0);
  assert.equal(boardHorizontalRange([{scrollWidth: NaN, clientWidth: 2}]), 0);
  assert.match(app, /const claimBoardScroll=/);
  assert.match(app, /boardScrollLeaderUntil/);
});

test('column menu offers Filter, Collapse and Group by when allowed', () => {
  const html = renderColumnMenu({key: 'col:a', name: 'Status', type: 'status',
    can: {filter: true, collapse: true, groupBy: true, sort: true}});
  for (const action of ['board-column-filter', 'board-column-collapse', 'board-column-group-by'])
    assert.match(html, new RegExp('data-action="' + action + '"'));
  const collapsed = renderColumnMenu({key: 'col:a', name: 'Status', type: 'status', can: {collapse: true, collapsed: true}});
  assert.match(collapsed, /Expand/);
  const none = renderColumnMenu({key: 'col:a', name: 'Status', type: 'status', can: {}});
  assert.doesNotMatch(none, /board-column-(filter|collapse|group-by)/);
  assert.match(app, /COLLAPSED_COLUMN_WIDTH=110/);
});

test('Files has no webcam source and Column Center has no AI or Marketplace category', () => {
  assert.ok(!FILE_SOURCES.some(s => /webcam/i.test(s.key + ' ' + s.label)));
  const names = COLUMN_CENTER_CATEGORIES.map(c => c.label || c.name || c.key).join(' ');
  assert.doesNotMatch(names, /AI|Marketplace/);
});

test('board fonts are self-hosted with licences and applied to the board shell', () => {
  for (const f of ['Figtree-Latin-Variable.woff2', 'Figtree-LatinExt-Variable.woff2', 'Poppins-Latin-400.woff2',
    'Poppins-Latin-500.woff2', 'Poppins-Latin-600.woff2', 'Poppins-LatinExt-500.woff2', 'Figtree-OFL.txt', 'Poppins-OFL.txt'])
    assert.ok(existsSync(new URL('../assets/fonts/' + f, import.meta.url)), f);
  assert.match(css, /@font-face\s*\{[^}]*font-family:\s*['"]?Figtree/);
  assert.match(css, /@font-face\s*\{[^}]*font-family:\s*['"]?Poppins/);
  assert.doesNotMatch(css, /fonts\.googleapis|fonts\.gstatic/);
  assert.match(read('../board/presentation/team-board-theme.js'), /essential-monday\.css\?v=148/);
});

test('updates drawer copy and controls follow the reference', () => {
  const drawer = read('../board/collaboration/ui/BoardUpdatesDrawer.tsx');
  assert.match(drawer, /Write an update and mention others with @/);
  assert.match(drawer, /bu-tab-menu/);
  assert.match(drawer, /Bookmarked updates/);
  assert.doesNotMatch(drawer, /bu-history-filter/);
  const attach = read('../board/collaboration/ui/BoardUpdateAttachments.tsx');
  assert.match(attach, /From Computer/);
  const mentions = read('../board/collaboration/ui/BoardUpdateMentions.tsx');
  assert.match(mentions, /Search people/);
  const emoji = read('../board/collaboration/ui/BoardUpdateEmojiPicker.tsx');
  assert.match(emoji, /Smileys &(amp;)? People/);
});

test('mention migration widens mentions to active employees of the board workspace only', () => {
  const sql = read('../../supabase/migrations/20261225110000_board_mentions_all_employees.sql');
  assert.match(sql, /private\.wm_board_update_mention_people_v1\(p_board_id uuid\)/);
  assert.match(sql, /security definer/i);
  assert.match(sql, /set search_path to ''/i);
  assert.match(sql, /w\.active/);
  assert.match(sql, /p\.status\s*=\s*'active'/);
  assert.match(sql, /p\.id\s*<>\s*auth\.uid\(\)/);
  assert.match(sql, /revoke all on function private\.wm_board_update_mention_people_v1\(uuid\) from public, anon, authenticated/i);
});
