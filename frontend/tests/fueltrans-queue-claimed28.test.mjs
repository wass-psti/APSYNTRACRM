import test from 'node:test';
import assert from 'node:assert/strict';
import {
 CLAIM_SCOPES, defaultClaimScope, normalizeClaimScope, claimantDirectory,
 matchClaimants, claimScopeClause, assigneeSearchClause, applyClaimScope, claimScopeLabel
} from '../fueltrans/queue-claimed28.js';

const ME = '11111111-1111-4111-8111-111111111111';
const MERVIN = '22222222-2222-4222-8222-222222222222';
const ANA = '33333333-3333-4333-8333-333333333333';

const roster = {members: [
 {userId: ME, name: 'Lex Senagan', email: 'lex@watchdogautomation.com.ph', role: 'admin', enabled: true},
 {userId: MERVIN, name: 'Mervin Premacio', email: 'mervin@watchdogautomation.com.ph', role: 'local_l2_support', enabled: true},
 {userId: ANA, name: 'Ana Cruz', email: 'ana@watchdogautomation.com.ph', role: 'global_l1_support', enabled: true},
 {userId: '44444444-4444-4444-8444-444444444444', name: 'Viewer Vic', email: 'vic@x.ph', role: 'viewer', enabled: true},
 {userId: '55555555-5555-4555-8555-555555555555', name: 'Disabled Dan', email: 'dan@x.ph', role: 'global_l1_support', enabled: false}
]};

const base = () => 'select=id&workspace_id=eq.ws&archived=eq.false';
const searched = () => 'select=id&or=(payload->>stationId.ilike.*mervin*,payload->>name.ilike.*mervin*)';

test('only enabled members in claiming roles can hold a ticket', () => {
 const directory = claimantDirectory(roster);
 assert.deepEqual(directory.map(e => e.name), ['Ana Cruz', 'Lex Senagan', 'Mervin Premacio']);
 assert.ok(Object.isFrozen(directory));
});

test('an absent or malformed roster yields no engineers', () => {
 assert.deepEqual(claimantDirectory(null), []);
 assert.deepEqual(claimantDirectory({members: [{userId: 'not-a-uuid', role: 'admin', enabled: true}]}), []);
});

test('name and email search needs two characters and matches either field', () => {
 const directory = claimantDirectory(roster);
 assert.deepEqual(matchClaimants(directory, 'merv').map(e => e.userId), [MERVIN]);
 assert.deepEqual(matchClaimants(directory, 'ANA@').map(e => e.userId), [ANA]);
 assert.deepEqual(matchClaimants(directory, 'a').map(e => e.userId), []);
 assert.deepEqual(matchClaimants(directory, '').map(e => e.userId), []);
});

test('scope normalization rejects an engineer scope with no engineer', () => {
 assert.deepEqual({...defaultClaimScope()}, {scope: 'all', engineerId: ''});
 assert.throws(() => normalizeClaimScope({scope: 'engineer', engineerId: ''}), /Choose an engineer/);
 assert.throws(() => normalizeClaimScope({scope: 'mine'}, {userId: 'nope'}), /Verified user/);
 assert.equal(normalizeClaimScope({scope: 'bogus'}).scope, 'all');
 assert.equal(normalizeClaimScope({scope: 'claimed', engineerId: MERVIN}).engineerId, '');
 assert.ok(CLAIM_SCOPES.includes('unassigned'));
});

test('each scope produces the expected clause', () => {
 assert.equal(claimScopeClause({scope: 'all'}, ME), null);
 assert.equal(claimScopeClause({scope: 'unassigned'}, ME), 'and(assigned_l1.is.null,assigned_l2.is.null)');
 assert.equal(claimScopeClause({scope: 'claimed'}, ME), 'or(assigned_l1.not.is.null,assigned_l2.not.is.null)');
 assert.equal(claimScopeClause({scope: 'mine'}, ME), `or(assigned_l1.eq.${ME},assigned_l2.eq.${ME})`);
 assert.equal(claimScopeClause({scope: 'engineer', engineerId: MERVIN}, ME), `or(assigned_l1.eq.${MERVIN},assigned_l2.eq.${MERVIN})`);
});

