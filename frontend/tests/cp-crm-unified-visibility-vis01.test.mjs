import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

import { FuelTrackV3DomainClient } from '../fueltrack-v3-domain-client.js';
import {
  mergeFuelTrackSharedSummary,
  projectFuelTrackApprovals,
  projectFuelTrackLightFuels,
  verifyFuelTrackBackendSnapshot,
  verifyFuelTrackSharedSummary,
} from '../fueltrack-v3-backend-projections.js';
import {
  modelFuelTrackSignedRequests,
  renderFuelTrackSignedRequestsRich,
} from '../fueltrack-v3-signed-views.js';

const BOARD_ID = '11111111-1111-4111-8111-111111111111';
const WORKSPACE_ID = '22222222-2222-4222-8222-222222222222';
const OWNER_ID = '33333333-3333-4333-8333-333333333333';
const OWNER_ROW_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const PEER_ROW_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const OTHER_ADMIN_ROW_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const OWNER_CREATED = '2026-12-12T08:00:00.000Z';
const PEER_CREATED = '2026-12-12T09:00:00.000Z';

function summary(total, submitted, approved) {
  return {
    total,
    submitted,
    approved,
    rejected: 0,
    refuelingDone: 0,
    completed: 0,
  };
}

function sharedRow({
  id,
  kind = 'vehicle',
  state = 'submitted',
  requestor_name,
  created_at,
  is_mine,
}) {
  return {
    id,
    kind,
    state,
    revision: 1,
    requestor_name,
    reference: kind === 'vehicle' ? 'TEST-PLATE-01' : 'Container × 2',
    created_at,
    updated_at: created_at,
    completed_at: state === 'completed' ? created_at : null,
    is_mine,
  };
}

function fullRow({
  id,
  kind = 'vehicle',
  state = 'submitted',
  requestor_name,
  created_at,
  is_mine,
  details = {},
}) {
  const row = sharedRow({ id, kind, state, requestor_name, created_at, is_mine });
  delete row.reference;
  return { ...row, details };
}

function sharedSnapshot(role = 'User') {
  const rows = [
    sharedRow({
      id: PEER_ROW_ID,
      kind: 'container',
      state: 'approved',
      requestor_name: 'Peer Member',
      created_at: PEER_CREATED,
      is_mine: false,
    }),
    sharedRow({
      id: OWNER_ROW_ID,
      requestor_name: 'Owner Member',
      created_at: OWNER_CREATED,
      is_mine: true,
    }),
  ];
  return {
    status: 'VERIFIED_SHARED_SUMMARY_READ',
    boardId: BOARD_ID,
    workspaceId: WORKSPACE_ID,
    role,
    rows,
    myRows: [rows[1]],
    summary: summary(2, 1, 1),
    mySummary: summary(1, 1, 0),
    limit: 200,
    hasMore: false,
    hasMoreMine: false,
  };
}

function personalSnapshot(role = 'User') {
  return {
    status: 'VERIFIED_READ',
    boardId: BOARD_ID,
    workspaceId: WORKSPACE_ID,
    role,
    rows: [
      fullRow({
        id: OWNER_ROW_ID,
        requestor_name: 'Owner Member',
        created_at: OWNER_CREATED,
        is_mine: true,
        details: {
          plate: 'PRIVATE-PLATE-OWNER',
          purpose: 'Private fuel purpose',
          owner: 'Owner Member',
          origin: 'Private origin',
          destination: 'Private destination',
          odometer: 100,
          distance: 20,
        },
      }),
    ],
    summary: {
      ...summary(1, 1, 0),
      totalAmount: 1250,
      totalLiters: 42,
      approvedToday: 0,
      rejectedToday: 0,
      decisionsToday: 0,
      pendingCount: 1,
      activeQueue: 0,
      completedToday: 0,
      overdueCount: 0,
    },
  };
}

function readFile(path) {
  return readFileSync(resolve(fileURLToPath(new URL('.', import.meta.url)), path), 'utf8');
}

