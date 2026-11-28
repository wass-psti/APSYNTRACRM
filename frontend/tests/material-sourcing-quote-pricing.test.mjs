import test from 'node:test';
import assert from 'node:assert/strict';
import {id,userId,workspaceId} from '../../scripts/fixtures/cp-ms-crm-03-fixture.mjs';
import {calculatePricingPreview} from '../apps/MaterialSourcing/pricing-panel.js';
import {validateQuotePricingReview,reviewSelectedQuotePricing,saveSelectedQuotePricing,readQuotePricingLinks} from '../apps/MaterialSourcing/quote-pricing-client.js';
const itemId=id(700),rfqId=id(701),quoteId=id(702),operationId=id(703);
const forex={boardId:'3419881a-a980-4df4-89de-28a467955148',workspaceId,provider:'CRM FOREX board',usd:{itemId:id(900),rate:'64.25000000',date:'2026-10-19'},eur:{itemId:id(901),rate:'71.49000000',date:'2026-11-29'}};
const quote={id:quoteId,revision:2,supplier:'QA Supplier',reference:'Q-1',quantity:'3',unit_price:'100',currency:'USD',shipping_total:'100',shipping_currency:'PHP',tax_basis:'tax_exclusive',issued_on:'2026-11-29',valid_until:'2026-12-30',lead_weeks:'1'};
const row={rfq_id:rfqId,revision:7,snapshot:{status:'po_linked',quotes:[quote],selection:{quote_id:quoteId,quote_revision:2}}};
const draft={quantity:'3',source:'Import',buyingPrice:'100',currency:'USD',shipping:'33.333333',shipCurrency:'PHP'};
const calculation=calculatePricingPreview({...draft,usd:forex.usd.rate,eur:forex.eur.rate});
const review={workspaceId,itemId,rfqId,rfqRevision:7,quoteId,quoteRevision:2,quote,draft,forex,state:{workspaceId,itemId,fxSnapshotId:null,public:{},private:{}},calculation,
 freight:{quotedTotal:'100',currency:'PHP',perUnit:'33.333333',quotedPhp:'100.00',allocatedPhp:'99.99',differencePhp:'-0.01'}};
const receipt={operationId,review,recordedAt:'2026-11-29T00:00:00Z',pricing:{workspaceId,itemId,pricingVersionId:id(704),fxSnapshotId:id(705),formulaVersion:'mrh-pricing-v1',calculation,pricingInputs:{...draft,usd:forex.usd.rate,eur:forex.eur.rate}}};
function fixture({lost=false,missing=false}={}){
 const calls=[];
 const auth={isSignedIn:true,userId,getVerifiedUser:async()=>({id:userId})};
 const api={context:async()=>({user_id:userId,workspace_id:workspaceId,profile:{status:'active'}}),allowed:async()=>true,rpc:async(name,args)=>{
  calls.push([name,args]);
  if(name==='material_request_hub_bootstrap')return {workspaceId,role:'ADMIN'};
  if(name==='mrh_review_selected_quote_pricing')return structuredClone(review);
  if(name==='mrh_save_selected_quote_pricing'){if(lost)throw Error('Lost receipt');return structuredClone(receipt);}
  if(name==='mrh_read_quote_pricing_links')return {workspaceId,itemId,rows:missing?[]:[structuredClone(receipt)]};
  throw Error('unexpected '+name);
 }};
 return {scope:{api,auth,workspaceId,itemId,isCurrent:()=>true},calls};
}
test('review exact selection, freight allocation and v1 pricing with no writes',async()=>{
 const f=fixture();
 assert.deepEqual(await reviewSelectedQuotePricing(f.scope,row,'Import'),review);
 assert.equal(f.calls.filter(c=>c[0]==='mrh_save_selected_quote_pricing').length,0);
 for(const patch of [{quoteRevision:1},{rfqRevision:6},{itemId:id(999)},{calculation:{status:'complete'}}])
  assert.throws(()=>validateQuotePricingReview({...review,...patch},f.scope,row,'Import'));
});
test('save exact reviewed operation and verify signed readback',async()=>{
 const f=fixture();
 assert.deepEqual(await saveSelectedQuotePricing(f.scope,operationId,review),receipt);
 assert.equal(f.calls.filter(c=>c[0]==='mrh_save_selected_quote_pricing').length,1);
 assert.deepEqual(f.calls.find(c=>c[0]==='mrh_read_quote_pricing_links')[1],{p_item:itemId,p_operation:operationId});
 assert.deepEqual(await readQuotePricingLinks(f.scope),[receipt]);
});
test('lost receipt reconciles exact operation without a duplicate mutation',async()=>{
 const f=fixture({lost:true});
 assert.deepEqual(await saveSelectedQuotePricing(f.scope,operationId,review),receipt);
 assert.equal(f.calls.filter(c=>c[0]==='mrh_save_selected_quote_pricing').length,1);
 const missing=fixture({lost:true,missing:true});
 await assert.rejects(saveSelectedQuotePricing(missing.scope,operationId,review),/Lost receipt/);
 assert.equal(missing.calls.filter(c=>c[0]==='mrh_save_selected_quote_pricing').length,1);
});
test('departure prevents selected quotation save',async()=>{
 const f=fixture();
 await assert.rejects(saveSelectedQuotePricing({...f.scope,isCurrent:()=>false},operationId,review),/view changed/);
 assert.equal(f.calls.filter(c=>c[0]==='mrh_save_selected_quote_pricing').length,0);
});
