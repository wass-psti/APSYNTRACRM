import {verifyFuelTrackSharedSummary} from './fueltrack-v3-backend-projections.js?v=cp-crm-unified-visibility-vis01-20261213-cp-ft-vis-04-2-5-1-20261219-cp-ft-monday-parity-02-20261223';

/** FuelTrack+ v3 authoritative backend boundary.
 * Uses the existing signed DomainApi RPC transport; no duplicate authentication,
 * browser-side persistence, role inference, or silent mock fallback.
 *
 * Backend migration: fueltrack_v3_backend_core.
 * The caller must preserve the same clientKey on retry to achieve idempotency.
 */
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const isUuid=v=>typeof v==='string'&&UUID.test(v);
const revision=v=>Number.isSafeInteger(v)&&v>=1;
function requireUuid(v,label){
 if(!isUuid(v))throw new TypeError('Invalid '+label);
 return v;
}
function requireRead(result,boardId,workspaceId){
 if(!result||result.status!=='VERIFIED_READ'||result.boardId!==boardId||
    result.workspaceId!==workspaceId||!Array.isArray(result.rows)||
    !result.summary||typeof result.summary!=='object'||
    !['total','submitted','approved','rejected','refuelingDone','completed']
      .every(key=>Number.isSafeInteger(Number(result.summary[key]))&&Number(result.summary[key])>=0))
  throw new Error('Invalid signed FuelTrack v3 read response');
 return result;
}
function requireWrite(result){
 if(!result||!isUuid(result.id)||!revision(Number(result.revision))||
    !['submitted','approved','rejected','refueling_done','completed'].includes(result.state))
  throw new Error('Invalid FuelTrack v3 mutation response');
 return result;
}
/** Reconcile submission with a fresh signed read before reporting success.
 * An unverified read is an ambiguous commit; callers retain their client key.
 */
export function verifyFuelTrackSubmission(result,snapshot){
 if(!result||!isUuid(result.id)||
    !(result.state==='submitted'||(result.idempotent===true&&['approved','rejected','refueling_done','completed'].includes(result.state)))||!revision(Number(result.revision))||
    !snapshot||snapshot.status!=='VERIFIED_READ'||!Array.isArray(snapshot.rows))
  throw new Error('Fuel request submission could not be reconciled. Refresh before retrying.');
 const row=snapshot.rows.find(r=>r.id===result.id);
 if(!row||row.state!==result.state||Number(row.revision)!==Number(result.revision))
  throw new Error('Fuel request submission could not be reconciled. Refresh before retrying.');
 return row;
}

