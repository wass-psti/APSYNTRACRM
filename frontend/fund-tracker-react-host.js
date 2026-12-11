const HOST_URL=new URL('./apps/FundTracker/ui/generated/fund-tracker-react-host.js?v=cp-crm-fe-mod-03a-20261207',import.meta.url).href;

export function createFundTrackerRegistryHost({loadHost=()=>import(HOST_URL)}={}){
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
  previous.container.removeAttribute('data-frt-react-root');
 }
 function mount({container,result,model,busy,detailBusy,searchQuery,auth,api,userId,workspaceId}={}){
  if(!loaded||!container?.isConnected||result?.status!=='PASS'||!model||busy||!api||
     !auth?.isSignedIn||auth.userId!==userId||!userId||!workspaceId)return false;
  if(active?.container===container&&active.result===result&&active.model===model&&active.userId===userId&&active.workspaceId===workspaceId)return true;
  dispose();
  const fallback=container.innerHTML;
  let mounted;
  try{
   mounted=loaded.mountFundTrackerHost(container,{result,model,busy,detailBusy,searchQuery,auth,api,userId,workspaceId});
   if(!container.querySelector('[data-frt-react-table]'))throw Error('Fund Tracker register did not render');
   active={container,mounted,result,model,userId,workspaceId};
   container.setAttribute('data-frt-react-root','true');
   return true;
  }catch(error){
   try{mounted?.dispose?.();}catch(cleanupError){console.error('[FundTracker] cleanup failed',cleanupError);}
   container.innerHTML=fallback;
   container.removeAttribute('data-frt-react-root');
   console.error('[FundTracker] native fallback',error);
   return false;
  }
 }
 return {prepare,mount,dispose};
}
const registry=createFundTrackerRegistryHost();
export const prepareFundTrackerRegistryReact=registry.prepare;
export const mountFundTrackerRegistryReact=registry.mount;
export const disposeFundTrackerRegistryReact=registry.dispose;

export async function createFRTAttachmentZip(files){
 const host=await import(HOST_URL);
 return host.zipFRTAttachmentFiles(files);
}
