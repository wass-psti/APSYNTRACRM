import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
  BOARD_NAV_DEFAULT_COLOR, BOARD_NAV_MAX_BYTES, BOARD_NAV_MAX_DEPTH,
  BOARD_NAV_MAX_SECTIONS, BOARD_NAV_MODEL_VERSION, BOARD_NAV_TTL_MS,
  BoardNavigationPreferenceStore, boardNavigationGroupFor, boardNavigationKey,
  boardNavigationParentForSection, boardNavigationPathFor, createBoardNavigation,
  createBoardSection, deleteBoardSection, isValidBoardNavigation,
  moveBoardToAdjacentGroup, moveBoardToSection, moveNavigationNode,
  moveSectionToParent, normalizeBoardNavigation, reorderBoardInGroup,
  reorderBoardSection, renameBoardSection, setBoardSectionCollapsed,
  setBoardSectionColor, validBoardNavigationScope
} from '../board-navigation-sections.js';

const user = '11111111-1111-4111-8111-111111111111';
const workspace = '22222222-2222-4222-8222-222222222222';
const boardA = '33333333-3333-4333-8333-333333333333';
const boardB = '44444444-4444-4444-8444-444444444444';
const boardC = '55555555-5555-4555-8555-555555555555';
const sectionA = '66666666-6666-4666-8666-666666666666';
const sectionB = '77777777-7777-4777-8777-777777777777';
const sectionC = '88888888-8888-4888-8888-888888888888';
const scope = user + ':' + workspace;

function makeNestedState() {
  let state = createBoardNavigation([boardA, boardB, boardC]);
  state = createBoardSection(state, 'Engineering', sectionA);
  state = createBoardSection(state, 'Research & Development', sectionB, sectionA);
  state = createBoardSection(state, 'Spare parts test reports', sectionC, sectionB);
  state = moveBoardToSection(state, boardA, sectionB);
  state = moveBoardToSection(state, boardB, sectionC);
  return state;
}

test('version 1 preferences migrate to version 2 without changing IDs, order or appearance', () => {
  const legacy = {
    version: 1,
    sections: [
      {
        id: sectionA,
        name: 'Engineering',
        color: '#123456',
        collapsed: true,
        boardIds: [boardA, boardB]
      },
      {
        id: sectionB,
        name: 'Operations',
        color: '#abcdef',
        collapsed: false,
        boardIds: [boardC]
      }
    ],
    ungroupedOrder: []
  };
  assert.equal(isValidBoardNavigation(legacy), true);
  const migrated = normalizeBoardNavigation(legacy, [boardA, boardB, boardC]);
  assert.equal(migrated.version, BOARD_NAV_MODEL_VERSION);
  assert.deepEqual(migrated.nodes.map(node => node.id), [sectionA, sectionB]);
  assert.deepEqual(migrated.nodes[0].children.map(node => node.boardId), [boardA, boardB]);
  assert.equal(migrated.nodes[0].name, 'Engineering');
  assert.equal(migrated.nodes[0].color, '#123456');
  assert.equal(migrated.nodes[0].collapsed, true);
  assert.deepEqual(migrated.ungroupedOrder, []);
  assert.equal(isValidBoardNavigation(migrated), true);
});

test('recursive hierarchy creates parents at arbitrary valid levels', () => {
  const state = makeNestedState();
  assert.deepEqual(state.nodes.map(node => node.name), ['Engineering']);
  assert.deepEqual(state.nodes[0].children.filter(node => node.type === 'section').map(node => node.name),
    ['Research & Development']);
  assert.deepEqual(state.nodes[0].children[0].children.filter(node => node.type === 'section')
    .map(node => node.name), ['Spare parts test reports']);
  assert.deepEqual(state.nodes[0].children[0].children[0].children,
    [{type: 'board', boardId: boardB}]);
  assert.equal(countSectionsForTest(state.nodes), 3);
  assert.equal(isValidBoardNavigation(state), true);
});

function countSectionsForTest(nodes) {
  return nodes.reduce((count, node) => count + 1 +
    countSectionsForTest(node.children.filter(child => child.type === 'section')), 0);
}

