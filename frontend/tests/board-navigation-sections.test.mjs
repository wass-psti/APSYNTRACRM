import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
  BOARD_NAV_DEFAULT_COLOR, BOARD_NAV_MAX_SECTIONS, BOARD_NAV_TTL_MS,
  BoardNavigationPreferenceStore, boardNavigationKey, createBoardNavigation,
  createBoardSection, deleteBoardSection, isValidBoardNavigation,
  moveBoardToAdjacentGroup, moveBoardToSection, normalizeBoardNavigation,
  reorderBoardInGroup, reorderBoardSection, renameBoardSection,
  setBoardSectionCollapsed, setBoardSectionColor, validBoardNavigationScope
} from '../board-navigation-sections.js';

const user = '11111111-1111-4111-8111-111111111111';
const workspace = '22222222-2222-4222-8222-222222222222';
const boardA = '33333333-3333-4333-8333-333333333333';
const boardB = '44444444-4444-4444-8444-444444444444';
const boardC = '55555555-5555-4555-8555-555555555555';
const sectionA = '66666666-6666-4666-8666-666666666666';
const sectionB = '77777777-7777-4777-8777-777777777777';
const scope = user + ':' + workspace;

test('normalization preserves current boards and removes duplicate assignments', () => {
  const state = createBoardNavigation([boardA, boardB, boardA]);
  assert.deepEqual(state.ungroupedOrder, [boardA, boardB]);
  const normalized = normalizeBoardNavigation({
    version: 1,
    sections: [{
      id: sectionA, name: 'Operations', color: '#123456',
      collapsed: false, boardIds: [boardA, boardA, 'invalid id']
    }],
    ungroupedOrder: [boardB, boardA]
  }, [boardA, boardB, boardC]);
  assert.deepEqual(normalized.sections[0].boardIds, [boardA]);
  assert.deepEqual(normalized.ungroupedOrder, [boardB, boardC]);
  assert.equal(isValidBoardNavigation(normalized), true);
});

test('sections support create, rename, custom colors and collapse/expand', () => {
  let state = createBoardNavigation([boardA]);
  state = createBoardSection(state, 'Operations', sectionA);
  assert.equal(state.sections[0].color, BOARD_NAV_DEFAULT_COLOR);
  state = renameBoardSection(state, sectionA, 'Operations Team');
  state = setBoardSectionColor(state, sectionA, '#e05252');
  state = setBoardSectionCollapsed(state, sectionA, true);
  assert.equal(state.sections[0].name, 'Operations Team');
  assert.equal(state.sections[0].color, '#E05252');
  assert.equal(state.sections[0].collapsed, true);
  state = setBoardSectionCollapsed(state, sectionA, false);
  assert.equal(state.sections[0].collapsed, false);
  assert.equal(createBoardSection(state, '   ', sectionB), state);
  assert.equal(renameBoardSection(state, sectionA, '  '), state);
  assert.equal(setBoardSectionColor(state, sectionA, 'url(javascript:alert(1))'), state);
});

test('boards move between sections and ungrouped without losing identity', () => {
  let state = createBoardNavigation([boardA, boardB, boardC]);
  state = createBoardSection(state, 'Operations', sectionA);
  state = createBoardSection(state, 'Projects', sectionB);
  state = moveBoardToSection(state, boardB, sectionA);
  state = moveBoardToSection(state, boardC, sectionB);
  assert.deepEqual(state.sections[0].boardIds, [boardB]);
  assert.deepEqual(state.sections[1].boardIds, [boardC]);
  assert.deepEqual(state.ungroupedOrder, [boardA]);
  state = moveBoardToSection(state, boardB, null);
  assert.deepEqual(state.ungroupedOrder, [boardA, boardB]);
  assert.deepEqual(state.sections[0].boardIds, []);
});