test('shared summary validates the exact field allowlist and signed board scope', () => {
  const value = sharedSnapshot();
  assert.equal(verifyFuelTrackSharedSummary(value, BOARD_ID, WORKSPACE_ID), value);
  assert.equal(verifyFuelTrackSharedSummary(value, BOARD_ID, '99999999-9999-4999-8999-999999999999'), null);
  assert.equal(verifyFuelTrackSharedSummary(value, '99999999-9999-4999-8999-999999999999', WORKSPACE_ID), null);

  const legacyShape = structuredClone(value);
  for (const row of [...legacyShape.rows, ...legacyShape.myRows]) {
    delete row.reference;
    delete row.completed_at;
  }
  assert.equal(verifyFuelTrackSharedSummary(legacyShape, BOARD_ID, WORKSPACE_ID), legacyShape);

  const withEmail = structuredClone(value);
  withEmail.rows[0].requestor_name = 'peer@example.test';
  assert.equal(verifyFuelTrackSharedSummary(withEmail, BOARD_ID, WORKSPACE_ID), null);

  const withPrivateField = structuredClone(value);
  withPrivateField.rows[0].receipt_number = 'R-001';
  assert.equal(verifyFuelTrackSharedSummary(withPrivateField, BOARD_ID, WORKSPACE_ID), null);

  const invalidPartialFlag = structuredClone(value);
  invalidPartialFlag.hasMore = true;
  assert.equal(verifyFuelTrackSharedSummary(invalidPartialFlag, BOARD_ID, WORKSPACE_ID), null);

  const extraSummaryField = structuredClone(value);
  extraSummaryField.summary.totalAmount = 1250;
  assert.equal(verifyFuelTrackSharedSummary(extraSummaryField, BOARD_ID, WORKSPACE_ID), null);

  const invalidPersonalCounts = structuredClone(value);
  invalidPersonalCounts.mySummary = summary(3, 3, 0);
  assert.equal(verifyFuelTrackSharedSummary(invalidPersonalCounts, BOARD_ID, WORKSPACE_ID), null);

  const unorderedRows = structuredClone(value);
  unorderedRows.rows.reverse();
  assert.equal(verifyFuelTrackSharedSummary(unorderedRows, BOARD_ID, WORKSPACE_ID), null);

  const independentMyPage = structuredClone(value);
  independentMyPage.limit = 2;
  independentMyPage.summary = summary(3, 2, 1);
  independentMyPage.hasMore = true;
  independentMyPage.myRows = [sharedRow({
    id: OTHER_ADMIN_ROW_ID,
    requestor_name: 'Older Owner Member',
    created_at: '2026-12-11T08:00:00.000Z',
    is_mine: true,
  })];
  assert.equal(verifyFuelTrackSharedSummary(independentMyPage, BOARD_ID, WORKSPACE_ID), independentMyPage);

  const inconsistentCounts = structuredClone(value);
  inconsistentCounts.summary.completed = 1;
  assert.equal(verifyFuelTrackSharedSummary(inconsistentCounts, BOARD_ID, WORKSPACE_ID), null);
});

test('shared and personal pages remain independently bounded', () => {
  const shared = sharedSnapshot();
  shared.limit = 1;
  shared.rows = [shared.rows[0]];
  shared.hasMore = true;

  assert.equal(verifyFuelTrackSharedSummary(shared, BOARD_ID, WORKSPACE_ID), shared);

  const merged = mergeFuelTrackSharedSummary(personalSnapshot('User'), shared);
  assert.ok(merged);
  assert.equal(merged.rows.length, 1);
  assert.equal(merged.rows[0].id, PEER_ROW_ID);
  assert.equal(merged.myRows.length, 1);
  assert.equal(merged.myRows[0].id, OWNER_ROW_ID);
  assert.equal(merged.myRows[0].summary_only, false);
});

test('signed domain client calls the new RPC with the exact board and bounded page size', async () => {
  const calls = [];
  const auth = { isSignedIn: true, userId: OWNER_ID };
  const api = {
    async rpc(name, args) {
      calls.push({ name, args });
      return { ...sharedSnapshot(), limit: args.p_limit };
    },
  };
  const client = new FuelTrackV3DomainClient({
    api,
    auth,
    boardId: BOARD_ID,
    workspaceId: WORKSPACE_ID,
  });

  const result = await client.sharedSummary({ limit: 100 });
  assert.equal(result.status, 'VERIFIED_SHARED_SUMMARY_READ');
  assert.deepEqual(calls, [{
    name: 'fueltrack_v3_shared_summary_read_v2',
    args: { p_board_id: BOARD_ID, p_limit: 100 },
  }]);
  await assert.rejects(() => client.sharedSummary({ limit: 0 }), /Invalid shared summary page size/);

  const mismatchedClient = new FuelTrackV3DomainClient({
    api: { rpc: async () => sharedSnapshot() },
    auth,
    boardId: BOARD_ID,
    workspaceId: WORKSPACE_ID,
  });
  await assert.rejects(
    () => mismatchedClient.sharedSummary({ limit: 100 }),
    /Invalid signed FuelTrack shared summary response/,
  );
});