test('all parent levels support rename, color, collapse and expand', () => {
  let state = makeNestedState();
  state = renameBoardSection(state, sectionC, 'Spare Parts QA');
  state = setBoardSectionColor(state, sectionC, '#e05252');
  state = setBoardSectionCollapsed(state, sectionC, true);
  let spare = state.nodes[0].children[0].children.find(node => node.id === sectionC);
  assert.equal(spare.name, 'Spare Parts QA');
  assert.equal(spare.color, '#E05252');
  assert.equal(spare.collapsed, true);
  state = setBoardSectionCollapsed(state, sectionC, false);
  spare = state.nodes[0].children[0].children.find(node => node.id === sectionC);
  assert.equal(spare.collapsed, false);
  assert.equal(createBoardSection(state, '   ', sectionC), state);
  assert.equal(renameBoardSection(state, sectionC, '  '), state);
  assert.equal(setBoardSectionColor(state, sectionC, 'url(javascript:alert(1))'), state);
});

test('boards move to and from nested parents without changing board identity', () => {
  let state = makeNestedState();
  state = moveBoardToSection(state, boardC, sectionC);
  assert.equal(boardNavigationGroupFor(state, boardC), sectionC);
  assert.deepEqual(boardNavigationPathFor(state, boardC), [sectionA, sectionB, sectionC]);
  assert.deepEqual(state.nodes[0].children[0].children[0].children,
    [{type: 'board', boardId: boardB}, {type: 'board', boardId: boardC}]);
  state = moveBoardToSection(state, boardB, null);
  assert.equal(boardNavigationGroupFor(state, boardB), null);
  assert.ok(state.ungroupedOrder.includes(boardB));
  assert.equal(isValidBoardNavigation(state), true);
});

test('mixed child ordering supports boards before and after section nodes', () => {
  let state = makeNestedState();
  state = moveNavigationNode(state, 'board', boardC, 'section', sectionB, 'before');
  const before = state.nodes[0].children.map(node =>
    node.type === 'section' ? node.id : node.boardId);
  assert.deepEqual(before, [boardC, sectionB]);
  state = moveNavigationNode(state, 'board', boardC, 'section', sectionB, 'after');
  const after = state.nodes[0].children.map(node =>
    node.type === 'section' ? node.id : node.boardId);
  assert.deepEqual(after, [sectionB, boardC]);
  assert.equal(isValidBoardNavigation(state), true);
});

test('boards dropped against root sections become children; sections never enter Ungrouped', () => {
  let state = makeNestedState();
  state = moveNavigationNode(state, 'board', boardC, 'section', sectionA, 'before');
  assert.equal(boardNavigationGroupFor(state, boardC), sectionA);
  const unchanged = moveNavigationNode(state, 'section', sectionA, 'board', boardC, 'before');
  assert.equal(unchanged, state);
});

test('a parent can move to another level with its complete subtree', () => {
  let state = makeNestedState();
  state = createBoardSection(state, 'Projects', '99999999-9999-4999-8999-999999999999');
  const projects = '99999999-9999-4999-8999-999999999999';
  state = moveSectionToParent(state, sectionB, projects);
  assert.equal(boardNavigationParentForSection(state, sectionB), projects);
  assert.deepEqual(state.nodes[1].children.map(node => node.id), [sectionB]);
  assert.deepEqual(state.nodes[1].children[0].children[0].children,
    [{type: 'board', boardId: boardB}]);
  assert.equal(isValidBoardNavigation(state), true);
});

test('cycle prevention rejects moving a parent into itself or a descendant', () => {
  const state = makeNestedState();
  assert.equal(moveSectionToParent(state, sectionA, sectionA), state);
  assert.equal(moveSectionToParent(state, sectionA, sectionB), state);
  assert.equal(moveSectionToParent(state, sectionB, sectionC), state);
  assert.equal(moveNavigationNode(state, 'section', sectionA, 'section', sectionC, 'inside'), state);
  assert.equal(moveNavigationNode(state, 'section', sectionB, 'section', sectionB, 'inside'), state);
});

test('generic drop operations support inside, before and after for board and section nodes', () => {
  let state = makeNestedState();
  state = moveNavigationNode(state, 'board', boardC, 'section', sectionC, 'inside');
  assert.equal(boardNavigationGroupFor(state, boardC), sectionC);
  state = moveNavigationNode(state, 'section', sectionC, 'section', sectionB, 'after');
  assert.equal(boardNavigationParentForSection(state, sectionC), sectionA);
  const siblings = state.nodes[0].children.map(node => node.id);
  assert.deepEqual(siblings, [sectionB, sectionC]);
  state = moveNavigationNode(state, 'section', sectionC, 'section', sectionB, 'before');
  assert.deepEqual(state.nodes[0].children.map(node => node.id), [sectionC, sectionB]);
  assert.equal(isValidBoardNavigation(state), true);
});

