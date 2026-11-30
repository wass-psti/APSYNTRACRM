// Existing signed native RPCs; reservation migration 20261129124430 is applied.
const PREFIX = 'tool_traceability_';

function requirePage(payload) {
  if (!payload || !Array.isArray(payload.items) || !Number.isSafeInteger(payload.total) || payload.total < 0) {
    throw new Error('Invalid Tool Traceability page');
  }
  return payload;
}

async function readAll(call, name, args, pageSize = 200) {
  const items = [];
  const ids = new Set();
  const cursors = new Set();
  let cursor = null;
  let total = null;
  do {
    const page = requirePage(await call(name, { ...args, p_limit: pageSize, p_cursor: cursor }));
    if (total === null) total = page.total;
    if (page.total !== total) throw new Error('Tool Traceability records changed; refresh and retry');
    for (const item of page.items) {
      if (typeof item?.id !== 'string' || !item.id || ids.has(item.id)) {
        throw new Error('Tool Traceability page contains a missing or repeated identifier');
      }
      ids.add(item.id);
      items.push(item);
    }
    cursor = page.cursor ?? null;
    if (cursor !== null) {
      if (typeof cursor !== 'string' || !/^\d+$/.test(cursor) || cursors.has(cursor) || !page.items.length) {
        throw new Error('Invalid Tool Traceability cursor');
      }
      cursors.add(cursor);
    }
  } while (cursor !== null);
  if (items.length !== total) throw new Error('Incomplete Tool Traceability snapshot');
  return items;
}

function browserStorage() {
  try { return globalThis.localStorage ?? null; } catch { return null; }
}

function definiteRejection(error) {
  return !error?.mayHaveCommitted &&
    ([401, 403].includes(error?.status) ||
      (error?.status >= 400 && error.status < 500 &&
       ['PT409','40001','40P01','42501','22023','23505','23514','P0002'].includes(error.code)));
}

export function createToolTraceabilityRepository({ auth, api, workspaceId, storage = browserStorage(), createId = () => globalThis.crypto.randomUUID() }) {
  const userId = auth?.userId;
  if (!auth?.isSignedIn || !userId || !workspaceId || typeof api?.rpc !== 'function') {
    throw new Error('Tool Traceability requires an active signed workspace');
  }
  function verifySession() {
    if (!auth.isSignedIn || auth.userId !== userId) throw new Error('Tool Traceability session changed');
  }
  async function call(name, args = {}, options = {}) {
    verifySession();
    const result = await api.rpc(PREFIX + name, { ...args, p_workspace_id: workspaceId }, options);
    verifySession();
    return result;
  }
  const key = 'tool-traceability:pending:' + workspaceId + ':' + userId;
  let pending = null;
  let submitting = false;
  function pendingId() {
    try { return storage?.getItem(key) || pending; } catch { return pending; }
  }
  function setPending(id) {
    pending = id;
    try { if (id) storage?.setItem(key, id); else storage?.removeItem(key); } catch { /* in-memory recovery remains available */ }
  }
  function validReceipt(row, id) {
    return row?.clientSubmissionId === id && typeof row.id === 'string' && row.id &&
      typeof row.reference === 'string' && row.reference && row.loggedBy?.[0]?.id === userId;
  }
  return {
    mode: 'signed',
    pendingSubmission: pendingId,
    async submit(fields) {
      verifySession();
      if (submitting || pendingId()) throw new Error('An earlier submission is unconfirmed. Refresh My Requests before submitting again.');
      const id = createId();
      submitting = true;
      setPending(id);
      try {
        const row = await call('create_request_with_team_v2', { p_fields: { ...fields, clientSubmissionId: id } },
          { requestKind: 'mutation', retryUnauthorized: false });
        if (!validReceipt(row, id)) throw new Error('The server receipt could not be verified.');
        setPending(null);
        return row;
      } catch (error) {
        if (definiteRejection(error)) {
          setPending(null);
          throw error;
        }
        const uncertain = new Error('Submission result is unconfirmed. Refresh My Requests to check whether it was saved. Do not submit again until verified.');
        uncertain.mayHaveCommitted = true;
        throw uncertain;
      } finally { submitting = false; }
    },
    async load() {
      const [tools, requests, roster, myRequests] = await Promise.all([
        readAll(call, 'list_tools', {}),
        readAll(call, 'list_requests', {}),
        call('personnel_list_v2', { p_include_inactive: false }),
        readAll(call, 'list_my_requests_v1', {}, 50)
      ]);
      const personnel = requirePage(roster);
      if (personnel.items.length !== personnel.total) throw new Error('Incomplete personnel directory');
      verifySession();
      const id = pendingId();
      const recoveredRequest = id && !submitting ? myRequests.find(row => validReceipt(row, id)) : null;
      if (recoveredRequest) setPending(null);
      return { tools, requests, personnel: personnel.items, myRequests, recoveredRequest, pendingSubmission: pendingId() };
    }
  };
}