test('a personal-only fallback never labels a creator-scoped list as All Requests', () => {
  const personal = personalSnapshot('User');
  const model = modelFuelTrackSignedRequests(personal, { scope: 'all', status: 'all', search: '' });
  assert.equal(model.filters.scope, 'mine');
  assert.equal(model.count, 1);
  assert.equal(model.summary.total, 1);
  const html = renderFuelTrackSignedRequestsRich(personal, { scope: 'all', status: 'all', search: '' });
  assert.match(html, /My Requests/);
  assert.match(html, /Shared summary unavailable\. Showing only your existing personal requests\./);
});

test('shared summary merge keeps peer rows summary-only and retains the owner private detail', () => {
  const personal = personalSnapshot('User');
  personal.rows[0].requestor_name = 'owner@example.test';
  const merged = mergeFuelTrackSharedSummary(personal, sharedSnapshot('User'));

  assert.ok(verifyFuelTrackBackendSnapshot(merged, BOARD_ID, WORKSPACE_ID));
  assert.equal(merged.rows.length, 2);
  assert.equal(merged.summary.total, 2);
  assert.equal(merged.personalSummary.totalAmount, 1250);
  assert.equal(merged.rows.find((row) => row.id === OWNER_ROW_ID).summary_only, false);
  assert.equal(merged.rows.find((row) => row.id === OWNER_ROW_ID).details.plate, 'PRIVATE-PLATE-OWNER');
  assert.equal(merged.rows.find((row) => row.id === OWNER_ROW_ID).requestor_name, 'Owner Member');

  const peer = merged.rows.find((row) => row.id === PEER_ROW_ID);
  assert.equal(peer.summary_only, true);
  assert.deepEqual(peer.details, {});
  assert.equal(merged.myRows.length, 1);
  assert.equal(merged.myRows[0].id, OWNER_ROW_ID);
  assert.equal(merged.mySummary.total, 1);
});

test('All Requests and My Requests use the correct shared and personal populations', () => {
  const merged = mergeFuelTrackSharedSummary(personalSnapshot('User'), sharedSnapshot('User'));
  const all = modelFuelTrackSignedRequests(merged, { scope: 'all', status: 'all', search: '' });
  const mine = modelFuelTrackSignedRequests(merged, { scope: 'mine', status: 'all', search: '' });

  assert.equal(all.count, 2);
  assert.equal(all.summary.total, 2);
  assert.deepEqual(new Set(all.rows.map((row) => row.id)), new Set([OWNER_ROW_ID, PEER_ROW_ID]));
  assert.equal(mine.count, 1);
  assert.equal(mine.summary.total, 1);
  assert.deepEqual(mine.rows.map((row) => row.id), [OWNER_ROW_ID]);

  const privateSearchInAll = modelFuelTrackSignedRequests(merged, {
    scope: 'all',
    status: 'all',
    search: 'private fuel purpose',
  });
  assert.equal(privateSearchInAll.count, 1);
  const peerPrivateSearchInAll = modelFuelTrackSignedRequests(merged, {
    scope: 'all',
    status: 'all',
    search: 'peer private purpose',
  });
  assert.equal(peerPrivateSearchInAll.count, 0);

  const privateSearchInMine = modelFuelTrackSignedRequests(merged, {
    scope: 'mine',
    status: 'all',
    search: 'private fuel purpose',
  });
  assert.equal(privateSearchInMine.count, 1);

  const stableReferenceSearch = modelFuelTrackSignedRequests(merged, {
    scope: 'all',
    status: 'all',
    search: 'FT-AAAAAAAAAAAA',
  });
  assert.equal(stableReferenceSearch.count, 1);
  assert.equal(stableReferenceSearch.rows[0].id, OWNER_ROW_ID);
});

