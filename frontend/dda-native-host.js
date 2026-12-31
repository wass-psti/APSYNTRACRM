import {showApplicationLoading} from './board/presentation/loading.js?v=cp-crm-splash-02';
// Demand-load the DDA screen only after the host enters its native route.
export function createDdaHostSync({load=()=>import('./apps/DailyDepartmentActivity/activity-runtime.js?v=cp-crm-app-sidebar-01h-cp-form-dismissal-01a-cp-global-refresh-02g-worktracer')}={}){
  let active=null,module=null,pending=null;
  function dispose(){
    const previous=active;
    active=null;
    previous?.mounted?.dispose();
  }
  function sync({container=null,auth,api,workspaceId,userId,storage,loadOrganization,view='activities',onViewChange}={}){
    if(!container||!auth?.isSignedIn||auth.userId!==userId||!workspaceId){
      dispose();
      return Promise.resolve(false);
    }
    if(active?.container===container&&active.userId===userId&&active.workspaceId===workspaceId&&active.auth===auth&&active.api===api){
      return active.ready;
    }
    dispose();
    const current={container,userId,workspaceId,auth,api,view,mounted:null,ready:null};
    active=current;
    showApplicationLoading(container);
    if(!module&&!pending){
      pending=Promise.resolve().then(load).then(value=>{
        if(typeof value?.mountActivityRuntime!=='function')throw Error('DDA feature unavailable');
        module=value;
        return value;
      }).finally(()=>{pending=null;});
    }
    const stillCurrent=()=>active===current&&container.isConnected&&auth.isSignedIn&&auth.userId===userId;
    current.ready=(module?Promise.resolve(module):pending).then(async loaded=>{
      if(!stillCurrent())return false;
      current.mounted=loaded.mountActivityRuntime(container,{auth,api,workspaceId,userId,storage,loadOrganization,initialView:current.view,
        onViewChange:view=>{if(stillCurrent()){current.view=view;onViewChange?.(view);}}});
      await current.mounted.ready;
      return stillCurrent();
    }).catch(()=>{
      if(!stillCurrent())return false;
      current.mounted?.dispose();
      active=null;
      container.textContent='Task Traceability could not load. Reopen the application to retry.';
      return false;
    });
    return current.ready;
  }
  // Reuse the mounted host for signed same-app links. A pending initial
  // load uses the most recent destination instead of mounting twice.
  sync.select=({view,workspaceId,userId}={})=>{
    if(!active?.container.isConnected||!active.auth.isSignedIn||active.auth.userId!==userId||
       active.userId!==userId||active.workspaceId!==workspaceId)return null;
    if(active.mounted?.setView?.(view)===false)return false;
    active.view=view;
    return true;
  };
  sync.refreshQuiet=({userId,workspaceId,canApply=()=>true}={})=>{
    const current=active;
    const valid=()=>active===current&&!!current?.container?.isConnected&&current.auth.isSignedIn&&
      current.auth.userId===userId&&current.userId===userId&&current.workspaceId===workspaceId&&canApply();
    if(!valid()||!current.mounted)return Promise.resolve(false);
    return current.mounted.refreshQuiet?.(valid)??Promise.resolve(false);
  };
  return sync;
}
export const syncDda=createDdaHostSync();
