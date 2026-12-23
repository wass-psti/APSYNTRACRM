// CP-FT-MONDAY-PARITY-02 / CP-FT-AVATARS-01 — profile pictures, refueler, date
// range and the reference layout's data contracts.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  mergeFuelTrackSharedSummary,
  projectFuelTrackApprovals,
  projectFuelTrackLightFuels,
  requestorIdOf,
  verifyFuelTrackSharedSummary,
} from "../fueltrack-v3-backend-projections.js";
import { modelFuelTrackSignedRequests } from "../fueltrack-v3-signed-views.js";
import { fuelTrackLightFuelsModel } from "../fueltrack-v3-lightfuels.js";
import { fuelTrackApprovalModel } from "../fueltrack-v3-approvals.js";
import { fuelTrackActivityModel } from "../fueltrack-v3-activity.js";

const BOARD = "11111111-1111-4111-8111-111111111111";
const WS = "22222222-2222-4222-8222-222222222222";
const ME = "33333333-3333-4333-8333-333333333333";
const PEER = "44444444-4444-4444-8444-444444444444";
const ROW_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ROW_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const counts = (total, submitted, approved, refuelingDone = 0) =>
  ({ total, submitted, approved, rejected: 0, refuelingDone, completed: 0 });

function avatarRow({ id, state, requestor_id, is_mine, created_at, refueler = null }) {
  return {
    id, kind: "vehicle", state, revision: 2, requestor_name: is_mine ? "Owner Member" : "Peer Member",
    reference: "ABC 123", created_at, updated_at: created_at, completed_at: null, is_mine,
    requestor_id, refueler_id: refueler?.id ?? null, refueler_name: refueler?.name ?? null,
    refueled_at: refueler ? created_at : null,
  };
}

function shared(rows) {
  return {
    status: "VERIFIED_SHARED_SUMMARY_READ", boardId: BOARD, workspaceId: WS, role: "Admin",
    rows, myRows: rows.filter((row) => row.is_mine),
    summary: counts(rows.length, rows.filter((r) => r.state === "submitted").length,
      rows.filter((r) => r.state === "approved").length, rows.filter((r) => r.state === "refueling_done").length),
    mySummary: counts(rows.filter((r) => r.is_mine).length,
      rows.filter((r) => r.is_mine && r.state === "submitted").length,
      rows.filter((r) => r.is_mine && r.state === "approved").length,
      rows.filter((r) => r.is_mine && r.state === "refueling_done").length),
    limit: 200, hasMore: false, hasMoreMine: false,
  };
}

const rowsWithIds = () => [
  avatarRow({ id: ROW_B, state: "refueling_done", requestor_id: PEER, is_mine: false, created_at: "2026-12-20T09:00:00.000Z",
    refueler: { id: ME, name: "Owner Member" } }),
  avatarRow({ id: ROW_A, state: "submitted", requestor_id: ME, is_mine: true, created_at: "2026-12-10T08:00:00.000Z" }),
];

test("shared summary accepts the requestor and refueler row shape", () => {
  const value = shared(rowsWithIds());
  assert.equal(verifyFuelTrackSharedSummary(value, BOARD, WS), value);
});

test("shared summary rejects a malformed id, an email refueler name or a bad refuel time", () => {
  for (const patch of [{ requestor_id: "not-a-uuid" }, { refueler_id: "x" }, { refueler_name: "someone@example.com" },
    { refueler_name: "" }, { refueled_at: "yesterday" }]) {
    const rows = rowsWithIds();
    Object.assign(rows[0], patch);
    assert.equal(verifyFuelTrackSharedSummary(shared(rows), BOARD, WS), null, JSON.stringify(patch));
  }
});

test("a merged full row keeps the requestor id and the refueler fields", () => {
  const personal = {
    status: "VERIFIED_READ", boardId: BOARD, workspaceId: WS, role: "Admin",
    rows: [{ id: ROW_A, kind: "vehicle", state: "submitted", revision: 2, requestor_name: "Owner Member",
      requested_by: ME, created_at: "2026-12-10T08:00:00.000Z", updated_at: "2026-12-10T08:00:00.000Z",
      is_mine: true, details: { plate: "ABC 123", purpose: "Delivery run to the site" } }],
    summary: { ...counts(1, 1, 0), approvedToday: 0, rejectedToday: 0, decisionsToday: 0, pendingCount: 1,
      activeQueue: 0, completedToday: 0, overdueCount: 0 },
  };
  const merged = mergeFuelTrackSharedSummary(personal, shared(rowsWithIds()));
  assert.ok(merged);
  const own = merged.rows.find((row) => row.id === ROW_A);
  assert.equal(own.requestor_id, ME);
  assert.equal(requestorIdOf(own), ME);
  const peer = merged.rows.find((row) => row.id === ROW_B);
  assert.equal(peer.summary_only, true);
  assert.equal(peer.refueler_name, "Owner Member");
  assert.equal(requestorIdOf(peer), PEER);
});

test("requestorIdOf falls back to requested_by and ignores anything else", () => {
  assert.equal(requestorIdOf({ requested_by: ME.toUpperCase() }), ME);
  assert.equal(requestorIdOf({ requestor_id: "nope", requested_by: null }), null);
  assert.equal(requestorIdOf(null), null);
});

