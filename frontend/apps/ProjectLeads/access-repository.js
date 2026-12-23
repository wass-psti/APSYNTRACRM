import { WORK_MANAGEMENT_WORKSPACE_ID, isWorkspaceId } from "../../workspace-identity.js";
import { PROJECT_LEADS_APPLICATION } from "./registration.js";
export function createProjectLeadsAccessRepository({auth,api,workspaceId,isCurrent=()=>true}={}){
 const actor=auth?.userId;
 let closed=false;
 function check(){
  if(closed||!isCurrent()||!auth?.isSignedIn||!isWorkspaceId(actor)||auth.userId!==actor||workspaceId!==WORK_MANAGEMENT_WORKSPACE_ID||typeof api?.rpc!=="function")throw Error("Project Leads management context changed.");
 }
 function validRow(row){
  return isWorkspaceId(row?.userId)&&isWorkspaceId(row?.projectUserId)&&PROJECT_LEADS_APPLICATION.roles.includes(row.role)&&typeof row.enabled==="boolean"&&Number.isInteger(row.revision)&&row.revision>0;
 }
 async function snapshot(kind){
  check();
  const result=await api.rpc("project_leads_"+kind+"_snapshot_v1",{p_workspace_id:workspaceId});
  check();
  if(result?.contract!=="project-leads-"+kind+"-v1"||result.workspaceId!==workspaceId||result.actorCrmId!==actor||!Array.isArray(result.assignments)||!result.assignments.every(validRow))throw Error("Invalid Project Leads management snapshot.");
  if(new Set(result.assignments.map(row=>row.userId)).size!==result.assignments.length||
   new Set(result.assignments.map(row=>row.projectUserId)).size!==result.assignments.length)
   throw Error("Duplicate Project Leads membership mapping.");
  return result.assignments;
 }
 async function change(kind,row,value){
  check();
  if(!validRow(row)||row.userId===actor||(kind==="access"?typeof value!=="boolean":!PROJECT_LEADS_APPLICATION.roles.includes(value)))throw Error("Invalid Project Leads membership change.");
  const args={p_workspace_id:workspaceId,p_target_user_id:row.userId,p_expected_revision:row.revision};
  if(kind==="access")args.p_enabled=value;else args.p_role=value;
  const result=await api.rpc("project_leads_set_"+kind+"_v1",args);
  check();
  if(result?.contract!=="project-leads-membership-change-v1"||result.workspaceId!==workspaceId||!validRow(result)||result.userId!==row.userId||result.projectUserId!==row.projectUserId||result.role!==(kind==="role"?value:row.role)||result.enabled!==(kind==="access"?value:row.enabled)||result.revision!==row.revision+Number(kind==="access"?value!==row.enabled:value!==row.role))throw Error("Invalid Project Leads membership acknowledgement.");
  return result;
 }
 check();
 return {close(){closed=true;},accessSnapshot:()=>snapshot("access"),roleSnapshot:()=>snapshot("role"),setAccess:(row,enabled)=>change("access",row,enabled),setRole:(row,role)=>change("role",row,role)};
}
