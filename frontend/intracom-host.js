// Isolated, demand-loaded frontend prototype. No production API or role configuration.
import {WORK_MANAGEMENT_WORKSPACE_ID} from './workspace-identity.js';
export function createIntracomHostSync({load=()=>import('./apps/Intracom/portal.js')}={}){
  let active=null;
  function dispose(){const previous=active;active=null;previous?.mounted?.dispose();}
  return function sync({container=null,auth,userId,workspaceId}={}){
    if(!container||!auth?.isSignedIn||auth.userId!==userId||workspaceId!==WORK_MANAGEMENT_WORKSPACE_ID){dispose();return Promise.resolve(false);}
    if(active?.container===container&&active.userId===userId&&active.workspaceId===workspaceId&&active.auth===auth)return active.ready;
    dispose();
    const current={container,auth,userId,workspaceId,mounted:null,ready:null};active=current;
    container.textContent='Loading INTRACOM…';
    const valid=()=>active===current&&container.isConnected&&auth.isSignedIn&&auth.userId===userId;
    current.ready=Promise.resolve().then(load).then(module=>{
      if(!valid())return false;
      current.mounted=module.mountIntracom(container,{accountId:userId});return true;
    }).catch(()=>{
      if(valid()){dispose();container.textContent='INTRACOM could not load. Reopen the application to retry.';}
      return false;
    });
    return current.ready;
  };
}
export const syncIntracom=createIntracomHostSync();
