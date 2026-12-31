import {sidebarPilotGroups,renderSidebarPilotGroup} from "../../app-sidebar-pilot.js";
import {parseProjectLeadsView,projectLeadsHref} from "../../apps/ProjectLeads/navigation.js";
import {createProjectLeadsHostSync} from "../../project-leads-host.js";
import {WORK_MANAGEMENT_WORKSPACE_ID as workspaceId} from "../../workspace-identity.js";
import {startPageMarks} from "../../page-marks.js";

const userId="30000000-0000-4000-8000-000000000001";
const target="30000000-0000-4000-8000-000000000002";
const id="20000000-0000-4000-8000-000000000001";
const second="20000000-0000-4000-8000-000000000002";
const auth={isSignedIn:true,userId};
const calls=[];
const lifecycle=new URLSearchParams(location.search).get("lifecycle")==="1";
const drawerUi=new URLSearchParams(location.search).has("drawerUi");
if(drawerUi){
 const css=document.createElement("link");
 css.rel="stylesheet";css.href="../../apsyntra-styles.bundle.css";document.head.append(css);
}
const engineering=new URLSearchParams(location.search).get("engineering")==="1";
const crmSidebar=new URLSearchParams(location.search).has("crmSidebar");
const navigation=new URLSearchParams(location.search).get("navigation")==="1";
const engineeringLifecycle=new URLSearchParams(location.search).get("engineeringLifecycle")==="1";
const engineeringRows=new Map();
const leadRows=new Map([[id,{id,name:"First Lead",leadNo:"LD-2026-0001",version:1,client:{id,name:"Fixture Client"},type:{key:"project",label:"Project"},source:{key:"email",label:"Email"},stage:{key:"open",label:"Open"},priority:"normal",assignees:[{userId:second,name:"Fixture Member",roleOnLead:"contributor"}],checklistCount:2,checklistDoneCount:0}]]);
let actorRole="admin";
if(navigation){leadRows.set(id,{...leadRows.get(id),stage:{key:"handed_over",label:"Handed over"}});leadRows.set(second,{...leadRows.get(id),id:second,name:"Reopened Lead",leadNo:"LD-2026-0002",stage:{key:"po_received",label:"PO received"}});}
const clients=new Map([[id,{id,name:"Fixture Client",industry:"Automation",address:"Fixture Address",notes:"Client note",preferredCurrencyCode:"PHP",preferredLanguage:"English",version:1}]]);
const records=new Map();let sequence=10;
const newId=()=> "20000000-0000-4000-8000-"+String(sequence++).padStart(12,"0");
function related(client,kind){const key=client+":"+kind;if(!records.has(key))records.set(key,kind==="documents"?[{id:second,name:"Fixture scanned.pdf",category:"OTHER",fileVersion:2,mimeType:"application/pdf",sizeBytes:42,scannedAt:"2026-12-08T00:00:00Z",contentIndexed:true}]:[{id:second,name:"Fixture "+kind,leadName:"First Lead",grandTotal:"100.0000",amount:"100.0000",currencyCode:"PHP",version:1,...(kind==="contacts"?{isPrimary:true}:kind==="sites"?{latitude:0,longitude:123.1}:kind==="leads"?{assigneeCount:1,assignees:[{userId:second,name:"Fixture Member",roleOnLead:"contributor"}]}:kind==="quotes"?{revision:2}: {})}]);return records.get(key);}

