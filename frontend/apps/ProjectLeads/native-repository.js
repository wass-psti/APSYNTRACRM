import { WORK_MANAGEMENT_WORKSPACE_ID, isWorkspaceId } from "../../workspace-identity.js";
import {progressSections,checklistStatuses,validateProgress,validateChecklistReceipt} from "./lead-progress.js";
import {collaborationSections,collaborationOps,validateCollaboration,validateCollaborationReceipt} from "./lead-collaboration.js";
import {quoteOperations,validateQuotes,validateQuotePreview,validateQuoteWrite} from "./lead-quotes.js";
import {validateHandover,handoverOperations} from "./lead-handover.js";

function boqPage(id,limit,offset){
 if(!isWorkspaceId(id)||!Number.isInteger(limit)||limit<1||limit>100||!Number.isInteger(offset)||offset<0||offset>2147483647)throw Error("Invalid BOQ page.");
}
const decimal=value=>typeof value==="string"&&/^-?(?:\d+(?:\.\d+)?)(?:e[+-]?\d+)?$/i.test(value);
const optionalDecimal=value=>value===null||decimal(value);
const commercialLineKeys=["buyingPrice","buyingCurrencyCode","priceRecordedAt","stalePrice","costTotal","marginTotal","marginPct"];
function validateBoqSnapshot(snapshot,commercial,limit,offset){
 const t=snapshot?.totals;
 if(!Number.isSafeInteger(snapshot?.version)||snapshot.version<1||typeof snapshot.currencyCode!=="string"||
  typeof snapshot.calculatedAt!=="string"||!Number.isInteger(snapshot.staleDays)||snapshot.staleDays<1||
  snapshot.limit!==limit||snapshot.offset!==offset||!Number.isSafeInteger(snapshot.lineCount)||snapshot.lineCount<0||
  !Array.isArray(snapshot.lines)||snapshot.lines.length!==Math.min(limit,Math.max(0,snapshot.lineCount-offset))||
  !t||!decimal(t.sellingTotal)||!["priced","pending","missingFx"].every(k=>Number.isSafeInteger(t[k])&&t[k]>=0)||
  t.priced+t.pending+t.missingFx!==snapshot.lineCount||t.ready!==(snapshot.lineCount>0&&t.pending===0&&t.missingFx===0))throw Error("Invalid BOQ snapshot.");
 if(commercial?(!decimal(snapshot.markupPct)||!["costTotal","marginTotal","marginPct"].every(k=>decimal(t[k]))):
  (Object.hasOwn(snapshot,"markupPct")||["costTotal","marginTotal","marginPct"].some(k=>Object.hasOwn(t,k))))throw Error("Invalid BOQ commercial projection.");
 for(const line of snapshot.lines){
  if(!isWorkspaceId(line?.id)||!Number.isSafeInteger(line.version)||line.version<1||!Number.isInteger(line.position)||
   typeof line.description!=="string"||!decimal(line.quantity)||!isWorkspaceId(line.unit?.id)||typeof line.unit.label!=="string"||
   !["PRICED","PENDING_PRICE","MISSING_FX"].includes(line.pricingState)||!optionalDecimal(line.sellingUnitPrice)||!optionalDecimal(line.sellingTotal)||
   (line.pricingState==="PRICED")!==(line.sellingUnitPrice!==null&&line.sellingTotal!==null))throw Error("Invalid BOQ line.");
  if(commercial?(!optionalDecimal(line.buyingPrice)||!["costTotal","marginTotal","marginPct"].every(k=>optionalDecimal(line[k]))||typeof line.stalePrice!=="boolean"):
   commercialLineKeys.some(k=>Object.hasOwn(line,k)))throw Error("Invalid BOQ line commercial projection.");
 }
}

// Validate RFQ responses at the existing signed repository boundary.
const rfqStatuses=["DRAFT","SENT","REPLIED","APPLIED","CANCELLED"];
const rfqVersion=value=>Number.isSafeInteger(value)&&value>0;
function rfqIds(values,max){
 return Array.isArray(values)&&values.length>=1&&values.length<=max&&values.every(isWorkspaceId)&&new Set(values).size===values.length;
}
function validateRfqRecord(row,detail=false){
 if(!isWorkspaceId(row?.id)||!isWorkspaceId(row.leadId)||!isWorkspaceId(row.supplierId)||row.lead?.id!==row.leadId||row.supplier?.id!==row.supplierId||
  !rfqVersion(row.version)||!rfqVersion(row.lead.version)||typeof row.lead.name!=="string"||typeof row.supplier.name!=="string"||
  typeof row.rfqNo!=="string"||!rfqStatuses.includes(row.status)||typeof row.overdue!=="boolean"||!Number.isSafeInteger(row.lineCount)||row.lineCount<0)
  throw Error("Invalid RFQ record.");
 if(detail){
  if(!Array.isArray(row.lines)||row.lines.length!==row.lineCount||!Array.isArray(row.history)||!row.sourceVersions||typeof row.sourceVersions!=="object"||Array.isArray(row.sourceVersions)||
   row.lines.some(line=>!isWorkspaceId(line?.id)||line.rfqId!==row.id||(line.boqLineId!==null&&!isWorkspaceId(line.boqLineId))||!rfqVersion(line.version)||typeof line.description!=="string"||!decimal(line.quantity)||typeof line.unit!=="string"||!optionalDecimal(line.quotedPrice))||
   new Set(row.lines.map(line=>line.id)).size!==row.lines.length||Object.entries(row.sourceVersions).some(([id,version])=>!isWorkspaceId(id)||!rfqVersion(version)))
   throw Error("Invalid RFQ detail.");
 }
 return row;
}

// RFQ application uses identity and revision fields only, not browser prices.
const applicationKeys=["rfqId","rfqVersion","quotationLineId","quotationLineVersion","boqLineId","boqVersion"];
const applicationFingerprint=value=>typeof value==="string"&&/^[0-9a-f]{32}$/.test(value);
function applicationSelection(selection){
 if(!Array.isArray(selection)||selection.length<1||selection.length>200||
  selection.some(row=>!row||typeof row!=="object"||Object.keys(row).length!==6||
   !applicationKeys.every(key=>key.endsWith("Id")?isWorkspaceId(row[key]):rfqVersion(row[key])&&row[key]<=2147483647))||
  new Set(selection.map(row=>row.boqLineId)).size!==selection.length||
  new Set(selection.map(row=>row.quotationLineId)).size!==selection.length||
  new Set(selection.map(row=>row.rfqId)).size>50)throw Error("Invalid RFQ application selection.");
 return selection.map(row=>Object.fromEntries(applicationKeys.map(key=>[key,row[key]])));
}
function validateRfqApplication(result,leadId,leadVersion,selection,operation,preview=null){
 const invalid=()=>{throw Error("Invalid RFQ application response. Refresh before retrying.");};
 if(!result?.actor?.commercial||result.leadId!==leadId||result.leadVersion!==leadVersion||
  result.operation!==operation||result.syncCatalog!==false||!applicationFingerprint(result.fingerprint)||
  typeof result.currencyCode!=="string"||!result.currencyCode||typeof result.calculationDate!=="string"||
  !/^\d{4}-\d{2}-\d{2}$/.test(result.calculationDate)||!Array.isArray(result.offers)||
  result.offers.length!==selection.length||new Set(result.offers.map(row=>row?.boqLineId)).size!==selection.length)invalid();
 for(const selected of selection){
  const offer=result.offers.find(row=>row?.boqLineId===selected.boqLineId);
  if(!offer||!applicationKeys.every(key=>offer[key]===selected[key])||offer.state!=="READY"||
   offer.sourceVersion!==selected.boqVersion||!isWorkspaceId(offer.supplierId)||typeof offer.supplier!=="string"||
   typeof offer.rfqNo!=="string"||typeof offer.description!=="string"||!decimal(offer.quantity)||
   !["quotedPrice","normalizedUnitPrice","normalizedTotal","exactNormalizedUnitPrice","exactNormalizedTotal"].every(key=>decimal(offer[key]))||
   typeof offer.quotedCurrencyCode!=="string"||!offer.quotedCurrencyCode||!optionalDecimal(offer.currentBuyingPrice)||
   !(offer.currentBuyingCurrencyCode===null||typeof offer.currentBuyingCurrencyCode==="string")||
   !(offer.currentSupplierId===null||isWorkspaceId(offer.currentSupplierId)))invalid();
 }
 if(operation==="apply"){
  const totals=result.totals;
  if(!preview||result.fingerprint!==preview.fingerprint||result.currencyCode!==preview.currencyCode||
   result.calculationDate!==preview.calculationDate||result.version!==leadVersion+1||result.updatedCount!==selection.length||
   !isWorkspaceId(result.revisionId)||!totals||!["costTotal","sellingTotal","marginTotal","marginPct"].every(key=>decimal(totals[key]))||
   !["priced","pending","missingFx"].every(key=>Number.isSafeInteger(totals[key])&&totals[key]>=0)||typeof totals.ready!=="boolean")invalid();
  for(const offer of result.offers){
   const previous=preview.offers.find(row=>row.boqLineId===offer.boqLineId);
   if(!previous||!["supplierId","quotedPrice","quotedCurrencyCode","exactNormalizedUnitPrice","exactNormalizedTotal","normalizedUnitPrice","normalizedTotal","currentBuyingPrice","currentBuyingCurrencyCode","currentSupplierId"].every(key=>offer[key]===previous[key]))invalid();
  }
 }
 return result;
}

