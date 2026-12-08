import test from "node:test";
import assert from "node:assert/strict";
import {clientSectionLabel,clientAssigneeLabel,clientCoordinates,clientDateLabel,clientCurrencyTotals} from "../apps/ProjectLeads/ClientPresentation.js";
test("counts distinguish all active revisions from KPI and absent fields",()=>{
 assert.equal(clientSectionLabel("Quotes","quotes",{quotes:5}),"Quotes · 5");assert.equal(clientSectionLabel("Sites","sites",{sites:0}),"Sites · 0");assert.equal(clientSectionLabel("Quotes","quotes",undefined),"Quotes");assert.equal(clientSectionLabel("Quotes","quotes",{quotes:-1}),"Quotes");
});
test("missing assignee projection never means unassigned",()=>{
 assert.equal(clientAssigneeLabel({}),"Not available");assert.equal(clientAssigneeLabel({assignees:[],assigneeCount:0}),"Unassigned");assert.equal(clientAssigneeLabel({assignees:[{name:"Engineer"}],assigneeCount:2}),"Engineer · +1 more");
});
test("coordinates retain zero and decimal text; invalid dates are explicit",()=>{
 assert.equal(clientCoordinates({latitude:0,longitude:"123.1000"}),"0, 123.1000");assert.equal(clientCoordinates({latitude:null,longitude:0}),"—");assert.equal(clientDateLabel(null),"Not recorded");assert.equal(clientDateLabel("invalid"),"Not recorded");assert.match(clientDateLabel("2026-12-08"),/2026/);
});
test("currency totals are never numerically combined",()=>{assert.equal(clientCurrencyTotals([{currencyCode:"PHP",quotedValue:"100.0000"},{currencyCode:"USD",quotedValue:"40.0000"}],"quotedValue"),"PHP 100.0000 · USD 40.0000");assert.equal(clientCurrencyTotals([],"quotedValue"),"—");});

import {createProjectLeadsRepository} from "../apps/ProjectLeads/native-repository.js";
import {WORK_MANAGEMENT_WORKSPACE_ID as workspaceId} from "../workspace-identity.js";
const userId="30000000-0000-4000-8000-000000000001",clientId="20000000-0000-4000-8000-000000000001";
function signedFixture(){
 const auth={isSignedIn:true,userId};let reply={},calls=[];
 const api={rpc:async(name,args)=>{calls.push({name,args});return {workspaceId,crmUserId:userId,actor:{id:clientId,role:"admin",commercial:true},...reply};}};
 const repository=createProjectLeadsRepository({auth,api,workspaceId});
 return {repository,calls,reply:value=>{reply=value;}};
}
test("existing and additive signed client detail responses remain compatible",async()=>{
 const f=signedFixture(),base={contract:"project-leads-client-detail-v1",client:{id:clientId,name:"Fixture"},metrics:{quoteCount:2}};
 f.reply(base);assert.equal((await f.repository.clientDetail(clientId)).sectionCounts,undefined);
 const sectionCounts={contacts:0,sites:0,leads:1,quotes:5,"purchase-orders":1};
 f.reply({...base,sectionCounts,documentLibraryMetadata:true});assert.deepEqual((await f.repository.clientDetail(clientId)).sectionCounts,sectionCounts);
 f.reply({...base,sectionCounts:{...sectionCounts,quotes:-1}});await assert.rejects(f.repository.clientDetail(clientId),/section counts/);
});
test("signed lead assignments and scanned document metadata stay bounded and scoped",async()=>{
 const f=signedFixture(),base={contract:"project-leads-client-records-v1",clientId,nextCursor:null};
 f.reply({...base,kind:"leads",items:[{id:clientId,name:"Lead"}]});await f.repository.clientRecords(clientId,"leads");
 const lead={id:clientId,name:"Lead",assigneeCount:1,assignees:[{userId:clientId,name:"Fixture",roleOnLead:"contributor"}]};
 f.reply({...base,kind:"leads",items:[lead]});await f.repository.clientRecords(clientId,"leads");
 f.reply({...base,kind:"leads",items:[{...lead,assigneeCount:0}]});await assert.rejects(f.repository.clientRecords(clientId,"leads"),/assignments/);
 const row={id:clientId,name:"Scanned.pdf",category:"OTHER",fileVersion:1,mimeType:"application/pdf",sizeBytes:42,scannedAt:"2026-12-08T00:00:00Z",contentIndexed:true};
 f.reply({...base,kind:"documents",items:[row]});await f.repository.clientRecords(clientId,"documents");
 assert.deepEqual(f.calls.at(-1),{name:"project_leads_client_records_v1",args:{p_workspace_id:workspaceId,p_client_id:clientId,p_kind:"documents",p_limit:25,p_cursor_id:null}});
 f.reply({...base,kind:"documents",items:[{...row,scannedAt:null}]});await assert.rejects(f.repository.clientRecords(clientId,"documents"),/metadata/);
});
