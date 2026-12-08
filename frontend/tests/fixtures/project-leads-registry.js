import {createProjectLeadsHostSync} from "../../project-leads-host.js";
import {WORK_MANAGEMENT_WORKSPACE_ID as workspaceId} from "../../workspace-identity.js";

const userId="30000000-0000-4000-8000-000000000001";
const target="30000000-0000-4000-8000-000000000002";
const id="20000000-0000-4000-8000-000000000001";
const second="20000000-0000-4000-8000-000000000002";
const auth={isSignedIn:true,userId};
const calls=[];
let actorRole="admin";
let row={userId:target,projectUserId:second,name:"Fixture Member",role:"viewer",enabled:false,revision:1};
let hold=false,release=null;
const api={async rpc(name,args){
 calls.push({name,args});
 if(hold&&name==="project_leads_registry_v1"){hold=false;await new Promise(resolve=>{release=resolve;});release=null;}
 if(name==="project_leads_role_snapshot_v1"){
  if(actorRole!=="admin")throw Error("Denied");
  return {contract:"project-leads-role-v1",workspaceId,actorCrmId:userId,assignments:[{...row}]};
 }
 if(name==="project_leads_set_role_v1"){
  if(actorRole!=="admin"||args.p_expected_revision!==row.revision||Object.hasOwn(args,"p_enabled"))throw Error("Stale or invalid role change");
  row={...row,role:args.p_role,revision:row.revision+1};
  return {...row,contract:"project-leads-membership-change-v1",workspaceId};
 }
 const base={workspaceId,crmUserId:userId,actor:{id,name:"Fixture Actor",role:actorRole,commercial:["admin","sales_estimator"].includes(actorRole)}};
 if(name==="project_leads_configuration_v1")return {...base,contract:"project-leads-configuration-v1",stages:[{key:"open",label:"Open"}],types:[{key:"project",label:"Project"}],sources:[{key:"email",label:"Email"}],lostReasons:[],currencies:[],assignees:[{id:second,name:"Fixture Member"}]};
 if(name==="project_leads_client_detail_v1")return {...base,contract:"project-leads-client-detail-v1",client:{id:args.p_client_id,name:"Fixture Client",address:"Fixture Address",notes:"Client note",preferredCurrencyCode:"PHP"},metrics:{leadCount:1,quoteCount:1,acceptedQuoteCount:1,quoteWinRateCount:100,...(base.actor.commercial?{quotedValue:"100.0000",wonValue:"100.0000",quoteWinRateValue:100,quoteValuesByCurrency:[{currencyCode:"PHP",quoteCount:1,acceptedQuoteCount:1,quotedValue:"100.0000",wonValue:"100.0000",quoteWinRateValue:100}]}:{})}};
 if(name==="project_leads_client_records_v1")return {...base,contract:"project-leads-client-records-v1",clientId:args.p_client_id,kind:args.p_kind,items:[{id:second,name:"Fixture "+args.p_kind,leadName:"First Lead",...(base.actor.commercial?{grandTotal:"100.0000",amount:"100.0000"}:{})}],nextCursor:null};
 if(name==="project_leads_clients_v1")return {...base,contract:"project-leads-clients-v1",items:[{id,name:"Fixture Client",industry:"Automation",preferredCurrencyCode:"PHP",preferredLanguage:"English"}],nextCursor:null};
 if(["project_leads_registry_v1","project_leads_registry_filtered_v1"].includes(name)){
  const updatedAt="2026-12-01T00:00:00Z";
  const item={id:args.p_cursor_id?second:id,name:args.p_cursor_id?"Second Lead":"First Lead",leadNo:"PL-001",client:{name:"Fixture Client"},stage:{key:"open",label:"Open"},priority:"High",dueDate:new Date().toISOString().slice(0,10),timelineStart:"2026-12-01",timelineEnd:"2026-12-31",updatedAt};
  return {...base,contract:"project-leads-registry-v1",items:[item],nextCursor:args.p_cursor_id?null:{id,updatedAt}};
 }
 throw Error("Unexpected RPC "+name);
}};
const container=document.querySelector("#pl-root");
const sync=createProjectLeadsHostSync({enabled:true});
const input={container,auth,api,workspaceId};
window.plFixture={
 calls,async open(role="admin"){await sync();actorRole=role;return sync(input);},
 same:()=>sync(input),switchWorkspace:()=>sync({...input,workspaceId:second}),
 holdNext(){hold=true;},pending:()=>typeof release==="function",
 release(){release?.();},bumpRevision(){row={...row,revision:row.revision+1};},
 membership:()=>({...row}),signOut(){auth.isSignedIn=false;return sync(input);}
};
window.plFixtureReady=true;
