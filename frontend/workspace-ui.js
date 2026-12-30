import {isOverlayDismissClick} from './form-dismissal.js';
/** Signed workspace catalog and lifecycle interface (CP-WS-MGMT-01: Monday-style UI).
 * Discovery and creation use separately authorized server contracts; selection,
 * configuration and invitation delivery retain their explicit safety boundaries.
 * No fabricated memberships, independent auth or browser-persisted scope.
 */
import {lucideMarkup} from './lucide-icons.js?v=cp-ws-mgmt-01';
import {validUuid} from './data.js';
import {workspaceCreatorUiAllowed} from './ws10-ownership.js';

export const WS01_DISCOVERY_ENABLED=true;
export const WS01_CREATION_ENABLED=true;
export const WS01_SWITCHING_ENABLED=true;
const INVITE_ROLES=new Set(['admin','member','viewer']);
const TABS=new Set(['all','recent','owner','member','collaborator']);
const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({
 '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
}[c]));
// Icon keys come only from this module. Workspace labels always pass through escape.
function workspaceIcon(name){
 return '<svg class="ws01-icon lucide" data-lucide-icon="'+name+'" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+lucideMarkup(name)+'</svg>';
}
const workspaceFromSignedContext=({id,name}={})=>
 validUuid(id)&&typeof name==='string'&&name.trim()?
  Object.freeze({id,name:name.trim().slice(0,120),relation:'member',
   active:true,verifiedScope:'SIGNED_CURRENT_ONLY'}):null;
export function workspaceCatalog(current){
 const row=workspaceFromSignedContext(current);
 return Object.freeze({
  status:row?'CURRENT_WORKSPACE_ONLY':'UNAVAILABLE',
  rows:row?Object.freeze([row]):Object.freeze([]),
  canCreate:false,canSwitch:false,canDiscoverAll:false
 });
}
/** Strict parser for the existing signed, membership-scoped wm_ws01_list RPC.
 * Its response cannot authorize a workspace switch or direct table access. */
export function normalizeServerWorkspaceCatalog(raw,{userId,workspaceId}={}){
 const rows=raw?.rows;
 const safe=Array.isArray(rows)&&rows.length>0&&rows.length<=100&&
  raw?.schemaVersion===1&&validUuid(userId)&&validUuid(workspaceId)&&
  raw.userId===userId&&raw.activeWorkspaceId===workspaceId;
 if(!safe)return {status:'INVALID',rows:[],canCreate:false,canSwitch:false,canDiscoverAll:false};
 const seen=new Set();
 const normalized=[];
 for(const row of rows){
  if(!validUuid(row?.id)||seen.has(row.id)||
    typeof row.name!=='string'||!row.name.trim()||row.name.length>120||
    !['owner','member','collaborator'].includes(row.relation)||
    !['open','closed'].includes(row.privacy)||typeof row.active!=='boolean'||
    row.active!==(row.id===workspaceId))
   return {status:'INVALID',rows:[],canCreate:false,canSwitch:false,canDiscoverAll:false};
  seen.add(row.id);
  normalized.push(Object.freeze({id:row.id,name:row.name.trim(),relation:row.relation,
   privacy:row.privacy,active:row.active,verifiedScope:'SIGNED_MEMBER_RPC'}));
 }
 if(!seen.has(workspaceId))
  return {status:'INVALID',rows:[],canCreate:false,canSwitch:false,canDiscoverAll:false};
 return Object.freeze({status:'SIGNED_MEMBER_DISCOVERY',
  rows:Object.freeze(normalized),canCreate:false,canSwitch:false,canDiscoverAll:false});
}
export function visibleWorkspaces(catalog,{tab='all',query=''}={}){
 const segment=TABS.has(tab)?tab:'all';
 const term=String(query||'').trim().toLocaleLowerCase().slice(0,120);
 return (Array.isArray(catalog?.rows)?catalog.rows:[]).filter(w=>
  (w?.verifiedScope==='SIGNED_CURRENT_ONLY'||w?.verifiedScope==='SIGNED_MEMBER_RPC')&&
  validUuid(w.id)&&
  (segment==='all'||segment==='recent'&&w.active||segment===w.relation)&&
  w.name.toLocaleLowerCase().includes(term));
}
export function validateWorkspaceProposal({name,privacy}={}){
 const clean=typeof name==='string'?name.trim():'';
 if(clean.length<2||clean.length>80||
   /[\u0000-\u001F\u007F<>]/.test(clean)||
   !['open','closed'].includes(privacy))
  return {valid:false,reason:'Choose a workspace name (2–80 characters) and privacy.'};
 return {valid:true,name:clean,privacy};
}
/** Readiness UI must never imply that client validation authorizes creation.
 * CP-WS-01C/B3 requires separately approved server RPC, grants, lifecycle
 * activation and genuine signed-session acceptance. Nothing in this pure
 * assessment calls an RPC or creates a workspace.
 */
export function assessWorkspaceCreationReadiness(proposal){
 const validated=validateWorkspaceProposal(proposal);
 if(!validated.valid)return Object.freeze({
  status:'INVALID_DRAFT',canCreate:false,valid:false,
  message:validated.reason
 });
 // Validation is not a persistence grant. If creation is disabled,
 // no RPC is attempted; otherwise the signed server remains authoritative.
 if(!WS01_CREATION_ENABLED)return Object.freeze({
  status:'PENDING_SERVER_ACTIVATION',canCreate:false,valid:true,
  message:'Draft validated. Workspace creation requires the approved signed server lifecycle, authenticated permission grant, and production activation. No workspace was created.'
 });
 return Object.freeze({
  status:'SERVER_ACCEPTANCE_REQUIRED',canCreate:false,valid:true,
  message:'Draft validated. The server must independently authorize creation. No workspace was created.'
 });
}
/**
 * Creation transaction adapter: a client request requires an enabled
 * lifecycle and a separately authorized signed production RPC.
 * A submitted request ID is reused on retries to prevent duplicate writes.
 * Only a validated server receipt can be shown as a committed creation.
 * No raw error, bearer token, actor ID or workspace ID is rendered.
 */
export async function submitWorkspaceCreation({
 proposal,lifecycle,requestId,enabled=WS01_CREATION_ENABLED
}={}){
 const validated=validateWorkspaceProposal(proposal);
 if(!validated.valid)return Object.freeze({
  status:'INVALID_DRAFT',ok:false,valid:false,message:validated.reason
 });
 if(enabled!==true)return Object.freeze({
  status:'PENDING_SERVER_ACTIVATION',ok:false,valid:true,
  message:'Draft validated. Workspace creation is not authorized on the production server. No workspace was created.'
 });
 if(!validUuid(requestId)||typeof lifecycle?.create!=='function')return Object.freeze({
  status:'CLIENT_NOT_READY',ok:false,valid:true,
  message:'Creation cannot start because its signed workspace client is unavailable. No request was sent.'
 });
 try{
  const result=await lifecycle.create({
   name:validated.name,privacy:validated.privacy,requestId
  });
  if(!validUuid(result?.workspaceId)||result.relation!=='owner'||
     result.privacy!==validated.privacy||result.active!==false||
     typeof result.idempotent!=='boolean')return Object.freeze({
   status:'UNCONFIRMED',ok:false,valid:true,
   message:'The server returned an unexpected receipt. Creation is not confirmed; retry this same request or contact an administrator.'
  });
  return Object.freeze({
   status:result.idempotent?'EXISTING_REQUEST':'CREATED',
   ok:true,valid:true,
   message:result.idempotent?
    'This workspace request was already completed. You are its workspace owner; your current workspace has not changed.':
    'Workspace created successfully. You are its workspace owner. Your current workspace has not changed.',
   receipt:Object.freeze({workspaceId:result.workspaceId,
    active:false,relation:'owner',privacy:result.privacy,
    idempotent:result.idempotent})
  });
 }catch(error){
  const status=Number.isInteger(error?.status)?error.status:0;
  if(status===401)return Object.freeze({
   status:'SESSION_EXPIRED',ok:false,valid:true,
   message:'Your signed session was not verified. Sign in again before attempting workspace creation.'
  });
  if(status===403||status===404||status===503)return Object.freeze({
   status:'SERVER_DENIED',ok:false,valid:true,
   message:'The server has not authorized workspace creation for this session. No successful creation was confirmed.'
  });
  if(status===400||status===422)return Object.freeze({
   status:'SERVER_REJECTED',ok:false,valid:true,
   message:'The server rejected the workspace name or privacy settings.'
  });
  if(status===409)return Object.freeze({
   status:'REQUEST_CONFLICT',ok:false,valid:true,
   message:'This request conflicts with a prior creation attempt. Review the draft and try again with a new request.'
  });
  // Timeouts/network/5xx can occur AFTER the server committed.
  // Preserve the same request UUID for safe idempotent retry.
  return Object.freeze({
   status:'UNCONFIRMED',ok:false,valid:true,
   message:'The server did not confirm the result. Retry this unchanged draft using the same request to avoid duplicate workspaces.'
  });
 }
}
/** Validates preview-only invitation drafts; never issues or stores an invitation. */
export function validateWorkspaceInvitationDraft({emails='',role='member',message=''}={}){
 const raw=typeof emails==='string'?emails.trim():'';
 const recipients=raw.split(/[,;\n]+/).map(value=>value.trim()).filter(Boolean);
 if(!raw||!recipients.length||recipients.length>10||raw.length>1500)
  return {valid:false,reason:'Enter between 1 and 10 email addresses, separated by commas.'};
 const seen=new Set();
 for(const email of recipients){
  const canonical=email.toLowerCase();
  if(email.length>254||!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email))
   return {valid:false,reason:'Check the email addresses and separate each one with a comma.'};
  if(seen.has(canonical))
   return {valid:false,reason:'Remove duplicate email addresses before continuing.'};
  seen.add(canonical);
 }
 if(!INVITE_ROLES.has(role))
  return {valid:false,reason:'Choose an approved workspace invitation role.'};
 const clean=typeof message==='string'?message.trim():'';
 if(clean.length>500||/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(clean))
  return {valid:false,reason:'Keep the optional message within 500 readable characters.'};
 return Object.freeze({valid:true,recipients:Object.freeze(recipients),role,message:clean});
}
/** A single exact-address invitation, with no user-ID lookup or account creation.
 * Keep legacy draft parsing for its existing tests, but the issuance UI always
 * uses this one-recipient, role-ceiling-compatible contract.
 */
export function validateDirectEmailInvitation({email='',message=''}={}){
 const value=typeof email==='string'?email.trim():'';
 if(!value||/[\s,;<>]/.test(value)||value.length>254)
  return Object.freeze({valid:false,reason:'Enter one complete email address.'});
 const result=validateWorkspaceInvitationDraft({emails:value,role:'member',message});
 if(!result.valid||result.recipients.length!==1)
  return Object.freeze({valid:false,reason:result.reason||'Enter one complete email address.'});
 return Object.freeze({valid:true,email:result.recipients[0].toLowerCase(),
  role:'member',message:result.message,recipients:Object.freeze([result.recipients[0].toLowerCase()])});
}
export function renderWorkspaceInviteLaunch(current,{placement='sidebar'}={}){
 const row=workspaceFromSignedContext(current);
 if(!row)return '';
 const surface=placement==='topbar'?'topbar':'sidebar';
 return '<button type="button" class="ws02-invite-launch ws02-invite-'+surface+
  '" data-action="ws02-open-invites" aria-haspopup="dialog" title="Invite to '+escape(row.name)+'">'+
  '<span aria-hidden="true" class="ws02-invite-glyph">'+workspaceIcon('plus')+'</span>'+
  '<span>Invite members</span></button>';
}
export function workspaceEntryRoleBadge(row,options={}){
 if(!['owner','member','collaborator'].includes(row?.relation))return '';
 const relationship=row.relation[0].toUpperCase()+row.relation.slice(1);
 const crm=options.activeCrmRole;
 const effective=row.active===true&&options.signedUserId===crm?.userId&&
  row.id===crm?.workspaceId&&['admin','supervisor','employee','viewer'].includes(crm.effectiveRole)?
  ' · CRM '+crm.effectiveRole[0].toUpperCase()+crm.effectiveRole.slice(1):'';
 return (row.active?'Current · ':'')+relationship+effective;
}
/** A detail action may only resolve a row from the validated signed catalog.
 * It never changes the authoritative active workspace or expands membership. */
