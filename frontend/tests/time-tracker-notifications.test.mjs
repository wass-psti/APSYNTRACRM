import test from "node:test";
import assert from "node:assert/strict";
import { projectTimeTrackerNotifications } from "../time-tracker-notifications.js";

const USER = "11111111-1111-4111-8111-111111111111";
const WORKSPACE = "22222222-2222-4222-8222-222222222222";
const BOARD = "33333333-3333-4333-8333-333333333333";
const AT = "2026-12-11T01:00:00.000Z";

function response(overrides = {}) {
  return {
    contract: "tt-notifications-1",
    actorId: USER,
    workspaceId: WORKSPACE,
    boardId: BOARD,
    otEnabled: true,
    leaveEnabled: true,
    otPending: 1,
    leavePending: 0,
    items: [{
      id: "OT-001",
      kind: "ot",
      name: "Jamie Employee",
      date: "2026-12-11",
      minutes: 60,
      at: AT,
    }],
    ...overrides,
  };
}

function project(value) {
  return projectTimeTrackerNotifications(value, {
    userId: USER,
    workspaceId: WORKSPACE,
    boardId: BOARD,
  });
}

test("accepts a valid empty TimeTracker notification projection", () => {
  const result = project(response({
    otPending: 0,
    leavePending: 0,
    items: [],
  }));

  assert.equal(result.total, 0);
  assert.deepEqual(result.items, []);
});

test("preserves the signed pending count and action items", () => {
  const result = project(response());

  assert.equal(result.total, 1);
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].view, "ot");
  assert.equal(result.items[0].id, "OT-001");
});

test("rejects missing or invalid pending counts instead of converting them to zero", () => {
  assert.throws(() => project(response({ otPending: undefined })), /projection is invalid/i);
  assert.throws(() => project(response({ leavePending: -1 })), /projection is invalid/i);
});

test("rejects malformed items instead of silently dropping them", () => {
  assert.throws(() => project(response({
    items: [{ id: "OT-002", kind: "ot", name: "Jamie Employee", date: "bad", at: AT }],
  })), /notification item is invalid/i);
});

test("rejects a projection with fewer pending records than returned items", () => {
  assert.throws(() => project(response({
    otPending: 0,
    leavePending: 0,
  })), /does not cover/i);
});

test("rejects a projection for a different signed user, workspace or board", () => {
  assert.throws(() => projectTimeTrackerNotifications(response(), {
    userId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    workspaceId: WORKSPACE,
    boardId: BOARD,
  }), /projection is invalid/i);
});
