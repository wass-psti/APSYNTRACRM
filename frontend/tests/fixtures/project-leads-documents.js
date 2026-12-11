import {createElement as h} from "react";
import {createRoot} from "react-dom/client";
import {RfqQuotationDocuments,RfqWorkspace} from "../../apps/ProjectLeads/RfqWorkspace.js";
import {TenderWorkspace} from "../../apps/ProjectLeads/TenderWorkspace.js";
import {LeadDocumentsWorkspace} from "../../apps/ProjectLeads/LeadDocumentsWorkspace.js";
import {HandoverWorkspace} from "../../apps/ProjectLeads/HandoverWorkspace.js";
import {LeadQuotesWorkspace} from "../../apps/ProjectLeads/LeadQuotesWorkspace.js";
import {ClientDetail} from "../../apps/ProjectLeads/ClientDetail.js";
import {createProjectLeadsRepository} from "../../apps/ProjectLeads/native-repository.js";
import {createClientDocumentTransport} from "../../apps/ProjectLeads/document-transport.js";
import {WORK_MANAGEMENT_WORKSPACE_ID as workspaceId} from "../../workspace-identity.js";
const fixture=window.documentAcceptanceFixture;
if(!fixture)throw Error("Disposable authenticated fixture required.");
const auth={isSignedIn:true,userId:fixture.userId,token:async()=>fixture.token};
const api={async rpc(name,args){
 const response=await fetch("/__document-detail",{method:"POST",headers:{authorization:"Bearer "+await auth.token(),"content-type":"application/json"},body:JSON.stringify({name,args})});
 const data=await response.json();
 if(!response.ok)throw Object.assign(Error(data.message??"Signed detail unavailable."),{code:data.code,status:response.status});
 return data;
}};
const transport=createClientDocumentTransport({auth,workspaceId,endpoint:"/__documents",storageOrigin:fixture.storageOrigin,disposableQuoteDelivery:fixture.quoteLeadId!==undefined});
const repository=createProjectLeadsRepository({auth,api,workspaceId,documentTransport:transport});
const container=document.querySelector("#pl-root");
// Match the actual native registry styling scope for the consolidated RFQ fixture.
if(fixture.lifecycle||fixture.quoteLeadId||fixture.tenderLeadId||fixture.documentsHubLeadId||fixture.handoverLeadId)container.classList.add("project-leads-registry");
const root=createRoot(container);
const actor={role:fixture.quoteRole,commercial:["admin","sales_estimator"].includes(fixture.quoteRole)};
root.render(fixture.handoverLeadId?h(HandoverWorkspace,{repository,leadId:fixture.handoverLeadId,actor,onBusy(){},onSnapshot(){}}):fixture.documentsHubLeadId?h(LeadDocumentsWorkspace,{repository,leadId:fixture.documentsHubLeadId,actor,onBusy(){},onSnapshot(){}}):fixture.tenderLeadId?h(TenderWorkspace,{repository,leadId:fixture.tenderLeadId,actor:{role:fixture.quoteRole,commercial:["admin","sales_estimator"].includes(fixture.quoteRole)}}):fixture.quoteLeadId?h(LeadQuotesWorkspace,{repository,leadId:fixture.quoteLeadId,actor:{role:fixture.quoteRole,commercial:["admin","sales_estimator"].includes(fixture.quoteRole)},onBusy(){},onSnapshot(){}}):fixture.lifecycle?h(RfqWorkspace,{repository}):fixture.rfqId?h(RfqQuotationDocuments,{transport,record:{id:fixture.rfqId,version:fixture.rfqRevision},actor:{role:"admin"}}):h(ClientDetail,{repository,clientId:fixture.clientId,onBack(){},onFilter(){},onOpenClient(){},onOpenLead(){}}));
window.disposeDocumentAcceptance=()=>{repository.close();root.unmount();};
