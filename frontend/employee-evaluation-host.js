import {showApplicationLoading} from './board/presentation/loading.js?v=cp-crm-splash-02';
// Do not mount a pending response after a workspace or session transition.
export function createEmployeeEvaluationHostSync({load=()=>import('./employee-evaluation-application.js?v=cp-ee-crm-02a2-directory-footer-01-cp-ws-dir-07')}={}){
  let active=null;
  function dispose(){const previous=active;active=null;previous?.mounted?.dispose();}
  function sync({container,auth,api,workspaceId,userId,loadOrganization,readView,onNavigation}={}){
    if(!container||!auth?.isSignedIn||auth.userId!==userId||!workspaceId){dispose();return Promise.resolve(false);}
    if(active?.container===container&&active.auth===auth&&active.api===api&&active.userId===userId&&active.workspaceId===workspaceId)return active.ready;
    dispose();
    const current={container,auth,api,workspaceId,userId,mounted:null,ready:null};active=current;
    showApplicationLoading(container);
    const stillCurrent=()=>active===current&&container.isConnected&&auth.isSignedIn&&auth.userId===userId;
    current.ready=Promise.resolve().then(load).then(async module=>{
      if(!stillCurrent())return false;
      current.mounted=module.mountEmployeeEvaluationApplication(container,{auth,api,workspaceId,userId,loadOrganization,readView,
        onNavigation:(data,mode)=>{if(stillCurrent())onNavigation?.(data,mode,{userId,workspaceId});}});
      const result=await current.mounted.ready;
      return stillCurrent()&&result===true;
    }).catch(()=>{
      if(!stillCurrent())return false;
      dispose();container.textContent='Employee Evaluation could not load. Reopen the application to retry.';return false;
    });
    return current.ready;
  }
  sync.select=({userId,workspaceId,view})=>{
    if(!active||active.userId!==userId||active.workspaceId!==workspaceId||!active.container.isConnected||
       !active.auth.isSignedIn||active.auth.userId!==userId)return null;
    return active.mounted?.selectView?.(view,{fromRoute:true})??null;
  };
  return sync;
}
export const syncEmployeeEvaluation=createEmployeeEvaluationHostSync();