export function workspaceDetailsFor(catalog,workspaceId){
 if(!validUuid(workspaceId)||!['SIGNED_MEMBER_DISCOVERY','CURRENT_WORKSPACE_ONLY'].includes(catalog?.status))
  return null;
 const row=visibleWorkspaces(catalog).find(w=>w.id===workspaceId);
 return row&&((catalog.status==='SIGNED_MEMBER_DISCOVERY'&&row.verifiedScope==='SIGNED_MEMBER_RPC')||
  (catalog.status==='CURRENT_WORKSPACE_ONLY'&&row.verifiedScope==='SIGNED_CURRENT_ONLY'))?row:null;
}
/** UI handoff only: production authorization is enforced again by the signed
 * discovery RPC, the CAS selection RPC, and the lifecycle's post-write read.
 * An existing UI catalog is never sufficient authority to switch workspaces. */
export async function requestSignedWorkspaceSwitch({lifecycle,workspaceId,expectedWorkspaceId}={}){
 if(!validUuid(workspaceId)||!validUuid(expectedWorkspaceId)||
    workspaceId===expectedWorkspaceId||
    typeof lifecycle?.discover!=='function'||typeof lifecycle?.select!=='function')
  throw Error('Workspace selection prerequisites unavailable.');
 const current=await lifecycle.discover();
 if(current?.status!=='SIGNED_MEMBER_DISCOVERY'||
    current.rows?.filter(row=>row.active&&row.verifiedScope==='SIGNED_MEMBER_RPC').length!==1||
    !current.rows.some(row=>row.id===expectedWorkspaceId&&row.active===true&&
      row.verifiedScope==='SIGNED_MEMBER_RPC')||
    !current.rows.some(row=>row.id===workspaceId&&row.active===false&&
      row.verifiedScope==='SIGNED_MEMBER_RPC'))
  throw Error('Signed workspace membership changed.');
 const receipt=await lifecycle.select(workspaceId,expectedWorkspaceId);
 if(receipt?.workspaceId!==workspaceId||
    receipt?.previousWorkspaceId!==expectedWorkspaceId||receipt?.switched!==true)
  throw Error('Authoritative workspace selection could not be verified.');
 return receipt;
}
// ---------------------------------------------------------------------------
// CP-WS-MGMT-01 — Monday-style workspace management.
// The signed directory (wm_ws_mgmt_directory) is the only data source. Admin
// controls are shown from its server-computed flags and are refused again by
// the server; the browser never decides who may create or open a workspace.
// ---------------------------------------------------------------------------
const RELATIONS=new Set(['owner','member','collaborator']);
const PRIVACY=new Set(['open','closed']);
export const BROWSE_TABS=Object.freeze({
 all:'All workspaces',recent:'Recent workspaces',owner:'Workspaces owned by me',
 member:'Workspaces I’m a member of',collaborator:'Workspaces I collaborate in'
});
const EMPTY_STATES=Object.freeze({
 all:['No workspaces yet','Create a workspace to get started'],
 recent:['No recent workspaces','Workspaces you open will show up here'],
 owner:['You don’t own any workspace','Start your work by joining or creating a new workspace'],
 member:['You are not a member in any workspace','Start your work by joining or creating a new workspace'],
 collaborator:['You are not a collaborator in any workspace','Start your work by joining or creating a new workspace']
});
// Monday's workspace tile colours.
const WORKSPACE_COLORS=Object.freeze(['#e2445c','#00c875','#579bfc','#a25ddd','#fdab3d','#ff642e',
 '#0086c0','#9d50dd','#ff158a','#037f4c','#784bd1','#bb3354','#175a63','#ff5ac4','#cab641','#401694']);
const MAX_DIRECTORY_ROWS=500;
const INVALID_DIRECTORY=Object.freeze({status:'INVALID',rows:Object.freeze([]),isAdmin:false,canCreate:false,canManage:false});

/** Stable tile tone (0-15) for a workspace id or name. CSS owns the colours
 * (.ws-m-tone-N), because the CSP forbids style attributes. */
export function workspaceTone(seed){
 const text=String(seed??'');
 let hash=0;
 for(let i=0;i<text.length;i++)hash=(hash*31+text.charCodeAt(i))>>>0;
 return hash%WORKSPACE_COLORS.length;
}
export function workspaceColor(seed){return WORKSPACE_COLORS[workspaceTone(seed)];}
const toneClass=seed=>'ws-m-tone-'+workspaceTone(seed);
function setTone(element,seed){
 for(const name of [...element.classList])if(name.startsWith('ws-m-tone-'))element.classList.remove(name);
 element.classList.add(toneClass(seed));
}
export function workspaceInitial(name){
 const first=[...String(name??'').trim()][0];
 return first?first.toLocaleUpperCase():'W';
}
function avatar(row,size='sm'){
 return '<span class="ws-m-avatar ws-m-avatar-'+size+' '+toneClass(row?.id||row?.name)+
  '" aria-hidden="true">'+escape(workspaceInitial(row?.name))+'</span>';
}
const optionalBoolean=value=>value===undefined||typeof value==='boolean';
const relationLabel=relation=>RELATIONS.has(relation)?relation[0].toUpperCase()+relation.slice(1):'';

/** Strict parser for wm_ws_mgmt_directory. A non-admin response may only hold
 * the caller's own memberships, and exactly one row is the signed current one. */
export function normalizeWorkspaceDirectory(raw,{userId,workspaceId}={}){
 const rows=raw?.rows;
 if(raw?.schemaVersion!==1||!validUuid(userId)||!validUuid(workspaceId)||
    raw.userId!==userId||raw.activeWorkspaceId!==workspaceId||
    typeof raw.isAdmin!=='boolean'||typeof raw.canCreate!=='boolean'||typeof raw.canManage!=='boolean'||
    !optionalBoolean(raw.canDelete)||!optionalBoolean(raw.canLeave)||!optionalBoolean(raw.canTrash)||
    !Array.isArray(rows)||!rows.length||rows.length>MAX_DIRECTORY_ROWS)return INVALID_DIRECTORY;
 const seen=new Set(),out=[];
 for(const row of rows){
  const opened=row?.lastOpenedAt;
  if(!validUuid(row?.id)||seen.has(row.id)||typeof row.name!=='string'||!row.name.trim()||row.name.length>120||
     typeof row.isMember!=='boolean'||
     (row.isMember?!RELATIONS.has(row.relation):row.relation!==null)||
     !PRIVACY.has(row.privacy)||typeof row.active!=='boolean'||row.active!==(row.id===workspaceId)||
     (row.active&&!row.isMember)||(!raw.isAdmin&&!row.isMember&&row.canJoin!==true)||typeof row.pinned!=='boolean'||
     !optionalBoolean(row.protected)||!optionalBoolean(row.canManage)||!optionalBoolean(row.canJoin)||
     !optionalBoolean(row.lastOwner)||!optionalBoolean(row.empty)||
     !(opened===null||opened===undefined||(typeof opened==='string'&&Number.isFinite(Date.parse(opened)))))
   return INVALID_DIRECTORY;
  seen.add(row.id);
  out.push(Object.freeze({id:row.id,name:row.name.trim(),relation:row.isMember?row.relation:null,
   isMember:row.isMember,privacy:row.privacy,active:row.active,pinned:row.pinned,
   lastOpenedAt:typeof opened==='string'?opened:null,protected:row.protected===true,
   // An older server does not say who manages a row: only admins did.
   canManage:row.canManage??(raw.isAdmin&&raw.canManage),canJoin:!row.isMember&&row.canJoin===true,
   lastOwner:row.lastOwner===true,empty:row.empty===true,verifiedScope:'SIGNED_DIRECTORY'}));
 }
 if(!seen.has(workspaceId))return INVALID_DIRECTORY;
 return Object.freeze({status:'SIGNED_DIRECTORY',userId,workspaceId,isAdmin:raw.isAdmin,
  canCreate:raw.isAdmin&&raw.canCreate,canManage:raw.isAdmin&&raw.canManage,
  canDelete:raw.isAdmin&&raw.canDelete===true,
  // Delete, leave and Trash arrive together in the database.
  deleteReady:typeof raw.canDelete==='boolean',canTrash:raw.canTrash??(raw.isAdmin&&raw.canDelete===true),
  // Older servers do not say; leaving stays offered and the server decides.
  canLeave:raw.canLeave!==false,rows:Object.freeze(out)});
}
/** Compatibility view while wm_ws_mgmt_directory is not deployed: the signed
 * membership catalog, with no admin capability. */
export function directoryFromMemberCatalog(catalog,{userId,workspaceId}={}){
 if(catalog?.status!=='SIGNED_MEMBER_DISCOVERY'||!validUuid(userId)||!validUuid(workspaceId))return INVALID_DIRECTORY;
 const rows=catalog.rows.filter(row=>row.verifiedScope==='SIGNED_MEMBER_RPC').map(row=>Object.freeze({
  id:row.id,name:row.name,relation:row.relation,isMember:true,privacy:row.privacy||'closed',
  active:row.active,pinned:false,lastOpenedAt:null,verifiedScope:'SIGNED_DIRECTORY'}));
 if(!rows.some(row=>row.id===workspaceId&&row.active))return INVALID_DIRECTORY;
 return Object.freeze({status:'SIGNED_DIRECTORY',userId,workspaceId,isAdmin:false,canCreate:false,
  canManage:false,rows:Object.freeze(rows),compatibility:true});
}
const byName=(a,b)=>a.name.localeCompare(b.name,undefined,{sensitivity:'base'})||a.id.localeCompare(b.id);
const openedAt=row=>row.lastOpenedAt?Date.parse(row.lastOpenedAt):row.active?Number.MAX_SAFE_INTEGER:0;
const byRecent=(a,b)=>(b.active-a.active)||(openedAt(b)-openedAt(a))||byName(a,b);
const matches=(row,term)=>!term||row.name.toLocaleLowerCase().includes(term);
const normalTerm=query=>String(query||'').trim().toLocaleLowerCase().slice(0,120);
function directoryRows(directory){
 return directory?.status==='SIGNED_DIRECTORY'&&Array.isArray(directory.rows)?
  directory.rows.filter(row=>row.verifiedScope==='SIGNED_DIRECTORY'&&validUuid(row.id)):[];
}
/** The workspace dropdown: Pinned, Recent and My workspaces (Monday's sections). */
export function workspaceMenuSections(directory,query=''){
 const term=normalTerm(query);
 const rows=directoryRows(directory).filter(row=>matches(row,term));
 const pinned=rows.filter(row=>row.pinned).sort(byName);
 const recent=rows.filter(row=>!row.pinned&&row.isMember&&(row.lastOpenedAt||row.active)).sort(byRecent).slice(0,5);
 const mine=rows.filter(row=>row.isMember).sort(byName);
 const sections=[['pinned','Pinned workspaces',pinned],['recent','Recent workspaces',recent],['mine','My workspaces',mine]];
 // Searching also finds workspaces the person could open but has not joined yet.
 if(term)sections.push(['others','Other workspaces',rows.filter(row=>!row.isMember).sort(byName)]);
 return sections.filter(([, ,list])=>list.length).map(([id,label,list])=>Object.freeze({id,label,rows:list}));
}
const relationRank=row=>({owner:0,member:1,collaborator:2}[row.relation]??3);
/** Browse all workspaces: tab, search and the Filter popover (membership, privacy). */
export function browseWorkspaces(directory,{tab='all',query='',filters={}}={}){
 const segment=Object.hasOwn(BROWSE_TABS,tab)?tab:'all';
 const term=normalTerm(query);
 const membership=new Set((filters.membership||[]).filter(value=>RELATIONS.has(value)));
 const privacy=new Set((filters.privacy||[]).filter(value=>PRIVACY.has(value)));
 let rows=directoryRows(directory).filter(row=>matches(row,term)&&
  (!membership.size||membership.has(row.relation))&&(!privacy.size||privacy.has(row.privacy)));
 if(segment==='recent')return rows.filter(row=>row.isMember&&(row.lastOpenedAt||row.active)).sort(byRecent).slice(0,10);
 if(segment!=='all')rows=rows.filter(row=>row.relation===segment);
 return rows.sort((a,b)=>relationRank(a)-relationRank(b)||byName(a,b));
}

