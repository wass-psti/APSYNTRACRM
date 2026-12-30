const HOST_VERSION="cp-frt-react-dashboard-01a-20261219-cp-crm-button-align-01";
const HOST_URL=new URL('./apps/FundTracker/ui/generated/fund-tracker-solid-host.js?v='+HOST_VERSION,import.meta.url).href;
const STYLES_URL=new URL('./apps/FundTracker/ui/generated/fund-tracker-solid-host.css?v='+HOST_VERSION,import.meta.url).href;

const FONTS_URL=new URL('./fund-tracker-fonts.css?v='+HOST_VERSION,import.meta.url).href;
const REACT_DASHBOARD_VERSION='cp-frt-react-dashboard-01a-20261219-cp-crm-button-align-01';
const REACT_DASHBOARD_URL=new URL('./apps/FundTracker/react-ui/generated/fund-tracker-react-dashboard.js?v='+REACT_DASHBOARD_VERSION,import.meta.url).href;

let stylesPending=null;
function loadStylesheet(){
 if(stylesPending)return stylesPending;
 const documentRef=globalThis.document;
 if(!documentRef?.head)return Promise.reject(Error('Fund Tracker stylesheet requires a document'));
 const link=documentRef.createElement('link');
 link.rel='stylesheet';
 link.href=STYLES_URL;
 link.dataset.frtSolidStyles='loading';
 stylesPending=new Promise((resolve,reject)=>{
  link.addEventListener('load',()=>{link.dataset.frtSolidStyles='ready';resolve();},{once:true});
  link.addEventListener('error',()=>{link.remove();stylesPending=null;reject(Error('Fund Tracker stylesheet unavailable'));},{once:true});
 });
 // Typeface only: text stays readable in the CRM font if it cannot load.
 const fonts=documentRef.createElement('link');
 fonts.rel='stylesheet';fonts.href=FONTS_URL;
 documentRef.head.append(fonts,link);
 return stylesPending;
}
let reactDashboardPending=null;
async function loadReactDashboard(){
 if(reactDashboardPending)return reactDashboardPending;
 reactDashboardPending=import(REACT_DASHBOARD_URL).then(host=>{
  if(typeof host?.mountFundTrackerReactExecutiveDashboard!=='function')
   throw Error('React executive dashboard host unavailable');
  return host;
 }).catch(error=>{reactDashboardPending=null;throw error;});
 return reactDashboardPending;
}
async function loadFundTrackerHost(){
 await loadStylesheet();
 const host=await import(HOST_URL);
 return {...host,loadReactDashboard};
}