test('deleting a nested parent promotes its mixed children in their existing order', () => {
  let state = makeNestedState();
  state = moveBoardToSection(state, boardC, sectionB);
  state = deleteBoardSection(state, sectionB);
  const children = state.nodes[0].children;
  assert.deepEqual(children.map(node => node.type === 'section' ? node.id : node.boardId),
    [sectionC, boardA, boardC]);
  assert.deepEqual(children.find(node => node.id === sectionC).children,
    [{type: 'board', boardId: boardB}]);
  assert.equal(isValidBoardNavigation(state), true);
});

test('deleting a root parent promotes child sections and returns direct boards to ungrouped', () => {
  let state = makeNestedState();
  state = moveBoardToSection(state, boardC, sectionA);
  state = deleteBoardSection(state, sectionA);
  assert.deepEqual(state.nodes.map(node => node.id), [sectionB]);
  assert.deepEqual(state.ungroupedOrder, [boardC]);
  assert.deepEqual(state.nodes[0].children[0].children, [{type: 'board', boardId: boardB}]);
  assert.equal(isValidBoardNavigation(state), true);
});

test('keyboard sibling reordering works with mixed section and board children', () => {
  let state = makeNestedState();
  state = moveBoardToSection(state, boardC, sectionA);
  state = reorderBoardSection(state, sectionB, 1);
  assert.deepEqual(state.nodes[0].children.map(node =>
    node.type === 'section' ? node.id : node.boardId), [boardC, sectionB]);
  state = reorderBoardInGroup(state, boardC, 1);
  assert.deepEqual(state.nodes[0].children.map(node =>
    node.type === 'section' ? node.id : node.boardId), [sectionB, boardC]);
});

test('adjacent-group movement traverses the recursive section order', () => {
  let state = makeNestedState();
  assert.equal(boardNavigationGroupFor(state, boardC), null);
  state = moveBoardToAdjacentGroup(state, boardC, 1);
  assert.equal(boardNavigationGroupFor(state, boardC), sectionA);
  state = moveBoardToAdjacentGroup(state, boardC, 1);
  assert.equal(boardNavigationGroupFor(state, boardC), sectionB);
  state = moveBoardToAdjacentGroup(state, boardC, 1);
  assert.equal(boardNavigationGroupFor(state, boardC), sectionC);
});

test('normalization removes duplicate assignments and appends newly available boards', () => {
  const normalized = normalizeBoardNavigation({
    version: 2,
    nodes: [{
      type: 'section',
      id: sectionA,
      name: 'Engineering',
      color: '#123456',
      collapsed: false,
      children: [
        {type: 'board', boardId: boardA},
        {type: 'board', boardId: boardA},
        {type: 'section', id: sectionB, name: 'Research', color: '#abcdef',
          collapsed: false, children: [{type: 'board', boardId: boardB}]}
      ]
    }],
    ungroupedOrder: [boardB]
  }, [boardA, boardB, boardC]);
  assert.deepEqual(normalized.nodes[0].children.map(node =>
    node.type === 'board' ? node.boardId : node.id), [boardA, sectionB]);
  assert.deepEqual(normalized.ungroupedOrder, [boardC]);
  assert.equal(isValidBoardNavigation(normalized), true);
});

test('validation rejects duplicate section IDs, duplicate board IDs and excessive depth', () => {
  const duplicateSections = {
    version: 2,
    nodes: [
      {type: 'section', id: sectionA, name: 'A', color: '#123456', collapsed: false, children: []},
      {type: 'section', id: sectionA, name: 'B', color: '#123456', collapsed: false, children: []}
    ],
    ungroupedOrder: []
  };
  assert.equal(isValidBoardNavigation(duplicateSections), false);

  const duplicateBoards = {
    version: 2,
    nodes: [{type: 'section', id: sectionA, name: 'A', color: '#123456', collapsed: false,
      children: [{type: 'board', boardId: boardA}]}],
    ungroupedOrder: [boardA]
  };
  assert.equal(isValidBoardNavigation(duplicateBoards), false);

  let deep = {type: 'section', id: sectionA, name: 'Deep', color: '#123456',
    collapsed: false, children: []};
  const deepRoot = deep;
  for (let index = 1; index < BOARD_NAV_MAX_DEPTH + 1; index++) {
    deep.children = [{
      type: 'section',
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-' + String(index).padStart(12, '0'),
      name: 'Level ' + index,
      color: '#123456',
      collapsed: false,
      children: []
    }];
    deep = deep.children[0];
  }
  assert.equal(isValidBoardNavigation({version: 2, nodes: [deepRoot], ungroupedOrder: []}), false);
});

