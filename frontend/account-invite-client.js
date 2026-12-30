/** CP-WS-ACCOUNT-INVITE-06: create employee accounts from Manage workspace -> Teams.
 * The browser never holds a server secret. It reads the list with the signed-in
 * System Admin's session and asks the `apsyntra-account-invite` Edge Function to
 * send, resend or cancel; the database decides who may do each.
 */
export const ACCOUNT_INVITES_CONTRACT='apsyntra-account-invites-v1';
export const ACCOUNT_INVITE_ROLES=Object.freeze([['member','Member'],['admin','Admin'],['viewer','Viewer']]);
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL=/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;
const STATUSES=new Set(['pending','accepted','cancelled']);
const text=v=>typeof v==='string'?v.trim():'';
const fail=(message,status=400,code='')=>{throw Object.assign(new Error(message),{status,code});};

export function normalizeAccountInvite(raw){
 const id=text(raw?.id),email=text(raw?.email).toLowerCase(),status=text(raw?.status);
 if(!UUID.test(id)||!EMAIL.test(email)||!STATUSES.has(status))fail('The invitation list returned an unexpected row.',502);
 const role=ACCOUNT_INVITE_ROLES.some(([key])=>key===raw.workspaceRole)?raw.workspaceRole:'member';
 return Object.freeze({id,email,status,displayName:text(raw.displayName)||email,department:text(raw.department)||null,
  jobTitle:text(raw.jobTitle)||null,workspaceRole:role,userId:UUID.test(text(raw.userId))?raw.userId:null,
  sendCount:Number.isInteger(raw.sendCount)?raw.sendCount:0,createdAt:text(raw.createdAt)||null,
  lastSentAt:text(raw.lastSentAt)||null,acceptedAt:text(raw.acceptedAt)||null,cancelledAt:text(raw.cancelledAt)||null});
}
export function normalizeAccountInvites(raw,workspaceId){
 if(raw?.contract!==ACCOUNT_INVITES_CONTRACT||raw.workspaceId!==workspaceId||!Array.isArray(raw.invites))
  fail('The invitation list could not be verified.',502);
 return raw.invites.map(normalizeAccountInvite);
}
/** Validate the Add employee form before anything is sent. */
export function accountInviteDraft(fields){
 const draft={displayName:text(fields.displayName),email:text(fields.email).toLowerCase(),
  department:text(fields.department)||null,jobTitle:text(fields.jobTitle)||null,workspaceRole:text(fields.workspaceRole)||'member'};
 if(draft.displayName.length<2||draft.displayName.length>120)fail('Enter the employee\u2019s full name.');
 if(!EMAIL.test(draft.email)||draft.email.length>254)fail('Enter a valid work email address.');
 if((draft.jobTitle||'').length>80)fail('Job title must be 80 characters or fewer.');
 if(!ACCOUNT_INVITE_ROLES.some(([key])=>key===draft.workspaceRole))fail('Choose Member, Admin or Viewer.');
 return draft;
}

export class AccountInviteClient{
 constructor({api,auth}){this.api=api;this.auth=auth;}
 async list(workspaceId){
  if(!UUID.test(workspaceId||''))fail('Workspace unavailable.',400);
  return normalizeAccountInvites(await this.api.rpc('apsyntra_account_invites_v1',{p_workspace_id:workspaceId}),workspaceId);
 }
 async call(body){
  let raw;
  try{
   raw=await this.auth.authorized('/functions/v1/apsyntra-account-invite',{method:'POST',retryUnauthorized:false,body});
  }catch(error){
   const status=Number.isInteger(error?.status)?error.status:0;
   const message=typeof error?.body?.message==='string'?error.body.message:typeof error?.message==='string'?error.message:'';
   // A timeout may follow an email that was already sent: say so, never retry by itself.
   if(!status||status>=500&&status!==502)fail('The outcome is not confirmed. Refresh the list before trying again.',409,'ACCOUNT_INVITE_UNCONFIRMED');
   fail(message||'The invitation could not be completed.',status,error?.code||'');
  }
  if(raw?.ok!==true)fail('The invitation could not be confirmed.',502);
  return {invite:normalizeAccountInvite(raw.invite),resent:raw.resent===true,account:text(raw.account)};
 }
 invite(workspaceId,draft){
  return this.call({action:'invite',workspaceId,...accountInviteDraft(draft)});
 }
 resend(workspaceId,invite){
  return this.call({action:'invite',workspaceId,email:invite.email,displayName:invite.displayName,
   department:invite.department,jobTitle:invite.jobTitle,workspaceRole:invite.workspaceRole});
 }
 cancel(invite){
  return this.call({action:'cancel',inviteId:invite.id});
 }
}