// ---------------------------------------------------------------------------
// Sidebar header and switcher (Monday: "Workspace  ⋯ ⌕", then [tile name ⌄] [+])
// ---------------------------------------------------------------------------
export function renderWorkspaceSwitcher(current,{directory=null}={}){
 const row=workspaceFromSignedContext(current);
 const name=row?.name||'Workspace unavailable';
 const title=escape(name);
 return '<div class="workspace-switcher ws-m-switcher" data-ws-m-switcher>'+
  '<div class="ws-m-head"><span class="ws-m-head-title">Workspace</span>'+
  '<span class="ws-m-head-actions">'+
  '<button type="button" class="ws-m-icon-button" data-action="ws-m-more" aria-haspopup="menu" aria-expanded="false" aria-label="Workspace options" title="Workspace options">'+workspaceIcon('ellipsis')+'</button>'+
  '<button type="button" class="ws-m-icon-button" data-action="ws-m-search" aria-expanded="false" aria-controls="aps-sidebar-board-search" aria-label="Search in workspace" title="Search in workspace">'+workspaceIcon('search')+'</button>'+
  '</span></div>'+
  '<div class="ws-m-row">'+
  '<button type="button" class="ws-m-trigger" data-action="ws01-open"'+
  ' aria-label="Workspace: '+title+'. Choose a workspace" aria-haspopup="dialog" aria-expanded="false" title="'+title+'">'+
  avatar(row||{name},'xs')+
  '<span class="ws-m-trigger-name">'+title+'</span>'+
  '<span class="ws-m-chevron" aria-hidden="true">'+workspaceIcon('chevron-down')+'</span></button>'+
  (directory?.status==='SIGNED_DIRECTORY'&&directory.canCreate===true&&directory.workspaceId===row?.id?
   '<button type="button" class="ws-m-add" data-action="ws-m-create" aria-label="Add workspace" title="Add workspace">'+workspaceIcon('plus')+'</button>':'')+
  '</div></div>';
}

let activeOverlay=null,returnFocus=null;
export function closeWorkspacePanels(){
 const old=activeOverlay;
 activeOverlay=null;
 clearPlacement();
 old?.remove();
 for(const trigger of document.querySelectorAll('[data-action="ws01-open"][aria-expanded="true"],[data-action="ws-m-more"][aria-expanded="true"],[data-action="ws-m-page-options"][aria-expanded="true"]'))
  trigger.setAttribute('aria-expanded','false');
 if(returnFocus?.isConnected)returnFocus.focus({preventScroll:true});
 returnFocus=null;
}
function focusables(layer){
 return [...layer.querySelectorAll('button:not([disabled]),input:not([disabled]),textarea:not([disabled]),select:not([disabled]),[href]')]
  .filter(el=>el.offsetParent!==null||el===document.activeElement);
}
function panel(html,kind,{backdrop=true}={}){
 activeOverlay?.remove();
 activeOverlay=null;
 clearPlacement();
 for(const trigger of document.querySelectorAll('[data-action="ws01-open"][aria-expanded="true"],[data-action="ws-m-more"][aria-expanded="true"],[data-action="ws-m-page-options"][aria-expanded="true"]'))
  trigger.setAttribute('aria-expanded','false');
 const layer=document.createElement('div');
 // The invitation dialog keeps its existing ws01/ws02 styling.
 layer.className=kind==='invite'?'ws01-overlay ws01-invite':'ws-m-layer ws-m-layer-'+kind;
 layer.dataset.workspacePanel=kind;
 layer.innerHTML=html;
 activeOverlay=layer;
 document.body.append(layer);
 layer.addEventListener('click',e=>{
  if(isOverlayDismissClick(e,layer,'[data-ws01-close]',{allowBackdrop:backdrop}))closeWorkspacePanels();
 });
 layer.addEventListener('keydown',e=>{
  if(e.defaultPrevented||e.isComposing)return;
  if(e.key==='Escape'){
   const filter=layer.querySelector('.ws-m-filter-pop:not([hidden])');
   e.preventDefault();e.stopPropagation();
   if(filter){filter.hidden=true;layer.querySelector('[data-ws-m-filter]')?.focus();return;}
   closeWorkspacePanels();return;
  }
  if(e.key!=='Tab')return;
  const allowed=focusables(layer);
  if(!allowed.length)return;
  if(e.shiftKey&&document.activeElement===allowed[0]){e.preventDefault();allowed.at(-1).focus();}
  else if(!e.shiftKey&&document.activeElement===allowed.at(-1)){e.preventDefault();allowed[0].focus();}
 });
 return layer;
}
// Measured placement under the trigger. The CSP forbids style attributes, so the
// numeric position goes into one rule of the same-origin bundle stylesheet (the
// approach foreground-overlay.js uses) and is removed when the panel closes.
let placementRule=null;
function clearPlacement(){
 const current=placementRule;placementRule=null;
 if(!current)return;
 try{const index=[...current.sheet.cssRules].indexOf(current.rule);if(index>=0)current.sheet.deleteRule(index);}
 catch{/* Never touch another rule during cleanup. */}
}
function placementSheet(){
 for(const sheet of document.styleSheets||[]){
  let url;
  try{url=new URL(String(sheet.href||''),document.baseURI);}catch{continue;}
  if(url.origin!==location.origin||!/^\/(?:APSYNTRACRM\/)?frontend\/apsyntra-styles\.bundle\.css$/.test(url.pathname))continue;
  try{if(sheet.cssRules&&typeof sheet.insertRule==='function')return sheet;}catch{/* restricted sheet */}
 }
 return null;
}
function placeUnder(card,anchor,{width=0,gap=6}={}){
 clearPlacement();
 const rect=anchor?.getBoundingClientRect?.();
 const sheet=placementSheet();
 const w=Math.round(width||Math.max(rect?.width||0,280));
 const left=Math.round(Math.min(Math.max(8,rect?.left||0),Math.max(8,innerWidth-w-8)));
 const top=Math.round(Math.min((rect?.bottom||0)+gap,innerHeight-160));
 const maxHeight=Math.round(Math.max(220,innerHeight-top-16));
 if(!rect?.width||!sheet||![w,left,top,maxHeight].every(Number.isFinite)){card.classList.add('ws-m-centered');return;}
 card.id='ws-m-floating';
 try{
  const index=sheet.insertRule('body > .ws-m-layer #ws-m-floating{left:'+left+'px;top:'+top+'px;width:'+w+
   'px;max-height:'+maxHeight+'px}',sheet.cssRules.length);
  placementRule={sheet,rule:sheet.cssRules[index]};
 }catch{card.classList.add('ws-m-centered');}
}
globalThis.addEventListener?.('resize',()=>{
 if(placementRule&&activeOverlay?.matches?.('.ws-m-layer-dropdown,.ws-m-layer-options'))closeWorkspacePanels();
});

/** A session-scoped view of the directory, shared by every open panel. */
function createDirectorySession(current,options){
 const session={directory:null,status:'loading',listeners:new Set(),busy:false,
  current:workspaceFromSignedContext(current),options};
 const fallback=()=>{
  const row=session.current;
  return row?Object.freeze({status:'SIGNED_DIRECTORY',userId:options.signedUserId,workspaceId:row.id,
   isAdmin:false,canCreate:false,canManage:false,rows:Object.freeze([Object.freeze({
    id:row.id,name:row.name,relation:'member',isMember:true,privacy:'closed',active:true,pinned:false,
    lastOpenedAt:null,verifiedScope:'SIGNED_DIRECTORY'})])}):INVALID_DIRECTORY;
 };
 session.directory=options.initialDirectory?.status==='SIGNED_DIRECTORY'&&
  options.initialDirectory.workspaceId===session.current?.id?options.initialDirectory:fallback();
 session.notify=()=>{for(const listener of session.listeners)listener();};
 session.load=async()=>{
  if(typeof options.lifecycle?.directory!=='function'){session.status='error';session.notify();return;}
  session.status='loading';session.notify();
  try{
   const result=await options.lifecycle.directory(session.current?.id);
   if(result?.status!=='SIGNED_DIRECTORY')throw Error('Invalid signed workspace directory');
   session.directory=result;session.status='ready';
   options.onDirectory?.(result);
  }catch{
   session.status='error';
  }
  session.notify();
 };
 session.setPinned=(id,pinned)=>{
  const rows=session.directory.rows.map(row=>row.id===id?Object.freeze({...row,pinned}):row);
  session.directory=Object.freeze({...session.directory,rows:Object.freeze(rows)});
  session.notify();
 };
 return session;
}
const switchErrorMessage=error=>{
 const code=Number.isInteger(error?.status)?error.status:0;
 return code===401?'Your session expired. Sign in again before switching workspaces.':
  code===403||code===404?'You don’t have access to that workspace.':
  code===409?'Your workspace changed in another tab. Try again.':
  'The workspace could not be opened. Try again.';
};
/** Switch through the signed enter RPC. Admins who are not members join first
 * (server side). The app reconciles state in place once the receipt is verified. */
async function enterWorkspace(session,row,{onBusy}={}){
 const {options}=session;
 if(session.busy||!row||row.active)return false;
 if(typeof options.lifecycle?.enter!=='function'||typeof options.onWorkspaceSwitched!=='function'||
    options.switchingEnabled!==true){
  options.notify?.('Workspace switching is not available.',true);return false;
 }
 const expected=session.directory.rows.find(item=>item.active)?.id;
 if(!validUuid(expected))return false;
 session.busy=true;onBusy?.(true);
 try{
  const receipt=await options.lifecycle.enter(row.id,expected);
  closeWorkspacePanels();
  await options.onWorkspaceSwitched(receipt,row);
  if(receipt.joined&&row.canJoin)options.notify?.('You joined “'+row.name+'”.');
  return true;
 }catch(error){
  options.notify?.(switchErrorMessage(error),true);
  return false;
 }finally{
  session.busy=false;onBusy?.(false);
 }
}