/** Confirm that a decision RPC and the subsequent signed read describe the same commit. */
export function verifyFuelTrackDecision(result,snapshot,{
 requestId,expectedRevision,decision
}={}){
 const nextRevision=expectedRevision+1;
 const message='FuelTrack decision could not be reconciled. Refresh the approval queue before retrying.';
 if(!isUuid(requestId)||!revision(expectedRevision)||expectedRevision>=Number.MAX_SAFE_INTEGER||
    !['approved','rejected'].includes(decision)||
    !result||result.id!==requestId||result.state!==decision||
    Number(result.revision)!==nextRevision||
    !snapshot||snapshot.status!=='VERIFIED_READ'||!Array.isArray(snapshot.rows))
  throw new Error(message);
 const row=snapshot.rows.find(item=>item.id===requestId);
 if(!row||row.state!==decision||Number(row.revision)!==nextRevision)
  throw new Error(message);
 return row;
}
export class FuelTrackV3DomainClient {
 constructor({api,auth,workspaceId,boardId}={}){
  if(!api||typeof api.rpc!=='function'||!auth||typeof auth.isSignedIn!=='boolean')
   throw new TypeError('FuelTrack requires signed DomainApi and auth');
  this.api=api;this.auth=auth;
  this.workspaceId=requireUuid(workspaceId,'workspace');
  this.boardId=requireUuid(boardId,'board');
 }
 assertSigned(){
  if(!this.auth.isSignedIn)throw new Error('FuelTrack signed session required');
 }
 async call(name,args){
  this.assertSigned();
  const actor=this.auth.userId??null;
  const result=await this.api.rpc(name,args);
  this.assertSigned();
  if(actor!==null&&this.auth.userId!==actor)
   throw new Error('FuelTrack signed identity changed during request');
  return result;
 }
 async read({limit=100}={}){
  this.assertSigned();
  if(!Number.isSafeInteger(limit)||limit<1||limit>200)throw new TypeError('Invalid page size');
  return requireRead(await this.call('fueltrack_v3_read',
   {p_board_id:this.boardId,p_limit:limit}),this.boardId,this.workspaceId);
 }
 async sharedSummary({limit=200}={}){
  this.assertSigned();
  if(!Number.isSafeInteger(limit)||limit<1||limit>200)
   throw new TypeError('Invalid shared summary page size');
  const result=await this.call('fueltrack_v3_shared_summary_read_v2',
   {p_board_id:this.boardId,p_limit:limit});
  const verified=verifyFuelTrackSharedSummary(result,this.boardId,this.workspaceId);
  if(!verified||verified.limit!==limit)
   throw new Error('Invalid signed FuelTrack shared summary response');
  return verified;
 }
 async analytics({days=90}={}){
  this.assertSigned();
  if(!Number.isSafeInteger(days)||days<1||days>365)
   throw new TypeError('Invalid analytics window');
  const result=await this.call('fueltrack_v3_analytics',
   {p_board_id:this.boardId,p_days:days});
  if(!result||result.status!=='VERIFIED_READ'||result.boardId!==this.boardId||
     result.workspaceId!==this.workspaceId||!Array.isArray(result.daily))
   throw new Error('Invalid signed FuelTrack analytics response');
  return result;
 }
 async audit({beforeId=null,limit=100}={}){
  this.assertSigned();
  if(!Number.isSafeInteger(limit)||limit<1||limit>200||
    (beforeId!==null&&(!Number.isSafeInteger(beforeId)||beforeId<1)))
   throw new TypeError('Invalid audit cursor or page size');
  const result=await this.call('fueltrack_v3_audit_read',
   {p_board_id:this.boardId,p_before_id:beforeId,p_limit:limit});
  if(!result||result.status!=='VERIFIED_READ'||result.boardId!==this.boardId||
     result.workspaceId!==this.workspaceId||!Array.isArray(result.events)||
     typeof result.hasMore!=='boolean')
   throw new Error('Invalid signed FuelTrack audit response');
  return result;
 }
 async submit({clientKey,kind,details}={}){
  this.assertSigned();
  requireUuid(clientKey,'clientKey');
  if(!['vehicle','container'].includes(kind)||!details||typeof details!=='object'||
   Array.isArray(details))throw new TypeError('Invalid request payload');
  return requireWrite(await this.call('fueltrack_v3_submit',
   {p_board_id:this.boardId,p_client_key:clientKey,p_kind:kind,p_details:details}));
 }
 async decide({requestId,expectedRevision,decision,reason=null}={}){
  this.assertSigned();requireUuid(requestId,'request');
  const normalizedReason=typeof reason==='string'?reason.trim():null;
  if(!revision(expectedRevision)||expectedRevision>=Number.MAX_SAFE_INTEGER||
     !['approved','rejected'].includes(decision)||
     (reason!==null&&reason!==undefined&&typeof reason!=='string')||
     (typeof reason==='string'&&reason.length>1000)||
     (decision==='rejected'&&!normalizedReason))
   throw new TypeError('Invalid decision');
  return requireWrite(await this.call('fueltrack_v3_decide',
   {p_board_id:this.boardId,p_request_id:requestId,
    p_expected_revision:expectedRevision,p_decision:decision,
    p_reason:decision==='rejected'?normalizedReason:null}));
 }
 async markRefueled({requestId,expectedRevision}={}){
  this.assertSigned();requireUuid(requestId,'request');
  if(!revision(expectedRevision))throw new TypeError('Invalid expected revision');
  return requireWrite(await this.call('fueltrack_v3_mark_refueled',
   {p_board_id:this.boardId,p_request_id:requestId,p_expected_revision:expectedRevision}));
 }
 async receiptPrepare({requestId}={}){
  this.assertSigned();requireUuid(requestId,'request');
  const result=await this.call('fueltrack_v3_receipt_prepare',
   {p_board_id:this.boardId,p_request_id:requestId});
  if(!result||result.status!=='VERIFIED_RECEIPT_PREPARE'||
     result.requestId!==requestId||result.boardId!==this.boardId||
     result.workspaceId!==this.workspaceId||!isUuid(result.boardItemId)||
     result.bucket!=='work-board-files')
   throw new Error('Invalid signed receipt preparation');
  return result;
 }
 async receiptRead({requestId}={}){
  this.assertSigned();requireUuid(requestId,'request');
  const result=await this.call('fueltrack_v3_receipt_read',
   {p_board_id:this.boardId,p_request_id:requestId});
  if(!result||result.requestId!==requestId||
   !['VERIFIED_RECEIPT','NO_RECEIPT'].includes(result.status))
   throw new Error('Invalid signed receipt record');
  if(result.status==='VERIFIED_RECEIPT'&&
    (!isUuid(result.boardItemId)||!isUuid(result.fileId)||
     typeof result.storagePath!=='string'||
     !result.storagePath.startsWith(this.boardId+'/'+result.boardItemId+'/')))
   throw new Error('Mismatched receipt Board identity');
  return result;
 }
 async receiptRegister({requestId,path,fileName,mimeType,sizeBytes}={}){
  this.assertSigned();requireUuid(requestId,'request');
  if(typeof path!=='string'||typeof fileName!=='string'||
    typeof mimeType!=='string'||!Number.isSafeInteger(sizeBytes))
   throw new TypeError('Invalid receipt object metadata');
  const result=await this.call('fueltrack_v3_attach_receipt',{
   p_board_id:this.boardId,p_request_id:requestId,p_storage_path:path,
   p_file_name:fileName,p_mime_type:mimeType,p_size_bytes:sizeBytes
  });
  if(!result||result.status!=='VERIFIED_RECEIPT'||
   result.requestId!==requestId||!isUuid(result.boardItemId)||
   !isUuid(result.fileId)||result.storagePath!==path||
   !path.startsWith(this.boardId+'/'+result.boardItemId+'/'))
   throw new Error('Invalid signed receipt registration');
  return result;
 }
 async deleteRequests({requestIds}={}){
  this.assertSigned();
  if(!Array.isArray(requestIds)||requestIds.length<1||requestIds.length>100||
   !requestIds.every(isUuid)||new Set(requestIds).size!==requestIds.length)
   throw new TypeError('Select between 1 and 100 unique fuel requests');
  const result=await this.call('fueltrack_v3_delete_requests',{
   p_board_id:this.boardId,p_request_ids:requestIds
  });
  if(!result||result.status!=='VERIFIED_DELETED'||result.boardId!==this.boardId||
   result.workspaceId!==this.workspaceId||result.deletedCount!==requestIds.length||
   !Array.isArray(result.deletedIds)||result.deletedIds.length!==requestIds.length||
   requestIds.some(id=>!result.deletedIds.includes(id))||
   !Array.isArray(result.storagePaths)||
   !result.storagePaths.every(path=>typeof path==='string'&&
    path.startsWith(this.boardId+'/')&&path.length<=512))
   throw new Error('Invalid signed FuelTrack deletion response');
  return result;
 }
 async pendingDeleteCleanup(){
  this.assertSigned();
  const result=await this.call('fueltrack_v3_pending_delete_cleanup',{p_board_id:this.boardId});
  if(!result||result.status!=='VERIFIED_CLEANUP_PENDING'||
   result.boardId!==this.boardId||result.workspaceId!==this.workspaceId||
   !Array.isArray(result.storagePaths)||
   !result.storagePaths.every(path=>typeof path==='string'&&path.startsWith(this.boardId+'/')))
   throw new Error('Invalid signed FuelTrack cleanup queue response');
  return result;
 }
 async finalizeDelete({storagePaths}={}){
  this.assertSigned();
  if(!Array.isArray(storagePaths)||storagePaths.length>500||
   !storagePaths.every(path=>typeof path==='string'&&path.startsWith(this.boardId+'/')))
   throw new TypeError('Invalid FuelTrack receipt cleanup paths');
  if(storagePaths.length===0)return {status:'VERIFIED_CLEANUP_FINALIZED',removedCount:0};
  const result=await this.call('fueltrack_v3_finalize_delete',{p_storage_paths:storagePaths});
  if(!result||result.status!=='VERIFIED_CLEANUP_FINALIZED'||
   !Number.isSafeInteger(result.removedCount)||result.removedCount!==storagePaths.length)
   throw new Error('FuelTrack receipt cleanup could not be finalized');
  return result;
 }
 async complete({requestId,expectedRevision,actualAmount,fuelLiters,receiptNumber=null}={}){
  this.assertSigned();requireUuid(requestId,'request');
  if(!revision(expectedRevision)||typeof actualAmount!=='number'||!Number.isFinite(actualAmount)||
    actualAmount<=0||typeof fuelLiters!=='number'||!Number.isFinite(fuelLiters)||fuelLiters<=0||
    (receiptNumber!==null&&(typeof receiptNumber!=='string'||receiptNumber.length>120)))
   throw new TypeError('Invalid refueling receipt');
  return requireWrite(await this.call('fueltrack_v3_complete',
   {p_board_id:this.boardId,p_request_id:requestId,p_expected_revision:expectedRevision,
    p_actual_amount:actualAmount,p_fuel_liters:fuelLiters,p_receipt_number:receiptNumber}));
 }
}
