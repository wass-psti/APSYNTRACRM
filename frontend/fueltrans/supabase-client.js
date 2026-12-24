import {buildScopedCollectionQuery,verifyScopedCollectionRows} from './collection-scope20.js';
// Dependency-free browser adapter. Publishable key is safe for public clients; RLS enforces access.
import {SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY} from '../config.js';
export const CONFIG=Object.freeze({url:SUPABASE_URL,publishableKey:SUPABASE_PUBLISHABLE_KEY});
let host=null;
export function connectFuelTrans(context){host=context;return ()=>{if(host===context)host=null;};}
// Preserve existing board permissions; only native FuelTrans edit operations
// may use a signed, workspace-bound receipt from the same server RLS gate.
async function fuelTransPermission(context,required){
 if(await context.api.allowed(context.boardId,required))return true;
 if(required!=='edit')return false;
 try{
  const receipt=await context.api.rpc('apsyntra_fueltrans_native_edit_access',{p_workspace_id:context.workspaceId});
  return receipt?.contract==='cp-native-access-split-02d2-v1'&&
   receipt.workspaceId===context.workspaceId&&receipt.allowed===true;
 }catch(error){
  // The candidate is intentionally inactive until production approval.
  // A missing RPC retains the old denial; other failures remain visible.
  if(error?.code==='PGRST202')return false;
  throw error;
 }
}
async function hostSession(required='view',context=host){
 const mountedContext=context===host;
 const isCurrent=()=>Boolean(context&&context.isCurrent()&&(!mountedContext||host===context));
 if(!isCurrent())throw Error('Open FuelTrans from its authorized CRM board.')
 // Only board identity is needed. Do not load generic item pages as part of
 // a native domain read or a write preflight. Retry a transient invalidation
 // once, before any mutation is transmitted, and only in the same host.
 for(let attempt=0;attempt<2;attempt++){
  if(!isCurrent())throw Error('FuelTrans access changed.');
  const user=await context.auth.getVerifiedUser();
  if(!isCurrent()||user.id!==context.userId)throw Error('FuelTrans board access changed. Reopen the board.');
  let access,board,allowed,moduleAllowed;
  try{
   [access,board,allowed,moduleAllowed]=await Promise.all([
    context.api.context(),
    context.api.board(context.boardId,{complete:false,includeItems:false}),
    fuelTransPermission(context,required),
    context.api.rpc('has_module_access',{p_module_id:'fueltrans'})
   ]);
  }catch(error){
   if(attempt===0&&error?.code==='BOARD_READ_INVALIDATED'&&isCurrent())continue;
   throw error;
  }
  if(!isCurrent()||user.id!==context.userId||access.user_id!==user.id||access.workspace_id!==context.workspaceId||board.board?.workspace_id!==context.workspaceId||board.board?.name!=='FuelTrans Standalone'||!allowed||moduleAllowed!==true)
   throw Error('FuelTrans board access changed. Reopen the board.');
  const token=await context.auth.token();
  if(!isCurrent())throw Error('FuelTrans access changed.');
  return {access_token:token,user,workspaceId:context.workspaceId};
 }
}
const UUID_RE=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const seconds=()=>Math.floor(Date.now()/1000);
const headers=(token,extra={})=>({apikey:CONFIG.publishableKey,...(token?{Authorization:`Bearer ${token}`}:{}),Accept:'application/json',...extra});
export function clearSession(){}
export function restoreSession(){return null;}
// Race authorization only. A late permission result must never dispatch a write.
async function stationAccess01(context,write){
 if(!context?.isCurrent()||context!==host)throw Error('FuelTrans access changed.');
 let timer;
 try{
  const [session,allowed]=await Promise.race([
   Promise.all([currentSession('view',context),write?fuelTransPermission(context,'edit'):true]),
   new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(write
    ?'Access check timed out. No station was sent. Re-enter any password before retrying.'
    :'Station list access timed out. Refresh the registry.')),10000);})
  ]);
  if(!allowed)throw Error('Board editing permission is required.');
  if(!session||context!==host||!context.isCurrent()||session.workspaceId!==context.workspaceId)throw Error('FuelTrans access changed.');
  return session.access_token;
 }finally{clearTimeout(timer);}
}
async function request(url,{method='GET',token=null,body,extra={},timeout=15000,context=host}={}){
 const parsed=new URL(url),mountedContext=context===host;
 const isCurrent=()=>Boolean(context&&context.isCurrent()&&(!mountedContext||host===context));
 if(!isCurrent())throw Error('FuelTrans view is no longer active.');
 if(parsed.pathname.startsWith('/rest/')){
  const workspace=body?.workspace_id||body?.p_workspace_id||parsed.searchParams.get('workspace_id')?.replace(/^eq\./,'')||(/^\/rest\/v1\/rpc\/fueltrans_(station_|technician_analytics_|downtime_rates_|role_roster_v1$|shift_attendance_v[12]$|next_ticket_number_v1$)/.test(parsed.pathname)?parsed.searchParams.get('p_workspace_id'):undefined);
  if(workspace!==context.workspaceId)throw Error('FuelTrans workspace does not match the active board.');
  if(parsed.pathname==='/rest/v1/rpc/fueltrans_station_save_v1'&&method==='POST'){
   token=await stationAccess01(context,true);
  }else if(method!=='GET'&&!await fuelTransPermission(context,parsed.pathname.endsWith('/fueltrans_memberships')?'manage':'edit'))throw Error('Board editing permission is required.');
  if(!isCurrent())throw Error('FuelTrans access changed.');
 }
const ctrl=new AbortController();const timer=setTimeout(()=>ctrl.abort(),timeout);try{const r=await fetch(url,{method,signal:ctrl.signal,headers:{...headers(token,{'Content-Type':'application/json',...extra})},...(body!==undefined?{body:JSON.stringify(body)}:{})});let data=null;const ct=r.headers.get('content-type')||'';if(r.status!==204){const raw=await r.text();if(raw){try{data=JSON.parse(raw);}catch{data=raw;}}}
 if(!r.ok){const detail=typeof data==='object'&&data?(data.message||data.msg||data.error_description||data.error):null;const e=Error(typeof detail==='string'?detail:`Request failed (${r.status})`);e.status=r.status;if(typeof data?.code==='string')e.code=data.code;throw e;}
 if(!isCurrent())throw Error('FuelTrans view changed while loading.');
 if(method!=='GET'&&parsed.pathname.startsWith('/rest/v1/')){
  try{context.onMutation?.();}catch{/* Cross-window hints never change the write receipt. */}
 }
 return {data,range:r.headers.get('content-range'),status:r.status};}catch(e){if(e.name==='AbortError')throw Error('Supabase request timed out.');throw e;}finally{clearTimeout(timer);}}
