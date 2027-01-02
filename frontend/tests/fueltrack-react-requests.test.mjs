import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FUELTRACK_V3_ID, fuelTrackV3ApplicationView } from "../fueltrack-v3-application.js";
import { fuelTrackRequestsModel } from "../fueltrack-v3-requests.js";
import { modelFuelTrackSignedRequests as fuelTrackSignedRequestsModel } from "../fueltrack-v3-signed-views.js";
import {
  FUELTRACK_CONTAINER_OPTIONS,
  FUELTRACK_PERSON_OPTIONS,
  FUELTRACK_PLATE_OPTIONS,
} from "../fueltrack-v3-reference-options.js";
import {
  getFuelTrackSubmissionKey,
  clearFuelTrackSubmissionKey,
} from "../fueltrack-v3-submission-key.js";

const workspaceId = "00000000-0000-4000-8000-000000000001";
const dateColumnId = "11111111-1111-4111-8111-111111111111";
const referenceColumnId = "22222222-2222-4222-8222-222222222222";
const boardItemId = "33333333-3333-4333-8333-333333333333";
const requestId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

function boardDetail() {
  return {
    board: {
      id: FUELTRACK_V3_ID,
      name: "FuelTrack+ v3",
      status: "active",
      workspace_id: workspaceId,
      description: "[APSYNTRA:MODULE:fueltrack:v1] Fuel operations.",
    },
    items: [{
      id: boardItemId,
      board_id: FUELTRACK_V3_ID,
      title: "Vehicle fuel request",
      status: "Done",
      archived_at: null,
      created_at: "2026-12-09T02:00:00Z",
      notes: "Controlled request fixture",
    }],
    columns: [
      {
        id: dateColumnId,
        name: "Event Date",
        data_type: "date",
        system_key: null,
        visible: true,
      },
      {
        id: referenceColumnId,
        name: "Fuel Event Ref",
        data_type: "text",
        system_key: null,
        visible: true,
      },
    ],
    values: [
      { item_id: boardItemId, column_id: dateColumnId, value: "2026-12-09" },
      { item_id: boardItemId, column_id: referenceColumnId, value: "FT-01C-001" },
    ],
  };
}

function signedSnapshot() {
  const rows = Array.from({ length: 30 }, (_, index) => ({
    id: index === 0
      ? requestId
      : "bbbbbbbb-bbbb-4bbb-8bbb-" + String(index + 1).padStart(12, "0"),
    kind: index % 2 === 0 ? "vehicle" : "container",
    revision: 1,
    state: index < 12 ? "submitted" : index < 20 ? "approved" : "completed",
    requestor_name: "FuelTrack Requestor " + String(index + 1).padStart(2, "0"),
    details: index % 2 === 0
      ? {
          plate: "FT-" + String(index + 1).padStart(3, "0"),
          owner: "Vehicle Owner",
          origin: "Cebu City",
          destination: "Mandaue",
          purpose: "Controlled browser acceptance request",
          odometer: 12000 + index,
          distance: 18.5,
        }
      : {
          containerCount: 3,
          responsiblePerson: "Fuel Attendant",
          purpose: "Controlled container request",
        },
    created_at: "2026-12-" + String(10 - Math.floor(index / 3)).padStart(2, "0")
      + "T02:00:00Z",
  }));

  return {
    status: "VERIFIED_READ",
    boardId: FUELTRACK_V3_ID,
    workspaceId,
    role: "User",
    rows,
    summary: {
      total: 30,
      submitted: 12,
      approved: 8,
      rejected: 0,
      refuelingDone: 0,
      completed: 10,
      totalAmount: 5000,
      totalLiters: 200,
    },
  };
}

test("board-only request projection preserves search, date, sort and page state", () => {
  const detail = boardDetail();
  const model = fuelTrackRequestsModel(detail, {
    search: "FT-01C-001",
    status: "done",
    from: "2026-12-09",
    to: "2026-12-09",
    sort: "oldest",
    limit: 25,
    expandedId: boardItemId,
  });

  assert.ok(model);
  assert.equal(model.counts.all, 1);
  assert.equal(model.counts.done, 1);
  assert.equal(model.filteredCount, 1);
  assert.equal(model.visible[0].id, boardItemId);
  assert.equal(model.expanded?.id, boardItemId);
  assert.equal(model.canLoadMore, false);
  assert.equal(model.filters.search, "FT-01C-001");
});

