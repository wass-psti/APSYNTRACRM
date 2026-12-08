import { mountReactHost } from "../../react/host/mount-react-host.js";
import { createProjectLeadsRepository } from "./native-repository.js";
import { ProjectLeadsRegistry } from "./Registry.js";
import { PROJECT_LEADS_ENABLED } from "./registration.js";
import { WORK_MANAGEMENT_WORKSPACE_ID } from "../../workspace-identity.js";

export function createProjectLeadsHost({enabled=PROJECT_LEADS_ENABLED,mount=mountReactHost,createRepository=createProjectLeadsRepository}={}){
 let active=null;
 function dispose(){
  const previous=active;active=null;
  previous?.repository.close();
  previous?.mounted.dispose();
 }
 function sync({container,auth,api,workspaceId}={}){
  if(!enabled||!container?.isConnected||!auth?.isSignedIn||!auth.userId||workspaceId!==WORK_MANAGEMENT_WORKSPACE_ID){dispose();return null;}
  if(active?.container===container&&active.auth===auth&&active.api===api&&active.userId===auth.userId&&active.workspaceId===workspaceId)return active.mounted;
  dispose();
  const repository=createRepository({auth,api,workspaceId});
  try{
   const mounted=mount(container,ProjectLeadsRegistry,{repository});
   active={container,auth,api,workspaceId,userId:auth.userId,repository,mounted};
   return mounted;
  }catch(error){repository.close();throw error;}
 }
 return {sync,dispose};
}
