import {filterOrderIntakeRows} from './order-intake-read-state.js';

// Existing Dashboard totals, filters and editor suggestions use these fields.
// Narrative notes, source locators and document references are fetched only when needed.
const overviewColumns = [
  'id', 'workspace_id', 'record_kind', 'revision', 'source_key', 'archived',
  'date_received', 'fiscal_year', 'status', 'currency', 'po_amount',
  'procurement_expenses', 'gross_profit', 'company', 'industry', 'po_number',
  'account_manager', 'buyer_in_charge', 'end_user_in_charge', 'client_name',
  'historical_client_name',
];
const ordering = 'date_received.desc.nullslast,id.desc,record_kind.asc';
const recentLimit = 10;
const summaryLimit = 1000;
const supported = new Set(['year', 'company', 'sort']);

export function canReadOrderIntakeOverview(route) {
  if (route?.section !== 'dashboard' || route.recordId) return false;
  const filters = route.filters ?? {};
  return Object.entries(filters).every(([key, value]) => !value || supported.has(key)) &&
    (!filters.sort || filters.sort === 'received-desc') &&
    (!filters.year || String(Number(filters.year)) === filters.year);
}

function registryParams(workspaceId, limit, offset = 0) {
  return new URLSearchParams({
    workspace_id: 'eq.' + workspaceId, order: ordering, limit: String(limit),
    offset: String(offset), or: '(archived.eq.false,archived.is.null)',
  });
}

function validatePage(rows, limit) {
  if (!Array.isArray(rows) || rows.length > limit ||
      rows.some(row => row.archived === true)) {
    throw Error('Unexpected Order Intake overview page.');
  }
  return rows;
}

async function readOverviewRows(client, isCurrent) {
  const rows = [], ids = new Set();
  while (isCurrent()) {
    const query = registryParams(client.workspaceId, summaryLimit, rows.length);
    query.set('select', overviewColumns.join(','));
    const page = validatePage(await client.read(query), summaryLimit);
    if (!isCurrent()) return null;
    // A gateway may cap the requested range; only an empty page proves completion.
    if (!page.length) return rows;
    for (const row of page) {
      if (ids.has(row.id) || !overviewColumns.every(column => Object.hasOwn(row, column))) {
        throw Object.assign(Error('Order Intake overview changed during the read.'),{code:'OI_OVERVIEW_CHANGED'});
      }
      ids.add(row.id);
      rows.push(row);
    }
  }
  return null;
}

async function readRecentOrders(client, filters) {
  const query = registryParams(client.workspaceId, recentLimit);
  if (filters.year) query.set('fiscal_year', 'eq.' + filters.year);
  if (filters.company) query.set('company', 'in.(' + JSON.stringify(filters.company) + ')');
  return validatePage(await client.read(query), recentLimit);
}

/** Use the existing signed registry view and its exact order for both reads. */
export async function readOrderIntakeOverview(client, route, isCurrent = () => true) {
  if (!canReadOrderIntakeOverview(route)) throw Error('Unsupported Order Intake overview filters.');
  if (!isCurrent()) return null;
  const filters = route.filters ?? {};
  const [summary, recent] = await Promise.all([
    readOverviewRows(client, isCurrent), readRecentOrders(client, filters),
  ]);
  if (!isCurrent() || !summary) return null;
  const expected = filterOrderIntakeRows(summary, filters).slice(0, recentLimit);
  // The recent page is stored separately from the projection on the wire. Do
  // not show mixed results if a record or permission changed between the reads.
  if (expected.length !== recent.length || expected.some((row, index) =>
    overviewColumns.some(column => row[column] !== recent[index][column]))) {
    throw Object.assign(Error('Order Intake overview changed during the read.'),{code:'OI_OVERVIEW_CHANGED'});
  }
  const fullById = new Map(recent.map(row => [row.id, row]));
  return summary.map(row => fullById.get(row.id) ?? row);
}
