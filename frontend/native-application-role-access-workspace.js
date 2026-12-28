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
 let refreshing=false,lastChecked=0,lastDomainChecked=0;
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
    domainMounted=true;lastDomainChecked=Date.now();
    domainDispose=mountDomain(body.querySelector('[data-role-domain-host]'));
   }
  }});
 }
 function hasDraft(){
  if(!active())return false;
  return (mode==='domain'&&domainDispose?.hasDraft?.())||!!body.querySelector('[data-role-access-form] :is(select,input):focus')||
   [...body.querySelectorAll('[data-role-access-form] select')].some(select=>select.value!=='');
 }
 function lock(value){
  busy=value;refresh.disabled=value;
  for(const button of body.querySelectorAll('[data-role-access-tab],button[type="submit"]'))button.disabled=value||(blocked&&button.type==='submit');
  body.setAttribute('aria-busy',String(value));
 }
 async function reload(message=''){
  if(busy||!active())return;
  blocked=false; lock(true);status('Loading current assignments…');
  try{const next=await load();if(!active())return;model=next;lastChecked=Date.now();busy=false;renderModel();status(message);}
  catch(err){if(active()){blocked=true;body.replaceChildren();if(domain){model={};busy=false;renderModel();}status(err.message||'Configuration unavailable. Refresh to retry.',true);}}
  finally{if(active()){busy=false;refresh.disabled=false;body.setAttribute('aria-busy','false');}}
 }
 // Reuse the platform's existing signed reconciliation cadence. No new
 // timer, startup read, per-member request or background mutation.
 async function refreshIfDue(reason,now=Date.now()){
  const quick=['focus','visible','online','cross-tab','manual'].includes(reason);
  const cooldown=quick?10000:90000;
  if(reason==='broadcast'||!active()||document.hidden||navigator.onLine===false||
   !model||busy||refreshing||blocked||hasDraft())return false;
  if(mode==='domain'){
   if(now-lastDomainChecked<cooldown)return false;
   refreshing=true;lastDomainChecked=now;
   try{return !!(await domainDispose?.refreshIfIdle?.());}finally{refreshing=false;}
  }
  if(now-lastChecked<cooldown)return false;
  refreshing=true;
  lastChecked=now;
  const reviewed=model;
  try{
   const next=await load();
   if(!active()||busy||blocked||model!==reviewed||hasDraft()||mode==='domain')return false;
   const changed=next.roleMarkup!==model.roleMarkup||next.accessMarkup!==model.accessMarkup;
   model=next;
   if(changed){
    // A roster refresh should not move the current page while reading names.
    const scroll=document.scrollingElement,top=scroll?.scrollTop;
    const scrolls=[...body.querySelectorAll('.rc-command-table-wrap')].map(el=>el.scrollTop);
    const focused=body.querySelector('[data-role-access-tab]:focus')?.dataset.roleAccessTab;
    renderModel();
    if(focused)body.querySelector('[data-role-access-tab="'+focused+'"]')?.focus({preventScroll:true});
    if(scroll&&top!==undefined)scroll.scrollTop=top;
    [...body.querySelectorAll('.rc-command-table-wrap')].forEach((el,i)=>{el.scrollTop=scrolls[i]??0;});
   }
   return true;
  }catch(err){
   // A revoked signed scope must not leave a stale roster actionable.
   if(active()&&!busy&&model===reviewed&&[401,403].includes(Number(err.status))){
    blocked=true;body.replaceChildren();status('Application configuration access changed. Refresh to review.',true);
   }
   return false;
  }finally{refreshing=false;}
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
   try{const updated=await project(result.snapshot);if(active()){model=updated;lastChecked=Date.now();busy=false;renderModel();status(result.message);}}
   catch(err){if(active()){blocked=true;status('Save verified, but the display could not refresh. Use Refresh to review.',true);}}
   finally{if(active())lock(false);}
  }
 });
 void reload();
 const dispose=()=>{disposed=true;domainDispose?.();};
 dispose.refreshIfDue=refreshIfDue;
 dispose.hasDraft=hasDraft;
 return dispose;
}
