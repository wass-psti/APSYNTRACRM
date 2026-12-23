const HOST_URL=new URL('./apps/OrderIntake/ui/generated/order-intake-react-host.js?v=cp-crm-fe-mod-04a-20261208',import.meta.url).href;
export function createOrderIntakeRegistryHost({loadHost=()=>import(HOST_URL)}={}){
 let loaded=null,pending=null,active=null;
 function prepare(){
  if(loaded)return Promise.resolve(true);
  if(!pending)pending=Promise.resolve().then(loadHost).then(module=>{
   if(typeof module?.mountOrderIntakeHost!=='function')return false;
   loaded=module;return true;
  }).catch(()=>false).finally(()=>{pending=null;});
  return pending;
 }
 function dispose(){
  const previous=active;active=null;
  if(!previous)return;
  try{previous.mounted.dispose();}catch(error){console.error('[OrderIntake] disposal failed',error);}
  previous.container.innerHTML=previous.fallback;
  previous.container.removeAttribute('data-oi-react-root');
 }
 function mount({container,route,model,auth,api,userId,workspaceId}={}){
  if(!loaded||!container?.isConnected||!model||model.partial||
   !['dashboard','search','all-orders','archived'].includes(route?.section)||!api||
   !auth?.isSignedIn||auth.userId!==userId||!userId||!workspaceId)return false;
  const presentation={route,model};
  const signature=JSON.stringify(presentation);
  if(active?.container===container&&active.userId===userId&&active.workspaceId===workspaceId&&active.auth===auth&&active.api===api){
   if(active.signature===signature)return true;
   if(typeof active.mounted.update==='function'){
    if(active.mounted.update(presentation)===false)return false;
    active.signature=signature;
    return true;
   }
  }
  dispose();const fallback=container.innerHTML;let mounted;
  try{
   mounted=loaded.mountOrderIntakeHost(container,{route,model,auth,api,userId,workspaceId});
   const marker=route.section==='dashboard'?'[data-oi-react-dashboard]':'[data-oi-react-table]';
   if(!container.querySelector(marker))throw Error('Order Intake React presentation did not render');
   active={container,mounted,auth,api,signature,model,userId,workspaceId,fallback};container.setAttribute('data-oi-react-root','true');return true;
  }catch(error){
   try{mounted?.dispose?.();}catch(cleanupError){console.error('[OrderIntake] cleanup failed',cleanupError);}
   container.innerHTML=fallback;container.removeAttribute('data-oi-react-root');
   console.error('[OrderIntake] native fallback',error);return false;
  }
 }
 return {prepare,mount,dispose};
}
const registry=createOrderIntakeRegistryHost();
export const prepareOrderIntakeRegistryReact=registry.prepare;
export const mountOrderIntakeRegistryReact=registry.mount;
export const disposeOrderIntakeRegistryReact=registry.dispose;
