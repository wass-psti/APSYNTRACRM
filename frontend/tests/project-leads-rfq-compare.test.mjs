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

test("comparison matrix preserves requested ordering, zero, null, and authoritative ties",async()=>{
 const {comparisonMatrix}=await import("../apps/ProjectLeads/rfq-comparison.js");
 const f=fixture(),first=f.response.quotations[0];
 const second={...structuredClone(first),rfqId:uid(10),supplier:"Second"};
 const third={...structuredClone(first),rfqId:uid(11),supplier:"Third",completeTotal:null,exactCompleteTotal:null,lowestComplete:false,comparableCount:0};
 Object.assign(third.lines[0],{state:"MISSING_FX",normalizedUnitPrice:null,normalizedTotal:null,exactNormalizedUnitPrice:null,exactNormalizedTotal:null,lowest:false});
 f.response.quotations=[first,second,third];
 const matrix=comparisonMatrix(f.response,[third.rfqId,second.rfqId,first.rfqId]);
 assert.deepEqual(matrix.quotations.map(q=>q.rfqId),[third.rfqId,second.rfqId,first.rfqId]);
 assert.equal(matrix.rows[0].offers[0].stateLabel,"Missing FX rate");
 assert.equal(matrix.rows[0].offers[0].normalizedTotal,null);
 assert.equal(matrix.rows[0].offers[1].normalizedTotal,"0.00");
 assert.equal(matrix.rows[0].offers[1].rank,"Lowest unit price (tie)");
 assert.equal(matrix.quotations[1].rank,"Lowest complete total (tie)");
 assert.equal(matrix.quotations[0].rank,"");
});
test("displayed equality never manufactures a tie and all exceptional states are explicit",async()=>{
 const {comparisonMatrix}=await import("../apps/ProjectLeads/rfq-comparison.js");
 const f=fixture(),first=f.response.quotations[0];
 const second={...structuredClone(first),rfqId:uid(10),lowestComplete:false};
 second.lines[0].lowest=false;
 for(const [state,label] of [["INCOMPLETE","Incomplete quotation"],["STALE_SOURCE","Stale BOQ source"],["INACTIVE_CURRENCY","Inactive currency"]]){
  const third={...structuredClone(first),rfqId:uid(11),completeTotal:null,lowestComplete:false};
  Object.assign(third.lines[0],{state,lowest:false,normalizedUnitPrice:null,normalizedTotal:null});
  f.response.quotations=[first,second,third];
  const matrix=comparisonMatrix(f.response,[first.rfqId,second.rfqId,third.rfqId]);
  assert.equal(matrix.quotations[0].rank,"Lowest complete total");
  assert.equal(matrix.quotations[1].rank,"");
  assert.equal(matrix.rows[0].offers[0].rank,"Lowest unit price");
  assert.equal(matrix.rows[0].offers[1].rank,"");
  assert.equal(matrix.rows[0].offers[2].stateLabel,label);
 }
});

