import test from 'node:test';
import assert from 'node:assert/strict';
import {buildScopedCollectionQuery} from '../fueltrans/collection-scope20.js';
import {
 buildTicketNotifications, ticketNotificationMessage, unreadCount,
 NOTIFY_MAX_RECIPIENTS, NOTIFY_MESSAGE_MAX
} from '../fueltrans/ticket-notify29.js';
import {
 sessionState, summarizePresence, presenceLabel, sinceLabel,
 ONLINE_WINDOW_MS, IDLE_WINDOW_MS
} from '../fueltrans/presence29.js';

const WS = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ACTOR = '11111111-1111-4111-8111-111111111111';
const L1 = '22222222-2222-4222-8222-222222222222';
const L2 = '33333333-3333-4333-8333-333333333333';

const ticket = {
 workspace_id: WS, id: 'tkt-1', ticket_number: 'FT-00042', client_code: 'UNIOIL',
 payload: {stationId: '1013C', priorityLevel: 'Critical', name: 'Pump 3 offline'}
};
const recipients = [
 {userId: ACTOR, name: 'Lex', role: 'admin'},
 {userId: L1, name: 'Ana', role: 'global_l1_support'},
 {userId: L2, name: 'Mervin', role: 'local_l2_support'}
];

// --- notifications ---------------------------------------------------------

test('the message carries number, client, station, priority and title', () => {
 assert.equal(ticketNotificationMessage(ticket), 'New ticket FT-00042 — UNIOIL 1013C · Critical · Pump 3 offline');
});

test('a sparse ticket still produces a usable message', () => {
 assert.equal(ticketNotificationMessage({id: 'x', payload: {}}), 'New ticket x');
 assert.equal(ticketNotificationMessage({}), 'New ticket');
});

test('an overlong message is truncated to the column budget', () => {
 const long = ticketNotificationMessage({...ticket, payload: {...ticket.payload, name: 'x'.repeat(500)}});
 assert.ok(long.length <= NOTIFY_MESSAGE_MAX);
 assert.ok(long.endsWith('…'));
});

test('one row per recipient, never the person who raised it', () => {
 const rows = buildTicketNotifications({ticket, recipients, actorId: ACTOR, workspaceId: WS});
 assert.deepEqual(rows.map(r => r.recipient_user_id), [L1, L2]);
 assert.ok(rows.every(r => r.created_by === ACTOR && r.workspace_id === WS));
 assert.ok(rows.every(r => r.recipient_scope === 'user'));
 assert.ok(rows.every(r => r.ticket_id === 'tkt-1'));
});

test('rows carry exactly the fields the insert helper allows', () => {
 const [row] = buildTicketNotifications({ticket, recipients, actorId: ACTOR, workspaceId: WS});
 assert.deepEqual(Object.keys(row).sort(),
  ['created_by', 'message', 'recipient_scope', 'recipient_user_id', 'ticket_id', 'workspace_id']);
});

test('duplicate and malformed recipients are dropped', () => {
 const rows = buildTicketNotifications({
  ticket,
  recipients: [{userId: L1}, {userId: L1.toUpperCase()}, {userId: 'nope'}, null, {userId: L2}],
  actorId: ACTOR, workspaceId: WS
 });
 assert.deepEqual(rows.map(r => r.recipient_user_id), [L1, L2]);
});

test('the recipient list is capped', () => {
 const many = Array.from({length: 80}, (_, i) =>
  ({userId: `${String(i).padStart(8, '0')}-2222-4222-8222-222222222222`}));
 assert.equal(buildTicketNotifications({ticket, recipients: many, actorId: ACTOR, workspaceId: WS}).length, NOTIFY_MAX_RECIPIENTS);
});

test('a ticket from another workspace, or an unverified actor, is refused', () => {
 assert.throws(() => buildTicketNotifications({ticket: {...ticket, workspace_id: L1}, recipients, actorId: ACTOR, workspaceId: WS}), /outside the active workspace/);
 assert.throws(() => buildTicketNotifications({ticket, recipients, actorId: 'nope', workspaceId: WS}), /Verified user/);
 assert.throws(() => buildTicketNotifications({ticket, recipients, actorId: ACTOR, workspaceId: 'nope'}), /Invalid workspace/);
 assert.throws(() => buildTicketNotifications({ticket: {...ticket, id: ''}, recipients, actorId: ACTOR, workspaceId: WS}), /Ticket identity/);
});

test('no recipients means no rows rather than an error', () => {
 assert.deepEqual(buildTicketNotifications({ticket, recipients: [], actorId: ACTOR, workspaceId: WS}), []);
});

