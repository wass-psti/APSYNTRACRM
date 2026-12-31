/** CP-WS-01B — typed signed workspace lifecycle adapter.
 * Injected into the signed UI; creation requires server-side authorization,
 * verified caller identity/session, and a production-enabled creation flag.
 * Discovery and switching stay gated. Never trust arbitrary workspace headers/JWT metadata.
 */
import {ApiError} from './session.js';
import {validUuid} from './data.js';
import {normalizeServerWorkspaceCatalog,validateWorkspaceProposal,
 normalizeWorkspaceDirectory,directoryFromMemberCatalog,
 WS01_DISCOVERY_ENABLED,WS01_CREATION_ENABLED,WS01_SWITCHING_ENABLED
} from './workspace-ui.js?v=cp-crm-wm-invite-flow-01-cp-wm-invitation-workflow-01-cp-ws-mgmt-01-cp-ws-delete-01';

const fail=(message,status=403)=>{throw new ApiError(message,status);};

/** Configuration remains disabled in the deployed browser until a separate,
 * audited production grant and signed-user acceptance are completed. */
export const WS01_CONFIGURATION_ENABLED=false;
const validRevision=value=>Number.isSafeInteger(value)&&value>=1;
export function normalizeWorkspaceConfigurationReadReceipt(receipt,target){
 const proposal=validateWorkspaceProposal({name:receipt?.name,privacy:receipt?.privacy});
 if(receipt?.schemaVersion!==1||!validUuid(target)||
  receipt.workspaceId!==target||!proposal.valid||
  proposal.name!==receipt.name||
  !validRevision(receipt.revision)||typeof receipt.canEdit!=='boolean')
  fail('Invalid signed workspace configuration receipt.',409);
 return Object.freeze({workspaceId:target,name:receipt.name,
  privacy:receipt.privacy,revision:receipt.revision,canEdit:receipt.canEdit});
}
export function normalizeWorkspaceConfigurationUpdateReceipt(receipt,target,proposal,expectedRevision){
 const expectedNext=expectedRevision+1;
 if(receipt?.schemaVersion!==1||!validUuid(target)||
  receipt.workspaceId!==target||receipt.name!==proposal?.name||
  receipt.privacy!==proposal?.privacy||typeof receipt.updated!=='boolean'||
  !validRevision(expectedRevision)||
  !validRevision(receipt.revision)||
  receipt.revision!==(receipt.updated?expectedNext:expectedRevision))
  fail('Invalid signed workspace configuration update receipt.',409);
 return Object.freeze({workspaceId:target,name:proposal.name,
  privacy:proposal.privacy,revision:receipt.revision,updated:receipt.updated});
}

export function normalizeWorkspaceCreationReceipt(receipt,privacy){
 if(receipt?.schemaVersion!==1||!validUuid(receipt.workspaceId)||
  receipt.relation!=='owner'||receipt.privacy!==privacy||
  typeof receipt.idempotent!=='boolean'||receipt.active!==false)
  fail('Invalid server workspace creation receipt.',409);
 return Object.freeze({
  workspaceId:receipt.workspaceId,relation:'owner',privacy,
  idempotent:receipt.idempotent,active:false
 });
}
export function normalizeWorkspaceSelectionReceipt(receipt,target,expected){
 if(receipt?.schemaVersion!==1||!validUuid(target)||!validUuid(expected)||
  receipt.workspaceId!==target||receipt.previousWorkspaceId!==expected||
  typeof receipt.switched!=='boolean'||(target===expected&&receipt.switched)||
  (target!==expected&&!receipt.switched))
  fail('Invalid authoritative workspace switch receipt.',409);
 return Object.freeze({workspaceId:target,previousWorkspaceId:expected,
  switched:receipt.switched});
}
/** PostgREST answers 404 / PGRST202 when a function is not deployed yet. */
const notDeployed=error=>Number(error?.status)===404||error?.code==='PGRST202'||error?.code==='42883';
export function normalizeWorkspaceUpdateReceipt(receipt,target,proposal){
 if(receipt?.schemaVersion!==1||!validUuid(target)||receipt.workspaceId!==target||
  receipt.name!==proposal?.name||receipt.privacy!==proposal?.privacy||typeof receipt.updated!=='boolean')
  fail('Invalid signed workspace update receipt.',409);
 return Object.freeze({workspaceId:target,name:proposal.name,privacy:proposal.privacy,updated:receipt.updated});
}
export function normalizeWorkspacePinReceipt(receipt,target,pinned){
 if(receipt?.schemaVersion!==1||receipt.workspaceId!==target||receipt.pinned!==pinned)
  fail('Invalid workspace pin receipt.',409);
 return Object.freeze({workspaceId:target,pinned});
}
const isoTime=value=>typeof value==='string'&&Number.isFinite(Date.parse(value));
const cleanName=value=>typeof value==='string'&&value.trim().length>0&&value.length<=120;
/** CP-WS-DELETE-01 receipts. The workspace is soft deleted: hidden for everyone,
 * restorable from Trash for 30 days. The caller lands in another workspace. */
