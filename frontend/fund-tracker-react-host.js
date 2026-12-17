const HOST_VERSION='cp-frt-liquidation-01b-20261216-cp-frt-company-actions-cp-frt-approval-workflow-01a-20261216-cp-frt-register-43-20261217-frt-approval-button-parity';
const HOST_URL=new URL('./apps/FundTracker/ui/generated/fund-tracker-react-host.js?v='+HOST_VERSION,import.meta.url).href;
const STYLES_URL=new URL('./apps/FundTracker/ui/generated/fund-tracker-react-host.css?v='+HOST_VERSION,import.meta.url).href;

let stylesPending=null;
function loadStylesheet(){
 if(stylesPending)return stylesPending;
 const documentRef=globalThis.document;
 if(!documentRef?.head)return Promise.reject(Error('Fund Tracker stylesheet requires a document'));
 const link=documentRef.createElement('link');
 link.rel='stylesheet';
 link.href=STYLES_URL;
 link.dataset.frtReactStyles='loading';
 stylesPending=new Promise((resolve,reject)=>{
  link.addEventListener('load',()=>{link.dataset.frtReactStyles='ready';resolve();},{once:true});
  link.addEventListener('error',()=>{link.remove();stylesPending=null;reject(Error('Fund Tracker stylesheet unavailable'));},{once:true});
 });
 documentRef.head.append(link);
 return stylesPending;
}
async function loadFundTrackerHost(){
 await loadStylesheet();
 return import(HOST_URL);
}

export function createFundTrackerRegistryHost({loadHost=loadFundTrackerHost}={}){
 let loaded=null,pending=null,active=null,approval=null;
 function prepare(){
  if(loaded)return Promise.resolve(true);
  if(!pending)pending=Promise.resolve().then(loadHost).then(module=>{
   if(typeof module?.mountFundTrackerHost!=='function')return false;
   loaded=module;return true;
  }).catch(()=>false).finally(()=>{pending=null;});
  return pending;
 }
 function restoreApprovalCards(target){
  if(!target)return;
  try{target.approvalCards?.dispose();}catch(error){console.error('[FundTracker] approval disposal failed',error);}
  target.approvalCards=null;
  if(target.approvalIsland&&typeof target.approvalFallback==='string')
   target.approvalIsland.innerHTML=target.approvalFallback;
  target.approvalIsland=null;target.approvalFallback=null;
 }
 function dispose({disposeApproval=false}={}){
  if(disposeApproval||!approval?.approvalIsland?.isConnected){restoreApprovalCards(approval);approval=null;}
  const previous=active;active=null;
  if(!previous)return;
  try{previous.detailNavigation?.dispose();}catch(error){console.error('[FundTracker] detail navigation disposal failed',error);}
  try{previous.mounted.dispose();}catch(error){console.error('[FundTracker] disposal failed',error);}
  previous.container.removeAttribute('data-frt-react-root');
 }
 function syncApprovalCards(container){
   const island=container.closest?.('.frt-ref')?.querySelector('[data-frt-approval-island]');
   if(approval&&approval.approvalIsland===island&&approval.auth===active.auth&&approval.userId===active.userId&&approval.workspaceId===active.workspaceId)return;
   restoreApprovalCards(approval);
   approval=null;
   if(!island)return;
   approval={approvalIsland:island,auth:active.auth,userId:active.userId,workspaceId:active.workspaceId};
   if(island&&typeof loaded.mountFundTrackerApprovalCards==='function'){
    if(island.contains(island.ownerDocument.activeElement)||Array.from(island.querySelectorAll('textarea')).some(field=>field.value!==field.defaultValue))return;
    const fallback=island.innerHTML;
    const props={requestId:island.dataset.requestId,gmApprovalRequired:island.dataset.gmApprovalRequired!=='false',financeReleaseNote:island.querySelector('[data-frt-finance-release-note]')?.textContent||undefined,financeEligible:!!island.querySelector('[data-frt-action="approve"]:not(:disabled)'),gmEligible:!!island.querySelector('[data-frt-action="transfer"]:not(:disabled)'),bankEligible:!!island.querySelector('[data-action="frt-bank-record"]:not(:disabled)'),bankInfo:island.querySelector('.frt-reference-transfer .frt-reference-card-body > h4 + p')?.textContent||'Bank execution evidence unavailable.'};
    let cards;
    try{cards=loaded.mountFundTrackerApprovalCards(island,props);if(!island.querySelector('[data-frt-react-approval]'))throw Error('Approval cards unavailable');approval.approvalCards=cards;approval.approvalFallback=fallback;}
    catch{cards?.dispose();island.innerHTML=fallback;approval=null;}
   }
 }
 function mount({container,result,model,busy,detailBusy,searchQuery,auth,api,userId,workspaceId}={}){
  if(!loaded||!container?.isConnected||result?.status!=='PASS'||!model||busy||!api||
     !auth?.isSignedIn||auth.userId!==userId||!userId||!workspaceId)return false;
  const presentation={result,model,busy,detailBusy,searchQuery};
  const signature=JSON.stringify(presentation);
  if(active?.container===container&&active.userId===userId&&active.workspaceId===workspaceId&&active.auth===auth&&active.api===api){
   if(active.signature===signature){syncApprovalCards(container);return true;}
   if(typeof active.mounted.update==='function'){
    if(active.mounted.update(presentation)===false)return false;
    active.signature=signature;
    syncApprovalCards(container);
    return true;
   }
  }
  dispose({disposeApproval:!!approval&&(approval.auth!==auth||approval.userId!==userId||approval.workspaceId!==workspaceId)});
  const fallback=container.innerHTML;
  let mounted;
  try{
   mounted=loaded.mountFundTrackerHost(container,{result,model,busy,detailBusy,searchQuery,auth,api,userId,workspaceId});
   if(!container.querySelector('[data-frt-react-table]'))throw Error('Fund Tracker register did not render');
   active={container,mounted,auth,api,signature,result,model,userId,workspaceId};
   container.setAttribute('data-frt-react-root','true');
   const navigation=container.closest?.('.frt-ref')?.querySelector('[data-frt-detail-navigation]');
   if(navigation&&typeof loaded.mountFundTrackerDetailNavigation==='function'){
    let detailNavigation;
    try{
     detailNavigation=loaded.mountFundTrackerDetailNavigation(navigation);
     if(!navigation.querySelector('[data-frt-detail-react]'))throw Error('Detail navigation unavailable');
     active.detailNavigation=detailNavigation;navigation.hidden=false;
    }catch{detailNavigation?.dispose();navigation.replaceChildren();navigation.hidden=true;}
   }
   syncApprovalCards(container);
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

export async function mountFundTrackerWizardProgress(container,props){
 if(!container?.isConnected)return null;
 const fallback=container.innerHTML;
 let mounted;
 try{
  const host=await loadFundTrackerHost();
  if(!container.isConnected)return null;
  mounted=host.mountFundTrackerWizardProgress(container,props);
  if(!container.querySelector('[data-frt-wizard-react]'))throw Error('Wizard progress unavailable');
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
  if(!container.querySelector('[data-frt-voucher-react]'))throw Error('Voucher navigation unavailable');
  return mounted;
 }catch{
  mounted?.dispose();container.replaceChildren();return null;
 }
}

export async function createFRTAttachmentZip(files){
 const host=await import(HOST_URL);
 return host.zipFRTAttachmentFiles(files);
}
