/**
 * CP-CRM-AUTH-MULTIDEVICE-01.
 * Uses the pinned local GoTrue + disposable PostgreSQL CI fixture only.
 * No production Supabase URL, identity, session, or credential is used.
 * User identifiers and all JWT/password material remain in process memory.
 */
import assert from "node:assert/strict";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { GoTrueClient } from "../frontend/vendor/supabase-auth.js";
import { AuthClient } from "../frontend/session.js";

const GOTRUE_URL = process.env.GOTRUE_URL || "http://127.0.0.1:9999";
const DB_NAME = "gotrue_disposable";
const PUBLISHABLE = "sb_publishable_ephemeral_ci_only_no_remote_access";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

if (
  process.env.CI !== "true" ||
  process.env.WS02D_B3_LOCAL_GOTRUE !== "true" ||
  process.env.PGHOST !== "127.0.0.1" ||
  process.env.PGDATABASE !== DB_NAME ||
  GOTRUE_URL !== "http://127.0.0.1:9999" ||
  !process.env.JWT_SECRET_FILE
) {
  throw new Error("Blocked: requires the isolated localhost GoTrue/PostgreSQL CI fixture");
}

const jwtSecret = readFileSync(process.env.JWT_SECRET_FILE, "utf8").trim();
if (jwtSecret.length < 32) throw new Error("Disposable GoTrue signing secret is unavailable");

function encodeBase64Url(value) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function createServiceRoleToken(secret) {
  const header = encodeBase64Url({ alg: "HS256", typ: "JWT" });
  const now = Math.floor(Date.now() / 1000);
  const payload = encodeBase64Url({
    aud: "authenticated",
    role: "service_role",
    iss: "supabase",
    iat: now,
    exp: now + 3600,
  });
  const signature = createHmac("sha256", secret)
    .update(header + "." + payload)
    .digest("base64url");
  return header + "." + payload + "." + signature;
}

const serviceRoleToken = createServiceRoleToken(jwtSecret);

