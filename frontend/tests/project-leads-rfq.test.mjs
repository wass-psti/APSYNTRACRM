import test from "node:test";
import assert from "node:assert/strict";
import {createProjectLeadsRepository} from "../apps/ProjectLeads/native-repository.js";
import {WORK_MANAGEMENT_WORKSPACE_ID as workspaceId} from "../workspace-identity.js";
const uid=n=>"20000000-0000-4000-8000-"+String(n).padStart(12,"0");
const userId=uid(1),actorId=uid(2),leadId=uid(3),supplierId=uid(4),lineId=uid(5),rfqId=uid(6),requestId=uid(7),supplierB=uid(8),rfqB=uid(9);
const row=(id=rfqId,supplier=supplierId)=>({id,leadId,supplierId:supplier,rfqNo:"RFQ-"+id,status:"DRAFT",version:1,lead:{id:leadId,name:"Fixture",version:2},supplier:{id:supplier,name:"Supplier"},overdue:false,lineCount:1,lines:[{id:uid(10),rfqId:id,boqLineId:lineId,version:1,description:"Panel",quantity:"2",unit:"pc",quotedPrice:null}],sourceVersions:{[lineId]:1},history:[]});
function fixture(role="admin"){
 const auth={isSignedIn:true,userId},calls=[];
 const base={workspaceId,crmUserId:userId,actor:{id:actorId,role,commercial:["admin","sales_estimator"].includes(role)}};
 let response={...base,contract:"project-leads-rfq-v1",items:[row()],count:1,limit:25,offset:0},failure=null;
 const repository=createProjectLeadsRepository({auth,workspaceId,api:{rpc:async(name,args)=>{calls.push({name,args});if(failure)throw failure;return structuredClone(response);}}});
 return {repository,auth,calls,base,setResponse:r=>response=r,setFailure:e=>failure=e};
}
const draft={leadId,leadVersion:2,supplierIds:[supplierId,supplierB],lineIds:[lineId],replyDueDate:"2026-12-12",currency:"PHP",notes:"Request",requestId};
test("RFQ registry and detail use exact signed scope",async()=>{
 const f=fixture();assert.equal((await f.repository.rfqs({leadId})).items[0].id,rfqId);
 assert.deepEqual(f.calls[0],{name:"project_leads_rfq_v1",args:{p_workspace_id:workspaceId,p_id:null,p_lead_id:leadId,p_limit:25,p_offset:0}});
 f.setResponse({...f.base,contract:"project-leads-rfq-v1",record:row()});
 assert.equal((await f.repository.rfqs({id:rfqId,leadId})).record.sourceVersions[lineId],1);
 await assert.rejects(f.repository.rfqs({id:rfqB}),/scope/);
});
test("missing RPC is inactive; other errors and session changes are not hidden",async()=>{
 const f=fixture();f.setFailure(Object.assign(Error("not installed"),{code:"PGRST202"}));
 assert.equal(await f.repository.rfqAvailable(),false);
 f.setFailure(Error("network failed"));await assert.rejects(f.repository.rfqAvailable(),/network failed/);
 f.setFailure(null);f.setResponse({...f.base,contract:"project-leads-rfq-v1",items:[row()],count:1,limit:1,offset:0});
 assert.equal(await f.repository.rfqAvailable(),true);
 f.auth.isSignedIn=false;await assert.rejects(f.repository.rfqAvailable(),/session changed/);
});
test("batch creation keeps request identity, selected suppliers and source revisions",async()=>{
 const f=fixture("sales_estimator");f.setResponse({...f.base,contract:"project-leads-rfq-write-v1",operation:"create",requestId,records:[row(),row(rfqB,supplierB)]});
 assert.equal((await f.repository.writeRfq("create",draft)).records.length,2);
 assert.deepEqual(f.calls[0],{name:"project_leads_rfq_write_v1",args:{p_workspace_id:workspaceId,p_operation:"create",p_lead_id:leadId,p_lead_version:2,p_id:null,p_expected_version:null,p_supplier_ids:[supplierId,supplierB],p_line_ids:[lineId],p_reply_due_date:"2026-12-12",p_currency:"PHP",p_notes:"Request",p_request_id:requestId}});
 for(const invalid of [{supplierIds:[supplierId,supplierId]},{lineIds:[lineId,lineId]},{leadVersion:0},{requestId:null}]){
  await assert.rejects(f.repository.writeRfq("create",{...draft,...invalid}),/Invalid RFQ/);
 }
 assert.equal(f.calls.length,1);
 f.setResponse({...f.base,contract:"project-leads-rfq-write-v1",operation:"create",requestId,records:[row(),row(rfqB,supplierId)]});
 await assert.rejects(f.repository.writeRfq("create",draft),/supplier receipt/);
});
test("draft update and lifecycle calls retain expected versions",async()=>{
 const f=fixture();const update={leadId,leadVersion:2,id:rfqId,version:1,supplierIds:[supplierId],lineIds:[lineId]};
 f.setResponse({...f.base,contract:"project-leads-rfq-write-v1",operation:"update",requestId:null,records:[{...row(),version:2}]});
 assert.equal((await f.repository.writeRfq("update",update)).records[0].version,2);
 for(const [operation,status,version] of [["issue","SENT",2],["cancel","CANCELLED",3]]){
  f.setResponse({...f.base,contract:"project-leads-rfq-write-v1",operation,requestId:null,records:[{...row(),status,version:version+1}]});
  assert.equal((await f.repository.writeRfq(operation,{leadId,id:rfqId,version})).records[0].status,status);
  assert.equal(f.calls.at(-1).args.p_expected_version,version);
 }
 await assert.rejects(f.repository.writeRfq("issue",{leadId,id:rfqId,version:2,lineIds:[lineId]}),/Unexpected/);
});
test("malformed receipt and ordinary role projection fail",async()=>{
 const f=fixture();f.setResponse({...f.base,contract:"project-leads-rfq-write-v1",operation:"create",requestId,records:[{...row(),sourceVersions:{}},row(rfqB,supplierB)]});
 await assert.rejects(f.repository.writeRfq("create",draft),/mutation scope/);
 const ordinary=fixture("engineer");await assert.rejects(ordinary.repository.rfqs(),/commercial response/);
});
