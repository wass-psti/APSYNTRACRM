import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
 isActivityViewMissing, eventLabel, activityRow, projectActivity,
 legacyAuditRow, activityCounts
} from '../fueltrans/activity-audit30.js';
import {buildScopedCollectionQuery} from '../fueltrans/collection-scope20.js';

const WS = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const LEX = '11111111-1111-4111-8111-111111111111';
const names = new Map([[LEX.toLowerCase(), 'Lex Senagan']]);

test('a missing view is recognised, a real failure is not swallowed', () => {
 assert.ok(isActivityViewMissing({code: 'PGRST202'}));
 assert.ok(isActivityViewMissing({code: '42P01'}));
 assert.ok(isActivityViewMissing({status: 404, message: 'Could not find the table in the schema cache'}));
 assert.ok(isActivityViewMissing({message: 'relation "x" does not exist'}));
 assert.equal(isActivityViewMissing({status: 403, message: 'permission denied'}), false);
 assert.equal(isActivityViewMissing({message: 'Failed to fetch'}), false);
 assert.equal(isActivityViewMissing(null), false);
});

test('event types become readable labels, unknown ones degrade sensibly', () => {
 assert.equal(eventLabel('ticket.status_changed'), 'Status changed');
 assert.equal(eventLabel('assign_role'), 'Role assigned');
 assert.equal(eventLabel('station.document_add'), 'Station document add');
 assert.equal(eventLabel(''), 'Activity');
 assert.equal(eventLabel(undefined), 'Activity');
});

test('a ticket row carries its actor name, action and ticket link', () => {
 const row = activityRow({
  id: 'ticket:7', source: 'ticket', occurred_at: '2026-12-16T08:45:00Z',
  actor_user_id: LEX, event_type: 'ticket.status_changed',
  action: 'Open → Under L1 Review', ticket_id: 'tkt-1'
 }, {names});
 assert.equal(row.source, 'ticket');
 assert.equal(row.actor, 'Lex Senagan');
 assert.ok(row.actorKnown);
 assert.equal(row.event, 'Status changed');
 assert.equal(row.action, 'Open → Under L1 Review');
 assert.equal(row.ticketId, 'tkt-1');
 assert.ok(Object.isFrozen(row));
});

test('an actor outside the directory is shown by id, never silently blanked', () => {
 const row = activityRow({id: 'audit:1', source: 'audit', actor_user_id: LEX, event_type: 'assign_role'}, {names: new Map()});
 assert.equal(row.actor, LEX);
 assert.equal(row.actorKnown, false);
});

test('an event with no actor is attributed to the system', () => {
 assert.equal(activityRow({id: 'audit:2', source: 'audit', event_type: 'x'}, {names}).actor, 'System');
});

test('a blank action falls back to the event label rather than an empty cell', () => {
 assert.equal(activityRow({id: 'audit:3', source: 'audit', action: '   ', event_type: 'assign_role'}).action, 'Role assigned');
});

test('an unknown source is treated as administrative, not as a ticket', () => {
 assert.equal(activityRow({id: 'x', source: 'rubbish'}).source, 'audit');
 assert.equal(activityRow({id: 'x'}).source, 'audit');
});

test('legacy audit rows project to the same shape as the view', () => {
 const legacy = legacyAuditRow({id: 12, actor_user_id: LEX, event_type: 'assign_role', action: 'assign_role', user_name: 'Ana', occurred_at: '2026-12-16T08:00:00Z'});
 assert.equal(legacy.id, 'audit:12');
 assert.equal(legacy.source, 'audit');
 assert.equal(legacy.ticket_id, null);
 const row = activityRow(legacy, {names});
 assert.equal(row.subject, 'Ana');
 assert.equal(row.ticketId, '');
 assert.deepEqual(Object.keys(row).sort(), Object.keys(activityRow({id: 'ticket:1', source: 'ticket'})).sort());
});

test('counts split ticket activity from administrative activity', () => {
 const rows = projectActivity([
  {id: 'ticket:1', source: 'ticket', event_type: 'ticket.created'},
  {id: 'ticket:2', source: 'ticket', event_type: 'ticket.updated'},
  {id: 'audit:1', source: 'audit', event_type: 'assign_role'}
 ], {names});
 assert.deepEqual(activityCounts(rows), {total: 3, ticket: 2, audit: 1});
 assert.deepEqual(activityCounts(null), {total: 0, ticket: 0, audit: 0});
 assert.ok(Object.isFrozen(rows));
});

test('the collection guard accepts the view and still refuses scope overrides', () => {
 const query = new URLSearchParams(buildScopedCollectionQuery('fueltrans_activity_v1', WS, {
  selectFields: 'id,source,occurred_at,actor_user_id,event_type,action,subject,ticket_id',
  page: 1, limit: 25, extra: {order: 'occurred_at.desc'}
 }));
 assert.equal(query.get('workspace_id'), `eq.${WS}`);
 assert.equal(query.get('order'), 'occurred_at.desc');
 assert.equal(query.get('offset'), '25');
 assert.throws(() => buildScopedCollectionQuery('fueltrans_activity_v1', WS, {extra: {order: 'occurred_at.asc'}}), /Disallowed sort order/);
 assert.throws(() => buildScopedCollectionQuery('fueltrans_activity_v1', WS, {extra: {workspace_id: 'eq.other'}}), /cannot override the server scope/);
});

test('the migration is additive: it drops and alters nothing', () => {
 const sql = readFileSync('supabase/migrations/20261216090000_cp_ft_audit_01_unified_activity_view.sql', 'utf8');
 assert.doesNotMatch(sql, /drop\s+(table|policy|trigger|function|index|column)/i);
 assert.doesNotMatch(sql, /alter\s+table\s+public\.fueltrans_(audit_events|ticket_events_v2)\s+(disable|drop)/i);
 assert.doesNotMatch(sql, /\b(delete\s+from|truncate|update)\b/i);
 // The security claim in the PR depends on this one option.
 assert.match(sql, /with\s*\(\s*security_invoker\s*=\s*true\s*\)/i);
 assert.match(sql, /revoke all on public\.fueltrans_activity_v1 from public, anon/i);
 assert.match(sql, /create index if not exists fueltrans_audit_events_workspace_time_idx/i);
 assert.match(sql, /create index if not exists fueltrans_ticket_events_v2_workspace_time_idx/i);
});