test('unread counts only this user’s own addressed rows', () => {
 const rows = [
  {recipient_user_id: L1, read_at: null},
  {recipient_user_id: L1, read_at: '2026-12-16T00:00:00Z'},
  {recipient_user_id: L2, read_at: null},
  {recipient_user_id: null, recipient_scope: 'all', read_at: null}
 ];
 assert.equal(unreadCount(rows, L1), 1);
 assert.equal(unreadCount(rows, L2), 1);
 assert.equal(unreadCount(rows, ''), 0);
});

// --- presence --------------------------------------------------------------

const NOW = Date.parse('2026-12-16T09:00:00Z');
const ago = ms => new Date(NOW - ms).toISOString();

test('presence expires from last activity, and a closed session ends at once', () => {
 assert.equal(sessionState({last_activity: ago(60_000)}, NOW), 'online');
 assert.equal(sessionState({last_activity: ago(ONLINE_WINDOW_MS - 1)}, NOW), 'online');
 assert.equal(sessionState({last_activity: ago(ONLINE_WINDOW_MS + 1000)}, NOW), 'idle');
 assert.equal(sessionState({last_activity: ago(IDLE_WINDOW_MS + 1000)}, NOW), 'ended');
 assert.equal(sessionState({last_activity: ago(1000), terminated_at: ago(500)}, NOW), 'ended');
 assert.equal(sessionState({last_activity: 'rubbish'}, NOW), 'unknown');
});

test('several tabs are one person, and the liveliest tab decides their state', () => {
 const summary = summarizePresence([
  {user_id: L1, session_id: 'a', last_activity: ago(10 * 60_000)},
  {user_id: L1, session_id: 'b', last_activity: ago(30_000)},
  {user_id: L2, session_id: 'c', last_activity: ago(10 * 60_000)}
 ], {now: NOW, directory: [{userId: L1, name: 'Ana', role: 'global_l1_support'}]});
 assert.equal(summary.people.length, 2);
 assert.equal(summary.online, 1);
 assert.equal(summary.idle, 1);
 assert.equal(summary.sessions, 3);
 const ana = summary.people.find(p => p.userId === L1);
 assert.equal(ana.name, 'Ana');
 assert.equal(ana.state, 'online');
 assert.equal(ana.sessions, 2);
 assert.equal(ana.active, 1);
});

test('a person missing from the directory is still listed, by id', () => {
 const summary = summarizePresence([{user_id: L2, last_activity: ago(1000)}], {now: NOW, directory: []});
 assert.equal(summary.people[0].name, '');
 assert.equal(summary.people[0].userId, L2);
 assert.equal(summary.online, 1);
});

test('malformed rows are ignored rather than counted as people', () => {
 const summary = summarizePresence([{user_id: 'nope', last_activity: ago(1000)}, null, {}], {now: NOW});
 assert.equal(summary.people.length, 0);
 assert.equal(summary.online, 0);
 assert.deepEqual(summarizePresence(null, {now: NOW}).people, []);
});

test('ended sessions count as people seen, not as online', () => {
 const summary = summarizePresence([{user_id: L1, last_activity: ago(1000), terminated_at: ago(500)}], {now: NOW});
 assert.equal(summary.online, 0);
 assert.equal(summary.people[0].state, 'ended');
});

test('labels and last-seen wording', () => {
 assert.equal(presenceLabel('online'), 'Online');
 assert.equal(presenceLabel('nonsense'), 'Unknown');
 assert.equal(sinceLabel(NOW - 30_000, NOW), 'just now');
 assert.equal(sinceLabel(NOW - 60_000, NOW), '1 minute ago');
 assert.equal(sinceLabel(NOW - 4 * 60_000, NOW), '4 minutes ago');
 assert.equal(sinceLabel(NOW - 2 * 3_600_000, NOW), '2 hours ago');
 assert.equal(sinceLabel(NOW - 3 * 86_400_000, NOW), '3 days ago');
 assert.equal(sinceLabel(NaN, NOW), '—');
});

test('online filters are restricted to scoped session reads', () => {
 const extra = {order:'session_id.asc',terminated_at:'is.null',last_activity:'gte.'+ago(ONLINE_WINDOW_MS)};
 const query = new URLSearchParams(buildScopedCollectionQuery('fueltrans_sessions', WS, {extra}));
 assert.equal(query.get('workspace_id'), 'eq.'+WS);
 assert.equal(query.get('terminated_at'), 'is.null');
 assert.equal(query.get('last_activity'), extra.last_activity);
 for (const invalid of [{terminated_at:'not.is.null'}, {last_activity:'gte.invalid'}, {last_activity:'lt.'+ago(0)}, {workspace_id:'eq.'+L1}]) {
  assert.throws(()=>buildScopedCollectionQuery('fueltrans_sessions', WS, {extra:invalid}));
 }
 assert.throws(()=>buildScopedCollectionQuery('fueltrans_memberships', WS, {extra:{terminated_at:'is.null'}}));
});