async function adminRequest(path, method = "GET", body = null) {
  const response = await fetch(GOTRUE_URL + path, {
    method,
    headers: {
      apikey: serviceRoleToken,
      authorization: "Bearer " + serviceRoleToken,
      accept: "application/json",
      ...(body ? { "content-type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  let data = null;
  try {
    const text = await response.text();
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  return { status: response.status, data };
}

function sql(statement) {
  return execFileSync(
    "psql",
    ["-X", "-qAt", "-v", "ON_ERROR_STOP=1", "-d", DB_NAME, "-c", statement],
    {
      encoding: "utf8",
      timeout: 12000,
      maxBuffer: 4096,
      env: process.env,
    },
  ).trim();
}

assert.equal(
  sql("SELECT current_database()='gotrue_disposable' AND current_setting('server_version_num')::integer>=170000"),
  "t",
);
assert.equal(
  sql("SELECT to_regclass('auth.users') IS NOT NULL AND to_regclass('auth.sessions') IS NOT NULL AND to_regclass('auth.refresh_tokens') IS NOT NULL"),
  "t",
);

function countSessions(userId) {
  assert.ok(UUID.test(userId));
  return Number(
    sql("SELECT count(*) FROM auth.sessions WHERE user_id='" + userId + "'"),
  );
}

function countActiveRefreshTokens(userId) {
  assert.ok(UUID.test(userId));
  return Number(
    sql(
      "SELECT count(*) FROM auth.refresh_tokens WHERE NOT revoked AND session_id IN " +
        "(SELECT id FROM auth.sessions WHERE user_id='" +
        userId +
        "')",
    ),
  );
}

function jwtClaims(token) {
  const parts = String(token || "").split(".");
  assert.equal(parts.length, 3, "access token is a JWT");
  return JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
}

function memoryStorage() {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
  };
}

const email = "cp-crm-auth-multidevice-" + randomUUID() + "@example.invalid";
const password = "Md01!" + randomBytes(24).toString("base64url");
let userId = null;
const devices = [];
const refreshCalls = { desktop: 0, phone: 0, tablet: 0 };

try {
  const created = await adminRequest("/admin/users", "POST", {
    email,
    password,
    email_confirm: true,
    user_metadata: { test_scope: "CP-CRM-AUTH-MULTIDEVICE-01" },
  });
  if (![200, 201].includes(created.status) || !UUID.test(created.data?.id || "")) {
    throw new Error("Disposable GoTrue test identity creation failed (HTTP " + created.status + ")");
  }
  userId = created.data.id;

  for (const name of ["desktop", "phone", "tablet"]) {
    const store = memoryStorage();
    const fetchImpl = async (input, init) => {
      const url = String(input);
      const parsed = new URL(url);
      if (parsed.hostname !== "127.0.0.1" || parsed.port !== "9999") {
        throw new Error("Blocked nonlocal Auth request in disposable acceptance");
      }
      if (parsed.pathname === "/token" && parsed.searchParams.get("grant_type") === "refresh_token") {
        refreshCalls[name]++;
      }
      return fetch(input, init);
    };
    const provider = new GoTrueClient({
      url: GOTRUE_URL,
      headers: { apikey: PUBLISHABLE },
      storageKey: "cp-crm-auth-multidevice-01-" + name + "-" + randomUUID(),
      storage: store,
      persistSession: true,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      fetch: fetchImpl,
    });
    const auth = new AuthClient({
      provider,
      storage: store,
      fetchImpl,
    });
    devices.push({ name, store, provider, auth });
  }

  const signedIn = await Promise.all(
    devices.map((device) => device.auth.signIn(email, password)),
  );
  for (const user of signedIn) assert.equal(user.id, userId);

  const initialSessions = devices.map((device) => device.auth.session);
  const initialClaims = initialSessions.map((item) => jwtClaims(item.access_token));
  const sessionIds = initialClaims.map((claims) => claims.session_id);
  const initialRefreshTokens = initialSessions.map((item) => item.refresh_token);

  assert.ok(sessionIds.every((id) => UUID.test(id)));
  assert.equal(new Set(sessionIds).size, 3, "each device receives an independent Supabase session");
  assert.equal(new Set(initialRefreshTokens).size, 3, "each device receives an independent refresh token");
  assert.equal(countSessions(userId), 3, "three server-side Auth sessions exist simultaneously");
  assert.equal(countActiveRefreshTokens(userId), 3, "each session has one active refresh token");

  const refreshResults = await Promise.all(
    devices.map((device) => device.auth.refresh()),
  );
  assert.equal(new Set(refreshResults).size, 3, "concurrent device refreshes return independent access tokens");

  for (let index = 0; index < devices.length; index++) {
    const current = devices[index].auth.session;
    const claims = jwtClaims(current.access_token);
    assert.equal(claims.session_id, sessionIds[index], "refresh preserves the device's session identity");
    assert.notEqual(current.refresh_token, initialRefreshTokens[index], "refresh rotates the device's refresh token");
    assert.equal(refreshCalls[devices[index].name], 1, "each device performs one refresh request");
  }
  assert.equal(countSessions(userId), 3);
  assert.equal(countActiveRefreshTokens(userId), 3);

  const desktopRefreshCount = refreshCalls.desktop;
  const duplicateRefresh = await Promise.all([
    devices[0].auth.refresh(),
    devices[0].auth.refresh(),
  ]);
  assert.equal(duplicateRefresh[0], duplicateRefresh[1], "same-client callers share the in-flight refresh");
  assert.equal(
    refreshCalls.desktop,
    desktopRefreshCount + 1,
    "same-client concurrent callers do not submit the same refresh token twice",
  );
  assert.equal(countSessions(userId), 3);

  const localLogoutAcknowledged = await devices[0].auth.signOut();
  assert.equal(localLogoutAcknowledged, true, "default application sign-out is acknowledged");
  assert.equal(devices[0].auth.isSignedIn, false);
  assert.equal(countSessions(userId), 2, "local logout removes only the current device session");
  assert.equal(countActiveRefreshTokens(userId), 2);

  const survivingUsers = await Promise.all(
    devices.slice(1).map((device) => device.auth.getVerifiedUser({ fresh: true })),
  );
  assert.ok(survivingUsers.every((user) => user.id === userId));
  await Promise.all(devices.slice(1).map((device) => device.auth.refresh()));
  assert.equal(countSessions(userId), 2, "the other devices continue refreshing after local logout");
  assert.equal(countActiveRefreshTokens(userId), 2);

  const globalLogoutAcknowledged = await devices[1].auth.signOut({ scope: "global" });
  assert.equal(globalLogoutAcknowledged, true, "explicit global revocation is acknowledged");
  assert.equal(countSessions(userId), 0, "explicit global logout terminates all device sessions");
  assert.equal(countActiveRefreshTokens(userId), 0);

  await assert.rejects(
    devices[2].auth.refresh(),
    "the remaining device cannot refresh after explicit global revocation",
  );
  assert.equal(devices[2].auth.isSignedIn, false);

  process.stdout.write(
    "CP_CRM_AUTH_MULTIDEVICE_01_GOTRUE_PASS " +
      "devices=3 sessions=3 concurrent_refresh=3 same_client_refresh_coalesced=YES " +
      "local_logout_isolation=2 global_logout=all cleanup=pending\n",
  );
} finally {
  for (const device of devices) {
    try {
      await device.auth.signOut({ scope: "local" });
    } catch {
      // Local browser storage is disposable; the admin cleanup below is authoritative.
    }
  }

  if (userId) {
    const deleted = await adminRequest("/admin/users/" + userId, "DELETE");
    if (![200, 204, 404].includes(deleted.status)) {
      throw new Error("Disposable GoTrue identity cleanup failed (HTTP " + deleted.status + ")");
    }
    const remainingUsers = Number(
      sql("SELECT count(*) FROM auth.users WHERE id='" + userId + "'"),
    );
    const remainingSessions = countSessions(userId);
    assert.equal(remainingUsers, 0, "temporary Auth identity is deleted");
    assert.equal(remainingSessions, 0, "temporary Auth sessions are deleted");
  }
}

process.stdout.write(
  "CP_CRM_AUTH_MULTIDEVICE_01_CLEANUP_PASS temporary_identity=deleted sessions=0\n",
);
