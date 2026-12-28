import {decorateOrganizationalPeople} from '../../organization/department-directory.js';
import {explicitTaskOwnerIds} from './activity-model.js';
import {validateSnapshot} from './activity-controller.js';
import {readActivityDraft,clearActivityDraft} from './activity-drafts.js';

const actions = ['save-activity','delete-activity','save-category','save-department','save-person'];
const text = value => String(value ?? '').trim();

export function matchesActivityDraft(fields,record) {
  return ['title','details','status','categoryId','dueDate'].every(key=>text(fields?.[key])===text(record?.[key])) &&
    JSON.stringify([...explicitTaskOwnerIds(fields)].sort())===JSON.stringify([...explicitTaskOwnerIds(record)].sort());
}

// These RPC names are the proposed host contract. The SQL candidate remains
// internal; no public RPC is exposed by this module.
export function createActivityRepository({auth,api,workspaceId,storage,loadOrganization}) {
  const userId=auth?.userId;
  if (!auth?.isSignedIn || !userId || !workspaceId || typeof api?.rpc!=='function' || !storage) {
    throw new Error('DDA requires an active signed session and durable recovery storage');
  }
  const prefix='aps.dda.pending.v1:'+JSON.stringify([workspaceId,userId])+':';
  function checkSession() {
    if(!auth.isSignedIn||auth.userId!==userId)throw new Error('DDA session changed');
  }
  async function rpc(name,args,options) {
    checkSession();
    const result=await api.rpc(name,args,options);
    checkSession();
    return result;
  }
  function validateCommand(command) {
    if(!command || command.workspaceId!==workspaceId || typeof command.requestId!=='string' || !command.requestId ||
        !Number.isSafeInteger(command.expectedRevision)||command.expectedRevision<0||!actions.includes(command.action)||
        !command.record||typeof command.record.id!=='string'||!command.record.id)throw new Error('Invalid DDA pending command');
    return command;
  }
  function journalEntries() {
    const keys=[];
    for(let i=0;i<storage.length;i++){const key=storage.key(i);if(key?.startsWith(prefix))keys.push(key);}
    return keys.sort().map(key=>{
      const raw=storage.getItem(key);
      if(raw===null)return null;
      const entry=JSON.parse(raw);
      validateCommand(entry.command);
      if(key!==prefix+entry.command.requestId)throw new Error('Invalid DDA recovery key');
      if(entry.draftScope&&(entry.draftScope.workspaceId!==workspaceId||entry.draftScope.userId!==userId))throw new Error('Invalid DDA recovery scope');
      return {key,entry};
    }).filter(Boolean);
  }
  async function settle(key,entry) {
    const {command,draftScope}=entry;
    const result=validateSnapshot(await rpc('dda_submit_v1',{
      p_workspace_id:workspaceId,p_request_id:command.requestId,p_expected_revision:command.expectedRevision,
      p_action:command.action,p_record:command.record
    }),workspaceId);
    const accepted=result.acknowledgedRequestId===command.requestId&&
      result.acknowledgedRevision===command.expectedRevision+1&&result.revision>=result.acknowledgedRevision&&
      result.rejectedRequestId==null;
    const rejected=result.rejectedRequestId===command.requestId&&typeof result.rejectionReason==='string'&&
      Boolean(result.rejectionReason)&&result.acknowledgedRequestId==null&&result.revision>=command.expectedRevision;
    if(!accepted&&!rejected)throw new Error('DDA server did not confirm the pending request');
    let warning=null;
    try {
      if(accepted&&draftScope) {
        const draft=readActivityDraft(storage,draftScope);
        // A newer draft must survive acknowledgement of the earlier submission.
        if(draft&&matchesActivityDraft(draft,command.record))clearActivityDraft(storage,draftScope);
      }
      storage.removeItem(key);
    } catch {
      warning='Server outcome confirmed; local recovery cleanup is pending. Refresh before another change.';
    }
    return {snapshot:result,recovery:{outcome:accepted?'committed':'rejected',scope:draftScope??null,
      record:command.record,action:command.action,reason:rejected?result.rejectionReason:null,warning}};
  }
  let organizationReference=null;
  function decorate(snapshot,reference){
    if(!loadOrganization||!Array.isArray(snapshot.directory.unassigned))return snapshot;
    const scope={actorId:userId,workspaceId,idKey:'id'};
    return {...snapshot,organizationalReferenceReady:!!reference,directory:{...snapshot.directory,
      people:decorateOrganizationalPeople(snapshot.directory.people,reference,scope),
      unassigned:decorateOrganizationalPeople(snapshot.directory.unassigned,reference,scope)}};
  }
  async function withOrganization(snapshot){
    // Only the existing management projection contains unassigned personnel.
    // Never add people or alter reporting department IDs on an activity.
    if(!loadOrganization||!Array.isArray(snapshot.directory.unassigned))return snapshot;
    let reference=null;
    try{reference=await loadOrganization();}catch{/* optional signed reference */}
    checkSession();
    organizationReference=reference;
    return decorate(snapshot,reference);
  }
  // This path is read-only. Foreground load() deliberately settles journals;
  // scheduled refresh must not dispatch or clean up any pending command.
  function journalFree(){
    try{return journalEntries().length===0;}catch{return false;}
  }
  return {
    managesDraftRecovery:true,
    async load(id) {
      checkSession();
      if(id!==workspaceId)throw new Error('DDA workspace changed');
      const recoveries=[];
      let snapshot;
      for(const {key,entry} of journalEntries()){
        const settled=await settle(key,entry);
        snapshot=settled.snapshot;
        recoveries.push(settled.recovery);
      }
      if(!snapshot)snapshot=validateSnapshot(await rpc('dda_snapshot_v1',{p_workspace_id:workspaceId}),workspaceId);
      return {...await withOrganization(snapshot),recoveries};
    },
    async readQuiet(id,revision,directoryDigest) {
      checkSession();
      if(id!==workspaceId||!journalFree())return null;
      const receipt=await rpc('dda_refresh_v1',{p_workspace_id:workspaceId,p_known_revision:revision,p_known_directory_digest:directoryDigest},{requestKind:'read'});
      if(!journalFree())return null;
      if(!receipt||receipt.contract!=='dda-refresh-v1'||receipt.workspaceId!==workspaceId||receipt.actorId!==userId||
         !Number.isSafeInteger(receipt.revision)||receipt.revision<0||!['unchanged','changed','manual'].includes(receipt.state))
        throw Error('Invalid DDA refresh response');
      if(receipt.state==='manual'){
        if(Object.hasOwn(receipt,'snapshot')||!['directory-capacity','task-capacity','history-capacity','record-capacity','payload-capacity'].includes(receipt.reason))
          throw Error('Invalid DDA refresh capacity receipt');
        return {state:'manual'};
      }
      if(typeof receipt.directoryDigest!=='string'||!/^[0-9a-f]{64}$/.test(receipt.directoryDigest))throw Error('Invalid DDA refresh directory digest');
      if(receipt.state==='unchanged'){
        if(Object.hasOwn(receipt,'snapshot')||receipt.revision!==revision||receipt.directoryDigest!==directoryDigest)
          throw Error('Invalid DDA unchanged receipt');
        return {state:'unchanged',directoryDigest:receipt.directoryDigest};
      }
      const snapshot=validateSnapshot(receipt.snapshot,workspaceId);
      if(snapshot.revision!==receipt.revision||snapshot.records.length>50||
         new TextEncoder().encode(JSON.stringify(receipt.snapshot)).length>262144)
        throw Error('Invalid DDA bounded snapshot');
      // Reuse only the existing verified organizational reference. This does
      // not fetch Teams or fabricate organizational labels for new people.
      return {state:'changed',directoryDigest:receipt.directoryDigest,snapshot:decorate(snapshot,organizationReference)};
    },
    async mutate(command,{draftScope=null}={}) {
      checkSession();
      validateCommand(command);
      if(journalEntries().length)throw new Error('Refresh DDA to reconcile the previous request first');
      if(draftScope&&(draftScope.workspaceId!==workspaceId||draftScope.userId!==userId))throw new Error('Invalid DDA draft scope');
      const key=prefix+command.requestId;
      const entry={command,draftScope};
      // Persist the exact envelope before network dispatch. No silent fallback.
      const raw=JSON.stringify(entry);
      storage.setItem(key,raw);
      if(storage.getItem(key)!==raw)throw new Error('Could not preserve DDA request for recovery');
      const {snapshot,recovery}=await settle(key,entry);
      if(recovery.outcome==='rejected')throw new Error(recovery.reason+(recovery.warning?' '+recovery.warning:''));
      return {...await withOrganization(snapshot),draftWarning:recovery.warning};
    }
  };
}