test("board request projection supports incremental 25-row pagination", () => {
  const detail = boardDetail();
  detail.items = Array.from({ length: 30 }, (_, index) => ({
    id: index === 0
      ? boardItemId
      : "cccccccc-cccc-4ccc-8ccc-" + String(index + 1).padStart(12, "0"),
    board_id: FUELTRACK_V3_ID,
    title: "Fuel request " + String(index + 1).padStart(2, "0"),
    status: index % 2 === 0 ? "Done" : "Pending",
    archived_at: null,
    created_at: new Date(Date.UTC(2026, 11, 10, index, 0, 0)).toISOString(),
    notes: "Pagination fixture",
  }));
  detail.values = detail.items.flatMap((item, index) => [
    { item_id: item.id, column_id: dateColumnId, value: "2026-12-09" },
    { item_id: item.id, column_id: referenceColumnId, value: "FT-PAGE-" + index },
  ]);

  const firstPage = fuelTrackRequestsModel(detail, { limit: 25 });
  assert.ok(firstPage);
  assert.equal(firstPage.rows.length, 30);
  assert.equal(firstPage.visible.length, 25);
  assert.equal(firstPage.canLoadMore, true);

  const nextPage = fuelTrackRequestsModel(detail, { limit: 50 });
  assert.ok(nextPage);
  assert.equal(nextPage.visible.length, 30);
  assert.equal(nextPage.canLoadMore, false);
});

test("signed request projection retains status, search, sorting, expansion and pagination", () => {
  const snapshot = signedSnapshot();
  const model = fuelTrackSignedRequestsModel(snapshot, {
    search: "fueltrack requestor",
    status: "submitted",
    sort: "oldest",
    limit: 25,
    expandedId: requestId,
  });

  assert.ok(model);
  assert.equal(model.count, 12);
  assert.equal(model.rows.length, 12);
  assert.equal(model.rows[0].id, "bbbbbbbb-bbbb-4bbb-8bbb-000000000010");
  assert.equal(model.filters.status, "submitted");
  assert.equal(model.filters.sort, "oldest");
  assert.equal(model.filters.expandedId, requestId);
  assert.equal(model.hasMore, false);

  const page = fuelTrackSignedRequestsModel(snapshot, {
    status: "all",
    limit: 25,
  });
  assert.equal(page.count, 30);
  assert.equal(page.rows.length, 25);
  assert.equal(page.hasMore, true);
});

test("application view supplies the signed request model to the React host", () => {
  const view = fuelTrackV3ApplicationView({
    detail: boardDetail(),
    section: "requests",
    backend: { snapshot: signedSnapshot() },
  });

  assert.ok(view.signedSnapshot);
  assert.ok(view.signedRequestsModel);
  assert.equal(view.signedRequestsModel.count, 30);
  assert.equal(view.signedRequestsModel.rows.length, 25);
  assert.equal(view.signedRequestsModel.filters.status, "all");
});

test("application view supplies signed and board-only composer state to the React host", () => {
  const signed = fuelTrackV3ApplicationView({
    detail: boardDetail(),
    section: "new-request",
    backend: { snapshot: signedSnapshot() },
  });
  assert.ok(signed.newRequestModel);
  assert.equal(signed.newRequestModel.enabled, true);
  assert.equal(signed.newRequestModel.busy, false);
  assert.equal(signed.newRequestModel.receiptHref, "#/fueltrack/lightfuels");

  const adminSnapshot = signedSnapshot();
  adminSnapshot.role = "Admin";
  const admin = fuelTrackV3ApplicationView({
    detail: boardDetail(),
    section: "new-request",
    backend: { snapshot: adminSnapshot },
  });
  assert.equal(admin.newRequestModel.enabled, true);
  assert.equal(admin.newRequestModel.receiptHref, "#/fueltrack/lightfuels");

  const boardOnly = fuelTrackV3ApplicationView({
    detail: boardDetail(),
    section: "new-request",
  });
  assert.ok(boardOnly.newRequestModel);
  assert.equal(boardOnly.newRequestModel.enabled, false);
  assert.equal(boardOnly.newRequestModel.receiptHref, null);
});