export function normalizeWorkspaceDeleteReceipt(receipt,target){
 if(receipt?.schemaVersion!==1||!validUuid(target)||receipt.workspaceId!==target||receipt.deleted!==true||
  !cleanName(receipt.name)||!Number.isSafeInteger(receipt.memberCount)||receipt.memberCount<0||
  !isoTime(receipt.deletedAt)||!isoTime(receipt.purgeAfter)||
  !validUuid(receipt.activeWorkspaceId)||receipt.activeWorkspaceId===target)
  fail('Invalid workspace delete receipt.',409);
 return Object.freeze({workspaceId:target,name:receipt.name.trim(),memberCount:receipt.memberCount,
  deletedAt:receipt.deletedAt,purgeAfter:receipt.purgeAfter,activeWorkspaceId:receipt.activeWorkspaceId});
}
export function normalizeWorkspaceRestoreReceipt(receipt,target){
 if(receipt?.schemaVersion!==1||!validUuid(target)||receipt.workspaceId!==target||receipt.restored!==true||
  !cleanName(receipt.name)||!Number.isSafeInteger(receipt.restoredMembers)||receipt.restoredMembers<0||
  typeof receipt.actorIsMember!=='boolean')
  fail('Invalid workspace restore receipt.',409);
 return Object.freeze({workspaceId:target,name:receipt.name.trim(),restoredMembers:receipt.restoredMembers,
  actorIsMember:receipt.actorIsMember});
}
export function normalizeWorkspaceLeaveReceipt(receipt,target){
 if(receipt?.schemaVersion!==1||!validUuid(target)||receipt.workspaceId!==target||receipt.left!==true||
  !cleanName(receipt.name)||!validUuid(receipt.activeWorkspaceId)||receipt.activeWorkspaceId===target)
  fail('Invalid workspace leave receipt.',409);
 return Object.freeze({workspaceId:target,name:receipt.name.trim(),activeWorkspaceId:receipt.activeWorkspaceId});
}
export function normalizeWorkspaceTrash(receipt){
 const rows=receipt?.rows;
 if(receipt?.schemaVersion!==1||!Array.isArray(rows)||rows.length>500)fail('Invalid workspace trash.',409);
 const seen=new Set();
 return Object.freeze(rows.map(row=>{
  if(!validUuid(row?.id)||seen.has(row.id)||!cleanName(row.name)||!isoTime(row.deletedAt)||!isoTime(row.purgeAfter)||
   typeof row.deletedBy!=='string'||!Number.isSafeInteger(row.memberCount)||!['pending','blocked'].includes(row.purgeStatus))
   fail('Invalid workspace trash.',409);
  seen.add(row.id);
  return Object.freeze({id:row.id,name:row.name.trim(),deletedAt:row.deletedAt,purgeAfter:row.purgeAfter,
   deletedBy:row.deletedBy.trim().slice(0,120)||'An admin',memberCount:row.memberCount,purgeStatus:row.purgeStatus});
 }));
}
export class WorkspaceLifecycleClient{
 #verifiedSelections=new WeakMap();
 constructor({auth,api}={}){this.auth=auth;this.api=api;}
 async signed(expectedWorkspaceId=null,{retryInvalidated=true}={}){
  if(typeof this.auth?.getVerifiedUser!=='function'||
   typeof this.api?.context!=='function'||typeof this.api?.rpc!=='function')
   fail('Signed workspace API unavailable.');
  const user=await this.auth.getVerifiedUser(),ctx=await this.api.context({expectedWorkspaceId,retryInvalidated});
  if(!validUuid(user?.id)||user.id!==this.auth.userId||
    ctx?.user_id!==user.id||!validUuid(ctx?.workspace_id)||
    ctx?.profile?.status!=='active')
   fail('Signed workspace identity changed.');
  return Object.freeze({actorId:user.id,workspaceId:ctx.workspace_id});
 }
 async stable(previous){
  const again=await this.signed(previous.workspaceId);
  if(again.actorId!==previous.actorId||again.workspaceId!==previous.workspaceId)
   fail('Signed workspace changed during request.');
 }
 async discover(expectedWorkspaceId=null){
  if(!WS01_DISCOVERY_ENABLED)fail('Workspace discovery is not activated.',503);
  const signed=await this.signed(expectedWorkspaceId);
  if(expectedWorkspaceId&&signed.workspaceId!==expectedWorkspaceId)
   fail('Signed workspace changed during request.');
  const raw=await this.api.rpc('wm_ws01_list',{});
  const result=normalizeServerWorkspaceCatalog(raw,{
   userId:signed.actorId,workspaceId:signed.workspaceId});
  if(result.status!=='SIGNED_MEMBER_DISCOVERY')
   fail('Invalid signed workspace discovery result.',409);
  await this.stable(signed);
  return result;
 }
 /** CP-WS-MGMT-01 directory: every workspace for System Admins / Admins, the
  * caller's memberships for everyone else. Falls back to the membership catalog
  * (no admin controls) while the server function is not deployed. */
 async directory(expectedWorkspaceId=null){
  if(!WS01_DISCOVERY_ENABLED)fail('Workspace discovery is not activated.',503);
  const signed=await this.signed(expectedWorkspaceId);
  if(expectedWorkspaceId&&signed.workspaceId!==expectedWorkspaceId)
   fail('Signed workspace changed during request.');
  let result;
  try{
   const raw=await this.api.rpc('wm_ws_mgmt_directory',{});
   result=normalizeWorkspaceDirectory(raw,{userId:signed.actorId,workspaceId:signed.workspaceId});
  }catch(error){
   if(!notDeployed(error))throw error;
   const raw=await this.api.rpc('wm_ws01_list',{});
   result=directoryFromMemberCatalog(normalizeServerWorkspaceCatalog(raw,{
    userId:signed.actorId,workspaceId:signed.workspaceId}),{userId:signed.actorId,workspaceId:signed.workspaceId});
  }
  if(result.status!=='SIGNED_DIRECTORY')fail('Invalid signed workspace directory.',409);
  await this.stable(signed);
  return result;
 }
 /** Open a workspace. Admins who are not members are joined by the server first. */
 async enter(targetWorkspaceId,expectedWorkspaceId){
  if(!WS01_SWITCHING_ENABLED)fail('Workspace switching is not activated.',503);
  if(!validUuid(targetWorkspaceId)||!validUuid(expectedWorkspaceId))fail('Invalid target workspace.',400);
  const signed=await this.signed();
  if(signed.workspaceId!==expectedWorkspaceId)fail('Stale workspace context.',409);
  const token=this.auth.accessToken;
  let raw;
  try{
   raw=await this.api.rpc('wm_ws_mgmt_enter',{p_workspace_id:targetWorkspaceId,p_expected_workspace_id:expectedWorkspaceId});
  }catch(error){
   if(!notDeployed(error))throw error;
   raw=await this.api.rpc('wm_ws01_select',{p_workspace_id:targetWorkspaceId,p_expected_workspace_id:expectedWorkspaceId});
  }
  const receipt=normalizeWorkspaceSelectionReceipt(raw,targetWorkspaceId,expectedWorkspaceId);
  let after;
  try{after=await this.signed(targetWorkspaceId);}
  catch(error){
   // The server selection already committed. Reconfirm once only when the
   // invalidated read itself proved the intended target and session stayed
   // the same. A real workspace/identity conflict remains a hard denial.
   if(error?.code!=='SIGNED_CONTEXT_INVALIDATED'||error.originalWorkspaceId!==targetWorkspaceId||
      typeof token!=='string'||!token||this.auth.isSignedIn!==true||
      this.auth.userId!==signed.actorId||this.auth.accessToken!==token)throw error;
   after=await this.signed(targetWorkspaceId,{retryInvalidated:false});
   if(this.auth.isSignedIn!==true||this.auth.userId!==signed.actorId||this.auth.accessToken!==token)throw error;
  }
  if(after.actorId!==signed.actorId||after.workspaceId!==targetWorkspaceId)
   fail('Authoritative workspace switch was not observed.',409);
  const verified=Object.freeze({...receipt,joined:raw?.joined===true});
  if(typeof token==='string'&&token&&this.auth.isSignedIn===true&&this.auth.userId===signed.actorId&&this.auth.accessToken===token)
   this.#verifiedSelections.set(verified,{actorId:signed.actorId,token});
  return verified;
 }
 /** A background reconciliation may already have installed the selected
  * workspace, or temporarily cleared the stale shell, by the time the
  * verified write receipt reaches it. Only this client's original,
  * same-session receipt can take that path. */
 async reconfirmAlreadySelected(receipt,context){
  const proof=this.#verifiedSelections.get(receipt);
  const sameSession=()=>proof&&this.auth.isSignedIn===true&&this.auth.userId===proof.actorId&&this.auth.accessToken===proof.token;
  if(!sameSession()||receipt?.switched!==true||!validUuid(receipt.previousWorkspaceId)||
     receipt.previousWorkspaceId===receipt.workspaceId||
     (context!==null&&(context?.workspace_id!==receipt.workspaceId||
       context?.user_id!==proof.actorId||context?.profile?.status!=='active')))
   fail('The verified workspace selection receipt is invalid.',409);
  this.#verifiedSelections.delete(receipt);
  const signed=await this.signed(receipt.workspaceId,{retryInvalidated:false});
  if(!sameSession()||signed.actorId!==proof.actorId||signed.workspaceId!==receipt.workspaceId)
   fail('The verified workspace selection receipt is invalid.',409);
  return signed;
 }
 async pin(workspaceId,pinned){
  if(!validUuid(workspaceId)||typeof pinned!=='boolean')fail('Invalid pin request.',400);
  await this.signed();
  const raw=await this.api.rpc('wm_ws_mgmt_pin',{p_workspace_id:workspaceId,p_pinned:pinned});
  return normalizeWorkspacePinReceipt(raw,workspaceId,pinned);
 }
 async update({workspaceId,name,privacy}={}){
  const proposal=validateWorkspaceProposal({name,privacy});
  if(!validUuid(workspaceId)||!proposal.valid)fail('Invalid workspace settings.',400);
  const signed=await this.signed();
  const raw=await this.api.rpc('wm_ws_mgmt_update',{p_workspace_id:workspaceId,p_name:proposal.name,p_privacy:proposal.privacy});
  const receipt=normalizeWorkspaceUpdateReceipt(raw,workspaceId,proposal);
  await this.stable(signed);
  return receipt;
 }
 /** Soft delete (System Admins and Admins). The server moves the caller to
  * another workspace; the signed context is re-read before the receipt returns. */
 async deleteWorkspace(workspaceId){
  if(!validUuid(workspaceId))fail('Invalid workspace target.',400);
  const before=await this.signed();
  const raw=await this.api.rpc('wm_ws_mgmt_delete',{p_workspace_id:workspaceId});
  const receipt=normalizeWorkspaceDeleteReceipt(raw,workspaceId);
  const after=await this.signed();
  if(after.actorId!==before.actorId||after.workspaceId===workspaceId)fail('The deleted workspace is still active.',409);
  return Object.freeze({...receipt,activeWorkspaceId:after.workspaceId});
 }
 async restoreWorkspace(workspaceId){
  if(!validUuid(workspaceId))fail('Invalid workspace target.',400);
  const signed=await this.signed();
  const raw=await this.api.rpc('wm_ws_mgmt_restore',{p_workspace_id:workspaceId});
  const receipt=normalizeWorkspaceRestoreReceipt(raw,workspaceId);
  await this.stable(signed); // restoring never switches the caller by itself
  return receipt;
 }
 async leaveWorkspace(workspaceId){
  if(!validUuid(workspaceId))fail('Invalid workspace target.',400);
  const before=await this.signed();
  const raw=await this.api.rpc('wm_ws_mgmt_leave',{p_workspace_id:workspaceId});
  const receipt=normalizeWorkspaceLeaveReceipt(raw,workspaceId);
  const after=await this.signed();
  if(after.actorId!==before.actorId||after.workspaceId===workspaceId)fail('The workspace you left is still active.',409);
  return Object.freeze({...receipt,activeWorkspaceId:after.workspaceId});
 }
 async trash(){
  await this.signed();
  return normalizeWorkspaceTrash(await this.api.rpc('wm_ws_mgmt_trash',{}));
 }
 async create({name,privacy,requestId}={}){
  if(!WS01_CREATION_ENABLED)fail('Workspace creation is not activated.',503);
  const proposal=validateWorkspaceProposal({name,privacy});
  if(!proposal.valid||!validUuid(requestId))fail('Invalid workspace request.',400);
  const signed=await this.signed();
  // Admin-only server entry point (CP-WS-MGMT-01). wm_ws01_create is no longer
  // granted to authenticated callers.
  const raw=await this.api.rpc('wm_ws_mgmt_create',{
   p_name:proposal.name,p_privacy:proposal.privacy,p_request_id:requestId});
  const receipt=normalizeWorkspaceCreationReceipt(raw,proposal.privacy);
  await this.stable(signed); // creation never silently changes the workspace
  return receipt;
 }