let row={userId:target,projectUserId:second,name:"Fixture Member",role:"viewer",enabled:false,revision:1};
let hold=false,release=null;
const api={async rpc(name,args){
 if(name==="project_leads_quotes_v1"&&!crmSidebar)throw Object.assign(Error("Optional quotes RPC not installed"),{code:"PGRST202"});
 if(name==="project_leads_collaboration_v1")throw Object.assign(Error("Optional collaboration RPC not installed"),{code:"PGRST202"});
 if(name==="project_leads_progress_v1")throw Object.assign(Error("Optional progress RPC not installed"),{code:"PGRST202"});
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
 if(crmSidebar&&name==="project_leads_team_v1")return {...base,contract:"project-leads-team-v1",limit:args.p_limit,offset:args.p_offset,count:0,disciplines:[],summary:{activeUsers:0,openLeadAssignments:0,assignedTasks:0,unassignedTasks:0,unavailableAssigneeTasks:0},items:[],unassigned:[]};
 if(crmSidebar&&name==="project_leads_catalog_v1")return {...base,contract:"project-leads-catalog-v1",kind:args.p_kind,limit:args.p_limit,offset:args.p_offset,count:0,items:[],categories:[],suppliers:[],units:[],currencies:[]};
 if(crmSidebar&&name==="project_leads_rfq_v1")return {...base,contract:"project-leads-rfq-v1",limit:args.p_limit,offset:args.p_offset,count:0,items:[]};
 if(crmSidebar&&name==="project_leads_quotes_v1")return {...base,contract:"project-leads-quotes-v1",lead:drawerUi&&args.p_lead_id?{id:args.p_lead_id,version:leadRows.get(args.p_lead_id).version}:null,limit:args.p_limit,offset:args.p_offset,count:0,items:[],followUps:[]};
 if(navigation&&name==="project_leads_native_lead_documents_v1")return {...base,contract:"project-leads-native-lead-documents-v1",leadId:args.p_lead_id,items:[{id:second,fileId:id,filename:"Reference fixture.pdf",category:"OTHER",mimeType:"application/pdf",sizeBytes:42,checksum:"a".repeat(64),fileVersion:1,createdAt:"2026-12-08T00:00:00Z",scannedAt:null,current:true,nativeAvailable:true,contentIndexed:false}],nextCursor:null};
 if(navigation&&name==="project_leads_handover_v1"){const lead=leadRows.get(args.p_lead_id);if(!lead)throw Error("Missing lead");return {...base,contract:"project-leads-handover-v1",lead:structuredClone(lead),editable:false,locked:lead.stage.key==="handed_over",checklist:[],managers:[],quotes:[],orders:[],handover:{id:lead.id,version:1,managerId:null,managerName:"Fixture Member",completedAt:lead.stage.key==="handed_over"?"2026-12-08T00:00:00Z":null},project:{id:lead.id,code:lead.id===id?"PRJ-001":"PRJ-002",status:"ACTIVE"},canComplete:false,canReopen:false,currencies:[],attachments:[],procurement:{blockers:[],generation:null,preview:null},blockers:[]};}
 if(name==="project_leads_configuration_v1")return {...base,contract:"project-leads-configuration-v1",...(engineering?{engineeringWorkspace:true,engineeringLifecycle}:{}),...(crmSidebar?{catalogLifecycle:true}:{}),stages:[{key:"open",label:"Open"},...(lifecycle?[{key:"engineering",label:"Engineering"},{key:"stuck",label:"Stuck"}]:[])],types:[{key:"project",label:"Project"}],sources:[{key:"email",label:"Email"}],lostReasons:[],currencies:[{code:"PHP"},{code:"USD"}],assignees:[{id:second,name:"Fixture Member"},...(drawerUi?[{id:"30000000-0000-4000-8000-000000000005",name:"Ada Fixture"},{id:"30000000-0000-4000-8000-000000000006",name:"Morgan Fixture, a longer assignee label for narrow layouts"}]:[])]};
 if(engineering&&(["project_leads_engineering_v1","project_leads_save_engineering_brief_v1","project_leads_apply_engineering_template_v1"].includes(name)||(engineeringLifecycle&&/project_leads_(create|update)_engineering_(register|visit|deliverable)_v1|project_leads_save_engineering_review_policy_v1/.test(name)))){
  if(actorRole==="viewer")throw Error("Denied");
  const key=args.p_lead_id,lead=leadRows.get(key);if(!lead)throw Error("Missing lead");
  const templates=Array.from({length:7},(_,i)=>({id:"40000000-0000-4000-8000-"+String(i+1).padStart(12,"0"),label:i===0?"PLC upgrade":"Template "+i,key:i===0?"plc_upgrade":"template_"+i,scopeQuestions:["Inspect existing PLC"],defaultSections:["PLC and I/O"],version:1}));
  const state=engineeringRows.get(key)??{brief:{},register:[],visits:[],deliverables:[],required:false};
  let mutation;
  const match=name.match(/^project_leads_(create|update)_engineering_(register|visit|deliverable)_v1$/);
  if(match){
   const [,operation,kind]=match,collection={register:"register",visit:"visits",deliverable:"deliverables"}[kind],rows=state[collection],before=rows.find(row=>row.id===args.p_record_id),f=args.p_fields;
   if(operation==="update"&&before?.version!==args.p_expected_version)throw Error("This record changed. Reload the engineering workspace before saving.");
   const row={...before,...f,id:before?.id??newId(),leadId:key,version:(before?.version??0)+1};
   if(kind==="register")row.resolvedAt=["RESOLVED","CLOSED"].includes(row.status)?before?.resolvedAt??new Date().toISOString():null;
   if(kind==="visit"){row.checklist={items:f.checklist,photoUrls:[...new Set(f.photoUrls)]};row.completedAt=row.status==="COMPLETED"?before?.completedAt??new Date().toISOString():null;}
   if(kind==="deliverable"){
    if(before&&(before.kind!==row.kind||before.revision!==row.revision)){row.status="DRAFT";row.reviewNotes=null;}
    row.reviewedAt=["APPROVED","REJECTED"].includes(row.status)?new Date().toISOString():null;
    if(!row.reviewedAt)row.reviewedById=null;
    if(row.kind==="Technical review"||before?.kind==="Technical review")lead.version++;
   }
   if(before)rows[rows.indexOf(before)]=row;else rows.push(row);
   mutation={kind:collection,id:row.id,leadId:key,version:row.version};engineeringRows.set(key,state);
  }else if(name==="project_leads_save_engineering_review_policy_v1"){
   if(actorRole!=="admin")throw Error("Denied");if(args.p_expected_version!==lead.version)throw Error("Lead changed. Reload before saving.");
   state.required=args.p_required;lead.version++;engineeringRows.set(key,state);
  }else
  if(name!=="project_leads_engineering_v1"){
   if(args.p_expected_version!==lead.version)throw Error("Lead changed. Reload before saving.");
   lead.version++;
   if(name==="project_leads_save_engineering_brief_v1"){
    const f=args.p_fields;state.brief={...f,siteConditions:{notes:f.siteConditions},powerRatings:{notes:f.powerRatings},environment:{notes:f.environment},protocols:[...new Set(f.protocols)]};lead.standards=f.standards;
   }else{
    state.brief.disciplineTemplateId=args.p_template_id;
    if(!state.register.length)state.register.push({id:newId(),leadId:key,kind:"OPEN_QUESTION",title:"Inspect existing PLC",status:"OPEN",version:1});
   }
   engineeringRows.set(key,state);
  }
  return {...base,contract:"project-leads-engineering-v1",lead:{id:key,version:lead.version,...state.brief},overview:structuredClone(lead),offset:0,limit:25,templates,register:state.register,visits:state.visits,deliverables:state.deliverables,counts:{templates:7,register:state.register.length,visits:state.visits.length,deliverables:state.deliverables.length},technicalReview:{required:state.required,signedOff:state.deliverables.some(r=>r.kind==="Technical review"&&r.status==="APPROVED")},progress:{requirementsComplete:state.brief.standards?6:0,requirementsTotal:9,outstandingItems:state.register.filter(r=>!["RESOLVED","CLOSED"].includes(r.status)).length,approvedDeliverables:state.deliverables.filter(r=>r.status==="APPROVED").length,totalDeliverables:state.deliverables.length,completedVisits:state.visits.filter(r=>r.status==="COMPLETED").length},...(mutation?{mutation}:{})};
 }
 if(lifecycle&&["project_leads_lead_overview_v1","project_leads_create_lead_v1","project_leads_update_lead_v1","project_leads_replace_assignees_v1","project_leads_change_stage_v1","project_leads_lead_duplicates_v1"].includes(name)){
  const key=args.p_lead_id;
  if(name==="project_leads_lead_duplicates_v1"){
   const duplicates=args.p_name==="Duplicate fixture lead"?[{id,name:leadRows.get(id).name,leadNo:leadRows.get(id).leadNo,similarityPercent:95}]:[];
   return {...base,contract:"project-leads-lead-duplicates-v1",threshold:0.9,duplicates};
  }
  if(name==="project_leads_lead_overview_v1"){if(!leadRows.has(key))throw Error("Lead not found");return {...base,contract:"project-leads-lead-overview-v1",lead:structuredClone(leadRows.get(key))};}
  if(!base.actor.commercial)throw Error("Denied");
  const before=leadRows.get(key),fields=args.p_fields??{};
  if(name!=="project_leads_create_lead_v1"&&before?.version!==args.p_expected_version)throw Error("Lead changed. Reload before saving.");
  const leadId=key??newId();
  const lead={...before,...fields,id:leadId,version:(before?.version??0)+1,leadNo:before?.leadNo??"LD-2026-0002",
   client:fields.clientId?{id:fields.clientId,name:clients.get(fields.clientId)?.name}:before?.client,
   type:fields.typeKey?{key:fields.typeKey,label:"Project"}:before?.type,source:fields.sourceKey?{key:fields.sourceKey,label:"Email"}:before?.source,
   stage:{key:fields.stageKey??before?.stage.key??"open",label:fields.stageKey??before?.stage.label??"Open"},
   assignees:(args.p_assignees??fields.assignees??before?.assignees??[]).map(item=>({...item,name:"Fixture Member"})),checklistCount:2,checklistDoneCount:0};
  leadRows.set(leadId,lead);
  return {...base,contract:"project-leads-lead-overview-v1",lead:structuredClone(lead)};
 }
 if(name==="project_leads_client_detail_v1"){
  const client=clients.get(args.p_client_id);if(!client)throw Error("Not found");
  return {...base,contract:"project-leads-client-detail-v1",client:{...client},sectionCounts:Object.fromEntries(["contacts","sites","leads","quotes","purchase-orders"].map(kind=>[kind,kind==="leads"&&lifecycle?[...leadRows.values()].filter(row=>row.client.id===client.id).length:related(client.id,kind).length])),documentLibraryMetadata:true,metrics:{leadCount:1,quoteCount:1,acceptedQuoteCount:1,quoteWinRateCount:100,quotedValue:"100.0000",wonValue:"100.0000",quoteWinRateValue:100,quoteValuesByCurrency:[{currencyCode:"PHP",quoteCount:1,acceptedQuoteCount:1,quotedValue:"100.0000",wonValue:"100.0000",quoteWinRateValue:100}]}};
 }
 if(name==="project_leads_client_records_v1")return {...base,contract:"project-leads-client-records-v1",clientId:args.p_client_id,kind:args.p_kind,items:lifecycle&&args.p_kind==="leads"?[...leadRows.values()].filter(row=>row.client.id===args.p_client_id).map(row=>({id:row.id,name:row.name,leadNo:row.leadNo,type:row.type.label,stage:row.stage.label,updatedAt:row.updatedAt,assigneeCount:row.assignees.length,assignees:row.assignees})):related(args.p_client_id,args.p_kind).map(row=>({...row})),nextCursor:null};
 if(name==="project_leads_clients_v1")return {...base,contract:"project-leads-clients-v1",items:[...clients.values()].filter(row=>row.name.toLowerCase().includes((args.p_query??"").toLowerCase())).map(row=>({...row})),nextCursor:null};
 if(name==="project_leads_client_duplicates_v1")return {...base,contract:"project-leads-client-duplicates-v1",duplicates:[...clients.values()].filter(row=>row.name.toLowerCase()===args.p_name.toLowerCase()).map(row=>({id:row.id,name:row.name,industry:row.industry,similarityPercent:100}))};
 if(name==="project_leads_write_client_v1"){
  if(!base.actor.commercial)throw Error("Denied");
  const operation=args.p_operation,clientId=args.p_client_id??newId(),before=clients.get(clientId);
  if(operation!=="create"&&before?.version!==args.p_expected_version)throw Error("Stale version");
  const version=(before?.version??0)+1;
  if(operation==="archive")clients.delete(clientId);else clients.set(clientId,{...before,...args.p_fields,id:clientId,version});
  return {...base,contract:"project-leads-client-mutation-v1",clientId,version,operation,archived:operation==="archive"};
 }
 if(name==="project_leads_write_client_child_v1"){
  if(!base.actor.commercial)throw Error("Denied");
  const {p_client_id:clientId,p_kind:kind,p_operation:operation}=args,items=related(clientId,kind==="contact"?"contacts":"sites");
  const childId=args.p_child_id??newId(),index=items.findIndex(row=>row.id===childId),before=items[index];
  if(operation!=="create"&&before?.version!==args.p_expected_version)throw Error("Stale version");
  const version=(before?.version??0)+1;
  if(operation==="archive")items.splice(index,1);else if(operation==="create")items.push({...args.p_fields,id:childId,version});else items[index]={...before,...args.p_fields,version};
  return {...base,contract:"project-leads-client-child-mutation-v1",clientId,kind,operation,id:childId,version,archived:operation==="archive"};
 }
 if(name==="project_leads_merge_clients_v1"){
  if(!base.actor.commercial)throw Error("Denied");
  const source=clients.get(args.p_source_client_id),target=clients.get(args.p_target_client_id);
  if(source?.version!==args.p_source_version||target?.version!==args.p_target_version)throw Error("Stale version");
  clients.delete(source.id);clients.set(target.id,{...target,version:target.version+1});
  return {...base,contract:"project-leads-client-merge-v1",targetClientId:target.id,archivedSourceClientId:source.id,moved:{}};
 }
 if(["project_leads_registry_v1","project_leads_registry_filtered_v1"].includes(name)){
  if(lifecycle)return {...base,contract:"project-leads-registry-v1",items:[...leadRows.values()].filter(row=>!navigation||!args.p_stage||row.stage.key===args.p_stage).map(row=>({...row,assignees:row.assignees.map(item=>({id:item.userId,name:item.name,roleOnLead:item.roleOnLead}))})),nextCursor:null};
  const updatedAt="2026-12-01T00:00:00Z";
  const item={id:args.p_cursor_id?second:id,name:args.p_cursor_id?"Second Lead":"First Lead",leadNo:"PL-001",client:{name:"Fixture Client"},stage:{key:"open",label:"Open"},priority:"High",dueDate:new Date().toISOString().slice(0,10),timelineStart:"2026-12-01",timelineEnd:"2026-12-31",updatedAt};
  return {...base,contract:"project-leads-registry-v1",items:[item],nextCursor:args.p_cursor_id?null:{id,updatedAt}};
 }
 throw Error("Unexpected RPC "+name);
}};
const container=document.querySelector("#pl-root");
const sync=createProjectLeadsHostSync({enabled:true,lifecycleEnabled:lifecycle,nativeLeadDocumentsEnabled:navigation});
let rail,accepted=location.hash||projectLeadsHref("registry");
const appRoot=container;
if(crmSidebar){
 const shell=document.createElement("div");
 shell.className="shell";shell.id="app";
 rail=document.createElement("aside");rail.className="aps-sidebar";
 container.before(shell);shell.append(rail,container);
 if(drawerUi){
  const root=document.createElement("div");root.id="app";shell.removeAttribute("id");
  shell.before(root);root.append(shell);
 }
 container.id="project-leads-native-host";startPageMarks(document.querySelector("#app"));
 Object.assign(rail.style,{width:"240px",position:"fixed",height:"100vh",overflow:"auto",background:"#fff"});
 container.style.marginLeft="248px";
 if(!location.hash)history.replaceState(null,"",accepted);
 window.addEventListener("hashchange",()=>{
  const view=parseProjectLeadsView(location.hash);
  if(view&&sync.select({view,userId,workspaceId})===false)history.replaceState(null,"",accepted);
 });
}
function receive(data){
 if(!data){rail.replaceChildren();return;}
 if(!data.waiting){
  const href=projectLeadsHref(data.selected);
  const write=data.from&&location.hash===projectLeadsHref(data.from)&&
   (data.mode==="replace"||data.mode==="push"&&accepted===location.hash);
  if(location.hash===href||write){
   if(href!==location.hash)history[data.mode==="push"?"pushState":"replaceState"](null,"",href);
   accepted=href;
  }
 }
 rail.innerHTML=renderSidebarPilotGroup({key:"project-leads",label:"Project Leads",parent:'<a href="#/project-leads">Project Leads</a>',
  active:true,escape:String,chevron:"",group:sidebarPilotGroups({projectLeads:data})["project-leads"]});
}
const input={container:appRoot,auth,api,workspaceId,...(crmSidebar?{onNavigation:receive}:{})};
window.plFixture={
 calls,async open(role="admin"){await sync();actorRole=role;return sync(input);},
 same:()=>sync(input),switchWorkspace:()=>sync({...input,workspaceId:second}),
 holdNext(){hold=true;},pending:()=>typeof release==="function",
 release(){release?.();},bumpRevision(){row={...row,revision:row.revision+1};},
 lead:id=>structuredClone(leadRows.get(id)),bumpLead:id=>{const item=leadRows.get(id);leadRows.set(id,{...item,version:item.version+1});},membership:()=>({...row}),signOut(){auth.isSignedIn=false;return sync(input);}
};
window.plFixtureReady=true;
