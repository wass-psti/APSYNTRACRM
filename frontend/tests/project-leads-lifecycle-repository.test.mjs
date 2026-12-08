import test from "node:test";
import assert from "node:assert/strict";
import {createProjectLeadsRepository} from "../apps/ProjectLeads/native-repository.js";
import {WORK_MANAGEMENT_WORKSPACE_ID as workspaceId} from "../workspace-identity.js";
const id="20000000-0000-4000-8000-000000000001", userId="30000000-0000-4000-8000-000000000001";
function setup(){
 const calls=[];const auth={isSignedIn:true,userId};let resultVersion=1,wrong=false;
 const api={async rpc(name,args){
  calls.push({name,args});
  const base={workspaceId,crmUserId:wrong?id:userId,actor:{id,role:"admin",commercial:true}};
  if(name.includes("duplicates"))return {...base,contract:"project-leads-lead-duplicates-v1",threshold:0.9,duplicates:[]};
  return {...base,contract:"project-leads-lead-overview-v1",lead:{id,version:resultVersion,name:"Fixture",leadNo:"LD-2026-0001",stage:{key:"new"},assignees:[{userId:id,roleOnLead:"engineer"}]}};
 }};
 return {calls,auth,repository:createProjectLeadsRepository({auth,api,workspaceId}),version:v=>resultVersion=v,wrong:()=>wrong=true};
}
test("six signed lead contracts preserve identity and revision",async()=>{
 const f=setup(),r=f.repository;
 await r.leadOverview(id);await r.leadDuplicates(id,"Fixture");await r.createLead({name:"Fixture"});f.version(2);
 await r.updateLead(id,1,{name:"Edited"});f.version(3);
 await r.replaceLeadAssignees(id,2,[{userId:id,roleOnLead:"engineer",name:"not sent"}]);f.version(4);
 await r.changeLeadStage(id,3,{stageKey:"engineering"});
 assert.deepEqual(f.calls.map(c=>c.name),["project_leads_lead_overview_v1","project_leads_lead_duplicates_v1","project_leads_create_lead_v1","project_leads_update_lead_v1","project_leads_replace_assignees_v1","project_leads_change_stage_v1"]);
 assert.ok(f.calls.every(c=>c.args.p_workspace_id===workspaceId&&!Object.hasOwn(c.args,"actorId")));
 assert.deepEqual(f.calls[4].args.p_assignees,[{userId:id,roleOnLead:"engineer"}]);
 assert.equal(f.calls[5].args.p_expected_version,3);
});
test("lead repository rejects stale revision responses, malformed assignments and session identity",async()=>{
 const f=setup(),r=f.repository;
 await assert.rejects(r.updateLead(id,1,{}),/Invalid lead overview/);
 await assert.rejects(r.replaceLeadAssignees(id,1,[]),/Invalid lead assignees/);
 await assert.rejects(r.leadOverview("invalid"),/Invalid lead identity/);
 f.wrong();await assert.rejects(r.leadOverview(id),/Unexpected Project Leads signed contract/);
 f.auth.isSignedIn=false;await assert.rejects(r.leadOverview(id),/session changed/);
});
