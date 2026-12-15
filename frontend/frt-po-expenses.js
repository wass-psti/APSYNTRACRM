/** PO expense linkage: signed lookup, exact identity and optional form values. */
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const kinds=new Set(['native','legacy']);
export const PO_EXPENSE_FIELDS=Object.freeze(['poExpenseNumber','poExpenseOrderId','poExpenseRecordKind']);

export function normalizePoExpenseReference(value){
 const number=String(value?.poExpenseNumber??'').trim();
 const id=String(value?.poExpenseOrderId??'').trim();
 const kind=String(value?.poExpenseRecordKind??'').trim();
 if(number.length>180||Boolean(id)!==Boolean(kind)||id&&(!number||!uuid.test(id)||!kinds.has(kind)))
  throw Error('Invalid PO expense reference.');
 return {poExpenseNumber:number,poExpenseOrderId:id,poExpenseRecordKind:kind};
}
export function collectPoExpenseReference(formData){
 if(!formData.has('poExpenseNumber'))return {};
 return normalizePoExpenseReference(Object.fromEntries(PO_EXPENSE_FIELDS.map(key=>[key,formData.get(key)])));
}
export function validatePoExpenseOptions(value,workspaceId){
 if(value?.workspaceId!==workspaceId||!Array.isArray(value.items)||value.items.length>50)
  throw Error('Order Intake PO lookup unavailable.');
 const seen=new Set();
 return value.items.map(row=>{
  const ref=normalizePoExpenseReference({poExpenseNumber:row.po_number,poExpenseOrderId:row.id,poExpenseRecordKind:row.record_kind});
  if(!ref.poExpenseOrderId)throw Error('Invalid Order Intake identity.');
  const key=ref.poExpenseRecordKind+':'+ref.poExpenseOrderId;
  if(seen.has(key))throw Error('Duplicate Order Intake identity.');
  seen.add(key);
  const label=[ref.poExpenseNumber,row.client_name,row.company,row.date_received,row.currency,ref.poExpenseRecordKind]
   .filter(Boolean).join(' · ');
  return {key,label,...ref};
 });
}
export function validatePoExpenseSummary(value,{workspaceId,orderId,recordKind}){
 if(value?.workspaceId!==workspaceId||value?.orderId!==orderId||value?.recordKind!==recordKind||
    value?.currency!=='PHP'||!Number.isSafeInteger(value.requestCount)||value.requestCount<0||
    typeof value.total!=='string'||!/^\d{1,36}\.\d{2}$/.test(value.total)||
    (value.requestCount===0&&value.total!=='0.00'))
  throw Error('Linked expense total unavailable.');
 return {currency:'PHP',requestCount:value.requestCount,total:value.total};
}

export function formatLinkedExpenseValue(summary){
 if(!summary)return 'Unavailable';
 return '₱ '+summary.total.replace(/\B(?=(\d{3})+(?!\d)\.)/g,',');
}
export function formatLinkedExpenseStatus(summary,orderCurrency){
 if(!summary)return 'Linked request total unavailable; refreshing automatically.';
 return summary.requestCount+' active linked request(s) · PHP'+
  (orderCurrency!=='PHP'?' · No currency conversion applied.':' · Recorded source figures preserved.');
}
export function ensurePoExpenseReferenceReady(view){
 const input=view?.querySelector('[name="poExpenseNumber"]');
 if(input?.disabled&&input.value.trim())throw Error('Saved PO reference is still unavailable. Retry the lookup or reopen before submitting.');
}
export function renderPoExpenseField(){
 return '<div class="frt-wizard-field" data-frt-po-expense hidden>'+
  '<label for="frt-po-expense-number">PO # Expenses</label>'+
  '<input id="frt-po-expense-number" name="poExpenseNumber" maxlength="180" placeholder="Enter or search PO number" autocomplete="off" disabled>'+
  '<input type="hidden" name="poExpenseOrderId" disabled><input type="hidden" name="poExpenseRecordKind" disabled>'+
  '<select id="frt-po-expense-options" data-frt-po-options aria-label="Choose Order Intake purchase order" disabled><option value="">Search or select a purchase order</option></select>'+
  '<p data-frt-po-status role="status" aria-live="polite" class="frt-wizard-helper"></p></div>';
}

