import { WORK_MANAGEMENT_WORKSPACE_ID, isWorkspaceId } from "../../workspace-identity.js";

export function createProjectLeadsRepository({auth,api,workspaceId,isCurrent=()=>true}={}){
 const userId=auth?.userId;
 const roles=new Set(["admin","sales_estimator","engineer","viewer"]);
 let actorId=null,role=null,closed=false;
 function check(){
  if(closed||!isCurrent()||!auth?.isSignedIn||!isWorkspaceId(userId)||auth.userId!==userId||workspaceId!==WORK_MANAGEMENT_WORKSPACE_ID||typeof api?.rpc!=="function")throw Error("Project Leads session changed or unavailable.");
 }
 async function request(name,args,contract){
  check();
  const result=await api.rpc(name,{p_workspace_id:workspaceId,...args});
  check();
  if(result?.contract!==contract||result.workspaceId!==workspaceId||result.crmUserId!==userId||!isWorkspaceId(result.actor?.id)||!roles.has(result.actor?.role)||result.actor.commercial!==["admin","sales_estimator"].includes(result.actor.role))throw Error("Unexpected Project Leads signed contract.");
  if(actorId!==null&&(actorId!==result.actor.id||role!==result.actor.role)){closed=true;throw Error("Project Leads access changed. Reopen the application.");}
  actorId=result.actor.id;role=result.actor.role;
  return result;
 }
 function pageArgs(limit,query){
  if(!Number.isInteger(limit)||limit<1||limit>100||typeof query!=="string"||query.length>120)throw Error("Invalid Project Leads page.");
 }
 async function page(name,args,contract){
  const result=await request(name,args,contract);
  if(!Array.isArray(result.items)||result.items.length>args.p_limit||result.items.some(row=>!isWorkspaceId(row?.id)||typeof row.name!=="string")||!(result.nextCursor===null||isWorkspaceId(result.nextCursor?.id)))throw Error("Invalid Project Leads page response.");
  return result;
 }
 check();
 return {
  close(){closed=true;},
  context:()=>request("project_leads_context_v1",{},"project-leads-context-v1"),
  async configuration(){
   const result=await request("project_leads_configuration_v1",{},"project-leads-configuration-v1");
   for(const key of ["stages","types","sources","lostReasons","currencies"])if(!Array.isArray(result[key])||result[key].length>500)throw Error("Project Leads configuration exceeds supported page size.");
   return result;
  },
  registry({limit=25,query="",stage=null,cursor=null}={}){
   pageArgs(limit,query);
   if(cursor&&(!isWorkspaceId(cursor.id)||typeof cursor.updatedAt!=="string"))throw Error("Invalid registry cursor.");
   return page("project_leads_registry_v1",{p_limit:limit,p_query:query,p_stage:stage,p_cursor_at:cursor?.updatedAt??null,p_cursor_id:cursor?.id??null},"project-leads-registry-v1");
  },
  clients({limit=25,query="",cursor=null}={}){
   pageArgs(limit,query);
   if(cursor&&(!isWorkspaceId(cursor.id)||typeof cursor.name!=="string"))throw Error("Invalid client cursor.");
   return page("project_leads_clients_v1",{p_limit:limit,p_query:query,p_cursor_name:cursor?.name??null,p_cursor_id:cursor?.id??null},"project-leads-clients-v1");
  }
 };
}
