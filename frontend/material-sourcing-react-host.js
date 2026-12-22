// The native shell remains available if this route-local bundle cannot load.
const HOST_URL=new URL('./apps/MaterialSourcing/ui/generated/material-registry-react-host.js?v=cp-ms-mobile-register-01',import.meta.url).href;

export function createMaterialRegistryHost({loadHost=()=>import(HOST_URL)}={}){
 let loaded=null,pending=null,active=null;
 function prepare(){
  if(loaded)return Promise.resolve(true);
  if(!pending)pending=Promise.resolve().then(loadHost).then(module=>{
   if(typeof module?.mountMaterialRegistryHost!=='function')return false;
   loaded=module;return true;
  }).catch(()=>false).finally(()=>{pending=null;});
  return pending;
 }
 function dispose(){
  const previous=active;active=null;
  if(!previous)return;
  try{previous.mounted.dispose();}catch(error){console.error('[MaterialRegistry] disposal failed',error);}
  previous.container.removeAttribute('data-ms-react-root');
 }
 function mount({container,model,filters={},auth,api,userId,workspaceId}={}){
  if(!loaded||!container?.isConnected||!model?.automatic||model.adding||!api||
     !auth?.isSignedIn||auth.userId!==userId||!userId||model.projection.scope.workspaceId!==workspaceId)return false;
  const presentation={model,filters};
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
   mounted=loaded.mountMaterialRegistryHost(container,{model,filters,auth,api,userId,workspaceId});
   if(!container.querySelector('[data-ms-react-table]'))throw Error('Registry did not render');
   active={container,mounted,auth,api,signature,userId,workspaceId};
   container.setAttribute('data-ms-react-root','true');
   return true;
  }catch(error){
   try{mounted?.dispose?.();}catch(cleanupError){console.error('[MaterialRegistry] cleanup failed',cleanupError);}
   container.innerHTML=fallback;
   container.removeAttribute('data-ms-react-root');
   console.error('[MaterialRegistry] native fallback',error);
   return false;
  }
 }
 return {prepare,mount,dispose};
}
const registry=createMaterialRegistryHost();
export const prepareMaterialRegistryReact=registry.prepare;
export const mountMaterialRegistryReact=registry.mount;
export const disposeMaterialRegistryReact=registry.dispose;