test("offer selection preserves six fields and replaces the previous offer",async()=>{
 const {offerSelection,selectOffer}=await import("../apps/ProjectLeads/rfq-comparison.js");
 const f=fixture(),quote=f.response.quotations[0],first=offerSelection(quote,f.line);
 assert.deepEqual(first,{rfqId,rfqVersion:4,quotationLineId:uid(7),quotationLineVersion:2,boqLineId,boqVersion:1});
 const second=offerSelection({...quote,rfqId:uid(10)},{...f.line,quotationLineId:uid(11)});
 assert.deepEqual(selectOffer([first],second,true),[second]);
 assert.deepEqual(selectOffer([second],first,false),[second]);
 assert.deepEqual(selectOffer([second],second,false),[]);
 assert.equal(offerSelection(quote,{...f.line,state:"INCOMPLETE"}),null);
});
function applicationFixture(){
 const f=fixture(),quote=f.response.quotations[0],selection=[{rfqId,rfqVersion:4,quotationLineId:uid(7),quotationLineVersion:2,boqLineId,boqVersion:1}];
 const fingerprint="a".repeat(32),offers=[{...f.line,...selection[0],rfqNo:quote.rfqNo,supplier:quote.supplier,supplierId:quote.supplierId,currentBuyingPrice:null,currentBuyingCurrencyCode:null,currentSupplierId:null}];
 const preview={contract:"project-leads-rfq-apply-v1",workspaceId,crmUserId:userId,actor:f.response.actor,leadId,leadVersion:3,currencyCode:"USD",calculationDate:"2026-12-10",operation:"preview",fingerprint,syncCatalog:false,offers};
 const receipt={...preview,operation:"apply",version:4,updatedCount:1,revisionId:uid(12),totals:{costTotal:"0.00",sellingTotal:"0.00",marginTotal:"0.00",marginPct:"0.00",priced:1,pending:0,missingFx:0,ready:true}};
 const calls=[],auth=f.auth;
 let capability={code:"22023",message:"Invalid RFQ application request"};
 const repository=createProjectLeadsRepository({auth,workspaceId,api:{async rpc(name,args){calls.push({name,args});if(args.p_expected_version===null)throw Object.assign(Error(capability.message),capability);return structuredClone(args.p_operation==="preview"?preview:receipt);}}});
 return {repository,preview,receipt,calls,auth,selection,input:{leadId,leadVersion:3,selection},setCapability:value=>{capability=value;}};
}
test("capability recognizes only the exact inactive or installed response",async()=>{
 const f=applicationFixture();assert.equal(await f.repository.rfqApplyAvailable({leadId}),true);
 f.setCapability({code:"PGRST202",message:"Missing RPC"});assert.equal(await f.repository.rfqApplyAvailable({leadId}),false);
 f.setCapability({code:"42501",message:"Denied"});await assert.rejects(f.repository.rfqApplyAvailable({leadId}),/Denied/);
 assert.ok(f.calls.every(({args})=>args.p_operation==="preview"&&args.p_expected_version===null&&args.p_selection.length===0));
});
test("application sends only identities and reviewed fingerprint",async()=>{
 const f=applicationFixture(),preview=await f.repository.previewRfqApplication(f.input);
 assert.equal(preview.offers[0].quotedPrice,"0");
 const receipt=await f.repository.applyRfqPrices({...f.input,preview});assert.equal(receipt.version,4);
 assert.deepEqual(f.calls.map(({args})=>args),["preview","apply"].map(op=>({p_workspace_id:workspaceId,p_lead_id:leadId,p_expected_version:3,p_operation:op,p_selection:f.selection,p_preview_fingerprint:op==="preview"?null:preview.fingerprint})));
});
test("application rejects duplicate inputs, foreign or stale previews and session changes",async()=>{
 const f=applicationFixture();await assert.rejects(f.repository.previewRfqApplication({...f.input,selection:[f.selection[0],f.selection[0]]}),/Invalid RFQ application selection/);
 const preview=await f.repository.previewRfqApplication(f.input);
 await assert.rejects(f.repository.applyRfqPrices({...f.input,preview:{...preview,crmUserId:uid(9)}}),/Review a current/);
 await assert.rejects(f.repository.applyRfqPrices({...f.input,selection:[{...f.selection[0],boqVersion:2}],preview}),/Invalid RFQ application/);
 f.auth.isSignedIn=false;await assert.rejects(f.repository.applyRfqPrices({...f.input,preview}),/session changed/);assert.equal(f.calls.length,1);
});
test("application rejects malformed preview and commit receipt",async()=>{
 for(const patch of [{rfqVersion:5},{quotedPrice:0},{state:"INCOMPLETE"},{supplierId:"bad"},{boqLineId:uid(19)}]){
  const f=applicationFixture();Object.assign(f.preview.offers[0],patch);await assert.rejects(f.repository.previewRfqApplication(f.input),/Invalid RFQ application response/);
 }
 for(const patch of [{version:5},{updatedCount:2},{revisionId:"bad"},{fingerprint:"b".repeat(32)},{syncCatalog:true}]){
  const f=applicationFixture(),preview=await f.repository.previewRfqApplication(f.input);Object.assign(f.receipt,patch);await assert.rejects(f.repository.applyRfqPrices({...f.input,preview}),/Invalid RFQ application response/);
 }
});