export async function currentSession(required='view',context=host){return hostSession(required,context);}
export async function verifiedUser(){const s=await currentSession();return s?.user??null;}
export async function signOut(){clearSession();}
const ALLOWED=new Set(['fueltrans_memberships','fueltrans_tickets','fueltrans_user_state']);
async function db(table,query,{method='GET',body,extra={},context=host}={}){
 if(!ALLOWED.has(table))throw Error('Disallowed table.');
 const s=await currentSession('view',context);if(!s)throw Error('Authentication required.');
 const url=`${CONFIG.url}/rest/v1/${table}?${query}`;
 try{return await request(url,{method,body,token:s.access_token,extra,context});}
 catch(e){
  if(e.status!==401)throw e;

  // The host owns the embedded session. An expired read token is refreshed
  // through the authenticated host handshake, never through a second login.
  // Do not replay mutations: their outcome may be uncertain.

  if(method!=='GET')throw Error('FuelTrans session expired during a write. Refresh the page and verify the record before retrying.');
  const renewed=await hostSession('view',context);
  if(renewed.user.id!==s.user.id)throw Error('Host identity changed. Reload FuelTrans before continuing.');
  try{return await request(url,{method,body,token:renewed.access_token,extra,context});}
  catch(retryError){
   if(retryError.status===401){throw Error('APSYNTRA CRM session is no longer authorized. Reload the host session.');}
   throw retryError;
  }
 }
}
export async function select(table,query){const {data}=await db(table,query);if(!Array.isArray(data))throw Error('Invalid database response.');return data;}
export async function listTickets(query){const {data,range}=await db('fueltrans_tickets',query,{extra:{Prefer:'count=exact'}});if(!Array.isArray(data))throw Error('Invalid tickets response.');return {rows:data,totalRange:range};}

/** Read-only native global-search projection. Uses the same FuelTrans host
 * handshake, PostgREST client, table allowlist and RLS as the mounted module.
 * The projection deliberately excludes payload, reporter identities and notes.
 */
