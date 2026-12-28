/** Direct application management workspace. No modal, and no shared submit intent. */
const escapeText=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const renameField=(markup,from,to)=>markup.replaceAll('name="'+from+'"','name="'+to+'"');
const formMarkup=(mode,markup,label)=>{
 const fields=mode==='roles'
  ?renameField(renameField(markup.replace(/<div class="rc-local-access-link">[\s\S]*?<\/div>/,''),'member','roleMember'),'role','roleValue')
  :renameField(renameField(markup,'member','accessMember'),'access','accessValue');
 // Place the action in the action rail, not at the bottom of a long roster.
 return '<form class="rc-command-form" data-role-access-form="'+mode+'">'+
  fields.replace(/<\/section>(?=<section\b)/, '<div class="rc-page-submit"><button type="submit" class="primary">'+label+'</button></div></section>')+
  '</form>';
};
export function renderUnifiedNativeRoleAccessWorkspace({roleMarkup=null,accessMarkup=null,domain=false}={}){
 const options=[];
 if(roleMarkup)options.push(['roles','Role assignments',formMarkup('roles',roleMarkup,'Save application role')]);
 if(domain)options.push(['domain','Role assignments','<div data-role-domain-host></div>']);
 if(accessMarkup)options.push(['access','Application access',formMarkup('access',accessMarkup,'Apply access change')]);
 const first=options[0]?.[0];
 if(!first)return '<p class="rc-page-state" role="status">No application configuration is available for this session.</p>';
 return '<div class="rc-unified-workspace" data-role-access-mode="'+first+'">'+
  '<nav class="rc-unified-tabs" role="tablist" aria-label="Role and access configuration">'+
  options.map(([mode,label])=>'<button type="button" class="rc-unified-tab'+(mode===first?' is-active':'')+'" role="tab" id="rc-page-tab-'+mode+'" aria-selected="'+(mode===first)+'" aria-controls="rc-page-panel-'+mode+'" tabindex="'+(mode===first?'0':'-1')+'" data-role-access-tab="'+mode+'">'+label+'</button>').join('')+'</nav>'+
  options.map(([mode,,markup])=>'<section id="rc-page-panel-'+mode+'" class="rc-unified-panel" role="tabpanel" aria-labelledby="rc-page-tab-'+mode+'" data-role-access-panel="'+mode+'"'+(mode===first?'':' hidden')+'>'+markup+'</section>').join('')+'</div>';
}
export function installUnifiedNativeRoleAccessTabs(view,{onMode=()=>{},isBusy=()=>false,initialMode}={}){
 const workspace=view.querySelector('.rc-unified-workspace');
 if(!workspace)return ()=>{};
 const tabs=[...workspace.querySelectorAll('[data-role-access-tab]')];
 const setMode=mode=>{
  if(isBusy()||!tabs.some(tab=>tab.dataset.roleAccessTab===mode))return;
  workspace.dataset.roleAccessMode=mode;
  for(const tab of tabs){
   const active=tab.dataset.roleAccessTab===mode;
   tab.classList.toggle('is-active',active);
   tab.setAttribute('aria-selected',String(active));
   tab.tabIndex=active?0:-1;
  }
  for(const panel of workspace.querySelectorAll('[data-role-access-panel]'))panel.hidden=panel.dataset.roleAccessPanel!==mode;
  onMode(mode);
 };
 workspace.addEventListener('click',event=>{
  const tab=event.target.closest('[data-role-access-tab]');
  if(!tab)return;
  setMode(tab.dataset.roleAccessTab);
  if(!isBusy())tab.focus();
 });
 workspace.addEventListener('keydown',event=>{
  if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
  const current=tabs.indexOf(event.target.closest('[data-role-access-tab]'));
  if(current<0||isBusy())return;
  event.preventDefault();
  const next=event.key==='Home'?0:event.key==='End'?tabs.length-1:
   (current+(event.key==='ArrowRight'?1:tabs.length-1))%tabs.length;
  setMode(tabs[next].dataset.roleAccessTab);
  tabs[next].focus();
 });
 setMode(tabs.some(t=>t.dataset.roleAccessTab===initialMode)?initialMode:tabs[0]?.dataset.roleAccessTab);
 return setMode;
}
export function mountNativeRoleAccessPage(host,{label,domain=false,load,save,project,isCurrent,mountDomain=()=>{}}){
 let disposed=false,busy=false,blocked=false,mode,model,domainMounted=false,domainDispose;
 const active=()=>!disposed&&isCurrent();
 host.innerHTML='<section class="rc-inline-center" aria-label="Application configuration command center">'+
  '<header class="rc-page-header"><div><span class="rc-eyebrow">APPLICATION ADMINISTRATION</span><h2>'+escapeText(label)+'</h2><p>Role &amp; Access Configuration</p></div>'+
  '<button class="secondary rc-page-refresh" type="button" data-role-page-refresh>Refresh</button></header>'+
  '<p class="rc-page-notice" role="status" aria-live="polite"></p><div data-role-page-body></div></section>';
 const body=host.querySelector('[data-role-page-body]'),notice=host.querySelector('.rc-page-notice'),refresh=host.querySelector('[data-role-page-refresh]');
 function status(message,error=false){notice.textContent=message;notice.classList.toggle('is-error',error);}
 function renderModel(){
  domainDispose?.();domainDispose=null;domainMounted=false;
  body.innerHTML=renderUnifiedNativeRoleAccessWorkspace({...model,domain});
  installUnifiedNativeRoleAccessTabs(body,{initialMode:mode,isBusy:()=>busy,onMode:next=>{
   mode=next;
   if(next==='domain'&&!domainMounted){
    domainMounted=true;
    domainDispose=mountDomain(body.querySelector('[data-role-domain-host]'));
   }
  }});
 }
 function lock(value){
  busy=value;refresh.disabled=value;
  for(const button of body.querySelectorAll('[data-role-access-tab],button[type="submit"]'))button.disabled=value||(blocked&&button.type==='submit');
  body.setAttribute('aria-busy',String(value));
 }
 async function reload(message=''){
  if(busy||!active())return;
  blocked=false; lock(true);status('Loading current assignments…');
  try{const next=await load();if(!active())return;model=next;busy=false;renderModel();status(message);}
  catch(err){if(active()){blocked=true;body.replaceChildren();if(domain){model={};busy=false;renderModel();}status(err.message||'Configuration unavailable. Refresh to retry.',true);}}
  finally{if(active()){busy=false;refresh.disabled=false;body.setAttribute('aria-busy','false');}}
 }
 refresh.addEventListener('click',()=>reload());
 body.addEventListener('submit',async event=>{
  const form=event.target.closest('[data-role-access-form]');
  if(!form)return;
  event.preventDefault();event.stopPropagation();
  if(!active()||busy||blocked||!model||!form.reportValidity())return;
  // Capture the actual form and operation before any async work, not the mutable tab.
  const intent=form.dataset.roleAccessForm,fields=new FormData(form);
  lock(true);status('Saving and verifying…');
  let result;
  try{result=await save(intent,fields,model.snapshot);}
  catch(err){
   if(active()){blocked=err.schemaOutcomeUncertain===true||err.status===409||err.status===403;status((err.message||'Save failed.')+(blocked?' Refresh before attempting another change.':''),true);}
  }finally{if(active())lock(false);}
  if(result&&active()){
   lock(true);
   try{const updated=await project(result.snapshot);if(active()){model=updated;busy=false;renderModel();status(result.message);}}
   catch(err){if(active()){blocked=true;status('Save verified, but the display could not refresh. Use Refresh to review.',true);}}
   finally{if(active())lock(false);}
  }
 });
 void reload();
 return ()=>{disposed=true;domainDispose?.();};
}
