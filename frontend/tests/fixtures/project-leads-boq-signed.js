import {createProjectLeadsHostSync} from "../../project-leads-host.js";
import {WORK_MANAGEMENT_WORKSPACE_ID as workspaceId} from "../../workspace-identity.js";
const sync=createProjectLeadsHostSync({enabled:true,lifecycleEnabled:true});
window.plBoqFixture={
 async open({restUrl,token,userId}){
  if(new URL(restUrl).hostname!=="127.0.0.1")throw Error("Disposable REST endpoint required.");
  await sync();
  const auth={isSignedIn:true,userId};
  const api={async rpc(name,args){
   const response=await fetch(restUrl+"/rpc/"+name,{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+token},body:JSON.stringify(args)});
   const result=await response.json();
   if(!response.ok)throw Object.assign(Error(result.message??"Signed RPC failed"),{code:result.code,status:response.status});
   return result;
  }};
  return sync({container:document.querySelector("#pl-root"),auth,api,workspaceId});
 }
};
window.plBoqFixtureReady=true;
