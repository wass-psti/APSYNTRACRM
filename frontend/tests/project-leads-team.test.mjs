import test from "node:test";
import assert from "node:assert/strict";
import {createProjectLeadsRepository} from "../apps/ProjectLeads/native-repository.js";
import {WORK_MANAGEMENT_WORKSPACE_ID as workspaceId} from "../workspace-identity.js";
const uid=n=>"20000000-0000-4000-8000-"+String(n).padStart(12,"0");
function fixture(){
 const calls=[],auth={isSignedIn:true,userId:uid(1)};
 const task={id:uid(7),title:"Unassigned",status:"OPEN",dueDate:null,leadId:uid(8),leadNo:"L-1",leadName:"Lead"};
 const response={contract:"project-leads-team-v1",workspaceId,crmUserId:uid(1),actor:{id:uid(2),role:"viewer",commercial:false},limit:25,offset:0,count:1,disciplines:["PLC"],summary:{activeUsers:1,openLeadAssignments:1,assignedTasks:0,unassignedTasks:1,unavailableAssigneeTasks:0},unassigned:[task],items:[{id:uid(3),name:"Engineer",jobTitle:null,disciplines:["PLC"],role:{key:"engineer",name:"Engineer"},openLeadCount:1,outstandingTaskCount:0,leads:[{id:uid(8),leadNo:"L-1",name:"Lead",stage:"New"}],tasks:[]}]};
 const repository=createProjectLeadsRepository({auth,workspaceId,api:{async rpc(name,args){calls.push({name,args});return structuredClone(response);}}});
 return {repository,response,calls,auth};
}
test("signed team projection preserves separate unassigned tasks and employee identities",async()=>{
 const f=fixture();const r=await f.repository.team({query:"Engineer",discipline:"PLC"});assert.equal(r.items[0].id,uid(3));assert.equal(r.items[0].outstandingTaskCount,0);assert.equal(r.summary.unassignedTasks,1);
 assert.deepEqual(f.calls,[{name:"project_leads_team_v1",args:{p_workspace_id:workspaceId,p_limit:25,p_offset:0,p_query:"Engineer",p_discipline:"PLC"}}]);
});
test("malformed team counts and foreign session responses reject",async()=>{
 for(const patch of [{count:2},{unassigned:[]},{summary:{activeUsers:1}},{crmUserId:uid(9)}]){
  const f=fixture();Object.assign(f.response,patch);await assert.rejects(f.repository.team(),/Invalid team|Unexpected Project Leads/);
 }
});
test("invalid page and expired session never call native API",async()=>{
 const f=fixture();await assert.rejects(f.repository.team({limit:0}),/Invalid/);f.auth.isSignedIn=false;await assert.rejects(f.repository.team(),/session changed/);assert.equal(f.calls.length,0);
});
