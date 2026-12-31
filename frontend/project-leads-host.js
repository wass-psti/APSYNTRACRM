import {showApplicationLoading} from './board/presentation/loading.js?v=cp-crm-splash-02';
import { PROJECT_LEADS_ENABLED,PROJECT_LEADS_APPLICATION,PROJECT_LEADS_LIFECYCLE_ENABLED } from "./apps/ProjectLeads/registration.js";
import {parseProjectLeadsView} from "./apps/ProjectLeads/navigation.js";
import { WORK_MANAGEMENT_WORKSPACE_ID } from "./workspace-identity.js";

export const PROJECT_LEADS_SECTION=PROJECT_LEADS_APPLICATION.id;
export const PROJECT_LEADS_ROUTE=PROJECT_LEADS_APPLICATION.route;
export const PROJECT_LEADS_HOST_MARKUP='<div id="project-leads-native-host"></div>';

async function loadBundle(container){
 const doc=container.ownerDocument;
 const href=new URL("./apps/ProjectLeads/registry.css?v=cp-crm-app-sidebar-01k-cp-pl-lead-drawer-01-cp-platform-initial-render-01b-perf-01",import.meta.url).href;
 let link=doc.querySelector("link[data-project-leads-styles]");
 if(!link){
  link=doc.createElement("link");link.rel="stylesheet";link.href=href;link.dataset.projectLeadsStyles="";
  link.projectLeadsReady=new Promise((resolve,reject)=>{
   link.addEventListener("load",resolve,{once:true});
   link.addEventListener("error",()=>{link.remove();reject(Error("Project Leads stylesheet unavailable."));},{once:true});
  });
  doc.head.append(link);
 }
 if(link.projectLeadsReady)await link.projectLeadsReady;
 return import("./apps/ProjectLeads/generated/project-leads-react-host.js?v=cp-global-refresh-02f");
}

export function createProjectLeadsHostSync({enabled=PROJECT_LEADS_ENABLED,lifecycleEnabled=PROJECT_LEADS_LIFECYCLE_ENABLED,load=loadBundle,documentBinding=null,nativeTenderDocumentsEnabled=false,nativeLeadDocumentsEnabled=false,nativeProcurementEnabled=false}={}){
 let active=null;
 function dispose(){
  const previous=active;active=null;
  previous?.host?.dispose();
 }
 function sync({container,auth,api,workspaceId,crmAdminVerified=false,isCurrent=()=>true,onNavigation}={}){
  if(!enabled||!container?.isConnected||!auth?.isSignedIn||!auth.userId||
     workspaceId!==WORK_MANAGEMENT_WORKSPACE_ID||!isCurrent()){dispose();return Promise.resolve(false);}
  if(active?.container===container&&active.auth===auth&&active.api===api&&active.userId===auth.userId&&active.workspaceId===workspaceId&&active.crmAdminVerified===crmAdminVerified)return active.ready;
  dispose();
  const request={container,auth,api,userId:auth.userId,workspaceId,crmAdminVerified,isCurrent,host:null,pendingView:null,navigationEnabled:typeof onNavigation==="function",ready:null};
  active=request;
  const valid=()=>active===request&&container.isConnected&&auth.isSignedIn&&auth.userId===request.userId&&isCurrent();
  showApplicationLoading(container);
  request.ready=Promise.resolve().then(async()=>{
   const module=await load(container);
   if(!valid())return false;
   const host=module.createProjectLeadsHost({enabled:true,lifecycleEnabled,...(documentBinding?{documentBinding}:{}),...(nativeTenderDocumentsEnabled?{nativeTenderDocumentsEnabled:true}:{}),...(nativeLeadDocumentsEnabled?{nativeLeadDocumentsEnabled:true}:{}),...(nativeProcurementEnabled?{nativeProcurementEnabled:true}:{})});
   request.host=host;
   const mounted=host.sync({container,auth,api,workspaceId,crmAdminVerified,isCurrent:valid,
    ...(onNavigation?{initialView:request.pendingView??parseProjectLeadsView(container.ownerDocument?.defaultView?.location.hash),
     onNavigation:data=>{if(valid())onNavigation(data,{userId:request.userId,workspaceId});}}:{})
   });
   if(!mounted)return false;
   const ready=await mounted.ready;
   return valid()&&ready===true;
  }).catch(()=>{
   if(valid()){
    dispose();
    container.textContent="Project Leads could not load. Reopen the application to retry.";
   }
   return false;
  });
  return request.ready;
 }
 sync.select=({view,userId,workspaceId})=>{
  const request=active;
  if(!request?.navigationEnabled||!request.container.isConnected||!request.auth.isSignedIn||
     request.auth.userId!==userId||request.userId!==userId||request.workspaceId!==workspaceId)return null;
  if(!request.host){request.pendingView=view;return true;}
  return request.host.select?.(view)??null;
 };
 sync.refreshQuiet=async({userId,workspaceId,canApply=()=>true}={})=>{
  const request=active;
  const valid=()=>active===request&&!!request?.container.isConnected&&request.auth.isSignedIn&&request.auth.userId===userId&&request.userId===userId&&request.workspaceId===workspaceId&&request.isCurrent()&&canApply();
  if(!valid()||!request.host?.refreshQuiet)return false;
  return request.host.refreshQuiet(valid);
 };
 return sync;
}
export const syncProjectLeads=createProjectLeadsHostSync({nativeTenderDocumentsEnabled:true,nativeLeadDocumentsEnabled:true,nativeProcurementEnabled:true});