export function createFundTrackerRegistrySolidHost({loadHost=loadFundTrackerHost}={}){
 let loaded=null,pending=null,active=null;
 function prepare(){
  if(loaded)return Promise.resolve(true);
  if(!pending)pending=Promise.resolve().then(loadHost).then(module=>{
   if(typeof module?.mountFundTrackerHost!=='function')return false;
   loaded=module;return true;
  }).catch(()=>false).finally(()=>{pending=null;});
  return pending;
 }
 const FORM_CONTROL_SELECTOR='input,textarea,select';
 function controlIdentity(control){
  const data=control.dataset||{};
  return [
   String(control.tagName||'').toLowerCase(),control.id||'',control.name||'',
   data.action||'',data.requestId||'',data.frtAction||'',data.frtSection||'',
   control.hasAttribute?.('data-frt-approval-remarks')===true?'approval-remarks':'',
   control.hasAttribute?.('data-frt-detail-comment')===true?'detail-comment':''
  ].join('|');
 }
 function captureControlState(container){
  const occurrences=new Map();
  return Array.from(container.querySelectorAll?.(FORM_CONTROL_SELECTOR)||[])
   .filter(control=>String(control.type||'').toLowerCase()!=='file')
   .map(control=>{
    const key=controlIdentity(control),index=occurrences.get(key)||0;
    occurrences.set(key,index+1);
    return {
     key,index,value:control.value,checked:control.checked,
     selectedValues:control.multiple?Array.from(control.selectedOptions||[]).map(option=>option.value):null,
     selectionStart:Number.isInteger(control.selectionStart)?control.selectionStart:null,
     selectionEnd:Number.isInteger(control.selectionEnd)?control.selectionEnd:null
    };
   });
 }
 function restoreControlState(container,snapshots){
  const groups=new Map();
  for(const control of Array.from(container.querySelectorAll?.(FORM_CONTROL_SELECTOR)||[])){
   if(String(control.type||'').toLowerCase()==='file')continue;
   const key=controlIdentity(control);
   if(!groups.has(key))groups.set(key,[]);
   groups.get(key).push(control);
  }
  for(const saved of snapshots){
   const control=groups.get(saved.key)?.[saved.index];
   if(!control)continue;
   if(saved.selectedValues&&control.multiple){
    const selected=new Set(saved.selectedValues);
    for(const option of Array.from(control.options||[]))option.selected=selected.has(option.value);
   }else if(saved.value!==undefined)control.value=saved.value;
   if(typeof saved.checked==='boolean')control.checked=saved.checked;
   if(Number.isInteger(saved.selectionStart)&&Number.isInteger(saved.selectionEnd)){
    try{control.setSelectionRange(saved.selectionStart,saved.selectionEnd);}catch{/* Some input types do not support selection ranges. */}
   }
  }
 }
 function dispose(){
  const previous=active;active=null;
  if(!previous)return;
  const shouldRestore=previous.container.hasAttribute?.('data-frt-solid-root')===true;
  const controlState=shouldRestore?captureControlState(previous.container):[];
  try{previous.mounted.dispose();}catch(error){console.error('[FundTracker] disposal failed',error);}
  try{
   if(shouldRestore){
    previous.container.innerHTML=previous.fallback;
    restoreControlState(previous.container,controlState);
   }
  }catch(error){console.error('[FundTracker] native fallback restore failed',error);}
  previous.container.removeAttribute('data-frt-solid-root');
 }
 function mount({container,result,model,busy,detailBusy,searchQuery,detailResult,selectedRequestId,view='tracker',auth,api,userId,workspaceId}={}){
  if(!loaded||!container?.isConnected||result?.status!=='PASS'||!model||busy||!api||!['tracker','manual','executive','opex'].includes(view)||
     !auth?.isSignedIn||auth.userId!==userId||!userId||!workspaceId)return false;
  const presentation={result,model,busy,detailBusy,searchQuery,detailResult,selectedRequestId,view,loadReactDashboard};
  const signature=JSON.stringify(presentation);
  if(active?.container===container&&active.userId===userId&&active.workspaceId===workspaceId&&active.auth===auth&&active.api===api){
   if(active.signature===signature)return true;
   if(typeof active.mounted.update==='function'){
    if(active.mounted.update(presentation)===false)return false;
    active.signature=signature;
    return true;
   }
  }
  dispose();
  const fallback=container.innerHTML;
  let mounted;
  try{
   container.innerHTML='';
   mounted=loaded.mountFundTrackerHost(container,{result,model,busy,detailBusy,searchQuery,detailResult,selectedRequestId,view,auth,api,userId,workspaceId,loadReactDashboard});
   const renderedMarker=view==='manual'?'[data-frt-solid-manual]':view==='executive'?'[data-frt-react-executive-host]':view==='opex'?'[data-frt-solid-opex]':'[data-frt-react-registry-host]';
   if(!container.querySelector(renderedMarker))throw Error('Fund Tracker '+view+' view did not render');
   active={container,mounted,auth,api,signature,result,model,userId,workspaceId,fallback};
   container.setAttribute('data-frt-solid-root','true');
   return true;
  }catch(error){
   try{mounted?.dispose?.();}catch(cleanupError){console.error('[FundTracker] cleanup failed',cleanupError);}
   container.innerHTML=fallback;
   container.removeAttribute('data-frt-solid-root');
   console.error('[FundTracker] native fallback',error);
   return false;
  }
 }

 return {prepare,mount,dispose};
}
const registry=createFundTrackerRegistrySolidHost();
export const prepareFundTrackerRegistrySolid=registry.prepare;
export const mountFundTrackerRegistrySolid=registry.mount;
export const disposeFundTrackerRegistrySolid=registry.dispose;

export async function mountFundTrackerWizardProgress(container,props){
 if(!container?.isConnected)return null;
 const fallback=container.innerHTML;
 let mounted;
 try{
  const host=await loadFundTrackerHost();
  if(!container.isConnected)return null;
  // Rendering appends, so the native steps must go first or both would show.
  container.replaceChildren();
  mounted=host.mountFundTrackerWizardProgress(container,props);
  if(!container.querySelector('[data-frt-wizard-solid]'))throw Error('Wizard progress unavailable');
  return mounted;
 }catch{
  mounted?.dispose();container.innerHTML=fallback;return null;
 }
}

export async function mountFundTrackerVoucherNavigation(container){
 if(!container?.isConnected)return null;
 let mounted;
 try{
  const host=await loadFundTrackerHost();
  if(!container.isConnected)return null;
  mounted=host.mountFundTrackerVoucherNavigation(container);
  if(!container.querySelector('[data-frt-voucher-solid]'))throw Error('Voucher navigation unavailable');
  return mounted;
 }catch{
  mounted?.dispose();container.replaceChildren();return null;
 }
}

export async function createFRTAttachmentZip(files){
 const host=await import(HOST_URL);
 return host.zipFRTAttachmentFiles(files);
}