// ---------------------------- dropdown -------------------------------------
function menuRow(row,{canPin}){
 return '<li class="ws-m-menu-item" role="none"><button type="button" role="option" class="ws-m-menu-row" data-ws-m-open="'+escape(row.id)+'"'+
  ' aria-selected="'+row.active+'"'+(row.active?' aria-current="true"':'')+' title="'+escape(row.name)+'">'+
  avatar(row,'xs')+'<span class="ws-m-menu-name">'+escape(row.name)+'</span>'+
  (row.active?'<span class="ws-m-menu-current" aria-hidden="true">'+workspaceIcon('check')+'</span>':'')+
  '</button>'+(canPin?'<button type="button" class="ws-m-pin'+(row.pinned?' is-pinned':'')+'" data-ws-m-pin="'+escape(row.id)+'"'+
  ' aria-pressed="'+row.pinned+'" aria-label="'+(row.pinned?'Unpin ':'Pin ')+escape(row.name)+'" title="'+(row.pinned?'Unpin':'Pin')+'">'+
  workspaceIcon('pin')+'</button>':'')+'</li>';
}
function menuListMarkup(session,query){
 const sections=workspaceMenuSections(session.directory,query);
 const canPin=typeof session.options.lifecycle?.pin==='function'&&!session.directory.compatibility;
 if(!sections.length)return '<p class="ws-m-menu-empty" role="status">'+
  (normalTerm(query)?'No workspaces match “'+escape(String(query).trim())+'”':'No workspaces available')+'</p>';
 return sections.map(section=>'<div class="ws-m-menu-section" role="group" aria-label="'+escape(section.label)+'">'+
  '<p class="ws-m-menu-label">'+escape(section.label)+'</p><ul class="ws-m-menu-list" role="presentation">'+
  section.rows.map(row=>menuRow(row,{canPin})).join('')+'</ul></div>').join('')+
  (session.status==='error'?'<p class="ws-m-menu-note" role="status">Couldn’t refresh workspaces. <button type="button" class="ws-m-link" data-ws-m-retry>Retry</button></p>':'');
}
function menuContent(session){
 const canCreate=session.directory.canCreate===true&&typeof session.options.lifecycle?.create==='function';
 return '<section class="ws-m-menu" role="dialog" aria-modal="true" aria-label="Choose a workspace">'+
  '<div class="ws-m-menu-search">'+workspaceIcon('search')+
  '<input id="ws01-menu-search" type="search" placeholder="Search for a workspace" aria-label="Search for a workspace" autocomplete="off" maxlength="120" data-aps-search-native/></div>'+
  '<div class="ws-m-menu-scroll" data-ws01-results role="listbox" aria-label="Workspaces">'+menuListMarkup(session,'')+'</div>'+
  '<div class="ws-m-menu-footer">'+
  '<button type="button" class="ws-m-menu-action" data-ws-m-action="browse">'+workspaceIcon('layout-grid')+'<span>Browse all</span></button>'+
  (canCreate?'<button type="button" class="ws-m-menu-action" data-ws-m-action="create">'+workspaceIcon('plus')+'<span>Add workspace</span></button>':'')+
  '</div></section>';
}
function openMenu(session,anchor){
 const layer=panel(menuContent(session),'dropdown');
 const card=layer.querySelector('.ws-m-menu');
 placeUnder(card,anchor,{width:Math.max(anchor?.getBoundingClientRect?.().width||0,288)});
 anchor?.setAttribute?.('aria-expanded','true');
 const input=card.querySelector('#ws01-menu-search');
 const results=card.querySelector('[data-ws01-results]');
 let previous='';
 const redraw=()=>{
  if(activeOverlay!==layer)return;
  const html=menuListMarkup(session,input.value);
  if(html===previous)return;
  const focusedId=document.activeElement?.dataset?.wsMOpen;
  const focusedPin=document.activeElement?.dataset?.wsMPin;
  const hadFocus=results.contains(document.activeElement);
  results.innerHTML=html;previous=html;
  if(focusedId)[...results.querySelectorAll('[data-ws-m-open]')].find(el=>el.dataset.wsMOpen===focusedId)?.focus();
  else if(focusedPin)[...results.querySelectorAll('[data-ws-m-pin]')].find(el=>el.dataset.wsMPin===focusedPin)?.focus();
  if(hadFocus&&!results.contains(document.activeElement))input.focus();
  const footer=card.querySelector('.ws-m-menu-footer');
  const create=footer.querySelector('[data-ws-m-action="create"]');
  const canCreate=session.directory.canCreate===true&&typeof session.options.lifecycle?.create==='function';
  if(canCreate&&!create)footer.insertAdjacentHTML('beforeend','<button type="button" class="ws-m-menu-action" data-ws-m-action="create">'+workspaceIcon('plus')+'<span>Add workspace</span></button>');
  if(!canCreate&&create)create.remove();
 };
 previous=results.innerHTML;
 session.listeners.add(redraw);
 input.addEventListener('input',redraw);
 layer.addEventListener('keydown',event=>{
  if(event.isComposing||!['ArrowDown','ArrowUp'].includes(event.key))return;
  const rows=[...results.querySelectorAll('[data-ws-m-open]')];
  if(!rows.length)return;
  event.preventDefault();
  const index=rows.indexOf(document.activeElement);
  const next=event.key==='ArrowDown'?(index+1)%rows.length:index<=0?rows.length-1:index-1;
  rows[next].focus();
 });
 input.addEventListener('keydown',event=>{
  if(event.key!=='Enter'||event.isComposing)return;
  const first=results.querySelector('[data-ws-m-open]');
  if(first){event.preventDefault();first.click();}
 });
 layer.addEventListener('click',async event=>{
  const pin=event.target.closest('[data-ws-m-pin]');
  if(pin){
   const row=session.directory.rows.find(item=>item.id===pin.dataset.wsMPin);
   if(!row||pin.disabled)return;
   pin.disabled=true;
   try{
    const receipt=await session.options.lifecycle.pin(row.id,!row.pinned);
    session.setPinned(row.id,receipt.pinned);
   }catch{session.options.notify?.('The workspace could not be pinned. Try again.',true);}
   finally{pin.disabled=false;}
   return;
  }
  const open=event.target.closest('[data-ws-m-open]');
  if(open){
   const row=session.directory.rows.find(item=>item.id===open.dataset.wsMOpen);
   if(row?.active){closeWorkspacePanels();session.options.onOpenCurrent?.();return;}
   await enterWorkspace(session,row,{onBusy:busy=>{
    open.setAttribute('aria-busy',String(busy));open.classList.toggle('is-busy',busy);
   }});
   return;
  }
  if(event.target.closest('[data-ws-m-retry]')){void session.load();return;}
  const action=event.target.closest('[data-ws-m-action]')?.dataset.wsMAction;
  if(action==='browse')openBrowse(session);
  if(action==='create')openCreate(session);
 });
 input.focus();
}

