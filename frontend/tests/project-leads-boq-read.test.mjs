import test from "node:test";
import assert from "node:assert/strict";
import {createProjectLeadsRepository} from "../apps/ProjectLeads/native-repository.js";
import {WORK_MANAGEMENT_WORKSPACE_ID as workspaceId} from "../workspace-identity.js";
const id="20000000-0000-4000-8000-000000000001",other="20000000-0000-4000-8000-000000000002",userId="30000000-0000-4000-8000-000000000001";
const line={id:other,version:1,position:1,description:"Panel",quantity:"2",unit:{id:other,code:"pc",label:"Piece"},pricingState:"PRICED",sellingUnitPrice:"135",sellingTotal:"270.00"};
function fixture(role="viewer"){
 const commercial=["admin","sales_estimator"].includes(role),auth={isSignedIn:true,userId},calls=[];
 const snapshot={version:1,currencyCode:"PHP",calculatedAt:"2026-12-09T00:00:00Z",staleDays:90,limit:25,offset:0,lineCount:1,
 lines:[{...line,...(commercial?{buyingPrice:"100",buyingCurrencyCode:"PHP",priceRecordedAt:null,stalePrice:true,costTotal:"200",marginTotal:"70",marginPct:"25.925925925925925926"}:{})}],
 totals:{sellingTotal:"270.00",pending:0,missingFx:0,priced:1,ready:true,...(commercial?{costTotal:"200.00",marginTotal:"70.00",marginPct:"25.93"}:{})},...(commercial?{markupPct:"35"}:{})};
 const base={workspaceId,crmUserId:userId,actor:{id,role,commercial}};
 const current={...base,...snapshot,contract:"project-leads-boq-v1",leadId:id,overview:{id,name:"Fixture",version:1,assignees:[]},commercial,locked:false,suggestedSections:[],issuedQuotes:0};
 const history={...base,contract:"project-leads-boq-history-v1",leadId:id,revisionId:null,count:1,offset:0,limit:25,items:[{id:other,createdAt:snapshot.calculatedAt,snapshot:{...snapshot,lines:[],limit:0}}],selected:null};
 const repository=createProjectLeadsRepository({auth,workspaceId,api:{rpc:async(name,args)=>{calls.push({name,args});return structuredClone(name==="project_leads_boq_v1"?current:history);}}});
 return {repository,current,history,snapshot,auth,calls};
}
test("native BOQ uses signed scope and all four original roles",async()=>{
 for(const role of ["admin","sales_estimator","engineer","viewer"]){
  const {repository,calls}=fixture(role);
  const result=await repository.boq(id);
  assert.equal(result.lines[0].sellingTotal,"270.00");
  assert.equal(Object.hasOwn(result.lines[0],"buyingPrice"),["admin","sales_estimator"].includes(role));
  assert.deepEqual(calls[0],{name:"project_leads_boq_v1",args:{p_workspace_id:workspaceId,p_lead_id:id,p_limit:25,p_offset:0}});
 }
});
test("history list and selected revision are bounded and immutable projections",async()=>{
 const {repository,history,snapshot,calls}=fixture("admin");
 assert.equal((await repository.boqHistory(id)).items[0].snapshot.lines.length,0);
 history.revisionId=other;history.items=[];history.selected={id:other,createdAt:snapshot.calculatedAt,snapshot};
 assert.equal((await repository.boqHistory(id,{revisionId:other})).selected.snapshot.lines[0].sellingTotal,"270.00");
 assert.equal(calls[1].args.p_revision_id,other);
 history.selected.id=id;
 await assert.rejects(repository.boqHistory(id,{revisionId:other}),/scope/);
});
test("empty BOQ and malformed or leaked commercial response",async()=>{
 const {repository,current,auth}=fixture();
 current.lines=[];current.lineCount=0;current.totals={sellingTotal:"0.00",pending:0,missingFx:0,priced:0,ready:false};
 assert.equal((await repository.boq(id)).totals.ready,false);
 current.totals.costTotal="0.00";await assert.rejects(repository.boq(id),/commercial/);
 delete current.totals.costTotal;current.leadId=other;await assert.rejects(repository.boq(id),/workspace/);
 current.leadId=id;current.totals.ready=true;await assert.rejects(repository.boq(id),/snapshot/);
 await assert.rejects(repository.boq(id,{limit:101}),/page/);
 auth.isSignedIn=false;await assert.rejects(repository.boq(id),/session/);
});
