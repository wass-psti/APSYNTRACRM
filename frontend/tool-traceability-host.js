import {showApplicationLoading} from './board/presentation/loading.js?v=cp-crm-splash-02';
// Demand-load the Tool Traceability screen only after the host enters its native route.
export function createToolTraceabilityHostSync({load=()=>import('./tool-traceability-application.js?v=cp-global-refresh-02g-cache')}={}){
  let active=null,module=null,pending=null;
  function dispose(){
    const previous=active;
    active=null;
    previous?.mounted?.dispose();
  }
  function sync({container=null,auth,api,workspaceId,userId,storage}={}){
    if(!container||!auth?.isSignedIn||auth.userId!==userId||!workspaceId){
      dispose();
      return Promise.resolve(false);
    }
    if(active?.container===container&&active.userId===userId&&active.workspaceId===workspaceId&&active.auth===auth&&active.api===api){
      return active.ready;
    }
    dispose();
    const current={container,userId,workspaceId,auth,api,mounted:null,ready:null};
    active=current;
    showApplicationLoading(container);
    if(!module&&!pending){
      pending=Promise.resolve().then(load).then(value=>{
        if(typeof value?.mountToolTraceabilityApplication!=='function')throw Error('Tool Traceability feature unavailable');
        module=value;
        return value;
      }).finally(()=>{pending=null;});
    }
    const stillCurrent=()=>active===current&&container.isConnected&&auth.isSignedIn&&auth.userId===userId;
    current.ready=(module?Promise.resolve(module):pending).then(async loaded=>{
      if(!stillCurrent())return false;
      current.mounted=loaded.mountToolTraceabilityApplication(container,{auth,api,workspaceId,userId,storage});
      await current.mounted.ready;
      return stillCurrent();
    }).catch(()=>{
      if(!stillCurrent())return false;
      current.mounted?.dispose();
      active=null;
      container.textContent='Tool Traceability could not load. Reopen the application to retry.';
      return false;
    });
    return current.ready;
  }
  sync.refreshQuiet=async({userId,workspaceId,canApply=()=>true}={})=>{
    const current=active;
    const valid=()=>active===current&&!!current?.container.isConnected&&current.auth.isSignedIn&&
      current.auth.userId===userId&&current.userId===userId&&current.workspaceId===workspaceId&&canApply();
    if(!valid()||!current.mounted?.refreshQuiet)return false;
    return current.mounted.refreshQuiet(valid);
  };
  return sync;
}
export const syncToolTraceability=createToolTraceabilityHostSync();
