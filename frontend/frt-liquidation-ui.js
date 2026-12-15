/** Receipt form; no local-only financial save. */
import {projectFRTDraftReconciliation} from './frt-liquidation.js';
import {lucideMarkup} from './lucide-icons.js';
const icon=name=>'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+lucideMarkup(name)+'</svg>';
const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({
 '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
}[c]));
export function liquidationReceiptRow(receipt={},index=0){
 const fields=[
  ['description','Expense description','text',true,500],
  ['receiptDate','Receipt date','date',true,10],
  ['amount','Amount spent','text',true,24],
  ['orInvoiceNo','OR / Invoice reference','text',false,150],
  ['vendor','Vendor','text',false,250]
 ];
 return '<fieldset class="frt-receipt-row"><legend>Receipt '+(index+1)+'</legend><div class="frt-liquidation-receipt-grid">'+
 fields.map(([name,label,type,required,max])=>
  '<label class="field">'+escape(label)+'<input name="receipt_'+index+'_'+name+
  '" data-frt-receipt="'+name+'" type="'+type+'" maxlength="'+max+'"'+
  (required?' required':'')+' value="'+escape(receipt[name]||'')+'"></label>'
 ).join('')+'</div><button type="button" class="secondary" data-frt-receipt-remove>'+icon('trash-2')+'Remove receipt</button></fieldset>';
}
export function renderFRTLiquidationForm(snapshot){
 const list=snapshot.items.length?snapshot.items:[{}];
 const metric=(label,value)=>'<div><span>'+escape(label)+'</span><strong>'+escape(value)+'</strong></div>';
 return '<div class="frt-liquidation-workspace"><div class="frt-liquidation-summary" aria-label="Signed liquidation balances">'+
  metric('Authoritative request amount',snapshot.requestedAmount)+metric('Saved liquidation',snapshot.spentAmount)+
  metric('Remaining',snapshot.remainingAmount)+metric('Reconciliation',snapshot.reconciliationState||'NOT_SUBMITTED')+'</div>'+
  '<div class="frt-liquidation-draft" aria-live="polite" data-frt-liquidation-requested="'+escape(snapshot.requestedAmount)+'"><span data-frt-liquidation-receipt-count>'+list.length+' receipt(s)</span><span>Draft receipt total <strong data-frt-liquidation-draft-total>Incomplete receipts</strong></span><span>Draft reconciliation <strong data-frt-liquidation-draft-balance>Incomplete receipts</strong></span></div>'+
  '<div data-frt-receipt-list>'+list.map(liquidationReceiptRow).join('')+'</div>'+
  '<button class="secondary" type="button" data-frt-receipt-add>'+icon('plus')+'Add another expense</button>'+
  '<label class="field">Notes (optional)<textarea name="frtLiquidationNotes" maxlength="2000" rows="2">'+
  escape(snapshot.notes||'')+'</textarea></label>'+
  '<p class="note">Submission changes financial records and remains subject to server authorization. The draft total is a preview, not a saved balance.</p></div>';
}
export function enhanceFRTLiquidationForm(modal){
 const list=modal?.querySelector('[data-frt-receipt-list]');
 if(!list)return;
 const refreshSummary=()=>{
  const count=modal.querySelector('[data-frt-liquidation-receipt-count]');
  const total=modal.querySelector('[data-frt-liquidation-draft-total]');
  if(count)count.textContent=list.children.length+' receipt(s)';
  const balance=modal.querySelector('[data-frt-liquidation-draft-balance]');
  const requested=modal.querySelector('[data-frt-liquidation-requested]')?.dataset.frtLiquidationRequested;
  try{
   const draft=projectFRTDraftReconciliation(requested,collectFRTLiquidationForm(modal).items);
   if(total)total.textContent='₱'+draft.totalSpent;
   if(balance)balance.textContent=draft.balanceLabel+' — ₱'+draft.balanceAmount;
  }catch{
   if(total)total.textContent='Incomplete receipts';
   if(balance)balance.textContent='Incomplete receipts';
  }
  list.querySelectorAll('[data-frt-receipt-remove]').forEach(button=>{
   button.hidden=list.children.length<=1;
   button.disabled=list.children.length<=1;
  });
  const add=modal.querySelector('[data-frt-receipt-add]');
  if(add)add.disabled=list.children.length>=100;
 };
 const renumber=()=>{
  [...list.querySelectorAll('.frt-receipt-row')].forEach((row,i)=>{
   row.querySelector('legend').textContent='Receipt '+(i+1);
   row.querySelectorAll('[data-frt-receipt]').forEach(input=>{
    input.name='receipt_'+i+'_'+input.dataset.frtReceipt;
   });
  });
 };
 modal.querySelector('[data-frt-receipt-add]')?.addEventListener('click',()=>{
  if(list.children.length>=100)return;
  list.insertAdjacentHTML('beforeend',liquidationReceiptRow({},list.children.length));
  list.lastElementChild?.querySelector('input')?.focus();refreshSummary();
 });
 list.addEventListener('click',event=>{
  const remove=event.target.closest('[data-frt-receipt-remove]');
  if(!remove||list.children.length<=1)return;
  remove.closest('.frt-receipt-row')?.remove();renumber();refreshSummary();
 });
 list.addEventListener('input',refreshSummary);
 list.addEventListener('change',refreshSummary);
 refreshSummary();
}
export function collectFRTLiquidationForm(modal){
 const list=modal?.querySelector('[data-frt-receipt-list]');
 if(!list)throw Error('Liquidation form is unavailable.');
 const items=[...list.querySelectorAll('.frt-receipt-row')].map(row=>
  Object.fromEntries([...row.querySelectorAll('[data-frt-receipt]')].map(input=>
   [input.dataset.frtReceipt,input.value])));
 return {items,notes:modal.querySelector('[name="frtLiquidationNotes"]')?.value||''};
}
