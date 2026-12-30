import {isOverlayDismissClick} from '../../form-dismissal.js';
/**
 * Board-level Invite dialog. Uses only authenticated, exact-board snapshots
 * and the existing signed BS09 viewer grant/revoke transport.
 * This module never writes a database table or enables a permission flag.
 */
import {showForegroundPopover} from '../../foreground-overlay.js?v=cp-crm-dropdown-02a2-20261205';
import {avatarImageMarkup} from '../../profile-avatar.js';
import {memberAvatarPath} from '../../member-avatars.js';
import {workspaceEmployeeLabel} from '../../organization/workspace-directory.js?v=cp-ws-dir-07';
import {boardInviteCount} from './people.js';
import {bulkInviteSelection,renderBulkInvitePanel} from './bulk-invite.js?v=department-invite-01';
import {lucideMarkup} from '../../lucide-icons.js?v=cp-crm-icon-01d-20261204';
export {boardInviteCount,boardInviteControl} from './people.js';

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({
 '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'
}[c]));
const initials=name=>String(name||'?').trim().split(/\s+/).slice(0,2).map(p=>p[0]||'').join('').toUpperCase();
const verifiedMembers=people=>people?.status==='SIGNED_MEMBERSHIP'&&Array.isArray(people.people);
const verifiedCandidates=directory=>directory?.status==='VERIFIED_SIGNED_CANDIDATES'&&Array.isArray(directory.members);
const verifiedTeams=data=>data?.status==='VERIFIED_BOARD_TEAM_CANDIDATES'&&Array.isArray(data.teams);
function teamSuggestions(data,query,{enabled=false}={}){
 if(!verifiedTeams(data)||!query.trim())return '';
 const q=query.trim().toLocaleLowerCase();
 const matches=data.teams.filter(t=>t.name.toLocaleLowerCase().includes(q)).slice(0,6);
 return '<div class="aps-invite-suggestions aps-invite-team-suggestions" role="listbox" id="aps-invite-team-matches" aria-label="Workspace teams">'+
  '<div class="aps-invite-suggestion-head">Teams</div>'+
  (matches.length?matches.map(t=>
   '<button type="button" role="option" class="aps-invite-candidate" data-aps-invite-team="'+esc(t.teamId)+'"'+
    (!enabled||t.hasAccess?' disabled':'')+' aria-selected="false">'+
   '<span class="aps-invite-avatar" aria-hidden="true">'+lucide('users',16)+'</span>'+
   '<span class="aps-invite-candidate-copy"><strong>'+highlight(t.name,q)+'</strong><small>'+t.memberCount+
    ' member'+(t.memberCount===1?'':'s')+' · Viewer access for the team</small></span>'+
   '<span class="aps-invite-candidate-state">'+(t.hasAccess?'Already invited':enabled?'Invite team':'Unavailable')+'</span></button>'
  ).join(''):'<p class="aps-invite-none">No matching teams</p>')+'</div>';
}
const cap=v=>v.charAt(0).toUpperCase()+v.slice(1);

