import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import {
  beginTradeLinkActivityRequest,
  finishTradeLinkActivityRequest
} from "../tradelink-activity-request.js";

test("finishing an Activity request clears busy state after its route changes", () => {
  const state = {
    tradeLinkActivityRunId: 0,
    tradeLinkActivityBusy: false,
    tradeLinkActivityError: "Previous error"
  };
  const requestRouteSequence = 1;
  const currentRouteSequence = 2;

  const runId = beginTradeLinkActivityRequest(state);

  assert.notEqual(requestRouteSequence, currentRouteSequence);
  assert.equal(state.tradeLinkActivityBusy, true);
  assert.equal(state.tradeLinkActivityError, "");
  assert.equal(finishTradeLinkActivityRequest(state, runId), true);
  assert.equal(state.tradeLinkActivityBusy, false);
});

test("a stale Activity request cannot clear a newer request busy state", () => {
  const state = {
    tradeLinkActivityRunId: 0,
    tradeLinkActivityBusy: false,
    tradeLinkActivityError: ""
  };

  const firstRun = beginTradeLinkActivityRequest(state);
  const secondRun = beginTradeLinkActivityRequest(state);

  assert.ok(secondRun > firstRun);
  assert.equal(finishTradeLinkActivityRequest(state, firstRun), false);
  assert.equal(state.tradeLinkActivityBusy, true);
  assert.equal(finishTradeLinkActivityRequest(state, secondRun), true);
  assert.equal(state.tradeLinkActivityBusy, false);
});

test("the application releases stale requests and reloads the current Activity route", () => {
  const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
  const start = app.indexOf("async function loadTradeLinkActivity");
  const end = app.indexOf("async function loadTradeLinkAnalytics", start);

  assert.ok(start >= 0 && end > start, "Activity loader must remain independently testable.");
  const loader = app.slice(start, end);

  assert.match(loader, /beginTradeLinkActivityRequest\(state\)/);
  assert.match(loader, /run!==state\.tradeLinkActivityRunId/);
  assert.match(loader, /finishTradeLinkActivityRequest\(state,run\)/);
  assert.match(loader, /const routeStillActivity=/);
  assert.match(loader, /state\.boardId===TRADELINK_BOARD_ID/);
  assert.match(loader, /db\.rpc\('tl03_native_activity',\{p_limit:100\}\)/);
  assert.doesNotMatch(loader, /p_board_id/);
  assert.match(loader, /void loadTradeLinkActivity\(routeSerial\)/);
  assert.match(loader, /db\\.rpc\\('tl03_native_activity',\\{p_limit:100\\}\\)/);
  assert.match(loader, /TradeLink application activity response is invalid\\.',409/);
  assert.doesNotMatch(loader, /p_board_id/);
});
