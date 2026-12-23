import test from "node:test";
import assert from "node:assert/strict";
import {createProjectLeadsRepository} from "../apps/ProjectLeads/native-repository.js";
import {WORK_MANAGEMENT_WORKSPACE_ID as workspaceId} from "../workspace-identity.js";
const id="60000000-0000-4000-8000-000000000001",userId="30000000-0000-4000-8000-000000000001",actorId="20000000-0000-4000-8000-000000000001";
function setup(){
 const calls=[];const auth={isSignedIn:true,userId};let mode="ok";
 const response={contract:"project-leads-handover-v1",workspaceId,crmUserId:userId,actor:{id:actorId,role:"admin",commercial:true},lead:{id,version:2,stage:{key:"po_received"},assignees:[]},editable:true,locked:false,handover:null,quotes:[],orders:[],checklist:[],managers:[{id:actorId,name:"Fixture"}],project:null,canReopen:false,canComplete:false,currencies:[],attachments:[],procurement:{preview:null,blockers:[],generation:null},blockers:["No PO"]};
 const api={async rpc(name,args){calls.push({name,args});if(mode==="missing")throw Object.assign(Error("Missing"),{code:"PGRST202"});if(mode==="failure")throw Error("Network");return mode==="wrong"?{...response,lead:{...response.lead,id:actorId}}:response;}};
 return {calls,auth,response,repository:createProjectLeadsRepository({auth,api,workspaceId}),mode:v=>mode=v};
}
test("handover signed read and preparation receipt bind lead and version",async()=>{
 const f=setup();assert.equal(await f.repository.handover(id),f.response);
 assert.equal(await f.repository.writeHandover(id,1,"manager",{managerId:actorId}),f.response);
 assert.deepEqual(f.calls[1],{name:"project_leads_handover_write_v1",args:{p_workspace_id:workspaceId,p_lead_id:id,p_expected_version:1,p_operation:"manager",p_fields:{managerId:actorId}}});
 await assert.rejects(f.repository.writeHandover(id,2,"manager",{managerId:actorId}),/Invalid handover response/);
 await assert.rejects(f.repository.writeHandover(id,1,"generate",{}),/Invalid handover operation/);
});
test("missing optional contract is distinct from failed or cross-lead response",async()=>{
 const f=setup();f.mode("missing");assert.equal(await f.repository.handover(id),null);
 f.mode("failure");await assert.rejects(f.repository.handover(id),/Network/);
 f.mode("wrong");await assert.rejects(f.repository.handover(id),/Invalid handover response/);
 f.auth.isSignedIn=false;await assert.rejects(f.repository.handover(id),/session changed/);
});
test("read-only role cannot receive editable handover",async()=>{
 const f=setup();f.response.actor={id:actorId,role:"viewer",commercial:false};
 await assert.rejects(f.repository.handover(id),/Invalid handover response/);
});

test("order and reopening commands preserve lead revision envelope",async()=>{const f=setup();await f.repository.writeHandover(id,1,"order",{id:null,version:null,amount:"10.0000"});assert.equal(f.calls[0].args.p_operation,"order");assert.equal(f.calls[0].args.p_expected_version,1);await f.repository.writeHandover(id,1,"reopen",{reason:"Fixture"});assert.equal(f.calls[1].args.p_operation,"reopen");});

test("procurement projection rejects commercial fields for ordinary accounts",async()=>{const f=setup();f.response.actor={id:actorId,role:"viewer",commercial:false};f.response.editable=false;f.response.procurement={blockers:[],generation:null,preview:{quoteId:id,reference:"Fixture-R1",currencyCode:"PHP",budgetTotal:"10",rows:[{description:"Item",partNo:null,quantity:"1",unit:"ea",note:null,supplier:null}]}};await assert.rejects(f.repository.handover(id),/Invalid handover response/);delete f.response.procurement.preview.budgetTotal;assert.equal(await f.repository.handover(id),f.response);});

test("completion is permitted only with a validated generation receipt and no readiness blockers",async()=>{const f=setup();f.response.canComplete=true;await assert.rejects(f.repository.handover(id),/Invalid handover response/);f.response.blockers=[];f.response.procurement.generation={generatedAt:"2026-12-11T00:00:00Z",documents:[{format:"pdf",filename:"procurement.pdf",checksum:"a".repeat(64)},{format:"xlsx",filename:"procurement.xlsx",checksum:"b".repeat(64)}]};assert.equal(await f.repository.handover(id),f.response);await f.repository.writeHandover(id,1,"complete",{});assert.equal(f.calls.at(-1).args.p_operation,"complete");});
