import { mountReactHost } from "../../react/host/mount-react-host.js";
import { createClientDocumentTransport } from "./document-transport.js";
import { createNativeTenderDocuments } from "./native-tender-documents.js";
import { createNativeLeadDocuments } from "./native-lead-documents.js";
import { createNativeProcurement } from "./native-procurement.js";
import { createProjectLeadsRepository } from "./native-repository.js";
import {createNativeQuotation} from "./native-quotation.js";
import { createProjectLeadsAccessRepository } from "./access-repository.js";
import { ProjectLeadsRegistry } from "./Registry.js";
import { PROJECT_LEADS_ENABLED,PROJECT_LEADS_LIFECYCLE_ENABLED } from "./registration.js";
import { WORK_MANAGEMENT_WORKSPACE_ID } from "../../workspace-identity.js";

export function createProjectLeadsHost({enabled=PROJECT_LEADS_ENABLED,lifecycleEnabled=PROJECT_LEADS_LIFECYCLE_ENABLED,mount=mountReactHost,createRepository=createProjectLeadsRepository,createAccessRepository=createProjectLeadsAccessRepository,documentBinding=null,nativeTenderDocumentsEnabled=false,nativeLeadDocumentsEnabled=false,nativeProcurementEnabled=false,nativeQuotationEnabled=false}={}){
 let active=null;
 function dispose(){
  const previous=active;active=null;
  previous?.repository.close();
  previous?.accessRepository.close();
  previous?.mounted.dispose();
 }
 function sync({container,auth,api,workspaceId,crmAdminVerified=false,isCurrent=()=>true,initialView=null,onNavigation}={}){
  if(!enabled||!container?.isConnected||!isCurrent()||!auth?.isSignedIn||!auth.userId||workspaceId!==WORK_MANAGEMENT_WORKSPACE_ID){dispose();return null;}
  if(active?.container===container&&active.auth===auth&&active.api===api&&active.userId===auth.userId&&active.workspaceId===workspaceId&&active.crmAdminVerified===crmAdminVerified)return active.mounted;
  dispose();
  const documentTransport=documentBinding?createClientDocumentTransport({...documentBinding,auth,workspaceId,isCurrent}):null;
  const tenderDocuments=nativeTenderDocumentsEnabled?createNativeTenderDocuments({auth,api,workspaceId,isCurrent}):null;
  const leadDocuments=nativeLeadDocumentsEnabled?createNativeLeadDocuments({auth,api,workspaceId,isCurrent}):null;
  const procurement=nativeProcurementEnabled?createNativeProcurement({auth,workspaceId,isCurrent}):null;
  const nativeQuotation=nativeQuotationEnabled?createNativeQuotation({auth,workspaceId,isCurrent}):null;
  const repository=createRepository({auth,api,workspaceId,isCurrent,documentTransport,...(tenderDocuments?{tenderDocuments}:{}),...(leadDocuments?{leadDocuments}:{}),...(procurement?{procurement}:{}),...(nativeQuotation?{nativeQuotation}:{})});
  const accessRepository=createAccessRepository({auth,api,workspaceId,isCurrent});
  try{
   const navigation=onNavigation?{
    initialView,onNavigation,
    register:select=>{
     navigation.select=select;
     if(select&&navigation.pendingView){
      const next=navigation.pendingView;navigation.pendingView=null;select(next);
     }
    },select:null,pendingView:null
   }:null;
   const mounted=mount(container,ProjectLeadsRegistry,{repository,accessRepository,actorUserId:auth.userId,lifecycleEnabled,crmAdminVerified,...(navigation?{navigation}:{})});
   active={container,auth,api,workspaceId,userId:auth.userId,repository,accessRepository,mounted,crmAdminVerified,navigation,isCurrent};
   return mounted;
  }catch(error){repository.close();accessRepository.close();throw error;}
 }
 function select(view){
  if(!active?.isCurrent()||!active.navigation)return null;
  if(!active.navigation.select){active.navigation.pendingView=view;return true;}
  return active.navigation.select(view);
 }
 return {sync,dispose,select};
}