test('shared detail rendering never exposes a non-owner plate, purpose, or receipt data', () => {
  const merged = mergeFuelTrackSharedSummary(personalSnapshot('User'), sharedSnapshot('User'));
  const html = renderFuelTrackSignedRequestsRich(merged, {
    scope: 'all',
    status: 'all',
    expandedId: PEER_ROW_ID,
  });

  const peerRowStart = html.indexOf(`data-id="${PEER_ROW_ID}"`);
  assert.notEqual(peerRowStart, -1);
  const peerDetailStart = html.indexOf('<tr class="ft3-request-detail-row">', peerRowStart);
  assert.notEqual(peerDetailStart, -1);
  const peerDetailEnd = html.indexOf('</tr>', peerDetailStart);
  const peerDetailHtml = html.slice(peerDetailStart, peerDetailEnd);

  assert.match(peerDetailHtml, /Shared request summary/);
  assert.match(peerDetailHtml, /Request type/);
  assert.match(peerDetailHtml, /Revision/);
  assert.match(peerDetailHtml, /Created/);
  assert.match(peerDetailHtml, /Updated/);
  assert.match(peerDetailHtml, /Is mine/);
  assert.match(peerDetailHtml, /Detailed request fields and receipts remain subject to existing permissions/);
  assert.doesNotMatch(peerDetailHtml, /PRIVATE-PLATE-OWNER|Private fuel purpose|receipt_number/i);
  assert.match(html, /PRIVATE-PLATE-OWNER/);
  assert.match(html, /Private fuel purpose/);
  assert.match(html, /FT-BBBBBBBBBBBB/);
});

test('regular User LightFuels uses personal counts and only owner rows from the shared page', () => {
  const personal = personalSnapshot('User');
  personal.rows[0].state = 'approved';
  personal.rows[0].revision = 2;
  personal.summary = {
    ...personal.summary,
    submitted: 0,
    approved: 1,
    pendingCount: 0,
    activeQueue: 1,
  };

  const shared = sharedSnapshot('User');
  shared.rows[1].state = 'approved';
  shared.rows[1].revision = 2;
  shared.myRows = [shared.rows[1]];
  shared.summary = summary(2, 0, 2);
  shared.mySummary = summary(1, 0, 1);

  const merged = mergeFuelTrackSharedSummary(personal, shared);
  assert.ok(merged);
  const lightFuels = projectFuelTrackLightFuels(merged);
  assert.ok(lightFuels);
  assert.equal(lightFuels.role, 'User');
  assert.equal(lightFuels.activeCount, 1);
  assert.deepEqual(lightFuels.queue.map((row) => row.id), [OWNER_ROW_ID]);
  assert.equal(lightFuels.queue.some((row) => row.id === PEER_ROW_ID), false);
  assert.equal(lightFuels.processedCount, 0);
});

test('admin detail projections never promote a summary-only row into approval or refueling actions', () => {
  const adminPersonal = personalSnapshot('Admin');
  adminPersonal.rows[0].requestor_name = 'Admin Member';
  adminPersonal.rows[0].id = OTHER_ADMIN_ROW_ID;
  adminPersonal.rows[0].created_at = '2026-12-12T10:00:00.000Z';
  adminPersonal.rows[0].updated_at = '2026-12-12T10:00:00.000Z';
  adminPersonal.rows[0].details.plate = 'ADMIN-PLATE';
  adminPersonal.summary = {
    ...adminPersonal.summary,
    total: 1,
    submitted: 1,
    pendingCount: 1,
    activeQueue: 0,
  };

  const shared = sharedSnapshot('Admin');
  shared.rows[0].state = 'submitted';
  shared.rows[1].state = 'approved';
  shared.rows = [
    ...shared.rows,
    sharedRow({
      id: OTHER_ADMIN_ROW_ID,
      requestor_name: 'Admin Member',
      created_at: '2026-12-12T10:00:00.000Z',
      is_mine: true,
    }),
  ];
  shared.rows[1].is_mine = false;
  shared.rows.sort((left, right) =>
    right.created_at.localeCompare(left.created_at) || right.id.localeCompare(left.id),
  );
  shared.myRows = shared.rows.filter((row) => row.id === OTHER_ADMIN_ROW_ID);
  shared.summary = summary(3, 2, 1);
  shared.mySummary = summary(1, 1, 0);

  const merged = mergeFuelTrackSharedSummary(adminPersonal, shared);
  assert.ok(merged);
  const peer = merged.rows.find((row) => row.id === PEER_ROW_ID);
  assert.equal(peer.summary_only, true);

  const approvals = projectFuelTrackApprovals(merged);
  assert.ok(approvals);
  assert.equal(approvals.pending.some((row) => row.id === PEER_ROW_ID), false);

  const lightFuels = projectFuelTrackLightFuels(merged);
  assert.ok(lightFuels);
  assert.equal(lightFuels.queue.some((row) => row.id === PEER_ROW_ID), false);
  assert.equal(lightFuels.queue.some((row) => row.id === OWNER_ROW_ID), false);
});

