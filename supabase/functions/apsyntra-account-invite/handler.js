/** CP-WS-ACCOUNT-INVITE-06: create employee accounts from Manage workspace -> Teams.
 *
 * Every authorization decision is made by SECURITY DEFINER SQL called with the
 * caller's own JWT (apsyntra_account_invite_*). The server secret is used only
 * for the Supabase Auth admin endpoints that send the standard invite email and
 * remove an unaccepted invitee; it never leaves this function.
 */
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL=/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;
const MAX_BODY=4096;
const BAN_DURATION='876000h';
// Postgres error codes raised by the invitation SQL, as HTTP statuses.
const SQL_STATUS=new Map([['42501',403],['22023',400],['23505',409],['23514',409],['P0001',429]]);

export class InviteError extends Error{
 constructor(status,message,code='ACCOUNT_INVITE_FAILED'){super(message);this.status=status;this.code=code;}
}
const text=v=>typeof v==='string'?v.trim():'';
const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v:null;
async function payload(response){
 const body=await response.text();
 if(!body)return null;
 try{return JSON.parse(body);}catch{return body;}
}
export function allowedOrigins(value){
 return new Set(String(value||'').split(',').map(item=>item.trim()).filter(Boolean));
}
function headersFor(request,origins){
 const headers=new Headers({'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});
 const origin=request.headers.get('origin')?.trim()||'';
 if(origin&&origins.has(origin)){
  headers.set('Access-Control-Allow-Origin',origin);headers.set('Vary','Origin');
  headers.set('Access-Control-Allow-Headers','authorization, apikey, content-type');
  headers.set('Access-Control-Allow-Methods','POST, OPTIONS');
 }
 return headers;
}
/** Admin headers: new sb_secret_* keys go only in apikey; legacy JWT keys also as Bearer. */
export function adminHeaders(secret){
 const headers={apikey:secret,'Content-Type':'application/json'};
 if(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(secret))headers.Authorization='Bearer '+secret;
 return headers;
}
/** Validate the request body. Unknown actions and fields outside the contract are refused. */
export function parseInviteRequest(body){
 const b=record(body);
 if(!b)throw new InviteError(400,'A JSON object is required.','ACCOUNT_INVITE_VALIDATION');
 const action=text(b.action);
 if(action==='cancel'){
  const inviteId=text(b.inviteId);
  if(!UUID.test(inviteId))throw new InviteError(400,'A valid invitation is required.','ACCOUNT_INVITE_VALIDATION');
  return {action,inviteId};
 }
 if(action!=='invite')throw new InviteError(400,'Unknown action.','ACCOUNT_INVITE_VALIDATION');
 const workspaceId=text(b.workspaceId),email=text(b.email).toLowerCase(),displayName=text(b.displayName);
 const department=text(b.department),jobTitle=text(b.jobTitle),workspaceRole=text(b.workspaceRole)||'member';
 if(!UUID.test(workspaceId))throw new InviteError(400,'A valid workspace is required.','ACCOUNT_INVITE_VALIDATION');
 if(!EMAIL.test(email)||email.length>254)throw new InviteError(400,'Enter a valid work email address.','ACCOUNT_INVITE_VALIDATION');
 if(displayName.length<2||displayName.length>120)throw new InviteError(400,'Enter the employee\u2019s full name.','ACCOUNT_INVITE_VALIDATION');
 if(department.length>80||jobTitle.length>80)throw new InviteError(400,'Department and job title must be 80 characters or fewer.','ACCOUNT_INVITE_VALIDATION');
 if(!['admin','member','viewer'].includes(workspaceRole))throw new InviteError(400,'Choose Admin, Member or Viewer.','ACCOUNT_INVITE_VALIDATION');
 return {action,workspaceId,email,displayName,department:department||null,jobTitle:jobTitle||null,workspaceRole};
}

export function createAccountInviteHandler({fetch,environment}){
 const env=environment,origins=allowedOrigins(env.allowedOrigins);
 const respond=(request,status,body)=>new Response(JSON.stringify(body),{status,headers:headersFor(request,origins)});
 async function verifyCaller(request){
  const authorization=request.headers.get('authorization')?.trim()||'';
  if(!/^Bearer [A-Za-z0-9._-]{20,8192}$/.test(authorization))throw new InviteError(401,'Sign in again to add employees.','ACCOUNT_INVITE_AUTH');
  const response=await fetch(env.supabaseUrl+'/auth/v1/user',{headers:{apikey:env.publishableKey,Authorization:authorization},signal:AbortSignal.timeout(10000)});
  const user=record(await payload(response));
  if(!response.ok||!UUID.test(text(user?.id))||!user?.email_confirmed_at)throw new InviteError(401,'Sign in again to add employees.','ACCOUNT_INVITE_AUTH');
  return authorization;
 }
 async function rpc(authorization,name,args){
  const response=await fetch(env.supabaseUrl+'/rest/v1/rpc/'+name,{method:'POST',
   headers:{apikey:env.publishableKey,Authorization:authorization,'Content-Type':'application/json',Accept:'application/json'},
   body:JSON.stringify(args),signal:AbortSignal.timeout(15000)});
  const body=await payload(response);
  if(!response.ok){
   const error=record(body);
   const status=SQL_STATUS.get(text(error?.code))||(response.status===401?401:502);
   // SQL messages are written for people; anything else stays generic.
   const message=SQL_STATUS.has(text(error?.code))&&text(error?.message)?text(error.message):'The invitation could not be completed.';
   throw new InviteError(status,message,status===403?'ACCOUNT_INVITE_DENIED':'ACCOUNT_INVITE_REFUSED');
  }
  return record(body);
 }
 async function sendAuthInvite(email,displayName){
  const url=env.supabaseUrl+'/auth/v1/invite?redirect_to='+encodeURIComponent(env.redirectTo);
  const response=await fetch(url,{method:'POST',headers:adminHeaders(env.serverSecretKey),
   body:JSON.stringify({email,data:{display_name:displayName}}),signal:AbortSignal.timeout(20000)});
  const body=record(await payload(response));
  if(!response.ok){
   if(response.status===422)throw new InviteError(409,'This email already has an APSYNTRA account.','ACCOUNT_INVITE_EXISTS');
   if(response.status===429)throw new InviteError(429,'Too many emails were sent. Try again later.','ACCOUNT_INVITE_RATE_LIMITED');
   throw new InviteError(502,'Supabase Auth could not send the invitation email.','ACCOUNT_INVITE_EMAIL_FAILED');
  }
  const userId=text(body?.id||body?.user?.id);
  if(!UUID.test(userId)||text(body?.email||body?.user?.email).toLowerCase()!==email)
   throw new InviteError(502,'Supabase Auth returned an unexpected account.','ACCOUNT_INVITE_EMAIL_FAILED');
  return userId;
 }
 async function removeUnacceptedUser(userId){
  const headers=adminHeaders(env.serverSecretKey);
  const base=env.supabaseUrl+'/auth/v1/admin/users/'+encodeURIComponent(userId);
  const current=await fetch(base,{headers,signal:AbortSignal.timeout(10000)});
  const user=record(await payload(current));
  if(!current.ok)return current.status===404?'removed':'kept';
  // Never touch an account its owner has already set up.
  if(user?.email_confirmed_at)return 'kept';
  const removed=await fetch(base,{method:'DELETE',headers,signal:AbortSignal.timeout(10000)});
  if(removed.ok)return 'removed';
  const banned=await fetch(base,{method:'PUT',headers,body:JSON.stringify({ban_duration:BAN_DURATION}),signal:AbortSignal.timeout(10000)});
  return banned.ok?'blocked':'kept';
 }
 return async request=>{
  const origin=request.headers.get('origin')?.trim()||'';
  if(request.method==='OPTIONS'){
   if(origin&&!origins.has(origin))return respond(request,403,{ok:false,code:'ACCOUNT_INVITE_ORIGIN',message:'Origin is not allowed.'});
   return new Response(null,{status:204,headers:headersFor(request,origins)});
  }
  if(request.method!=='POST')return respond(request,405,{ok:false,code:'ACCOUNT_INVITE_METHOD',message:'POST is required.'});
  if(origin&&!origins.has(origin))return respond(request,403,{ok:false,code:'ACCOUNT_INVITE_ORIGIN',message:'Origin is not allowed.'});
  try{
   if(!(request.headers.get('content-type')||'').toLowerCase().includes('application/json'))
    throw new InviteError(415,'Content-Type must be application/json.','ACCOUNT_INVITE_VALIDATION');
   const raw=await request.text();
   if(raw.length>MAX_BODY)throw new InviteError(413,'Request too large.','ACCOUNT_INVITE_VALIDATION');
   let parsed;try{parsed=JSON.parse(raw);}catch{throw new InviteError(400,'A JSON object is required.','ACCOUNT_INVITE_VALIDATION');}
   const input=parseInviteRequest(parsed);
   const authorization=await verifyCaller(request);
   if(input.action==='cancel'){
    const invite=await rpc(authorization,'apsyntra_account_invite_cancel_v1',{p_invite_id:input.inviteId});
    const account=UUID.test(text(invite?.userId))?await removeUnacceptedUser(invite.userId):'none';
    return respond(request,200,{ok:true,invite,account});
   }
   const prepared=await rpc(authorization,'apsyntra_account_invite_prepare_v1',{
    p_workspace_id:input.workspaceId,p_email:input.email,p_display_name:input.displayName,
    p_department:input.department,p_job_title:input.jobTitle,p_workspace_role:input.workspaceRole});
   if(!UUID.test(text(prepared?.id))||text(prepared?.email)!==input.email)
    throw new InviteError(502,'The invitation could not be prepared.','ACCOUNT_INVITE_REFUSED');
   // A resend keeps the details first entered; the invitation record is authoritative.
   const userId=await sendAuthInvite(prepared.email,text(prepared.displayName)||input.displayName);
   const invite=await rpc(authorization,'apsyntra_account_invite_attach_v1',{p_invite_id:prepared.id,p_user_id:userId});
   return respond(request,200,{ok:true,invite,resent:prepared.resend===true});
  }catch(error){
   const status=Number.isInteger(error?.status)?error.status:500;
   return respond(request,status,{ok:false,code:error?.code||'ACCOUNT_INVITE_FAILED',
    message:error instanceof InviteError?error.message:'The invitation could not be completed.'});
  }
 };
}
