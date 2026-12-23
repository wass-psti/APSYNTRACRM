// CP-FT-AUDIT-01: Audit Logs over the unified activity history.
//
// fueltrans_audit_events is written only by the Role Configuration and Station
// Manager RPCs; ticket claims, status changes, resolutions and deletions are
// recorded by a trigger into fueltrans_ticket_events_v2. The page used to read
// the first table alone and therefore showed roughly half of what happened.
//
// public.fueltrans_activity_v1 unions both, newest first. It is security_invoker,
// so each base table's RLS applies unchanged: an admin sees both halves, anyone
// else sees only ticket events for tickets already visible to them.
//
// Presentation and fallback detection only. No access decision is made here.

export const ACTIVITY_SOURCES = Object.freeze(['all', 'ticket', 'audit']);

/** True when the server has no activity view yet (migration not applied). */
export function isActivityViewMissing(error) {
 const message = String(error?.message || '');
 return error?.code === 'PGRST202' || error?.code === '42P01' ||
  Number(error?.status) === 404 ||
  /could not find the table|schema cache|does not exist/i.test(message);
}

const EVENT_LABEL = new Map([
 ['ticket.created', 'Ticket created'],
 ['ticket.deleted', 'Ticket deleted'],
 ['ticket.status_changed', 'Status changed'],
 ['ticket.assignment_changed', 'Assignment changed'],
 ['ticket.archive_changed', 'Archive changed'],
 ['ticket.updated', 'Ticket updated'],
 ['assign_role', 'Role assigned'],
 ['remove_access', 'Access removed'],
 ['role.assign', 'Role assigned']
]);

export function eventLabel(eventType) {
 const key = String(eventType || '');
 return EVENT_LABEL.get(key) || key.replace(/[._]/g, ' ').replace(/^\w/, c => c.toUpperCase()) || 'Activity';
}

/**
 * One row for the table. `names` maps a user id to a display name; an actor who
 * is not in the directory is shown by id rather than silently blanked.
 */
export function activityRow(row, {names = new Map()} = {}) {
 const actorId = String(row?.actor_user_id || '');
 const known = actorId ? names.get(actorId.toLowerCase()) : null;
 return Object.freeze({
  id: String(row?.id || ''),
  source: row?.source === 'ticket' ? 'ticket' : 'audit',
  occurredAt: row?.occurred_at || null,
  actor: known || actorId || 'System',
  actorKnown: Boolean(known),
  event: eventLabel(row?.event_type),
  eventType: String(row?.event_type || ''),
  action: String(row?.action || '').trim() || eventLabel(row?.event_type),
  subject: String(row?.subject || '').trim(),
  ticketId: String(row?.ticket_id || '').trim()
 });
}

export function projectActivity(rows, options = {}) {
 return Object.freeze((Array.isArray(rows) ? rows : []).map(r => activityRow(r, options)));
}

/**
 * Shape a legacy fueltrans_audit_events row like an activity row, so the page
 * renders identically when the view is not installed yet.
 */
export function legacyAuditRow(row) {
 return {
  id: `audit:${row?.id}`,
  source: 'audit',
  occurred_at: row?.occurred_at,
  actor_user_id: row?.actor_user_id,
  event_type: row?.event_type,
  action: row?.action,
  subject: row?.user_name,
  ticket_id: null
 };
}

/** Counts for the summary strip, over the rows on this page. */
export function activityCounts(rows) {
 const list = Array.isArray(rows) ? rows : [];
 return {
  total: list.length,
  ticket: list.filter(r => r.source === 'ticket').length,
  audit: list.filter(r => r.source === 'audit').length
 };
}
