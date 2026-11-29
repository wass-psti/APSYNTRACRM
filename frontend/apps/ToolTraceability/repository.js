// Existing signed RPCs only. The foundation exposes read operations; live mutations
// remain deferred until reservation contention and signed acceptance are verified.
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

export function createToolTraceabilityRepository({ auth, api, workspaceId }) {
  const userId = auth?.userId;
  if (!auth?.isSignedIn || !userId || !workspaceId || typeof api?.rpc !== 'function') {
    throw new Error('Tool Traceability requires an active signed workspace');
  }
  function verifySession() {
    if (!auth.isSignedIn || auth.userId !== userId) throw new Error('Tool Traceability session changed');
  }
  async function call(name, args = {}) {
    verifySession();
    const result = await api.rpc(PREFIX + name, { ...args, p_workspace_id: workspaceId });
    verifySession();
    return result;
  }
  return {
    mode: 'signed-read',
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
      return { tools, requests, personnel: personnel.items, myRequests };
    }
  };
}