// ----------------------------- browse ---------------------------------------
const NAV=[['all','All workspaces','layout-grid'],['recent','Recent workspaces','clock']];
const MINE=[['owner','Owner','crown'],['member','Member','user'],['collaborator','Collaborator','users']];
function browseCard(row){
 return '<button type="button" class="ws-m-card" data-ws-m-open="'+escape(row.id)+'"'+(row.active?' aria-current="true"':'')+
  ' aria-label="'+escape(row.name)+(row.relation?', '+relationLabel(row.relation):row.canJoin?', open workspace, join':'')+(row.active?', current workspace':'')+'">'+
  avatar(row,'md')+'<span class="ws-m-card-copy"><span class="ws-m-card-name">'+escape(row.name)+'</span>'+
  '<span class="ws-m-card-product"><img src="./frontend/apsyntra-logo.webp" alt="" width="14" height="14" decoding="async"/>APSYNTRA CRM</span></span>'+
  (row.relation?'<span class="ws-m-chip">'+relationLabel(row.relation)+'</span>':
   row.canJoin?'<span class="ws-m-chip ws-m-chip-join">Join</span>':'')+'</button>';
}
const DAY_MS=86400000;
/** Whole days left before the automatic purge (0 on the last day). */
export function trashDaysLeft(purgeAfter,now=Date.now()){
 const at=Date.parse(purgeAfter);
 return Number.isFinite(at)?Math.max(0,Math.ceil((at-now)/DAY_MS)):0;
}
const shortDate=value=>{
 const at=new Date(value);
 return Number.isFinite(at.getTime())?at.toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}):'';
};
function trashCard(row){
 const days=trashDaysLeft(row.purgeAfter);
 const when=row.purgeStatus==='blocked'?'Kept hidden: it still holds records that are never auto-deleted':
  days<=0?'Scheduled for permanent deletion today':'Permanently deleted in '+days+' day'+(days===1?'':'s');
 return '<div class="ws-m-card ws-m-trash-card" data-ws-m-trash-row="'+escape(row.id)+'">'+
  avatar({id:row.id,name:row.name},'md')+'<span class="ws-m-card-copy"><span class="ws-m-card-name">'+escape(row.name)+'</span>'+
  '<span class="ws-m-trash-meta">Deleted by '+escape(row.deletedBy)+' · '+escape(shortDate(row.deletedAt))+'</span>'+
  '<span class="ws-m-trash-meta">'+escape(when)+'</span></span>'+
  '<button type="button" class="ws-m-secondary ws-m-trash-restore" data-ws-m-restore="'+escape(row.id)+'" aria-label="Restore '+escape(row.name)+'">'+
  workspaceIcon('rotate-ccw')+'<span>Restore</span></button></div>';
}
function trashResults(session){
 const trash=session.trash||{status:'loading',rows:[]};
 const head='<h2 class="ws-m-browse-title" id="ws-m-browse-title">Trash</h2>'+
  '<p class="ws-m-trash-intro">Deleted workspaces stay here for 30 days. Restoring one brings back its members, boards and apps.</p>';
 if(trash.status==='loading'&&!trash.rows.length)return head+'<p class="ws-m-browse-note" role="status">Loading deleted workspaces…</p>';
 if(trash.status==='error')return head+'<p class="ws-m-browse-note" role="status">Couldn’t load deleted workspaces. <button type="button" class="ws-m-link" data-ws-m-trash-retry>Retry</button></p>';
 if(!trash.rows.length)return head+'<div class="ws-m-empty" role="status"><span class="ws-m-empty-art" aria-hidden="true">'+workspaceIcon('trash-2')+'</span>'+
  '<p class="ws-m-empty-title">Trash is empty</p><p class="ws-m-empty-sub">Deleted workspaces will appear here</p></div>'+
  (trash.message?'<p class="ws-m-browse-note" role="status">'+escape(trash.message)+'</p>':'');
 return head+'<div class="ws-m-trash-list" data-ws-m-trash-list>'+trash.rows.map(trashCard).join('')+'</div>'+
  (trash.message?'<p class="ws-m-browse-note" role="status">'+escape(trash.message)+'</p>':'');
}
const canUseTrash=session=>session.directory.canTrash===true&&typeof session.options.lifecycle?.trash==='function';
async function loadTrash(session,redraw){
 session.trash={status:'loading',rows:session.trash?.rows||[],message:''};redraw();
 try{session.trash={status:'ready',rows:await session.options.lifecycle.trash(),message:''};}
 catch{session.trash={status:'error',rows:[],message:''};}
 redraw();
}
function browseResults(session,state){
 if(state.tab==='trash')return trashResults(session);
 const rows=browseWorkspaces(session.directory,state);
 const term=String(state.query||'').trim();
 const title=term?rows.length+' result'+(rows.length===1?'':'s')+' found for “'+escape(term)+'”':escape(BROWSE_TABS[state.tab]);
 if(!rows.length){
  const [heading,sub]=term?['No results found','Try a different search or clear the filters']:EMPTY_STATES[state.tab];
  return '<h2 class="ws-m-browse-title" id="ws-m-browse-title">'+title+'</h2>'+
   '<div class="ws-m-empty" role="status"><span class="ws-m-empty-art" aria-hidden="true">'+workspaceIcon('users-round')+'</span>'+
   '<p class="ws-m-empty-title">'+escape(heading)+'</p><p class="ws-m-empty-sub">'+escape(sub)+'</p></div>';
 }
 return '<h2 class="ws-m-browse-title" id="ws-m-browse-title">'+title+'</h2>'+
  '<div class="ws-m-grid" data-ws01-results>'+rows.map(browseCard).join('')+'</div>'+
  (session.status==='loading'?'<p class="ws-m-browse-note" role="status">Refreshing workspaces…</p>':
   session.status==='error'?'<p class="ws-m-browse-note" role="status">Couldn’t refresh workspaces. <button type="button" class="ws-m-link" data-ws-m-retry>Retry</button></p>':'');
}
function filterChip(group,value,label,state){
 const on=state.filters[group].includes(value);
 return '<button type="button" class="ws-m-filter-chip'+(on?' is-on':'')+'" data-ws-m-filter-group="'+group+'" data-ws-m-filter-value="'+value+'" aria-pressed="'+on+'">'+escape(label)+'</button>';
}
function filterPopover(state){
 const any=state.filters.membership.length+state.filters.privacy.length>0;
 return '<div class="ws-m-filter-pop" role="dialog" aria-label="Filter workspaces" hidden>'+
  '<div class="ws-m-filter-head"><span>Filter by</span><button type="button" class="ws-m-link ws-m-filter-clear" data-ws-m-filter-clear'+(any?'':' disabled')+'>Clear all</button></div>'+
  '<div class="ws-m-filter-cols">'+
  '<div class="ws-m-filter-col" role="group" aria-label="Membership"><p>Membership</p>'+
   filterChip('membership','owner','Owner',state)+filterChip('membership','member','Member',state)+filterChip('membership','collaborator','Collaborator',state)+'</div>'+
  '<div class="ws-m-filter-col" role="group" aria-label="Privacy"><p>Privacy</p>'+
   filterChip('privacy','closed','Closed',state)+filterChip('privacy','open','Open',state)+'</div>'+
  '</div></div>';
}
function browseContent(session,state){
 const canCreate=session.directory.canCreate===true&&typeof session.options.lifecycle?.create==='function';
 const nav=([id,label,icon])=>'<button type="button" class="ws-m-nav-item" data-ws01-filter="'+id+'" aria-pressed="'+(state.tab===id)+'">'+workspaceIcon(icon)+'<span>'+escape(label)+'</span></button>';
 return '<section class="ws-m-browse" role="dialog" aria-modal="true" aria-labelledby="ws-m-browse-heading">'+
  '<header class="ws-m-browse-top"><h1 id="ws-m-browse-heading">Browse all workspaces</h1>'+
  '<div class="ws-m-browse-search">'+workspaceIcon('search')+
  '<input id="ws01-browser-search" type="search" placeholder="Search for a workspace" aria-label="Search for a workspace" maxlength="120" autocomplete="off" data-aps-search-native/></div>'+
  '<div class="ws-m-filter-wrap"><button type="button" class="ws-m-filter-button" data-ws-m-filter aria-haspopup="dialog" aria-expanded="false">'+workspaceIcon('filter')+'<span>Filter</span><span class="ws-m-filter-count" data-ws-m-filter-count hidden></span></button>'+
  filterPopover(state)+'</div>'+
  '<button type="button" class="ws-m-icon-button ws-m-close" data-ws01-close aria-label="Close">'+workspaceIcon('x')+'</button></header>'+
  '<div class="ws-m-browse-body"><nav class="ws-m-browse-nav" aria-label="Workspace categories">'+
  NAV.map(nav).join('')+'<p class="ws-m-nav-label">My workspaces</p>'+MINE.map(nav).join('')+
  (canUseTrash(session)?'<p class="ws-m-nav-label">Deleted</p>'+nav(['trash','Trash','trash-2']):'')+
  (canCreate?'<button type="button" class="ws-m-primary ws-m-nav-create" data-ws-m-action="create">'+workspaceIcon('plus')+'<span>Create workspace</span></button>':'')+
  '</nav><div class="ws-m-browse-main" data-ws-m-browse-main aria-live="polite">'+browseResults(session,state)+'</div></div></section>';
}
function openBrowse(session,{tab=null}={}){
 const state=session.browse||(session.browse={tab:'all',query:'',filters:{membership:[],privacy:[]}});
 if(tab==='trash'&&canUseTrash(session))state.tab='trash';
 const layer=panel(browseContent(session,state),'browse');
 const input=layer.querySelector('#ws01-browser-search');
 const main=layer.querySelector('[data-ws-m-browse-main]');
 const pop=layer.querySelector('.ws-m-filter-pop');
 const filterButton=layer.querySelector('[data-ws-m-filter]');
 input.value=state.query;
 const redraw=()=>{
  if(activeOverlay!==layer)return;
  main.innerHTML=browseResults(session,state);
  for(const btn of layer.querySelectorAll('[data-ws01-filter]'))btn.setAttribute('aria-pressed',String(btn.dataset.ws01Filter===state.tab));
  const nav=layer.querySelector('.ws-m-browse-nav');
  if(nav&&canUseTrash(session)&&!nav.querySelector('[data-ws01-filter="trash"]')){
   const create=nav.querySelector('.ws-m-nav-create');
   const html='<p class="ws-m-nav-label">Deleted</p><button type="button" class="ws-m-nav-item" data-ws01-filter="trash" aria-pressed="'+(state.tab==='trash')+'">'+workspaceIcon('trash-2')+'<span>Trash</span></button>';
   if(create)create.insertAdjacentHTML('beforebegin',html);else nav.insertAdjacentHTML('beforeend',html);
  }
  for(const chip of pop.querySelectorAll('[data-ws-m-filter-value]')){
   const on=state.filters[chip.dataset.wsMFilterGroup].includes(chip.dataset.wsMFilterValue);
   chip.classList.toggle('is-on',on);chip.setAttribute('aria-pressed',String(on));
  }
  const count=state.filters.membership.length+state.filters.privacy.length;
  const badge=layer.querySelector('[data-ws-m-filter-count]');
  badge.hidden=!count;badge.textContent=count?String(count):'';
  filterButton.classList.toggle('is-active',count>0);
  pop.querySelector('[data-ws-m-filter-clear]').disabled=!count;
 };
 session.listeners.add(redraw);
 input.addEventListener('input',()=>{state.query=input.value;redraw();});
 layer.addEventListener('click',async event=>{
  if(event.target.closest('[data-ws-m-filter]')){
   pop.hidden=!pop.hidden;filterButton.setAttribute('aria-expanded',String(!pop.hidden));
   if(!pop.hidden)pop.querySelector('button:not([disabled])')?.focus();
   return;
  }
  const chip=event.target.closest('[data-ws-m-filter-value]');
  if(chip){
   const list=state.filters[chip.dataset.wsMFilterGroup];
   const value=chip.dataset.wsMFilterValue;
   state.filters[chip.dataset.wsMFilterGroup]=list.includes(value)?list.filter(item=>item!==value):[...list,value];
   redraw();chip.focus();return;
  }
  if(event.target.closest('[data-ws-m-filter-clear]')){state.filters={membership:[],privacy:[]};redraw();return;}
  if(!event.target.closest('.ws-m-filter-wrap')&&!pop.hidden){pop.hidden=true;filterButton.setAttribute('aria-expanded','false');}
  const tab=event.target.closest('[data-ws01-filter]')?.dataset.ws01Filter;
  if(tab==='trash'&&canUseTrash(session)){state.tab='trash';redraw();void loadTrash(session,redraw);return;}
  if(tab&&Object.hasOwn(BROWSE_TABS,tab)){state.tab=tab;redraw();return;}
  if(event.target.closest('[data-ws-m-trash-retry]')){void loadTrash(session,redraw);return;}
  const restore=event.target.closest('[data-ws-m-restore]');
  if(restore){await restoreFromTrash(session,restore.dataset.wsMRestore,restore,redraw);return;}
  if(event.target.closest('[data-ws-m-retry]')){void session.load();return;}
  if(event.target.closest('[data-ws-m-action="create"]')){openCreate(session);return;}
  const open=event.target.closest('[data-ws-m-open]');
  if(open){
   const row=session.directory.rows.find(item=>item.id===open.dataset.wsMOpen);
   if(row?.active){closeWorkspacePanels();session.options.onOpenCurrent?.();return;}
   await enterWorkspace(session,row,{onBusy:busy=>{open.classList.toggle('is-busy',busy);open.setAttribute('aria-busy',String(busy));}});
  }
 });
 if(state.tab==='trash')void loadTrash(session,redraw);
 input.focus();
}

// ----------------------------- create ---------------------------------------
const PRIVACY_HELP=Object.freeze({
 open:'Every team member in the account can join',
 closed:'Team members can only join by request or invite'
});
function createContent(){
 return '<section class="ws-m-modal ws-m-create" role="dialog" aria-modal="true" aria-labelledby="ws01-create-title">'+
  '<button type="button" class="ws-m-icon-button ws-m-modal-close" data-ws01-close aria-label="Close">'+workspaceIcon('x')+'</button>'+
  '<h2 id="ws01-create-title" class="ws-m-modal-title">Add new workspace</h2>'+
  '<form id="ws01-proposal" novalidate>'+
  '<div class="ws-m-create-avatar '+toneClass('New Workspace')+'" data-ws-m-preview aria-hidden="true">N</div>'+
  '<label class="ws-m-label" for="ws01-name">Workspace name</label>'+
  '<input id="ws01-name" class="ws-m-input" type="text" name="name" maxlength="80" minlength="2" autocomplete="off" spellcheck="false" required value="New Workspace"/>'+
  '<fieldset class="ws-m-privacy"><legend class="ws-m-label">Privacy</legend>'+
  '<label class="ws-m-radio" title="'+PRIVACY_HELP.open+'"><input type="radio" name="privacy" value="open" checked/><span>Open</span></label>'+
  '<label class="ws-m-radio" title="'+PRIVACY_HELP.closed+'"><input type="radio" name="privacy" value="closed"/><span>Closed</span>'+
  '<span class="ws-m-privacy-icon" aria-hidden="true">'+workspaceIcon('lock')+'</span></label></fieldset>'+
  '<p class="ws-m-help" data-ws-m-privacy-help>'+PRIVACY_HELP.open+'</p>'+
  '<p class="ws01-form-feedback ws-m-feedback" role="status" aria-live="polite" aria-atomic="true"></p>'+
  '<footer class="ws-m-modal-footer"><button type="button" class="ws-m-tertiary" data-ws01-close>Cancel</button>'+
  '<button type="submit" class="ws-m-primary">Add workspace</button></footer></form></section>';
}
function openCreate(session){
 const {options}=session;
 if(session.directory.canCreate!==true||typeof options.lifecycle?.create!=='function'){
  options.notify?.('Only System Admins and Admins can add workspaces.',true);return;
 }
 const layer=panel(createContent(),'create',{backdrop:false});
 const form=layer.querySelector('#ws01-proposal');
 const field=form.querySelector('#ws01-name');
 const preview=form.querySelector('[data-ws-m-preview]');
 const help=form.querySelector('[data-ws-m-privacy-help]');
 const feedback=form.querySelector('.ws01-form-feedback');
 const submit=form.querySelector('button[type="submit"]');
 let busy=false,requestId=null,requestDraft=null;
 const sync=()=>{
  preview.textContent=workspaceInitial(field.value||'N');
  setTone(preview,field.value.trim()||'New Workspace');
  help.textContent=PRIVACY_HELP[new FormData(form).get('privacy')]||'';
  submit.disabled=busy||!validateWorkspaceProposal({name:field.value,privacy:new FormData(form).get('privacy')}).valid;
 };
 form.addEventListener('input',()=>{if(busy)return;feedback.textContent='';field.removeAttribute('aria-invalid');sync();});
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(busy)return;
  const values=new FormData(form);
  const validated=validateWorkspaceProposal({name:values.get('name'),privacy:values.get('privacy')});
  if(!validated.valid){feedback.textContent=validated.reason;field.setAttribute('aria-invalid','true');return;}
  const fingerprint=JSON.stringify([validated.name,validated.privacy]);
  if(requestDraft!==fingerprint){requestId=null;requestDraft=fingerprint;}
  requestId||=globalThis.crypto?.randomUUID?.()||null;
  if(!validUuid(requestId)){feedback.textContent='Could not prepare this request. No workspace was created.';return;}
  busy=true;sync();field.disabled=true;
  submit.textContent='Adding…';
  const result=await submitWorkspaceCreation({proposal:validated,lifecycle:options.lifecycle,requestId,enabled:true});
  if(activeOverlay!==layer){busy=false;return;}
  if(!result.ok){
   busy=false;field.disabled=false;submit.textContent='Add workspace';sync();
   feedback.textContent=result.status==='SERVER_DENIED'?'Only System Admins and Admins can add workspaces.':result.message;
   if(result.status==='REQUEST_CONFLICT'){requestId=null;requestDraft=null;}
   return;
  }
  feedback.textContent='Workspace created. Opening it…';
  await session.load();
  const created=session.directory.rows.find(row=>row.id===result.receipt.workspaceId)||
   Object.freeze({id:result.receipt.workspaceId,name:validated.name,relation:'owner',isMember:true,
    privacy:validated.privacy,active:false,pinned:false,lastOpenedAt:null,verifiedScope:'SIGNED_DIRECTORY'});
  const opened=await enterWorkspace(session,created);
  // The new workspace opens on its own page, as in Monday.
  if(opened)options.onManageWorkspace?.();
  if(!opened&&activeOverlay===layer){
   busy=false;
   feedback.textContent='Workspace created. Open it from Browse all workspaces.';
   submit.textContent='Created';submit.disabled=true;
  }
 });
 field.addEventListener('focus',()=>field.select(),{once:true});
 sync();
 field.focus();
}

