import {validateVatTreatment,vatTreatmentMarkup} from './order-intake-vat-treatment.js';
import {oiIcon} from './order-intake-icons.js';
/** Historical corrections are operational overrides, not native order creation. */
const groups=[
 ['Basic Information',[
  ['client_name','Client name'],['po_date','PO date'],['date_received','Date received'],['delivery_date','Delivery date'],['industry','Industry']]],
 ['Reported Financial Details',[
  ['currency','Currency'],['po_amount','Reported PO amount'],['vat_classification','VAT treatment'],['vat_rate','Reported VAT rate (%)'],
  ['vat_exclusive_amount','Reported VAT-exclusive amount'],['vat_amount','Reported VAT amount'],
  ['procurement_expenses','Reported procurement expenses'],['gross_profit','Reported profit']]],
 ['Assignment & Vendor',[
  ['buyer_in_charge','Buyer in charge'],['end_user_in_charge','End user in charge'],['company','Company'],['account_manager','Account manager']]],
 ['Notes',[['notes','Notes']]]
];
const fields=groups.flatMap(([,items])=>items);
const dates=new Set(['po_date','date_received','delivery_date']);
const money=new Set(['po_amount','vat_rate','vat_exclusive_amount','vat_amount','procurement_expenses','gross_profit']);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const maxLength=key=>key==='notes'?12000:['buyer_in_charge','end_user_in_charge'].includes(key)?1000:240;
export function historicalEditable(row){
 return row?.record_kind==='legacy'&&row.historical_details_editable===true&&row.archived!==true&&Number.isSafeInteger(row.revision)&&row.revision>0;
}
export function historicalEditorMarkup(row){
 if(!historicalEditable(row))throw Error('Historical detail editing is not available for this record.');
 const field=([key,label])=>{
  const value=esc(row[key]);
  if(key==='vat_rate')return '<label>'+label+'<input type="text" name="vat_rate" value="'+value+'" inputmode="decimal" list="oi-history-vat-rates" placeholder="Unknown" autocomplete="off"><datalist id="oi-history-vat-rates"><option value="12" label="12% VAT"></option><option value="0" label="0% — no VAT charged"></option></datalist></label>';
  if(key==='vat_classification')return Object.hasOwn(row,key)?vatTreatmentMarkup(row[key],{name:'vat_classification'}):'';
  if(key==='notes')return '<label>'+label+'<textarea name="'+key+'" rows="3" maxlength="12000">'+value+'</textarea></label>';
  return '<label>'+label+'<input type="text" name="'+key+'" value="'+value+'" maxlength="'+maxLength(key)+'"'+
   (dates.has(key)?' placeholder="YYYY-MM-DD"':money.has(key)?' inputmode="decimal"':key==='currency'?' list="oi-history-currencies" placeholder="Unknown"':'')+'></label>';
 };
 return '<div class="oi-editor-layout"><p class="oi-history-notice">Original import retained. PO number: <strong>'+esc(row.po_number)+'</strong> · Revision '+row.revision+'. Status is managed through the workflow. Blank values remain unknown; changing currency does not convert amounts. Verify financial corrections against the source PO. Reported financial values are not recalculated.</p>'+
 '<datalist id="oi-history-currencies"><option value="PHP"><option value="USD"><option value="EUR"><option value="GBP"><option value="JPY"><option value="SGD"><option value="AUD"><option value="CAD"></datalist>'+
 groups.map(([heading,items])=>'<section class="oi-editor-section"><h3>'+oiIcon(({'Basic Information':'clipboard-list','Reported Financial Details':'wallet','Assignment & Vendor':'users','Notes':'file-text'})[heading])+heading+'</h3><div class="oi-editor">'+items.map(field).join('')+'</div></section>').join('')+
 '<label><input type="checkbox" name="confirmFinancialCorrection"> I verified any changed financial values and currency against the source PO; no conversion or recalculation is implied.</label><p data-oi-editor-error role="alert"></p></div>';
}
export function historicalPatch(row,draft){
 if(!historicalEditable(row))throw Error('Historical detail editing is not available.');
 const patch={};
 for(const [key,label] of fields){
  if(!Object.hasOwn(draft,key))continue;
  const original=String(row[key]??'');
  const raw=String(draft[key]??'');
  if(raw===original)continue;
  const value=raw.trim()||null;
  if(value===(row[key]??null))continue;
  if(value!==null){
   if(value.length>maxLength(key))throw Error(label+' is too long.');
   if(dates.has(key)){
    const parsed=new Date(value+'T00:00:00Z');
    if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(parsed.getTime())||parsed.toISOString().slice(0,10)!==value)throw Error('Enter valid '+label.toLowerCase()+'.');
   }
   if(key==='currency'&&!/^[A-Z]{3}$/.test(value))throw Error('Enter a three-letter uppercase currency code.');
   if(money.has(key)&&(!/^-?\d{1,32}(?:\.\d{1,30})?$/.test(value)||(key==='vat_rate'&&value.startsWith('-'))))throw Error('Enter a valid reported decimal for '+label+'.');
  }
  patch[key]=value;
 }
 if(Object.keys(patch).some(key=>key==='currency'||key==='vat_classification'||money.has(key))&&!draft.confirmFinancialCorrection)throw Error('Verify the financial correction against the source PO.');
 const next={...row,...patch};
 if(Object.hasOwn(row,'vat_classification')||Object.hasOwn(patch,'vat_classification'))validateVatTreatment(next.vat_classification,next.vat_rate);
 if(('po_date' in patch||'delivery_date' in patch)&&next.po_date&&next.delivery_date&&next.delivery_date<next.po_date)throw Error('Delivery date cannot precede PO date.');
 return patch;
}
export function createHistoricalEditorSave({client,row,isCurrent=()=>true}){
 let busy=false;
 return async draft=>{
  if(busy||!isCurrent())throw Error('Editor unavailable. Reopen the historical order.');
  const patch=historicalPatch(row,draft);
  if(!Object.keys(patch).length)return row;
  busy=true;
  try{
   const saved=await client.updateHistoricalDetails(row,patch);
   if(!isCurrent())throw Error('Save may have completed. Reopen the order to verify.');
   const actual=await client.detail(row.id);
   if(saved.revision!==row.revision+1||actual.revision!==saved.revision||
    actual.id!==row.id||actual.workspace_id!==row.workspace_id||actual.record_kind!=='legacy'||
    !Object.entries(patch).every(([key,value])=>actual[key]===value))
    throw Error('Historical correction could not be reconciled. Refresh before retrying.');
   return actual;
  }finally{busy=false;}
 };
}
