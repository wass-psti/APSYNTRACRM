import {validateVatTreatment,vatTreatmentMarkup} from './order-intake-vat-treatment.js';
import {oiIcon} from './order-intake-icons.js';
import { ORDER_INTAKE_STATUSES } from './order-intake-native.js';
import { previewOrderFinancials } from './order-intake-projections.js';

export const ORDER_CURRENCIES = Object.freeze(['PHP','USD','EUR']);
const fields = [
 ['poNumber','po_number','PO number',240],['clientName','client_name','Client name',240],
 ['poDate','po_date','PO date'],['dateReceived','date_received','Date received'],['deliveryDate','delivery_date','Delivery date'],
 ['company','company','Company',240],['industry','industry','Industry',240],
 ['accountManager','account_manager','Account manager',240],['buyerInCharge','buyer_in_charge','Buyer in charge',1000],
 ['endUserInCharge','end_user_in_charge','End user in charge',1000],['currency','currency','Currency'],
 ['poAmount','po_amount','PO amount (VAT-inclusive)'],['vatRate','vat_rate','VAT rate (%)'],
 ['procurementExpenses','procurement_expenses','Procurement expenses'],
 ['status','status','Status'],['notes','notes','Notes',12000]
];
const required = new Set(['poNumber','clientName','company','industry','currency']);
const dates = new Set(['poDate','dateReceived','deliveryDate']);
const money = new Set(['poAmount','procurementExpenses']);
const suggestionFields = new Set(['clientName','company','industry','accountManager','buyerInCharge','endUserInCharge']);
const groups = [
 ['Basic Information',['poNumber','clientName','poDate','dateReceived','deliveryDate','industry']],
 ['Financial Details',['currency','poAmount','vatRate','procurementExpenses']],
 ['Assignment & Vendor',['buyerInCharge','endUserInCharge','company','accountManager']],
 ['Status & Notes',['status','notes']]
];
const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
export function nativeEditable(row) {
 return row?.record_kind==='native' && row.archived===false && Number.isSafeInteger(row.revision) && row.revision>0;
}
export function orderEditorDraft(row=null,{vatClassificationAvailable=false}={}) {
 if(row&&!nativeEditable(row))throw new Error('Historical orders retain their original source data.');
 if(row){
  const draft=Object.fromEntries(fields.map(([key,column])=>[key,String(row[column]??'')]));
  if(Object.hasOwn(row,'vat_classification'))draft.vatClassification=String(row.vat_classification??'');
  return draft;
 }
 return {poNumber:'',clientName:'',poDate:'',dateReceived:'',deliveryDate:'',company:'',industry:'',
  accountManager:'',buyerInCharge:'',endUserInCharge:'',currency:'',poAmount:'',vatRate:'',
  procurementExpenses:'0.00',status:'Working on it',notes:'',
  ...(vatClassificationAvailable?{vatClassification:'',vatClassificationRequired:true}:{})};
}
function validDate(value) {
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 const date=new Date(value+'T00:00:00Z');
 return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value;
}
export function validateOrderDraft(draft) {
 const order={};
 for(const [key,,label,max] of fields) {
  const value=String(draft[key]??'').trim();
  if(required.has(key)&&!value)throw new Error(label+' is required.');
  if(max&&value.length>max)throw new Error(label+' is too long.');
  if(dates.has(key)&&!validDate(value))throw new Error('Enter a valid '+label.toLowerCase()+'.');
  if(money.has(key)&&(!/^\d{1,16}(?:\.\d{1,2})?$/.test(value)||BigInt(value.split('.')[0])===9999999999999999n&&/[1-9]/.test(value.split('.')[1]||'')))throw new Error(label+' must be a non-negative amount with at most two decimal places.');
  if(key==='vatRate'&&(!/^\d{1,4}(?:\.\d{1,4})?$/.test(value)||Number(value)>9999))throw new Error('Enter a valid VAT rate (0–9999, at most four decimal places).');
  order[key]=value;
 }
 if(order.deliveryDate<order.poDate)throw new Error('Delivery date cannot precede PO date.');
 if(Number(order.dateReceived.slice(0,4))<1900||Number(order.dateReceived.slice(0,4))>2300)throw new Error('Date received must be within fiscal years 1900–2300.');
 if(!ORDER_CURRENCIES.includes(order.currency)||!ORDER_INTAKE_STATUSES.includes(order.status))throw new Error('Select a supported currency and status.');
 if(BigInt(order.poAmount.replace('.',''))===0n)throw new Error('PO amount must be greater than zero.');
 if(Object.hasOwn(draft,'vatClassification'))order.vatClassification=validateVatTreatment(draft.vatClassification,order.vatRate);
 const preview=previewOrderFinancials({amount:order.poAmount,vatRate:order.vatRate,expenses:order.procurementExpenses});
 return {order,preview};
}
function suggestionValues(key,suggestions) {
 if(!suggestionFields.has(key))return [];
 const values=Array.isArray(suggestions?.[key])?suggestions[key]:[];
 return [...new Set(values.map(value=>String(value??'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
}
function editorField(key,draft,suggestions) {
 const meta=fields.find(field=>field[0]===key);
 const [, , label,max]=meta;
 const value=esc(draft[key]);
 const marked=required.has(key)||dates.has(key)||money.has(key)||key==='vatRate'||key==='status';
 const title='<label>'+esc(label)+(marked?' <span class="oi-required" aria-hidden="true">*</span>':'');
 if(key==='notes')return title+'<textarea name="'+key+'" maxlength="'+max+'" rows="3">'+value+'</textarea></label>';
 if(key==='currency'||key==='status'){
  const values=key==='currency'?ORDER_CURRENCIES:ORDER_INTAKE_STATUSES;
  const placeholder=key==='currency'?'<option value="">Select currency</option>':'';
  return title+'<select name="'+key+'"'+(marked?' required':'')+'>'+placeholder+values.map(option=>'<option value="'+esc(option)+'"'+(draft[key]===option?' selected':'')+'>'+esc(option)+'</option>').join('')+'</select></label>';
 }
 if(key==='vatRate')return title+'<input name="vatRate" type="text" inputmode="decimal" value="'+value+'" list="oi-vat-rates" placeholder="Select or enter VAT rate" autocomplete="off" required><datalist id="oi-vat-rates"><option value="12" label="12% VAT"></option><option value="0" label="0% — no VAT charged"></option></datalist></label>';
 const numeric=money.has(key);
 const type=dates.has(key)?'date':'text';
 const suggestionsList=suggestionValues(key,suggestions);
 const listId='oi-suggestions-'+key;
 const listAttribute=suggestionsList.length?' list="'+listId+'"':'';
 const datalist=suggestionsList.length?'<datalist id="'+listId+'">'+suggestionsList.map(option=>'<option value="'+esc(option)+'"></option>').join('')+'</datalist>':'';
 return title+'<input name="'+key+'" type="'+type+'" value="'+value+'"'+(numeric?' inputmode="decimal"':'')+(max?' maxlength="'+max+'"':'')+(marked?' required':'')+listAttribute+'>'+datalist+'</label>';
}
export function orderEditorMarkup(draft,suggestions={}) {
 return '<div class="oi-editor-layout">'+groups.map(([heading,keys])=>
  '<section class="oi-editor-section"><h3>'+oiIcon(({ 'Basic Information':'clipboard-list','Financial Details':'wallet','Assignment & Vendor':'users','Status & Notes':'file-text'})[heading])+esc(heading)+'</h3><div class="oi-editor">'+keys.map(key=>(key==='vatRate'&&Object.hasOwn(draft,'vatClassification')?vatTreatmentMarkup(draft.vatClassification,{required:draft.vatClassificationRequired}):'')+editorField(key,draft,suggestions)).join('')+'</div>'+
  (heading==='Financial Details'?'<section class="oi-editor-preview" aria-live="polite"><h3>'+oiIcon('receipt')+'Live financial preview</h3><div data-oi-preview></div></section>':'')+'</section>'
 ).join('')+'<p role="alert" data-oi-editor-error></p></div>';
}
export function updateOrderEditorPreview(form) {
 const target=form.querySelector('[data-oi-preview]');
 if(!target)return;
 try{
  const data=Object.fromEntries(new FormData(form));
  const result=previewOrderFinancials({amount:data.poAmount,vatRate:data.vatRate,expenses:data.procurementExpenses});
  const entries=[['VAT-EX Amount',result.vatExclusiveAmount],['VAT Amount',result.vatAmount],['Gross Profit',result.grossProfit]];
  target.replaceChildren(...entries.map(([label,amount])=>{
   const line=target.ownerDocument.createElement('div'),name=target.ownerDocument.createElement('span'),value=target.ownerDocument.createElement('strong');
   line.className='oi-financial-preview-line';name.textContent=label;value.textContent=(data.currency||'')+' '+amount;
   line.append(name,value);return line;
  }));
 }catch{target.textContent='Enter a valid amount, VAT rate and expenses for the financial preview.';}
}
const normalizedDecimal = value => {
 const m=/^(\d+)(?:\.(\d+))?$/.exec(String(value));
 return m ? BigInt(m[1]).toString()+'.'+(m[2]||'').replace(/0+$/,'') : String(value);
};
export function matchesSavedOrder(row,order) {
 return nativeEditable(row)&&(!Object.hasOwn(order,'vatClassification')||String(row.vat_classification??'')===order.vatClassification)&&fields.every(([key,column])=>{
  const expected=key==='accountManager'?(order[key]||'Unassigned'):order[key];
  return money.has(key)||key==='vatRate'?normalizedDecimal(row[column])===normalizedDecimal(expected):String(row[column]??'')===expected;
 });
}
// A stable key is retained for the same create payload on retries. Never reuse
// one key for a different payload. Revision checks remain server-authoritative.
export function createOrderEditorSave({client,row=null,newId=()=>crypto.randomUUID(),isCurrent=()=>true}) {
 let requestId=null,serialized=null,busy=false,uncertain=false,savedId=null;
 if(row&&!nativeEditable(row))throw new Error('Historical records are read-only.');
 const save=async(draft,{isCurrent:invocationCurrent=()=>true}={})=>{
  // The durable create state is workspace-scoped. Each mounted editor supplies
  // its own immutable invocation guard so a closed or replaced modal never revives.
  const current=()=>isCurrent()&&invocationCurrent();
  if(busy)throw new Error('A save is already in progress.');
  if(!current())throw new Error('Order Intake session changed. Reopen the editor.');
  const {order,preview}=validateOrderDraft(draft);
  const next=JSON.stringify(order);
  if(uncertain&&serialized!==next)throw new Error('Previous save outcome is uncertain. Retry the original values or check All Orders before starting a different order.');
  if(serialized!==next){requestId=row?null:newId();serialized=next;savedId=null;}
  busy=true;
  try{
   if(!savedId){
    try{
     const result=row?await client.update(row.id,row.revision,order):await client.create(order,requestId);
     savedId=result.id;
    }catch(error){
     // A lost update response can be reconciled by authoritative revision and field readback.
     if(row&&current()){
      const actual=await client.detail(row.id).catch(()=>null);
      if(actual?.revision===row.revision+1&&matchesSavedOrder(actual,order))savedId=actual.id;
     }
     if(!savedId){uncertain=!(Number(error?.status)>=400&&Number(error?.status)<500&&![408,429].includes(Number(error.status)));throw error;}
    }
   }
   if(!current())throw new Error('Save may have completed. Reopen Order Intake to verify.');
   const actual=await client.detail(savedId);
   if(!current())throw new Error('Save may have completed. Reopen Order Intake to verify.');
   if(!matchesSavedOrder(actual,order)||actual.vat_exclusive_amount!==preview.vatExclusiveAmount||
    actual.vat_amount!==preview.vatAmount||actual.gross_profit!==preview.grossProfit)throw new Error('Save outcome could not be reconciled. Retry readback using the original values.');
   uncertain=false;
   return actual;
  }catch(error){if(savedId)uncertain=true;throw error;}
  finally{busy=false;}
 };
 save.pendingDraft=()=>uncertain&&serialized?JSON.parse(serialized):null;
 return save;
}