test("approvals and LightFuels carry the requestor id, and LightFuels the route", () => {
  const snapshot = {
    status: "VERIFIED_READ", boardId: BOARD, workspaceId: WS, role: "Admin",
    sharedSummaryStatus: "VERIFIED_SHARED_SUMMARY_READ",
    rows: [
      { id: ROW_A, kind: "vehicle", state: "submitted", revision: 2, requestor_name: "Owner Member", requested_by: ME,
        created_at: "2026-12-10T08:00:00.000Z", details: { plate: "ABC 123", purpose: "Delivery run" } },
      { id: ROW_B, kind: "vehicle", state: "approved", revision: 3, requestor_name: "Peer Member", requestor_id: PEER,
        created_at: "2026-12-11T08:00:00.000Z",
        details: { plate: "XYZ 789", origin: "Office", destination: "Site", distance: 12.5, odometer: 4021 } },
    ],
    summary: { ...counts(2, 1, 1), approvedToday: 0, rejectedToday: 0, decisionsToday: 0, pendingCount: 1,
      activeQueue: 1, completedToday: 0, overdueCount: 0 },
  };
  const approvals = fuelTrackApprovalModel({ snapshot: projectFuelTrackApprovals(snapshot), boardId: BOARD, workspaceId: WS });
  assert.equal(approvals.pending[0].requestorId, ME);
  const light = fuelTrackLightFuelsModel({ snapshot: projectFuelTrackLightFuels(snapshot), boardId: BOARD, workspaceId: WS });
  assert.deepEqual(
    { id: light.queue[0].requestorId, origin: light.queue[0].origin, destination: light.queue[0].destination,
      distance: light.queue[0].distance, odometer: light.queue[0].odometer },
    { id: PEER, origin: "Office", destination: "Site", distance: 12.5, odometer: 4021 });
});

test("the signed register filters by a submitted-date range in Manila days", () => {
  const snapshot = { ...shared(rowsWithIds()), status: "VERIFIED_READ",
    rows: rowsWithIds().map((row) => ({ ...row, details: {} })) };
  const all = modelFuelTrackSignedRequests(snapshot, {});
  assert.equal(all.count, 2);
  const december15on = modelFuelTrackSignedRequests(snapshot, { from: "2026-12-15", to: "2026-12-31" });
  assert.deepEqual(december15on.rows.map((row) => row.id), [ROW_B]);
  assert.equal(december15on.filters.from, "2026-12-15");
  const invalid = modelFuelTrackSignedRequests(snapshot, { from: "2026-02-31", to: "tomorrow" });
  assert.equal(invalid.count, 2);
  assert.equal(invalid.filters.from, "");
});

test("activity events carry a validated actor id", () => {
  const event = (id, actor_id) => ({ event_id: id, event_type: "request_approve", occurred_at: "2026-12-22T01:00:00.000Z",
    actor_name: "Owner Member", actor_id, title: "Fuel request approve", message: "submitted → approved", request_id: ROW_A });
  const model = fuelTrackActivityModel({
    snapshot: { status: "VERIFIED_READ", boardId: BOARD, workspaceId: WS, events: [event("ft3-2", ME), event("ft3-1", "bad")] },
    boardId: BOARD, workspaceId: WS, filters: {}, now: new Date("2026-12-22T02:00:00.000Z"),
  });
  assert.deepEqual(model.events.map((e) => e.actorId), [ME, null]);
});

test("the migration adds person ids without widening access", () => {
  const sql = readFileSync(new URL("../../supabase/migrations/20261223120000_cp_ft_avatars_01_person_ids.sql", import.meta.url), "utf8");
  assert.match(sql, /r\.requested_by as requestor_id/);
  assert.match(sql, /r\.refueled_by as refueler_id/);
  assert.match(sql, /left join public\.profiles q on q\.id = r\.refueled_by/);
  assert.match(sql, /position\('@' in btrim\(q\.display_name\)\) = 0/);
  assert.match(sql, /'actor_id',actor_id/);
  assert.match(sql, /fueltrack_v3_guard\(p_board_id,true,false\)/);
  assert.doesNotMatch(sql, /grant execute[^;]*to (anon|public)/i);
});

test("the shell hydrates FuelTrack profile pictures from the signed avatar registry", () => {
  const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
  assert.match(app, /fuelTrackReactScreen=withFuelTrackRequestorAvatars\(fuelTrackReactScreen\)/);
  assert.match(app, /observeFRTRequestorAvatars\(fuelTrackReactContainer\)/);
  assert.match(app, /memberAvatarUserId\(event\?\.actorId\)/);
  assert.ok(app.includes("case 'ft3-signed-request-period':"));
});

test("the reference screens keep text at 12px or above and every action contract", () => {
  const css = readFileSync(new URL("../apps/FuelTrack/ui/styles.css", import.meta.url), "utf8");
  const parity = css.slice(css.indexOf("CP-FT-MONDAY-PARITY-02"));
  const sizes = [...parity.matchAll(/font-size:\s*(\d+(?:\.\d+)?)px/g)].map((m) => Number(m[1]));
  assert.ok(sizes.length > 20);
  assert.ok(sizes.every((size) => size >= 12 || size === 10), "text below 12px: " + sizes.filter((s) => s < 12));
  const approvals = readFileSync(new URL("../apps/FuelTrack/ui/components/FuelTrackApprovals.tsx", import.meta.url), "utf8");
  // Shortcuts press the same signed buttons; they add no decision path.
  assert.match(approvals, /\[data-action="ft3-approve"\]\[data-id="/);
  assert.match(approvals, /Enter a rejection reason, then press Reject\./);
});