export function createProjectLeadsRepository({auth,api,workspaceId,isCurrent=()=>true,documentTransport=null,tenderDocuments=null,leadDocuments=null,procurement=null}={}){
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
  if(actorId!==null&&(actorId!==result.actor.id||role!==result.actor.role)){closed=true;throw Object.assign(Error("Project Leads access changed. Reopen the application."),{code:"PL_ACCESS_CHANGED"});}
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
 function validateMutation(operation,id,version,fields){
  if(!["create","update","archive"].includes(operation)||!fields||typeof fields!=="object"||Array.isArray(fields)||(operation==="create"?(id!==null||version!==null):(!isWorkspaceId(id)||!Number.isInteger(version)||version<1)))throw Error("Invalid client mutation.");
 }
 function leadArgs(id,version){
  if(!isWorkspaceId(id)||!Number.isInteger(version)||version<1)throw Error("Invalid lead revision.");
  return {p_lead_id:id,p_expected_version:version};
 }
 function fieldsObject(fields){
  if(!fields||typeof fields!=="object"||Array.isArray(fields))throw Error("Invalid lead fields.");
  return fields;
 }
 async function leadResult(name,args,id=null,versions=null){
  const result=await request(name,args,"project-leads-lead-overview-v1"),lead=result.lead;
  if(!isWorkspaceId(lead?.id)||(id&&lead.id!==id)||!Number.isInteger(lead.version)||lead.version<1||typeof lead.name!=="string"||typeof lead.leadNo!=="string"||typeof lead.stage?.key!=="string"||!Array.isArray(lead.assignees)||lead.assignees.some(a=>!isWorkspaceId(a.userId)||typeof a.roleOnLead!=="string")||(versions!==null&&!versions.includes(lead.version)))throw Error("Invalid lead overview response.");
  return result;
 }
 async function engineeringResult(name,args,id,version=null,offset=0,limit=25){
  const result=await request(name,args,"project-leads-engineering-v1"),lead=result.lead,overview=result.overview;
  if(lead?.id!==id||!Number.isInteger(lead.version)||lead.version<1||(version!==null&&lead.version!==version)||
   overview?.id!==id||overview.version!==lead.version||typeof overview.name!=="string"||!Array.isArray(overview.assignees)||
   result.offset!==offset||result.limit!==limit||result.progress?.requirementsTotal!==9||
   !["requirementsComplete","outstandingItems","approvedDeliverables","totalDeliverables","completedVisits"].every(key=>Number.isInteger(result.progress[key])&&result.progress[key]>=0)||
   result.progress.requirementsComplete>9||typeof result.technicalReview?.required!=="boolean"||typeof result.technicalReview?.signedOff!=="boolean")throw Error("Invalid engineering workspace response.");
  for(const key of ["templates","register","visits","deliverables"]){
   if(!Array.isArray(result[key])||result[key].length>limit||!Number.isInteger(result.counts?.[key])||result.counts[key]<result[key].length||
    result[key].some(row=>!isWorkspaceId(row?.id)||(key!=="templates"&&row.leadId!==id)))throw Error("Invalid engineering records.");
  }
  return result;
 }
 async function engineeringMutation(kind,id,recordId,version,fields){
  if(!["register","visit","deliverable"].includes(kind)||!isWorkspaceId(id)||(recordId===null?version!==null:(!isWorkspaceId(recordId)||!Number.isInteger(version)||version<1)))throw Error("Invalid engineering record revision.");
  const args={p_lead_id:id,p_fields:fieldsObject(fields),...(recordId===null?{}:{p_record_id:recordId,p_expected_version:version})};
  const result=await engineeringResult("project_leads_"+(recordId===null?"create":"update")+"_engineering_"+kind+"_v1",args,id);
  const receipt=result.mutation,collection={register:"register",visit:"visits",deliverable:"deliverables"}[kind];
  if(receipt?.kind!==collection||receipt.leadId!==id||!isWorkspaceId(receipt.id)||(recordId!==null&&receipt.id!==recordId)||receipt.version!==(version??0)+1)throw Error("Invalid engineering mutation receipt. Refresh before retrying.");
  const row=result[collection].find(item=>item.id===receipt.id);
  if(row&&row.version!==receipt.version)throw Error("Invalid engineering mutation revision. Refresh before retrying.");
  return result;
 }
 check();
 return {
  close(){closed=true;documentTransport?.close();tenderDocuments?.close();leadDocuments?.close();},
  documents:documentTransport,
  tenderDocuments,
  leadDocuments,
  context:()=>request("project_leads_context_v1",{},"project-leads-context-v1"),
  async configuration(){
   const result=await request("project_leads_configuration_v1",{},"project-leads-configuration-v1");
   for(const key of ["stages","types","sources","lostReasons","currencies","assignees"])if(!Array.isArray(result[key])||result[key].length>500)throw Error("Project Leads configuration exceeds supported page size.");
   return result;
  },
  async teamAvailable(){
   try{await this.team({limit:1});return true;}
   catch(error){check();if(error?.code==="PGRST202")return false;throw error;}
  },
  async team({limit=25,offset=0,query="",discipline=""}={}){
   pageArgs(limit,query);
   if(!Number.isInteger(offset)||offset<0||offset>2147483647||typeof discipline!=="string"||discipline.length>120)throw Error("Invalid team query.");
   const result=await request("project_leads_team_v1",{p_limit:limit,p_offset:offset,p_query:query,p_discipline:discipline},"project-leads-team-v1");
   const count=x=>Number.isSafeInteger(x)&&x>=0;
   const strings=x=>Array.isArray(x)&&x.every(v=>typeof v==="string");
   const task=x=>isWorkspaceId(x?.id)&&isWorkspaceId(x.leadId)&&typeof x.title==="string"&&typeof x.leadNo==="string"&&typeof x.leadName==="string"&&["OPEN","IN_PROGRESS","BLOCKED"].includes(x.status)&&(x.dueDate===null||/^\d{4}-\d{2}-\d{2}$/.test(x.dueDate));
   const lead=x=>isWorkspaceId(x?.id)&&typeof x.leadNo==="string"&&typeof x.name==="string"&&typeof x.stage==="string";
   const list=(x,n,valid)=>Array.isArray(x)&&x.length===Math.min(n,25)&&x.every(valid)&&new Set(x.map(v=>v.id)).size===x.length;
   if(result.limit!==limit||result.offset!==offset||!count(result.count)||!strings(result.disciplines)||!result.summary||
    !["activeUsers","openLeadAssignments","assignedTasks","unassignedTasks","unavailableAssigneeTasks"].every(k=>count(result.summary[k]))||
    result.count>result.summary.activeUsers||!list(result.unassigned,result.summary.unassignedTasks,task)||
    !Array.isArray(result.items)||result.items.length!==Math.min(limit,Math.max(0,result.count-offset))||
    new Set(result.items.map(x=>x?.id)).size!==result.items.length)throw Error("Invalid team response.");
   for(const row of result.items){
    if(!isWorkspaceId(row?.id)||typeof row.name!=="string"||!(row.jobTitle===null||typeof row.jobTitle==="string")||
     !strings(row.disciplines)||typeof row.role?.key!=="string"||typeof row.role?.name!=="string"||
     !count(row.openLeadCount)||!count(row.outstandingTaskCount)||!list(row.leads,row.openLeadCount,lead)||!list(row.tasks,row.outstandingTaskCount,task)||
     (discipline&&!row.disciplines.includes(discipline)))throw Error("Invalid team member response.");
   }
   return result;
  },
  registry({limit=25,query="",stage=null,cursor=null,filters={}}={}){
   pageArgs(limit,query);
   if(cursor&&(!isWorkspaceId(cursor.id)||typeof cursor.updatedAt!=="string"))throw Error("Invalid registry cursor.");
   const keys=["typeKey","sourceKey","clientId","assigneeId","fromDate","toDate","stuck","inactiveDays"];
   if(!filters||typeof filters!=="object"||Array.isArray(filters)||Object.keys(filters).some(key=>!keys.includes(key)))throw Error("Invalid registry filters.");
   const selected=Object.fromEntries(Object.entries(filters).filter(([,value])=>value!==""&&value!==null&&value!==undefined));
   for(const key of ["clientId","assigneeId"])if(selected[key]&&!isWorkspaceId(selected[key]))throw Error("Invalid registry identity filter.");
   for(const key of ["typeKey","sourceKey"])if(selected[key]&&(typeof selected[key]!=="string"||selected[key].length>64))throw Error("Invalid registry definition filter.");
   for(const key of ["fromDate","toDate"])if(selected[key]&&!/^\d{4}-\d{2}-\d{2}$/.test(selected[key]))throw Error("Invalid registry date filter.");
   if(selected.fromDate&&selected.toDate&&selected.fromDate>selected.toDate)throw Error("Invalid registry date range.");
   if(selected.stuck&&!["true","false"].includes(selected.stuck))throw Error("Invalid stuck filter.");
   if(selected.inactiveDays!==undefined){
    const days=Number(selected.inactiveDays);
    if(!Number.isInteger(days)||days<1||days>2147483647)throw Error("Invalid inactivity filter.");
    selected.inactiveDays=days;
   }
   const args={p_limit:limit,p_query:query,p_stage:stage,p_cursor_at:cursor?.updatedAt??null,p_cursor_id:cursor?.id??null};
   return Object.keys(selected).length?page("project_leads_registry_filtered_v1",{...args,p_filters:selected},"project-leads-registry-v1"):page("project_leads_registry_v1",args,"project-leads-registry-v1");
  },
  async clientDetail(clientId){
   if(!isWorkspaceId(clientId))throw Error("Invalid client identity.");
   const result=await request("project_leads_client_detail_v1",{p_client_id:clientId},"project-leads-client-detail-v1");
   if(result.client?.id!==clientId||typeof result.client.name!=="string"||!result.metrics||typeof result.metrics!=="object")throw Error("Invalid client detail response.");
   if(result.sectionCounts!==undefined&&(!result.sectionCounts||typeof result.sectionCounts!=="object"||["contacts","sites","leads","quotes","purchase-orders"].some(key=>!Number.isSafeInteger(result.sectionCounts[key])||result.sectionCounts[key]<0)))throw Error("Invalid client section counts.");
   if(result.documentLibraryMetadata!==undefined&&typeof result.documentLibraryMetadata!=="boolean")throw Error("Invalid client document capability.");
   return result;
  },
  async clientRecords(clientId,kind,{limit=25,cursor=null}={}){
   pageArgs(limit,"");
   if(!isWorkspaceId(clientId)||!["contacts","sites","leads","quotes","purchase-orders","documents"].includes(kind)||(cursor&&!isWorkspaceId(cursor.id)))throw Error("Invalid client records request.");
   const result=await page("project_leads_client_records_v1",{p_client_id:clientId,p_kind:kind,p_limit:limit,p_cursor_id:cursor?.id??null},"project-leads-client-records-v1");
   if(result.clientId!==clientId||result.kind!==kind)throw Error("Invalid client records scope.");
   if(kind==="leads"&&result.items.some(row=>row.assignees!==undefined&&(!Array.isArray(row.assignees)||row.assignees.length>100||!Number.isSafeInteger(row.assigneeCount)||row.assigneeCount<row.assignees.length||row.assignees.some(a=>!isWorkspaceId(a.userId)||typeof a.name!=="string"||typeof a.roleOnLead!=="string"))))throw Error("Invalid client lead assignments.");
   if(kind==="documents"&&result.items.some(row=>!Number.isSafeInteger(row.sizeBytes)||row.sizeBytes<0||!Number.isSafeInteger(row.fileVersion)||row.fileVersion<1||typeof row.category!=="string"||typeof row.mimeType!=="string"||typeof row.scannedAt!=="string"||typeof row.contentIndexed!=="boolean"))throw Error("Invalid client document metadata.");
   return result;
  },
  async clientDuplicates(name,excludedClientId=null){
   if(typeof name!=="string"||!name.trim()||name.length>200||(excludedClientId!==null&&!isWorkspaceId(excludedClientId)))throw Error("Invalid client name.");
   const result=await request("project_leads_client_duplicates_v1",{p_name:name,p_excluded_client_id:excludedClientId},"project-leads-client-duplicates-v1");
   if(!Array.isArray(result.duplicates)||result.duplicates.length>5||result.duplicates.some(row=>!isWorkspaceId(row.id)||typeof row.name!=="string"))throw Error("Invalid duplicate response.");
   return result;
  },
  async writeClient(operation,{id=null,version=null,fields={}}={}){
   validateMutation(operation,id,version,fields);
   const result=await request("project_leads_write_client_v1",{p_operation:operation,p_client_id:id,p_expected_version:version,p_fields:fields},"project-leads-client-mutation-v1");
   if(!isWorkspaceId(result.clientId)||(id&&result.clientId!==id)||result.version!==(version??0)+1||result.operation!==operation||result.archived!==(operation==="archive"))throw Error("Invalid client mutation response.");
   return result;
  },
  async writeClientChild(clientId,kind,operation,{id=null,version=null,fields={}}={}){
   validateMutation(operation,id,version,fields);
   if(!isWorkspaceId(clientId)||!["contact","site"].includes(kind))throw Error("Invalid client record.");
   const result=await request("project_leads_write_client_child_v1",{p_client_id:clientId,p_kind:kind,p_operation:operation,p_child_id:id,p_expected_version:version,p_fields:fields},"project-leads-client-child-mutation-v1");
   if(result.clientId!==clientId||result.kind!==kind||!isWorkspaceId(result.id)||(id&&result.id!==id)||result.version!==(version??0)+1||result.operation!==operation||result.archived!==(operation==="archive"))throw Error("Invalid client record mutation response.");
   return result;
  },
  async mergeClients(source,target,sourceVersion,targetVersion){
   if(!isWorkspaceId(source)||!isWorkspaceId(target)||source===target||![sourceVersion,targetVersion].every(v=>Number.isInteger(v)&&v>0))throw Error("Invalid client merge.");
   const result=await request("project_leads_merge_clients_v1",{p_source_client_id:source,p_target_client_id:target,p_source_version:sourceVersion,p_target_version:targetVersion},"project-leads-client-merge-v1");
   if(result.targetClientId!==target||result.archivedSourceClientId!==source)throw Error("Invalid client merge response.");
   return result;
  },
  writeEngineeringRegister(id,recordId,version,fields){return engineeringMutation("register",id,recordId,version,fields);},
  writeEngineeringVisit(id,recordId,version,fields){return engineeringMutation("visit",id,recordId,version,fields);},
  writeEngineeringDeliverable(id,recordId,version,fields){return engineeringMutation("deliverable",id,recordId,version,fields);},
  saveEngineeringReviewPolicy(id,version,required){
   if(typeof required!=="boolean")throw Error("Invalid review policy.");
   return engineeringResult("project_leads_save_engineering_review_policy_v1",{...leadArgs(id,version),p_required:required},id,version+1);
  },
  engineering(id,{limit=25,offset=0}={}){
   if(!isWorkspaceId(id)||!Number.isInteger(limit)||limit<1||limit>100||!Number.isInteger(offset)||offset<0)throw Error("Invalid engineering page.");
   return engineeringResult("project_leads_engineering_v1",{p_lead_id:id,p_limit:limit,p_offset:offset},id,null,offset,limit);
  },
  saveEngineeringBrief(id,version,fields){
   return engineeringResult("project_leads_save_engineering_brief_v1",{...leadArgs(id,version),p_fields:fieldsObject(fields)},id,version+1);
  },
  applyEngineeringTemplate(id,version,templateId){
   if(!isWorkspaceId(templateId))throw Error("Select an active discipline template.");
   return engineeringResult("project_leads_apply_engineering_template_v1",{...leadArgs(id,version),p_template_id:templateId},id,version+1);
  },
  async boq(id,{limit=25,offset=0}={}){
   boqPage(id,limit,offset);
   const result=await request("project_leads_boq_v1",{p_lead_id:id,p_limit:limit,p_offset:offset},"project-leads-boq-v1");
   validateBoqSnapshot(result,result.actor.commercial,limit,offset);
   if(result.leadId!==id||result.overview?.id!==id||result.overview.version!==result.version||
    !Array.isArray(result.overview.assignees)||typeof result.overview.name!=="string"||typeof result.locked!=="boolean"||
    result.commercial!==result.actor.commercial||!Array.isArray(result.suggestedSections)||result.suggestedSections.some(s=>typeof s!=="string")||
    !Number.isSafeInteger(result.issuedQuotes)||result.issuedQuotes<0)throw Error("Invalid BOQ workspace response.");
   return result;
  },
  async writeBoq(id,version,operation,{lineId=null,lineVersion=null,fields=null,lineIds=null}={}){
   const args=leadArgs(id,version);
   if(!["create","update","archive","reorder"].includes(operation))throw Error("Invalid BOQ operation.");
   if(["update","archive"].includes(operation)&&(!isWorkspaceId(lineId)||!Number.isInteger(lineVersion)||lineVersion<1))throw Error("Invalid BOQ line revision.");
   if(["create","update"].includes(operation))fieldsObject(fields);
   if(operation==="reorder"&&(!Array.isArray(lineIds)||lineIds.length>2000||lineIds.some(x=>!isWorkspaceId(x))||new Set(lineIds).size!==lineIds.length))throw Error("Invalid BOQ order.");
   const result=await request("project_leads_write_boq_v1",{...args,p_operation:operation,p_line_id:lineId,p_line_version:lineVersion,p_fields:fields,p_line_ids:lineIds},"project-leads-boq-v1");
   validateBoqSnapshot(result,result.actor.commercial,25,0);
   const m=result.mutation;
   if(result.leadId!==id||result.version!==version+1||result.overview?.id!==id||result.overview.version!==result.version||!Array.isArray(result.overview.assignees)||m?.leadId!==id||m.version!==result.version||m.operation!==operation||!isWorkspaceId(m.revisionId)||(operation==="reorder"?m.lineId!==null:!isWorkspaceId(m.lineId))||(["update","archive"].includes(operation)&&m.lineId!==lineId))throw Error("Invalid BOQ mutation receipt. Refresh before retrying.");
   if(!Array.isArray(result.units)||!Array.isArray(result.currencies)||!Array.isArray(result.suggestedSections)||typeof result.locked!=="boolean")throw Error("Invalid BOQ mutation workspace. Refresh before retrying.");
   return result;
  },
  async writeBoqCommercial(id,operation,fields,version=null){
   boqPage(id,25,0);fieldsObject(fields);
   if(!["currency","fx","configuration"].includes(operation))throw Error("Invalid BOQ commercial operation.");
   if(operation==="currency")leadArgs(id,version);
   const result=await request("project_leads_write_boq_commercial_v1",{p_lead_id:id,p_operation:operation,p_fields:fields,p_expected_version:operation==="currency"?version:null},"project-leads-boq-v1");
   validateBoqSnapshot(result,result.actor.commercial,25,0);
   const m=result.commercialMutation;
   if(result.leadId!==id||result.overview?.id!==id||result.overview.version!==result.version||!Array.isArray(result.overview.assignees)||m?.leadId!==id||m.version!==result.version||m.operation!==operation||!isWorkspaceId(m.id)||(operation==="currency"&&result.version!==version+1))throw Error("Invalid commercial mutation receipt. Refresh before retrying.");
   if(!Array.isArray(result.units)||!Array.isArray(result.currencies)||!Array.isArray(result.suggestedSections)||typeof result.locked!=="boolean")throw Error("Invalid BOQ workspace. Refresh before retrying.");
   return result;
  },
  async previewBoqImport(id,{text,mapping,hasHeader}){
   boqPage(id,25,0);fieldsObject(mapping);
   if(typeof text!=="string"||text.length>500000||typeof hasHeader!=="boolean")throw Error("Invalid clipboard input.");
   const result=await request("project_leads_boq_import_preview_v1",{p_lead_id:id,p_text:text,p_mapping:mapping,p_has_header:hasHeader},"project-leads-boq-import-preview-v1");
   if(!result.actor.commercial||result.leadId!==id||!Number.isSafeInteger(result.version)||result.version<1||!Number.isInteger(result.count)||result.count<1||result.count>200||!Array.isArray(result.rows)||result.rows.length!==result.count||result.rows.some(row=>typeof row.description!=="string"||!decimal(row.quantity)||typeof row.unit!=="string"||!optionalDecimal(row.buyingPrice)))throw Error("Invalid BOQ import preview.");
   return result;
  },
  async writeBoqBulk(id,version,operation,fields){
   const args=leadArgs(id,version);fieldsObject(fields);
   let payload;
   if(operation==="import"){
    fieldsObject(fields.mapping);
    if(typeof fields.text!=="string"||fields.text.length>500000||typeof fields.hasHeader!=="boolean")throw Error("Invalid clipboard input.");
    payload={p_text:fields.text,p_mapping:fields.mapping,p_has_header:fields.hasHeader};
   }else if(operation==="clone"){
    if(!isWorkspaceId(fields.sourceLeadId)||fields.sourceLeadId===id||typeof fields.includePrices!=="boolean")throw Error("Choose a different source lead.");
    payload={p_source_lead_id:fields.sourceLeadId,p_include_prices:fields.includePrices};
   }else throw Error("Invalid bulk operation.");
   const result=await request("project_leads_write_boq_bulk_v1",{...args,p_operation:operation,...payload},"project-leads-boq-v1");
   validateBoqSnapshot(result,result.actor.commercial,25,0);
   const m=result.bulkMutation;
   if(!result.actor.commercial||result.leadId!==id||result.version!==version+1||result.overview?.id!==id||result.overview.version!==result.version||!Array.isArray(result.overview.assignees)||m?.leadId!==id||m.version!==result.version||m.operation!==operation||!isWorkspaceId(m.revisionId)||!Number.isSafeInteger(m.added)||m.added<1||(operation==="import"&&m.added>200)||!Array.isArray(result.cloneSources)||!Array.isArray(result.units)||!Array.isArray(result.currencies)||!Array.isArray(result.suggestedSections)||typeof result.locked!=="boolean")throw Error("Invalid BOQ bulk receipt. Refresh before retrying.");
   return result;
  },
  // A single signed read detects an installed capability without activating it.
  async rfqAvailable(){
   try{await this.rfqs({limit:1});return true;}
   catch(error){check();if(error?.code==="PGRST202")return false;throw error;}
  },
  async rfqs({id=null,leadId=null,limit=25,offset=0}={}){
   pageArgs(limit,"");
   if((id!==null&&!isWorkspaceId(id))||(leadId!==null&&!isWorkspaceId(leadId))||!Number.isInteger(offset)||offset<0||offset>2147483647)throw Error("Invalid RFQ query.");
   const result=await request("project_leads_rfq_v1",{p_id:id,p_lead_id:leadId,p_limit:limit,p_offset:offset},"project-leads-rfq-v1");
   if(!result.actor.commercial)throw Error("Invalid RFQ commercial response.");
   if(id!==null){
    validateRfqRecord(result.record,true);
    if(result.record.id!==id||(leadId!==null&&result.record.leadId!==leadId))throw Error("Invalid RFQ detail scope.");
   }else{
    if(result.limit!==limit||result.offset!==offset||!Number.isSafeInteger(result.count)||result.count<0||!Array.isArray(result.items)||
     result.items.length!==Math.min(limit,Math.max(0,result.count-offset))||new Set(result.items.map(row=>row?.id)).size!==result.items.length)throw Error("Invalid RFQ page.");
    for(const row of result.items){validateRfqRecord(row);if(leadId!==null&&row.leadId!==leadId)throw Error("Invalid RFQ list scope.");}
   }
   return result;
  },
  // Comparison is a read-only, bounded projection of one explicitly selected BOQ set.
  async compareRfqs({leadId,rfqIds:ids,lineIds}={}){
   if(!isWorkspaceId(leadId)||!rfqIds(ids,50)||!rfqIds(lineIds,200))throw Error("Invalid RFQ comparison selection.");
   const result=await request("project_leads_rfq_compare_v1",{p_lead_id:leadId,p_rfq_ids:ids,p_line_ids:lineIds},"project-leads-rfq-compare-v1");
   if(!result.actor.commercial||result.leadId!==leadId||!rfqVersion(result.leadVersion)||
    typeof result.currencyCode!=="string"||!Number.isInteger(result.minorUnit)||result.minorUnit<0||result.minorUnit>4||
    typeof result.calculationDate!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(result.calculationDate)||
    !Array.isArray(result.lineIds)||result.lineIds.length!==lineIds.length||result.lineIds.some((id,i)=>id!==lineIds[i])||
    !Array.isArray(result.quotations)||result.quotations.length!==ids.length||new Set(result.quotations.map(q=>q?.rfqId)).size!==ids.length)throw Error("Invalid RFQ comparison response.");
   for(const q of result.quotations){
    if(!ids.includes(q.rfqId)||!isWorkspaceId(q.supplierId)||!rfqVersion(q.rfqVersion)||typeof q.rfqNo!=="string"||typeof q.supplier!=="string"||
     !["REPLIED","APPLIED"].includes(q.status)||!Array.isArray(q.lines)||q.lines.length!==lineIds.length||new Set(q.lines.map(line=>line?.boqLineId)).size!==lineIds.length||
     !optionalDecimal(q.completeTotal)||!optionalDecimal(q.exactCompleteTotal)||(q.completeTotal===null)!==(q.exactCompleteTotal===null)||typeof q.lowestComplete!=="boolean"||(q.completeTotal===null&&q.lowestComplete))throw Error("Invalid RFQ comparison quotation.");
    for(const line of q.lines){
     const ready=line.state==="READY";
     if(!lineIds.includes(line.boqLineId)||!rfqVersion(line.boqVersion)||typeof line.description!=="string"||!decimal(line.quantity)||
      !(line.quotationLineId===null?line.quotationLineVersion===null:isWorkspaceId(line.quotationLineId)&&rfqVersion(line.quotationLineVersion))||
      !(line.sourceVersion===null||rfqVersion(line.sourceVersion))||!optionalDecimal(line.quotedQuantity)||!optionalDecimal(line.quotedPrice)||
      !(line.quotedCurrencyCode===null||typeof line.quotedCurrencyCode==="string")||!(line.leadTimeDays===null||Number.isSafeInteger(line.leadTimeDays)&&line.leadTimeDays>=0)||
      !["READY","INCOMPLETE","STALE_SOURCE","INACTIVE_CURRENCY","MISSING_FX"].includes(line.state)||
      !optionalDecimal(line.normalizedUnitPrice)||!optionalDecimal(line.normalizedTotal)||!optionalDecimal(line.exactNormalizedUnitPrice)||!optionalDecimal(line.exactNormalizedTotal)||
      ready!==(line.exactNormalizedUnitPrice!==null&&line.exactNormalizedTotal!==null)||
      ready!==(line.normalizedUnitPrice!==null&&line.normalizedTotal!==null)||typeof line.lowest!=="boolean"||(!ready&&line.lowest)||
      (ready&&(!isWorkspaceId(line.quotationLineId)||line.sourceVersion!==line.boqVersion||line.quotedPrice===null||line.quotedCurrencyCode===null)))throw Error("Invalid RFQ comparison line.");
    }
    const count=q.lines.filter(line=>line.state==="READY").length;
    if(q.comparableCount!==count||(q.completeTotal!==null)!==(count===lineIds.length))throw Error("Invalid RFQ comparison totals.");
   }
   return result;
  },
  // A deliberately invalid preview probes installation without modifying data.
  async rfqApplyAvailable({leadId}={}){
   if(!isWorkspaceId(leadId))throw Error("Invalid RFQ application scope.");
   check();
   try{
    await api.rpc("project_leads_rfq_apply_v1",{p_workspace_id:workspaceId,p_lead_id:leadId,p_expected_version:null,p_operation:"preview",p_selection:[],p_preview_fingerprint:null});
    throw Error("Unexpected RFQ application capability response.");
   }catch(error){
    check();
    if(error?.code==="PGRST202")return false;
    if(error?.code==="22023"&&error.message==="Invalid RFQ application request")return true;
    throw error;
   }
  },
  async previewRfqApplication({leadId,leadVersion,selection}={}){
   leadArgs(leadId,leadVersion);
   const selected=applicationSelection(selection);
   const result=await request("project_leads_rfq_apply_v1",{p_lead_id:leadId,p_expected_version:leadVersion,p_operation:"preview",p_selection:selected,p_preview_fingerprint:null},"project-leads-rfq-apply-v1");
   return validateRfqApplication(result,leadId,leadVersion,selected,"preview");
  },
  async applyRfqPrices({leadId,leadVersion,selection,preview}={}){
   leadArgs(leadId,leadVersion);
   const selected=applicationSelection(selection);
   check();
   if(preview?.contract!=="project-leads-rfq-apply-v1"||preview.workspaceId!==workspaceId||preview.crmUserId!==userId||
    preview.actor?.id!==actorId||preview.actor?.role!==role)throw Error("Review a current quotation application preview.");
   validateRfqApplication(preview,leadId,leadVersion,selected,"preview");
   const result=await request("project_leads_rfq_apply_v1",{p_lead_id:leadId,p_expected_version:leadVersion,p_operation:"apply",p_selection:selected,p_preview_fingerprint:preview.fingerprint},"project-leads-rfq-apply-v1");
   return validateRfqApplication(result,leadId,leadVersion,selected,"apply",preview);
  },
  // Read-only recovery: matching RFQ audits must all name the same immutable revision.
  async reconcileRfqApplication({leadId,leadVersion,selection,preview}={}){
   leadArgs(leadId,leadVersion);
   const selected=applicationSelection(selection);
   check();
   if(preview?.contract!=="project-leads-rfq-apply-v1"||preview.workspaceId!==workspaceId||preview.crmUserId!==userId||
    preview.actor?.id!==actorId||preview.actor?.role!==role)throw Error("Review a current quotation application preview.");
   validateRfqApplication(preview,leadId,leadVersion,selected,"preview");
   const rfqIds=[...new Set(selected.map(row=>row.rfqId))];
   const revisionIds=[];
   const matchKeys=[...applicationKeys,"supplierId","quotedPrice","quotedCurrencyCode","quantity","exactNormalizedUnitPrice","exactNormalizedTotal","currentBuyingPrice","currentBuyingCurrencyCode","currentSupplierId"];
   for(const id of rfqIds){
    const {record}=await this.rfqs({id,leadId});
    const expected=preview.offers.filter(row=>row.rfqId===id);
    const events=record.history.filter(event=>event.action==="rfq.applied"&&event.actorId===preview.actor.id&&
     isWorkspaceId(event.diff?.revisionId)&&event.diff.rfqVersion===expected[0].rfqVersion+1&&event.diff.syncCatalog===false&&
     Array.isArray(event.diff.offers)&&event.diff.offers.length===expected.length&&
     expected.every(offer=>event.diff.offers.some(actual=>matchKeys.every(key=>actual?.[key]===offer[key]))));
    if(events.length!==1)return null;
    revisionIds.push(events[0].diff.revisionId);
   }
   if(new Set(revisionIds).size!==1)return null;
   const revisionId=revisionIds[0];
   const {selected:revision}=await this.boqHistory(leadId,{revisionId});
   if(revision.snapshot.operation!=="rfq.apply"||revision.snapshot.version!==leadVersion+1)return null;
   return {revisionId,version:revision.snapshot.version,updatedCount:selected.length,currencyCode:revision.snapshot.currencyCode,totals:revision.snapshot.totals,recovered:true};
  },
  async writeRfq(operation,{leadId,leadVersion=null,id=null,version=null,supplierIds=null,lineIds=null,replyDueDate=null,currency=null,notes=null,requestId=null}={}){
   const draft=["create","update"].includes(operation),create=operation==="create";
   if(!["create","update","issue","cancel"].includes(operation)||!isWorkspaceId(leadId)||
    (create?(id!==null||version!==null||!isWorkspaceId(requestId)):(!isWorkspaceId(id)||!rfqVersion(version)||requestId!==null)))throw Error("Invalid RFQ mutation identity.");
   if(draft){
    if(!rfqVersion(leadVersion)||!rfqIds(supplierIds,create?100:1)||!rfqIds(lineIds,200)||
     (replyDueDate!==null&&(typeof replyDueDate!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(replyDueDate)))||
     (currency!==null&&(typeof currency!=="string"||!/^[A-Za-z]{3}$/.test(currency)))||(notes!==null&&(typeof notes!=="string"||notes.length>10000)))throw Error("Invalid RFQ draft.");
   }else if([leadVersion,supplierIds,lineIds,replyDueDate,currency,notes].some(value=>value!==null))throw Error("Unexpected RFQ lifecycle fields.");
   const result=await request("project_leads_rfq_write_v1",{p_operation:operation,p_lead_id:leadId,p_lead_version:leadVersion,p_id:id,p_expected_version:version,
    p_supplier_ids:supplierIds,p_line_ids:lineIds,p_reply_due_date:replyDueDate,p_currency:currency,p_notes:notes,p_request_id:requestId},"project-leads-rfq-write-v1");
   const status=draft?"DRAFT":operation==="issue"?"SENT":"CANCELLED";
   if(!result.actor.commercial||result.operation!==operation||result.requestId!==requestId||!Array.isArray(result.records)||result.records.length!==(create?supplierIds.length:1)||
    new Set(result.records.map(row=>row?.id)).size!==result.records.length||new Set(result.records.map(row=>row?.rfqNo)).size!==result.records.length)throw Error("Invalid RFQ receipt. Refresh before retrying.");
   for(const row of result.records){
    validateRfqRecord(row,true);
    if(row.leadId!==leadId||row.version!==(version??0)+1||row.status!==status||(!create&&row.id!==id)||
     (draft&&(row.lead.version!==leadVersion||!supplierIds.includes(row.supplierId)||row.lineCount!==lineIds.length||
      new Set(row.lines.map(line=>line.boqLineId)).size!==lineIds.length||row.lines.some(line=>!lineIds.includes(line.boqLineId)||!rfqVersion(row.sourceVersions[line.boqLineId]))||
      Object.keys(row.sourceVersions).length!==lineIds.length)))throw Error("Invalid RFQ mutation scope. Refresh before retrying.");
   }
   if(draft&&new Set(result.records.map(row=>row.supplierId)).size!==supplierIds.length)throw Error("Invalid RFQ supplier receipt. Refresh before retrying.");
   return result;
  },
  // An empty batch is rejected before locks or writes. This detects the separately installed reply RPC without changing data.
  async rfqReplyAvailable({leadId,id,version}={}){
   if(!isWorkspaceId(leadId)||!isWorkspaceId(id)||!rfqVersion(version))throw Error("Invalid RFQ reply capability scope.");
   check();
   try{
    await api.rpc("project_leads_rfq_reply_v1",{p_workspace_id:workspaceId,p_lead_id:leadId,p_id:id,p_expected_version:version,p_lines:[]});
    throw Error("Unexpected RFQ reply capability response.");
   }catch(error){
    check();
    if(error?.code==="PGRST202")return false;
    if(error?.code==="22023"&&error.message==="Select 1 to 200 reply rows")return true;
    throw error;
   }
  },
  // Missing RPC means the independently installed finalization candidate is inactive.
  async rfqFinalizeAvailable({leadId,id}={}){
   if(!isWorkspaceId(leadId)||!isWorkspaceId(id))throw Error("Invalid RFQ finalization scope.");
   check();
   try{
    await api.rpc("project_leads_rfq_finalize_v1",{p_workspace_id:workspaceId,p_lead_id:leadId,p_id:id,p_expected_version:null});
    throw Error("Unexpected RFQ finalization capability response.");
   }catch(error){
    check();
    if(error?.code==="PGRST202")return false;
    if(error?.code==="22023"&&error.message==="Invalid RFQ finalization revision")return true;
    throw error;
   }
  },
  async finalizeRfq({leadId,id,version}={}){
   if(!isWorkspaceId(leadId)||!isWorkspaceId(id)||!rfqVersion(version))throw Error("Invalid RFQ finalization.");
   const result=await request("project_leads_rfq_finalize_v1",{p_lead_id:leadId,p_id:id,p_expected_version:version},"project-leads-rfq-finalize-v1");
   const row=validateRfqRecord(result.record,true);
   if(!result.actor.commercial||row.id!==id||row.leadId!==leadId||row.status!=="REPLIED"||row.version!==version+1||
    typeof row.replyReceivedAt!=="string"||!Number.isFinite(Date.parse(row.replyReceivedAt))||
    !row.history.some(event=>event.action==="rfq.replied"&&event.actorId===result.actor.id&&event.diff?.rfqVersion===row.version&&event.diff?.previousVersion===version))
    throw Error("Invalid RFQ finalization receipt. Refresh before retrying.");
   return result;
  },
  async saveRfqReply({leadId,id,version,lines}={}){
   if(!isWorkspaceId(leadId)||!isWorkspaceId(id)||!rfqVersion(version)||!Array.isArray(lines)||lines.length<1||lines.length>200||new Set(lines.map(line=>line?.id)).size!==lines.length)throw Error("Invalid RFQ reply.");
   const fields=["quotedPrice","quotedCurrencyCode","quotedLeadTimeDays","supplierNote"];
   const normalizePrice=value=>{
    const [whole,fraction=""]=value.split(".");
    const tail=fraction.replace(/0+$/,"");
    return whole.replace(/^0+(?=\d)/,"")+(tail?"."+tail:"");
   };
   const patches=lines.map(line=>{
    if(!line||!isWorkspaceId(line.id)||!rfqVersion(line.version)||Object.keys(line).some(key=>!["id","version",...fields].includes(key)))throw Error("Invalid RFQ reply row.");
    const patch={id:line.id,version:line.version};
    for(const key of fields){
     if(!Object.hasOwn(line,key)||line[key]===undefined)continue;
     let value=line[key];
     if(value!==null){
      if(key==="quotedPrice"){
       if(typeof value!=="string"||(value.trim()&&!/^\d{1,14}(?:\.\d{1,4})?$/.test(value.trim())))throw Error("Invalid quoted price.");
       value=value.trim()?normalizePrice(value.trim()):null;
      }else if(key==="quotedCurrencyCode"){
       if(typeof value!=="string"||(value.trim()&&!/^[A-Za-z]{3}$/.test(value.trim())))throw Error("Invalid quoted currency.");
       value=value.trim().toUpperCase()||null;
      }else if(key==="quotedLeadTimeDays"){
       if(!Number.isInteger(value)||value<0||value>3650)throw Error("Invalid quoted lead time.");
      }else if(typeof value!=="string"||Array.from(value).length>2000)throw Error("Invalid supplier note.");
     }
     patch[key]=value;
    }
    return patch;
   });
   const result=await request("project_leads_rfq_reply_v1",{p_lead_id:leadId,p_id:id,p_expected_version:version,p_lines:patches},"project-leads-rfq-reply-v1");
   const row=validateRfqRecord(result.record,true);
   if(!result.actor.commercial||row.id!==id||row.leadId!==leadId||row.status!=="SENT"||row.version!==version+1)throw Error("Invalid RFQ reply receipt. Refresh before retrying.");
   for(const patch of patches){
    const saved=row.lines.find(line=>line.id===patch.id);
    if(!saved||saved.version!==patch.version+1||fields.some(key=>Object.hasOwn(patch,key)&&saved[key]!==patch[key]))throw Error("Invalid RFQ reply line receipt. Refresh before retrying.");
   }
   return result;
  },
  async catalog(kind,{id=null,productId=null,query="",limit=25,offset=0}={}){
   pageArgs(limit,query);
   if(!["products","suppliers","supplierProducts","priceHistory"].includes(kind)||(id!==null&&!isWorkspaceId(id))||(productId!==null&&!isWorkspaceId(productId))||!Number.isInteger(offset)||offset<0)throw Error("Invalid catalog query.");
   const result=await request("project_leads_catalog_v1",{p_kind:kind,p_id:id,p_product_id:productId,p_query:query,p_limit:limit,p_offset:offset},"project-leads-catalog-v1");
   if(result.kind!==kind||result.limit!==limit||result.offset!==offset||!Number.isSafeInteger(result.count)||result.count<0||!Array.isArray(result.items)||result.items.length!==Math.min(limit,Math.max(0,result.count-offset))||result.items.some(row=>!isWorkspaceId(row?.id)))throw Error("Invalid catalog result.");
   if(kind==="products"&&result.items.some(row=>typeof row.partNo!=="string"||typeof row.description!=="string"||!Number.isInteger(row.version)||!row.unit||(result.actor.commercial?!optionalDecimal(row.listBuyingPrice):Object.hasOwn(row,"listBuyingPrice")||Object.hasOwn(row,"currencyCode"))))throw Error("Invalid product projection.");
   if(["products","suppliers"].includes(kind)&&["categories","suppliers","units","currencies"].some(key=>!Array.isArray(result[key])))throw Error("Invalid catalog masters.");
   if(kind!=="products"&&!result.actor.commercial)throw Error("Invalid commercial catalog response.");
   return result;
  },
  async writeCatalog(operation,{id=null,version=null,fields={}}={}){
   const ops=["product.create","product.update","product.archive","category.create","category.update","category.archive","supplier.create","supplier.update","supplier.archive","contact.create","contact.update","supplierProduct.save","supplier.reassign"];
   if(!ops.includes(operation)||(["product.create","category.create","supplier.create"].includes(operation)?id!==null||version!==null:!isWorkspaceId(id)||!Number.isInteger(version)||version<1))throw Error("Invalid catalog revision.");
   const result=await request("project_leads_catalog_write_v1",{p_operation:operation,p_id:id,p_expected_version:version,p_fields:fieldsObject(fields)},"project-leads-catalog-write-v1");
   if(!result.actor.commercial||result.operation!==operation||!result.record||typeof result.record!=="object")throw Error("Invalid catalog receipt. Refresh before retrying.");
   return result.record;
  },
  async importCatalog({text,mapping,hasHeader,commit=false}){
   if(typeof text!=="string"||text.length>500000||typeof hasHeader!=="boolean"||typeof commit!=="boolean")throw Error("Invalid clipboard input.");
   const result=await request("project_leads_catalog_import_v1",{p_text:text,p_mapping:fieldsObject(mapping),p_has_header:hasHeader,p_commit:commit},"project-leads-catalog-import-v1");
   if(!result.actor.commercial||result.committed!==commit||!Number.isInteger(result.count)||result.count<1||result.count>200||!Array.isArray(result.rows)||result.rows.length!==result.count)throw Error("Invalid catalog import result.");
   return result;
  },
  async addCatalogBoq(id,version,productId,includePrice){
   if(!isWorkspaceId(productId)||typeof includePrice!=="boolean")throw Error("Choose a product.");
   const result=await request("project_leads_boq_catalog_v1",{...leadArgs(id,version),p_product_id:productId,p_include_price:includePrice},"project-leads-boq-v1");
   validateBoqSnapshot(result,result.actor.commercial,25,0);
   const m=result.catalogMutation;
   if(!result.actor.commercial||result.leadId!==id||result.version!==version+1||result.overview?.id!==id||result.overview.version!==result.version||m?.leadId!==id||m.version!==result.version||m.productId!==productId||!isWorkspaceId(m.lineId)||!isWorkspaceId(m.revisionId))throw Error("Invalid catalog BOQ receipt. Refresh before retrying.");
   return result;
  },
  async boqHistory(id,{limit=25,offset=0,revisionId=null}={}){
   boqPage(id,limit,offset);
   if(revisionId!==null&&!isWorkspaceId(revisionId))throw Error("Invalid BOQ revision identity.");
   const result=await request("project_leads_boq_history_v1",{p_lead_id:id,p_limit:limit,p_offset:offset,p_revision_id:revisionId},"project-leads-boq-history-v1");
   if(result.leadId!==id||result.revisionId!==revisionId||result.limit!==limit||result.offset!==offset||
    !Number.isSafeInteger(result.count)||result.count<0||!Array.isArray(result.items)||result.items.length>limit||
    result.items.length>Math.max(0,result.count-offset))throw Error("Invalid BOQ history response.");
   const validate=(entry,n,o)=>{
    if(!isWorkspaceId(entry?.id)||typeof entry.createdAt!=="string")throw Error("Invalid BOQ revision.");
    validateBoqSnapshot(entry.snapshot,result.actor.commercial,n,o);
   };
   if(revisionId===null){
    if(result.selected!==null)throw Error("Unexpected selected BOQ revision.");
    result.items.forEach(entry=>validate(entry,0,0));
   }else{
    if(result.items.length||result.selected?.id!==revisionId)throw Error("Invalid BOQ revision scope.");
    validate(result.selected,limit,offset);
   }
   return result;
  },
  procurement,
  async generateProcurement(id,version){
   check();if(!procurement)throw Error("Official procurement service is not activated.");
   const value=await procurement.generate(id,version);check();return validateHandover(value,id,version+1);
  },
  async handover(id){
   if(!isWorkspaceId(id))throw Error("Invalid handover lead.");
   try{return validateHandover(await request("project_leads_handover_v1",{p_lead_id:id},"project-leads-handover-v1"),id);}
   catch(error){check();if(error?.code==="PGRST202")return null;throw error;}
  },
  async writeHandover(id,version,operation,fields){
   if(!handoverOperations.includes(operation))throw Error("Invalid handover operation.");
   const result=await request("project_leads_handover_write_v1",{...leadArgs(id,version),p_operation:operation,p_fields:fieldsObject(fields)},"project-leads-handover-v1");
   return validateHandover(result,id,version+1);
  },
  async tenders(id){
   if(!isWorkspaceId(id))throw Error("Invalid tender lead.");
   const result=await request("project_leads_tenders_v1",{p_lead_id:id},"project-leads-tenders-v1");
   if(result.leadId!==id||!Array.isArray(result.items)||result.items.some(row=>!isWorkspaceId(row.id)||row.leadId!==id||!Number.isSafeInteger(row.version)||row.version<1||!["PREPARING","SUBMITTED","WON","LOST"].includes(row.status)||!Array.isArray(row.documents)))throw Error("Invalid tender response.");
   return result.items;
  },
  async writeTender(id,record,version,fields){
   if(!isWorkspaceId(id)||(record===null?version!==null:(!isWorkspaceId(record)||!Number.isSafeInteger(version)||version<1)))throw Error("Invalid tender revision.");
   const result=await request("project_leads_tender_write_v1",{p_lead_id:id,p_id:record,p_expected_version:version,p_fields:fieldsObject(fields)},"project-leads-tender-write-v1");
   if(result.leadId!==id||!isWorkspaceId(result.tender?.id)||result.tender.leadId!==id||(record!==null&&result.tender.id!==record)||result.tender.version!==(version??0)+1)throw Error("Unexpected tender receipt. Refresh before retrying.");
   return result.tender;
  },
  async quotes({leadId=null,quoteId=null,limit=25,offset=0,query=""}={}){
   if((leadId!==null&&!isWorkspaceId(leadId))||(quoteId!==null&&!isWorkspaceId(quoteId))||!Number.isInteger(limit)||limit<1||limit>50||!Number.isInteger(offset)||offset<0||offset>2147483647||typeof query!=="string"||query.length>120)throw Error("Invalid quotation request.");
   const result=await request("project_leads_quotes_v1",{p_lead_id:leadId,p_quote_id:quoteId,p_limit:limit,p_offset:offset,p_query:query},"project-leads-quotes-v1");
   return validateQuotes(result,leadId,quoteId,offset,limit);
  },
  async quotesAvailable(leadId=null){
   try{await this.quotes({leadId,limit:1});return true;}
   catch(error){check();if(error?.code==="PGRST202")return false;throw error;}
  },
  async quoteDraftDocument(id,quoteId,version){
   if(!isWorkspaceId(id)||!isWorkspaceId(quoteId)||!Number.isSafeInteger(version)||version<1)throw Error("Invalid quotation document request.");
   const result=await request("project_leads_quote_draft_document_v1",{p_lead_id:id,p_quote_id:quoteId,p_quote_version:version},"project-leads-quote-draft-document-v1");
   if(result.leadId!==id||result.quote?.id!==quoteId||result.quote.leadId!==id||result.quote.version!==version||result.quote.sentAt!==null||!["DRAFT","PENDING_APPROVAL"].includes(result.quote.status)||["costTotal","markupPct","marginTotal","marginPct"].some(key=>Object.hasOwn(result.quote,key)))throw Error("Invalid quotation document response.");
   return result.quote;
  },
  async quoteConfiguration(id,operation="read",fields={}){
   if(!isWorkspaceId(id)||!["read","tax","policy"].includes(operation))throw Error("Invalid quotation configuration request.");
   const result=await request("project_leads_quote_config_v1",{p_lead_id:id,p_operation:operation,p_fields:fieldsObject(fields)},"project-leads-quote-config-v1");
   if(result.leadId!==id||result.operation!==operation||!result.actor.commercial||!Array.isArray(result.currencies)||!Array.isArray(result.taxRules)||!Array.isArray(result.policy?.followUpDays))throw Error("Invalid quotation configuration response.");
   return result;
  },
  async previewQuote(id,version,fields){
   const result=await request("project_leads_quote_preview_v1",{...leadArgs(id,version),p_fields:fieldsObject(fields)},"project-leads-quote-preview-v1");
   return validateQuotePreview(result,id,version);
  },
  async writeQuote(id,version,operation,recordId,recordVersion,fields){
   if(!quoteOperations.includes(operation)||(operation==="create"?(recordId!==null||recordVersion!==null):(!isWorkspaceId(recordId)||!Number.isSafeInteger(recordVersion)||recordVersion<1)))throw Error("Invalid quotation operation.");
   const result=await request("project_leads_quote_write_v1",{...leadArgs(id,version),p_operation:operation,p_quote_id:recordId,p_quote_version:recordVersion,p_fields:fieldsObject(fields)},"project-leads-quote-write-v1");
   return validateQuoteWrite(result,id,operation,recordId,version);
  },
  async leadCollaboration(id,section,query=""){
   if(!isWorkspaceId(id)||!collaborationSections.includes(section)||typeof query!=="string"||query.length>120)throw Error("Invalid collaboration request.");
   const result=await request("project_leads_collaboration_v1",{p_lead_id:id,p_section:section,p_query:query},"project-leads-collaboration-v1");
   return validateCollaboration(result,id,section);
  },
  async leadCollaborationAvailable(id){
   try{await this.leadCollaboration(id,"activity","");return true;}
   catch(error){check();if(error?.code==="PGRST202")return false;throw error;}
  },
  async writeLeadCollaboration(id,operation,recordId,version,fields){
   if(!isWorkspaceId(id)||!collaborationOps.includes(operation)||(["post","task_create"].includes(operation)?recordId!==null:!isWorkspaceId(recordId))||
    (["edit","pin","task_update"].includes(operation)?(!Number.isInteger(version)||version<1):version!==null))throw Error("Invalid collaboration operation.");
   const result=await request("project_leads_collaboration_write_v1",{p_lead_id:id,p_operation:operation,p_id:recordId,p_expected_version:version,p_fields:fieldsObject(fields)},"project-leads-collaboration-write-v1");
   return validateCollaborationReceipt(result,id,operation,recordId);
  },
  async leadProgress(id,section,offset=0,limit=50){
   if(!isWorkspaceId(id)||!progressSections.includes(section)||!Number.isInteger(offset)||offset<0||offset>2147483647||!Number.isInteger(limit)||limit<1||limit>100||(section==="calendar_export"&&offset!==0))throw Error("Invalid lead progress request.");
   const result=await request("project_leads_progress_v1",{p_lead_id:id,p_section:section,p_offset:offset,p_limit:limit},"project-leads-progress-v1");
   return validateProgress(result,id,section,offset,limit);
  },
  async leadProgressAvailable(id){
   try{await this.leadProgress(id,"checklist",0,1);return true;}
   catch(error){check();if(error?.code==="PGRST202")return false;throw error;}
  },
  async updateLeadChecklist(id,taskId,version,status){
   if(!isWorkspaceId(taskId)||!checklistStatuses.includes(status))throw Error("Invalid checklist update.");
   const result=await request("project_leads_checklist_update_v1",{...leadArgs(id,version),p_task_id:taskId,p_status:status},"project-leads-checklist-update-v1");
   return validateChecklistReceipt(result,id,taskId,version,status);
  },
  async leadOverview(id){
   if(!isWorkspaceId(id))throw Error("Invalid lead identity.");
   return leadResult("project_leads_lead_overview_v1",{p_lead_id:id},id);
  },
  async leadDuplicates(clientId,name,excluded=null){
   if(!isWorkspaceId(clientId)||typeof name!=="string"||!name.trim()||name.length>240||(excluded!==null&&!isWorkspaceId(excluded)))throw Error("Invalid lead duplicate check.");
   const result=await request("project_leads_lead_duplicates_v1",{p_client_id:clientId,p_name:name,p_excluded_lead_id:excluded},"project-leads-lead-duplicates-v1");
   if(result.threshold!==0.9||!Array.isArray(result.duplicates)||result.duplicates.length>5||result.duplicates.some(a=>!isWorkspaceId(a.id)||typeof a.name!=="string"))throw Error("Invalid lead duplicate response.");
   return result;
  },
  async createLead(fields){return leadResult("project_leads_create_lead_v1",{p_fields:fieldsObject(fields)},null,[1]);},
  async updateLead(id,version,fields){return leadResult("project_leads_update_lead_v1",{...leadArgs(id,version),p_fields:fieldsObject(fields)},id,[version+1]);},
  async replaceLeadAssignees(id,version,assignees,reason=null){
   if(!Array.isArray(assignees)||!assignees.length||assignees.length>100||new Set(assignees.map(a=>a.userId)).size!==assignees.length||assignees.some(a=>!isWorkspaceId(a.userId)||typeof a.roleOnLead!=="string"||!a.roleOnLead.trim()||a.roleOnLead.length>40))throw Error("Invalid lead assignees.");
   return leadResult("project_leads_replace_assignees_v1",{...leadArgs(id,version),p_assignees:assignees.map(({userId,roleOnLead})=>({userId,roleOnLead})),p_reason:reason},id,[version+1]);
  },
  async changeLeadStage(id,version,fields){return leadResult("project_leads_change_stage_v1",{...leadArgs(id,version),p_fields:fieldsObject(fields)},id,[version,version+1]);},
  clients({limit=25,query="",cursor=null}={}){
   pageArgs(limit,query);
   if(cursor&&(!isWorkspaceId(cursor.id)||typeof cursor.name!=="string"))throw Error("Invalid client cursor.");
   return page("project_leads_clients_v1",{p_limit:limit,p_query:query,p_cursor_name:cursor?.name??null,p_cursor_id:cursor?.id??null},"project-leads-clients-v1");
  }
 };
}
