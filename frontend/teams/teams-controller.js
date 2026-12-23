import {TeamsClient,withDepartmentReferences,OJT_UNAVAILABLE} from './teams-client.js';
import {renderTeamsConsole} from './teams-ui.js?v=admin02-local-config-01';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const scopeKey=ctx=>ctx?.user_id&&ctx?.workspace_id?ctx.user_id+'|'+ctx.workspace_id:'';
const sameSnapshot=(a,b)=>a===b||JSON.stringify(a)===JSON.stringify(b);
const transientRead=error=>[0,408,429].includes(Number(error?.status))||Number(error?.status)>=500||
 ['NETWORK_UNAVAILABLE','REQUEST_TIMEOUT','REQUEST_ABORTED'].includes(error?.code);
const scrollRegions=['.teams-sidebar','.teams-detail','.teams-detail-content','.teams-table-wrap','.teams-add-results'];
function focusKey(el){
 if(!el)return '';
 if(el.id)return '#'+CSS.escape(el.id);
 if(el.dataset?.action){
  let selector='[data-action="'+CSS.escape(el.dataset.action)+'"]';
  for(const key of ['userId','teamId','tab','contentId','internId']){
   if(el.dataset[key]!==undefined)selector+='[data-'+key.replace(/[A-Z]/g,c=>'-'+c.toLowerCase())+'="'+CSS.escape(el.dataset[key])+'"]';
  }
  return selector;
 }
 return '';
}
function captureView(host){
 const focused=host.contains(document.activeElement)?document.activeElement:null;
 return {focused,key:focusKey(focused),start:focused?.selectionStart,end:focused?.selectionEnd,
  scroll:scrollRegions.map(selector=>{const node=host.querySelector(selector);return [selector,node?.scrollTop||0,node?.scrollLeft||0];})};
}
function restoreView(host,view){
 for(const [selector,top,left] of view.scroll){
  const node=host.querySelector(selector);if(node){node.scrollTop=top;node.scrollLeft=left;}
 }
 if(!view.focused||view.focused.isConnected)return;
 const target=(view.key&&host.querySelector(view.key))||host.querySelector('#teams-add-user-search,#teams-user-search')||host.querySelector('.teams-nav-row[aria-current="true"]');
 if(target&&!target.disabled){target.focus({preventScroll:true});
  if(typeof target.setSelectionRange==='function'&&Number.isInteger(view.start)&&Number.isInteger(view.end))
   target.setSelectionRange(view.start,view.end);
 }
}
const field=(label,name,value='',type='text')=>'<label class="teams-dialog-field">'+esc(label)+
 '<input name="'+esc(name)+'" type="'+esc(type)+'" value="'+esc(value)+'" autocomplete="off" required></label>';
const choice=(label,name,options,selected='')=>'<label class="teams-dialog-field">'+esc(label)+'<select name="'+esc(name)+'">'+
 options.map(([v,k])=>'<option value="'+esc(v)+'"'+(v===selected?' selected':'')+'>'+esc(k)+'</option>').join('')+'</select></label>';
function verifiesOrganizationalChange(snapshot,action,args,receipt){
 const team=snapshot.teams.find(t=>t.id===receipt.teamId);
 const memberOf=id=>snapshot.members.some(m=>m.teamId===id&&m.userId===args.userId);
 switch(action){
 case 'create':
 case 'rename':return team?.name===args.name?.trim();
 case 'delete':return !team;
 case 'add_member':return !!team&&memberOf(args.teamId);
 case 'remove_member':return !!team&&!memberOf(args.teamId);
 case 'move_member':return !!team&&!memberOf(args.teamId)&&memberOf(args.destinationTeamId);
 case 'add_other_team':return !!team&&memberOf(args.teamId)&&memberOf(args.destinationTeamId);
 default:return false;
 }
}
const OJT_ACTIONS=new Set(['ojt_add','add_ojt','remove_ojt','add_all_ojt']);
function verifiesOjtChange(snapshot,action,args){
 const ojt=snapshot.ojt;if(!ojt?.available)return false;
 const inTeam=id=>ojt.members.some(m=>m.teamId===args.teamId&&m.internId===id);
 if(action==='add_ojt')return inTeam(args.internId);
 if(action==='remove_ojt')return !inTeam(args.internId);
 if(action==='add_all_ojt')return ojt.identities.every(i=>inTeam(i.internId));
 return false;
}
/** Teams follows the CRM-wide light/dark theme (html[data-aps-monday-theme]). */
const appTheme=()=>typeof document==='undefined'||!document.documentElement?'dark':
 document.documentElement.dataset.apsMondayTheme==='dark'?'dark':'light';