// Prepare before opening the modal; never replace controls after signed
// service binding, draft restoration or edit hydration.
const REACT_WIZARD_VERSION='cp-crm-react-wizard-01a-20261219';
const REACT_WIZARD_URL=new URL('./apps/FundTracker/react-ui/generated/fund-tracker-react-wizard.js?v='+REACT_WIZARD_VERSION,import.meta.url).href;
const REACT_WIZARD_STYLES=new URL('./apps/FundTracker/react-ui/generated/fund-tracker-react-wizard.css?v='+REACT_WIZARD_VERSION,import.meta.url).href;
let reactWizardPending=null;
async function loadReactWizard(){
 if(reactWizardPending)return reactWizardPending;
 reactWizardPending=(async()=>{
  await loadStylesheet();
  const documentRef=globalThis.document;
  if(!documentRef?.head)throw Error('React wizard stylesheet requires a document');
  let link=documentRef.querySelector('link[data-frt-react-wizard-styles]');
  if(!link){
   link=documentRef.createElement('link');link.rel='stylesheet';link.href=REACT_WIZARD_STYLES;
   link.dataset.frtReactWizardStyles='loading';documentRef.head.append(link);
  }
  if(link.dataset.frtReactWizardStyles!=='ready'){
   await new Promise((resolve,reject)=>{
    link.addEventListener('load',()=>{link.dataset.frtReactWizardStyles='ready';resolve();},{once:true});
    link.addEventListener('error',()=>{link.remove();reject(Error('React wizard stylesheet unavailable'));},{once:true});
   });
  }
  const host=await import(REACT_WIZARD_URL);
  if(typeof host.mountFundTrackerReactRequestWizard!=='function')throw Error('React wizard host unavailable');
  return {mountFundTrackerRequestWizard:host.mountFundTrackerReactRequestWizard,framework:'react'};
 })().catch(error=>{reactWizardPending=null;throw error;});
 return reactWizardPending;
}
export async function prepareFundTrackerRequestWizard(){
 try{return await loadReactWizard();}
 catch{
  try{
   const host=await loadFundTrackerHost();
   return typeof host.mountFundTrackerRequestWizard==='function'?host:null;
  }catch{return null;}
 }
}
export function mountPreparedFundTrackerRequestWizard(view,host){
 if(!view?.isConnected||!host||view.querySelector('[data-frt-wizard-host]'))return false;
 const intro=view.querySelector('[data-frt-wizard-mode]'),end=view.querySelector('.frt-wizard-counter');
 if(!intro||!end||intro.parentNode!==end.parentNode)return false;
 const parent=intro.parentNode,container=document.createElement('div');
 container.dataset.frtWizardHost='true';
 const company=view.querySelector('[name=companyCode]');
 const props={
  companies:[...company.options].filter(option=>option.value).map(option=>({code:option.value,name:option.dataset.companyName||option.textContent})),
  requestDate:view.querySelector('[name=requestDate]').value,
  editing:intro.dataset.frtWizardMode==='edit',
  filingStatus:intro.querySelector('.frt-wizard-status').textContent.includes('Filed')&&
   !intro.querySelector('.frt-wizard-status').textContent.includes('Not Filed')?'FILED':'NOT_FILED'
 };
 const fallback=[];
 for(let node=intro;node;node=node.nextSibling){fallback.push(node);if(node===end)break;}
 if(fallback.at(-1)!==end)return false;
 const hadFocus=fallback.some(node=>node.contains(document.activeElement));
 let mounted,observer;
 try{
  parent.insertBefore(container,intro);
  for(const node of fallback)node.remove();
  mounted=host.mountFundTrackerRequestWizard(container,props);
  if(!mounted?.controller||!container.querySelector('[data-frt-qr-file]')||
     container.querySelectorAll('[data-frt-step]').length!==3)throw Error('Incomplete wizard');
  container.frtWizardController=mounted.controller;
  container.dataset.frtWizardFormSolid=host.framework==='react'?'react':'true';
  if(host.framework==='react')container.dataset.frtWizardFormReact='true';
  observer=new MutationObserver(()=>{
   if(view.isConnected)return;
   observer.disconnect();
   mounted.dispose();
   delete container.frtWizardController;
  });
  observer.observe(view.parentNode,{childList:true});
  if(hadFocus)container.querySelector('[name=companyCode]')?.focus();
  return true;
 }catch{
  observer?.disconnect();
  mounted?.dispose();
  delete container.frtWizardController;
  delete container.dataset.frtWizardFormSolid;
  delete container.dataset.frtWizardFormReact;
  if(container.parentNode)container.replaceWith(...fallback);
  if(hadFocus)company?.focus();
  return false;
 }
}

// The same lazy React dashboard bundle serves the inline liquidation composer.
export async function mountFundTrackerInlineLiquidation(container,session){
 if(!container?.isConnected||!session.current())return null;
 const host=await loadReactDashboard();
 if(!container.isConnected||!session.current())return null;
 return host.mountFundTrackerReactInlineLiquidation(container,{session});
}
