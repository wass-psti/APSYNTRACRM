import {createElement as h} from "react";
import {createRoot} from "react-dom/client";
import {ClientDetail} from "../../apps/ProjectLeads/ClientDetail.js";
import {createProjectLeadsRepository} from "../../apps/ProjectLeads/native-repository.js";
import {createClientDocumentTransport} from "../../apps/ProjectLeads/document-transport.js";
import {WORK_MANAGEMENT_WORKSPACE_ID as workspaceId} from "../../workspace-identity.js";
const fixture=window.documentAcceptanceFixture;
if(!fixture)throw Error("Disposable authenticated fixture required.");
const auth={isSignedIn:true,userId:fixture.userId,token:async()=>fixture.token};
const api={async rpc(name,args){
 const response=await fetch("/__document-detail",{method:"POST",headers:{authorization:"Bearer "+await auth.token(),"content-type":"application/json"},body:JSON.stringify({name,args})});
 if(!response.ok)throw Error("Signed detail unavailable.");
 return response.json();
}};
const transport=createClientDocumentTransport({auth,workspaceId,endpoint:"/__documents",storageOrigin:fixture.storageOrigin});
const repository=createProjectLeadsRepository({auth,api,workspaceId,documentTransport:transport});
const root=createRoot(document.querySelector("#pl-root"));
root.render(h(ClientDetail,{repository,clientId:fixture.clientId,onBack(){},onFilter(){},onOpenClient(){},onOpenLead(){}}));
window.disposeDocumentAcceptance=()=>{repository.close();root.unmount();};