export async function searchFuelTransTickets(context,{query,limit=20}={}){
 const term=String(query||'').trim().slice(0,80);
 if(term.length<2)return [];
 if(!context||typeof context.isCurrent!=='function'||
    !Number.isSafeInteger(limit)||limit<1||limit>20)
  throw Error('Invalid FuelTrans search context.');
 const safe=term.replace(/[%*(),.\\]/g,'').trim();
 if(!safe)return [];
 const params=new URLSearchParams({
  select:'workspace_id,id,ticket_number,client_code,status,created_at,updated_at',
  workspace_id:`eq.${context.workspaceId}`,archived:'eq.false',
  order:'updated_at.desc,id.desc',limit:String(limit),
  or:`(ticket_number.ilike.*${safe}*,client_code.ilike.*${safe}*)`
 });
 const {data}=await db('fueltrans_tickets',params.toString(),{context});
 if(!Array.isArray(data)||data.length>limit)throw Error('Invalid FuelTrans search response.');
 return data.filter(row=>row.workspace_id===context.workspaceId&&
  typeof row.id==='string'&&typeof row.ticket_number==='string'&&
  typeof row.status==='string').map(row=>({
   id:row.id,ticketNumber:row.ticket_number,clientCode:row.client_code,
   status:row.status,createdAt:row.created_at,updatedAt:row.updated_at
  }));
}