function avatar(person){
 // Board membership only carries the signed-in user's own photo; fall back to the
 // workspace's signed co-member avatars (same source as the top-right account icon).
 const path=person.avatarPath||memberAvatarPath(person.id)||null;
 return '<span class="aps-invite-avatar" aria-hidden="true">'+
  avatarImageMarkup(initials(person.name),{path,userId:path?person.id:null})+'</span>';
}
const xIcon='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>';
const lucide=(name,size=18)=>'<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+lucideMarkup(name)+'</svg>';
const lockIcon=lucide('lock',16);
const crownIcon=lucide('crown',18);
const firstName=name=>String(name||'').trim().split(/\s+/)[0]||'this person';
/** Crown: shows who owns the board; managers can make someone an owner or remove them from the owners. */
/** Board join link controls (owners): role, copy, reset, turn off. */
export function boardLinkMarkup(link,{workspaceName='',state='ready'}={}){
 if(state==='loading')return '<p class="aps-invite-link-note">Loading the board link…</p>';
 if(state==='error')return '<p class="aps-invite-link-note is-error">The board link could not be loaded. Close and reopen Invite to retry.</p>';
 if(!link?.enabled){
  return '<span class="aps-invite-link-icon" aria-hidden="true">'+lucide('link',16)+'</span>'+
   '<p class="aps-invite-link-text">Board link is off. A copied link shares the address only.</p>'+
   '<button type="button" class="aps-invite-link-button" data-aps-invite-link-action="enable">Turn on</button>';
 }
 return '<span class="aps-invite-link-icon" aria-hidden="true">'+lucide('link',16)+'</span>'+
  '<label class="aps-invite-link-text" for="aps-invite-link-role">People in '+esc(workspaceName||'this workspace')+' with the link join as</label>'+
  '<select id="aps-invite-link-role" class="aps-invite-link-role" data-aps-invite-link-role>'+
   '<option value="viewer"'+(link.role==='editor'?'':' selected')+'>Viewer</option>'+
   '<option value="editor"'+(link.role==='editor'?' selected':'')+'>Editor</option></select>'+
  '<span class="aps-invite-link-actions">'+
   '<button type="button" class="aps-invite-link-button is-primary" data-aps-invite-link-action="copy">Copy link</button>'+
   '<button type="button" class="aps-invite-link-button" data-aps-invite-link-action="reset">Reset</button>'+
   '<button type="button" class="aps-invite-link-button" data-aps-invite-link-action="disable">Turn off</button>'+
  '</span>';
}
function crownControl(person,{canOwn=false,ownerCount=0}){
 const owner=person.role==='owner';
 if(!canOwn){
  return owner?'<span class="aps-invite-crown is-owner" tabindex="0" aria-label="Board owner" data-aps-board-tip-side="top" data-aps-board-tip="'+esc(person.name+' is an owner of this board')+'">'+crownIcon+'</span>':
   '<span class="aps-invite-crown" aria-hidden="true"></span>';
 }
 if(owner&&ownerCount<=1){
  return '<span class="aps-invite-crown is-owner" tabindex="0" aria-label="'+esc(person.name+' is the only owner. A board needs at least one owner.')+'" data-aps-board-tip-side="top" data-aps-board-tip="A board needs at least one owner">'+crownIcon+'</span>';
 }
 const tip=owner?'Remove '+person.name+' from owners':'Make '+firstName(person.name)+' owner';
 return '<button type="button" class="aps-invite-crown'+(owner?' is-owner':' is-candidate')+'" data-aps-invite-owner="'+esc(person.id)+'" data-owner="'+(!owner)+'"'+
  ' aria-label="'+esc(tip)+'" data-aps-board-tip-side="top" data-aps-board-tip="'+esc(tip)+'">'+crownIcon+'</button>';
}
function personLine(person,{canRemove=false,highlight=false,currentUserId=null,canOwn=false,ownerCount=0}={}){
 const role=person.role;
 const removable=canRemove&&person.id!==currentUserId&&(role==='viewer'||role==='editor');
 // Why removal is unavailable, shown on the disabled control so the rule is
 // discoverable. Presentation only: the server still authorizes every revoke.
 const reason=role==='owner'?'Board owners cannot be removed here':
  person.id===currentUserId?'Your own access cannot be removed here':
  'Only authorized board managers can remove eligible members';
 return '<div class="aps-invite-person'+(highlight?' is-new':'')+'">'+
  '<button type="button" class="aps-invite-profile-trigger" data-r99-profile="'+esc(person.id)+'" aria-expanded="false" aria-label="View profile for '+esc(person.name)+'">'+avatar(person)+
  '<span class="aps-invite-person-copy"><strong>'+esc(person.name)+'</strong>'+
  '<small>'+esc([role==='owner'?'Board owner':'Board '+cap(role),workspaceEmployeeLabel(person.id)].filter(Boolean).join(' · '))+'</small></span></button>'+
  crownControl(person,{canOwn,ownerCount})+
  (removable?
   '<button type="button" class="aps-invite-remove" data-aps-invite-revoke="'+esc(person.id)+
   '" aria-label="Remove '+esc(person.name)+' from this board" data-aps-board-tip-side="top" data-aps-board-tip="Remove board access">'+xIcon+'</button>':
   '<span class="aps-invite-remove-placeholder" tabindex="0" aria-label="'+esc(reason)+'" data-aps-board-tip-side="top" data-aps-board-tip="'+esc(reason)+'">'+
   '<button type="button" class="aps-invite-remove" disabled aria-label="Remove unavailable">'+xIcon+'</button></span>')+'</div>';
}
function highlight(value,q){
 const name=String(value||''),i=name.toLocaleLowerCase().indexOf(q.toLocaleLowerCase());
 return i<0?esc(name):esc(name.slice(0,i))+'<strong>'+esc(name.slice(i,i+q.length))+'</strong>'+esc(name.slice(i+q.length));
}
const requestButton='<button type="button" class="aps-invite-request" data-aps-invite-workspace>Request to invite a new member by email</button>';
function suggestions(directory,query,{enabled=false}={}){
 if(!verifiedCandidates(directory))
  return requestButton+'<div class="aps-invite-help" role="status">Workspace member lookup is not available for this account. Ask an authorized CRM administrator to manage board access.</div>';
 const q=query.trim().toLocaleLowerCase();
 if(!q)return '';
 const matches=directory.members.filter(p=>p.name.toLocaleLowerCase().includes(q)||
  p.email.toLocaleLowerCase().includes(q)||workspaceEmployeeLabel(p.id).toLocaleLowerCase().includes(q)).slice(0,6);
 return requestButton+'<div class="aps-invite-suggestions" role="listbox" id="aps-invite-matches" aria-label="Workspace people">'+
  '<div class="aps-invite-suggestion-head">People</div>'+
  (matches.length?matches.map(p=>
   '<button type="button" role="option" class="aps-invite-candidate" data-aps-invite-assign="'+esc(p.id)+'"'+
   (!enabled||p.boardRole||p.protected?' disabled':'')+' aria-selected="false">'+
   avatar(p)+'<span class="aps-invite-candidate-copy"><strong>'+highlight(p.name,q)+'</strong><small>'+esc([workspaceEmployeeLabel(p.id),p.email].filter(Boolean).join(' · '))+'</small></span>'+
   '<span class="aps-invite-candidate-state">'+(p.boardRole?'Already invited':p.protected?'Protected':enabled?'Invite':'Unavailable')+'</span></button>'
  ).join(''):'<p class="aps-invite-none">No matching people</p>')+
  '</div>';
}
/** Contact details come only from the authorized directory already loaded for
 * this exact board, and only for a person who is a verified member of it. No
 * extra lookup is performed, and nothing is read from a workspace-wide source.
 */