test("signed request projection does not mutate source rows or their order", () => {
  const snapshot = signedSnapshot();
  const originalIds = snapshot.rows.map((row) => row.id);
  const model = fuelTrackSignedRequestsModel(snapshot, {
    status: "approved",
    sort: "newest",
    limit: 25,
  });

  assert.ok(model);
  assert.equal(model.count, 8);
  assert.ok(model.rows.every((row) => row.state === "approved"));
  assert.deepEqual(snapshot.rows.map((row) => row.id), originalIds);
});

test("request option catalogs remain the existing values used by submission", () => {
  assert.equal(FUELTRACK_PLATE_OPTIONS.length, 38);
  assert.equal(FUELTRACK_PERSON_OPTIONS.length, 38);
  assert.deepEqual(FUELTRACK_CONTAINER_OPTIONS, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
});

test("native React owns Requests and New Request without HTML injection", () => {
  const app = readFileSync(
    "frontend/apps/FuelTrack/ui/FuelTrackApp.tsx",
    "utf8",
  );
  const requests = readFileSync(
    "frontend/apps/FuelTrack/ui/components/FuelTrackRequests.tsx",
    "utf8",
  );
  const form = readFileSync(
    "frontend/apps/FuelTrack/ui/components/FuelTrackNewRequest.tsx",
    "utf8",
  );
  const host = readFileSync("frontend/app.js", "utf8");
  const application = readFileSync("frontend/fueltrack-v3-application.js", "utf8");
  const ui = readFileSync("frontend/fueltrack-v3-ui.js", "utf8");
  const index = readFileSync("index.html", "utf8");

  assert.match(app, /<FuelTrackRequests/);
  assert.match(app, /<FuelTrackNewRequest/);
  assert.match(app, /"requests", "new-request"/);
  assert.doesNotMatch(requests, /dangerouslySetInnerHTML|innerHTML/);
  assert.doesNotMatch(form, /dangerouslySetInnerHTML|innerHTML/);

  for (const action of [
    "ft3-request-status",
    "ft3-request-period",
    "ft3-request-expand",
    "ft3-request-sort",
    "ft3-request-more",
    "ft3-request-clear",
    "ft3-request-copy",
    "ft3-request-export",
    "ft3-signed-request-status",
    "ft3-signed-request-scope",
    "ft3-signed-request-sort",
    "ft3-signed-request-more",
    "ft3-signed-request-clear",
    "ft3-signed-request-expand",
  ]) {
    assert.ok(requests.includes('data-action="' + action + '"'), action);
  }

  assert.match(form, /id=\{"ft3-mode-" \+ id\}/);
  assert.match(form, /id="vehicle"/);
  assert.match(form, /id="container"/);

  for (const field of [
    "ft3-new-request-form",
    "ft3-plate",
    "ft3-owner",
    "ft3-origin",
    "ft3-destination",
    "ft3-odometer",
    "ft3-distance",
    "ft3-purpose",
    "ft3-quantity",
    "ft3-custom-count",
    "ft3-responsible",
    "ft3-container-purpose",
  ]) {
    assert.ok(form.includes(field), field);
  }

  assert.match(form, /data-action="ft3-retry-backend"/);
  assert.match(host, /boardRequestsModel:/);
  assert.match(host, /onRequestFilterChange:/);
  assert.match(application, /signedRequestsModel/);
  assert.match(application, /newRequestModel/);
  assert.match(application, /modelFuelTrackSignedRequests/);
  assert.match(host, /fueltrack-v3-ui\.js\?v=[^']*cp-ft-react-01c-20261210/);
  assert.match(ui, /fueltrack-v3-application\.js\?v=[^']*cp-ft-react-01c-20261210/);
  assert.match(index, /app\.js\?v=[^"]*cp-ft-react-01c-20261210/);
  for (const action of [
    "ft3-request-status",
    "ft3-request-period",
    "ft3-request-expand",
    "ft3-request-sort",
    "ft3-request-more",
    "ft3-request-clear",
    "ft3-request-copy",
    "ft3-request-export",
    "ft3-signed-request-status",
    "ft3-signed-request-scope",
    "ft3-signed-request-sort",
    "ft3-signed-request-more",
    "ft3-signed-request-clear",
    "ft3-signed-request-expand",
  ]) {
    assert.ok(host.includes(action), "The existing CRM action handler must retain " + action);
  }
  assert.match(host, /if\(event\.target\.id==='ft3-new-request-form'\)/);
  assert.match(host, /fuelTrackNewRequestPayload\(form\)/);
  assert.match(host, /client\.submit\(\{clientKey:key,\.\.\.payload\}\)/);
  assert.match(host, /verifyFuelTrackSubmission\(result,visibility.personalSnapshot\)/);
  assert.match(host, /case 'ft3-signed-request-scope':/);
  assert.match(host, /location\.hash=fuelTrackHref\('requests'\)/);
});


test("native request search controls update the shared filter state without blocking typing", () => {
  const requests = readFileSync(
    "frontend/apps/FuelTrack/ui/components/FuelTrackRequests.tsx",
    "utf8",
  );
  const app = readFileSync("frontend/app.js", "utf8");

  assert.doesNotMatch(requests, /onChange=\{\(\) => undefined\}/);
  assert.equal((requests.match(/search: event\.currentTarget\.value/g) || []).length, 2);
  assert.match(app, /ft3-signed-request-search'&&!state\.fuelTrackStandalone/);
  assert.match(app, /ft3-request-search'&&!state\.fuelTrackStandalone/);
  assert.match(app, /includes\(event\.target\.id\)&&!state\.fuelTrackStandalone/);
});


function createFuelTrackMemoryStorage(){
  const values=new Map();
  return {
    getItem(key){return values.has(key)?values.get(key):null;},
    setItem(key,value){values.set(key,String(value));},
    removeItem(key){values.delete(key);},
    inspect(key){return values.get(key)??null;},
  };
}

test("FuelTrack pending idempotency key survives a same-tab reload without storing request details",()=>{
  const storage=createFuelTrackMemoryStorage();
  const fingerprint=JSON.stringify({kind:"vehicle",details:{plate:"TEST-PLATE",purpose:"Private site location"}});
  const firstKey="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const secondKey="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const first=getFuelTrackSubmissionKey({
    fingerprint,userId:"user-a",workspaceId,boardId:FUELTRACK_V3_ID,
    storage,createId:()=>firstKey,
  });
  const afterReload=getFuelTrackSubmissionKey({
    fingerprint,userId:"user-a",workspaceId,boardId:FUELTRACK_V3_ID,
    storage,createId:()=>secondKey,
  });

  assert.equal(first.key,firstKey);
  assert.equal(afterReload.key,firstKey);
  assert.equal(afterReload.fingerprint,fingerprint);
  assert.doesNotMatch(storage.inspect("apsyntra:fueltrack:v3:pending-submissions:v1"),/TEST-PLATE|Private site location/);
});

test("FuelTrack pending idempotency keys are isolated by payload, user, workspace and board",()=>{
  const storage=createFuelTrackMemoryStorage();
  const firstKey="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const secondKey="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const thirdKey="cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  const fourthKey="dddddddd-dddd-4ddd-8ddd-dddddddddddd";
  const fifthKey="eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
  const fingerprint=JSON.stringify({kind:"vehicle",details:{purpose:"Scheduled site travel"}});
  const base={fingerprint,userId:"user-a",workspaceId,boardId:FUELTRACK_V3_ID,storage};
  const first=getFuelTrackSubmissionKey({...base,createId:()=>firstKey});
  const changedPayload=getFuelTrackSubmissionKey({...base,fingerprint:fingerprint+" ",createId:()=>secondKey});
  const changedUser=getFuelTrackSubmissionKey({...base,userId:"user-b",createId:()=>thirdKey});
  const changedWorkspace=getFuelTrackSubmissionKey({...base,workspaceId:"00000000-0000-4000-8000-000000000002",createId:()=>fourthKey});
  const changedBoard=getFuelTrackSubmissionKey({...base,boardId:"00000000-0000-4000-8000-000000000003",createId:()=>fifthKey});

  assert.equal(first.key,firstKey);
  assert.equal(changedPayload.key,secondKey);
  assert.equal(changedUser.key,thirdKey);
  assert.equal(changedWorkspace.key,fourthKey);
  assert.equal(changedBoard.key,fifthKey);
});

test("FuelTrack verified success clears its pending key so a later intentional request gets a new key",()=>{
  const storage=createFuelTrackMemoryStorage();
  const fingerprint=JSON.stringify({kind:"container",details:{containerCount:3,purpose:"Workshop reserve"}});
  const firstKey="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const secondKey="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const context={fingerprint,userId:"user-a",workspaceId,boardId:FUELTRACK_V3_ID,storage};
  const first=getFuelTrackSubmissionKey({...context,createId:()=>firstKey});

  assert.equal(clearFuelTrackSubmissionKey({...context,key:first.key}),true);
  const next=getFuelTrackSubmissionKey({...context,createId:()=>secondKey});
  assert.equal(next.key,secondKey);
  assert.equal(clearFuelTrackSubmissionKey({...context,key:first.key}),false);
});

test("FuelTrack blocks a new write when session storage cannot persist the recovery key",()=>{
  const key="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const base={fingerprint:"valid payload",userId:"user-a",workspaceId,boardId:FUELTRACK_V3_ID,createId:()=>key};
  const fail=()=>{throw Error("storage unavailable");};
  for(const storage of [null,{getItem:fail,setItem:fail},{getItem:()=>null,setItem:fail},{getItem:()=>null,setItem(){}}]){
    assert.throws(()=>getFuelTrackSubmissionKey({...base,storage}),/safely save the submission recovery key/);
  }
  const storage=createFuelTrackMemoryStorage();
  assert.equal(getFuelTrackSubmissionKey({...base,storage}).key,key);
});

test("FuelTrack request submission restores and clears its scoped pending key in the delegated handler",()=>{
  const app=readFileSync("frontend/app.js","utf8");
  const index=readFileSync("index.html","utf8");
  assert.match(app,/getFuelTrackSubmissionKey/);
  assert.match(app,/clearFuelTrackSubmissionKey/);
  assert.match(app,/pending\.userId===userId/);
  assert.match(app,/pending\.workspaceId===workspaceId/);
  assert.match(app,/pending\.boardId===FUELTRACK_V3_ID/);
  assert.match(index,/cp-ft-ops-01a-m2-idempotency-01-20261210/);
});

test("FuelTrack retries an existing durable key after storage recovers, never replacing a lost marker",()=>{
  const storage=createFuelTrackMemoryStorage(), base={fingerprint:"identical trip",userId:"user-a",workspaceId,boardId:FUELTRACK_V3_ID,storage};
  const firstKey="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", secondKey="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  assert.equal(getFuelTrackSubmissionKey({...base,createId:()=>firstKey}).key,firstKey);
  const blocked={getItem(){throw Error('denied');},setItem(){throw Error('denied');}};
  assert.throws(()=>getFuelTrackSubmissionKey({...base,storage:blocked,createId:()=>secondKey}),/safely save/);
  assert.equal(getFuelTrackSubmissionKey({...base,createId:()=>secondKey}).key,firstKey);
  assert.throws(()=>getFuelTrackSubmissionKey({...base,storage:createFuelTrackMemoryStorage(),expectedKey:firstKey,createId:()=>secondKey}),/safely save/);
  assert.equal(clearFuelTrackSubmissionKey({...base,storage:blocked,key:firstKey}),false);
  assert.equal(clearFuelTrackSubmissionKey({...base,key:firstKey}),true);
  assert.equal(getFuelTrackSubmissionKey({...base,createId:()=>secondKey}).key,secondKey);
});

test("FuelTrack never silently discards unresolved keys or corrupt recovery data",()=>{
  const storage=createFuelTrackMemoryStorage(), base={userId:"user-a",workspaceId,boardId:FUELTRACK_V3_ID,storage};
  for(let i=0;i<100;i++)getFuelTrackSubmissionKey({...base,fingerprint:'trip '+i,createId:()=>`aaaaaaaa-aaaa-4aaa-8aaa-${String(i).padStart(12,'0')}`});
  assert.throws(()=>getFuelTrackSubmissionKey({...base,fingerprint:'new trip',createId:()=>"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"}),/unresolved/);
  assert.equal(getFuelTrackSubmissionKey({...base,fingerprint:'trip 0',createId:()=>"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"}).key,'aaaaaaaa-aaaa-4aaa-8aaa-000000000000');
  storage.setItem('apsyntra:fueltrack:v3:pending-submissions:v1','invalid JSON');
  assert.throws(()=>getFuelTrackSubmissionKey({...base,fingerprint:'new trip',createId:()=>"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"}),/safely save/);
  assert.equal(storage.inspect('apsyntra:fueltrack:v3:pending-submissions:v1'),'invalid JSON');
});
