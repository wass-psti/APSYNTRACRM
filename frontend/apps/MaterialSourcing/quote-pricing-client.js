// Candidate UI contract. Deploy only after the approved selected-quote SQL is active.
import {authorizeMaterialSourcingViewer,authorizeMaterialSourcingItem,revalidateMaterialSourcingSession} from '../../material-sourcing-application.js';
import {MATERIAL_SOURCING_BOARD_ID} from '../../material-sourcing-schema-plan.js';
import {calculatePricingPreview,same} from './pricing-panel.js?v=cp-ms-crm-06a1';
import {validateForexBoardRates} from './forex-board.js?v=cp-ms-crm-06a1';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const keys=['quantity','source','buyingPrice','currency','shipping','shipCurrency'];
const currencies=['PHP','USD','EUR'];
const exactDecimal=value=>typeof value==='string'&&/^(0|[1-9]\d*)(\.\d+)?$/.test(value);
const normalized=value=>String(value).replace(/(\.\d*?)0+$/,'$1').replace(/\.$/,'');
const validRevision=n=>Number.isSafeInteger(n)&&n>0;
const fail=message=>{throw Error(message);};
const scope=input=>({...input,boardId:MATERIAL_SOURCING_BOARD_ID});
function current(input){if(input.isCurrent&&!input.isCurrent())fail('Material view changed.');}
export function validateQuotePricingReview(review,input,row=null,source=null){
 if(!review||review.workspaceId!==input.workspaceId||review.itemId!==input.itemId||
  !uuid.test(review.rfqId||'')||!uuid.test(review.quoteId||'')||!validRevision(review.rfqRevision)||!validRevision(review.quoteRevision))fail('Quotation pricing scope mismatch.');
 const {draft,forex,quote,freight,state}=review;
 if(!draft||Object.keys(draft).length!==keys.length||keys.some(key=>!Object.hasOwn(draft,key))||
  !['Local','Import'].includes(draft.source)||!currencies.includes(draft.currency)||!currencies.includes(draft.shipCurrency)||
  !['quantity','buyingPrice','shipping'].every(key=>exactDecimal(draft[key])))fail('Invalid quotation pricing draft.');
 if(!quote||quote.id!==review.quoteId||quote.revision!==review.quoteRevision||
  quote.tax_basis!=='tax_exclusive'||normalized(quote.quantity)!==normalized(draft.quantity)||
  normalized(quote.unit_price)!==normalized(draft.buyingPrice)||quote.currency!==draft.currency||quote.shipping_currency!==draft.shipCurrency||
  typeof quote.supplier!=='string'||typeof quote.reference!=='string')fail('Quotation terms mismatch.');
 if(row){
  const selected=row.snapshot?.selection,chosen=row.snapshot?.quotes?.find(q=>q.id===selected?.quote_id&&q.revision===selected.quote_revision);
  if(row.rfq_id!==review.rfqId||row.revision!==review.rfqRevision||selected?.quote_id!==review.quoteId||selected?.quote_revision!==review.quoteRevision||
   !['selected','po_linked'].includes(row.snapshot?.status)||!chosen||source!==draft.source||
   !['supplier','reference','quantity','unit_price','currency','shipping_total','shipping_currency','tax_basis','issued_on','valid_until','lead_weeks'].every(key=>chosen[key]===quote[key]))fail('Selected quotation changed.');
 }
 if(!state||state.workspaceId!==input.workspaceId||state.itemId!==input.itemId||state.fxSnapshotId!==null||!state.public||!state.private)fail('Pricing baseline mismatch.');
 validateForexBoardRates(forex,input.workspaceId);
 if(!freight||!['quotedTotal','perUnit','quotedPhp','allocatedPhp'].every(key=>exactDecimal(freight[key]))||
  !/^-?(0|[1-9]\d*)\.\d{2}$/.test(freight.differencePhp||'')||
  normalized(freight.quotedTotal)!==normalized(quote.shipping_total)||normalized(freight.perUnit)!==normalized(draft.shipping)||freight.currency!==draft.shipCurrency)fail('Freight allocation mismatch.');
 const calculated=calculatePricingPreview({...draft,usd:forex.usd.rate,eur:forex.eur.rate});
 if(calculated.status!=='complete'||!same(calculated,review.calculation))fail('Pricing calculation mismatch.');
 return review;
}
function validateReceipt(receipt,input,operationId=null,review=null){
 if(!receipt||!uuid.test(receipt.operationId||'')||(operationId!==null&&receipt.operationId!==operationId)||
  !Number.isFinite(Date.parse(receipt.recordedAt)))fail('Quotation pricing receipt mismatch.');
 const savedReview=validateQuotePricingReview(receipt.review,input);
 if(review&&!same(savedReview,review))fail('Reviewed quotation changed.');
 const pricing=receipt.pricing;
 if(!pricing||pricing.workspaceId!==input.workspaceId||pricing.itemId!==input.itemId||!uuid.test(pricing.pricingVersionId||'')||
  !uuid.test(pricing.fxSnapshotId||'')||pricing.formulaVersion!=='mrh-pricing-v1'||
  !same(pricing.calculation,savedReview.calculation))fail('Saved pricing receipt mismatch.');
 for(const key of keys){
  const actual=pricing.pricingInputs?.[key],expected=savedReview.draft[key];
  if(['quantity','buyingPrice','shipping'].includes(key)?normalized(actual)!==normalized(expected):actual!==expected)fail('Saved pricing input mismatch.');
 }
 if(pricing.pricingInputs.usd!==savedReview.forex.usd.rate||pricing.pricingInputs.eur!==savedReview.forex.eur.rate)fail('Saved FX mismatch.');
 return receipt;
}
export async function reviewSelectedQuotePricing(input,row,source){
 const s=scope(input),actor=await authorizeMaterialSourcingViewer(s);current(s);
 const raw=await s.api.rpc('mrh_review_selected_quote_pricing',{p_item:s.itemId,p_rfq:row.rfq_id,p_revision:row.revision,p_source:source});
 await revalidateMaterialSourcingSession(s,actor);current(s);
 return validateQuotePricingReview(raw,s,row,source);
}
export async function readQuotePricingLinks(input,operationId=null){
 const s=scope(input),actor=await authorizeMaterialSourcingViewer(s);current(s);
 if(operationId!==null&&!uuid.test(operationId))fail('Invalid operation identifier.');
 const raw=await s.api.rpc('mrh_read_quote_pricing_links',{p_item:s.itemId,p_operation:operationId});
 await revalidateMaterialSourcingSession(s,actor);current(s);
 if(raw?.workspaceId!==s.workspaceId||raw.itemId!==s.itemId||!Array.isArray(raw.rows)||raw.rows.length>(operationId?1:50))fail('Quotation history scope mismatch.');
 return raw.rows.map(row=>validateReceipt(row,s,operationId));
}
export async function saveSelectedQuotePricing(input,operationId,review){
 const s=scope(input),actor=await authorizeMaterialSourcingItem({...s,edit:true});current(s);
 if(!uuid.test(operationId))fail('Invalid operation identifier.');
 validateQuotePricingReview(review,s);
 // Never retry a mutation automatically. Reconcile its exact operation ID.
 let receipt=null;
 try{
  const raw=await s.api.rpc('mrh_save_selected_quote_pricing',{p_item:s.itemId,p_operation:operationId,p_review:review});
  await revalidateMaterialSourcingSession(s,actor);current(s);
  receipt=validateReceipt(raw,s,operationId,review);
 }catch(error){
  current(s);
  const rows=await readQuotePricingLinks(s,operationId);
  if(rows.length!==1)throw error;
  return validateReceipt(rows[0],s,operationId,review);
 }
 const rows=await readQuotePricingLinks(s,operationId);
 if(rows.length!==1||!same(rows[0],receipt))fail('Saved quotation pricing readback unavailable.');
 return receipt;
}
