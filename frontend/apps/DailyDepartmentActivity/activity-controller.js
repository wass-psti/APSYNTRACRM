import {saveActivity, saveCategory, deleteActivity, filterActivities, statuses, validDate, saveDepartment, savePerson} from './activity-model.js';
import {readActivityDraft, writeActivityDraft, clearActivityDraft} from './activity-drafts.js';

function uniqueRows(rows, name) {
  if (!Array.isArray(rows) || rows.some(row => !row || typeof row.id !== 'string' || !row.id) ||
      new Set(rows.map(row => row.id)).size !== rows.length) throw new Error('Invalid DDA ' + name);
}

export function validateSnapshot(value, workspaceId) {
  if (!value || value.workspaceId !== workspaceId || !Number.isSafeInteger(value.revision) || value.revision < 0) {
    throw new Error('Invalid DDA workspace snapshot');
  }
  const {directory, categories, records} = value;
  uniqueRows(directory?.departments, 'departments');
  uniqueRows(directory?.people, 'personnel');
  if(directory.unassigned!==undefined)uniqueRows(directory.unassigned,'unassigned personnel');
  uniqueRows(categories, 'categories');
  uniqueRows(records, 'records');
  const departmentIds = new Set(directory.departments.map(row => row.id));
  const personIds = new Set(directory.people.map(row => row.id));
  const categoryIds = new Set(categories.map(row => row.id));
  if (directory.departments.some(row => typeof row.name !== 'string' || (row.parentId!=null && (!departmentIds.has(row.parentId)||row.parentId===row.id||directory.departments.some(parent=>parent.id===row.parentId&&parent.parentId)))) ||
      (directory.unassigned||[]).some(row=>typeof row.name!=='string'||personIds.has(row.id)) ||
      directory.people.some(row => typeof row.name !== 'string' || !departmentIds.has(row.departmentId)) ||
      categories.some(row => typeof row.name !== 'string' || !row.name.trim()) ||
      records.some(row => !personIds.has(row.personId) || !departmentIds.has(row.departmentId) ||
        (row.ownerId != null && !personIds.has(row.ownerId)) ||
        ((value.multiTaskOwnersEnabled || row.ownerIds !== undefined) &&
          (!Array.isArray(row.ownerIds) || new Set(row.ownerIds).size !== row.ownerIds.length ||
           row.ownerIds.some(id=>!personIds.has(id)) || (row.ownerIds[0] ?? null) !== (row.ownerId ?? null))) || (row.dueDate != null && !validDate(row.dueDate)) ||
        !validDate(row.date) || !statuses.includes(row.status) || typeof row.title !== 'string' ||
        typeof row.details !== 'string' || (row.categoryId != null && !categoryIds.has(row.categoryId)))) {
    throw new Error('Invalid DDA snapshot relationships');
  }
  return structuredClone(value);
}