export async function mountFRTPoExpensePicker(view,{api,workspaceId,isCurrent=()=>true,editable=true}){
 const host=view?.querySelector('[data-frt-po-expense]');
 if(!host||!api||!editable)return false;
 const input=host.querySelector('[name="poExpenseNumber"]');
 const id=host.querySelector('[name="poExpenseOrderId"]');
 const kind=host.querySelector('[name="poExpenseRecordKind"]');
 const select=host.querySelector('[data-frt-po-options]');
 const status=host.querySelector('[data-frt-po-status]');
 let generation=0,timer,options=[],lookupUnavailable=false;
 const current=()=>view.isConnected&&isCurrent();
 const render=rows=>{
  options=rows;
  select.replaceChildren();
  const placeholder=select.ownerDocument.createElement('option');
  placeholder.value='';placeholder.textContent='Select an Order Intake purchase order';select.append(placeholder);
  for(const row of rows){
   const option=select.ownerDocument.createElement('option');
   option.value=row.key;option.textContent=row.label;select.append(option);
  }
  select.value=kind.value&&id.value?kind.value+':'+id.value:'';
 };
 async function showSummary(){
  if(!id.value||!kind.value)return;
  const ticket=++generation,orderId=id.value,recordKind=kind.value;
  try{
   const result=validatePoExpenseSummary(await api.rpc('order_intake_linked_expenses',{
    p_workspace_id:workspaceId,p_order_id:orderId,p_record_kind:recordKind}),{workspaceId,orderId,recordKind});
   if(ticket!==generation||!current())return;
   status.textContent='Linked requested expenses: PHP '+result.total+' · '+result.requestCount+' saved request(s).';
  }catch{
   if(ticket===generation&&current())status.textContent='PO linked. Expense total unavailable; retry selection to refresh.';
  }
 }
 async function lookup(search,initial=false){
  const ticket=++generation;
  try{
   const rows=validatePoExpenseOptions(await api.rpc('frt_po_expense_options',{
    p_workspace_id:workspaceId,p_search:search.trim(),p_limit:30}),workspaceId);
   if(ticket!==generation||!current())return false;
   if(initial){host.hidden=false;input.disabled=id.disabled=kind.disabled=select.disabled=false;}
   render(rows);
   status.textContent=id.value?'Linked to the selected Order Intake record.':
    rows.length?'Select a matching PO, or retain the entered reference.':
    'No available matching order. Manual entry is supported.';
   if(id.value)void showSummary();
   return true;
  }catch(error){
   if(ticket!==generation||!current())return false;
   if(initial)lookupUnavailable=!['PGRST202','42883'].includes(error?.code)&&Number(error?.status)!==404;
   if(!initial){render([]);status.textContent='PO lookup unavailable. Manual entry is supported.';}
   return false;
  }
 }
 // Until the corresponding signed contract is available, leave the controls
 // disabled so a pre-migration deployment cannot silently drop the reference.
 if(!await lookup(input.value,true)){
  if(!current())return false;
  if(lookupUnavailable){
   host.hidden=false;input.disabled=id.disabled=kind.disabled=select.disabled=false;
   status.textContent='PO lookup unavailable. Enter a reference manually or type to retry.';
  }else{
   if(input.value.trim()){
    host.hidden=false;
    status.textContent='Saved PO reference could not be loaded. Reopen the form to retry before saving.';
   }
   return false;
  }
 }
 input.addEventListener('input',()=>{
  id.value='';kind.value='';select.value='';
  ++generation;clearTimeout(timer);
  status.textContent='Searching Order Intake…';
  timer=setTimeout(()=>{if(current())void lookup(input.value);},250);
 });
 select.addEventListener('change',()=>{
  const row=options.find(item=>item.key===select.value);
  if(!row)return;
  ++generation;clearTimeout(timer);
  input.value=row.poExpenseNumber;id.value=row.poExpenseOrderId;kind.value=row.poExpenseRecordKind;
  status.textContent='Linked to the selected Order Intake record.';
  input.dispatchEvent(new Event('change',{bubbles:true}));
  void showSummary();
 });
 return true;
}