// ------------------------- edit (rename / privacy) ---------------------------
function settingsContent(row,{nameOnly=false}={}){
 return '<section class="ws-m-modal ws-m-settings" role="dialog" aria-modal="true" aria-labelledby="ws-m-settings-title">'+
  '<button type="button" class="ws-m-icon-button ws-m-modal-close" data-ws01-close aria-label="Close">'+workspaceIcon('x')+'</button>'+
  '<h2 id="ws-m-settings-title" class="ws-m-modal-title">'+(nameOnly?'Rename workspace':'Edit workspace')+'</h2>'+
  '<form id="ws-m-settings-form" novalidate>'+
  '<div class="ws-m-create-avatar '+toneClass(row.id)+'" data-ws-m-preview aria-hidden="true">'+escape(workspaceInitial(row.name))+'</div>'+
  '<label class="ws-m-label" for="ws-m-settings-name">Workspace name</label>'+
  '<input id="ws-m-settings-name" class="ws-m-input" type="text" name="name" maxlength="80" minlength="2" autocomplete="off" spellcheck="false" required value="'+escape(row.name)+'"/>'+
  (nameOnly?'':'<fieldset class="ws-m-privacy"><legend class="ws-m-label">Privacy</legend>'+
  '<label class="ws-m-radio"><input type="radio" name="privacy" value="open"'+(row.privacy==='open'?' checked':'')+'/><span>Open</span></label>'+
  '<label class="ws-m-radio"><input type="radio" name="privacy" value="closed"'+(row.privacy!=='open'?' checked':'')+'/><span>Closed</span>'+
  '<span class="ws-m-privacy-icon" aria-hidden="true">'+workspaceIcon('lock')+'</span></label></fieldset>'+
  '<p class="ws-m-help" data-ws-m-privacy-help>'+PRIVACY_HELP[row.privacy==='open'?'open':'closed']+'</p>')+
  '<p class="ws-m-feedback" role="status" aria-live="polite"></p>'+
  '<footer class="ws-m-modal-footer"><button type="button" class="ws-m-tertiary" data-ws01-close>Cancel</button>'+
  '<button type="submit" class="ws-m-primary" disabled>Save</button></footer></form></section>';
}
function openSettings(session,workspaceId,{nameOnly=false}={}){
 const {options}=session;
 const row=session.directory.rows.find(item=>item.id===workspaceId);
 if(!row||row.canManage!==true||typeof options.lifecycle?.update!=='function'){
  options.notify?.('Only an owner of this workspace or an admin can edit it.',true);return;
 }
 const layer=panel(settingsContent(row,{nameOnly}),'settings',{backdrop:false});
 const form=layer.querySelector('#ws-m-settings-form');
 const field=form.querySelector('#ws-m-settings-name');
 const submit=form.querySelector('[type="submit"]');
 const feedback=form.querySelector('.ws-m-feedback');
 const preview=form.querySelector('[data-ws-m-preview]');
 let busy=false;
 const chosen=()=>nameOnly?row.privacy:new FormData(form).get('privacy');
 const sync=()=>{
  const privacy=chosen();
  preview.textContent=workspaceInitial(field.value||row.name);
  if(!nameOnly)form.querySelector('[data-ws-m-privacy-help]').textContent=PRIVACY_HELP[privacy]||'';
  const proposal=validateWorkspaceProposal({name:field.value,privacy});
  submit.disabled=busy||!proposal.valid||(proposal.name===row.name&&privacy===row.privacy);
 };
 form.addEventListener('input',()=>{if(!busy){feedback.textContent='';sync();}});
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(busy)return;
  const proposal=validateWorkspaceProposal({name:field.value,privacy:chosen()});
  if(!proposal.valid){feedback.textContent=proposal.reason;return;}
  busy=true;sync();submit.textContent='Saving…';
  try{
   const receipt=await options.lifecycle.update({workspaceId:row.id,name:proposal.name,privacy:proposal.privacy});
   if(activeOverlay!==layer)return;
   closeWorkspacePanels();
   options.notify?.(!receipt.updated?'No changes to save.':nameOnly?'Workspace renamed.':'Workspace updated.');
   await options.onWorkspaceUpdated?.(receipt);
  }catch(error){
   if(activeOverlay!==layer)return;
   busy=false;submit.textContent='Save';sync();
   const code=Number.isInteger(error?.status)?error.status:0;
   feedback.textContent=code===401?'Your session expired. Sign in again.':
    code===403||code===404?'Only an owner of this workspace or an admin can edit it.':
    code===400||code===422?'Choose a workspace name (2–80 characters).':'The change was not confirmed. Try again.';
  }
 });
 sync();field.focus();if(nameOnly)field.select();
}

// ------------------------- header "⋯" options menu --------------------------
/** Monday-style workspace options. Each entry says whether it is available and,
 * when it is not, why (shown as a tooltip and read by screen readers). */
