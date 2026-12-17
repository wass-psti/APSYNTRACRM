const HOST_VERSION="cp-frt-solidjs-01a-20261217";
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
 function dispose(){
  const previous=active;active=null;
  if(!previous)return;
  try{previous.mounted.dispose();}catch(error){console.error('[FundTracker] disposal failed',error);}
  previous.container.removeAttribute('data-frt-solid-root');
 }
 function mount({container,result,model,busy,detailBusy,searchQuery,detailResult,selectedRequestId,view='tracker',auth,api,userId,workspaceId}={}){
  if(!loaded||!container?.isConnected||result?.status!=='PASS'||!model||busy||!api||view!=='tracker'||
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
   container.replaceChildren();
   mounted=loaded.mountFundTrackerHost(container,{result,model,busy,detailBusy,searchQuery,detailResult,selectedRequestId,view,auth,api,userId,workspaceId});
   if(!container.querySelector('[data-frt-solid-table]'))throw Error('Fund Tracker register did not render');
   active={container,mounted,auth,api,signature,result,model,userId,workspaceId};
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