// Transport contract: load(workspaceId) and mutate(command) return an authoritative
// snapshot. Mutation must atomically compare expectedRevision and acknowledge the
// requested change. Neither implementation nor credentials are supplied here.
export function createActivityController({repository, workspaceId, userId, draftStorage, makeId = () => crypto.randomUUID()}) {
  if (!workspaceId || !userId || typeof repository?.load !== 'function' || typeof repository?.mutate !== 'function') {
    throw new Error('DDA requires a workspace, signed account and activity repository');
  }
  let snapshot = null;
  let busy = false;
  let disposed = false;
  let requiresReload = false;
  let quietPending=false,quietBlocked=false,quietDigest=null,operationRevision=0;
  const clearQuiet=()=>{quietBlocked=false;quietDigest=null;};
  function sameValue(a,b) {
    if(a===b)return true;
    if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
    const keys=Object.keys(a);
    return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&sameValue(a[k],b[k]));
  }
  const presentation=value=>({
    workspaceId:value.workspaceId,revision:value.revision,directory:value.directory,categories:value.categories,records:value.records,
    taskManagementEnabled:value.taskManagementEnabled,multiTaskOwnersEnabled:value.multiTaskOwnersEnabled,
    organizationalReferenceReady:value.organizationalReferenceReady
  });

  function checkActive() {
    if (disposed) throw new Error('DDA controller disposed');
  }

  async function run(work) {
    checkActive();
    if (busy) throw new Error('DDA operation already in progress');
    busy = true;
    operationRevision++;
    try { return await work(); }
    finally { busy = false; }
  }

  function current() {
    checkActive();
    if (!snapshot) throw new Error('Load DDA before editing');
    return snapshot;
  }

  function scope(input) {
    return {workspaceId, userId, personId:input.personId, date:input.date, activityId:input.activityId || ''};
  }

  async function load() {
    return run(async () => {
      const next = validateSnapshot(await repository.load(workspaceId), workspaceId);
      checkActive();
      if (snapshot && next.revision < snapshot.revision) throw new Error('Stale DDA snapshot');
      snapshot = next;
      requiresReload = false;clearQuiet();
      return structuredClone(snapshot);
    });
  }

  async function commit(action, record, verify, draftScope) {
    if (requiresReload) throw new Error('Reload DDA before retrying an uncertain change');
    const previous = current();
    let next;
    try {
      next = validateSnapshot(await repository.mutate({
        workspaceId, expectedRevision:previous.revision, requestId:makeId(), action, record
      }, {draftScope}), workspaceId);
      checkActive();
      if (next.revision <= previous.revision || !verify(next)) throw new Error('DDA change was not acknowledged');
    } catch (error) {
      requiresReload = true;
      throw error;
    }
    snapshot = next;clearQuiet();
    let draftWarning = next.draftWarning || null;
    if (draftScope && draftStorage && !repository.managesDraftRecovery) {
      try { clearActivityDraft(draftStorage, draftScope); }
      catch { draftWarning = 'Saved on server; local draft could not be cleared.'; }
    }
    return {snapshot:structuredClone(snapshot), draftWarning};
  }

  function save(input, id = '') {
    return run(async () => {
      const {records, directory, categories} = current();
      const recordId = id || makeId();
      if (!current().taskManagementEnabled && (Object.hasOwn(input,'ownerId') || Object.hasOwn(input,'dueDate'))) throw new Error('Task metadata service is not yet available.');
      if (Object.hasOwn(input,'ownerIds') && !current().multiTaskOwnersEnabled) throw new Error('Multiple task owners are not yet available.');
      const taskInput = current().multiTaskOwnersEnabled && !id && !Object.hasOwn(input,'ownerIds')
        ? {...input,ownerIds:input.ownerId ? [input.ownerId] : []} : input;
      const next = saveActivity(records, directory, categories, taskInput, id, () => recordId);
      const record = next.find(item => item.id === recordId);
      return commit('save-activity', record, value => value.records.some(item =>
        Object.keys(record).every(key => key === 'ownerIds' ? JSON.stringify(item[key]) === JSON.stringify(record[key]) : (item[key] ?? null) === (record[key] ?? null))
      ), scope({...input, activityId:id}));
    });
  }

  function remove(id) {
    return run(async () => {
      deleteActivity(current().records, id);
      return commit('delete-activity', {id}, value => !value.records.some(item => item.id === id));
    });
  }

  function saveActivityCategory(input, id = '') {
    return run(async () => {
      const categoryId = id || makeId();
      const category = saveCategory(current().categories, input, id, () => categoryId).find(item => item.id === categoryId);
      return commit('save-category', category, value => value.categories.some(item => item.id === category.id && item.name === category.name));
    });
  }

  function changeDepartment(input,id='') {
    return run(async()=>{
      const record=saveDepartment(current().directory,input,id,makeId);
      return commit('save-department',record,value=>value.directory.departments.some(row=>row.id===record.id&&row.name===record.name&&(row.parentId??null)===record.parentId&&(row.short??'')===record.short));
    });
  }

  function changePerson(input) {
    return run(async()=>{
      const record=savePerson(current().directory,input);
      return commit('save-person',record,value=>value.directory.people.some(row=>row.id===record.id&&row.name===record.name&&row.departmentId===record.departmentId&&(row.employeeId??'')===record.employeeId&&(row.position??'')===record.position&&(row.company??'')===record.company&&Boolean(row.isHead)===record.isHead)&&(!record.isHead||value.directory.people.filter(row=>row.departmentId===record.departmentId&&row.isHead).length===1));
    });
  }

  async function refreshQuiet(canApply=()=>true,onResult=value=>value) {
    if(disposed||busy||quietPending||quietBlocked||requiresReload||!snapshot||typeof repository.readQuiet!=='function'||!canApply())return null;
    const previous=snapshot,operation=operationRevision;
    const current=()=>!disposed&&!busy&&!requiresReload&&operation===operationRevision&&snapshot===previous&&canApply();
    quietPending=true;
    try{
      const receipt=await repository.readQuiet(workspaceId,previous.revision,quietDigest);
      if(!current()||!receipt)return null;
      if(receipt.state==='manual'){
        quietBlocked=true;
        return onResult({state:'manual'});
      }
      if(receipt.state==='unchanged')return null;
      const next=validateSnapshot(receipt.snapshot,workspaceId);
      if(next.revision<previous.revision)throw Error('Stale DDA refresh snapshot');
      quietDigest=receipt.directoryDigest;
      if(sameValue(presentation(previous),presentation(next)))return null;
      snapshot=next;
      return onResult({state:'changed',snapshot:structuredClone(next)});
    }catch(error){
      if(!current())return null;
      if([401,403].includes(error?.status)||['42501','28000'].includes(error?.code)){
        snapshot=null;quietBlocked=true;requiresReload=true;
        return onResult({state:'denied'});
      }
      throw error;
    }finally{quietPending=false;}
  }

  return {
    refreshQuiet,load, save, remove, saveCategory:saveActivityCategory,saveDepartment:changeDepartment,savePerson:changePerson,
    getSnapshot:() => structuredClone(current()),
    getRecords:filters => structuredClone(filterActivities(current().records, filters, current().directory.departments)),
    get busy() { return busy; },
    get requiresReload() { return requiresReload; },
    recoverDraft(input) { checkActive(); return draftStorage ? readActivityDraft(draftStorage, scope(input)) : null; },
    storeDraft(input, fields) { checkActive(); if (draftStorage) writeActivityDraft(draftStorage, scope(input), fields); },
    discardDraft(input) { checkActive(); if (draftStorage) clearActivityDraft(draftStorage, scope(input)); },
    dispose() { disposed = true; snapshot = null; }
  };
}
