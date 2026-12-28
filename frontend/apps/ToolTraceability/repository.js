import {QUIET_LIMITS,quietSnapshotFits,completeQuietPage,validateSelfPolicy} from './quiet-refresh.js?v=cp-global-refresh-02g';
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
    async access() {
      const access = await call('bootstrap');
      return { role: access?.role ?? null, capabilities: Array.isArray(access?.capabilities) ? access.capabilities : [], rolePolicy: access?.rolePolicy ?? null };
    },
    async savePersonnel(fields, existing = null) {
      const name = String(fields.name ?? '').trim();
      const team = String(fields.team ?? '').trim();
      if (name.length < 2 || name.length > 160 || team.length < 2 || team.length > 100 ||
          !['Team Leader','Team Member'].includes(fields.role)) throw new Error('Enter a valid name, roster role and team.');
      if (existing && (!existing.id || !Number.isSafeInteger(existing.version) || existing.version < 1)) throw new Error('Refresh personnel before editing.');
      const row = await call('personnel_manage_v2', {
        p_person_id: existing?.id ?? null, p_name: name, p_person_role: fields.role, p_team: team,
        p_active: existing?.active ?? true, p_expected_version: existing?.version ?? null
      }, { requestKind: 'mutation', retryUnauthorized: false });
      if (!row?.id || (existing && row.id !== existing.id) || row.name !== name || row.role !== fields.role || row.team !== team || row.active !== (existing?.active ?? true)) throw new Error('Personnel save unconfirmed. Refresh before retrying.');
      return row;
    },
    async createCatalog(fields) {
      const name = String(fields.name ?? '').trim();
      const itemType = fields.itemType;
      const category = fields.category || '';
      if (!name || name.length > 300 || !['Tool','Equipment'].includes(itemType) ||
          !['','Power Tool','Hand Tool','Measurement','Safety','Heavy Equipment'].includes(category)) throw new Error('Enter a valid catalog name, type and optional category.');
      const row = await call('create_tool', { p_fields: { name, itemType, category, availability: 'Available' } },
        { requestKind: 'mutation', retryUnauthorized: false });
      if (!row?.id || row.name !== name || row.itemType !== itemType || (row.category ?? '') !== category || row.availability !== 'Available') throw new Error('Catalog save unconfirmed. Refresh before retrying.');
      return row;
    },
    async rolePolicy(role) {
      const row = await call('role_policy_get_v1', { p_role: role });
      if (row?.role !== role || !Number.isSafeInteger(row.version) || !row.sections || !row.actions || !row.actionLimits) throw new Error('Invalid role policy');
      return row;
    },
    async saveRolePolicy(policy) {
      const row = await call('role_policy_save_v1', { p_role: policy.role, p_sections: policy.sections,
        p_actions: policy.actions, p_expected_version: policy.version }, { requestKind: 'mutation', retryUnauthorized: false });
      if (row?.role !== policy.role || row.version !== policy.version + 1 ||
          Object.keys(policy.sections).some(k => row.sections?.[k] !== policy.sections[k]) ||
          Object.keys(policy.actions).some(k => row.actions?.[k] !== policy.actions[k])) throw new Error('Role policy save unconfirmed. Refresh before retrying.');
      return row;
    },
    async rolePage(search = '', offset = 0) {
      const page = requirePage(await call('roles_page_v2', { p_search: search.trim(), p_offset: offset, p_limit: 20 }));
      return page;
    },
    async saveRole(member, role) {
      if (!member?.user_id || !['ADMIN','LOGISTICS','USER'].includes(role)) throw new Error('Select a valid module role.');
      if (member.protected_bootstrap) throw new Error('Protected bootstrap administrator.');
      if (typeof member.enabled !== 'boolean' || (member.role ? !member.updated_at : member.enabled || member.updated_at)) throw new Error('Refresh the authoritative membership before assigning a role.');
      const row = await call('roles_update_v2', { p_user_id: member.user_id, p_role: role,
        p_enabled: member.enabled, p_expected_updated_at: member.updated_at ?? null },
        { requestKind: 'mutation', retryUnauthorized: false });
      if (row?.user_id !== member.user_id || row.role !== role || row.enabled !== member.enabled) throw new Error('Role assignment unconfirmed. Refresh before retrying.');
      return row;
    },
    async detail(id) {
      const request = await call('get_item', { p_board: 'requests', p_item_id: id, p_include_updates: true });
      if (request?.id !== id) throw new Error('Request detail identity mismatch.');
      const access = await call('bootstrap');
      const attachments = await readAll((name, args) => {
        const { p_cursor, ...rest } = args;
        return call(name, { ...rest, p_offset: Number(p_cursor ?? 0) });
      }, 'attachment_page_v2', { p_request_id: id }, 50);
      const capabilities = Array.isArray(access?.capabilities) ? access.capabilities : [];
      const own = request.loggedBy?.some(person => person.id === userId);
      return { request, attachments, capabilities, own, rolePolicy: access?.rolePolicy ?? null };
    },
    async transition(request, operation, reason = '') {
      if (!request?.id || !Number.isSafeInteger(request.version) || request.version < 1) throw new Error('Refresh the request before changing its status.');
      const args = { p_request_id: request.id, p_expected_version: request.version };
      const names = { approve: 'approve_request', reject: 'reject_request', return: 'return_request', resubmit: 'resubmit_request' };
      if (!Object.hasOwn(names, operation)) throw new Error('Unsupported request action.');
      if (operation === 'reject') args.p_reason = reason || null;
      if (operation === 'return') args.p_full_return = true;
      const receipt = await call(names[operation], args, { requestKind: 'mutation', retryUnauthorized: false });
      if (receipt?.id !== request.id) throw new Error('Action receipt unconfirmed. Refresh before retrying.');
      return receipt;
    },
    async inspectionAccess() {
      const access = await call('bootstrap');
      return Array.isArray(access?.capabilities) && access.capabilities.includes('manage_tools');
    },
    async releaseInspection(tool) {
      if (tool?.availability !== 'Returned' || !tool.id || !Number.isSafeInteger(tool.version) || tool.version < 1) throw new Error('Refresh the returned tool before release.');
      const receipt = await call('release_inspected_v1', { p_tool_id: tool.id, p_expected_tool_version: tool.version },
        { requestKind: 'mutation', retryUnauthorized: false });
      if (receipt?.id !== tool.id || receipt.availability !== 'Available') throw new Error('Inspection release unconfirmed. Refresh before retrying.');
      return receipt;
    },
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
    // Never call bootstrap or ordinary load here: both can mutate recovery state.
    async readQuiet(snapshot, previousPolicy, canApply = () => true) {
      const valid=()=>canApply()&&!submitting&&!pendingId();
      if(!valid()||!previousPolicy||!quietSnapshotFits(snapshot))return null;
      const policy=validateSelfPolicy(await call('role_policy_get_v1',{p_role:null},{requestKind:'read'}),previousPolicy);
      if(!valid())return null;
      if(policy.role!==previousPolicy.role)return {roleChanged:true};
      const next={};
      for(const [key,name] of [['tools','list_tools'],['requests','list_requests'],['myRequests','list_my_requests_v1'],['personnel','personnel_list_v2']]){
        if(!valid())return null;
        const limit=QUIET_LIMITS[key];
        const args=key==='personnel'?{p_include_inactive:false}:{p_limit:limit,p_cursor:null};
        let page;
        try{page=await call(name,args);}catch(error){if(key==='personnel'&&error?.code==='54000')return {capacityExceeded:true};throw error;}
        if(!valid())return null;
        const items=completeQuietPage(page,limit);
        if(items===null)return {capacityExceeded:true};
        next[key]=items;
      }
      return {snapshot:next,policy};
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