export class TeamsController {
 constructor({api,auth,getContext,getBoards,loadDepartmentReferences,assignDepartment,onClose,onToast}){
  this.api=api;this.auth=auth;this.getContext=getContext;this.getBoards=getBoards;
  this.onClose=onClose;this.onToast=onToast;this.client=new TeamsClient(api);
  this.loadDepartmentReferences=loadDepartmentReferences;this.assignDepartment=assignDepartment;
  this.host=null;this.seq=0;this.busy=false;this.loading=true;this.error='';
  this.readPending=null;this.refreshError='';this.operationStatus='';this.mountedScope='';
  this.lastMarkup=null;this.lastModal=null;this.lastViewState=null;this.modalOrigin='';
  this.snapshot=null;this.selectedTeamId=null;this.directoryView=true;this.memberFilter='all';this.memberSort='default';this.teamSearch='';this.teamFilter='all';this.filterOpen=false;
  this.tab='users';this.userSearch='';this.contentSearch='';this.systemAdminsOnly=false;
  this.addUsersOpen=false;this.addUsersSearch='';this.theme=appTheme();this.modal=null;this.themeObserver=null;
  this.onClick=this.onClick.bind(this);this.onPointerDown=this.onPointerDown.bind(this);this.onInput=this.onInput.bind(this);
  this.onChange=this.onChange.bind(this);this.onKey=this.onKey.bind(this);
  this.globalBound=false;
 }
 mount(host){
  // Preserve APSYNTRA's single initial stylesheet and startup module budget.
  // Load the Teams-only CSS on first authorized visit, not on every page.
  if(host&&!document.head.querySelector('link[data-apsyntra-teams-css]')){
   const sheet=document.createElement('link');
   sheet.rel='stylesheet';
   sheet.href='./frontend/teams/teams.css?v=cp-crm-teams-07-theme-admin02';
   sheet.dataset.apsyntraTeamsCss='true';
   document.head.append(sheet);
  }
  const identity=scopeKey(this.getContext());
  if(this.mountedScope&&this.mountedScope!==identity)this.unmount();
  this.mountedScope=identity;
  if(this.host!==host){
   this.lastMarkup=null;this.lastModal=null;this.lastViewState=null;
   this.host?.removeEventListener('click',this.onClick,true);this.host?.removeEventListener('pointerdown',this.onPointerDown,true);
   this.host?.removeEventListener('input',this.onInput,true);
   this.host?.removeEventListener('change',this.onChange,true);
   this.host=host;
   host?.addEventListener('click',this.onClick,true);host?.addEventListener('pointerdown',this.onPointerDown,true);
   host?.addEventListener('input',this.onInput,true);
   host?.addEventListener('change',this.onChange,true);
  }
  if(host)this.bindGlobal();
  this.render();
 }
 unmount(){
  this.seq++;this.host?.removeEventListener('click',this.onClick,true);this.host?.removeEventListener('pointerdown',this.onPointerDown,true);
  this.host?.removeEventListener('input',this.onInput,true);
  this.host?.removeEventListener('change',this.onChange,true);
  document.removeEventListener('keydown',this.onKey,true);
  this.themeObserver?.disconnect();this.themeObserver=null;
  this.globalBound=false;this.host=null;this.modal=null;this.pending=null;this.snapshot=null;
  this.busy=false;this.loading=true;this.readPending=null;this.mountedScope='';
  this.lastMarkup=null;this.lastModal=null;this.lastViewState=null;this.modalOrigin='';this.error='';this.refreshError='';this.operationStatus='';
  this.selectedTeamId=null;this.directoryView=true;this.addUsersOpen=false;this.addUsersSearch='';
  this.memberFilter='all';this.memberSort='default';this.teamSearch='';this.userSearch='';this.contentSearch='';this.tab='users';
 }
 current(){
  const ctx=this.getContext();return !!ctx&&this.auth.isSignedIn&&
   ctx.user_id===this.auth.userId&&uuid.test(ctx.user_id)&&uuid.test(ctx.workspace_id);
 }
 async readSnapshot(ctx){
  let snapshot=await this.readOrganizational(ctx);
  if(snapshot.mode!=='organizational')return snapshot;
  // OJT interns share one login; their identities come from the TimeTracker roster.
  // Both reads must describe the same revision; otherwise re-read once.
  for(let attempt=0;attempt<2;attempt++){
   let ojt=null;
   try{ojt=await this.client.ojtSnapshot({workspaceId:ctx.workspace_id,actorId:ctx.user_id,
    revision:snapshot.revision,teamIds:new Set(snapshot.teams.map(t=>t.id))});}
   catch{ojt=OJT_UNAVAILABLE;}
   if(ojt)return Object.freeze({...snapshot,ojt});
   if(attempt===0)snapshot=await this.readOrganizational(ctx);
  }
  return Object.freeze({...snapshot,ojt:OJT_UNAVAILABLE});
 }
 async readOrganizational(ctx){
  const snapshot=await this.client.snapshot({workspaceId:ctx.workspace_id,actorId:ctx.user_id});
  if(snapshot.mode!=='organizational'||!this.loadDepartmentReferences)return snapshot;
  // A missing or denied reference cannot hide native teams or invent department assignments.
  try{return withDepartmentReferences(snapshot,await this.loadDepartmentReferences());}
  catch{return snapshot;}
 }
 hasPendingEdit(){return this.busy||!!this.modal;}
 operationCurrent(seq,ctx){
  return seq===this.seq&&this.current()&&scopeKey(this.getContext())===scopeKey(ctx);
 }
 adoptSnapshot(snapshot){
  if(!sameSnapshot(this.snapshot,snapshot))this.snapshot=snapshot;
  if(snapshot.status!=='VERIFIED_TEAMS')this.clearDialogState();
  if(this.selectedTeamId&&snapshot.status==='VERIFIED_TEAMS'&&!snapshot.teams.some(t=>t.id===this.selectedTeamId)){
   this.selectedTeamId=null;this.directoryView=true;this.addUsersOpen=false;this.addUsersSearch='';
  }
 }
 load({background=false}={}){
  if(this.busy||(background&&this.modal))return Promise.resolve(false);
  const ctx=this.getContext(),identity=scopeKey(ctx);
  if(this.readPending?.identity===identity)return this.readPending.promise;
  const seq=++this.seq;
  const retained=this.snapshot?.status==='VERIFIED_TEAMS'&&this.current()&&
   this.snapshot.actorId===ctx?.user_id&&this.snapshot.workspaceId===ctx?.workspace_id;
  if(!retained){this.snapshot=null;this.loading=true;this.error='';this.render();}
  const pending={identity,promise:null};
  this.readPending=pending;
  pending.promise=this.refreshSnapshot({seq,ctx,retained,background}).finally(()=>{
   if(this.readPending===pending)this.readPending=null;
  });
  return pending.promise;
 }
 async refreshSnapshot({seq,ctx,retained,background}){
  try{
   if(!this.current())throw Error('Teams requires an active verified session.');
   const verified=await this.auth.getVerifiedUser();
   if(!this.operationCurrent(seq,ctx))return false;
   const current=await this.api.context();
   if(!this.operationCurrent(seq,ctx))return false;
   if(verified?.id!==ctx.user_id||current.user_id!==ctx.user_id||
    current.workspace_id!==ctx.workspace_id)throw Error('Teams signed context changed.');
   const snapshot=await this.readSnapshot(ctx);
   if(!this.operationCurrent(seq,ctx))return false;
   // A valid read that started before the user opened a form must not
   // silently advance the revision underlying that unsaved intent.
   if(background&&this.modal&&snapshot.status==='VERIFIED_TEAMS')return false;
   if(retained&&snapshot.status==='VERIFIED_TEAMS'&&snapshot.mode===this.snapshot?.mode&&
      snapshot.revision<this.snapshot.revision){
    this.refreshError='Refresh returned older data — showing last verified data.';
    return false;
   }
   this.refreshError='';this.error='';
   if(snapshot.status==='UNAVAILABLE')this.error=
    'The signed Teams endpoints are unavailable. Retry to verify the service.';
   this.adoptSnapshot(snapshot);
   return snapshot.status==='VERIFIED_TEAMS';
  }catch(error){
   if(!this.operationCurrent(seq,ctx))return false;
   // Only a confirmed transient transport failure may retain same-scope data.
   // Denial, invalid scope or invalid signed response still clears the view.
   if(retained&&transientRead(error)){
    this.refreshError='Refresh delayed — showing last verified data.';
   }else{
    this.snapshot=null;this.refreshError='';this.clearDialogState();
    this.error='Unable to load the verified Teams console. '+String(error?.message||'Please retry.');
   }
   return false;
  }finally{
   if(seq===this.seq){this.loading=false;this.render();}
  }
 }
 render(){
  const host=this.host;if(!host)return;
  const ctx=this.getContext();
  const signed=this.snapshot?.status==='VERIFIED_TEAMS'&&this.current()&&
   this.snapshot.actorId===ctx?.user_id&&this.snapshot.workspaceId===ctx?.workspace_id;
  // Never render a retained snapshot belonging to a previous signed workspace.
  const snapshot=signed?this.snapshot:null;
  const state={
   snapshot,loading:this.loading,error:this.error,selectedTeamId:this.selectedTeamId,directoryView:this.directoryView,
   teamSearch:this.teamSearch,teamFilter:this.teamFilter,filterOpen:this.filterOpen,tab:this.tab,userSearch:this.userSearch,
   memberFilter:this.memberFilter,memberSort:this.memberSort,contentSearch:this.contentSearch,systemAdminsOnly:this.systemAdminsOnly,
   addUsersOpen:this.addUsersOpen,addUsersSearch:this.addUsersSearch,theme:this.theme
  };
  const modal=signed?this.modal||'':'';
  const values=Object.values(state);
  const live=host.querySelector('.teams-dialog');
  const stateChanged=!live||!this.lastViewState||values.some((value,index)=>value!==this.lastViewState[index]);
  const markup=stateChanged?renderTeamsConsole(state):this.lastMarkup;
  const contentChanged=!live||markup!==this.lastMarkup;
  const modalChanged=modal!==this.lastModal;
  const view=contentChanged||modalChanged?captureView(host):null;
  if(contentChanged){
   if(!live||!this.lastMarkup){
    host.innerHTML=markup;
    this.lastModal=null;
   }else{
    // Compare generated regions, not enhanced/live DOM. Unchanged sections
    // retain their exact nodes, focus, scroll, and open menus.
    const previous=document.createElement('template'),next=document.createElement('template');
    previous.innerHTML=this.lastMarkup;next.innerHTML=markup;
    for(const selector of ['.teams-modal-head','.teams-sidebar','.teams-detail']){
     const before=previous.content.querySelector(selector),after=next.content.querySelector(selector);
     if(before?.outerHTML!==after?.outerHTML&&after)live.querySelector(selector)?.replaceWith(after);
    }
    if(live.dataset.teamsTheme!==this.theme)live.dataset.teamsTheme=this.theme;
   }
   this.lastMarkup=markup;
  }
  this.lastViewState=values;
  if(modal!==this.lastModal){
   host.querySelector('[data-teams-subdialog]')?.remove();
   if(modal)host.insertAdjacentHTML('beforeend',modal);
   this.lastModal=modal;
  }
  const sub=host.querySelector('[data-teams-subdialog]');
  if(sub&&sub.dataset.teamsTheme!==this.theme)sub.dataset.teamsTheme=this.theme;
  const dialog=host.querySelector('.teams-dialog');
  const busy=this.busy?'true':'false';
  if(dialog?.getAttribute('aria-busy')!==busy)dialog?.setAttribute('aria-busy',busy);
  const status=dialog?.querySelector('.teams-operation-status'),message=this.operationStatus||this.refreshError;
  if(status&&status.textContent!==message)status.textContent=message;
  if(view)restoreView(host,view);
 }
 clearDialogState(){this.modal=null;this.pending=null;this.modalOrigin='';}
 restoreModalOrigin(){
  if(this.modalOrigin&&this.host&&!this.host.contains(document.activeElement))
   (this.host.querySelector(this.modalOrigin)||this.host.querySelector('#teams-add-user-search,#teams-user-search'))?.focus({preventScroll:true});
  this.modalOrigin='';
 }
 beginMutation(){
  const seq=++this.seq;this.readPending=null;
  this.busy=true;this.loading=false;this.modal=null;this.pending=null;
  this.refreshError='';this.operationStatus='Saving change…';this.render();this.restoreModalOrigin();
  return seq;
 }
 async recoverMutation(seq,ctx){
  if(!this.operationCurrent(seq,ctx))return;
  this.busy=false;this.operationStatus='';
  await this.load();
 }
 finishMutation(seq,ctx){
  if(!this.operationCurrent(seq,ctx))return;
  this.busy=false;this.operationStatus='';this.render();
 }
 scope(){
  const s=this.snapshot,ctx=this.getContext();
  if(!this.current()||s?.status!=='VERIFIED_TEAMS'||s.actorId!==ctx.user_id||
   s.workspaceId!==ctx.workspace_id)throw Error('Signed Teams permissions are unavailable.');
  return {s,ctx,team:s.teams.find(t=>t.id===this.selectedTeamId)};
 }
 async mutate(action,args={}){
  if(this.busy)throw Error('Another Teams change is in progress.');
  const {s,ctx}=this.scope();
  const seq=this.beginMutation();
  try{
   const identity=await this.auth.getVerifiedUser();
   if(!this.operationCurrent(seq,ctx))return;
   const current=await this.api.context();
   if(!this.operationCurrent(seq,ctx))return;
   if(identity?.id!==ctx.user_id||current.user_id!==ctx.user_id||
      current.workspace_id!==ctx.workspace_id)throw Error('Signed Teams identity changed.');
   const latest=await this.client.snapshot({workspaceId:ctx.workspace_id,actorId:ctx.user_id});
   if(!this.operationCurrent(seq,ctx))return;
   if(latest.status!=='VERIFIED_TEAMS'||latest.mode!==s.mode||latest.revision!==s.revision)
    throw Error('Team membership changed in another session. Refresh before retrying.');
   if(OJT_ACTIONS.has(action)&&s.mode!=='organizational')throw Error('OJT interns are only available in organizational Teams.');
   if(action==='ojt_add'){action=args.internId==='__all__'?'add_all_ojt':'add_ojt';if(action==='add_all_ojt')args={...args,internId:null};}
   const receipt=OJT_ACTIONS.has(action)?
    await this.client.ojtChange({workspaceId:ctx.workspace_id,actorId:ctx.user_id,action,
     teamId:args.teamId,internId:args.internId??null,expectedRevision:s.revision}):
    await this.client.change({workspaceId:ctx.workspace_id,actorId:ctx.user_id,
    action,expectedRevision:s.revision,mode:s.mode,...args});
   if(!this.operationCurrent(seq,ctx))return;
   const after=await this.readSnapshot(ctx);
   if(!this.operationCurrent(seq,ctx))return;
   if(after.status!=='VERIFIED_TEAMS'||after.mode!==s.mode||after.revision!==receipt.revision)
    throw Error('Team write acknowledgement was not confirmed by a new signed readback.');
   if(OJT_ACTIONS.has(action)?!verifiesOjtChange(after,action,args):
    (s.mode==='organizational'&&!verifiesOrganizationalChange(after,action,args,receipt)))
    throw Error('Organizational Teams change was not confirmed by persisted records.');
   this.adoptSnapshot(after);
   if(action==='create'&&receipt.teamId){this.selectedTeamId=receipt.teamId;this.directoryView=false;}
   if(action==='delete'&&this.selectedTeamId===args.teamId){this.selectedTeamId=null;this.directoryView=true;}
   this.onToast?.('Team change verified and audited.');
  }catch(error){
   if(!this.operationCurrent(seq,ctx))return;
   await this.recoverMutation(seq,ctx);
   throw error;
  }finally{this.finishMutation(seq,ctx);}
 }
 async changeDepartment({userId,department}={}){
  if(this.busy)throw Error('Another Teams change is in progress.');
  const {s,ctx}=this.scope();
  if(s.mode!=='organizational'||!this.assignDepartment)throw Error('Department editor unavailable.');
  const seq=this.beginMutation();
  try{
   const identity=await this.auth.getVerifiedUser();
   if(!this.operationCurrent(seq,ctx))return;
   const current=await this.api.context();
   if(!this.operationCurrent(seq,ctx))return;
   if(identity?.id!==ctx.user_id||current.user_id!==ctx.user_id||current.workspace_id!==ctx.workspace_id)
    throw Error('Signed Teams identity changed.');
   const before=await this.readSnapshot(ctx);
   if(!this.operationCurrent(seq,ctx))return;
   if(before.mode!=='organizational'||
    !before.directory.some(p=>p.userId===userId&&p.canAssignDepartment)||!before.departmentNames?.includes(department))
    throw Error('Select an eligible workspace employee and current department.');
   await this.assignDepartment({boardId:before.departmentBoardId,userId,department});
   if(!this.operationCurrent(seq,ctx))return;
   const after=await this.readSnapshot(ctx);
   if(!this.operationCurrent(seq,ctx))return;
   if(after.mode!=='organizational'||
    after.directory.find(p=>p.userId===userId)?.department!==department)
    throw Error('Department assignment could not be confirmed by signed readback.');
   this.adoptSnapshot(after);this.onToast?.('Department assignment verified.');
  }catch(error){
   if(!this.operationCurrent(seq,ctx))return;
   await this.recoverMutation(seq,ctx);throw error;
  }finally{this.finishMutation(seq,ctx);}
 }
 ask(title,message,action,args={},fields='',submit='Confirm',danger=false){
  this.modalOrigin=focusKey(this.host?.contains(document.activeElement)?document.activeElement:null);
  this.modal='<div class="teams-subdialog-backdrop" data-teams-subdialog data-teams-theme="'+esc(this.theme)+'">'+
   '<form class="teams-subdialog" data-teams-confirm><h3>'+esc(title)+'</h3><p>'+esc(message)+'</p>'+
   fields+'<div class="teams-dialog-buttons"><button type="button" data-teams-cancel>Cancel</button>'+
   '<button type="submit" class="'+(danger?'danger':'')+'">'+esc(submit)+'</button></div></form></div>';
  this.pending={action,args};this.render();
  this.host.querySelector('.teams-subdialog input,.teams-subdialog select,.teams-subdialog button')?.focus();
 }
 closeDialog(){
  this.modal=null;this.pending=null;this.render();this.restoreModalOrigin();
 }
 onKey(event){
  if(!this.host)return;
  const tab=event.target?.closest?.('.teams-tabs [role="tab"]');
  if(tab&&this.host.contains(tab)&&['ArrowRight','ArrowLeft','Home','End'].includes(event.key)){
   event.preventDefault();
   const tabs=[...tab.parentElement.querySelectorAll('[role="tab"]')];
   const index=event.key==='Home'?0:event.key==='End'?tabs.length-1:
    (tabs.indexOf(tab)+(event.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;
   tabs[index].focus();tabs[index].click();return;
  }
  if(event.key==='Escape'){
   event.preventDefault();event.stopImmediatePropagation();
   if(this.modal)this.closeDialog();else this.onClose?.();
   return;
  }
  if(event.key!=='Tab')return;
  const panel=this.modal?this.host.querySelector('.teams-subdialog'):
   this.host.querySelector('.teams-dialog');
  if(!panel)return;
  const eligible=[...panel.querySelectorAll(
   'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),summary,[tabindex]:not([tabindex="-1"])'
  )].filter(el=>el.tabIndex>=0&&el.getClientRects().length>0&&!el.closest('[hidden]'));
  if(!eligible.length){event.preventDefault();panel.focus();return;}
  const first=eligible[0],last=eligible[eligible.length-1];
  if(event.shiftKey&&(document.activeElement===first||!panel.contains(document.activeElement))){
   event.preventDefault();last.focus();
  }else if(!event.shiftKey&&(document.activeElement===last||!panel.contains(document.activeElement))){
   event.preventDefault();first.focus();
  }
 }
 onInput(event){
  if(!this.host?.contains(event.target))return;
  const names={'teams-search':'teamSearch','teams-user-search':'userSearch',
   'teams-content-search':'contentSearch','teams-add-user-search':'addUsersSearch'};
  const key=names[event.target.id];if(!key)return;
  event.stopImmediatePropagation();
  const pos=event.target.selectionStart;
  this[key]=String(event.target.value).slice(0,120);
  this.render();
  const target=this.host.querySelector('#'+event.target.id);
  target?.focus({preventScroll:true});
  if(target&&pos!==null)target.setSelectionRange(pos,pos);
 }
 onChange(event){
  if(!this.host?.contains(event.target))return;
  if(event.target.id==='teams-member-filter'||event.target.id==='teams-sort'){
   event.stopImmediatePropagation();
   if(event.target.id==='teams-member-filter')this.memberFilter=event.target.value;
   else this.memberSort=event.target.value;
   this.render();
   this.host.querySelector('.teams-table-wrap')?.scrollTo(0,0);
   return;
  }
  if(event.target.id==='teams-filter-select'){
   event.stopImmediatePropagation();this.teamFilter=['has-admins','without-admins'].includes(event.target.value)?event.target.value:'all';this.filterOpen=false;
   this.render();
  }else if(event.target.id==='teams-admins-only'){
   event.stopImmediatePropagation();this.systemAdminsOnly=event.target.checked===true;this.render();
  }
 }
 onPointerDown(event){
  if(event.button!==0||event.isPrimary===false)return;
  const action=event.target?.closest?.('.teams-subdialog .teams-dialog-buttons > button:not([disabled])');
  // On blur the CRM field enhancer can expand the form and move the button
  // before pointerup. Preserve focus through press, not the eventual click.
  if(action&&this.host?.contains(action))event.preventDefault();
 }
 async onClick(event){
  if(!this.host?.contains(event.target))return;
  const summary=event.target.closest('.teams-menu > summary');
  if(summary)return;
  if(event.target.matches('[data-teams-backdrop]')){
   event.preventDefault();event.stopImmediatePropagation();
   if(!this.modal&&!this.addUsersOpen)this.onClose?.();
   return;
  }
  const cancel=event.target.closest('[data-teams-cancel]');
  if(cancel){event.preventDefault();event.stopImmediatePropagation();this.closeDialog();return;}
  const button=event.target.closest('[data-action^="teams-"]');
  if(!button)return;
  // Let the shared theme toggle (data-aps-monday-theme-toggle) receive this click.
  if(button.dataset.action==='teams-theme'){this.toggleAppTheme();return;}
  event.preventDefault();event.stopImmediatePropagation();
  const action=button.dataset.action;
  try{await this.act(action,button);}catch(error){
   this.onToast?.(String(error?.message||error),true);
  }
 }
 async act(action,button){
  if(action==='teams-close')return this.onClose?.();
  if(action==='teams-retry')return this.load();
  if(action==='teams-theme'){this.toggleAppTheme();return;}
  if(action==='teams-reset'){
   this.memberFilter='all';this.userSearch='';this.systemAdminsOnly=false;
   this.render();this.host.querySelector('#teams-user-search')?.focus();return;
  }
  if(action==='teams-directory'||action==='teams-select')this.memberFilter='all';
  if(action==='teams-directory'){this.selectedTeamId=null;this.directoryView=true;
   this.addUsersOpen=false;this.tab='users';this.userSearch='';this.render();return;}
  if(action==='teams-select'){this.selectedTeamId=button.dataset.teamId||null;this.directoryView=false;
   this.addUsersOpen=false;this.tab='users';this.userSearch='';this.render();return;}
  if(action==='teams-tab'){this.tab=button.dataset.tab==='content'&&this.snapshot?.mode!=='organizational'?'content':'users';
   this.addUsersOpen=false;this.render();return;}
  if(action==='teams-filter'){if(this.snapshot?.mode==='organizational')return;this.filterOpen=!this.filterOpen;this.render();if(this.filterOpen)this.host.querySelector('#teams-filter-select')?.focus();return;}
  if(this.busy)throw Error('A Teams change is being verified. Please wait.');
  const {s,team}=this.scope();
  const userId=button.dataset.userId;
  const member=s.members.find(m=>m.userId===userId&&m.teamId===team?.id);
  const org=s.mode==='organizational',sys=s.canManageSystemAdmins===true,manage=team?.canManage===true;
  if(action==='teams-directory-add'&&org){
   const person=s.directory.find(p=>p.userId===userId);
   if(!person)return;
   const targets=s.teams.filter(t=>t.canManage&&!s.members.some(m=>m.userId===userId&&m.teamId===t.id));
   if(!targets.length)throw Error('Create a team or choose another team first.');
   return this.ask('Add to team',person.name+' will be assigned to the selected organizational team.','add_member',
    {userId},choice('Team','teamId',targets.map(t=>[t.id,t.name])),'Add to team');
  }
  const internId=button.dataset.internId;
  const ojt=org&&s.ojt?.available?s.ojt:null;
  const intern=ojt?.identities.find(i=>i.internId===internId);
  if(action==='teams-ojt-add'&&ojt&&manage){
   const missing=ojt.identities.filter(i=>!ojt.members.some(m=>m.teamId===team.id&&m.internId===i.internId));
   if(!missing.length)throw Error('Every active OJT intern is already in this team.');
   return this.ask('Add OJT interns','Interns sign in with the shared OJT login. Adding them here is organizational only and grants no access.',
    'ojt_add',{teamId:team.id},choice('Intern','internId',[...(missing.length>1?[['__all__','All active interns not in this team ('+missing.length+')']]:[]),
     ...missing.map(i=>[i.internId,i.name])]),'Add to team');
  }
  if(action==='teams-ojt-directory-add'&&intern){
   const targets=s.teams.filter(t=>t.canManage&&!ojt.members.some(m=>m.teamId===t.id&&m.internId===intern.internId));
   if(!targets.length)throw Error('Create a team or choose another team first.');
   return this.ask('Add to team',intern.name+' (OJT intern, shared login) will be assigned to the selected organizational team.',
    'add_ojt',{internId:intern.internId},choice('Team','teamId',targets.map(t=>[t.id,t.name])),'Add to team');
  }
  if(action==='teams-ojt-remove'&&intern&&manage&&ojt.members.some(m=>m.teamId===team.id&&m.internId===intern.internId))
   return this.ask('Remove OJT intern',intern.name+' will be removed from '+team.name+'. Their TimeTracker roster entry and attendance are unchanged.',
    'remove_ojt',{teamId:team.id,internId:intern.internId},'','Remove intern',true);
  if(action==='teams-department-edit'&&org){
   const person=s.directory.find(p=>p.userId===userId);
   if(!person?.canAssignDepartment||!this.assignDepartment)throw Error('Existing department editor is unavailable for this user.');
   return this.ask('Assign department',person.name+' — Department changes affect new clock-ins; historical records and team memberships are unchanged.',
    'assign_department',{userId},choice('Department','department',[['','Select a department'],...s.departmentNames.map(n=>[n,n])],person.department||''),'Save department');
  }
  if(action==='teams-view-profile'){
   const person=s.directory.find(u=>u.userId===userId);
   if(!person)return;
   const memberships=new Set(s.members.filter(item=>item.userId===userId).map(item=>item.teamId));
   const teams=s.teams.filter(item=>memberships.has(item.id)).map(item=>item.name);
   const department=person.department||(s.departmentReferenceReady?'Unassigned':'Unavailable');
   const profile='<dl class="teams-profile">'+
    (org?'<dt>Department</dt><dd>'+esc(department)+'</dd>':'')+
    '<dt>Teams</dt><dd>'+esc(teams.join(', ')||'Not in a team')+'</dd></dl>';
   this.ask('User profile',person.name+' · '+person.email,'none',{},profile,'Done');
   return;
  }
  if(action==='teams-create'&&(org?s.canCreateTeams===true:sys))
   return this.ask('New team','Create a team in this workspace.','create',{},field('Team name','name'),'Create');
  if(action==='teams-rename'&&manage)
   return this.ask('Rename team','Rename '+team.name+'.','rename',{teamId:team.id},
    field('Team name','name',team.name),'Save');
  if(action==='teams-duplicate'&&manage&&!org)
   return this.ask('Duplicate team','Create an empty duplicate without copying users or privileges?',
    'duplicate',{teamId:team.id},'','Duplicate');
  if(action==='teams-delete'&&manage&&!team.isSystem)
   return this.ask('Delete team','Deleting '+team.name+(org?' removes its organizational memberships only.':' removes all assigned memberships and content access.'),
    'delete',{teamId:team.id},'','Delete team',true);
  if((action==='teams-change-avatar'||action==='teams-change-cover')&&manage&&!org){
   const avatar=action==='teams-change-avatar';
   return this.ask('Change '+(avatar?'avatar':'cover'),'Use a verified HTTPS image URL from an approved host.',
    avatar?'set_avatar':'set_cover',{teamId:team.id},
    field('HTTPS image URL','assetUrl',avatar?team.avatarUrl||'':team.coverUrl||'','url'),'Save image');
  }
  if(action==='teams-add-users'&&manage){
   this.addUsersOpen=!this.addUsersOpen;this.render();
   this.host.querySelector('#teams-add-user-search')?.focus();return;
  }
  if(action==='teams-member-add'&&manage&&s.directory.some(p=>p.userId===userId))
   return this.mutate('add_member',{teamId:team.id,userId});
  if(action==='teams-assign-content'&&manage&&!org){
   const boards=(this.getBoards()||[]).filter(b=>uuid.test(b.id||'')&&
    !s.content.some(c=>c.teamId===team.id&&c.contentType==='board'&&c.contentId===b.id));
   if(!boards.length)throw Error('No additional accessible boards are available.');
   return this.ask('Assign content','Give this team Viewer or Editor access to a board.',
    'assign_content',{teamId:team.id,contentType:'board'},
    choice('Board','contentId',boards.map(b=>[b.id,b.name]))+
    choice('Access level','accessLevel',[['viewer','Viewer'],['editor','Editor']]),'Assign');
  }
  if(action==='teams-content-remove'&&manage&&!org)
   return this.ask('Remove content','Remove this team permission?',
    'remove_content',{teamId:team.id,contentType:button.dataset.contentType,
     contentId:button.dataset.contentId},'','Remove',true);
  if(!member)return;
  if(action==='teams-owner-add'&&manage&&!org&&!member.isOwner)
   return this.mutate('make_owner',{teamId:team.id,userId});
  if(action==='teams-owner-remove'&&manage&&!org&&member.isOwner&&team.ownerCount>1)
   return this.ask('Remove team owner','Remove the team-owner crown from '+member.name+'?',
    'remove_owner',{teamId:team.id,userId},'','Remove owner',true);
  if(action==='teams-member-remove'&&manage)
   return this.ask('Remove team member',member.name+(org?' will be removed from this organizational team.':' may lose inherited content access.'),
    'remove_member',{teamId:team.id,userId},'','Remove member',true);
  if((action==='teams-member-copy'||action==='teams-member-move')&&manage){
   const targets=s.teams.filter(t=>t.id!==team.id&&t.canManage);
   if(!targets.length)throw Error('No other manageable team is available.');
   return this.ask('Choose destination team','A person can belong to multiple teams.',
    action==='teams-member-copy'?'add_other_team':'move_member',
    {teamId:team.id,userId},
    choice('Destination team','destinationTeamId',targets.map(t=>[t.id,t.name])),
    action==='teams-member-copy'?'Add to team':'Move');
  }
  if(action==='teams-admin-grant'&&sys&&!member.systemAdminExplicit)
   return this.ask('Grant System Admin',member.name+' will get full control of the entire app. Continue?',
    'grant_admin',{teamId:team.id,userId},'','Grant');
  if(action==='teams-admin-revoke'&&sys&&member.systemAdminExplicit)
   return this.ask('Revoke System Admin','Revoke '+member.name+' explicit System Admin assignment?',
    'revoke_admin',{teamId:team.id,userId},'','Revoke',true);

 }
 bindGlobal(){
  if(this.globalBound)return;
  this.globalBound=true;
  document.addEventListener('keydown',this.onKey,true);
  if(typeof MutationObserver==='function'&&!this.themeObserver){
   this.themeObserver=new MutationObserver(()=>this.syncTheme());
   this.themeObserver.observe(document.documentElement,{attributes:true,attributeFilter:['data-aps-monday-theme']});
  }
  this.syncTheme();
 }
 syncTheme(){
  const next=appTheme();
  if(next===this.theme)return;
  this.theme=next;this.render();
 }
 /** The Teams sun/moon button switches the whole CRM theme, so Teams always matches it.
  * The shared account-menu handler (monday-inspired-ui.js) applies and saves it; if that
  * handler is unavailable, apply the same attribute for this page only. */
 toggleAppTheme(){
  const before=appTheme(),next=before==='dark'?'light':'dark';
  setTimeout(()=>{
   if(appTheme()!==before)return this.syncTheme();
   document.documentElement.dataset.apsMondayTheme=next;
   this.syncTheme();
  },0);
 }
 handleSubmit(event){
  if(!this.host?.contains(event.target)||!event.target.matches('[data-teams-confirm]'))return false;
  event.preventDefault();event.stopImmediatePropagation();
  if(!this.pending)return true;
  const {action,args}=this.pending;
  if(action==='none'){this.closeDialog();return true;}
  const form=new FormData(event.target);
  const payload={...args};
  for(const key of ['name','teamId','department','destinationTeamId','contentId','accessLevel','assetUrl','internId'])
   if(form.has(key))payload[key]=String(form.get(key)||'').trim()||null;
  const save=action==='assign_department'?this.changeDepartment(payload):this.mutate(action,payload);
  void save.catch(error=>this.onToast?.(String(error?.message||error),true));
  return true;
 }
}