 async readConfiguration(workspaceId){
  if(!WS01_CONFIGURATION_ENABLED)fail('Workspace configuration is not activated.',503);
  if(!validUuid(workspaceId))fail('Invalid workspace target.',400);
  const signed=await this.signed();
  const raw=await this.api.rpc('wm_ws01_config_read',{p_workspace_id:workspaceId});
  const receipt=normalizeWorkspaceConfigurationReadReceipt(raw,workspaceId);
  await this.stable(signed);
  return receipt;
 }
 async updateConfiguration({workspaceId,name,privacy,expectedRevision}={}){
  if(!WS01_CONFIGURATION_ENABLED)fail('Workspace configuration is not activated.',503);
  if(!validUuid(workspaceId)||!validRevision(expectedRevision))
   fail('Invalid workspace revision.',400);
  const proposal=validateWorkspaceProposal({name,privacy});
  if(!proposal.valid)fail('Invalid workspace configuration.',400);
  const signed=await this.signed();
  const raw=await this.api.rpc('wm_ws01_config_update',{
   p_workspace_id:workspaceId,p_name:proposal.name,p_privacy:proposal.privacy,
   p_expected_revision:expectedRevision
  });
  const receipt=normalizeWorkspaceConfigurationUpdateReceipt(
   raw,workspaceId,proposal,expectedRevision);
  await this.stable(signed);
  return receipt;
 }
 async select(targetWorkspaceId,expectedWorkspaceId){
  if(!WS01_SWITCHING_ENABLED)fail('Workspace switching is not activated.',503);
  if(!validUuid(targetWorkspaceId)||!validUuid(expectedWorkspaceId))
   fail('Invalid target workspace.',400);
  const signed=await this.signed();
  if(signed.workspaceId!==expectedWorkspaceId)
   fail('Stale workspace context.',409);
  const raw=await this.api.rpc('wm_ws01_select',{
   p_workspace_id:targetWorkspaceId,
   p_expected_workspace_id:expectedWorkspaceId});
  const receipt=normalizeWorkspaceSelectionReceipt(
   raw,targetWorkspaceId,expectedWorkspaceId);
  // A successful RPC is not enough. Re-read the server-authoritative context.
  const after=await this.signed(targetWorkspaceId);
  if(after.actorId!==signed.actorId||
     after.workspaceId!==targetWorkspaceId)
   fail('Authoritative workspace switch was not observed.',409);
  return receipt;
 }
}
