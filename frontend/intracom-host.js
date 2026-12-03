// Native activation is deliberately disabled until the exact SQL and approved roster are installed.
import {WORK_MANAGEMENT_WORKSPACE_ID} from './workspace-identity.js';
export const INTRACOM_NATIVE_ENABLED=false;
export function createIntracomHostSync({native=INTRACOM_NATIVE_ENABLED,load=()=>native?import('./apps/Intracom/native-portal.js'):import('./apps/Intracom/portal.js')}={}){
  let active=null;
  function dispose(){const previous=active;active=null;previous?.mounted?.dispose();}
  return function sync({container=null,auth,api,userId,workspaceId}={}){
    if(!container||!auth?.isSignedIn||auth.userId!==userId||workspaceId!==WORK_MANAGEMENT_WORKSPACE_ID){dispose();return Promise.resolve(false);}
    if(active?.container===container&&active.userId===userId&&active.workspaceId===workspaceId&&active.auth===auth&&active.api===api)return active.ready;
    dispose();
    const current={container,auth,api,userId,workspaceId,mounted:null,ready:null};active=current;
    container.textContent='Loading INTRACOM…';
    const valid=()=>active===current&&container.isConnected&&auth.isSignedIn&&auth.userId===userId;
    current.ready=Promise.resolve().then(load).then(async module=>{
      if(!valid())return false;
      current.mounted=native?module.mountNativeIntracom(container,{auth,api,workspaceId}):module.mountIntracom(container,{accountId:userId});
      if(native)await current.mounted.ready;
      return valid();
    }).catch(()=>{
      if(valid()){dispose();container.textContent='INTRACOM could not load. Reopen the application to retry.';}
      return false;
    });
    return current.ready;
  };
}
export const syncIntracom=createIntracomHostSync();