export function workspaceOptionEntries(directory,lifecycle={},{compact=false}={}){
 const current=directory?.rows?.find(row=>row.active);
 const protectedRow=current?.protected===true;
 const role=RELATIONS.has(current?.relation)?current.relation:'member';
 const denied=action=>'As a “workspace '+role+'” you don’t have permission to '+action+' this workspace';
 const pending='This needs a database update that hasn’t been applied yet';
 const entries=compact?[]:[['browse','layout-grid','Browse all workspaces','']];
 if(!compact&&directory?.canCreate===true&&typeof lifecycle.create==='function')entries.push(['create','plus','Add workspace','']);
 if(!compact)entries.push(['manage','settings','Manage workspace',''],['divider']);
 const editable=current?.canManage===true&&typeof lifecycle.update==='function';
 entries.push(['rename','pencil','Rename workspace',!current?'Workspace unavailable':editable?'':denied('rename')]);
 entries.push(['type',current?.privacy==='open'?'globe':'lock','Change type',
  !current?'Workspace unavailable':!editable?denied('change the type of'):protectedRow?'The main workspace type cannot be changed':'']);
 entries.push(['divider']);
 entries.push(['leave','log-out','Leave workspace',!current?'Workspace unavailable':
  protectedRow?'You cannot leave the main workspace':
  directory?.deleteReady===false?pending:
  current.lastOwner?'You are the only owner. Make someone else an owner before leaving':
  directory?.canLeave===false?'You cannot leave your only workspace':
  typeof lifecycle.leaveWorkspace!=='function'?'Leaving is not available':'']);
 entries.push(['delete','trash-2','Delete workspace',!current?'Workspace unavailable':
  protectedRow?'The main workspace cannot be deleted':
  current.canManage!==true||typeof lifecycle.deleteWorkspace!=='function'?denied('delete'):
  directory?.deleteReady===false?pending:'']);
 return entries;
}
function moreItems(session,{typeOpen=false,compact=false}={}){
 const current=session.directory.rows.find(row=>row.active);
 return workspaceOptionEntries(session.directory,session.options.lifecycle||{},{compact}).map(([id,icon,label,reason])=>{
  if(id==='divider')return '<div class="ws-m-options-divider" role="separator"></div>';
  const disabled=Boolean(reason);
  const tip=disabled?' data-ws-m-tip="'+escape(reason)+'" aria-describedby="ws-m-reason-'+id+'"':'';
  const item='<button type="button" role="menuitem" class="ws-m-menu-action'+(id==='delete'?' is-danger':'')+'" data-ws-m-action="'+id+'"'+
   (disabled?' aria-disabled="true"':'')+(id==='type'?' aria-haspopup="menu" aria-expanded="'+(typeOpen&&!disabled)+'"':'')+tip+'>'+
   workspaceIcon(icon)+'<span>'+escape(label)+'</span>'+(id==='type'?'<span class="ws-m-menu-caret" aria-hidden="true">'+workspaceIcon('chevron-right')+'</span>':'')+
   (disabled?'<span class="ws-m-sr" id="ws-m-reason-'+id+'">'+escape(reason)+'</span>':'')+'</button>';
  if(id!=='type'||!typeOpen||disabled)return item;
  const choice=(value,text,glyph)=>'<button type="button" role="menuitemradio" class="ws-m-menu-action ws-m-submenu-item" data-ws-m-type="'+value+'" aria-checked="'+(current?.privacy===value)+'">'+
   workspaceIcon(glyph)+'<span>'+text+'</span>'+(current?.privacy===value?'<span class="ws-m-menu-check" aria-hidden="true">'+workspaceIcon('check')+'</span>':'')+'</button>';
  return item+'<div class="ws-m-submenu" role="menu" aria-label="Workspace type">'+choice('open','Open','globe')+choice('closed','Closed','lock')+'</div>';
 }).join('');
}
const lifecycleErrorText=(error,verb)=>{
 const code=Number.isInteger(error?.status)?error.status:0;
 const message=String(error?.message||'');
 const stranded=/leave (\d+) member/.exec(message);
 if(code===401)return 'Your session expired. Sign in again.';
 if(error?.code==='PGRST202')return 'This needs a database update that hasn’t been applied yet.';
 if(/main workspace/i.test(message))return message.replace(/\.?$/,'.');
 if(stranded)return stranded[1]+' member'+(stranded[1]==='1'?' has':'s have')+' no other workspace. Add them to another workspace first, then delete this one.';
 if(/only workspace/i.test(message))return 'You cannot leave your only workspace.';
 if(/last owner/i.test(message))return 'You are the last owner. Make someone else an owner before leaving.';
 if(code===403)return verb==='delete'?'Only an owner of this workspace or an admin can delete it.':
  verb==='restore'?'Only System Admins and Admins can restore workspaces.':'You can’t do that in this workspace.';
 if(code===404)return 'This workspace no longer exists or was already changed.';
 if(code===409)return 'Your workspace changed in another tab. Try again.';
 return 'The change was not confirmed. Try again.';
};
function confirmContent({title,body,confirm,danger=true}){
 return '<section class="ws-m-modal ws-m-confirm" role="alertdialog" aria-modal="true" aria-labelledby="ws-m-confirm-title" aria-describedby="ws-m-confirm-body">'+
  '<button type="button" class="ws-m-icon-button ws-m-modal-close" data-ws01-close aria-label="Close">'+workspaceIcon('x')+'</button>'+
  '<h2 id="ws-m-confirm-title" class="ws-m-modal-title">'+escape(title)+'</h2>'+
  '<p id="ws-m-confirm-body" class="ws-m-confirm-body">'+body+'</p>'+
  '<p class="ws-m-feedback" role="status" aria-live="polite"></p>'+
  '<footer class="ws-m-modal-footer"><button type="button" class="ws-m-tertiary" data-ws01-close>Cancel</button>'+
  '<button type="button" class="'+(danger?'ws-m-danger':'ws-m-primary')+'" data-ws-m-confirm>'+escape(confirm)+'</button></footer></section>';
}
function openConfirm(session,spec,run){
 const layer=panel(confirmContent(spec),'confirm',{backdrop:true});
 const button=layer.querySelector('[data-ws-m-confirm]');
 const feedback=layer.querySelector('.ws-m-feedback');
 let busy=false;
 button.addEventListener('click',async()=>{
  if(busy)return;
  busy=true;button.disabled=true;button.textContent=spec.busy;feedback.textContent='';
  try{
   await run();
  }catch(error){
   if(activeOverlay!==layer)return;
   busy=false;button.disabled=false;button.textContent=spec.confirm;
   feedback.textContent=lifecycleErrorText(error,spec.verb);
  }
 });
 layer.querySelector('[data-ws01-close].ws-m-tertiary')?.focus();
}
async function removeWorkspace(session,row){
 const receipt=await session.options.lifecycle.deleteWorkspace(row.id);
 closeWorkspacePanels();
 await session.options.onWorkspaceDeleted?.(receipt,row);
}
/** Nothing in it and no one else there: delete at once, as Monday does. Undo and Trash remain. */
async function deleteEmptyWorkspace(session,row,card){
 if(session.busy)return;
 session.busy=true;card.setAttribute('aria-busy','true');
 for(const item of card.querySelectorAll('button'))item.disabled=true;
 const label=card.querySelector('[data-ws-m-action="delete"] span');
 if(label)label.textContent='Deleting workspace…';
 try{await removeWorkspace(session,row);}
 catch(error){closeWorkspacePanels();session.options.notify?.(lifecycleErrorText(error,'delete'),true);}
 finally{session.busy=false;}
}
function openDeleteConfirm(session,row){
 openConfirm(session,{verb:'delete',title:'Delete “'+row.name+'”?',confirm:'Delete',busy:'Deleting…',
  body:'Deleting this workspace removes it for everyone, including its boards, apps and members’ access. '+
   'You can restore it from Trash within 30 days.'},()=>removeWorkspace(session,row));
}
function openLeaveConfirm(session,row){
 const {options}=session;
 openConfirm(session,{verb:'leave',title:'Leave “'+row.name+'”?',confirm:'Leave workspace',busy:'Leaving…',
  body:row.privacy==='open'?'You will lose access to its boards and apps. This is an Open workspace, so you can join again from Browse all.':
   'You will lose access to its boards and apps until someone invites you again.'},async()=>{
  const receipt=await options.lifecycle.leaveWorkspace(row.id);
  closeWorkspacePanels();
  await options.onWorkspaceLeft?.(receipt,row);
 });
}
async function changeType(session,privacy,card){
 const {options}=session;
 const row=session.directory.rows.find(item=>item.active);
 if(!row||row.privacy===privacy){closeWorkspacePanels();return;}
 card?.setAttribute('aria-busy','true');
 try{
  const receipt=await options.lifecycle.update({workspaceId:row.id,name:row.name,privacy});
  closeWorkspacePanels();
  options.notify?.('Workspace type changed to '+(privacy==='open'?'Open':'Closed')+'.');
  await options.onWorkspaceUpdated?.(receipt);
 }catch(error){
  card?.removeAttribute('aria-busy');
  options.notify?.(lifecycleErrorText(error,'update'),true);
 }
}
async function restoreFromTrash(session,workspaceId,button,redraw){
 const {options}=session;
 if(typeof options.lifecycle?.restoreWorkspace!=='function')return;
 button.disabled=true;button.setAttribute('aria-busy','true');
 try{
  const receipt=await options.lifecycle.restoreWorkspace(workspaceId);
  session.trash={status:'ready',rows:(session.trash?.rows||[]).filter(row=>row.id!==workspaceId),
   message:'“'+receipt.name+'” was restored.'};
  redraw();
  await session.load();
  await options.onWorkspaceRestored?.(receipt);
 }catch(error){
  button.disabled=false;button.removeAttribute('aria-busy');
  session.trash={...(session.trash||{rows:[]}),status:'ready',message:lifecycleErrorText(error,'restore')};
  redraw();
 }
}
function openMore(session,anchor,{compact=false}={}){
 let typeOpen=false;
 const layer=panel('<section class="ws-m-options'+(compact?' ws-m-options-page':'')+'" role="menu" aria-label="Workspace options">'+moreItems(session,{compact})+'</section>','options');
 const card=layer.querySelector('.ws-m-options');
 placeUnder(card,anchor,{width:248});
 anchor?.setAttribute?.('aria-expanded','true');
 const redraw=(force=false)=>{
  if(activeOverlay!==layer)return;
  if(session.busy)return;
  const html=moreItems(session,{typeOpen,compact});
  if(!force&&card.dataset.items===html)return;
  const focused=document.activeElement?.dataset?.wsMAction;
  card.innerHTML=html;card.dataset.items=html;
  (card.querySelector('[data-ws-m-action="'+focused+'"]')||card.querySelector('[role="menuitem"]'))?.focus();
 };
 card.dataset.items=card.innerHTML;
 session.listeners.add(()=>redraw());
 layer.addEventListener('keydown',event=>{
  if(!['ArrowDown','ArrowUp'].includes(event.key))return;
  const items=[...layer.querySelectorAll('[role="menuitem"],[role="menuitemradio"]')];
  event.preventDefault();
  const index=items.indexOf(document.activeElement);
  items[event.key==='ArrowDown'?(index+1)%items.length:(index-1+items.length)%items.length]?.focus();
 });
 layer.addEventListener('click',event=>{
  const type=event.target.closest('[data-ws-m-type]')?.dataset.wsMType;
  if(type){void changeType(session,type,card);return;}
  const button=event.target.closest('[data-ws-m-action]');
  if(!button||button.getAttribute('aria-disabled')==='true')return;
  const action=button.dataset.wsMAction;
  const current=session.directory.rows.find(row=>row.active);
  if(action==='browse')openBrowse(session);
  if(action==='create')openCreate(session);
  if(action==='rename')openSettings(session,current?.id,{nameOnly:true});
  if(action==='type'){typeOpen=!typeOpen;redraw(true);card.querySelector('[data-ws-m-type]')?.focus();}
  if(action==='leave'&&current)openLeaveConfirm(session,current);
  if(action==='delete'&&current){if(current.empty)void deleteEmptyWorkspace(session,current,card);else openDeleteConfirm(session,current);}
  if(action==='manage'){closeWorkspacePanels();session.options.onManageWorkspace?.();}
 });
 layer.querySelector('[role="menuitem"]')?.focus();
}

/** Monday's page after a delete: the workspace is gone, restore from Trash. */
export function renderWorkspaceDeletedPage(notice,{canRestore=false}={}){
 return '<section class="ws-m-deleted-page" aria-labelledby="ws-m-deleted-title">'+
  '<span class="ws-m-deleted-art" aria-hidden="true">'+workspaceIcon('trash-2')+'</span>'+
  '<h1 id="ws-m-deleted-title" class="ws-m-deleted-title">“'+escape(notice?.name||'Workspace')+'” workspace has been deleted</h1>'+
  '<p class="ws-m-deleted-sub">Recently deleted workspaces can be restored through '+
  (canRestore?'<button type="button" class="ws-m-link" data-action="ws-m-trash">Trash</button>':'Trash by a System Admin or Admin')+'.</p></section>';
}

function startSession(current,options,anchor){
 const session=createDirectorySession(current,options);
 returnFocus=anchor||document.activeElement;
 return session;
}
/** Workspace dropdown under the sidebar trigger (also used by the mobile header). */
export function openWorkspaceSelector(current,options={}){
 if(activeOverlay){closeWorkspacePanels();return;}
 const anchor=options.anchor||document.activeElement;
 const session=startSession(current,options,anchor);
 openMenu(session,anchor?.closest?.('[data-action="ws01-open"]')||anchor);
 void session.load();
}
export function openWorkspaceBrowser(current,options={}){
 const session=startSession(current,options,options.anchor);
 openBrowse(session,{tab:options.tab||null});
 void session.load().then(()=>{
  if(options.tab==='trash'&&session.browse?.tab!=='trash'&&canUseTrash(session)&&activeOverlay){
   session.browse.tab='trash';session.notify();
   const main=document.querySelector('[data-ws-m-browse-main]');
   if(main)void loadTrash(session,()=>{main.innerHTML=browseResults(session,session.browse);});
  }
 });
}
export function openWorkspaceCreate(current,options={}){
 const session=startSession(current,options,options.anchor);
 if(session.directory.canCreate===true)openCreate(session);
 void session.load().then(()=>{
  if(activeOverlay)return;
  if(session.directory.canCreate===true)openCreate(session);
  else options.notify?.('Only System Admins and Admins can add workspaces.',true);
 });
}
export function openWorkspaceSettings(current,options={}){
 const session=startSession(current,options,options.anchor);
 const id=session.current?.id;
 if(session.directory.rows.find(row=>row.id===id)?.canManage===true)openSettings(session,id);
 else void session.load().then(()=>openSettings(session,id));
}
export function openWorkspaceOptions(current,options={}){
 if(activeOverlay){closeWorkspacePanels();return;}
 const anchor=options.anchor||document.activeElement;
 const session=startSession(current,options,anchor);
 openMore(session,anchor,{compact:options.compact===true});
 void session.load();
}

