import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
const session = readFileSync(new URL("../session.js", import.meta.url), "utf8");
const accountFlows = readFileSync(
  new URL("../auth/account-flows.js", import.meta.url),
  "utf8",
);

test("ordinary application logout explicitly ends only the current device session", () => {
  const start = app.indexOf("case 'logout':{");
  const end = app.indexOf("case 'ws01-open':{", start + 1);
  assert.notEqual(start, -1, "logout action exists");
  assert.ok(end > start, "logout action boundary exists");

  const handler = app.slice(start, end);
  assert.match(handler, /auth\.signOut\(\{scope:'local'\}\)/);
  assert.doesNotMatch(handler, /auth\.signOut\(\s*\)/);
});

test("AuthClient defaults to local sign-out and keeps global scope explicit", () => {
  assert.match(session, /async signOut\(\{scope='local'\}=\{\}\)/);
  assert.match(session, /if\(scope!=='global'&&scope!=='local'\)/);
  assert.match(session, /this\.provider\.signOut\(\{scope\}\)/);
});

test("password recovery retains its explicit global session revocation", () => {
  const start = accountFlows.indexOf("export async function applyRecoveredPassword");
  const end = accountFlows.indexOf("\n}", start);
  assert.notEqual(start, -1, "password recovery handler exists");
  assert.ok(end > start, "password recovery handler boundary exists");

  const handler = accountFlows.slice(start, end);
  assert.match(handler, /auth\.call\(['"]\/auth\/v1\/logout\?scope=global['"]/);
  assert.match(handler, /globalRevoked=true/);
});
