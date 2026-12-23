/** BS02 — board people / mention preparation.
 * Uses only the exact board's already-authorized signed paginated board detail.
 * Explicit membership is NOT an exhaustive effective-access list: global
 * admins, policy overrides or independently approved guests may be absent.
 * Mentions are local text drafts ONLY: no update write or notification.
 */
import {validUuid} from '../../data.js';
import {avatarImageMarkup} from '../../profile-avatar.js';
import {openBoardDiscussion} from '../presentation/board-discussion.js';

const MAX_PEOPLE=300,
  MAX_NAME=180;
const ROLES=new Set(['owner','editor','viewer']);
export const BOARD_MENTION_WRITES_ENABLED=false;
const escapeHtml=v=>String(v??'').replace(/[&<>"']/g,c=>({
  '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
}[c]));
const fail=()=>({status:'UNVERIFIED',people:[],isCompleteAccessList:false});
const safeName=v=>typeof v==='string'&&v.trim().length>0&&v.length<=MAX_NAME?v.trim():null;
// Only a verified member's own avatar object path, never an external image URL.
const AVATAR_PATH=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/i;
export const verifiedBoardAvatarPath=(value,userId)=>typeof value==='string'&&AVATAR_PATH.test(value)&&
  value.split('/')[0].toLowerCase()===userId.toLowerCase()?value:null;
const initials=name=>name.trim().split(/\s+/).slice(0,2).map(part=>part[0]).join('').toLocaleUpperCase();

/** Fail closed on missing or mismatched board membership data.
 * Member records are not collected from a workspace-wide directory.
 */
export function normalizeBoardPeople(detail,{boardId,workspaceId,context,actorId}={}){
  if(!validUuid(boardId)||!validUuid(workspaceId)||
      detail?.board?.id!==boardId||detail.board.workspace_id!==workspaceId||
      !Array.isArray(detail.members)||detail.members.length>MAX_PEOPLE)return fail();
  const ownProfile=validUuid(actorId)&&context?.user_id===actorId&&context.workspace_id===workspaceId&&context.profile&&Object.hasOwn(context.profile,'avatar_path')?context.profile:null;
  const seen=new Set(),
    people=[];
  for(const row of detail.members){
    const id=row?.user_id||row?.id;
    if(!validUuid(id)||seen.has(id)||!ROLES.has(row.role)||
        (row.board_id!==undefined&&row.board_id!==boardId)||
        (row.active!==undefined&&row.active!==true))return fail();
    const name=safeName(row.display_name)||safeName(row.name);
    if(!name)return fail();
    seen.add(id);
    people.push(Object.freeze({id,name,role:row.role,avatarPath:verifiedBoardAvatarPath(ownProfile&&id===actorId?ownProfile.avatar_path:row.avatar_path,id)}));
  }
  people.sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
  return Object.freeze({status:'SIGNED_MEMBERSHIP',people,
    isCompleteAccessList:false,boardId,workspaceId});
}
export function filterBoardPeople(result,query=''){
  if(result?.status!=='SIGNED_MEMBERSHIP')return [];
  const q=String(query).trim().toLocaleLowerCase().slice(0,120);
  return result.people.filter(p=>!q||p.name.toLocaleLowerCase().includes(q)||
    p.role.includes(q)).slice(0,MAX_PEOPLE);
}
// VIEW: Render verified direct members, not every user with inherited access.
export function renderBoardPeople(result,{query=''}={}){
  if(result?.status!=='SIGNED_MEMBERSHIP')
    return '<p role="status" class="muted">Board membership could not be verified from the signed response. No names are displayed.</p>';
  const people=filterBoardPeople(result,query);
  const count=result.people.length;
  return '<section class="bs02-people" aria-label="People assigned to this board">'+
    '<header class="bs02-people-heading">'+
      '<div><h3>Assigned members</h3><p class="bs02-people-subtitle">People directly assigned to this board.</p></div>'+
      '<span class="bs02-people-count" aria-label="'+count+' assigned members">'+count+'</span>'+
    '</header>'+
    (count>8?
      '<label for="bs02-people-search" class="bs02-search-label">Find a member</label>'+
      '<input id="bs02-people-search" type="search" maxlength="120" autocomplete="off" '+
        'placeholder="Search by name or role" value="'+escapeHtml(query)+'">':'')+
    '<div data-bs02-people-results class="bs02-avatar-grid" aria-label="Assigned board members">'+
    (people.length?people.map(p=>
      '<div class="bs02-avatar-slot">'+
        '<button type="button" class="bs02-avatar-chip" data-bs02-copy-name="'+p.id+'" '+
            'aria-label="'+escapeHtml(p.name)+', '+escapeHtml(p.role)+'. Copy @name" '+
            '>'+
          '<span class="bs02-person-avatar" aria-hidden="true">'+
            avatarImageMarkup(initials(p.name),{path:p.avatarPath,userId:p.avatarPath?p.id:null})+
          '</span>'+
          '<span class="bs02-avatar-tooltip" aria-hidden="true"><strong>'+
            escapeHtml(p.name)+'</strong><small>'+escapeHtml(p.role)+
            ' · Click to copy @name</small></span>'+
        '</button>'+
      '</div>'
    ).join(''):'<p class="bs02-people-empty">No assigned members match this search.</p>')+
    '</div>'+
    '<p class="bs02-people-footnote">Other users may have access through separate administrator or workspace policies. This is not an exhaustive access audit.</p>'+
    '</section>';
}

