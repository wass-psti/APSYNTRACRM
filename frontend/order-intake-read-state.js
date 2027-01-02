import {createAmountFilter,sortOrderRows} from './order-intake-search.js';

export function shouldRenderOrderIntakeReadChange(snapshot) {
  return snapshot?.refreshing !== true;
}
/** Shared read state; bounded pages and stale-response protection. */
export function createOrderIntakeReadState({ clientFor, isCurrent, onChange, completeRead }) {
  let generation = 0;
  let snapshot = null;
  let completeRun = null;
  const emit = next => { snapshot = next; onChange(); };
  const current = (scope, run) => generation === run && isCurrent(scope);
  const same = scope => snapshot?.scope === scope;
  async function load(scope, { more = false, refresh = false, complete = false } = {}) {
    if (!isCurrent(scope)) return;
    if (complete && !refresh && completeRun?.scope === scope && completeRun.run === generation) return completeRun.promise;
    if (same(scope) && !refresh && !more && (!complete || (!snapshot.hasMore && !snapshot.error && !snapshot.busy))) return;
    if (more && (!same(scope) || snapshot.busy || !snapshot.hasMore)) return;
    const previous = same(scope) ? snapshot : null;
    const run = ++generation;
    const rows = more ? previous.rows.slice() : [];
    emit({ scope, rows: previous?.rows || [], busy: true, refreshing: refresh && Boolean(previous?.rows?.length), hasMore: previous?.hasMore ?? true, error: '' });
    const fetchPages = async () => {
      try {
        if (!current(scope, run)) return;
        const client = clientFor(scope);
        if (complete && completeRead) {
          try {
            const projected = await completeRead(client, () => current(scope, run));
            if (current(scope, run) && projected) {
              emit({ scope, rows: projected, busy: false, refreshing: false, hasMore: false, error: '', overview: true });
            }
            return;
          } catch (error) {
            if (!current(scope, run)) return;
            // Both overview reads use the same signed registry. If a concurrent
            // edit changes their results, recover through the established reader.
            if (error?.code !== 'OI_OVERVIEW_CHANGED') throw error;
          }
        }
        const seen = new Set(rows.map(row => row.id));
        let hasMore;
        do {
          const page = await client.list({ offset: rows.length, limit: 100 });
          if (!current(scope, run)) return;
          if (page.hasMore && !page.items.length) throw new Error('Incomplete order page. Refresh to reconcile.');
          for (const row of page.items) {
            if (seen.has(row.id)) throw new Error('Orders changed while paging. Refresh to reconcile.');
            seen.add(row.id);
            rows.push(row);
          }
          hasMore = page.hasMore;
        } while (complete && hasMore);
        emit({ scope, rows, busy: false, refreshing: false, hasMore, error: '' });
      } catch (error) {
        const accessDenied = [401, 403].includes(Number(error?.status)) || error?.code === '42501';
        if (current(scope, run)) emit({ scope, rows: accessDenied ? [] : previous?.rows || [], busy: false, refreshing: false,
          hasMore: accessDenied ? false : previous?.hasMore ?? true, error: error?.message || 'Order retrieval failed' });
      } finally {
        if (completeRun?.run === run) completeRun = null;
      }
    };
    const promise = Promise.resolve().then(fetchPages);
    if (complete) completeRun = { scope, run, promise };
    return promise;
  }
  return {
    open: (scope, complete = false) => load(scope, { complete }),
    refresh: (scope, complete = false) => load(scope, { refresh: true, complete }),
    more: scope => load(scope, { more: true }),
    read: scope => same(scope) ? snapshot : null,
    clear() { generation++; snapshot = null; completeRun = null; }
  };
}

function matchesSearchWords(row, words) {
  if (!words.length) return true;
  const fields = [row.po_number, row.client_name, row.account_manager, row.company, row.industry,
    row.historical_client_name, row.source_key, row.confirmation_reference, row.po_file_reference, row.notes]
    .map(value => String(value ?? '').toLowerCase());
  return words.every(word => fields.some(value => value.includes(word)));
}

export function filterOrderIntakeRows(rows, filters = {}) {
  const words = String(filters.q || '').toLowerCase().split(/\s+/).filter(Boolean);
  const statuses = filters.status ? new Set(String(filters.status).split(',')) : null;
  const matchesAmount = createAmountFilter(filters);
  return sortOrderRows(rows.filter(row =>
      (!filters.kind || row.record_kind===filters.kind) && (!filters.manager || row.account_manager===filters.manager) &&
      (!filters.year || String(row.fiscal_year) === filters.year) &&
      (!statuses || row.status === filters.status || statuses.has(row.status)) &&
      (!filters.company || row.company === filters.company) &&
      (!filters.industry || row.industry === filters.industry) &&
      (!filters.currency || (filters.currency==='Unknown currency' ? row.record_kind==='legacy'&&!row.currency : row.currency === filters.currency)) &&
      (!filters.from || (row.date_received && row.date_received >= filters.from)) &&
      (!filters.to || (row.date_received && row.date_received <= filters.to)) &&
      matchesAmount(row) && matchesSearchWords(row, words)
  ),filters.sort);
}
