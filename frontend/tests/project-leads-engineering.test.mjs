import test from "node:test";
import assert from "node:assert/strict";
import {createProjectLeadsRepository} from "../apps/ProjectLeads/native-repository.js";
import {WORK_MANAGEMENT_WORKSPACE_ID as workspaceId} from "../workspace-identity.js";
const id="20000000-0000-4000-8000-000000000001",userId="30000000-0000-4000-8000-000000000003";
const templateId="20000000-0000-4000-8000-000000000002";
function fixture(){
 const calls=[];const auth={isSignedIn:true,userId};
 const response={contract:"project-leads-engineering-v1",workspaceId,crmUserId:userId,actor:{id,role:"engineer",commercial:false},
  lead:{id,version:1},overview:{id,version:1,name:"Fixture",assignees:[]},offset:0,limit:25,
  templates:[{id:templateId}],register:[],visits:[],deliverables:[],counts:{templates:1,register:0,visits:0,deliverables:0},
  technicalReview:{required:false,signedOff:false},progress:{requirementsTotal:9,requirementsComplete:0,outstandingItems:0,approvedDeliverables:0,totalDeliverables:0,completedVisits:0}};
 const repository=createProjectLeadsRepository({auth,workspaceId,api:{rpc:async(name,args)=>{calls.push({name,args});return structuredClone(response);}}});
 return {repository,response,calls,auth};
}
test("signed engineering projection and bounded pagination use existing CRM context",async()=>{
 const {repository,response,calls}=fixture();
 await repository.engineering(id);
 assert.deepEqual(calls[0],{name:"project_leads_engineering_v1",args:{p_workspace_id:workspaceId,p_lead_id:id,p_limit:25,p_offset:0}});
 response.offset=25;response.templates=[];await repository.engineering(id,{offset:25});
 assert.throws(()=>repository.engineering(id,{limit:101}),/page/);
});
test("engineering writes require matching receipt and revision",async()=>{
 const {repository,response,calls}=fixture();
 response.lead.version=response.overview.version=2;
 await repository.saveEngineeringBrief(id,1,{standards:"IEC"});
 await repository.applyEngineeringTemplate(id,1,templateId);
 assert.equal(calls[1].args.p_template_id,templateId);
 await assert.rejects(repository.saveEngineeringBrief(id,2,{}),/workspace response/);
});
test("rejects cross-lead rows and mismatched identity or revoked local session",async()=>{
 const {repository,response,auth}=fixture();
 response.register=[{id,leadId:templateId}];response.counts.register=1;
 await assert.rejects(repository.engineering(id),/records/);
 response.register=[];response.crmUserId=templateId;
 await assert.rejects(repository.engineering(id),/signed contract/);
 auth.isSignedIn=false;await assert.rejects(repository.engineering(id),/session/);
});