export function mentionQuery(text,cursor){
  if(typeof text!=='string'||text.length>8000||
        !Number.isInteger(cursor)||cursor<0||cursor>text.length)return null;
  const prefix=text.slice(0,cursor);
  const match=/(?:^|[\s(])@([^@\r\n]{0,65})$/u.exec(prefix);
  return match?{query:match[1].trim(),start:cursor-match[1].length-1,end:cursor}:null;
}
export function mentionCandidates(result,text,cursor){
  const context=mentionQuery(text,cursor);
  if(result?.status!=='SIGNED_MEMBERSHIP'||!context)return [];
  const query=context.query.toLocaleLowerCase();
  return result.people.filter(p=>p.name.toLocaleLowerCase().includes(query)).slice(0,8);
}
export function insertMention(text,cursor,person){
  const context=mentionQuery(text,cursor);
  if(!context||typeof person?.name!=='string'||!safeName(person.name)||
    !validUuid(person.id))return null;
  const token='@'+person.name+' ';
  return {text:text.slice(0,context.start)+token+text.slice(cursor),
    cursor:context.start+token.length,userId:person.id};
}
export function renderMentionDraft(result){
  if(result?.status!=='SIGNED_MEMBERSHIP')
    return '<p class="muted">Mention suggestions are unavailable because board membership was not verified.</p>';
  return '<section class="bs02-mention-draft" aria-label="Draft a board update">'+
    '<h3>Draft an update</h3>'+
    '<p class="muted">Type @ to reference an assigned board member. This is a local draft: '+
      'it does not post, tag a user in the database, or send notifications.</p>'+
    '<label for="bs02-mention-editor">Update draft</label>'+
    '<textarea id="bs02-mention-editor" rows="3" maxlength="3000" '+
      'placeholder="Write an update and type @ to find a board member"></textarea>'+
    '<div data-bs02-mention-options role="listbox" aria-label="Available mentions"></div>'+
    '<button type="button" class="secondary" data-bs02-copy-draft>Copy draft text</button>'+
    '</section>';
}
export function renderMentionOptions(people){
  if(!Array.isArray(people)||!people.length)return '';
  return people.map(p=>'<button type="button" class="secondary" role="option" '+
      'data-bs02-mention-id="'+p.id+'">@'+escapeHtml(p.name)+
      ' <small>('+escapeHtml(p.role)+')</small></button>').join('');
}

/** Shared initial-paint invite control; does not load the invitation dialog. */
export function boardInviteCount(people){
 return people?.status==='SIGNED_MEMBERSHIP'&&Array.isArray(people.people)?people.people.length:null;
}
export function boardInviteControl(people){
 const count=boardInviteCount(people);
 return '<div class="aps-board-invite-control" role="group" aria-label="Board invitations and link">'+
  '<button type="button" class="aps-board-invite-open" data-action="board-share-preview"'+
  ' aria-label="Invite people to this board. '+(count===null?'Member count unavailable':count+' directly assigned members')+'">'+
  'Invite <span aria-hidden="true">/</span> <span data-board-invite-count>'+ (count===null?'—':count)+'</span></button>'+
  '<button type="button" class="aps-board-invite-link" data-action="board-copy-link" data-aps-board-tip="Copy Link"'+
  ' aria-label="Copy current board link (does not grant access)">'+
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+
  '<path d="M8 7H6a5 5 0 0 0 0 10h2m8-10h2a5 5 0 0 1 0 10h-2M8 12h8"/></svg></button></div>';
}


const profileName=context=>safeName(context?.profile?.display_name)||safeName(context?.profile?.name)||safeName(context?.profile?.email)||'User';
const iconSvg=(path,size=16,opts='')=>`<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${opts}>${path}</svg>`;
const discussionIcon=()=>iconSvg('<path d="M5 17.2 3.5 20l4.1-1.3A8 8 0 1 0 5 17.2Z"/>',18);
export function renderBoardHeaderQuickActions(context){
 const name=profileName(context);
 const initialsText=initials(name||'U');
 const avatarPath=validUuid(context?.user_id)?verifiedBoardAvatarPath(context?.profile?.avatar_path,context.user_id):null;
 return '<div class="aps-board-quick-actions" role="group" aria-label="Board quick actions">'+
  '<button type="button" class="aps-board-quick-action" data-aps-board-local="discussion" data-aps-board-tip="Add to board discussion" aria-label="Add to board discussion">'+discussionIcon()+'<span class="aps-board-quick-dot" aria-hidden="true"></span></button>'+
  '<button type="button" class="aps-board-quick-action aps-board-activity-avatar" data-action="board-activity" data-aps-board-tip="View activity log" aria-label="View activity log">'+
  '<span class="aps-board-self-avatar" aria-hidden="true">'+avatarImageMarkup(initialsText,{path:avatarPath,userId:avatarPath?context.user_id:null})+'</span></button>'+
  '</div>';
}
export function installBoardHeaderQuickActions(doc=globalThis.document){
 if(!doc||doc.__apsBoardQuickActionsInstalled)return;doc.__apsBoardQuickActionsInstalled=true;
 const win=doc.defaultView;let tip=null,anchor=null,descriptionObserver=null;
 const ensure=()=>{if(tip||!doc.body)return tip;tip=doc.createElement('div');tip.className='aps-board-quick-tooltip';tip.hidden=true;tip.setAttribute('role','tooltip');doc.body.append(tip);return tip;};
 const hide=()=>{descriptionObserver?.disconnect();descriptionObserver=null;if(tip){tip.removeAttribute('data-column-description');if(tip.matches(':popover-open'))tip.hidePopover();tip.removeAttribute('popover');tip.hidden=true;tip.removeAttribute('data-visible');}anchor=null;};
 const show=el=>{const text=el?.dataset?.apsBoardTip;if(!text||!doc.body)return;anchor=el;const node=ensure();descriptionObserver?.disconnect();descriptionObserver=null;const isDescription=el.classList.contains('mb118-column-info');node.toggleAttribute('data-column-description',isDescription);if(isDescription&&win?.MutationObserver){descriptionObserver=new win.MutationObserver(()=>{if(anchor===el&&!el.isConnected)hide();});descriptionObserver.observe(doc.body,{childList:true,subtree:true});}node.textContent=text;node.hidden=false;node.setAttribute('data-visible','');if(el.closest('.mb91-list:popover-open,.mb126-group-submenu:popover-open')){node.setAttribute('popover','manual');if(!node.matches(':popover-open'))node.showPopover();}else if(node.hasAttribute('popover')){if(node.matches(':popover-open'))node.hidePopover();node.removeAttribute('popover');}const r=el.getBoundingClientRect();const tr=node.getBoundingClientRect();const margin=8,gap=10;let x=r.left+(r.width-tr.width)/2;let y=r.bottom+gap;let side='bottom';if((el.dataset.apsBoardTipSide==='top'||el.classList.contains('mb-board-options-trigger')||el.closest('.board-customize-toolbar')||y+tr.height+margin>win.innerHeight)&&r.top-tr.height-gap>=margin){y=r.top-tr.height-gap;side='top';}if(el.dataset.apsBoardTipSide==='right'&&r.right+tr.width+gap<=win.innerWidth-margin){x=r.right+gap;y=Math.max(margin,Math.min(r.top+(r.height-tr.height)/2,win.innerHeight-tr.height-margin));side='right';}if(el.dataset.apsBoardTipSide==='left'&&r.left-tr.width-gap>=margin){x=r.left-tr.width-gap;y=Math.max(margin,Math.min(r.top+(r.height-tr.height)/2,win.innerHeight-tr.height-margin));side='left';}x=Math.max(margin,Math.min(x,win.innerWidth-tr.width-margin));node.style.left=`${Math.round(x)}px`;node.style.top=`${Math.round(y)}px`;node.dataset.side=side;node.style.setProperty('--quick-tip-arrow',Math.max(8,Math.min(tr.width-8,r.left+r.width/2-x))+'px');};
 doc.addEventListener('pointerover',e=>{if(e.pointerType==='touch')return;const el=e.target.closest?.('[data-aps-board-tip]');if(el){if(anchor!==el||tip?.hidden||tip?.textContent!==el.dataset.apsBoardTip)show(el);}else if(anchor&&!e.target.closest?.('.aps-board-quick-tooltip'))hide();},true);
 doc.addEventListener('pointerout',e=>{const el=e.target.closest?.('[data-aps-board-tip]');if(el&&(!e.relatedTarget||(!el.contains(e.relatedTarget)&&!e.relatedTarget.closest?.('.aps-board-quick-tooltip'))))hide();},true);
 doc.addEventListener('focusin',e=>{const el=e.target.closest?.('[data-aps-board-tip]');if(el)show(el);},true);
 doc.addEventListener('focusout',e=>{if(e.target.closest?.('[data-aps-board-tip]'))hide();},true);
 doc.addEventListener('scroll',hide,true);doc.addEventListener('keydown',e=>{if(e.key==='Escape'){hide();if(e.target.closest?.('.mb91-select.is-open'))return;for(const menu of doc.querySelectorAll('details[name="mb-board-toolbar"][open]'))menu.open=false;}},true);win?.addEventListener('resize',()=>{if(anchor)show(anchor);});
 doc.addEventListener('click',e=>{for(const menu of doc.querySelectorAll('details[name="mb-board-toolbar"][open]'))if(!menu.contains(e.target)||e.target.closest?.('[data-action]'))menu.open=false;const description=e.target.closest?.('.mb118-column-info');if(description){show(description);return;}if(e.target.closest?.('[data-aps-board-tip]'))hide();else if(anchor?.classList.contains('mb118-column-info'))hide();const btn=e.target.closest?.('[data-aps-board-local="discussion"]');if(!btn)return;openBoardDiscussion(doc);},true);
}
installBoardHeaderQuickActions();