export async function insertTicket(row){const {data}=await db('fueltrans_tickets','',{method:'POST',body:row,extra:{Prefer:'return=representation'}});if(!Array.isArray(data)||data.length!==1)throw Error('Ticket creation was not confirmed.');return data[0];}
export async function countTickets(workspaceId,status){const q=new URLSearchParams({select:'id',workspace_id:`eq.${workspaceId}`,archived:'eq.false'});if(status)q.set('status',`eq.${status}`);q.set('limit','1');const {data,range}=await db('fueltrans_tickets',q.toString(),{extra:{Prefer:'count=exact'}});const m=/\/(\d+)$/.exec(range||'');if(!m)throw Error('Supabase did not return an exact count.');return Number(m[1]);}
export async function readTicket(workspaceId,id){const q=new URLSearchParams({select:'workspace_id,id,ticket_number,client_code,created_by,assigned_l1,assigned_l2,status,archived,payload,created_at,updated_at',workspace_id:`eq.${workspaceId}`,id:`eq.${id}`,limit:'1'});const rows=await select('fueltrans_tickets',q.toString());return rows[0]||null;}
// Checkpoint 23: separately allowlisted server RPCs. Never expose generic RPC execution.
const TICKET_RPC23=Object.freeze({
 fueltrans_soft_delete_ticket_v1:new Set(['p_workspace_id','p_ticket_id','p_expected_updated_at']),
 fueltrans_restore_deleted_ticket_v1:new Set(['p_workspace_id','p_ticket_id']),
 fueltrans_deleted_ticket_page_v1:new Set(['p_workspace_id','p_offset','p_limit','p_search']),
 fueltrans_permanently_delete_ticket_v1:new Set(['p_workspace_id','p_ticket_id','p_expected_deleted_at'])
});
export async function callTicketDeletionRpc(name,payload){
 const allow=TICKET_RPC23[name];
 if(!allow||!payload||Object.keys(payload).length!==allow.size||Object.keys(payload).some(key=>!allow.has(key)))throw Error('Unexpected ticket deletion RPC request.');
 const s=await currentSession();if(!s)throw Error('Authentication required.');
 const {data}=await request(`${CONFIG.url}/rest/v1/rpc/${name}`,{method:'POST',token:s.access_token,body:payload});
 if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Database did not acknowledge the operation. Do not automatically repeat.');
 return data;
}
// Checkpoint 04: explicitly bounded table access; every request carries a verified session.
for(const table of ['fueltrans_notifications','fueltrans_sessions','fueltrans_audit_events','fueltrans_activity_v1'])ALLOWED.add(table);
export async function readCollection(table,workspaceId,{selectFields='*',page=0,limit=25,extra={}}={}){
 if(!ALLOWED.has(table))throw Error('Disallowed table.');
 const query=buildScopedCollectionQuery(table,workspaceId,{selectFields,page,limit,extra});
 return verifyScopedCollectionRows(await select(table,query),workspaceId);
}
export async function updateTicket({workspaceId,id,expectedUpdatedAt,patch}){
 if(!/^[a-f0-9-]{36}$/i.test(String(workspaceId)))throw Error('Invalid workspace.');
 if(!/^[a-z0-9][a-z0-9._:-]{0,119}$/i.test(String(id))||!expectedUpdatedAt||!Number.isFinite(Date.parse(expectedUpdatedAt)))throw Error('Missing ticket or concurrency token.');
 const keys=Object.keys(patch||{});const allowed=['updated_at','status','archived','assigned_l1','assigned_l2','payload'];
 if(keys.length!==allowed.length||!keys.every(k=>allowed.includes(k))||!allowed.every(k=>keys.includes(k)))throw Error('Unexpected ticket patch fields.');
 const q=new URLSearchParams({workspace_id:`eq.${workspaceId}`,id:`eq.${id}`,updated_at:`eq.${expectedUpdatedAt}`,select:'workspace_id,id,status,updated_at,archived,payload'});
 const {data}=await db('fueltrans_tickets',q.toString(),{method:'PATCH',body:patch,extra:{Prefer:'return=representation'}});
 if(!Array.isArray(data)||data.length!==1)throw Error('Ticket changed or access denied; refresh before retrying.');
 const confirmed=data[0];
 if(confirmed.workspace_id!==workspaceId||String(confirmed.id)!==String(id)||
    confirmed.status!==patch.status||confirmed.archived!==patch.archived)
  throw Error('Ticket update confirmation did not match the requested record and state. Refresh before retrying; do not replay the write automatically.');
 return confirmed;
}
export async function updateFuelTransMembership({workspaceId,userId,expectedUpdatedAt,changes}){
 const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
 if(!uuid.test(String(workspaceId))||!uuid.test(String(userId))||!Number.isFinite(Date.parse(expectedUpdatedAt)))throw Error('Invalid membership update identity/version.');
 if(!changes||Object.keys(changes).sort().join(',')!=='client_code,enabled,role,status')throw Error('Unexpected membership patch fields.');
 const q=new URLSearchParams({workspace_id:`eq.${workspaceId}`,user_id:`eq.${userId}`,updated_at:`eq.${expectedUpdatedAt}`,select:'workspace_id,user_id,role,status,enabled,client_code,updated_at'});
 const {data}=await db('fueltrans_memberships',q.toString(),{method:'PATCH',body:{...changes,updated_at:new Date().toISOString()},extra:{Prefer:'return=representation'}});
 if(!Array.isArray(data)||data.length!==1)throw Error('Membership changed or permission denied. Refresh and retry.');
 const row=data[0];
 if(row.workspace_id!==workspaceId||row.user_id!==userId||
    row.role!==changes.role||row.status!==changes.status||row.enabled!==changes.enabled||
    row.client_code!==changes.client_code||!Number.isFinite(Date.parse(row.updated_at)))
  throw Error('Membership write outcome unverified. Refresh before retrying; do not replay the write automatically.');
 return row;
}
// CP-FT-NOTIFY-29 / CP-FT-PRESENCE-29: bounded writes to the two tables that had
// policies but no writer. Both are scoped to the caller's own identity; RLS stays
// authoritative and neither accepts caller-supplied field sets.
const UUID29=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NOTIFY_FIELDS29='created_by,message,recipient_scope,recipient_user_id,ticket_id,workspace_id';
export async function insertTicketNotifications(rows){
 if(!Array.isArray(rows)||!rows.length||rows.length>50)throw Error('Invalid notification batch.');
 for(const row of rows){
  if(!row||Object.keys(row).sort().join(',')!==NOTIFY_FIELDS29)throw Error('Unexpected notification fields.');
  if(!UUID29.test(String(row.workspace_id))||!UUID29.test(String(row.recipient_user_id))||!UUID29.test(String(row.created_by)))throw Error('Invalid notification identity.');
  if(row.recipient_scope!=='user'||typeof row.message!=='string'||!row.message.trim()||row.message.length>300)throw Error('Invalid notification content.');
 }
 const {data}=await db('fueltrans_notifications','',{method:'POST',body:rows,extra:{Prefer:'return=minimal'}});
 return data;
}
export async function startSession29({workspaceId,sessionId,userId}){
 if(!UUID29.test(String(workspaceId))||!UUID29.test(String(sessionId))||!UUID29.test(String(userId)))throw Error('Invalid session identity.');
 await db('fueltrans_sessions','',{method:'POST',body:{workspace_id:workspaceId,session_id:sessionId,user_id:userId},extra:{Prefer:'return=minimal'}});
 return true;
}
/** Heartbeat or clean close; scoped to this workspace, session and owner. */
export async function touchSession29({workspaceId,sessionId,userId,ended=false}){
 if(!UUID29.test(String(workspaceId))||!UUID29.test(String(sessionId))||!UUID29.test(String(userId)))throw Error('Invalid session identity.');
 const now=new Date().toISOString();
 const q=new URLSearchParams({workspace_id:`eq.${workspaceId}`,session_id:`eq.${sessionId}`,user_id:`eq.${userId}`});
 await db('fueltrans_sessions',q.toString(),{method:'PATCH',body:ended?{last_activity:now,terminated_at:now}:{last_activity:now},extra:{Prefer:'return=minimal'}});
 return true;
}
export async function markNotificationRead(workspaceId,id,userId){
 const q=new URLSearchParams({workspace_id:`eq.${workspaceId}`,id:`eq.${id}`,recipient_user_id:`eq.${userId}`,read_at:'is.null',select:'id,read_at'});
 const {data}=await db('fueltrans_notifications',q.toString(),{method:'PATCH',body:{read_at:new Date().toISOString()},extra:{Prefer:'return=representation'}});
 if(!Array.isArray(data)||data.length!==1)throw Error('Notification unavailable or already read.');return data[0];
}

