/** Board header metadata: presentation of the existing signed board snapshot. */
import { publicBoardDescription } from '../foundation/public-copy.js';
import { avatarImageMarkup } from '../../profile-avatar.js';
import { verifiedBoardAvatarPath } from '../collaboration/people.js';
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const icons = {
 chevron:'<path d="m6 9 6 6 6-6"/>',
 star:'<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9L12 3Z"/>',
 board:'<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M9 5v14"/>',
 bell:'<path d="M18 8a6 6 0 0 0-12 0c0 7-2 7-2 9h16c0-2-2-2-2-9M10 21h4"/>',
 bellOff:'<path d="M12 3V1.8M5.5 11a6.5 6.5 0 0 1 13 0v3.5c0 1.7.7 3 1.5 4H4c.8-1 1.5-2.3 1.5-4V11ZM9 18.5a3 3 0 0 0 6 0"/><path d="M2 22 22 2"/>',
 info:'<circle cx="12" cy="12" r="8.5"/><path d="M12 10.25v5"/><circle cx="12" cy="7.4" r=".8" fill="currentColor" stroke="none"/>',
 close:'<path d="M18 6 6 18M6 6l12 12"/>',
 sliders:'<path d="M4 7h16M4 17h16M8 7v0M14 17v0M10 12h10M4 12h2"/><circle cx="8" cy="7" r="2"/><circle cx="14" cy="17" r="2"/><circle cx="8" cy="12" r="2"/>'
};
const icon = (key,size=18) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[key]}</svg>`;
const marked = new Set();
const notificationPrefs = new Map();
let currentScope = '';
const inlineEditors = new Map();
let editorSerial = 0;
function scopeKey(context,board){
 const user=context?.user_id, workspace=context?.workspace_id;
 const scope=uuid.test(user||'')&&uuid.test(workspace||'')&&workspace===board?.workspace_id?`${user}:${workspace}`:'';
 if(scope!==currentScope){marked.clear();inlineEditors.clear();currentScope=scope;}
 return scope&&uuid.test(board?.id||'')?`${scope}:${board.id}`:'';
}
function getNotificationPref(key){
 return notificationPrefs.get(key)||'receive_all';
}
function notificationLabel(pref){
 return ({receive_all:'Everything', mute_all:'Muted for me', custom:'Custom'})[pref]||'Everything';
}
function notificationIcon(pref){
 return ({receive_all:'bell', mute_all:'bellOff', custom:'sliders'})[pref]||'bell';
}
function personMarkup(person){
 const initials=person.name.trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();
 const avatar=person.avatarPath?avatarImageMarkup(initials,{path:person.avatarPath,userId:person.id}):`<span>${esc(initials)}</span>`;
 return `<span class="mb-info-person"><span class="mb-info-avatar" aria-hidden="true">${avatar}</span><span>${esc(person.name)}</span></span>`;
}
export function boardInfoMetadata(detail,people,context){
 const board=detail?.board||{};
 const members=people?.status==='SIGNED_MEMBERSHIP'&&people.boardId===board.id&&people.workspaceId===board.workspace_id?people.people:[];
 // The signed account profile is authoritative for the current actor's avatar.
 // Never assign it to another member or infer ownership from the active login.
 const actor=context?.user_id;
 const ownProfile=uuid.test(actor||'')&&context.workspace_id===board.workspace_id&&context.profile;
 const resolved=members.map(p=>{
  if(!ownProfile||p.id!==actor||!Object.hasOwn(ownProfile,'avatar_path'))return p;
  return {...p,avatarPath:verifiedBoardAvatarPath(ownProfile.avatar_path,actor)};
 });
 const owners=resolved.filter(p=>p.role==='owner');
 const creator=resolved.find(p=>p.id===board.created_by)||null;
 const date=typeof board.created_at==='string'?new Date(board.created_at):null;
 const created=date&&Number.isFinite(date.getTime())?new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric'}).format(date):'';
 // The existing CRM does not expose a Monday-style visibility/notification contract.
 const type=({main:'Main',private:'Private',shareable:'Shareable'})[String(board.board_type||'').toLowerCase()]||'Not available';
 return {owners,creator,created,type};
}
export function renderBoardTitleInfo(detail,{people,context,canEdit=false,onSave}={}){
 const board=detail?.board||{}, title=String(board.name||'Untitled board');
 const info=boardInfoMetadata(detail,people,context),key=scopeKey(context,board),favorite=marked.has(key);
 const discussionMembers=key&&people?.status==='SIGNED_MEMBERSHIP'&&people.boardId===board.id&&people.workspaceId===board.workspace_id?people.people.map(p=>({...p,avatarPath:p.id===context?.user_id&&context.profile&&Object.hasOwn(context.profile,'avatar_path')?verifiedBoardAvatarPath(context.profile.avatar_path,p.id):p.avatarPath})):[];
 // Scoped signed-in identity for drawer-local discussion previews (not a write credential).
 const ownMember=discussionMembers.find(p=>p.id===context?.user_id);
 const profile=key?context?.profile:null;
 const discussionActor=key?{id:context.user_id,name:String(profile?.display_name||ownMember?.name||profile?.email?.split('@')[0]||'Member').trim().slice(0,160),department:typeof profile?.department==='string'?profile.department.trim().slice(0,120):'',avatarPath:verifiedBoardAvatarPath(profile&&Object.hasOwn(profile,'avatar_path')?profile.avatar_path:ownMember?.avatarPath,context.user_id)}:null;
 const raw=typeof board.description==='string'?board.description.trim():'';
 const description=raw?publicBoardDescription(board):'';
 const descriptionText=description|| (canEdit?'Add a description':'No description');
 // Inline edits are enabled only when the application supplies the guarded writer.
 const editable=Boolean(canEdit&&key&&typeof onSave==='function');
 const editorId=editable?String(++editorSerial):'';
 // A background table-only render can leave the existing title DOM mounted.
 const mountedId=globalThis.document?.getElementById('mb-board-info')?.dataset.mbInlineEditor;
 for(const id of inlineEditors.keys())if(id!==mountedId)inlineEditors.delete(id);
 if(editable)inlineEditors.set(editorId,{id:editorId,key,save:onSave});
 const titleMarkup=editable?`<input type="text" class="mb-info-title mb-info-inline-input" data-mb-inline-name aria-label="Board title" maxlength="120" required value="${esc(title)}">`:`<strong class="mb-info-title-static">${esc(title)}</strong>`;
 const descriptionMarkup=editable?`<textarea class="mb-info-description mb-info-inline-input" data-mb-inline-description aria-label="Board description" maxlength="1200" rows="1" placeholder="Add a description">${esc(board.description||'')}</textarea>`:`<div class="mb-info-description">${esc(descriptionText)}</div>`;
 const inlineActions=editable?`<div class="mb-info-inline-actions" hidden><button type="button" data-mb-inline-cancel>Cancel</button><button type="button" data-mb-inline-save disabled>Save</button></div><div class="mb-info-inline-status" role="status" aria-live="polite" hidden></div>`:'';
 const pref = getNotificationPref(key);
 return `<div class="mb-title-info"><h1 class="mb-title-heading"><button class="mb-title-trigger" type="button" popovertarget="mb-board-info" aria-haspopup="dialog" aria-controls="mb-board-info" aria-label="Board information: ${esc(title)}"><span>${esc(title)}</span>${icon('chevron',20)}</button></h1><section id="mb-board-info" data-mb-inline-editor="${editorId}" data-mb-discussion-members="${esc(JSON.stringify(discussionMembers))}" data-mb-discussion-actor="${esc(JSON.stringify(discussionActor))}" class="mb-board-info" popover="auto" role="dialog" aria-label="Board information"><div class="mb-info-top">${titleMarkup}<span class="mb-info-star-wrap"><button type="button" class="mb-info-star" data-mb-info-star="${esc(key)}" aria-label="${favorite?'Remove from favorites':'Add to favorites'}" aria-pressed="${favorite}" aria-describedby="mb-info-star-tooltip" ${key?'':'disabled'}>${icon('star',21)}</button><span id="mb-info-star-tooltip" class="mb-info-star-tooltip" role="tooltip">${key?(favorite?'Remove from favorites':'Add to favorites'):'Favorites unavailable'}</span></span></div>${descriptionMarkup}${inlineActions}<div class="mb-info-divider"></div><h2>Board info</h2><dl class="mb-info-fields"><div class="mb-info-row"><dt>Board type</dt><dd><button type="button" class="mb-info-static-field mb-info-tooltip-anchor" aria-label="Board type: ${esc(info.type)}" aria-describedby="mb-info-type-tooltip">${icon('board',16)}<span>${esc(info.type)}</span><span class="mb-info-readonly">${icon('chevron',15)}</span><span id="mb-info-type-tooltip" class="mb-info-tooltip" role="tooltip">${info.owners.some(p=>p.id===context?.user_id)?'Board type editing is not supported yet':'Only available for board owners'}</span></button></dd></div><div class="mb-info-row"><dt>Owner</dt><dd class="mb-info-owners mb-info-highlight">${info.owners.length?info.owners.map(p=>`<button type="button" class="mb-info-owner-trigger" data-action="board-share-preview" aria-haspopup="dialog" aria-label="Invite to this board: ${esc(p.name)}">${personMarkup(p)}</button>`).join(''):'<span class="mb-info-missing">Not available</span>'}</dd></div><div class="mb-info-row"><dt>Created by</dt><dd class="mb-info-highlight">${info.creator&&key?`<button type="button" class="mb101-creator-trigger" data-action="board-creator-profile" aria-haspopup="dialog" aria-label="Profile: ${esc(info.creator.name)}"><span class="mb-info-creator">${personMarkup(info.creator)}</span>${info.created?`<span class="mb-info-date">on ${esc(info.created)}</span>`:''}</button>`:info.creator?`<span class="mb-info-creator">${personMarkup(info.creator)}</span>${info.created?`<span class="mb-info-date">on ${esc(info.created)}</span>`:''}`:'<span class="mb-info-missing">Not available</span>'}</dd></div><div class="mb-info-row"><dt>Notifications</dt><dd class="mb-info-notification-row"><button type="button" class="mb-info-notification-button mb-info-highlight-button" data-mb-open-notifications="${esc(key)}" data-mb-notification-pref="${pref}" data-board-name="${esc(title)}"><span class="mb-info-notification-icon">${icon(notificationIcon(pref),16)}</span><span class="mb-info-notification-label">${esc(notificationLabel(pref))}</span><span class="mb-info-readonly">${icon('chevron',15)}</span></button></dd></div></dl></section><div class="mb-board-notifications" data-mb-notification-modal="${esc(key)}" hidden><div class="mb-board-notifications__backdrop" data-mb-close-notifications></div><section class="mb-board-notifications__dialog" role="dialog" aria-modal="true" aria-labelledby="mb-board-notifications-title"><header class="mb-board-notifications__header"><div><h2 id="mb-board-notifications-title">Board notifications</h2><div class="mb-board-notifications__board">${icon('board',14)}<span>${esc(title)}</span></div></div><div class="mb-board-notifications__controls"><button type="button" class="mb-board-notifications__icon" aria-label="Close notification settings" data-mb-close-notifications>${icon('close',18)}</button></div></header><div class="mb-board-notifications__body"><div class="mb-board-notifications__question"><strong>How would you like to be notified about this board?</strong><span class="mb-board-notifications__help-wrap"><button type="button" class="mb-board-notifications__help" aria-label="About board notifications" aria-describedby="mb-board-notifications-help-tooltip">${icon('info',16)}</button><span id="mb-board-notifications-help-tooltip" class="mb-board-notifications__tooltip" role="tooltip">When enabling notifications, only those allowed in both general and board settings will be received</span></span></div><div class="mb-board-notifications__options">${[{value:'receive_all',title:'Receive all',desc:'Get notified about everything',icon:'bell'},{value:'mute_all',title:'Mute all',desc:"Don't receive any notifications",icon:'bellOff'},{value:'custom',title:'Custom',desc:'Choose only the notifications you want to receive',icon:'sliders'}].map(opt=>`<label class="mb-board-notification-option"><input type="radio" name="mb-board-notification-level-${esc(key||'board')}" value="${opt.value}" ${pref===opt.value?'checked':''}><span class="mb-board-notification-option__icon">${icon(opt.icon,18)}</span><span class="mb-board-notification-option__copy"><strong>${opt.title}</strong><span>${opt.desc}</span></span><span class="mb-board-notification-option__radio" aria-hidden="true"></span></label>`).join('')}</div></div><footer class="mb-board-notifications__footer"><button type="button" class="mb-board-notifications__cancel" data-mb-close-notifications>Cancel</button><button type="button" class="mb-board-notifications__save" data-mb-save-notifications="${esc(key)}" disabled>Save</button></footer></section></div></div>`;
}
// Native auto popover provides top-layer stacking, outside-click and Escape dismissal.
// Position relative to the actual title at each open, within the visual viewport.
function inlineFields(panel){
 const name=panel.querySelector('[data-mb-inline-name]'),description=panel.querySelector('[data-mb-inline-description]');
 return name&&description?{name,description,actions:panel.querySelector('.mb-info-inline-actions'),save:panel.querySelector('[data-mb-inline-save]'),cancel:panel.querySelector('[data-mb-inline-cancel]'),status:panel.querySelector('.mb-info-inline-status')}:null;
}
function updateInline(panel){
 const f=inlineFields(panel);if(!f)return;
 const dirty=f.name.value.trim()!==f.name.defaultValue||f.description.value!==f.description.defaultValue;
 f.actions.hidden=!dirty;f.save.disabled=!dirty||!f.name.value.trim()||panel.dataset.saving==='true';
}
function resetInline(panel){
 const f=inlineFields(panel);if(!f||panel.dataset.saving==='true')return;
 f.name.value=f.name.defaultValue;f.description.value=f.description.defaultValue;f.status.hidden=true;updateInline(panel);
}
async function saveInline(panel){
 const f=inlineFields(panel),editor=inlineEditors.get(panel.dataset.mbInlineEditor);
 if(!f||!editor||panel.dataset.mbInlineEditor!==editor.id||!editor.key.startsWith(currentScope+':')||f.save.disabled||panel.dataset.saving==='true')return;
 const name=f.name.value.trim(),description=f.description.value;
 if(!name||name.length>120||description.length>1200)return;
 panel.dataset.saving='true';f.name.disabled=f.description.disabled=f.save.disabled=f.cancel.disabled=true;
 f.status.hidden=false;f.status.textContent='Saving…';
 try{
  await editor.save({name,description});
  if(!panel.isConnected)return;
  f.name.defaultValue=f.name.value=name;f.description.defaultValue=f.description.value=description;
  panel.closest('.mb-title-info')?.querySelector('.mb-title-trigger>span')?.replaceChildren(name);
  f.status.textContent='Saved';
  f.description.blur();
 }catch(error){if(panel.isConnected)f.status.textContent=error?.message||'Unable to save. Refresh and retry.';}
 finally{delete panel.dataset.saving;f.name.disabled=f.description.disabled=f.cancel.disabled=false;updateInline(panel);}
}
export function installBoardTitleInfo(doc=globalThis.document){
 if(!doc||doc.__mbTitleInfoInstalled)return;
 doc.__mbTitleInfoInstalled=true;
 const position=()=>{
  const panel=doc.getElementById('mb-board-info');
  if(!panel?.matches(':popover-open'))return;
  const trigger=doc.querySelector('.mb-title-trigger'); if(!trigger)return;
  const r=trigger.getBoundingClientRect(), win=doc.defaultView;
  const width=Math.min(422,win.innerWidth-24), height=panel.offsetHeight;
  const left=Math.max(12,Math.min(r.left,win.innerWidth-width-12));
  const below=win.innerHeight-r.bottom-12, above=r.top-12;
  const top=below<height&&above>below?Math.max(12,r.top-height-8):Math.max(12,Math.min(r.bottom+8,win.innerHeight-height-12));
  panel.style.left=`${left}px`;panel.style.top=`${top}px`;
 };
 doc.addEventListener('toggle',event=>{
  if(event.target?.id==='mb-board-info'&&event.newState==='open'){updateInline(event.target);position();}
 },true);
 doc.addEventListener('click',event=>{
  const button=event.target.closest?.('[data-mb-info-star]');
  if(button&&!button.disabled){
   const key=button.dataset.mbInfoStar;if(!key||!key.startsWith(currentScope+':'))return;
   if(marked.has(key))marked.delete(key);else marked.add(key);
   const active=marked.has(key),label=active?'Remove from favorites':'Add to favorites';button.setAttribute('aria-pressed',String(active));button.setAttribute('aria-label',label);
   const tooltip=button.parentElement?.querySelector('.mb-info-star-tooltip');if(tooltip)tooltip.textContent=label;
  }
  const panel=event.target.closest?.('#mb-board-info');
  if(panel&&event.target.closest?.('[data-mb-inline-cancel]'))resetInline(panel);
  if(panel&&event.target.closest?.('[data-mb-inline-save]'))void saveInline(panel);

  const openButton=event.target.closest?.('[data-mb-open-notifications]');
  if(openButton){
   const key=openButton.dataset.mbOpenNotifications||'';
   const modal=doc.querySelector(`[data-mb-notification-modal="${CSS.escape(key)}"]`);
   if(modal){
    doc.getElementById('mb-board-info')?.hidePopover();
    modal.hidden=false;
    modal.dataset.initialValue=getNotificationPref(key);
    const selected=modal.querySelector(`input[type=radio][value="${modal.dataset.initialValue}"]`);
    if(selected)selected.checked=true;
    const saveBtn=modal.querySelector('[data-mb-save-notifications]'); if(saveBtn) saveBtn.disabled=true;
   }
  }
  if(event.target.closest?.('[data-mb-close-notifications]')){
   const modal=event.target.closest('.mb-board-notifications');
   if(modal) modal.hidden=true;
  }
  const saveButton=event.target.closest?.('[data-mb-save-notifications]');
  if(saveButton){
   const key=saveButton.dataset.mbSaveNotifications||'';
   const modal=saveButton.closest('.mb-board-notifications');
   const choice=modal?.querySelector('input[type=radio]:checked')?.value || 'receive_all';
   notificationPrefs.set(key,choice);
   const trigger=doc.querySelector(`[data-mb-open-notifications="${CSS.escape(key)}"]`);
   const label=trigger?.querySelector('.mb-info-notification-label');
   const iconWrap=trigger?.querySelector('.mb-info-notification-icon');
   if(trigger) trigger.dataset.mbNotificationPref=choice;
   if(label) label.textContent=notificationLabel(choice);
   if(iconWrap) iconWrap.innerHTML=icon(notificationIcon(choice),16);
   if(modal) modal.hidden=true;
   doc.dispatchEvent(new doc.defaultView.Event('mb-board-notification-pref-changed'));
  }
 },true);
 // Reposition after the focused textarea expands or collapses.
 for(const type of ['focusin','focusout'])doc.addEventListener(type,event=>{
  if(event.target.matches?.('[data-mb-inline-description]'))doc.defaultView?.requestAnimationFrame(position);
 },true);
 doc.addEventListener('input',event=>{
  if(event.target.matches?.('.mb-info-inline-input')){const panel=event.target.closest('#mb-board-info');updateInline(panel);const status=panel.querySelector('.mb-info-inline-status');if(status)status.hidden=true;position();}
 },true);
 doc.addEventListener('keydown',event=>{
  if(!event.target.matches?.('.mb-info-inline-input'))return;
  const panel=event.target.closest('#mb-board-info');
  if(event.key==='Enter'&&(event.target.matches('[data-mb-inline-name]')||event.ctrlKey||event.metaKey)){event.preventDefault();void saveInline(panel);}
  if(event.key==='Escape'){event.preventDefault();event.stopPropagation();resetInline(panel);event.target.blur();}
 },true);
 doc.addEventListener('change',event=>{
  const radio=event.target.closest?.('.mb-board-notifications input[type=radio]');
  if(!radio)return;
  const modal=radio.closest('.mb-board-notifications');
  const saveBtn=modal?.querySelector('[data-mb-save-notifications]');
  if(saveBtn) saveBtn.disabled=(modal?.dataset.initialValue||'receive_all')===radio.value;
 },true);
 doc.defaultView?.addEventListener('keydown',event=>{
  if(event.key!=='Escape')return;
  doc.querySelectorAll('.mb-board-notifications:not([hidden])').forEach(el=>{el.hidden=true;});
 });
 doc.defaultView?.addEventListener('resize',position);
 doc.addEventListener('scroll',position,true);
}
installBoardTitleInfo();
