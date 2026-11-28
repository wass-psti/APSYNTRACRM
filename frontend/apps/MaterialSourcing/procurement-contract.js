// Candidate client. Not wired into the production route before SQL activation.
import {authorizeMaterialSourcingViewer,authorizeMaterialSourcingItem,revalidateMaterialSourcingSession} from '../../material-sourcing-application.js';
import {validateForexBoardRates,readForexBoardRates} from './forex-board.js?v=cp-ms-crm-06a1';
import {MATERIAL_SOURCING_BOARD_ID} from '../../material-sourcing-schema-plan.js';

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const commands=['create','add_quote','amend_quote','select_quote','link_po','cancel','reopen'];
const currencies=['PHP','USD','EUR'];
const validId=v=>typeof v==='string'&&UUID.test(v);
const fail=message=>{throw Error(message);};
const scope=input=>({...input,boardId:MATERIAL_SOURCING_BOARD_ID});
function revision(value){return Number.isSafeInteger(value)&&value>0;}

// Exact fixed-point arithmetic, no currency conversion or new pricing engine.
// Numeric inputs must be in the candidate's four-decimal domain.
function scaled(value){
 const raw=String(value);
 if(!/^(?:0|[1-9]\d*)(?:\.\d{1,4})?$/.test(raw))fail('Invalid quotation number.');
 const [whole,decimal='']=raw.split('.');
 const n=BigInt(whole)*10000n+BigInt(decimal.padEnd(4,'0'));
 if(n>10000000000000n)fail('Quotation number out of range.');
 return n;
}
function formatScaled(n,places){
 const s=n.toString().padStart(places+1,'0');
 return s.slice(0,-places)+'.'+s.slice(-places);
}
export function compareProcurementQuotes(quotes,{asOf}={}){
 if(!Array.isArray(quotes)||quotes.length<2) return {comparable:false,reason:'At least two quotations required.'};
 if(typeof asOf!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(asOf))fail('Explicit comparison date required.');
 const first=quotes[0],qty=scaled(first.quantity);
 if(qty===0n||!currencies.includes(first.currency)||!['tax_exclusive','tax_inclusive'].includes(first.tax_basis))
  return {comparable:false,reason:'Quantity, currency or tax basis unavailable.'};
 if(quotes.some(q=>scaled(q.quantity)!==qty||q.currency!==first.currency||
   q.shipping_currency!==first.currency||q.tax_basis!==first.tax_basis||
   typeof q.issued_on!=='string'||typeof q.valid_until!=='string'||q.issued_on>asOf||q.valid_until<asOf))
  return {comparable:false,reason:'Different or expired quotation terms; compare individually.'};
 const totals=quotes.map(q=>({id:q.id,total:scaled(q.unit_price)*qty+scaled(q.shipping_total)*10000n}));
 totals.sort((a,b)=>a.total<b.total?-1:a.total>b.total?1:0);
 return {comparable:true,currency:first.currency,taxBasis:first.tax_basis,
  totals:totals.map(t=>({id:t.id,quotedTotal:formatScaled(t.total,8)}))};
}
// Compare original quotation totals (freight is total, not per unit).
// The same board observations apply to every quote; no material price is saved.
export function compareProcurementQuotesPhp(quotes,{asOf,forex,workspaceId}={}){
 if(!Array.isArray(quotes)||quotes.length<2)return {comparable:false,reason:'At least two quotations required.'};
 const isDate=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
 if(!isDate(asOf))fail('Explicit comparison date required.');
 const pair=validateForexBoardRates(forex,workspaceId);
 const qty=scaled(quotes[0].quantity),taxBasis=quotes[0].tax_basis;
 if(qty===0n||!['tax_exclusive','tax_inclusive'].includes(taxBasis)||
  quotes.some(q=>scaled(q.quantity)!==qty||!currencies.includes(q.currency)||!currencies.includes(q.shipping_currency)||
   q.tax_basis!==taxBasis||!isDate(q.issued_on)||!isDate(q.valid_until)||q.issued_on>asOf||q.valid_until<asOf))
  return {comparable:false,reason:'Different quantities, invalid currencies, tax terms or quotation validity; compare individually.'};
 if(new Set(quotes.map(q=>q.id)).size!==quotes.length||quotes.some(q=>!validId(q.id)||!revision(q.revision)))fail('Invalid quotation identity.');
 const rate=currency=>currency==='PHP'?100000000n:BigInt(pair[currency.toLowerCase()].rate.replace('.',''));
 const totals=quotes.map(q=>{
  const buying=scaled(q.unit_price)*qty*rate(q.currency);
  const shipping=scaled(q.shipping_total)*10000n*rate(q.shipping_currency);
  return {id:q.id,revision:q.revision,total:buying+shipping};
 });
 totals.sort((a,b)=>a.total<b.total?-1:a.total>b.total?1:0);
 const denominator=100000000000000n;
 return {comparable:true,currency:'PHP',taxBasis,forex:pair,totals:totals.map(t=>({id:t.id,revision:t.revision,quotedTotal:formatScaled((t.total+denominator/2n)/denominator,2)}))};
}
export async function readProcurementComparisonForex(input){
 const s=scope(input),actor=await authorizeMaterialSourcingViewer(s);
 if(s.isCurrent&&!s.isCurrent())fail('Material view changed.');
 const pair=await readForexBoardRates(s.api,s.boardId,s.workspaceId);
 await revalidateMaterialSourcingSession(s,actor);
 if(s.isCurrent&&!s.isCurrent())fail('Material view changed.');
 return pair;
}
function normalizePage(raw,itemId,limit){
 if(raw?.item_id!==itemId||typeof raw.has_more!=='boolean'||!Array.isArray(raw.rows)||raw.rows.length>limit)
  fail('Invalid procurement readback.');
 const seen=new Set();
 for(const row of raw.rows){
  const s=row?.snapshot,key=row?.rfq_id+':'+row?.revision;
  if(!validId(row?.rfq_id)||!revision(row.revision)||seen.has(key)||!s||
    !['open','selected','po_linked','cancelled'].includes(s.status)||!Array.isArray(s.quotes)||s.quotes.length>50)
   fail('Invalid procurement history.');
  seen.add(key);
  const ids=new Set();
  for(const q of s.quotes){
   if(!validId(q.id)||!revision(q.revision)||ids.has(q.id))fail('Invalid quotation identity.');
   ids.add(q.id);
  }
  if(s.selection!=null&&!s.quotes.some(q=>q.id===s.selection.quote_id&&q.revision===s.selection.quote_revision))
   fail('Invalid selected quotation revision.');
 }
 return raw;
}
export async function readProcurement(input,{rfqId=null,beforeRevision=null,limit=50,offset=0}={}){
 const s=scope(input),{api,itemId,isCurrent=()=>true}=s;
 if((rfqId!==null&&!validId(rfqId))||(beforeRevision!==null&&(!rfqId||!revision(beforeRevision)))||
  !Number.isSafeInteger(limit)||limit<1||limit>100||!Number.isSafeInteger(offset)||offset<0)fail('Invalid procurement page.');
 const actor=await authorizeMaterialSourcingViewer(s);
 if(!isCurrent())fail('Material view changed.');
 const raw=await api.rpc('mrh_procurement_read',{p_item:itemId,p_rfq:rfqId,p_before_revision:beforeRevision,p_limit:limit,p_offset:offset});
 await revalidateMaterialSourcingSession(s,actor);
 if(!isCurrent())fail('Material view changed.');
 return normalizePage(raw,itemId,limit);
}
export async function applyProcurementCommand(input,command){
 const s=scope(input),{api,itemId,isCurrent=()=>true}=s;
 if(!validId(command?.rfqId)||!validId(command.operationId)||!commands.includes(command.command)||
  !Number.isSafeInteger(command.expectedRevision)||command.expectedRevision<0||
  !command.payload||typeof command.payload!=='object'||Array.isArray(command.payload))fail('Invalid procurement command.');
 const actor=await authorizeMaterialSourcingItem({...s,edit:true});
 if(!isCurrent())fail('Material view changed.');
 // Caller owns the reviewed command and stable operation ID. No auto-retry.
 const receipt=await api.rpc('mrh_procurement_apply',{p_item:itemId,p_rfq:command.rfqId,p_operation:command.operationId,
  p_expected_revision:command.expectedRevision,p_command:command.command,p_payload:command.payload});
 await revalidateMaterialSourcingSession(s,actor);
 if(!isCurrent()||receipt?.rfq_id!==command.rfqId||receipt.operation_id!==command.operationId||
    receipt.revision!==command.expectedRevision+1||typeof receipt.replayed!=='boolean')
  fail('Procurement outcome requires reconciliation. Preserve the operation identifier.');
 const page=await readProcurement(s,{rfqId:command.rfqId,beforeRevision:receipt.revision+1,limit:1});
 const row=page.rows[0];
 if(row?.rfq_id!==command.rfqId||row?.revision!==receipt.revision||row.command!==command.command)
  fail('Procurement receipt readback unavailable. Preserve the operation identifier.');
 return {receipt,row};
}
