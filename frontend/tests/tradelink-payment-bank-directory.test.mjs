import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createTradeLinkPaymentBankDirectory } from "../tradelink/payment-bank-directory.js";
import { TRADELINK_BOARD_ID } from "../tradelink-board-items.js";
import { WORK_MANAGEMENT_WORKSPACE_ID } from "../workspace-identity.js";

const scope = { issuerId: "watchdog-sales", currency: "USD" };
const id = "11111111-1111-4111-8111-111111111111";
const option = { id, bank: "Fixture Bank", accountName: "Synthetic Holder", accountType: "Savings", lastFour: "9000" };
const fields = { bank: option.bank, accountName: option.accountName, accountType: option.accountType,
  accountNumber: "TEST-9000", branchCode: "", swiftCode: "" };
const actor = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const workspace = WORK_MANAGEMENT_WORKSPACE_ID;
const board = {
  id: TRADELINK_BOARD_ID, name: "TradeLink", workspace_id: workspace,
  status: "active", archived_at: null, trashed_at: null,
  description: "[APSYNTRA:MODULE:tradelink:v1]",
};

function setup({ allowed = false, canConfigure = false } = {}) {
  const calls = [];
  let response = request => request.p_operation === "list" ? [{...option, accountNumber: "TEST-9000"}] : option;
  const auth = { userId: actor, accessToken: "disposable-fixture", getVerifiedUser: async () => ({ id: actor }) };
  const api = {
    context: async () => ({ user_id: actor, workspace_id: workspace, profile: { status: "active" } }),
    allowed: async () => allowed, board: async () => ({ board }),
    nativeApplicationBoardContext: async () => ({ moduleId: "tradelink", role: "User", userId: actor, workspaceId: workspace, board }),
    async rpc(name, args) { calls.push([name, args]); return response(args); },
  };
  const directory = createTradeLinkPaymentBankDirectory({
    auth, api, canConfigure, getContext: () => ({ workspaceId: workspace, route: 4 }),
  });
  return { directory, calls, auth, respond: fn => { response = fn; } };
}

test("live directory uses current signed workspace and projects only masked options", async () => {
  const { directory, calls } = setup();
  assert.deepEqual(await directory.list(scope), [option]);
  assert.deepEqual(calls, [["tl05_payment_banks", {
    p_board_id: TRADELINK_BOARD_ID, p_issuer: scope.issuerId, p_currency: "USD", p_operation: "list",
  }]]);
  assert.equal(directory.create, undefined);
  assert.equal(directory.retire, undefined);
  await assert.rejects(directory.list({ ...scope, issuerId: "unknown" }), /Invalid TradeLink payment bank scope/);
});

test("bank mutation cannot borrow a create-draft-only user's signed permissions", async () => {
  const { directory, calls } = setup({ canConfigure: true });
  await assert.rejects(directory.create(scope, fields), /manager scope/);
  await assert.rejects(directory.retire(scope, id), /manager scope/);
  assert.deepEqual(calls, []);
});

test("manager sends bank settings only through the dedicated RPC; stale results are discarded", async () => {
  const { directory, calls, auth, respond } = setup({ allowed: true, canConfigure: true });
  assert.deepEqual(await directory.create(scope, fields), option);
  await directory.retire(scope, id);
  assert.equal(calls[0][0], "tl05_payment_banks");
  assert.deepEqual(calls[0][1].p_fields, fields);
  assert.equal(calls[1][1].p_account_id, id);
  respond(() => { auth.accessToken = "changed"; return [option]; });
  await assert.rejects(directory.list(scope), /session changed/);
});

test("bank configuration UI mirrors the existing General Manager and board-management check", () => {
  const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
  assert.match(app, /paymentBankDirectory:state\.boardManage===true&&state\.tradeLinkModuleRole==='General Manager'\s*\?\s*tradeLinkPaymentBankManager:tradeLinkPaymentBankReader/);
});