export function inviteContactEmail(person,people,directory){
 if(!verifiedMembers(people)||!verifiedCandidates(directory)||!people.boardId||!people.workspaceId||
   directory.boardId!==people.boardId||directory.workspaceId!==people.workspaceId||
   !people.people.some(p=>p.id===person.id))return '';
 const member=directory.members.find(p=>p.id===person.id);
 return typeof member?.email==='string'&&member.email.length<=254&&
  /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/u.test(member.email)?member.email:'';
}
/** Read-only member card shown from a row. Role is displayed, never editable. */
export function renderInviteProfile(person,people,directory){
 const email=inviteContactEmail(person,people,directory);
 return '<div class="r99-profile-main">'+avatar(person)+'<div class="r99-profile-copy"><strong>'+esc(person.name)+'</strong>'+
  '<span>'+esc(person.role==='owner'?'Board owner':'Board '+cap(person.role))+'</span>'+
  '<span class="r99-profile-role">'+esc(cap(person.role))+'</span></div></div>'+
  '<button type="button" class="r99-contact-toggle" data-r99-contact aria-expanded="false">Contact Details '+
  '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button>'+
  '<div class="r99-contact-details" hidden>'+(email?
   '<div class="r99-contact-row"><span aria-hidden="true">✉</span><span>'+esc(email)+'</span>'+
   '<button type="button" data-r99-copy="'+esc(email)+'">Copy</button></div>':
   '<p>Contact details are not available for your account.</p>')+'</div>';
}
export function renderBoardInviteDialog({people,directory,teamDirectory=null,workspaceName='',manage=false,accessEnabled=false,teamInviteEnabled=false,bulkInviteEnabled=false,tab='people',ownerEnabled=false,linkEnabled=false,query='',highlightId=null,currentUserId=null,boardType='private'}={}){
 const verified=verifiedMembers(people);
 const list=verified?people.people:[];
 const ownerCount=list.filter(p=>p.role==='owner').length;
 const canOwn=manage&&ownerEnabled===true&&verified;
 const canWrite=manage&&accessEnabled===true&&verifiedCandidates(directory);
 const searchEnabled=manage;
 const showBulk=manage&&bulkInviteEnabled===true;
 const teamsTab=showBulk&&tab==='teams';
 return '<section class="aps-invite-dialog" role="dialog" aria-modal="true" aria-labelledby="aps-invite-title">'+
  '<header class="aps-invite-heading"><h2 id="aps-invite-title">Invite to this board</h2>'+
   '<div class="aps-invite-heading-actions">'+
   '<button type="button" class="aps-invite-close" data-aps-invite-close aria-label="Close invitation dialog">'+xIcon+'</button></div></header>'+
  (teamsTab?'':'<div class="aps-invite-search-region"><label class="aps-invite-sr" for="aps-invite-search">Search workspace members</label>'+
   '<input type="text" inputmode="search" id="aps-invite-search" role="combobox" aria-expanded="'+Boolean(query.trim()&&searchEnabled)+
   '" aria-controls="aps-invite-matches" aria-autocomplete="list" data-aps-search-native data-aps-input-native placeholder="Search by name, team, or email address"'+
   ' maxlength="120" autocomplete="off" value="'+esc(query)+'"'+(!searchEnabled?' disabled':'')+' />'+
   '<div class="aps-invite-search-results" data-aps-invite-suggestions>'+
    (query.trim()?suggestions(directory,query,{enabled:canWrite})+teamSuggestions(teamDirectory,query,{enabled:manage&&teamInviteEnabled}):'')+
   '</div></div>')+

  (showBulk?'<div class="aps-invite-tabs" role="tablist" aria-label="Invitation type"><button type="button" role="tab" data-aps-invite-tab="people" aria-selected="'+(!teamsTab)+'">People</button><button type="button" role="tab" data-aps-invite-tab="teams" aria-selected="'+teamsTab+'">'+lucide('users',16)+'<span>Teams</span></button></div>':'<div class="aps-invite-tabs"><button type="button" aria-selected="true">People</button></div>')+
  '<p class="aps-invite-policy"><span class="aps-invite-policy-icon" aria-hidden="true">'+(boardType==='main'?lucide('users',16):lockIcon)+'</span>'+(boardType==='main'?'Anyone at '+esc(workspaceName||'this workspace')+' can access this board':'Only invited people can find this board')+'</p>'+
  (teamsTab?'<div class="aps-invite-members aps-bulk-invite-panel" data-aps-bulk-panel role="tabpanel" aria-label="Teams invitations"></div>':
  // Kept for assistive technology; the reference shows no visible heading here.
  '<h3 class="aps-invite-sr" id="aps-invite-members-title">People invited to this board</h3>'+
  '<div class="aps-invite-members" data-aps-invite-members>'+(
   !verified?'<p class="aps-invite-help" role="status">Unable to verify board members. Refresh the board and try again.</p>':
   list.length?list.map(p=>personLine(p,{canRemove:canWrite&&!directory.members.find(m=>m.id===p.id)?.protected&&(p.role==='viewer'||directory?.source==='SIGNED_ADMIN_BOARD_DIRECTORY'),highlight:p.id===highlightId,currentUserId,canOwn,ownerCount})).join(''):
   '<p class="aps-invite-help">Invite teammates to view this board.</p>')+'</div>')+
  // Invites by email are offered from the search dropdown, as in the reference;
  // only real limits are explained here.
  (!teamsTab&&manage&&linkEnabled?'<div class="aps-invite-link" data-aps-invite-link aria-live="polite"></div>':'')+
  '<div class="aps-invite-footer">'+
   (!manage?'<p class="aps-invite-help">Only a board owner can invite people to this board.</p>'+requestButton:
    !canWrite&&verifiedCandidates(directory)?'<p class="aps-invite-help">Board access updates are currently disabled. Search is read-only.</p>':'')+
   '<p class="aps-invite-status" data-aps-invite-status role="status" aria-live="polite"></p>'+
   '</div></section>';
}
let active=null;
export function closeBoardInviteDialog(){
 if(!active)return;
 const {overlay,previous,keyHandler,releaseSuggestions}=active;
 active=null;
 document.removeEventListener('keydown',keyHandler,true);
 releaseSuggestions();
 overlay.remove();
 if(previous?.isConnected)previous.focus({preventScroll:true});
}
export function openBoardInviteDialog(options={}){
 if(typeof document==='undefined'||!document.body)return null;
 closeBoardInviteDialog();
 // The board info panel is a top-layer popover and would sit over this dialog.
 const info=document.getElementById('mb-board-info');
 const previous=info?.contains(document.activeElement)?document.querySelector('.mb-title-trigger'):document.activeElement;
 if(info?.matches(':popover-open'))info.hidePopover();
 const overlay=document.createElement('div');
 overlay.className='aps-invite-overlay r99-invite';
 let directory=options.peopleDirectory,people=options.people,teamDirectory=options.teamDirectory;
 let query='',highlightId=null,working=false,searchToken=0,searchTimer=null;
 let tab='people',bulkPreview=null,bulkChoice={all:false,departments:[]},bulkLoading=false,bulkError=false;
 let stopSuggestions=null;
 const releaseSuggestions=()=>{
  stopSuggestions?.();stopSuggestions=null;
 };
 const manage=options.manage===true,accessEnabled=manage&&options.accessEnabled===true;
 const bulkInviteEnabled=manage&&options.bulkInviteEnabled===true&&typeof options.onBulkInvitePreview==='function'&&typeof options.onBulkInviteCommit==='function';
 const ownerEnabled=manage&&typeof options.onSetOwner==='function';
 const linkEnabled=manage&&typeof options.onLinkRead==='function'&&typeof options.onLinkSet==='function';
 let link=null,linkState='loading';
 const paintLink=()=>{
  const host=overlay.querySelector('[data-aps-invite-link]');
  if(host)host.innerHTML=boardLinkMarkup(link,{workspaceName:options.workspaceName,state:linkState});
 };
 const validLink=value=>value?.contract==='wm-board-join-link-v1'&&value.boardId===options.boardId&&
  (value.enabled===false||/^[0-9a-f]{64}$/.test(value.token||''));
 overlay.innerHTML=renderBoardInviteDialog({people,directory,workspaceName:options.workspaceName,
  manage,accessEnabled,teamDirectory,teamInviteEnabled:options.teamInviteEnabled,bulkInviteEnabled,tab,ownerEnabled,linkEnabled,currentUserId:options.currentUserId});
 const status=(message,isError=false)=>{
  const el=overlay.querySelector('[data-aps-invite-status]');
  if(el){el.textContent=message;el.classList.toggle('is-error',isError);}
 };
 const repaint=(focus=false)=>{
  const existing=overlay.querySelector('.aps-invite-dialog');
  if(!existing||!overlay.isConnected)return;
  releaseSuggestions();
  closeProfile();
  existing.outerHTML=renderBoardInviteDialog({people,directory,workspaceName:options.workspaceName,
   manage,accessEnabled,teamDirectory,teamInviteEnabled:options.teamInviteEnabled,bulkInviteEnabled,tab,ownerEnabled,linkEnabled,query,highlightId,currentUserId:options.currentUserId});
  paintLink();
  paintBulk();
  options.onMountAvatars?.(overlay);
  if(focus){
   const field=overlay.querySelector('#aps-invite-search');
   if(field&&!field.disabled){field.focus();field.setSelectionRange(field.value.length,field.value.length);}
  }
 };
 const paintBulk=()=>{
  const host=overlay.querySelector('[data-aps-bulk-panel]');
  if(host)host.innerHTML=renderBulkInvitePanel(bulkPreview,bulkChoice,{
   loading:bulkLoading,busy:working,error:bulkError,workspaceName:options.workspaceName});
 };
 const loadBulk=async()=>{
  if(!bulkInviteEnabled||bulkLoading||working)return;
  bulkLoading=true;bulkError=false;bulkPreview=null;bulkChoice={all:false,departments:[]};paintBulk();
  try{
   const verified=await options.onBulkInvitePreview();
   if(verified?.status!=='VERIFIED_BULK_INVITE')throw Error('Unverified bulk directory');
   if(active?.overlay===overlay)bulkPreview=verified;
  }catch{bulkError=true;}
  finally{bulkLoading=false;if(active?.overlay===overlay)paintBulk();}
 };
 overlay.addEventListener('change',event=>{
  if(tab!=='teams'||working||bulkLoading)return;
  const field=event.target;
  if(field?.matches?.('[data-aps-bulk-all]')){
   bulkChoice={all:field.checked,departments:[]};paintBulk();
   overlay.querySelector('[data-aps-bulk-all]')?.focus();
  }else if(field?.matches?.('[data-aps-bulk-department]')){
   const name=field.dataset.apsBulkDepartment,set=new Set(bulkChoice.departments);
   if(field.checked)set.add(name);else set.delete(name);
   bulkChoice={all:false,departments:[...set]};paintBulk();
   overlay.querySelector('[data-aps-bulk-department="'+CSS.escape(name)+'"]')?.focus();
  }
 });
 overlay.addEventListener('click',async event=>{
  const tabButton=event.target.closest?.('[data-aps-invite-tab]');
  if(tabButton&&bulkInviteEnabled){
   if(working)return;
   const next=tabButton.dataset.apsInviteTab;
   if(!['people','teams'].includes(next)||next===tab)return;
   tab=next;query='';searchToken++;
   if(searchTimer!==null)clearTimeout(searchTimer);
   repaint();
   overlay.querySelector('[data-aps-invite-tab="'+tab+'"]')?.focus();
   if(tab==='teams')await loadBulk();
   return;
  }
  if(event.target.closest?.('[data-aps-bulk-retry]')&&tab==='teams'){
   await loadBulk();return;
  }
  if(!event.target.closest?.('[data-aps-bulk-submit]')||tab!=='teams'||working||bulkLoading||!bulkInviteEnabled)return;
  const selection=bulkInviteSelection(bulkPreview,bulkChoice);
  if(!selection?.users.length)return;
  working=true;paintBulk();status('Inviting reviewed workspace members…');
  let committed=false;
  try{
   const receipt=await options.onBulkInviteCommit(selection);
   committed=true;
   if(active?.overlay!==overlay)return;
   const after=await options.onBulkInvitePreview();
   if(active?.overlay!==overlay)return;
   if(after?.status!=='VERIFIED_BULK_INVITE'||!selection.users.every(id=>after.rows.some(row=>row.userId===id&&row.state==='existing')))
    throw Error('Board membership readback could not be reconciled');
   bulkPreview=after;bulkChoice={all:false,departments:[]};
   const message=receipt.addedCount+' Viewer invitation(s) added. '+receipt.existingCount+' already invited; '+receipt.protectedCount+' protected/self skipped.';
   try{
    await reconcile();
    if(active?.overlay!==overlay)return;
    tab='people';repaint();status(message);
   }catch{
    if(active?.overlay!==overlay)return;
    paintBulk();status(message+' Member list refresh unavailable; reopen Invite to refresh.');
   }
   options.onToast?.(message);
  }catch{
   if(active?.overlay===overlay){
    bulkPreview=null;bulkChoice={all:false,departments:[]};bulkError=true;
    status(committed?'Invitations were committed, but membership readback could not be verified. Refresh before repeating.':
     'Invitation outcome or reviewed roster changed. Reload departments to verify before repeating.',true);
   }
  }finally{
   working=false;if(active?.overlay===overlay)paintBulk();
  }
 });
 const setCandidates=()=>{
  const host=overlay.querySelector('[data-aps-invite-suggestions]');
  const field=overlay.querySelector('#aps-invite-search');
  if(!host||!field)return;
  releaseSuggestions();
  host.innerHTML=query.trim()?suggestions(directory,query,{enabled:accessEnabled})+
    teamSuggestions(teamDirectory,query,{enabled:manage&&options.teamInviteEnabled===true}):'';
  field.setAttribute('aria-expanded',String(Boolean(query.trim())));
  if(!host.firstElementChild)return;
  const dismiss=()=>{
   stopSuggestions=null;
   host.replaceChildren();
   field.setAttribute('aria-expanded','false');
   // Ignore a lookup still in flight after dismissal.
   searchToken++;
   if(searchTimer!==null)clearTimeout(searchTimer);
  };
  stopSuggestions=showForegroundPopover(host,field,{
   kind:'search',maxHeight:315,onDismiss:dismiss
  });
 };
 const reconcile=async()=>{
  const updatedDirectory=await options.onRefreshDirectory?.();
  if(updatedDirectory?.status!=='VERIFIED_SIGNED_CANDIDATES')
   throw Error('Workspace directory refresh could not be verified.');
  directory=updatedDirectory;
  const updatedMembers=await options.onRefreshMembers?.();
  if(!verifiedMembers(updatedMembers))throw Error('Board membership refresh could not be verified.');
  people=updatedMembers;
  options.onCountChange?.(boardInviteCount(people));
 };
 const setLink=async(action,role=null,message='')=>{
  if(working||!linkEnabled)return false;
  working=true;
  try{
   const next=await options.onLinkSet(action,role);
   if(!validLink(next))throw Error('Board link answer could not be verified.');
   if(active?.overlay!==overlay)return false;
   link=next;linkState='ready';paintLink();
   if(message)status(message);
   return true;
  }catch{
   if(active?.overlay===overlay){status('The board link could not be changed. Refresh and retry.',true);paintLink();}
   return false;
  }finally{working=false;}
 };
 overlay.addEventListener('change',event=>{
  const select=event.target?.closest?.('[data-aps-invite-link-role]');
  if(!select)return;
  const role=select.value==='editor'?'editor':'viewer';
  void setLink('enable',role,'People who open the link now join as '+(role==='editor'?'editors.':'viewers.'));
 });
 overlay.addEventListener('click',async event=>{
  const button=event.target?.closest?.('[data-aps-invite-link-action]');
  if(!button||!linkEnabled)return;
  const action=button.dataset.apsInviteLinkAction;
  if(action==='copy'){
   if(!link?.enabled)return;
   try{
    await navigator.clipboard.writeText(options.linkUrl(link.token));
    status('Link copied.');
   }catch{status('The link could not be copied.',true);}
  }else if(action==='reset'){
   if(!window.confirm('Reset the board link? Copies of the current link stop working. People who already joined keep their access.'))return;
   await setLink('reset',null,'Board link reset. Share the new link.');
  }else if(action==='disable'){
   await setLink('disable',null,'Board link turned off. People already on the board keep their access.');
  }else if(action==='enable'){
   await setLink('enable',null,'Board link turned on.');
  }
  overlay.querySelector('[data-aps-invite-link-action="'+(action==='disable'?'enable':action==='enable'?'copy':action)+'"]')?.focus();
 });
 overlay.addEventListener('input',event=>{
  if(event.target?.id!=='aps-invite-search'||working)return;
  query=event.target.value.slice(0,120);
  highlightId=null;setCandidates();
  if(searchTimer!==null)clearTimeout(searchTimer);
  const token=++searchToken;
  if(!query.trim()||typeof options.onSearchDirectory!=='function'&&typeof options.onSearchTeams!=='function')return;
  searchTimer=setTimeout(async()=>{
   try{
    const updates=await Promise.all([
      typeof options.onSearchDirectory==='function'?options.onSearchDirectory(query):null,
      typeof options.onSearchTeams==='function'?options.onSearchTeams(query):null
     ]);
     if(active?.overlay!==overlay||token!==searchToken)return;
     if(updates[0]){
      if(updates[0].status!=='VERIFIED_SIGNED_CANDIDATES')throw Error('unverified people search');
      directory=updates[0];
     }
     if(updates[1]){
      if(!verifiedTeams(updates[1]))throw Error('unverified team search');
      teamDirectory=updates[1];
     }
     setCandidates();
   }catch{
    if(active?.overlay===overlay&&token===searchToken)
     status('Workspace search could not be verified. Retry typing your query.',true);
   }
  },230);
 });
 overlay.addEventListener('keydown',event=>{
  if(event.target?.id!=='aps-invite-search'||!['ArrowDown','ArrowUp','Enter'].includes(event.key))return;
  const candidates=[...overlay.querySelectorAll('.aps-invite-candidate:not(:disabled)')];
  if(!candidates.length)return;
  event.preventDefault();
  (event.key==='ArrowUp'?candidates.at(-1):candidates[0]).focus();
 });
 overlay.addEventListener('keydown',event=>{
  if(!event.target?.matches('.aps-invite-candidate'))return;
  if(event.key==='ArrowDown'||event.key==='ArrowUp'){
   const candidates=[...overlay.querySelectorAll('.aps-invite-candidate:not(:disabled)')];
   const index=candidates.indexOf(event.target);
   candidates[(index+(event.key==='ArrowDown'?1:-1)+candidates.length)%candidates.length]?.focus();
   event.preventDefault();
  }
 });
 // Hover and click share one profile card. It renders only the member record
 // already loaded for this board and never requests additional user data.
 let profile=null,anchor=null,profileTimer=null,pinned=false;
 const clearProfileTimer=()=>{if(profileTimer!==null)clearTimeout(profileTimer);profileTimer=null;};
 function closeProfile(){
  clearProfileTimer();
  anchor?.setAttribute('aria-expanded','false');
  profile?.remove();profile=null;anchor=null;pinned=false;
 }
 function placeProfile(){
  if(!profile||!anchor)return;
  const r=anchor.getBoundingClientRect(),w=profile.offsetWidth,h=profile.offsetHeight;
  profile.style.left=Math.max(8,Math.min(r.left,window.innerWidth-w-8))+'px';
  profile.style.top=Math.max(8,r.bottom+h+8<=window.innerHeight?r.bottom:Math.min(r.top-h,window.innerHeight-h-8))+'px';
 }
 function openProfile(button,lock=false){
  clearProfileTimer();
  if(anchor===button&&profile){if(lock)pinned=true;return;}
  closeProfile();
  const person=verifiedMembers(people)&&people.people.find(p=>p.id===button.dataset.r99Profile);
  if(!person)return;
  anchor=button;pinned=lock;
  profile=document.createElement('div');
  profile.className='r99-invite-profile';
  profile.setAttribute('popover','manual');
  profile.setAttribute('role','region');
  profile.setAttribute('aria-label','Board member profile');
  profile.innerHTML=renderInviteProfile(person,people,directory);
  overlay.querySelector('.aps-invite-dialog').append(profile);
  profile.showPopover();
  anchor.setAttribute('aria-expanded','true');
  placeProfile();
  options.onMountAvatars?.(profile);
 }
 const scheduleCloseProfile=()=>{clearProfileTimer();if(!pinned)profileTimer=setTimeout(closeProfile,220);};
 overlay.addEventListener('pointerover',event=>{
  const button=event.target.closest?.('[data-r99-profile]');
  if(button&&!pinned)openProfile(button);
  else if(profile?.contains(event.target))clearProfileTimer();
 });
 overlay.addEventListener('pointerout',event=>{
  if((anchor?.contains(event.target)||profile?.contains(event.target))&&
    !anchor?.contains(event.relatedTarget)&&!profile?.contains(event.relatedTarget))scheduleCloseProfile();
 });
 overlay.addEventListener('focusin',event=>{if(profile?.contains(event.target))clearProfileTimer();});
 overlay.addEventListener('scroll',event=>{if(profile&&!profile.contains(event.target))closeProfile();},true);
 overlay.addEventListener('click',async event=>{
  const profileButton=event.target.closest?.('[data-r99-profile]');
  if(profileButton){
   if(anchor===profileButton&&pinned)closeProfile();else openProfile(profileButton,true);
   return;
  }
  const contact=event.target.closest?.('[data-r99-contact]');
  if(contact&&profile?.contains(contact)){
   const details=profile.querySelector('.r99-contact-details');
   details.hidden=!details.hidden;
   contact.setAttribute('aria-expanded',String(!details.hidden));
   pinned=true;placeProfile();return;
  }
  const copy=event.target.closest?.('[data-r99-copy]');
  if(copy&&profile?.contains(copy)){
   try{
    await navigator.clipboard.writeText(copy.dataset.r99Copy);
    options.onToast?.('Email copied.');copy.textContent='Copied';
   }catch{options.onToast?.('Email could not be copied.');}
   return;
  }
  if(profile&&!profile.contains(event.target))closeProfile();
  if(isOverlayDismissClick(event,overlay,'[data-aps-invite-close]')){
   closeBoardInviteDialog();return;
  }
  if(event.target.closest?.('[data-aps-invite-workspace]')){
   closeBoardInviteDialog();options.onInviteWorkspace?.();return;
  }
  const ownerButton=event.target.closest?.('[data-aps-invite-owner]');
  if(ownerButton){
   if(working||!ownerEnabled||!verifiedMembers(people))return;
   const userId=ownerButton.dataset.apsInviteOwner,makeOwner=ownerButton.dataset.owner==='true';
   const person=people.people.find(p=>p.id===userId);
   if(!person||(person.role==='owner')===makeOwner)return;
   if(!makeOwner&&userId===options.currentUserId&&
     !window.confirm('Remove yourself from the owners? You will stay on the board as an editor and can no longer manage it.'))return;
   working=true;ownerButton.disabled=true;
   status(makeOwner?'Making '+person.name+' an owner…':'Removing '+person.name+' from owners…');
   try{
    await options.onSetOwner(userId,makeOwner);
    if(active?.overlay!==overlay)return;
    const updated=await options.onRefreshMembers?.();
    if(!verifiedMembers(updated))throw Error('Board membership refresh could not be verified.');
    if((updated.people.find(p=>p.id===userId)?.role==='owner')!==makeOwner)
     throw Error('Board ownership did not reconcile after the signed write.');
    people=updated;options.onCountChange?.(boardInviteCount(people));
    highlightId=userId;repaint();
    (overlay.querySelector('[data-aps-invite-owner="'+CSS.escape(userId)+'"]')||
     overlay.querySelector('[data-r99-profile="'+CSS.escape(userId)+'"]'))?.focus();
    options.onToast?.(makeOwner?person.name+' is now an owner of this board.':person.name+' is no longer an owner of this board.');
   }catch(error){
    if(active?.overlay===overlay){
     status(String(error?.message||'').includes('at least one owner')?'A board needs at least one owner.':
      'Board ownership could not be changed. Refresh and retry.',true);
     ownerButton.disabled=false;
    }
   }finally{working=false;}
   return;
  }
  const teamButton=event.target.closest?.('[data-aps-invite-team]');
  if(teamButton){
   if(working||options.teamInviteEnabled!==true||!verifiedTeams(teamDirectory))return;
   const team=teamDirectory.teams.find(t=>t.teamId===teamButton.dataset.apsInviteTeam&&!t.hasAccess);
   if(!team)return;
   if(!window.confirm('Invite '+team.name+' as Viewer? Current and future members of this team will inherit Viewer access while the assignment remains active.'))return;
   working=true;teamButton.disabled=true;status('Assigning Viewer access to the team…');
   try{
    if(typeof options.onInviteTeam!=='function')throw Error('Team invite not configured');
    await options.onInviteTeam(team.teamId);
    const updated=await options.onSearchTeams?.('');
    if(active?.overlay!==overlay)return;
    if(!verifiedTeams(updated)||!updated.teams.some(t=>t.teamId===team.teamId&&t.hasAccess))
     throw Error('Team board permission readback failed');
    teamDirectory=updated;query='';repaint();
    options.onToast?.(team.name+' now has Viewer access to this board.');
   }catch(error){
    if(active?.overlay===overlay){
     status('Team permission could not be verified. Refresh and retry.',true);
     teamButton.disabled=false;
    }
   }finally{working=false;}
   return;
  }
  const target=event.target.closest?.('[data-aps-invite-assign],[data-aps-invite-revoke]');
  if(!target||working||!accessEnabled||!verifiedCandidates(directory)||!verifiedMembers(people))return;
  const removing=target.hasAttribute('data-aps-invite-revoke');
  const userId=removing?target.dataset.apsInviteRevoke:target.dataset.apsInviteAssign;
  const person=removing?people.people.find(p=>p.id===userId&&
     (p.role==='viewer'||directory.source==='SIGNED_ADMIN_BOARD_DIRECTORY'&&p.role==='editor')):
   directory.members.find(p=>p.id===userId&&!p.boardRole);
  if(!person||directory.members.find(p=>p.id===userId)?.protected)return;
  if(removing&&userId===options.currentUserId&&!window.confirm('Remove your own access to this board?'))return;
  working=true;target.disabled=true;
  status(removing?'Removing viewer access…':'Adding viewer to this board…');
  try{
   await (removing?options.onRemoveBoard:options.onAssignBoard)(userId);
   if(active?.overlay!==overlay)return;
   await reconcile();
   if(active?.overlay!==overlay)return;
   const current=people.people.find(p=>p.id===userId);
   if((removing&&current)||( !removing&&current?.role!=='viewer'))
     throw Error('Board membership did not reconcile after the signed write.');
   highlightId=removing?null:userId;
   query='';
   repaint();
   options.onToast?.(removing?'Board viewer removed.':person.name+' can now view this board.');
  }catch(error){
   if(active?.overlay===overlay){
    status('Board access could not be verified. Refresh and retry.',true);
    target.disabled=false;
   }
  }finally{working=false;}
 });
 const keyHandler=event=>{
  if(active?.overlay!==overlay)return;
  if(event.key==='Escape'){event.preventDefault();
   if(profile){const button=anchor;closeProfile();button?.focus();return;}
   closeBoardInviteDialog();return;}
  if(event.key!=='Tab')return;
  const nodes=[...overlay.querySelectorAll('button:not(:disabled),input:not(:disabled),a[href],[tabindex="0"]')].filter(el=>el.getClientRects().length);
  if(!nodes.length)return;
  if(event.shiftKey&&document.activeElement===nodes[0]){event.preventDefault();nodes.at(-1).focus();}
  if(!event.shiftKey&&document.activeElement===nodes.at(-1)){event.preventDefault();nodes[0].focus();}
 };
 document.addEventListener('keydown',keyHandler,true);
 document.body.append(overlay);
 active={overlay,previous,keyHandler,releaseSuggestions:()=>{closeProfile();releaseSuggestions();}};
 options.onMountAvatars?.(overlay);
 if(linkEnabled){
  paintLink();
  Promise.resolve().then(()=>options.onLinkRead()).then(value=>{
   if(active?.overlay!==overlay)return;
   if(!validLink(value))throw Error('invalid');
   link=value;linkState='ready';paintLink();
  }).catch(()=>{if(active?.overlay===overlay){linkState='error';paintLink();}});
 }
 const field=overlay.querySelector('#aps-invite-search');
 (field&&!field.disabled?field:overlay.querySelector('[data-aps-invite-close]'))?.focus();
 return overlay;
}
