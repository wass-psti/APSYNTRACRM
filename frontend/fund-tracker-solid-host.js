const HOST_VERSION="cp-frt-solidjs-01a-20261217-opex-01";
const HOST_URL=new URL('./apps/FundTracker/ui/generated/fund-tracker-solid-host.js?v='+HOST_VERSION,import.meta.url).href;
const STYLES_URL=new URL('./apps/FundTracker/ui/generated/fund-tracker-solid-host.css?v='+HOST_VERSION,import.meta.url).href;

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
 documentRef.head.append(link);
 return stylesPending;
}
async function loadFundTrackerHost(){
 await loadStylesheet();
 return import(HOST_URL);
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
  const presentation={result,model,busy,detailBusy,searchQuery,detailResult,selectedRequestId,view};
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
   mounted=loaded.mountFundTrackerHost(container,{result,model,busy,detailBusy,searchQuery,detailResult,selectedRequestId,view,auth,api,userId,workspaceId});
   const renderedMarker=view==='manual'?'[data-frt-solid-manual]':view==='executive'?'[data-frt-solid-executive]':view==='opex'?'[data-frt-solid-opex]':'[data-frt-solid-table]';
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