// Per-user private draft persistence. RLS additionally enforces user_id = auth.uid().
export async function readBugDraftState(workspaceId,userId){
 const s=await currentSession();if(!s||s.user.id!==userId)throw Error('Identity mismatch.');
 const q=new URLSearchParams({select:'value,revision',workspace_id:`eq.${workspaceId}`,user_id:`eq.${userId}`,state_key:'eq.standalone_bug_reports_v1',limit:'1'});
 const rows=await select('fueltrans_user_state',q.toString());return rows[0]||null;
}
export async function saveBugDraftState(workspaceId,userId,expectedRevision,items){
 const s=await currentSession();if(!s||s.user.id!==userId)throw Error('Identity mismatch.');
 if(!/^[a-f0-9-]{36}$/i.test(workspaceId)||!Number.isSafeInteger(expectedRevision)||expectedRevision<0||!Array.isArray(items)||items.length>200)throw Error('Invalid draft state.');
 const key='standalone_bug_reports_v1';
 if(expectedRevision===0){
  const body={workspace_id:workspaceId,user_id:userId,state_key:key,revision:1,value:{items}};
  const {data}=await db('fueltrans_user_state','',{method:'POST',body,extra:{Prefer:'return=representation'}});
  if(!Array.isArray(data)||data.length!==1)throw Error('Draft creation not confirmed.');return data[0];
 }
 const q=new URLSearchParams({workspace_id:`eq.${workspaceId}`,user_id:`eq.${userId}`,state_key:`eq.${key}`,revision:`eq.${expectedRevision}`,select:'value,revision'});
 const {data}=await db('fueltrans_user_state',q.toString(),{method:'PATCH',body:{value:{items},revision:expectedRevision+1},extra:{Prefer:'return=representation'}});
 if(!Array.isArray(data)||data.length!==1)throw Error('Draft state changed or write denied. Refresh before retrying.');return data[0];
}

export async function readAllTicketsForSnapshot(workspaceId,offset,limit){
 if(!/^[a-f0-9-]{36}$/i.test(workspaceId)||!Number.isInteger(offset)||offset<0||!Number.isInteger(limit)||limit<1||limit>100)throw Error('Invalid export query.');
 const q=new URLSearchParams({select:'workspace_id,id,ticket_number,client_code,created_by,assigned_l1,assigned_l2,status,archived,payload,created_at,updated_at',workspace_id:`eq.${workspaceId}`,order:'id.asc',offset:String(offset),limit:String(limit)});
 return select('fueltrans_tickets',q.toString());
}
export async function countAllTicketsForSnapshot(workspaceId){
 const q=new URLSearchParams({select:'id',workspace_id:`eq.${workspaceId}`,limit:'1'});
 const {range}=await db('fueltrans_tickets',q.toString(),{extra:{Prefer:'count=exact'}});
 const match=/\/(\d+)$/.exec(range||'');if(!match)throw Error('No authoritative ticket count.');return Number(match[1]);
}

