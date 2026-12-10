import test from "node:test";
import assert from "node:assert/strict";
import {createProjectLeadsRepository} from "../apps/ProjectLeads/native-repository.js";
import {WORK_MANAGEMENT_WORKSPACE_ID as workspaceId} from "../workspace-identity.js";
const uid=n=>"20000000-0000-4000-8000-"+String(n).padStart(12,"0");
const userId=uid(1),actorId=uid(2),leadId=uid(3),supplierId=uid(4),sourceId=uid(5),rfqId=uid(6),lineId=uid(7);
const base={id:rfqId,leadId,supplierId,rfqNo:"RFQ-"+rfqId,status:"SENT",version:4,lead:{id:leadId,name:"Fixture",version:2},supplier:{id:supplierId,name:"Supplier"},overdue:false,lineCount:1,sourceVersions:{[sourceId]:1},history:[]};
const line={id:lineId,rfqId,boqLineId:sourceId,version:2,description:"Panel",quantity:"2",unit:"pc",quotedPrice:"99999999999999.9999",quotedCurrencyCode:"USD",quotedLeadTimeDays:0,supplierNote:null};
function fixture(){
 const auth={isSignedIn:true,userId},calls=[];
 let response={workspaceId,crmUserId:userId,actor:{id:actorId,role:"admin",commercial:true},contract:"project-leads-rfq-reply-v1",record:{...base,lines:[line]}};
 const repository=createProjectLeadsRepository({auth,workspaceId,api:{rpc:async(name,args)=>{calls.push({name,args});return structuredClone(response);}}});
 return {repository,auth,calls,response};
}
const input={leadId,id:rfqId,version:3,lines:[{id:lineId,version:1,quotedPrice:"99999999999999.9999",quotedCurrencyCode:" usd ",quotedLeadTimeDays:0,supplierNote:null}]};
test("RFQ reply preserves exact decimal string and signed revision contract",async()=>{
 const f=fixture();assert.equal((await f.repository.saveRfqReply(input)).record.lines[0].quotedPrice,line.quotedPrice);
 assert.deepEqual(f.calls[0],{name:"project_leads_rfq_reply_v1",args:{p_workspace_id:workspaceId,p_lead_id:leadId,p_id:rfqId,p_expected_version:3,p_lines:[{...input.lines[0],quotedCurrencyCode:"USD"}]}});
});
test("RFQ reply preserves omitted versus null fields and normalizes decimal strings",async()=>{
 const f=fixture();f.response.record.lines=[{...line,quotedPrice:"0"}];
 await f.repository.saveRfqReply({...input,lines:[{id:lineId,version:1,quotedPrice:"000.0000",supplierNote:null}]});
 assert.deepEqual(f.calls[0].args.p_lines,[{id:lineId,version:1,quotedPrice:"0",supplierNote:null}]);
});
test("RFQ reply rejects invalid precision, duplicate rows and invalid fields before RPC",async()=>{
 const f=fixture();
 for(const fields of [{quotedPrice:1},{quotedPrice:"-1"},{quotedPrice:"1.23456"},{quotedPrice:"100000000000000"},{quotedLeadTimeDays:3651},{quotedLeadTimeDays:1.5},{quotedCurrencyCode:"XX"},{supplierNote:"a".repeat(2001)},{description:"x"}]){
  await assert.rejects(f.repository.saveRfqReply({...input,lines:[{id:lineId,version:1,...fields}]}),/Invalid/);
 }
 await assert.rejects(f.repository.saveRfqReply({...input,lines:[input.lines[0],input.lines[0]]}),/Invalid/);
 assert.equal(f.calls.length,0);
});
test("RFQ reply rejects inconsistent header and line receipts",async()=>{
 const f=fixture();f.response.record.version=3;
 await assert.rejects(f.repository.saveRfqReply(input),/receipt/);
 f.response.record.version=4;f.response.record.lines=[{...line,version:1}];
 await assert.rejects(f.repository.saveRfqReply(input),/line receipt/);
 f.response.record.lines=[{...line,quotedPrice:"1"}];
 await assert.rejects(f.repository.saveRfqReply(input),/line receipt/);
});
test("RFQ reply rejects expired session",async()=>{
 const f=fixture();f.auth.isSignedIn=false;
 await assert.rejects(f.repository.saveRfqReply(input),/session changed/);
 assert.equal(f.calls.length,0);
});

test("reply capability distinguishes missing RPC from safe empty-batch rejection and failures",async()=>{
 const auth={isSignedIn:true,userId},calls=[];
 let failure=Object.assign(Error("Select 1 to 200 reply rows"),{code:"22023"});
 const repository=createProjectLeadsRepository({auth,workspaceId,api:{async rpc(name,args){calls.push({name,args});throw failure;}}});
 const scope={leadId,id:rfqId,version:3};
 assert.equal(await repository.rfqReplyAvailable(scope),true);
 assert.deepEqual(calls[0],{name:"project_leads_rfq_reply_v1",args:{p_workspace_id:workspaceId,p_lead_id:leadId,p_id:rfqId,p_expected_version:3,p_lines:[]}});
 failure=Object.assign(Error("not installed"),{code:"PGRST202"});assert.equal(await repository.rfqReplyAvailable(scope),false);
 failure=Object.assign(Error("other invalid parameter"),{code:"22023"});await assert.rejects(repository.rfqReplyAvailable(scope),/other invalid parameter/);
 failure=Error("network failed");await assert.rejects(repository.rfqReplyAvailable(scope),/network failed/);
 auth.isSignedIn=false;await assert.rejects(repository.rfqReplyAvailable(scope),/session changed/);
});