test('section and board limits remain bounded', () => {
  let state = createBoardNavigation([boardA]);
  for (let index = 0; index < BOARD_NAV_MAX_SECTIONS; index++) {
    const id = 'aaaaaaaa-aaaa-4aaa-8aaa-' + String(index + 1).padStart(12, '0');
    state = createBoardSection(state, 'Section ' + index, id);
  }
  assert.equal(countSectionsForTest(state.nodes), BOARD_NAV_MAX_SECTIONS);
  assert.equal(createBoardSection(state, 'One too many', sectionB), state);
  assert.equal(BOARD_NAV_MAX_BYTES, 65536);
  assert.ok(BOARD_NAV_TTL_MS >= 365 * 24 * 60 * 60 * 1000);
  assert.equal(isValidBoardNavigation(state), true);
});

test('non-UUID board identifiers remain valid in nested and ungrouped preferences', () => {
  const slug = 'board-alpha-03';
  const state = normalizeBoardNavigation({
    version: 2,
    nodes: [{
      type: 'section', id: sectionA, name: 'Operations', color: '#123456',
      collapsed: false, children: [{type: 'board', boardId: slug}]
    }],
    ungroupedOrder: ['board-beta-02']
  }, ['board-gamma-04']);
  assert.equal(isValidBoardNavigation(state), true);
  assert.deepEqual(state.nodes[0].children, [{type: 'board', boardId: slug}]);
  assert.deepEqual(state.ungroupedOrder, ['board-beta-02', 'board-gamma-04']);
});

test('all 256 board entries remain unique and fit the recursive preference limit', () => {
  const boardIds = Array.from({length: 256}, (_, index) =>
    'a0000000-0000-4000-8000-' + String(index + 1).padStart(12, '0'));
  let state = createBoardNavigation(boardIds);
  state = createBoardSection(state, 'Operations', sectionA);
  state = createBoardSection(state, 'Field work', sectionB, sectionA);
  for (let index = 0; index < 128; index++) {
    state = moveBoardToSection(state, boardIds[index], index % 2 ? sectionB : sectionA);
  }
  const normalized = normalizeBoardNavigation(state, boardIds);
  const assigned = [];
  const collect = nodes => {
    for (const node of nodes) {
      if (node.type === 'board') assigned.push(node.boardId);
      else collect(node.children);
    }
  };
  collect(normalized.nodes);
  assigned.push(...normalized.ungroupedOrder);
  assert.equal(assigned.length, 256);
  assert.equal(new Set(assigned).size, 256);
  assert.equal(isValidBoardNavigation(normalized), true);
  assert.ok(new TextEncoder().encode(JSON.stringify(normalized)).byteLength <= BOARD_NAV_MAX_BYTES);
});

test('preference store retains browser-local fallback without claiming IndexedDB persistence', async () => {
  const store = new BoardNavigationPreferenceStore({idb: null});
  const state = makeNestedState();
  assert.equal(await store.write(scope, state), false);
  assert.deepEqual(await store.read(scope), state);
  assert.equal(await store.read('invalid'), null);
  await store.flush();
});

test('module remains local presentation state and introduces no model training or server calls', () => {
  const source = readFileSync('frontend/board-navigation-sections.js', 'utf8');
  assert.doesNotMatch(source, /fetch\(|XMLHttpRequest|\.rpc\(|supabase|service_role/);
  assert.doesNotMatch(source, /\.style\s*\.|\.style\s*=|\.cssText\s*=|createElement\(['"]style['"]\)/);
  assert.doesNotMatch(source, /gradient descent|backpropagation|fine.?tun|retrain|training loop/i);
  assert.match(source, /BOARD_NAV_MODEL_VERSION = 2/);
  assert.match(source, /value.version === 1/);
  const app = readFileSync('frontend/app.js', 'utf8');
  assert.match(app, /data-board-nav-scope=/);
  const shell = readFileSync('frontend/monday-inspired-ui.js', 'utf8');
  // CP-SHELL-06: personal sections are replaced by the workspace Content tree.
  assert.doesNotMatch(shell, /mountBoardNavigationSections\(app\)/);
  assert.match(shell, /replaced by the workspace Content tree/);
});

test('nested styles preserve desktop, mobile, focus, reduced-motion and dark-theme support', () => {
  const css = readFileSync('frontend/board-navigation-sections.css', 'utf8');
  assert.match(css, /@media\s*\(max-width:\s*810px\)/);
  assert.match(css, /:focus-visible/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /data-aps-monday-theme="dark"/);
  assert.match(css, /data-drop-position/);
});