// Checkpoint 08: optional shared issue and trusted history contract. Requires reviewed SQL migration.
for(const table of ['fueltrans_issue_reports','fueltrans_ticket_events_v2'])ALLOWED.add(table);
const UUID08=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISSUE_STATES08=new Set(['New','Investigating','Under Fix','Resolved']);
export async function submitSharedIssue({workspaceId,sourceDraftId,title,description,steps='',severity}){
 if(typeof title!=='string'||title.trim().length<5||title.trim().length>160||typeof description!=='string'||description.trim().length<10||description.trim().length>6000||typeof steps!=='string'||steps.length>4000||!['low','medium','high','critical'].includes(severity))throw Error('Invalid shared issue fields.');
 const s=await currentSession();if(!s||!UUID08.test(String(workspaceId))||!UUID08.test(String(sourceDraftId)))throw Error('Authenticated issue identity required.');
 const body={workspace_id:workspaceId,created_by:s.user.id,source_draft_id:sourceDraftId,title:title.trim(),description:description.trim(),steps,severity};
 const {data}=await db('fueltrans_issue_reports','',{method:'POST',body,extra:{Prefer:'return=representation'}});
 if(!Array.isArray(data)||data.length!==1||data[0].created_by!==s.user.id||data[0].workspace_id!==workspaceId)throw Error('IT issue submission was not confirmed.');
 return data[0];
}
export async function readSharedIssues(workspaceId,{page=0,ownerId=null}={}){
 if(!UUID08.test(String(workspaceId))||!Number.isInteger(page)||page<0||page>10000||ownerId!==null&&!UUID08.test(String(ownerId)))throw Error('Invalid shared issue query.');
 const q=new URLSearchParams({select:'id,workspace_id,created_by,source_draft_id,title,description,steps,severity,status,triage_note,created_at,updated_at',workspace_id:`eq.${workspaceId}`,order:'created_at.desc',limit:'50',offset:String(page*50)});
 if(ownerId!==null)q.set('created_by',`eq.${ownerId}`);
 return select('fueltrans_issue_reports',q.toString());
}
export async function triageSharedIssue({workspaceId,id,expectedUpdatedAt,status,triageNote=''}){
 if(!UUID08.test(String(workspaceId))||!UUID08.test(String(id))||!Number.isFinite(Date.parse(expectedUpdatedAt))||!ISSUE_STATES08.has(status)||typeof triageNote!=='string'||triageNote.length>4000)throw Error('Invalid issue triage request.');
 const q=new URLSearchParams({select:'id,workspace_id,status,updated_at',workspace_id:`eq.${workspaceId}`,id:`eq.${id}`,updated_at:`eq.${expectedUpdatedAt}`});
 const {data}=await db('fueltrans_issue_reports',q.toString(),{method:'PATCH',body:{status,triage_note:triageNote},extra:{Prefer:'return=representation'}});
 if(!Array.isArray(data)||data.length!==1||data[0].workspace_id!==workspaceId||data[0].id!==id)throw Error('Issue changed or permission denied; refresh before retrying.');
 return data[0];
}
export async function readTrustedTicketHistory(workspaceId,ticketId,{page=0}={}){
 if(!UUID08.test(String(workspaceId))||!/^[a-z0-9][a-z0-9._:-]{0,119}$/i.test(String(ticketId))||!Number.isInteger(page)||page<0||page>10000)throw Error('Invalid history request.');
 const q=new URLSearchParams({select:'id,ticket_id,workspace_id,actor_user_id,event_type,before_state,after_state,recorded_at',workspace_id:`eq.${workspaceId}`,ticket_id:`eq.${ticketId}`,order:'id.desc',limit:'40',offset:String(page*40)});
 return select('fueltrans_ticket_events_v2',q.toString());
}

// Checkpoint 11: revalidate identity and active role against the database before a ticket mutation.
export async function readFreshFuelTransMembership(workspaceId,userId){
 if(!UUID08.test(String(workspaceId))||!UUID08.test(String(userId)))throw Error('Invalid membership identity.');
 const identity=await verifiedUser();
 if(!identity||identity.id!==userId)throw Error('Session identity changed. Sign in again.');
 const q=new URLSearchParams({select:'workspace_id,user_id,role,client_code,enabled,status,display_name,email',workspace_id:`eq.${workspaceId}`,user_id:`eq.${userId}`,enabled:'eq.true',status:'eq.active',limit:'1'});
 const rows=await select('fueltrans_memberships',q.toString());
 if(rows.length!==1||rows[0].user_id!==userId||rows[0].workspace_id!==workspaceId||rows[0].enabled!==true||rows[0].status!=='active')throw Error('Active FuelTrans membership is no longer available.');
 return rows[0];
}

