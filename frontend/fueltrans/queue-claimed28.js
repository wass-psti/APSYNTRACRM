// CP-FT-QUEUE-CLAIMED-28: claim scope inside Ticket Queue.
//
// Replaces the separate "My Claimed Tickets" page. Ticket Queue gains a claim
// scope (anyone / mine / a named engineer / unassigned) and the search box also
// matches engineer names, so typing a name narrows the queue to the tickets that
// engineer holds.
//
// assigned_l1 / assigned_l2 hold user IDs, never names. Names are resolved
// against the Role Configuration roster (public.fueltrans_role_roster_v1) in the
// browser and sent as IDs, so the filter is exact and no name is denormalized
// onto the ticket row. Supabase RLS stays authoritative for what is visible.
import {CLAIMING_ROLES} from './queue-view26.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const CLAIM_SCOPES = Object.freeze(['all', 'mine', 'claimed', 'unassigned', 'engineer']);

export function defaultClaimScope() {
 return Object.freeze({scope: 'all', engineerId: ''});
}

export function normalizeClaimScope(raw, {userId = ''} = {}) {
 const scope = CLAIM_SCOPES.includes(raw?.scope) ? raw.scope : 'all';
 const engineerId = String(raw?.engineerId || '');
 if (scope === 'engineer' && !UUID.test(engineerId)) throw Error('Choose an engineer to filter by.');
 if (scope === 'mine' && !UUID.test(String(userId))) throw Error('Verified user required.');
 return Object.freeze({scope, engineerId: scope === 'engineer' ? engineerId : ''});
}

/**
 * Engineers who can hold a ticket: the claiming roles, enabled, from the roster
 * already loaded for Role Configuration and Shift Handover.
 */
export function claimantDirectory(roster) {
 const members = Array.isArray(roster?.members) ? roster.members : [];
 const out = [];
 for (const m of members) {
  if (!m?.enabled || !CLAIMING_ROLES.includes(m.role) || !UUID.test(String(m.userId || ''))) continue;
  out.push(Object.freeze({
   userId: m.userId,
   name: String(m.name || '').trim() || String(m.email || 'Workspace member'),
   email: String(m.email || ''),
   role: m.role
  }));
 }
 out.sort((a, b) => a.name.localeCompare(b.name));
 return Object.freeze(out);
}

/**
 * Engineers whose name or email contains the search term. Used to widen a free
 * text search to the tickets those people hold.
 */
export function matchClaimants(directory, search) {
 const q = String(search || '').trim().toLowerCase();
 if (q.length < 2) return Object.freeze([]);
 const list = (Array.isArray(directory) ? directory : [])
  .filter(e => e.name.toLowerCase().includes(q) || (e.email && e.email.toLowerCase().includes(q)));
 return Object.freeze(list);
}

const idList = ids => `(${ids.join(',')})`;

/** The PostgREST clause for one claim scope, or null when the scope adds nothing. */
export function claimScopeClause({scope, engineerId}, userId) {
 if (scope === 'all') return null;
 if (scope === 'unassigned') return 'and(assigned_l1.is.null,assigned_l2.is.null)';
 if (scope === 'claimed') return 'or(assigned_l1.not.is.null,assigned_l2.not.is.null)';
 const id = scope === 'mine' ? String(userId || '') : engineerId;
 if (!UUID.test(id)) throw Error('Verified user required.');
 return `or(assigned_l1.eq.${id},assigned_l2.eq.${id})`;
}

/** Clause widening a text search to tickets held by the matched engineers. */
export function assigneeSearchClause(ids) {
 const clean = (Array.isArray(ids) ? ids : []).filter(id => UUID.test(String(id)));
 if (!clean.length) return null;
 return `or(assigned_l1.in.${idList(clean)},assigned_l2.in.${idList(clean)})`;
}

/**
 * Merge clauses into a query that may already carry a text-search `or`.
 *
 * PostgREST cannot hold two `or` parameters, so an existing `or` becomes a term
 * of a single `and`. `searchClause` is OR-ed with the text search (a name match
 * widens the result); `scopeClause` is AND-ed (a scope always narrows it).
 */
export function applyClaimScope(query, {scopeClause = null, searchClause = null} = {}) {
 if (!scopeClause && !searchClause) return query;
 const q = new URLSearchParams(query);
 const existing = q.get('or');
 let searchTerm = existing ? `or${existing}` : null;
 if (searchClause) searchTerm = searchTerm ? `or(${searchTerm},${searchClause})` : searchClause;
 const terms = [searchTerm, scopeClause].filter(Boolean);
 if (!terms.length) return q.toString();
 q.delete('or');
 q.delete('and');
 if (terms.length === 1 && terms[0].startsWith('or(')) q.set('or', terms[0].slice(2));
 else q.set('and', `(${terms.join(',')})`);
 return q.toString();
}

/** Label for the active scope, for the queue heading. */
export function claimScopeLabel({scope, engineerId}, directory) {
 if (scope === 'mine') return 'Claimed by me';
 if (scope === 'claimed') return 'Claimed';
 if (scope === 'unassigned') return 'Unassigned';
 if (scope === 'engineer') {
  const match = (Array.isArray(directory) ? directory : []).find(e => e.userId === engineerId);
  return match ? `Claimed by ${match.name}` : 'Claimed by engineer';
 }
 return 'All tickets';
}
