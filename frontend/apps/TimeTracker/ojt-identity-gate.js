import {brandLogoUrl} from '../../brand-logo.js';
/**
 * Application-level attribution for the shared OJT account.
 * This is not authentication: the existing signed OJT RPCs remain authoritative.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PREFIX = "apsyntra.ojt.identity.v1";
const escape = (value) => String(value ?? "").replace(/[&<>"']/g, (ch) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[ch]);

export function ojtSessionId(token) {
  try {
    const payload = String(token).split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const id = JSON.parse(atob(payload)).session_id;
    return UUID.test(id || "") ? id : "";
  } catch {
    return "";
  }
}

export function ojtIdentityKey(scope) {
  if (!scope || ![scope.userId, scope.workspaceId, scope.boardId, scope.sessionId].every((id) => UUID.test(id || ""))) return "";
  return [PREFIX, scope.userId, scope.workspaceId, scope.boardId, scope.sessionId].join(":");
}

export class OjtIdentityGate {
  constructor({ client, storage }) {
    this.client = client;
    this.storage = storage;
    this.reset();
  }
  reset({ forget = false } = {}) {
    if (forget && this.key) {
      try { this.storage?.removeItem(this.key); } catch { /* storage is optional */ }
    }
    this.version = (this.version || 0) + 1;
    this.key = "";
    this.roster = null;
    this.selected = null;
    this.status = "idle";
    this.error = "";
  }
  current(scope) {
    return Boolean(this.key && this.key === ojtIdentityKey(scope));
  }
  identity(scope) {
    return this.current(scope) && this.status === "ready" ? this.selected : null;
  }
  async prepare(scope, { isCurrent = () => true, force = false } = {}) {
    const key = ojtIdentityKey(scope);
    if (!key) return;
    if (this.key === key && !force && this.status !== "idle") return;
    if (this.key !== key) this.reset({ forget: true });
    this.key = key;
    const version = ++this.version;
    const valid = () => this.version === version && this.key === key && isCurrent();
    this.status = "loading";
    this.roster = null;
    this.selected = null;
    this.error = "";
    try {
      const roster = await this.client.roster(scope);
      if (!valid()) return;
      if (roster.mode !== "SHARED_LOGIN") throw Error("The shared intern roster is not enabled.");
      this.roster = roster;
      let saved = "";
      try { saved = this.storage?.getItem(key) || ""; } catch { /* storage is optional */ }
      this.status = "select";
      if (roster.interns.some((intern) => intern.id === saved)) await this.confirm(scope, saved, { isCurrent });
      else if (saved) {
        try { this.storage?.removeItem(key); } catch { /* storage is optional */ }
      }
    } catch {
      if (!valid()) return;
      this.status = "error";
      this.error = "Unable to verify the active intern roster. Retry or contact your administrator.";
    }
  }
  async confirm(scope, internId, { isCurrent = () => true } = {}) {
    if (!this.current(scope) || this.status !== "select") return false;
    const intern = this.roster?.interns.find((row) => row.id === internId);
    if (!intern) return false;
    const version = ++this.version;
    const valid = () => this.version === version && this.current(scope) && isCurrent();
    this.status = "confirming";
    this.error = "";
    try {
      const personal = await this.client.snapshot(scope, intern.id);
      if (!valid()) return false;
      if (personal.internId !== intern.id) throw Error("Unexpected intern identity");
      this.selected = Object.freeze({ id: intern.id, name: personal.name });
      try { this.storage?.setItem(this.key, intern.id); } catch { /* storage is optional */ }
      this.status = "ready";
      return true;
    } catch {
      if (!valid()) return false;
      this.selected = null;
      this.status = "error";
      this.error = "Unable to verify this intern. Refresh the roster and select your name again.";
      return false;
    }
  }
}

export function renderOjtIdentityGate(gate, scope) {
  const current = gate.current(scope);
  const status = current ? gate.status : "idle";
  const roster = current ? gate.roster?.interns || [] : [];
  const busy = ["idle", "loading", "confirming"].includes(status);
  const options = roster.map((intern) => '<option value="' + escape(intern.id) + '">' + escape(intern.name) + "</option>").join("");
  return '<main class="access-denied ojt-identity-gate"><section class="denied-panel" aria-labelledby="ojt-identity-heading">' +
    '<img class="brand-mark" src="'+escape(brandLogoUrl)+'" alt="APSYNTRA CRM" width="37" height="37">' +
    '<h1 id="ojt-identity-heading">Confirm your identity</h1>' +
    '<p>You are signed in using the shared intern account. Select your name to continue to APSYNTRA CRM.</p>' +
    (status === "select" && roster.length ? '<div class="field"><label for="ojt-app-identity">Intern name</label><select id="ojt-app-identity"><option value="">Select your name</option>' + options + '</select></div><button type="button" class="primary wide" data-action="ojt-app-confirm">Continue to workspace</button>' : "") +
    (busy ? '<p role="status">Verifying your signed intern identity…</p>' : "") +
    (status === "error" || (status === "select" && !roster.length) || !scope ? '<p role="alert">' + escape(!scope ? "The signed TimeTracker workspace is unavailable." : gate.error || "No active interns are available.") + '</p><button type="button" class="secondary" data-action="ojt-app-retry">Retry</button>' : "") +
    '<p><button type="button" class="secondary" data-action="logout">Sign out</button></p></section></main>';
}