// Private source CreateTicketTab draft, using a separate fixed state key and CAS revision.
export async function readTicketDraftState(workspaceId,userId){
 if(!UUID08.test(String(workspaceId))||!UUID08.test(String(userId)))throw Error('Invalid private ticket draft identity.');
 const s=await currentSession();if(!s||s.user.id!==userId)throw Error('Draft owner identity mismatch.');
 const q=new URLSearchParams({select:'value,revision',workspace_id:`eq.${workspaceId}`,user_id:`eq.${userId}`,state_key:'eq.standalone_ticket_draft_v1',limit:'1'});
 const rows=await select('fueltrans_user_state',q.toString());
 if(rows.length>1)throw Error('Unexpected duplicate private state.');return rows[0]??null;
}
export async function saveTicketDraftState(workspaceId,userId,revision,draft){
 if(!UUID08.test(String(workspaceId))||!UUID08.test(String(userId))||!Number.isSafeInteger(revision)||revision<0||
 (draft!==null&&(!draft||draft.schemaVersion!==1||typeof draft.savedAt!=='string'||!draft.form)))throw Error('Invalid ticket draft update.');
 const s=await currentSession();if(!s||s.user.id!==userId)throw Error('Draft owner identity mismatch.');
 const value={draft};
 if(revision===0){
  const body={workspace_id:workspaceId,user_id:userId,state_key:'standalone_ticket_draft_v1',revision:1,value};
  const {data}=await db('fueltrans_user_state','',{method:'POST',body,extra:{Prefer:'return=representation'}});
  if(!Array.isArray(data)||data.length!==1||data[0].revision!==1)throw Error('Private ticket draft creation not confirmed.');
  return data[0];
 }
 const q=new URLSearchParams({workspace_id:`eq.${workspaceId}`,user_id:`eq.${userId}`,state_key:'eq.standalone_ticket_draft_v1',revision:`eq.${revision}`,select:'revision,value'});
 const {data}=await db('fueltrans_user_state',q.toString(),{method:'PATCH',body:{revision:revision+1,value},extra:{Prefer:'return=representation'}});
 if(!Array.isArray(data)||data.length!==1||data[0].revision!==revision+1)throw Error('Ticket draft changed in another tab or write was denied. Refresh before saving.');
 return data[0];
}
export async function findActiveTicketDuplicates(scope){
 const {buildTicketDuplicateQuery,projectTicketDuplicates}=await import('./ticket-draft17.js');
 const q=buildTicketDuplicateQuery(scope);
 const rows=await select('fueltrans_tickets',q);
 return projectTicketDuplicates(rows,scope);
}
// CP-FT-STATIONS-01: Station Manager server functions. Each name has a fixed
// parameter set; no generic RPC execution. Passwords come only from the
// audited secret function, one station at a time.
const STATION_RPC01=Object.freeze({
 fueltrans_station_list_v1:new Set(['p_workspace_id']),
 fueltrans_station_secret_v1:new Set(['p_workspace_id','p_station_id']),
 fueltrans_station_save_v1:new Set(['p_workspace_id','p_station','p_expected_revision']),
 fueltrans_station_delete_v1:new Set(['p_workspace_id','p_station_id','p_expected_revision']),
 fueltrans_station_document_add_v1:new Set(['p_workspace_id','p_station_id','p_document']),
 fueltrans_station_document_get_v1:new Set(['p_workspace_id','p_document_id']),
 fueltrans_station_document_delete_v1:new Set(['p_workspace_id','p_document_id']),
 fueltrans_station_variables_save_v1:new Set(['p_workspace_id','p_variables','p_expected_revision'])
});
const STATION_READS01=new Set(['fueltrans_station_list_v1','fueltrans_station_document_get_v1']);
export async function callStationRpc(name,payload){
 const allow=STATION_RPC01[name];
 if(!allow||!payload||Object.keys(payload).length!==allow.size||Object.keys(payload).some(key=>!allow.has(key)))throw Error('Unexpected station request.');
 if(!/^[a-f0-9-]{36}$/i.test(String(payload.p_workspace_id)))throw Error('Invalid workspace.');
 const read=STATION_READS01.has(name);
 const url=`${CONFIG.url}/rest/v1/rpc/${name}`+(read?'?'+new URLSearchParams(payload):'');
 let data;
 if(name==='fueltrans_station_save_v1'){
  try{
   ({data}=await request(url,{method:'POST',body:payload}));
  }catch(error){
   if(error?.message==='Supabase request timed out.'||error instanceof TypeError||error?.status>=500)
    throw Error('Save could not be confirmed. Refresh Station Manager and check the station ID before retrying.');
   throw error;
  }
 }else{
  const context=host;
  const token=name==='fueltrans_station_list_v1'?await stationAccess01(context,false):(await currentSession()).access_token;
  if(context!==host)throw Error('FuelTrans access changed.');
  ({data}=await request(url,read?{token}:{method:'POST',token,body:payload}));
 }
 if(!data||typeof data!=='object'||Array.isArray(data))throw Error('The station registry did not acknowledge the request. Refresh before retrying.');
 return data;
}
// CP-FT-ANALYTICS-01: Analytics & Audit server functions (fixed parameter sets).
const ANALYTICS_RPC01=Object.freeze({
 fueltrans_technician_analytics_v1:{params:new Set(['p_workspace_id','p_from','p_to']),read:true},
 fueltrans_downtime_rates_v1:{params:new Set(['p_workspace_id']),read:true},
 fueltrans_downtime_rates_save_v1:{params:new Set(['p_workspace_id','p_rates','p_expected_revision']),read:false}
});
export async function callAnalyticsRpc(name,payload){
 const spec=ANALYTICS_RPC01[name];
 if(!spec||!payload||Object.keys(payload).some(key=>!spec.params.has(key))||!('p_workspace_id' in payload))throw Error('Unexpected analytics request.');
 if(!UUID08.test(String(payload.p_workspace_id)))throw Error('Invalid workspace.');
 const s=await currentSession();if(!s)throw Error('Authentication required.');
 const query=new URLSearchParams();for(const [k,v] of Object.entries(payload))if(v!==null&&v!==undefined)query.set(k,String(v));
 const url=`${CONFIG.url}/rest/v1/rpc/${name}`+(spec.read?'?'+query:'');
 const {data}=await request(url,spec.read?{token:s.access_token}:{method:'POST',token:s.access_token,body:payload});
 if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Analytics service returned an unexpected response.');
 return data;
}
/** Most recent ticket lifecycle events for the workspace (RLS-scoped), newest first. */
export async function readRecentTicketEvents(workspaceId,{limit=200}={}){
 if(!UUID08.test(String(workspaceId))||!Number.isInteger(limit)||limit<1||limit>500)throw Error('Invalid event request.');
 const q=new URLSearchParams({select:'id,ticket_id,workspace_id,actor_user_id,event_type,before_state,after_state,recorded_at',workspace_id:`eq.${workspaceId}`,order:'id.desc',limit:String(limit)});
 return select('fueltrans_ticket_events_v2',q.toString());
}
// CP-FT-ROLES-01: FuelTrans role configuration (roster read + admin assignment).
const ROLE_RPC01=Object.freeze({
 fueltrans_role_roster_v1:{params:['p_workspace_id'],read:true},
 fueltrans_shift_attendance_v1:{params:['p_workspace_id'],read:true},
 fueltrans_shift_attendance_v2:{params:['p_workspace_id'],read:true},
 fueltrans_role_assign_v1:{params:['p_workspace_id','p_target_user_id','p_role','p_expected_updated_at'],read:false}
});
export async function callRoleRpc(name,payload){
 const spec=ROLE_RPC01[name];
 if(!spec||!payload||Object.keys(payload).sort().join(',')!==[...spec.params].sort().join(','))throw Error('Unexpected role configuration request.');
 if(!UUID08.test(String(payload.p_workspace_id)))throw Error('Invalid workspace.');
 const s=await currentSession();if(!s)throw Error('Authentication required.');
 const url=`${CONFIG.url}/rest/v1/rpc/${name}`+(spec.read?'?'+new URLSearchParams(payload):'');
 const {data}=await request(url,spec.read?{token:s.access_token}:{method:'POST',token:s.access_token,body:payload});
 if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Role configuration returned an unexpected response.');
 return data;
}

// CP-FT-UI-27: authoritative next ticket ID (reads the same counter the insert trigger uses).
export async function readNextTicketNumber(workspaceId,client){
 if(!UUID08.test(String(workspaceId)))throw Error('Invalid workspace.');
 if(!['UNIOIL','ARAMCO','REPHIL','PETRON'].includes(client))throw Error('Unsupported client.');
 const s=await currentSession();if(!s)throw Error('Authentication required.');
 const url=`${CONFIG.url}/rest/v1/rpc/fueltrans_next_ticket_number_v1?`+new URLSearchParams({p_workspace_id:workspaceId,p_client_code:client});
 const {data}=await request(url,{token:s.access_token});
 if(!data||data.contract!=='fueltrans-next-ticket-number-v1'||data.client!==client||typeof data.ticketNumber!=='string')throw Error('Ticket ID preview returned an unexpected response.');
 return data;
}