function inviteContent(current,{enabled=false}={}){
 const title=escape(current.name);
 return '<section class="ws02-invite-card" role="dialog" aria-modal="true"'+
  ' aria-labelledby="ws02-invite-title" aria-describedby="ws02-invite-description">'+
  '<header class="ws02-invite-heading"><div><p class="ws02-eyebrow">WORKSPACE INVITATION</p>'+
  '<h2 id="ws02-invite-title">Invite people to '+title+'</h2></div>'+
  '<button type="button" data-ws01-close aria-label="Close invitations">'+workspaceIcon('x')+'</button></header>'+
  '<p id="ws02-invite-description" class="ws02-invite-subtitle">'+
  'Send an email invitation. People with an APSYNTRA account can sign in and accept; new users can request account access first.</p>'+
  '<form id="ws02-invite-preview" novalidate>'+
  '<div class="ws02-invite-field"><label for="ws02-invite-email">Email address</label>'+
  '<input id="ws02-invite-email" name="email" type="email" maxlength="254" '+
   'placeholder="name@company.com" autocomplete="email" inputmode="email" spellcheck="false" required>'+
  '<small>We will send a one-time invitation link to this address.</small></div>'+
  '<div class="ws02-invite-field"><label for="ws02-invite-message">Message <span>(optional)</span></label>'+
  '<textarea name="message" id="ws02-invite-message" rows="3" maxlength="500"'+
  ' placeholder="Add a short note to your invitation"></textarea></div>'+
  '<div class="ws02-invite-access"><span class="ws02-invite-access-icon" aria-hidden="true">'+workspaceIcon('check')+'</span>'+
  '<span><strong>Workspace access</strong><small>Member</small></span></div>'+
  '<p class="ws02-invite-feedback" role="status" aria-live="polite"></p>'+
  '<footer class="ws02-invite-footer">'+
  '<button type="button" class="ws02-secondary" data-ws01-close>Cancel</button>'+
  '<button type="submit" class="ws02-send" '+(enabled?'':'disabled')+'>Send invitation</button>'+
  '</footer></form>'+
  '<section class="ws11-manage" aria-label="Workspace invitations">'+
  '<div class="ws11-manage-heading"><h3>Invitations</h3>'+
  '<button type="button" data-ws11-refresh>Refresh</button></div>'+
  '<p class="ws11-manage-feedback" role="status" aria-live="polite">Loading invitations…</p>'+
  '<div class="ws11-invite-list" aria-live="polite"></div></section></section>';
}
/** Text for a failed invitation history request. An empty history is never an error. */
export function invitationHistoryErrorMessage(error){
 const status=error?.status,code=error?.code;
 if(code==='INVITATION_BACKEND_NOT_DEPLOYED')
  return 'The invitation history service is not deployed yet.';
 if(code==='WORKSPACE_CONTEXT_CHANGED')
  return 'Your selected workspace changed. Reopen invitations from the workspace you want to manage.';
 if(status===503)return 'Invitation history is temporarily unavailable.';
 if(status===401)return 'Sign in again to view invitations.';
 if(status===403)return 'Invitation history is unavailable for this workspace: only workspace owners and admins can view it.';
 return 'Invitation status could not be refreshed. Try again.';
}
/** Text for a definitive refusal that happened before any invitation or email existed. */
export function invitationRefusalMessage(error){
 switch(error?.code){
  case 'INVITATION_ALREADY_MEMBER':return 'This person is already a member of this workspace. No email was sent.';
  case 'INVITATION_ALREADY_PENDING':return 'A pending invitation already exists for this email. Revoke it below to send a new one. No email was sent.';
  case 'INVITATION_RATE_LIMITED':return 'Invitation limits were reached (5 per hour per sender, 2 per day per email). Try again later. No email was sent.';
  case 'INVITATION_MANAGER_REQUIRED':return 'Only workspace owners and admins can send invitations. No email was sent.';
  case 'INVITATION_FEATURE_DISABLED':return 'Invitations are turned off for this workspace. No email was sent.';
  case 'WORKSPACE_CONTEXT_CHANGED':return 'Your selected workspace changed. Reopen invitations from the workspace you want to invite to. No email was sent.';
  default:return '';
 }
}
function openInvites(current,options={}){
 const row=workspaceFromSignedContext(current);
 if(!row)return;
 const enabled=options.enabled===true&&typeof options.sendInvitation==='function'&&
  typeof options.checkInvitationAvailability==='function';
 const layer=panel(inviteContent(row,{enabled}),'invite');
 const form=layer.querySelector('#ws02-invite-preview');
 const canManage=options.managementEnabled===true&&
  typeof options.listInvitations==='function'&&
  typeof options.revokeInvitation==='function';
 let managementBusy=false,managementRefreshPending=false;
 const manageFeedback=layer.querySelector('.ws11-manage-feedback');
 const manageList=layer.querySelector('.ws11-invite-list');
 const refresh=layer.querySelector('[data-ws11-refresh]');
 refresh.disabled=!canManage;
 // Never leave "Loading invitations…" on screen when no history request will run.
 if(!canManage)manageFeedback.textContent='Invitation history is not available in this view.';
 const draw=listing=>{
  if(!listing||listing.status!=='SIGNED_MANAGER_LIST'||listing.workspaceId!==row.id){
   manageList.replaceChildren();return;
  }
  const nodes=listing.invitations.map(invitation=>{
   const article=document.createElement('article');
   article.className='ws11-invite-row';
   const detail=document.createElement('div'),email=document.createElement('strong');
   const meta=document.createElement('small'),state=document.createElement('span');
   email.textContent=invitation.email;
   meta.textContent='Sent '+new Date(invitation.issuedAt).toLocaleDateString()+
    ' · Expires '+new Date(invitation.expiresAt).toLocaleDateString();
   state.className='ws02-invite-state is-'+invitation.state;
   state.textContent=invitation.state.charAt(0).toUpperCase()+invitation.state.slice(1);
   detail.append(email,meta);article.append(detail,state);
   if(invitation.state==='pending'){
    const revoke=document.createElement('button');
    revoke.type='button';revoke.className='ws02-invite-revoke';
    revoke.dataset.ws11Revoke=invitation.id;
    revoke.textContent='Revoke';article.append(revoke);
   }
   return article;
  });
  manageList.replaceChildren(...nodes);
  manageFeedback.textContent=nodes.length?
   'Invitation status is up to date.':
   'No invitations are recorded for this workspace yet.';
 };
 const load=async()=>{
  if(!canManage||!layer.isConnected||activeOverlay!==layer)return;
  if(managementBusy){managementRefreshPending=true;return;}
  managementBusy=true;refresh.disabled=true;
  manageFeedback.textContent='Refreshing invitations…';
  try{
   const listing=await options.listInvitations(row.id);
   if(activeOverlay===layer&&layer.isConnected)draw(listing);
  }catch(error){
   if(activeOverlay===layer&&layer.isConnected){
    manageList.replaceChildren();
    manageFeedback.textContent=invitationHistoryErrorMessage(error);
   }
  }finally{
   managementBusy=false;
   if(activeOverlay===layer&&layer.isConnected)refresh.disabled=!canManage;
   if(managementRefreshPending&&activeOverlay===layer&&layer.isConnected){
    managementRefreshPending=false;
    void load();
   }
  }
 };
 refresh.addEventListener('click',()=>{void load();});
 manageList.addEventListener('click',async event=>{
  const target=event.target.closest('[data-ws11-revoke]');
  const inviteId=target?.dataset.ws11Revoke;
  if(!canManage||managementBusy||!validUuid(inviteId)||!layer.isConnected||
   activeOverlay!==layer)return;
  const requestId=globalThis.crypto?.randomUUID?.();
  if(!validUuid(requestId))return;
  managementBusy=true;refresh.disabled=true;target.disabled=true;
  manageFeedback.textContent='Revoking invitation…';
  try{
   const receipt=await options.revokeInvitation({workspaceId:row.id,invitationId:inviteId,requestId});
   if(activeOverlay!==layer||!layer.isConnected)return;
   if(receipt?.state!=='revoked'||receipt?.invitationId!==inviteId)throw Error('Unverified');
   manageFeedback.textContent='Invitation revoked.';
  }catch{
   if(activeOverlay!==layer||!layer.isConnected)return;
   manageFeedback.textContent='Revocation was not confirmed. Refresh invitations before trying again.';
  }finally{
   managementBusy=false;
   if(activeOverlay===layer&&layer.isConnected)refresh.disabled=!canManage;
  }
  void load();
 });
 if(canManage)void load();
 let busy=false,completed=false,requestId='',requestDraft='';
 const button=form.querySelector('[type="submit"]');
 const feedback=form.querySelector('.ws02-invite-feedback');
 const draft=()=>{
  const data=new FormData(form);
  return validateDirectEmailInvitation({email:data.get('email'),message:data.get('message')});
 };
 form.addEventListener('input',event=>{
  if(busy||completed)return;
  feedback.textContent='';
  if(event.target.id==='ws02-invite-email')event.target.removeAttribute('aria-invalid');
 });
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(!enabled||busy||completed||!layer.isConnected||activeOverlay!==layer)return;
  const result=draft();
  if(!result.valid){
   feedback.textContent=result.reason;
   form.querySelector('#ws02-invite-email').setAttribute('aria-invalid','true');
   return;
  }
  const fingerprint=JSON.stringify([row.id,result.email,'member',result.message]);
  if(requestDraft!==fingerprint){
   requestId=globalThis.crypto?.randomUUID?.()||'';requestDraft=fingerprint;
  }
  if(!validUuid(requestId)){feedback.textContent='Could not prepare this invitation. No email was sent.';return;}
  busy=true;button.disabled=true;feedback.textContent='Preparing invitation…';
  let serviceReady=false;
  try{
   const readiness=await options.checkInvitationAvailability(row.id);
   if(readiness?.status!=='SIGNED_INVITATION_READINESS'||readiness.workspaceId!==row.id)
    throw Error('Readiness not verified');
   if(readiness.ready!==true){
    feedback.textContent=readiness.reason==='delivery_configuration_missing'?
     'Email delivery is not configured yet. No invitation was sent.':
     'Invitations are not available yet. No email was sent.';
    return;
   }
   serviceReady=true;
   if(activeOverlay!==layer||!layer.isConnected)return;
   feedback.textContent='Sending invitation…';
   const receipt=await options.sendInvitation({workspaceId:row.id,
    requestId,email:result.email,role:'member',message:result.message});
   if(activeOverlay!==layer||!layer.isConnected)return;
   if(!validUuid(receipt?.invitationId)||!['delivery-submitted','already-issued'].includes(receipt?.state))
    throw Error('Unconfirmed server receipt');
   completed=true;
   button.textContent=receipt.state==='delivery-submitted'?'Invitation sent':'Already invited';
   feedback.textContent=receipt.state==='delivery-submitted'?
    'Invitation accepted by the email service. The recipient joins after signing in and accepting.':
    'This invitation was already issued. Check the invitation list for its current status.';
   void load();
  }catch(error){
   if(activeOverlay!==layer||!layer.isConnected)return;
   const refusal=invitationRefusalMessage(error);
   if(refusal){
    // A definitive server refusal: nothing was issued and no email was sent.
    feedback.textContent=refusal;
    form.querySelector('#ws02-invite-email').setAttribute('aria-invalid','true');
    requestDraft='';
    if(serviceReady)void load();
    return;
   }
   if(serviceReady){
    completed=true;
    button.textContent='Check invitations';
    feedback.textContent='The delivery result is unconfirmed. Do not send another invitation; refresh the invitation list to check its status.';
    void load();
   }else{
    feedback.textContent=error?.status===401?'Your session expired. Sign in again before sending an invitation.':
     error?.status===403?'You cannot send invitations from this workspace. No email was sent.':
     error?.code==='INVITATION_BACKEND_NOT_DEPLOYED'?'Workspace Invitation backend is not deployed. No email was sent.':
     'The invitation service is unavailable. No email was sent.';
   }
  }finally{
   busy=false;
   if(activeOverlay===layer&&layer.isConnected)button.disabled=completed;
  }
 });
 form.querySelector('#ws02-invite-email').focus();
}
export function openWorkspaceInvitationDialog(current,options={}){
 const row=workspaceFromSignedContext(current);
 if(!row)return;
 returnFocus=document.activeElement;
 openInvites(row,options);
}
