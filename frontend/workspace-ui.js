import {isOverlayDismissClick} from './form-dismissal.js';
/** Signed workspace catalog and lifecycle interface.
 * Discovery and creation use separately authorized server contracts; selection,
 * configuration and invitation delivery retain their explicit safety boundaries.
 * No fabricated memberships, independent auth or browser-persisted scope.
 */
import {lucideMarkup} from './lucide-icons.js';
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
export function renderWorkspaceSwitcher(current){
 const row=workspaceFromSignedContext(current);
 const title=escape(row?.name||'Workspace unavailable');
 return '<div class="workspace-switcher ws01-trigger-wrap">'+
  '<button type="button" class="ws01-switcher-button" data-action="ws01-open"'+
  ' aria-label="Browse workspace: '+title+'" aria-haspopup="dialog">'+
  '<span class="workspace-icon" aria-hidden="true">'+
   escape((row?.name||'W').slice(0,1).toUpperCase())+'</span>'+
  '<span class="sidebar-workspace-copy"><span class="workspace-name">'+title+'</span>'+
  '<span class="workspace-sub">'+(row?'<span class="sidebar-workspace-dot" aria-hidden="true"></span>Connected workspace':'No workspace selected')+'</span></span>'+
  '<span class="ws01-chevron" aria-hidden="true">'+workspaceIcon('chevrons-down')+'</span></button></div>';
}
let activeOverlay=null,returnFocus=null;
export function closeWorkspacePanels(){
 const old=activeOverlay;
 activeOverlay=null;
 old?.remove();
 if(returnFocus?.isConnected)returnFocus.focus({preventScroll:true});
 returnFocus=null;
}
function panel(html,kind){
 // Modal transitions retain the original invoker for focus restoration.
 activeOverlay?.remove();
 activeOverlay=null;
 const layer=document.createElement('div');
 layer.className='ws01-overlay ws01-'+kind;
 layer.dataset.workspacePanel=kind;
 layer.innerHTML=html;
 activeOverlay=layer;
 document.body.append(layer);
 layer.addEventListener('click',e=>{
  if(isOverlayDismissClick(e,layer,'[data-ws01-close]',{allowBackdrop:!layer.querySelector('form')}))closeWorkspacePanels();
 });
 layer.addEventListener('keydown',e=>{
  if(e.defaultPrevented||e.isComposing)return;
  if(e.key==='Escape'){
   e.preventDefault();e.stopPropagation();closeWorkspacePanels();return;
  }
  if(e.key!=='Tab')return;
  const allowed=[...layer.querySelectorAll('button:not([disabled]),input:not([disabled]),textarea:not([disabled]),select:not([disabled]),[href]')]
   .filter(el=>el.offsetParent!==null);
  if(!allowed.length)return;
  if(e.shiftKey&&document.activeElement===allowed[0]){
   e.preventDefault();allowed.at(-1).focus();
  }else if(!e.shiftKey&&document.activeElement===allowed.at(-1)){
   e.preventDefault();allowed[0].focus();
  }
 });
 return layer;
}
function switchingUiReady(options={}){
 return options.switchingEnabled===true&&
  typeof options.lifecycle?.discover==='function'&&
  typeof options.lifecycle?.select==='function'&&
  typeof options.onWorkspaceSwitched==='function';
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
function rowMarkup(row,options={}){
 // Row interaction opens signed metadata, not an unauthorized workspace switch.
 const escapedBadge=escape(workspaceEntryRoleBadge(row,options));
 const state=row.active?'Current workspace':switchingUiReady(options)?'Available to switch':'Switching unavailable';
 return '<div class="ws01-entry" data-current="'+row.active+'"><button type="button" class="ws01-entry-button"'+
  ' data-ws01-action="details" data-ws01-workspace="'+escape(row.id)+'"'+
  ' aria-label="View details for '+escape(row.name)+', '+escapedBadge+', '+state+'">'+
  '<span class="ws01-entry-icon" aria-hidden="true">'+
  escape(row.name.slice(0,1).toUpperCase())+'</span><span class="ws01-entry-copy">'+
  '<strong>'+escape(row.name)+'</strong><small>'+state+'</small></span>'+
  '<span class="ws01-entry-badge">'+escapedBadge+'</span>'+
  workspaceIcon(row.active?'circle-check':'chevron-right')+'</button></div>';
}
function resultsMarkup(catalog,tab,query,options={}){
 const rows=visibleWorkspaces(catalog,{tab,query});
 return rows.length?rows.map(row=>rowMarkup(row,options)).join(''):
  '<p class="ws01-empty" role="status">No matches. Try another name or filter.</p>';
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
function detailsContent(row,{canSwitch=false}={}){
 const name=escape(row.name);
 return '<section class="ws01-details-card" role="dialog" aria-modal="true"'+
  ' aria-labelledby="ws01-details-title">'+
  '<header class="ws01-details-heading"><h2 id="ws01-details-title">'+name+'</h2>'+
  '<button type="button" class="ws01-close" data-ws01-close aria-label="Close workspace details">'+workspaceIcon('x')+'</button></header>'+
  '<p class="ws01-details-description">Your membership and workspace settings</p>'+
  '<dl class="ws01-details-fields"><div><dt>Membership</dt><dd>'+escape(row.relation)+'</dd></div>'+
  '<div><dt>Privacy</dt><dd>'+escape(row.privacy||'Not provided by current context')+'</dd></div>'+
  '<div><dt>Session</dt><dd>'+(row.active?'Current workspace':canSwitch?'Available to switch':'Not active · switching unavailable')+'</dd></div></dl>'+
  '<p class="ws01-details-note" role="status">'+(row.active?
   'You are already working in this workspace.':
   (canSwitch?'Your access will be checked again before this workspace opens.':
   'You can view this membership. Switching is currently unavailable.'))+'</p>'+
  (row.relation==='owner'?
   '<p class="ws01-details-note">Ownership transfers will be limited to the current owner or a server-approved IT Admin. The recipient must already be a verified workspace member.</p>'+
   '<button type="button" disabled title="Ownership transfer requires approved signed backend">Transfer workspace ownership — pending activation</button>':'')+
  '<div class="ws01-details-actions"><button type="button" data-ws01-action="back">Back to workspaces</button>'+
  '<button type="button" data-ws01-action="configure">Configuration</button>'+
  (row.active?'<button type="button" class="ws01-details-primary" data-ws01-action="open-current">Open current workspace</button>':
   (canSwitch?'<button type="button" class="ws01-details-primary" data-ws01-action="select">Switch workspace</button>':
   '<button type="button" disabled title="Workspace switching is not activated">Switch workspace — unavailable</button>'))+
  '</div>'+(canSwitch?'<p class="ws01-config-feedback" data-ws01-switch-feedback role="status" aria-live="polite"></p>':'')+'</section>';
}
/** A configuration becomes editable only after a fresh signed read receipt.
 * Until server activation, keep the existing owner draft validation behavior. */
function configurationContent(row,{live=false,settings=null,loading=false,error=''}={}){
 const ownerDraft=row.relation==='owner'&&row.verifiedScope==='SIGNED_MEMBER_RPC';
 const verifiedEdit=live&&ownerDraft&&settings?.workspaceId===row.id&&settings.canEdit===true;
 const editable=live?verifiedEdit:ownerDraft;
 const name=live&&settings?settings.name:row.name;
 const privacy=live&&settings?settings.privacy:row.privacy;
 return '<section class="ws01-details-card" role="dialog" aria-modal="true" aria-labelledby="ws01-config-title">'+
  '<header class="ws01-details-heading"><h2 id="ws01-config-title">Workspace configuration</h2>'+
  '<button type="button" class="ws01-close" data-ws01-close aria-label="Close configuration">'+workspaceIcon('x')+'</button></header>'+
  '<p class="ws01-details-description">Review settings for '+escape(row.name)+'. '+
   (live?'Settings require fresh server-authorized owner access.':
    'No configuration writes are activated.')+'</p>'+
  '<form id="ws01-config-preview" novalidate>'+
  '<label for="ws01-config-name">Workspace name</label>'+
  '<input id="ws01-config-name" name="name" type="text" minlength="2" maxlength="80" value="'+escape(name)+'"'+(editable?'':' disabled')+'/>'+
  '<fieldset><legend>Privacy</legend>'+
  '<label><input type="radio" name="privacy" value="closed"'+(privacy==='closed'?' checked':'')+(editable?'':' disabled')+'/> Closed</label>'+
  '<label><input type="radio" name="privacy" value="open"'+(privacy==='open'?' checked':'')+(editable?'':' disabled')+'/> Open</label></fieldset>'+
  '<p class="ws01-details-note">'+(live?
   'Saving uses a server-supplied revision and rechecks the signed configuration; switching is unchanged.':
   'Only owners can validate a settings draft. Saving configuration requires a separate server-authorized update contract. Nothing entered here is saved.')+'</p>'+
  '<p class="ws01-config-feedback" role="status" aria-live="polite">'+
   escape(error||(loading?'Checking signed configuration access…':''))+'</p>'+
  '<div class="ws01-details-actions"><button type="button" data-ws01-action="back-details">Back to details</button>'+
  (editable?'<button type="submit" class="ws01-details-primary">'+
   (live?'Save workspace settings':'Validate settings draft')+'</button>':
   (live&&error?'<button type="button" data-ws01-action="retry-config">Retry signed configuration read</button>':
    '<button type="button" disabled>'+(loading?'Checking access…':'Owner permissions required')+'</button>'))+
  '</div></form></section>';
}
function openDetails(catalog,workspaceId,options={}){
 const row=workspaceDetailsFor(catalog,workspaceId);
 if(!row)return;
 // This is a presentation gate, never an authorization grant. Production
 // activation also requires the reviewed signed selection RPC and DB flag.
 const canSwitch=switchingUiReady(options)&&!row.active&&
  row.verifiedScope==='SIGNED_MEMBER_RPC';
 const layer=panel(detailsContent(row,{canSwitch}),'details');
 let selecting=false;
 layer.addEventListener('click',async event=>{
  const action=event.target.closest('[data-ws01-action]')?.dataset.ws01Action;
  if(selecting)return; // Prevent overlapping requests and navigation while pending.
  if(action==='select'&&canSwitch&&!event.target.closest('[data-ws01-action=select]').disabled){
   selecting=true;
   const button=layer.querySelector('[data-ws01-action="select"]');
   const feedback=layer.querySelector('[data-ws01-switch-feedback]');
   button.disabled=true;
   button.textContent='Switching…';
   button.setAttribute('aria-busy','true');
   feedback.textContent='Checking your workspace access…';
   try{
    const known=options.selectorSession?.catalog||catalog;
    const current=known?.rows?.find(item=>item.active===true&&
      item.verifiedScope==='SIGNED_MEMBER_RPC');
    if(!current)throw Error('Current workspace unavailable');
    const selectionReceipt=await requestSignedWorkspaceSwitch({
     lifecycle:options.lifecycle,workspaceId:row.id,
     expectedWorkspaceId:current.id
    });
    // The app reconciles workspace-scoped state in place after the verified
    // server transition; no full page reload is required.
    await options.onWorkspaceSwitched(selectionReceipt,row);
   }catch(error){
    if(activeOverlay!==layer||!layer.isConnected)return;
    const code=Number.isInteger(error?.status)?error.status:0;
    feedback.textContent=code===401?
     'Your signed session expired. Sign in again before switching.':
     code===403||code===404?
     'Server access to that workspace could not be confirmed. Refresh the workspace list before retrying.':
     code===409?
     'Your workspace selection changed in another session. Refresh the workspace list and try again.':
     'The workspace switch could not be confirmed. Refresh the workspace list before trying again.';
    // A request may have committed. Keep this submit disabled, but let the
    // user navigate back to discover the authoritative selection again.
    selecting=false;
    button.removeAttribute('aria-busy');
    button.textContent='Switch unavailable';
    layer.querySelector('[data-ws01-action="back"]').focus();
    // Never automatically retry a potentially committed selection RPC.
   }
   return;
  }
  if(action==='back'){
   openBrowse(options.selectorSession?.catalog||catalog,options);
   if(layer.querySelector('[data-ws01-action="select"]')?.disabled)
    void options.selectorSession?.load?.();
  }
  if(action==='configure')openConfiguration(catalog,row.id,options);
  if(action==='open-current'&&row.active){
   closeWorkspacePanels();
   options.onOpenCurrent?.();
  }
 });
 layer.querySelector('[data-ws01-action="back"]').focus();
}
function openConfiguration(catalog,workspaceId,options={}){
 const row=workspaceDetailsFor(catalog,workspaceId);
 if(!row)return;
 // Flag is supplied from the typed lifecycle module by the application shell.
 // Never infer activation from a visible owner badge or an available method.
 const live=options.configurationEnabled===true&&
  typeof options.lifecycle?.readConfiguration==='function'&&
  typeof options.lifecycle?.updateConfiguration==='function';
 const layer=panel(configurationContent(row,{live,loading:live}),'configuration');
 let signed=null,busy=false,completed=false,readRun=0;
 const active=()=>activeOverlay===layer&&layer.isConnected;
 const focusForm=()=>{
  (layer.querySelector('#ws01-config-name:not([disabled])')||
   layer.querySelector('[data-ws01-action="retry-config"]')||
   layer.querySelector('[data-ws01-action="back-details"]'))?.focus();
 };
 const load=async()=>{
  if(!live||busy||completed)return;
  const id=++readRun;
  layer.firstElementChild.outerHTML=configurationContent(row,{live,loading:true});
  try{
   const result=await options.lifecycle.readConfiguration(row.id);
   if(!active()||readRun!==id)return;
   if(result?.workspaceId!==row.id)throw Error('Unexpected signed settings scope');
   signed=result;
   layer.firstElementChild.outerHTML=configurationContent(row,{live,settings:signed});
  }catch{
   if(!active()||readRun!==id)return;
   signed=null;
   layer.firstElementChild.outerHTML=configurationContent(row,{live,
    error:'Could not verify signed workspace configuration. No changes can be saved. Retry the authorized read.'});
  }
  focusForm();
 };
 layer.addEventListener('click',event=>{
  if(event.target.closest('[data-ws01-action="back-details"]')){
   readRun++;
   openDetails(options.selectorSession?.catalog||catalog,row.id,options);
  }
  if(event.target.closest('[data-ws01-action="retry-config"]'))void load();
 });
 layer.addEventListener('submit',async event=>{
  if(!event.target.matches('#ws01-config-preview'))return;
  event.preventDefault();
  if(busy||completed)return;
  const form=event.target;
  const field=form.querySelector('#ws01-config-name');
  const data=new FormData(form);
  const proposal=validateWorkspaceProposal({name:data.get('name'),privacy:data.get('privacy')});
  field.setAttribute('aria-invalid',String(!proposal.valid));
  const feedback=form.querySelector('.ws01-config-feedback');
  if(!proposal.valid){feedback.textContent=proposal.reason;return;}
  if(!live){
   feedback.textContent='Settings draft validated. No changes were saved; workspace updates require server authorization.';
   return;
  }
  if(!signed?.canEdit||signed.workspaceId!==row.id)return;
  busy=true;
  const submit=form.querySelector('button[type="submit"]');
  submit.disabled=true;
  field.disabled=true;
  for(const radio of form.querySelectorAll('input[name="privacy"]'))radio.disabled=true;
  feedback.textContent='Requesting signed owner authorization…';
  let saved=null,confirmed=null,error=null;
  try{
   saved=await options.lifecycle.updateConfiguration({
    workspaceId:row.id,name:proposal.name,privacy:proposal.privacy,
    expectedRevision:signed.revision
   });
   // Mutation receipts alone are insufficient. Re-read the server state
   // before reporting persistence or refreshing the visible membership list.
   confirmed=await options.lifecycle.readConfiguration(row.id);
   if(confirmed?.workspaceId!==row.id||
      confirmed?.name!==saved.name||confirmed?.privacy!==saved.privacy||
      confirmed?.revision!==saved.revision)
    throw Error('Configuration commit could not be independently verified.');
  }catch(cause){error=cause;}
  busy=false;
  if(!active()||!form.isConnected)return;
  if(!error){
   completed=true;signed=confirmed;
   feedback.textContent=saved.updated?
    'Workspace settings saved and verified through the signed server.':
    'Workspace settings are already up to date and verified.';
   void options.selectorSession?.load?.();
   return;
  }
  submit.disabled=false;field.disabled=false;
  for(const radio of form.querySelectorAll('input[name="privacy"]'))radio.disabled=false;
  const code=Number.isInteger(error?.status)?error.status:0;
  feedback.textContent=code===401?
   'Your signed session expired. Sign in again before configuring workspaces.':
   code===403||code===404?
   'Your account no longer has permission to configure this workspace.':
   code===409?
   'Workspace settings changed in another session. Reopen the configuration to review the current revision.':
   code===400||code===422?
   'The server rejected these workspace settings.':
   'The server did not confirm this save. Reopen and verify current settings before trying again.';
  // On an uncertain outcome never retry automatically with a stale revision.
  submit.disabled=true;
 });
 if(live)void load();
 else focusForm();
}
function currentFootnote(catalog,options={}){
 const status=options.selectorSession?.status;
 let message='Only your current workspace is available.';
 if(status==='loading')message='Loading your workspaces…';
 else if(status==='error')message='Could not load your workspace list. Your current workspace is still available.';
 else if(catalog?.status==='SIGNED_MEMBER_DISCOVERY')
  message=catalog.rows.length+' authorized workspace'+(catalog.rows.length===1?'':'s')+
   ' available. '+(switchingUiReady(options)?
   'Select a workspace to review its details.':'Workspace switching is not yet activated.');
 return '<div data-ws01-feedback><p class="ws01-note" data-ws01-note role="status">'+escape(message)+'</p>'+
  (status==='error'?'<button type="button" class="ws01-retry" data-ws01-action="retry">Retry loading workspaces</button>':'')+'</div>';
}
function menuContent(catalog,options={}){
 return '<section class="ws01-menu-card" role="dialog" aria-modal="true" aria-label="Browse workspaces">'+
  '<header class="ws01-menu-heading">'+workspaceIcon('building-2')+'<strong>Workspaces</strong>'+
  '<button class="ws01-close" type="button" data-ws01-close aria-label="Close workspace selector">'+workspaceIcon('x')+'</button></header>'+
  '<label class="ws01-search-label" for="ws01-menu-search">Find a workspace</label>'+
  '<div class="ws01-menu-search-field" data-aps-search-native>'+
  '<svg class="ws01-menu-search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" focusable="false">'+lucideMarkup('search')+'</svg>'+
  '<input id="ws01-menu-search" type="search" placeholder="Search by workspace name" autocomplete="off" maxlength="120"/>'+
  '</div>'+
  '<p class="ws01-eyebrow" aria-live="polite">Authorized workspaces · '+visibleWorkspaces(catalog).length+'</p>'+
  '<div data-ws01-results>'+resultsMarkup(catalog,'all','',options)+'</div>'+
  '<div class="ws01-menu-actions" role="group" aria-label="Workspace actions"><button type="button" data-ws01-action="browse">Browse all workspaces'+workspaceIcon('compass')+'</button>'+
  '<button type="button" data-ws01-action="invite">'+workspaceIcon('users')+'Invite members</button></div>'+
  currentFootnote(catalog,options)+'</section>';
}
// Keep focus and scroll stable on asynchronous discovery. The same set of
// matches needs no DOM changes when a query is refined.
function bindWorkspaceResults(layer,input,options){
 const results=layer.querySelector('[data-ws01-results]');
 let feedback=layer.querySelector('[data-ws01-feedback]');
 let previous=null;
 let previousStatus=options.selectorSession?.status;
 layer.addEventListener('keydown',event=>{
  if(event.isComposing||event.altKey||event.ctrlKey||event.metaKey)return;
  const fromSearch=event.target===input;
  const fromRow=event.target.closest('.ws01-entry-button');
  if(!fromSearch&&!fromRow)return;
  if(!['ArrowUp','ArrowDown'].includes(event.key))return;
  const buttons=[...results.querySelectorAll('.ws01-entry-button')];
  if(!buttons.length)return;
  event.preventDefault();
  const index=buttons.indexOf(fromRow);
  const next=event.key==='ArrowDown'?index+1:(fromSearch?buttons.length-1:index-1);
  (buttons[next]||input).focus();
 });
 return (html,catalog)=>{
  const status=options.selectorSession?.status;
  const focused=document.activeElement;
  results.setAttribute('aria-busy',String(status==='loading'));
  if(html!==previous){
   const id=focused?.dataset?.ws01Workspace;
   results.innerHTML=html;
   previous=html;
   if(id){
    const match=[...results.querySelectorAll('[data-ws01-workspace]')].find(el=>el.dataset.ws01Workspace===id);
    (match||input).focus({preventScroll:true});
   }
  }
  if(feedback&&status!==previousStatus){
   const wasFocused=feedback.contains(focused);
   feedback.outerHTML=currentFootnote(catalog,options);
   feedback=layer.querySelector('[data-ws01-feedback]');
   previousStatus=status;
   if(wasFocused)input.focus();
  }
 };
}
function openMenu(catalog,options={}){
 const read=()=>options.selectorSession?.catalog||catalog;
 const layer=panel(menuContent(read(),options),'menu');
 const input=layer.querySelector('#ws01-menu-search');
 const update=bindWorkspaceResults(layer,input,options);
 const redraw=()=>{
  if(activeOverlay!==layer||!layer.isConnected)return;
  update(resultsMarkup(read(),'all',input.value,options),read());
  const summary=layer.querySelector('.ws01-eyebrow');
  const text=input.value.trim()?visibleWorkspaces(read(),{query:input.value}).length+' shown':
   'Authorized workspaces · '+visibleWorkspaces(read()).length;
  if(summary.textContent!==text)summary.textContent=text;

 };
 if(options.selectorSession)options.selectorSession.refresh=redraw;
 input.addEventListener('input',redraw);
 layer.addEventListener('click',event=>{
  const command=event.target.closest('[data-ws01-action]')?.dataset.ws01Action;
  if(command==='details'){
   const workspaceId=event.target.closest('[data-ws01-workspace]')?.dataset.ws01Workspace;
   openDetails(read(),workspaceId,options);
  }
  if(command==='retry')options.selectorSession?.load?.();
  if(command==='browse')openBrowse(read(),options);
  // Workspace creation is disabled in the UI for now (owner decision, 2026-12-04).
  if(command==='invite')openInvites(read().rows.find(row=>row.active),{
   enabled:options.invitationEnabled,sendInvitation:options.sendInvitation,
   checkInvitationAvailability:options.checkInvitationAvailability,
   managementEnabled:options.managementEnabled,
   listInvitations:options.listInvitations,
   revokeInvitation:options.revokeInvitation
  });
 });
 input.focus();
}
function browseContent(catalog,options={}){
 const tabs=[['all','All workspaces'],['recent','Current workspace'],
  ['owner','Owner'],['member','Member'],['collaborator','Collaborator']];
 return '<section class="ws01-browser-card" role="dialog" aria-modal="true"'+
  ' aria-labelledby="ws01-browser-title"><header class="ws01-browser-top">'+
  '<h2 id="ws01-browser-title">Browse all workspaces</h2>'+
  '<label class="ws01-search-label" for="ws01-browser-search">Search authorized workspaces</label>'+
  '<div class="ws01-browser-search-field" data-aps-search-native>'+
  '<svg class="ws01-browser-search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" focusable="false">'+lucideMarkup('search')+'</svg>'+
  '<input id="ws01-browser-search" type="search" placeholder="Search by workspace name" maxlength="120" autocomplete="off"/>'+
  '</div>'+
  '<button type="button" class="ws01-close" data-ws01-close aria-label="Close browse workspaces">'+workspaceIcon('x')+'</button></header>'+
  '<div class="ws01-browser-body"><nav class="ws01-browser-tabs" aria-label="Workspace categories">'+
  tabs.map(([id,label])=>'<button type="button" data-ws01-filter="'+id+
   '" aria-pressed="'+(id==='all')+'">'+workspaceIcon({all:'building-2',recent:'circle-check',
    owner:'shield-check',member:'user',collaborator:'users'}[id])+escape(label)+'</button>').join('')+
  '</nav>'+
  '<div class="ws01-browser-results"><div class="ws01-browser-results-head"><h3 data-ws01-title>All workspaces</h3>'+
  '<span class="ws01-browser-count" aria-live="polite" data-ws01-count>'+visibleWorkspaces(catalog).length+' authorized</span></div>'+
  '<div data-ws01-results class="ws01-browser-grid">'+resultsMarkup(catalog,'all','',options)+'</div>'+
  currentFootnote(catalog,options)+'</div></div></section>';
}
function openBrowse(catalog,options={}){
 const read=()=>options.selectorSession?.catalog||catalog;
 const layer=panel(browseContent(read(),options),'browse');
 const session=options.selectorSession;
 let tab=session?.tab||'all';
 const input=layer.querySelector('#ws01-browser-search');
 const update=bindWorkspaceResults(layer,input,options);
 input.value=session?.query||'';
 const redraw=()=>{
  if(activeOverlay!==layer||!layer.isConnected)return;
  if(session){session.tab=tab;session.query=input.value;}
  update(resultsMarkup(read(),tab,input.value,options),read());
  const count=layer.querySelector('[data-ws01-count]');
  if(count)count.textContent=visibleWorkspaces(read(),{tab,query:input.value}).length+' shown';

  for(const btn of layer.querySelectorAll('[data-ws01-filter]'))
   btn.setAttribute('aria-pressed',String(btn.dataset.ws01Filter===tab));
  layer.querySelector('[data-ws01-title]').textContent={
   all:'All authorized workspaces',recent:'Current workspace',owner:'Workspaces owned by me',
   member:'Workspaces I am a member of',collaborator:'Workspaces I collaborate in'
  }[tab];
 };
 if(options.selectorSession)options.selectorSession.refresh=redraw;
 input.addEventListener('input',redraw);
 layer.addEventListener('click',event=>{
  const filter=event.target.closest('[data-ws01-filter]')?.dataset.ws01Filter;
  if(TABS.has(filter)){tab=filter;redraw();}
  const detail=event.target.closest('[data-ws01-action="details"]');
  if(detail){
   if(session)session.returnId=detail.dataset.ws01Workspace;
   openDetails(read(),detail.dataset.ws01Workspace,options);
  }
  if(event.target.closest('[data-ws01-action="retry"]'))options.selectorSession?.load?.();
  // Workspace creation is disabled in the UI for now (owner decision, 2026-12-04).
 });
 if(session?.returnId){
  redraw();
  const match=[...layer.querySelectorAll('[data-ws01-workspace]')].find(el=>el.dataset.ws01Workspace===session.returnId);
  session.returnId=null;
  (match||input).focus();
 }else input.focus();
}
function createContent({enabled=WS01_CREATION_ENABLED,restrictedReason=''}={}){
 const active=enabled===true;
 return '<section class="ws01-create-card" role="dialog" aria-modal="true"'+
  ' aria-labelledby="ws01-create-title" aria-describedby="ws01-create-description">'+
  '<header class="ws01-create-heading"><div><h2 id="ws01-create-title">Add new workspace</h2>'+
  '<p class="ws01-create-subtitle" id="ws01-create-description">'+
   (active?'Create a workspace with your existing verified account. New workspaces are not automatically selected.':
    'Workspace creation is restricted to approved IT Admins and workspace owners. Nothing will be saved until the signed server policy is active.')+
   '</p></div>'+
  '<button type="button" class="ws01-close" data-ws01-close aria-label="Close create workspace">'+workspaceIcon('x')+'</button></header>'+
  '<div class="ws01-create-intro"><div class="ws01-create-symbol" aria-hidden="true">W</div>'+
  '<p>Choose a name and privacy preference. Your existing account and server policy determine creation access.</p></div>'+
  '<form id="ws01-proposal" novalidate>'+
  '<label for="ws01-name">Workspace name</label>'+
  '<input id="ws01-name" type="text" name="name" maxlength="80" minlength="2"'+
   ' autocomplete="off" spellcheck="false" required placeholder="New Workspace"'+
   ' aria-describedby="ws01-name-hint"/>'+
  '<p id="ws01-name-hint" class="ws01-field-hint">2–80 characters.'+(active?'':' Draft only.')+'</p>'+
  '<fieldset><legend>Workspace privacy</legend>'+
   '<label><input type="radio" name="privacy" value="closed" checked/> Closed</label>'+
   '<label><input type="radio" name="privacy" value="open"/> Open</label></fieldset>'+
  '<p class="ws01-create-safety">Closed is selected by default. Open is workspace metadata only; '+
   'it does not permit unrestricted discovery, joining or access. Server-enforced membership '+
   'and workspace isolation remain mandatory.</p>'+
  '<p class="ws01-create-state">'+(active?
   'Creation requires a valid signed session and explicit server authorization.':
   'Creation unavailable — '+escape(restrictedReason||'pending authorized backend activation')+'.')+'</p>'+
  '<p class="ws01-form-feedback" role="status" aria-live="polite" aria-atomic="true"></p>'+
  '<footer class="ws01-create-footer">'+
   '<button type="button" class="ws01-create-cancel" data-ws01-close>Cancel</button>'+
   '<button type="submit" class="ws01-primary">'+(active?'Create workspace':'Validate draft')+'</button>'+
  '</footer></form></section>';
}
function openCreate(catalog,options={}){
 const {lifecycle,selectorSession}=options;
 const current=selectorSession?.catalog||catalog;
 const activeRow=current?.rows?.find(row=>row.active===true);
 const creatorPolicy=workspaceCreatorUiAllowed({
  catalog:current,workspaceId:activeRow?.id,userId:options.signedUserId,
  adminReceipt:options.creatorReceipt
 });
 const enabled=WS01_CREATION_ENABLED&&creatorPolicy.allowed&&
   typeof lifecycle?.create==='function';
 const layer=panel(createContent({enabled,restrictedReason:creatorPolicy.reason}),'create');
 const form=layer.querySelector('#ws01-proposal');
 const feedback=layer.querySelector('.ws01-form-feedback');
 const field=form.querySelector('#ws01-name');
 const submit=form.querySelector('button[type="submit"]');
 let busy=false,completed=false,requestId=null,requestDraft=null;
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(busy||completed)return;
  const values=new FormData(form);
  const proposal={name:values.get('name'),privacy:values.get('privacy')};
  if(!enabled){
   const assessed=assessWorkspaceCreationReadiness(proposal);
   feedback.textContent=assessed.message;
   feedback.dataset.status=assessed.status;
   field.setAttribute('aria-invalid',String(!assessed.valid));
   return;
  }
  const validated=validateWorkspaceProposal(proposal);
  if(!validated.valid){
   feedback.textContent=validated.reason;
   feedback.dataset.status='INVALID_DRAFT';
   field.setAttribute('aria-invalid','true');
   return;
  }
  const fingerprint=JSON.stringify([validated.name,validated.privacy]);
  if(requestDraft!==fingerprint){
   requestId=null;requestDraft=fingerprint;
  }
  if(!requestId){
   const generated=globalThis.crypto?.randomUUID?.();
   if(!validUuid(generated)){
    feedback.textContent='Secure request identifiers are unavailable. Creation was not attempted.';
    feedback.dataset.status='CLIENT_NOT_READY';
    return;
   }
   requestId=generated;
  }
  busy=true;submit.disabled=true;field.disabled=true;
  for(const radio of form.querySelectorAll('input[name="privacy"]'))radio.disabled=true;
  feedback.textContent='Requesting signed server authorization…';
  feedback.dataset.status='PENDING';
  let result;
  try{
   result=await submitWorkspaceCreation({proposal:validated,
    lifecycle,requestId,enabled});
  }finally{
   busy=false;
   if(activeOverlay===layer&&layer.isConnected){
    submit.disabled=false;field.disabled=false;
    for(const radio of form.querySelectorAll('input[name="privacy"]'))radio.disabled=false;
   }
  }
  if(activeOverlay!==layer||!layer.isConnected)return;
  feedback.textContent=result.message;
  feedback.dataset.status=result.status;
  field.setAttribute('aria-invalid',String(!result.valid));
  if(result.ok){
   completed=true;submit.disabled=true;
   field.disabled=true;
   for(const radio of form.querySelectorAll('input[name="privacy"]'))radio.disabled=true;
   submit.textContent='Created';
   // Refresh only through the signed membership endpoint after server receipt.
   // A newly created workspace is never silently made active.
   void selectorSession?.load?.();
   const browse=document.createElement('button');
   browse.type='button';
   browse.textContent='Browse authorized workspaces';
   browse.addEventListener('click',()=>openBrowse(selectorSession?.catalog||catalog,options));
   const open=document.createElement('button');
   open.type='button';
   open.textContent='Open new workspace';
   // Only authoritative session selection may enter a newly created
   // workspace. The creation receipt deliberately reports active:false.
   const ready=switchingUiReady(options)&&validUuid(result.receipt.workspaceId);
   open.disabled=!ready;
   if(!ready)open.title='Signed workspace switching is not active.';
   open.addEventListener('click',async()=>{
    if(!ready||open.disabled||!validUuid(result.receipt.workspaceId))return;
    open.disabled=true;
    feedback.textContent='Verifying ownership and switching your signed workspace…';
    try{
     const verified=await lifecycle.discover();
     const target=verified?.rows?.find(row=>
      row.id===result.receipt.workspaceId&&row.relation==='owner'&&
      row.verifiedScope==='SIGNED_MEMBER_RPC'&&row.active===false);
     const current=verified?.rows?.find(row=>
      row.active===true&&row.verifiedScope==='SIGNED_MEMBER_RPC');
     if(!target||!current)throw Error('New workspace not verified in signed catalog');
     const selectionReceipt=await requestSignedWorkspaceSwitch({
      lifecycle,workspaceId:target.id,expectedWorkspaceId:current.id
     });
     await options.onWorkspaceSwitched?.(selectionReceipt,target);
    }catch{
     feedback.textContent='Workspace created, but verified switching is unavailable. No workspace was changed.';
     open.disabled=false;
    }
   });
   form.querySelector('.ws01-create-footer').prepend(open,browse);
  }else if(result.status==='REQUEST_CONFLICT'){
   requestId=null;requestDraft=null;
  }
 });
 form.addEventListener('input',()=>{
  if(busy||completed)return;
  feedback.textContent='';
  delete feedback.dataset.status;
  field.removeAttribute('aria-invalid');
 });
 field.focus();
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
export function openWorkspaceSelector(current,options={}){
 if(activeOverlay){closeWorkspacePanels();return;}
 const session={catalog:workspaceCatalog(current),status:'loading',refresh:null,load:null};
 returnFocus=document.activeElement;
 openMenu(session.catalog,{...options,selectorSession:session});
 // Never substitute a global workspace count for the caller's signed
 // membership list. Every discovery is scoped and verified by the server.
 session.load=async()=>{
  if(session.status==='loading'&&session.started)return;
  session.started=true;
  if(!WS01_DISCOVERY_ENABLED||typeof options.lifecycle?.discover!=='function'){
   session.status='unavailable';
   session.refresh?.();
   return;
  }
  session.status='loading';
  session.refresh?.();
  try{
   const result=await options.lifecycle.discover();
   if(result?.status!=='SIGNED_MEMBER_DISCOVERY')throw Error('Invalid signed catalog');
   session.catalog=result;
   session.status='ready';
  }catch{
   session.catalog=workspaceCatalog(current);
   session.status='error';
  }
  session.refresh?.();
 };
 // Read-only signed RPC, no cross-user cache and no implicit workspace switch.
 void session.load();
}
