import test from "node:test";
import assert from "node:assert/strict";
import {createProjectLeadsRepository} from "../apps/ProjectLeads/native-repository.js";
import {WORK_MANAGEMENT_WORKSPACE_ID as workspaceId} from "../workspace-identity.js";
const uid=n=>"20000000-0000-4000-8000-"+String(n).padStart(12,"0");
const userId=uid(1),actorId=uid(2),leadId=uid(3),supplierId=uid(4),id=uid(5);
const scope={leadId,id,version:3};
function fixture(){
 const calls=[],auth={isSignedIn:true,userId};
 const response={contract:"project-leads-rfq-finalize-v1",workspaceId,crmUserId:userId,actor:{id:actorId,role:"admin",commercial:true},
 record:{id,leadId,supplierId,rfqNo:"RFQ-FINAL",status:"REPLIED",version:4,lead:{id:leadId,name:"Lead",version:1},supplier:{id:supplierId,name:"Supplier"},overdue:false,lineCount:1,
 replyReceivedAt:"2026-12-10T04:00:00Z",lines:[{id:uid(6),rfqId:id,boqLineId:null,version:2,description:"Item",quantity:"1",unit:"pc",quotedPrice:"0",quotedCurrencyCode:"USD"}],sourceVersions:{},
 history:[{action:"rfq.replied",actorId,diff:{rfqVersion:4,previousVersion:3}}]}};
 let failure=null;
 const repository=createProjectLeadsRepository({auth,workspaceId,api:{async rpc(name,args){calls.push({name,args});if(failure)throw failure;return structuredClone(response);}}});
 return {calls,auth,response,repository,fail:e=>{failure=e;}};
}
test("finalization preserves exact signed identity, revision and receipt",async()=>{
 const f=fixture();assert.equal((await f.repository.finalizeRfq(scope)).record.status,"REPLIED");
 assert.deepEqual(f.calls,[{name:"project_leads_rfq_finalize_v1",args:{p_workspace_id:workspaceId,p_lead_id:leadId,p_id:id,p_expected_version:3}}]);
});
test("finalization rejects stale, wrong identity, missing timestamp or audit receipts",async()=>{
 for(const patch of [{version:3},{status:"SENT"},{id:uid(9)},{replyReceivedAt:null},{history:[]}]){
  const f=fixture();Object.assign(f.response.record,patch);if(patch.id)f.response.record.lines[0].rfqId=patch.id;await assert.rejects(f.repository.finalizeRfq(scope),/receipt/);
 }
});
test("finalization rejects invalid input and expired session before RPC",async()=>{
 const f=fixture();await assert.rejects(f.repository.finalizeRfq({...scope,version:0}),/Invalid/);
 f.auth.isSignedIn=false;await assert.rejects(f.repository.finalizeRfq(scope),/session changed/);assert.equal(f.calls.length,0);
});
test("capability probe is nonmutating and distinguishes inactive RPC from failures",async()=>{
 const f=fixture();f.fail(Object.assign(Error("Invalid RFQ finalization revision"),{code:"22023"}));
 assert.equal(await f.repository.rfqFinalizeAvailable(scope),true);assert.equal(f.calls[0].args.p_expected_version,null);
 f.fail(Object.assign(Error("Missing"),{code:"PGRST202"}));assert.equal(await f.repository.rfqFinalizeAvailable(scope),false);
 f.fail(Object.assign(Error("Denied"),{code:"42501"}));await assert.rejects(f.repository.rfqFinalizeAvailable(scope),/Denied/);
});
