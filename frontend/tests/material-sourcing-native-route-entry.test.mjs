import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const boardId = 'material-board';
const userId = 'signed-user';
const workspaceId = 'signed-workspace';
function between(start, end) {
  const first = app.indexOf(start);
  assert.notEqual(first, -1, start);
  const last = app.indexOf(end, first + start.length);
  assert.notEqual(last, -1, end);
  return app.slice(first, last);
}

function entry({ read, retain = false, hash = '#/material-sourcing' }) {
  const state = { context: { user_id: userId, workspace_id: workspaceId } };
  let refreshes = 0;
  const context = {
    MATERIAL_SOURCING_BOARD_ID: boardId,
    routeSerial: 0,
    state,
    auth: { userId, isSignedIn: true },
    location: { hash },
    canRetainVisibleBoard: () => retain,
    refreshMaterialSourcingView: () => ++refreshes,
    boardCacheChannel: { start() {} },
    resetBoardBackedRouteState: () => ++context.routeSerial,
    showBoardBackedRouteLoading(id, tab) {
      Object.assign(state, { boardId: id, tab, loading: true, board: null });
    },
    readMaterialSourcingState: read,
    materialSourcingView: path => path.endsWith('/add') ? 'add' : 'list',
    errorMessage: error => error.message,
    render() {},
    loadBoard() { throw new Error('legacy loadBoard must not run'); },
  };
  const load = runInNewContext(
    between('async function loadMaterialSourcingRoute()', '\nasync function loadBoard(')
      + '\nloadMaterialSourcingRoute;',
    context,
  );
  return { state, context, load, refreshes: () => refreshes };
}

test('Material Sourcing canonical launch and legacy saved records dispatch without loadBoard', () => {
  const direct = between(" if(parts[0]==='material-sourcing'){", " if(parts[0]==='boards'&&validUuid(parts[1])){");
  assert.match(direct, /await loadMaterialSourcingRoute\(\)/);
  assert.doesNotMatch(direct, /\bloadBoard\(/);
  assert.match(app, /parts\[1\]===MATERIAL_SOURCING_BOARD_ID&&\(!parts\[2\]\|\|parts\[2\]==='sourcing'\)[\s\S]{0,280}return onRoute\(\)/);
  assert.match(app, /MATERIAL_SOURCING_BOARD_ID&&parts\[2\]==='native'&&parts\[3\]==='materials'\?'sourcing'/);
  assert.match(app, /if\(requested==='sourcing'\)await loadMaterialSourcingRoute\(\);\s*else await loadBoard\(parts\[1\],requested\);\s*await openPendingGlobalSearchItem\(parts\[1\]\);\s*await openPendingNativeSearchRecord\(parts\[1\]\)/);
});

test('Material Sourcing entry preserves signed rights and the Add view', async () => {
  const detail = { materialEntryMode: 'board' };
  const permissions = { labels: [] };
  const route = entry({ hash: '#/material-sourcing/add', read: async current => {
    assert.equal(current(), true);
    return [detail, true, false, permissions];
  }});
  await route.load();
  assert.equal(route.state.board, detail);
  assert.equal(route.state.edit, true);
  assert.equal(route.state.boardManage, false);
  assert.equal(route.state.boardUi, permissions);
  assert.equal(route.state.mrhAddView, true);
  assert.equal(route.state.loading, false);
});

test('Material Sourcing entry discards a signed result after the workspace changes', async () => {
  let finish;
  const route = entry({ read: () => new Promise(resolve => { finish = resolve; }) });
  const pending = route.load();
  route.state.context.workspace_id = 'other-workspace';
  finish([{ materialEntryMode: 'ordinary' }, false, false, null]);
  await pending;
  assert.equal(route.state.board, null);
  assert.equal(route.state.edit, undefined);
});

test('Material Sourcing entry keeps signed denial and background refresh behavior', async () => {
  const denied = entry({ read: async () => { throw new Error('Signed access denied'); } });
  await denied.load();
  assert.equal(denied.state.board, null);
  assert.equal(denied.state.edit, false);
  assert.equal(denied.state.boardManage, false);
  assert.equal(denied.state.error, 'Signed access denied');
  assert.equal(denied.state.loading, false);

  const retained = entry({ retain: true, read: () => { throw new Error('refresh must not remount'); } });
  await retained.load();
  assert.equal(retained.refreshes(), 1);
});
