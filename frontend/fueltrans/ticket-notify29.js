// CP-FT-NOTIFY-29: notify the support team when a ticket is created.
//
// public.fueltrans_notifications existed with policies and indexes, but nothing
// ever wrote to it, so Notifications was always an empty table. This builds the
// rows for a newly created ticket.
//
// One row per recipient rather than a single recipient_scope='all' row: the
// update policy admits only `recipient_user_id = auth.uid()`, so a broadcast row
// could never be marked read by anyone. Per-recipient rows work with the
// existing markNotificationRead path and give each person their own unread state.
//
// The insert policy requires created_by = auth.uid() and an internal FuelTrans
// role, so these rows are written by the ticket's creator. No migration.

export const NOTIFY_MAX_RECIPIENTS = 50;
export const NOTIFY_MESSAGE_MAX = 300;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const clean = value => String(value ?? '').replace(/\s+/g, ' ').trim();

/** "UNIOIL 1013C · Critical — Pump 3 offline" */
export function ticketNotificationMessage(ticket) {
 const payload = ticket?.payload && typeof ticket.payload === 'object' ? ticket.payload : {};
 const number = clean(ticket?.ticket_number || payload.ticketId || ticket?.id);
 const client = clean(ticket?.client_code || payload.client);
 const station = clean(payload.stationId || payload.stationName);
 const priority = clean(payload.priorityLevel || payload.priority);
 const title = clean(payload.name || payload.title || payload.issueDetails);
 const where = [client, station].filter(Boolean).join(' ');
 const head = number ? `New ticket ${number}` : 'New ticket';
 const body = [where, priority, title].filter(Boolean).join(' · ');
 const message = body ? `${head} — ${body}` : head;
 return message.length > NOTIFY_MESSAGE_MAX ? `${message.slice(0, NOTIFY_MESSAGE_MAX - 1)}…` : message;
}

/**
 * Rows to insert for a newly created ticket.
 *
 * Recipients are the engineers who could act on it (the claimant directory), minus
 * the person who raised it — nobody needs telling about their own ticket.
 */
export function buildTicketNotifications({ticket, recipients, actorId, workspaceId}) {
 if (!UUID.test(String(workspaceId))) throw Error('Invalid workspace.');
 if (!UUID.test(String(actorId))) throw Error('Verified user required.');
 if (ticket?.workspace_id !== workspaceId) throw Error('Ticket is outside the active workspace.');
 const ticketId = clean(ticket?.id);
 if (!ticketId) throw Error('Ticket identity is required for a notification.');
 const message = ticketNotificationMessage(ticket);
 const seen = new Set([String(actorId).toLowerCase()]);
 const rows = [];
 for (const person of Array.isArray(recipients) ? recipients : []) {
  const userId = String(person?.userId || '');
  if (!UUID.test(userId)) continue;
  const key = userId.toLowerCase();
  if (seen.has(key)) continue;
  seen.add(key);
  rows.push({
   workspace_id: workspaceId,
   recipient_user_id: userId,
   recipient_scope: 'user',
   ticket_id: ticketId,
   message,
   created_by: actorId
  });
  if (rows.length === NOTIFY_MAX_RECIPIENTS) break;
 }
 return rows;
}

/** Unread rows addressed to this user; a broadcast row has no per-user state. */
export function unreadCount(rows, userId) {
 const id = String(userId || '').toLowerCase();
 if (!id) return 0;
 return (Array.isArray(rows) ? rows : [])
  .filter(r => !r?.read_at && String(r?.recipient_user_id || '').toLowerCase() === id).length;
}
