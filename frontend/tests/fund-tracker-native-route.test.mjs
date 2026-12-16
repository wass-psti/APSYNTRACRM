import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { readFundTrackerRouteContext } from '../apps/FundTracker/native-route-context.js';
import {
  parseFundTrackerApplicationRoute,
  fundTrackerRecordHref,
} from '../apps/FundTracker/fund-tracker-application.js';

const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const userId = '11111111-1111-4111-8111-111111111111';
const workspaceId = '00000000-0000-4000-8000-000000000001';
const requestId = '33333333-3333-4333-8333-333333333333';
const signedContext = { user_id: userId, workspace_id: workspaceId };
const payload = { contract: 'native-app-context-v1', moduleId: 'fund-released-tracker',
  userId, workspaceId, role: 'FINANCE_APPROVER' };

function signedAuth() {
  return { isSignedIn: true, userId, accessToken: 'disposable-token' };
}

test('the signed resolver rejects wrong module, user, workspace, and a replaced token', async () => {
  const auth = signedAuth();
  for (const bad of [
    { ...payload, moduleId: 'tradelink' },
    { ...payload, userId: 'other' },
    { ...payload, workspaceId: 'other' },
  ]) {
    await assert.rejects(readFundTrackerRouteContext({
      auth, currentContext: () => signedContext, api: { rpc: async () => bad },
    }), /changed or is unavailable/);
  }
  await assert.rejects(readFundTrackerRouteContext({
    auth, currentContext: () => signedContext, api: { rpc: async () => {
      auth.accessToken = 'replacement-token';
      return payload;
    } },
  }), /changed or is unavailable/);
});

const routeStart = app.indexOf(" if(parts[0]==='fund-tracker'){");
const routeEnd = app.indexOf(" if(parts[0]==='time-tracker'){", routeStart);
assert.ok(routeStart >= 0 && routeEnd > routeStart);
const route = app.slice(routeStart, routeEnd);

async function runFundTrackerEntry(hash, { denied = false, navigateAway = false } = {}) {
  const calls = [];
  const auth = signedAuth();
  const state = { context: signedContext, boardId: 'previous-board', board: {}, frtReturnScrollTop: 0 };
  const location = { hash };
  await runInNewContext('(async()=>{' + route + '})()', {
    state, location, hash, auth, frtRouteScope: null, pendingBoardContent: null,
    parts: ['fund-tracker'], routeSerial: 1, parseFundTrackerApplicationRoute,
    readFundTrackerRouteContext, errorMessage: error => error.message,
    api: null,
    db: { rpc: async name => {
      calls.push([name]);
      if (denied) throw Error('denied by signed resolver');
      if (navigateAway) location.hash = '#/overview';
      return payload;
    } },
    beginApplicationRouteRead: () => hash,
    finishApplicationRouteRead: token => token === location.hash,
    boardCacheChannel: { stop() {} }, render() {},
    loadFRTFinance: async (company, _seq, search) => {
      calls.push(['native snapshot', company, search]);
      state.frtFinance = { requests: [{ requestId }] };
    },
    loadFRTFinanceDetail: async id => calls.push(['signed detail', id]),
    finishFundTrackerRouteActions() {},
    loadBoard() { throw Error('Legacy board loader called'); },
  });
  return { calls, state };
}

for (const company of ['WAO', 'WASS', 'PSTI']) {
  test(company + ' app launch and saved request link never enter the board loader', async () => {
    const home = await runFundTrackerEntry('#/fund-tracker?company=' + company);
    assert.equal(home.state.view, 'fund-tracker');
    assert.equal(home.state.board, null);
    assert.equal(home.state.boardId, null);
    assert.deepEqual(home.calls, [['native_fund_tracker_context'], ['native snapshot', company, '']]);

    const record = await runFundTrackerEntry(fundTrackerRecordHref(company, requestId) + '?q=old');
    assert.deepEqual(record.calls, [
      ['native_fund_tracker_context'], ['native snapshot', company, ''], ['signed detail', requestId],
    ]);
  });
}

test('denial or superseded navigation does not read financial records or fall back to boards', async () => {
  const denied = await runFundTrackerEntry('#/fund-tracker', { denied: true });
  assert.match(denied.state.error, /denied by signed resolver/);
  assert.deepEqual(denied.calls, [['native_fund_tracker_context']]);
  const stale = await runFundTrackerEntry('#/fund-tracker', { navigateAway: true });
  assert.deepEqual(stale.calls, [['native_fund_tracker_context']]);
  assert.equal(stale.state.view, undefined);
});

test('cold Fund Tracker entry defers the board catalog and refresh returns before board reads', () => {
  assert.match(app, /skipCatalog=isFundTrackerEntryHash\(location.hash\)/);
  assert.match(app, /listBoards:\(\)=>skipCatalog\?Promise.resolve\(\[\]\):/);
  const sync = app.slice(app.indexOf('async function reconcilePlatformSync('));
  assert.ok(sync.indexOf("if(view==='fund-tracker'){") < sync.indexOf("await db.allowed(boardId,'view')"));
  assert.doesNotMatch(route, /nativeApplicationBoardContext|loadBoard\(/);
});

test('committed navigation dismisses the previous request attachment panel, not refresh', () => {
  const handler = app.slice(app.indexOf("window.addEventListener('hashchange'"));
  const close = "if(state.frtStandalone===true&&nextHash!==approvedRouteHash&&modal?.querySelector('[data-frt-attachment-upload]'))hideModal();";
  assert.ok(handler.includes(close));
  assert.ok(handler.indexOf(close) > handler.indexOf('!confirm(unsavedTradeLinkWarning)'));
});
