// CP-FT-PRESENCE-29: who is in FuelTrans Support right now.
//
// public.fueltrans_sessions existed with policies and indexes, but nothing ever
// inserted a row, so the Sessions page was permanently empty. The mounted app now
// records one session per browser tab and refreshes its last_activity while the
// tab is visible, so the page can answer "how many people with access are online".
//
// "Online" is derived from last_activity, not from a clean sign-out: a tab closed
// by force, a crash or a lost connection leaves the row behind, so presence must
// expire on its own rather than wait for a goodbye that may never arrive.
//
// The select policy admits the owner or an admin, and the Sessions page is already
// administrator-gated, so a non-admin only ever sees their own rows.

/** A session is online while it has been seen within this window. */
export const ONLINE_WINDOW_MS = 5 * 60 * 1000;
/** Beyond this it is treated as gone rather than merely quiet. */
export const IDLE_WINDOW_MS = 30 * 60 * 1000;
/** How often a visible tab refreshes its own row. */
export const HEARTBEAT_MS = 60 * 1000;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function newSessionId() {
 return crypto.randomUUID();
}

export function sessionState(row, now = Date.now()) {
 if (row?.terminated_at) return 'ended';
 const seen = Date.parse(row?.last_activity ?? '');
 if (!Number.isFinite(seen)) return 'unknown';
 const age = now - seen;
 if (age <= ONLINE_WINDOW_MS) return 'online';
 if (age <= IDLE_WINDOW_MS) return 'idle';
 return 'ended';
}

/**
 * Group rows by person. One person with three tabs is one person online, which is
 * the number the page is asked for, not three sessions.
 */
export function summarizePresence(rows, {now = Date.now(), directory = []} = {}) {
 const names = new Map((Array.isArray(directory) ? directory : [])
  .filter(p => UUID.test(String(p?.userId)))
  .map(p => [p.userId.toLowerCase(), {name: p.name, role: p.role}]));
 const people = new Map();
 for (const row of Array.isArray(rows) ? rows : []) {
  const userId = String(row?.user_id || '');
  if (!UUID.test(userId)) continue;
  const state = sessionState(row, now);
  const seen = Date.parse(row?.last_activity ?? '');
  const key = userId.toLowerCase();
  const known = names.get(key);
  const person = people.get(key) || {
   userId,
   name: known?.name || '',
   role: known?.role || '',
   sessions: 0,
   active: 0,
   lastActivity: null,
   state: 'ended'
  };
  person.sessions += 1;
  if (state === 'online') person.active += 1;
  if (Number.isFinite(seen) && (person.lastActivity === null || seen > person.lastActivity)) person.lastActivity = seen;
  // The liveliest tab decides the person's state.
  if (state === 'online' || (state === 'idle' && person.state !== 'online')) person.state = state;
  people.set(key, person);
 }
 const list = [...people.values()].sort((a, b) =>
  (b.lastActivity ?? 0) - (a.lastActivity ?? 0) || a.userId.localeCompare(b.userId));
 return {
  people: Object.freeze(list),
  online: list.filter(p => p.state === 'online').length,
  idle: list.filter(p => p.state === 'idle').length,
  sessions: list.reduce((n, p) => n + p.sessions, 0)
 };
}

export function presenceLabel(state) {
 return {online: 'Online', idle: 'Idle', ended: 'Ended', unknown: 'Unknown'}[state] || 'Unknown';
}

/** "4 minutes ago" for the last-seen column. */
export function sinceLabel(timestamp, now = Date.now()) {
 if (!Number.isFinite(timestamp)) return '—';
 const seconds = Math.max(0, Math.floor((now - timestamp) / 1000));
 if (seconds < 60) return 'just now';
 const minutes = Math.floor(seconds / 60);
 if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'} ago`;
 const hours = Math.floor(minutes / 60);
 if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
 const days = Math.floor(hours / 24);
 return `${days} day${days === 1 ? '' : 's'} ago`;
}
