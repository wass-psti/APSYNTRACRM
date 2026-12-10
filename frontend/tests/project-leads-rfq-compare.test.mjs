import test from "node:test";
import assert from "node:assert/strict";
import {createProjectLeadsRepository} from "../apps/ProjectLeads/native-repository.js";
import {WORK_MANAGEMENT_WORKSPACE_ID as workspaceId} from "../workspace-identity.js";
const uid=n=>"20000000-0000-4000-8000-"+String(n).padStart(12,"0");
const userId=uid(1),leadId=uid(3),rfqId=uid(4),boqLineId=uid(5),input={leadId,rfqIds:[rfqId],lineIds:[boqLineId]};
function fixture(){
 const calls=[],auth={isSignedIn:true,userId};
 const line={boqLineId,boqVersion:1,description:"Item",quantity:"2",quotationLineId:uid(7),quotationLineVersion:2,sourceVersion:1,quotedQuantity:"2",quotedPrice:"0",quotedCurrencyCode:"USD",leadTimeDays:0,state:"READY",normalizedUnitPrice:"0.00",normalizedTotal:"0.00",exactNormalizedUnitPrice:"0",exactNormalizedTotal:"0",lowest:true};
 const response={contract:"project-leads-rfq-compare-v1",workspaceId,crmUserId:userId,actor:{id:uid(2),role:"admin",commercial:true},leadId,leadVersion:3,currencyCode:"USD",minorUnit:2,calculationDate:"2026-12-10",lineIds:[boqLineId],quotations:[{rfqId,rfqNo:"RFQ-1",rfqVersion:4,status:"REPLIED",supplierId:uid(6),supplier:"Supplier",comparableCount:1,completeTotal:"0.00",exactCompleteTotal:"0",lowestComplete:true,lines:[line]}]};
 const repository=createProjectLeadsRepository({auth,workspaceId,api:{async rpc(name,args){calls.push({name,args});return structuredClone(response);}}});
 return {repository,response,line,calls,auth};
}
test("comparison preserves zero and exact revision-aware signed projection",async()=>{
 const f=fixture();assert.equal((await f.repository.compareRfqs(input)).quotations[0].completeTotal,"0.00");
 assert.deepEqual(f.calls,[{name:"project_leads_rfq_compare_v1",args:{p_workspace_id:workspaceId,p_lead_id:leadId,p_rfq_ids:[rfqId],p_line_ids:[boqLineId]}}]);
});
test("missing FX remains null and never lowest",async()=>{
 const f=fixture();Object.assign(f.line,{state:"MISSING_FX",normalizedUnitPrice:null,normalizedTotal:null,exactNormalizedUnitPrice:null,exactNormalizedTotal:null,lowest:false});
 Object.assign(f.response.quotations[0],{completeTotal:null,exactCompleteTotal:null,lowestComplete:false,comparableCount:0});
 assert.equal((await f.repository.compareRfqs(input)).quotations[0].completeTotal,null);
});
test("malformed, stale and foreign response identities rejected",async()=>{
 for(const patch of [{boqLineId:uid(9)},{sourceVersion:2},{quotedPrice:0},{normalizedTotal:null},{exactNormalizedTotal:null},{lowest:"true"}]){
  const f=fixture();Object.assign(f.line,patch);await assert.rejects(f.repository.compareRfqs(input),/Invalid RFQ comparison/);
 }
 const f=fixture();f.response.quotations[0].rfqId=uid(9);await assert.rejects(f.repository.compareRfqs(input),/Invalid RFQ comparison/);
});
test("duplicate selection and expired session fail before read",async()=>{
 const f=fixture();await assert.rejects(f.repository.compareRfqs({...input,lineIds:[boqLineId,boqLineId]}),/Invalid/);
 f.auth.isSignedIn=false;await assert.rejects(f.repository.compareRfqs(input),/session changed/);assert.equal(f.calls.length,0);
});