test('board order and section order are independent; keyboard group movement is deterministic', () => {
  let state = createBoardNavigation([boardA, boardB, boardC]);
  state = createBoardSection(state, 'Operations', sectionA);
  state = createBoardSection(state, 'Projects', sectionB);
  state = reorderBoardInGroup(state, boardA, 1);
  assert.deepEqual(state.ungroupedOrder, [boardB, boardA, boardC]);
  state = reorderBoardSection(state, sectionB, -1);
  assert.deepEqual(state.sections.map(section => section.id), [sectionB, sectionA]);
  state = moveBoardToSection(state, boardA, sectionB);
  state = moveBoardToAdjacentGroup(state, boardA, -1);
  assert.equal(state.ungroupedOrder.includes(boardA), true);
});

test('deleting a section returns its boards to ungrouped without deleting them', () => {
  let state = createBoardNavigation([boardA, boardB, boardC]);
  state = createBoardSection(state, 'Operations', sectionA);
  state = moveBoardToSection(state, boardA, sectionA);
  state = moveBoardToSection(state, boardB, sectionA);
  state = deleteBoardSection(state, sectionA);
  assert.equal(state.sections.length, 0);
  assert.deepEqual(state.ungroupedOrder, [boardC, boardA, boardB]);
  assert.equal(new Set(state.ungroupedOrder).size, 3);
});

test('non-UUID board identifiers remain valid in both grouped and ungrouped preferences', () => {
  const slug = 'board-alpha-03';
  const state = {
    version: 1,
    sections: [{
      id: sectionA, name: 'Operations', color: '#123456',
      collapsed: false, boardIds: [slug]
    }],
    ungroupedOrder: [boardA, 'board-beta-02']
  };
  assert.equal(isValidBoardNavigation(state), true);
  const normalized = normalizeBoardNavigation(state, [slug, 'board-gamma-04']);
  assert.deepEqual(normalized.sections[0].boardIds, [slug]);
  assert.deepEqual(normalized.ungroupedOrder, [boardA, 'board-beta-02', 'board-gamma-04']);
});

test('section count, persistence payload and user/workspace scope are bounded', async () => {
  let state = createBoardNavigation([boardA]);
  for (let i = 0; i < BOARD_NAV_MAX_SECTIONS; i++) {
    const id = '88888888-8888-4888-8888-' + String(i + 1).padStart(12, '0');
    state = createBoardSection(state, 'Section ' + i, id);
  }
  assert.equal(state.sections.length, BOARD_NAV_MAX_SECTIONS);
  assert.equal(createBoardSection(state, 'One too many', sectionB), state);
  assert.equal(validBoardNavigationScope(scope), true);
  assert.equal(validBoardNavigationScope('not-a-user:not-a-workspace'), false);
  assert.equal(boardNavigationKey(scope), 'apsyntra.board-nav.v1:' + scope);
  assert.equal(boardNavigationKey('invalid'), null);
  assert.ok(BOARD_NAV_TTL_MS >= 365 * 24 * 60 * 60 * 1000);
  assert.equal(isValidBoardNavigation(state), true);
  const store = new BoardNavigationPreferenceStore({idb: null});
  assert.equal(await store.write(scope, state), false, 'memory fallback is not misreported as IndexedDB persistence');
  assert.deepEqual(await store.read(scope), state);
  assert.equal(await store.read('invalid'), null);
});

test('module is local presentation state and does not introduce model training or server calls', () => {
  const source = readFileSync('frontend/board-navigation-sections.js', 'utf8');
  assert.doesNotMatch(source, /fetch\(|XMLHttpRequest|\.rpc\(|supabase|service_role/);
  assert.doesNotMatch(source, /gradient descent|backpropagation|fine.?tun|retrain|training loop/i);
  const app = readFileSync('frontend/app.js', 'utf8');
  assert.match(app, /data-board-nav-scope=/);
  const shell = readFileSync('frontend/monday-inspired-ui.js', 'utf8');
  assert.match(shell, /mountBoardNavigationSections\(app\)/);
});

test('responsive styles include touch handles, focus visibility and reduced motion', () => {
  const css = readFileSync('frontend/board-navigation-sections.css', 'utf8');
  assert.match(css, /touch-action:none/);
  assert.match(css, /:focus-visible/);
  assert.match(css, /@media\(max-width:810px\)/);
  assert.match(css, /sidebar-mobile-open/);
  assert.match(css, /prefers-reduced-motion:reduce/);
  assert.match(css, /data-aps-monday-theme="dark"/);
});
