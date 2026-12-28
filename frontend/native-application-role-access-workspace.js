/** CP-ROLE-UNIFIED-02 — one persistent dialog for native application roles and entry access. */
const renameField=(markup,from,to)=>markup.replaceAll('name="'+from+'"','name="'+to+'"');
export function renderUnifiedNativeRoleAccessWorkspace({roleMarkup,accessMarkup}={}){
 if(typeof roleMarkup!=='string'||typeof accessMarkup!=='string')throw new TypeError('Both role and access views are required.');
 const roles=renameField(renameField(roleMarkup.replace(/<div class="rc-local-access-link">[\s\S]*?<\/div>/,''),
  'member','roleMember'),'role','roleValue');
 const access=renameField(renameField(accessMarkup,'member','accessMember'),'access','accessValue');
 return '<div class="rc-unified-workspace" data-role-access-mode="roles">'+
  '<nav class="rc-unified-tabs" role="tablist" aria-label="Role and access configuration">'+
  '<button type="button" class="rc-unified-tab is-active" role="tab" aria-selected="true" aria-controls="rc-unified-roles" data-role-access-tab="roles">Role assignments</button>'+
  '<button type="button" class="rc-unified-tab" role="tab" aria-selected="false" aria-controls="rc-unified-access" data-role-access-tab="access">Application access</button></nav>'+
  '<section id="rc-unified-roles" class="rc-unified-panel" role="tabpanel" data-role-access-panel="roles">'+roles+'</section>'+
  '<section id="rc-unified-access" class="rc-unified-panel" role="tabpanel" data-role-access-panel="access" hidden>'+access+'</section></div>';
}
export function installUnifiedNativeRoleAccessTabs(view){
 if(!view||view.dataset.roleAccessTabsInstalled==='true')return;
 const workspace=view.querySelector('.rc-unified-workspace');
 const submit=view.querySelector('.modal-actions [type="submit"]');
 if(!workspace||!submit)return;
 view.dataset.roleAccessTabsInstalled='true';
 const setMode=mode=>{
  if(!['roles','access'].includes(mode))return;
  workspace.dataset.roleAccessMode=mode;
  view.dataset.roleAccessMode=mode;
  for(const tab of workspace.querySelectorAll('[data-role-access-tab]')){
   const active=tab.dataset.roleAccessTab===mode;
   tab.classList.toggle('is-active',active);
   tab.setAttribute('aria-selected',String(active));
   tab.tabIndex=active?0:-1;
  }
  for(const panel of workspace.querySelectorAll('[data-role-access-panel]')){
   const active=panel.dataset.roleAccessPanel===mode;
   panel.hidden=!active;
   for(const control of panel.querySelectorAll('input,select,textarea,button')){
    if(control.matches('[data-role-access-tab]'))continue;
    control.disabled=!active;
   }
  }
  submit.textContent=mode==='access'?'Apply access change':'Save application role';
 };
 workspace.addEventListener('click',event=>{
  const tab=event.target.closest('[data-role-access-tab]');
  if(!tab)return;
  event.preventDefault();
  setMode(tab.dataset.roleAccessTab);
  tab.focus();
 });
 workspace.addEventListener('keydown',event=>{
  if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
  const tabs=[...workspace.querySelectorAll('[data-role-access-tab]')];
  const current=tabs.indexOf(event.target.closest('[data-role-access-tab]'));
  if(current<0)return;
  event.preventDefault();
  const next=event.key==='Home'?0:event.key==='End'?tabs.length-1:
   (current+(event.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;
  setMode(tabs[next].dataset.roleAccessTab);
  tabs[next].focus();
 });
 setMode('roles');
}
