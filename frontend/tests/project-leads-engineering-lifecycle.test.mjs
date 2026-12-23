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
for(const [kind,method,collection] of [["register","writeEngineeringRegister","register"],["visit","writeEngineeringVisit","visits"],["deliverable","writeEngineeringDeliverable","deliverables"]]){
 test(kind+" create and update require exact signed mutation receipts",async()=>{
  const {repository,response,calls}=fixture();
  response.mutation={kind:collection,id:templateId,leadId:id,version:1};
  await repository[method](id,null,null,{title:"Fixture"});
  assert.equal(calls[0].name,"project_leads_create_engineering_"+kind+"_v1");
  response.mutation.version=2;
  await repository[method](id,templateId,1,{title:"Updated"});
  assert.equal(calls[1].name,"project_leads_update_engineering_"+kind+"_v1");
  assert.equal(calls[1].args.p_expected_version,1);
  assert.equal(calls[1].args.p_record_id,templateId);
  response.mutation.leadId=templateId;
  await assert.rejects(repository[method](id,templateId,1,{}),/mutation receipt/);
 });
}
test("review policy requires boolean and exact lead revision",async()=>{
 const {repository,response,calls}=fixture();
 response.lead.version=response.overview.version=2;
 await repository.saveEngineeringReviewPolicy(id,1,true);
 assert.equal(calls[0].name,"project_leads_save_engineering_review_policy_v1");
 assert.equal(calls[0].args.p_required,true);
 assert.throws(()=>repository.saveEngineeringReviewPolicy(id,1,"true"),/policy/);
 await assert.rejects(repository.saveEngineeringReviewPolicy(id,2,false),/workspace response/);
});