test('a scope with no verified identity is refused rather than silently widened', () => {
 assert.throws(() => claimScopeClause({scope: 'mine'}, ''), /Verified user/);
 assert.throws(() => claimScopeClause({scope: 'engineer', engineerId: 'x'}, ME), /Verified user/);
});

test('assignee clause ignores non-UUID input and collapses to null when empty', () => {
 assert.equal(assigneeSearchClause([]), null);
 assert.equal(assigneeSearchClause(['nope']), null);
 assert.equal(assigneeSearchClause([MERVIN, 'nope', ANA]), `or(assigned_l1.in.(${MERVIN},${ANA}),assigned_l2.in.(${MERVIN},${ANA}))`);
});

test('a scope alone becomes a plain or= when it is the only term', () => {
 const q = new URLSearchParams(applyClaimScope(base(), {scopeClause: claimScopeClause({scope: 'mine'}, ME)}));
 assert.equal(q.get('or'), `(assigned_l1.eq.${ME},assigned_l2.eq.${ME})`);
 assert.equal(q.get('and'), null);
 assert.equal(q.get('workspace_id'), 'eq.ws');
});

test('an and-style scope is never emitted as or=', () => {
 const q = new URLSearchParams(applyClaimScope(base(), {scopeClause: claimScopeClause({scope: 'unassigned'}, ME)}));
 assert.equal(q.get('or'), null);
 assert.equal(q.get('and'), '(and(assigned_l1.is.null,assigned_l2.is.null))');
});

test('a text search and a scope combine as a single and, never two or parameters', () => {
 const out = applyClaimScope(searched(), {scopeClause: claimScopeClause({scope: 'mine'}, ME)});
 const q = new URLSearchParams(out);
 assert.equal(q.get('or'), null);
 assert.equal(q.getAll('and').length, 1);
 assert.equal(q.get('and'), `(or(payload->>stationId.ilike.*mervin*,payload->>name.ilike.*mervin*),or(assigned_l1.eq.${ME},assigned_l2.eq.${ME}))`);
});

test('a name match widens the text search rather than replacing it', () => {
 const out = applyClaimScope(searched(), {searchClause: assigneeSearchClause([MERVIN])});
 const q = new URLSearchParams(out);
 assert.equal(q.get('and'), null);
 assert.equal(q.get('or'), `(or(payload->>stationId.ilike.*mervin*,payload->>name.ilike.*mervin*),or(assigned_l1.in.(${MERVIN}),assigned_l2.in.(${MERVIN})))`);
});

test('search widening and a scope apply together: widened search AND scope', () => {
 const out = applyClaimScope(searched(), {
  searchClause: assigneeSearchClause([MERVIN]),
  scopeClause: claimScopeClause({scope: 'claimed'}, ME)
 });
 const q = new URLSearchParams(out);
 assert.equal(q.get('or'), null);
 const and = q.get('and');
 assert.ok(and.startsWith('(or(or(payload->>stationId.ilike'), and);
 assert.ok(and.endsWith('or(assigned_l1.not.is.null,assigned_l2.not.is.null))'), and);
});

test('nothing to add leaves the query untouched', () => {
 assert.equal(applyClaimScope(base(), {}), base());
 assert.equal(applyClaimScope(searched(), {}), searched());
});

test('scope labels name the engineer when one is chosen', () => {
 const directory = claimantDirectory(roster);
 assert.equal(claimScopeLabel({scope: 'all'}, directory), 'All tickets');
 assert.equal(claimScopeLabel({scope: 'mine'}, directory), 'Claimed by me');
 assert.equal(claimScopeLabel({scope: 'unassigned'}, directory), 'Unassigned');
 assert.equal(claimScopeLabel({scope: 'engineer', engineerId: MERVIN}, directory), 'Claimed by Mervin Premacio');
 assert.equal(claimScopeLabel({scope: 'engineer', engineerId: ME}, []), 'Claimed by engineer');
});
