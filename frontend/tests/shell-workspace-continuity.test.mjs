import assert from "node:assert/strict";
import test from "node:test";
import { AuthClient } from "../session.js";
import { WorkspaceLifecycleClient } from "../workspace-lifecycle-client.js";
import {
  readWorkspacePreference,
  restoreWorkspacePreference,
  syncWorkspacePreference,
  writeWorkspacePreference,
} from "../workspace-preference.js";

const actor = "11111111-1111-4111-8111-111111111111";
const other = "22222222-2222-4222-8222-222222222222";
const home = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const work = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const key = "apsyntra_workspace_v1";

function browserStorage() {
  const entries = new Map();
  return {
    getItem: (name) => entries.get(name) ?? null,
    setItem: (name, value) => entries.set(name, value),
    removeItem: (name) => entries.delete(name),
  };
}

// Each device has its own browser storage and session choice. Only the
// simulated account profile is shared. No requests leave this process.
async function device(profile, storage = browserStorage()) {
  let current = home;
  const writes = [];
  const selections = [];
  const auth = new AuthClient({
    storage,
    fetchImpl: async (url, options) => {
      const path = new URL(url).pathname;
      if (path === "/auth/v1/token") {
        return Response.json({
          user: { id: actor },
          access_token: "fixture",
          refresh_token: "fixture",
          expires_in: 3600,
        });
      }
      assert.equal(path, "/auth/v1/user");
      if (options.method === "PUT") {
        const body = JSON.parse(options.body);
        writes.push(body);
        Object.assign(profile, body.data);
      }
      return Response.json({ id: actor, user_metadata: profile });
    },
  });
  if (!(await auth.restore()))
    await auth.signIn("test@example.invalid", "fixture");
  const api = {
    context: async () => ({
      user_id: actor,
      workspace_id: current,
      profile: { status: "active" },
    }),
    rpc: async (name, args) => {
      if (name === "wm_ws01_list")
        return {
          schemaVersion: 1,
          userId: actor,
          activeWorkspaceId: current,
          rows: [home, work].map((id) => ({
            id,
            name: id === home ? "Home" : "Work",
            active: current === id,
            relation: "member",
            privacy: "closed",
          })),
        };
      assert.equal(name, "wm_ws01_select");
      assert.equal(args.p_expected_workspace_id, current);
      selections.push(args.p_workspace_id);
      const previousWorkspaceId = current;
      current = args.p_workspace_id;
      return {
        schemaVersion: 1,
        workspaceId: current,
        previousWorkspaceId,
        switched: true,
      };
    },
  };
  const lifecycle = new WorkspaceLifecycleClient({ auth, api });
  return { auth, api, lifecycle, storage, writes, selections };
}

test("another device and a restarted profile follow the last confirmed explicit workspace choice", async () => {
  const profile = { locale: "en" };
  const first = await device(profile);
  const receipt = await first.lifecycle.select(work, home);
  writeWorkspacePreference(actor, receipt.workspaceId, first.storage);
  assert.equal(
    await syncWorkspacePreference(first.auth, actor, receipt.workspaceId),
    true,
  );
  assert.deepEqual(first.writes, [{ data: { [key]: work } }]);
  assert.equal(profile.locale, "en");
  const second = await device(profile);
  assert.equal(readWorkspacePreference(actor, second.storage), null);
  assert.equal((await restoreWorkspacePreference(second)).status, "RESTORED");
  assert.deepEqual(second.selections, [work]);
  assert.deepEqual(second.writes, []);
  assert.equal(readWorkspacePreference(actor, second.storage), work);
  const back = await second.lifecycle.select(home, work);
  assert.equal(
    await syncWorkspacePreference(second.auth, actor, back.workspaceId),
    true,
  );
  const restarted = await device(profile, first.storage);
  assert.equal(readWorkspacePreference(actor, restarted.storage), work);
  assert.equal(
    (await restoreWorkspacePreference(restarted)).status,
    "ALREADY_ACTIVE",
  );
  assert.deepEqual(restarted.selections, []);
  assert.deepEqual(restarted.writes, []);
  assert.equal(readWorkspacePreference(actor, restarted.storage), home);
});

test("an unavailable account hint cannot replace signed membership or overwrite the local cache", async () => {
  const current = await device({ [key]: other });
  writeWorkspacePreference(actor, home, current.storage);
  assert.equal(
    (await restoreWorkspacePreference(current)).status,
    "PREFERENCE_UNAVAILABLE",
  );
  assert.deepEqual(current.selections, []);
  assert.equal(readWorkspacePreference(actor, current.storage), home);
});

test("legacy devices retain their local choice when account metadata is absent or invalid", async () => {
  for (const hint of [undefined, "invalid", { workspace: work }]) {
    const current = await device({ [key]: hint });
    writeWorkspacePreference(actor, work, current.storage);
    assert.equal(
      (await restoreWorkspacePreference(current)).status,
      "RESTORED",
    );
    assert.deepEqual(current.selections, [work]);
    assert.deepEqual(current.writes, []);
  }
});

test("profile sync refuses account changes, retries no uncertain write and does not log out", async () => {
  const current = await device({});
  assert.equal(await syncWorkspacePreference(current.auth, other, work), false);
  assert.equal(
    await syncWorkspacePreference(current.auth, actor, "invalid"),
    false,
  );
  assert.deepEqual(current.writes, []);
  let requests = 0;
  current.auth.fetchImpl = async () => {
    requests++;
    throw Error("timeout");
  };
  assert.equal(await syncWorkspacePreference(current.auth, actor, work), false);
  assert.equal(requests, 1);
  assert.equal(current.auth.isSignedIn, true);
});

test("a second switch waits for the first write and rechecks the actor before sending", async () => {
  for (const signOut of [false, true]) {
    const current = await device({});
    const fetch = current.auth.fetchImpl;
    let release;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    let sent = 0;
    current.auth.fetchImpl = async (...args) => {
      sent++;
      await gate;
      return fetch(...args);
    };
    const first = syncWorkspacePreference(current.auth, actor, work);
    const second = syncWorkspacePreference(current.auth, actor, home);
    assert.equal(sent, 1);
    if (signOut) current.auth.session = null;
    release();
    assert.equal(await first, !signOut);
    assert.equal(await second, !signOut);
    assert.deepEqual(
      current.writes.map((write) => write.data[key]),
      signOut ? [work] : [work, home],
    );
  }
});

test("signing out during activation prevents the previous account cache being changed", async () => {
  const current = await device({ [key]: work });
  writeWorkspacePreference(actor, home, current.storage);
  current.lifecycle.select = async () => {
    current.auth.session = null;
    return { workspaceId: work, previousWorkspaceId: home, switched: true };
  };
  assert.equal(
    (await restoreWorkspacePreference(current)).status,
    "UNAVAILABLE",
  );
  assert.equal(readWorkspacePreference(actor, current.storage), home);
});