test('FuelTrack UI and global search consume the same shared projection without searching private fields', () => {
  const app = readFile('../app.js');
  const requests = readFile('../apps/FuelTrack/ui/components/FuelTrackRequests.tsx');
  const signedViews = readFile('../fueltrack-v3-signed-views.js');
  const dashboard = readFile('../apps/FuelTrack/ui/components/FuelTrackDashboard.tsx');
  const filters = readFile('../fueltrack-v3-requests.js');
  const api = readFile('../data.js');
  const preflight = readFile('../fueltrack-v3-signed-preflight.js');
  const searchStart = app.indexOf('const fuelTrackNativeSearchAdapter=');
  const searchEnd = app.indexOf('const fuelTransNativeSearchAdapter=', searchStart);
  const searchAdapter = app.slice(searchStart, searchEnd);

  assert.ok(app.includes('mergeFuelTrackSharedSummary'));
  assert.match(app, /function canManageFuelTrackRequest/);
  assert.match(app, /record\.requested_by===userId/);
  assert.match(app, /async function readFuelTrackBackendSnapshot/);
  assert.match(app, /client\.sharedSummary\(\{limit\}\)/);
  assert.ok(app.includes("sharedSummaryStatus:'UNAVAILABLE'"));
  assert.match(app, /record\.summary_only/);
  assert.match(app, /!row\.summary_only/);
  assert.match(app, /const visibleRows=f\.scope==='mine'/);
  assert.ok(app.includes("case 'ft3-signed-request-scope':"));
  assert.ok(app.includes("patch.scope!==undefined&&!['all','mine'].includes(patch.scope)"));
  assert.match(searchAdapter, /row\.summary_only\?/);
  assert.match(searchAdapter, /row\.receipt_number/);
  assert.match(searchAdapter, /row\.details\?\.plate/);
  assert.match(searchAdapter, /const fields=row\.summary_only\?/);
  assert.match(searchAdapter, /row\.requestor_name/);

  assert.match(requests, /data-action="ft3-signed-request-scope"/);
  assert.match(requests, /model\.filters\.scope === "mine"/);
  assert.match(requests, /row\.summary_only/);
  assert.match(requests, /\["Is mine", row\.is_mine \? "Yes" : "No"\]/);
  assert.match(requests, /\["Revision", row\.revision\]/);
  assert.match(signedViews, /\['Revision',r\.revision\]/);
  assert.match(signedViews, /\['Is mine',r\.is_mine\?'Yes':'No'\]/);
  assert.match(requests, /scope\.disabled/);
  assert.match(requests, /scopeWarning/);
  assert.match(requests, /row\.id\.replace\(\/-\/g, ""\)\.slice\(0, 12\)/);
  assert.match(dashboard, /snapshot\.personalSummary/);
  assert.match(dashboard, /sharedSummaryAvailable/);
  assert.match(dashboard, /row\.id\.replace\(\/-\/g, ""\)\.slice\(0, 12\)/);
  assert.match(filters, /scope:'all'/);
  assert.match(api, /'fueltrack_v3_shared_summary_read_v2'/);
  assert.match(preflight, /client\.sharedSummary/);
  assert.match(preflight, /WRONG_BOARD_SHARED_SUMMARY_DENIED/);
});
