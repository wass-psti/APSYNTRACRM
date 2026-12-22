/** Receipt form; no local-only financial save. */
import {projectFRTDraftReconciliation,projectFRTExpenseAllocation} from './frt-liquidation.js';
import {validateLiquidationFiles,FRT_LIQUIDATION_FILE_LIMIT} from './frt-liquidation-attachments.js';
import {lucideMarkup} from './lucide-icons.js';
const stagedFiles=new WeakMap();
const reconciliationLabels=new Map([
 ['NOT_SUBMITTED','Not submitted'],['BALANCED','Balanced'],
 ['UNLIQUIDATED','Unliquidated'],['OVERAGE_RECORDED','Overage recorded']
]);
const icon=name=>'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+lucideMarkup(name)+'</svg>';
const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({
 '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
}[c]));
export function liquidationReceiptRow(receipt={},index=0,extended=false){
 const fields=[
  ['description','Expense description','text',true,500],
  ['receiptDate','Receipt date','date',true,10],
  ...(extended?[['requestedAmount','Amount requested (optional)','text',false,24]]:[]),
  ['amount','Amount spent','text',true,24],
  ['orInvoiceNo','OR / Invoice reference','text',false,150],
  ['vendor','Vendor','text',false,250],
  ...(extended?[['vendorAddress','Vendor address','text',false,500],['vendorTin','Vendor TIN','text',false,100]]:[])
 ];
 return '<fieldset class="frt-receipt-row"><legend>Receipt '+(index+1)+'</legend><div class="frt-liquidation-receipt-grid">'+
 fields.map(([name,label,type,required,max])=>
  '<label class="field">'+escape(label)+'<input name="receipt_'+index+'_'+name+
  '" data-frt-receipt="'+name+'" type="'+type+'" maxlength="'+max+'"'+
  (required?' required':'')+(['amount','requestedAmount'].includes(name)?' inputmode="decimal"':'')+' value="'+escape(receipt[name]??'')+'"></label>'
 ).join('')+'</div>'+(extended?'<p class="note" data-frt-expense-variance>Allocation variance: not allocated</p>':'')+'<button type="button" class="secondary" data-frt-receipt-remove>'+icon('trash-2')+'Remove receipt</button></fieldset>';
}
function renderSupportingDocuments(attachments){
 return '<fieldset class="frt-receipt-row" data-frt-supporting-documents data-saved-count="'+attachments.length+'"><legend>Supporting documents</legend>'+
  '<p class="note">Images or PDFs, up to 15 MiB each. Maximum 20 documents per liquidation, including saved receipts. Saved receipts are retained.</p>'+
  (attachments.length?'<ul class="frt-collab-thread">'+attachments.map(file=>
   '<li class="frt-collab-comment"><strong>'+escape(file.name)+'</strong><p>'+escape(file.size)+' bytes · '+escape(file.type)+'</p>'+
   '<button type="button" class="secondary" data-frt-liquidation-download="'+escape(file.id)+'"'+(file.available?'':' disabled')+'>'+icon('download')+'Download</button>'+
   (file.available?'':' <span>Stored file unavailable</span>')+'</li>').join('')+'</ul>':'<p>No saved supporting documents.</p>')+
  '<label class="field">Add supporting documents<input id="frt-liquidation-documents" name="frtLiquidationDocuments" type="file" accept="image/*,application/pdf,.pdf" multiple data-frt-liquidation-files'+(attachments.length>=FRT_LIQUIDATION_FILE_LIMIT?' disabled':'')+'></label>'+
  '<ul class="frt-collab-thread" data-frt-staged-files></ul><p role="status" aria-live="polite" data-frt-file-status>'+attachments.length+' of 20 documents</p></fieldset>';
}
function renderFRTLiquidationHistory(submissions=[]){
 if(!Array.isArray(submissions)||!submissions.length)return '';
 return '<section class="frt-liquidation-history" data-frt-submission-history aria-label="Previous liquidation submissions"><h3>'+icon('history')+'Submission history</h3>'+
  submissions.map((submission,index)=>'<article class="frt-liquidation-history-entry"><header><strong>Submission '+(index+1)+'</strong><span>'+escape(submission.submittedAt||'')+'</span><span class="frt-liquidation-review-state">'+(submission.reviewedAt?'Reviewed':'Awaiting review')+'</span></header>'+
   '<div class="frt-liquidation-history-metrics"><span>Receipt total <strong>₱'+escape(submission.totalSpent)+'</strong></span><span>Cumulative submitted <strong>₱'+escape(submission.cumulativeSpentAmount)+'</strong></span><span>Remaining <strong>₱'+escape(submission.remainingAmount)+'</strong></span></div>'+
   (submission.notes?'<p class="frt-liquidation-history-notes">'+escape(submission.notes)+'</p>':'')+
   '<ul class="frt-liquidation-history-items">'+submission.items.map(item=>'<li><span>'+escape(item.description)+'</span><strong>₱'+escape(item.amount)+'</strong></li>').join('')+'</ul>'+
   (submission.attachments.length?'<ul class="frt-liquidation-history-files">'+submission.attachments.map(file=>'<li>'+icon('paperclip')+escape(file.name||'Supporting document')+' · '+escape(file.size||'')+' bytes</li>').join('')+'</ul>':'')+
  '</article>').join('')+'</section>';
}
export function renderFRTLiquidationForm(snapshot){
 const previousItems=Array.isArray(snapshot.items)?snapshot.items:[];
 const hasHistory=Number.isInteger(snapshot.submissionCount)&&snapshot.submissionCount>0;
 const list=!hasHistory&&previousItems.length?previousItems:[{}];
 const extended=snapshot.detailVersion===1;
 const remaining=String(snapshot.remainingAmount||'0.00');
 const balanceLabel=remaining.startsWith('-')?'Excess':remaining==='0.00'?'Balanced':'To Return';
 const balanceValue=remaining.replace(/^-/,'');
 const metric=(label,value)=>'<div><span>'+escape(label)+'</span><strong>'+escape(value)+'</strong></div>';
 return '<div class="frt-liquidation-workspace" data-frt-liquidation-extended="'+extended+'"><div class="frt-liquidation-summary" aria-label="Cumulative signed liquidation balances">'+
  metric('Original request','₱'+snapshot.requestedAmount)+metric('Cumulative submitted','₱'+snapshot.spentAmount)+
  metric(balanceLabel,'₱'+balanceValue)+metric('Submissions',String(snapshot.submissionCount))+metric('Reconciliation',reconciliationLabels.get(snapshot.reconciliationState||'NOT_SUBMITTED')||'Status unavailable')+'</div>'+
  renderFRTLiquidationHistory(snapshot.submissions)+
  (snapshot.submissionCount?'<p class="note">This is a new partial submission. Previous receipts and supporting documents remain in submission history.</p>':'')+
  '<div class="frt-liquidation-draft" aria-live="polite" data-frt-liquidation-requested="'+escape(snapshot.requestedAmount)+'" data-frt-liquidation-previous-spent="'+escape(snapshot.spentAmount)+'"><span data-frt-liquidation-receipt-count>'+list.length+' receipt(s)</span><span>Draft receipt total <strong data-frt-liquidation-draft-total>Incomplete receipts</strong></span><span>Projected balance <strong data-frt-liquidation-draft-balance>Incomplete receipts</strong></span></div>'+
  (extended?'<p class="note" aria-live="polite" data-frt-allocation-total>Expense allocations do not change the approved request amount.</p>':'')+
  '<div data-frt-receipt-list>'+list.map((receipt,i)=>liquidationReceiptRow(receipt,i,extended)).join('')+'</div>'+
  '<button class="secondary" type="button" data-frt-receipt-add>'+icon('plus')+'Add another expense</button>'+
  '<label class="field">Notes for this submission (optional)<textarea name="frtLiquidationNotes" maxlength="2000" rows="2"></textarea></label>'+(extended?renderSupportingDocuments(snapshot.attachments):'')+
  '<p class="note">Submission records only the new receipts. The signed request amount and cumulative prior submissions remain unchanged.</p></div>';
}
export function enhanceFRTLiquidationForm(modal,{downloadAttachment}={}){
 const list=modal?.querySelector('[data-frt-receipt-list]');
 if(!list)return;
 const extended=modal.querySelector('[data-frt-liquidation-extended]')?.dataset.frtLiquidationExtended==='true';
 const documents=modal.querySelector('[data-frt-supporting-documents]');
 if(documents){
  stagedFiles.set(modal,[]);
  const input=documents.querySelector('[data-frt-liquidation-files]');
  const staged=documents.querySelector('[data-frt-staged-files]');
  const status=documents.querySelector('[data-frt-file-status]');
  const savedCount=Number(documents.dataset.savedCount);
  const renderFiles=()=>{
   const files=stagedFiles.get(modal)||[];
   staged.replaceChildren();
   files.forEach((file,i)=>{
    const row=document.createElement('li');row.className='frt-collab-comment';
    const name=document.createElement('strong');name.textContent=file.name;
    const remove=document.createElement('button');remove.type='button';remove.className='secondary';
    remove.dataset.frtRemoveFile=String(i);remove.textContent='Remove';remove.setAttribute('aria-label','Remove '+file.name);
    row.append(name,document.createTextNode(' · '+file.size+' bytes '),remove);staged.append(row);
   });
   input.disabled=savedCount+files.length>=FRT_LIQUIDATION_FILE_LIMIT;
   status.textContent=(savedCount+files.length)+' of 20 documents';
  };
  input.addEventListener('change',()=>{
   try{
    const next=[...(stagedFiles.get(modal)||[]),...input.files];
    validateLiquidationFiles(next,savedCount);stagedFiles.set(modal,next);renderFiles();
   }catch(error){status.textContent=error.message;}
   finally{input.value='';}
  });
  staged.addEventListener('click',event=>{
   const button=event.target.closest('[data-frt-remove-file]');if(!button)return;
   stagedFiles.set(modal,(stagedFiles.get(modal)||[]).filter((_,i)=>i!==Number(button.dataset.frtRemoveFile)));renderFiles();
  });
  documents.addEventListener('click',async event=>{
   const button=event.target.closest('[data-frt-liquidation-download]');
   if(!button||button.disabled||!downloadAttachment)return;
   button.disabled=true;
   try{await downloadAttachment(button.dataset.frtLiquidationDownload);status.textContent='Download prepared.';}
   catch(error){status.textContent=error.message||'Download failed.';}
   finally{if(button.isConnected)button.disabled=false;}
  });
  renderFiles();
 }
 const refreshSummary=()=>{
  const count=modal.querySelector('[data-frt-liquidation-receipt-count]');
  const total=modal.querySelector('[data-frt-liquidation-draft-total]');
  if(count)count.textContent=list.children.length+' receipt(s)';
  const balance=modal.querySelector('[data-frt-liquidation-draft-balance]');
  const requested=modal.querySelector('[data-frt-liquidation-requested]')?.dataset.frtLiquidationRequested;
  const previous=modal.querySelector('[data-frt-liquidation-requested]')?.dataset.frtLiquidationPreviousSpent||'0.00';
  try{
   const {items}=collectFRTLiquidationForm(modal);
   const draft=projectFRTDraftReconciliation(requested,items,previous);
   if(total)total.textContent='₱'+draft.totalSpent;
   if(balance)balance.textContent=draft.balanceLabel+' — ₱'+draft.balanceAmount;
   if(extended){
    const allocation=projectFRTExpenseAllocation(requested,items);
    modal.querySelector('[data-frt-allocation-total]').textContent='Allocated: ₱'+allocation.allocatedAmount+' · '+allocation.allocationLabel+' — ₱'+allocation.allocationDifference;
    list.querySelectorAll('[data-frt-expense-variance]').forEach((node,i)=>{
     const variance=allocation.rows[i];node.textContent=variance?'Allocation variance: '+variance.label+' — ₱'+variance.amount:'Allocation variance: not allocated';
    });
   }
  }catch{
   if(total)total.textContent='Incomplete receipts';
   if(balance)balance.textContent='Incomplete receipts';
   if(extended){
    modal.querySelector('[data-frt-allocation-total]').textContent='Expense allocations incomplete';
    list.querySelectorAll('[data-frt-expense-variance]').forEach(node=>node.textContent='Allocation variance: incomplete');
   }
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
  list.insertAdjacentHTML('beforeend',liquidationReceiptRow({},list.children.length,extended));
  list.lastElementChild?.querySelector('input')?.focus();refreshSummary();
 });
 list.addEventListener('click',event=>{
  const remove=event.target.closest('[data-frt-receipt-remove]');
  if(!remove||list.children.length<=1)return;
  const row=remove.closest('.frt-receipt-row');
  if(!row)return;
  const neighbor=row.nextElementSibling||row.previousElementSibling;
  const restoreFocus=remove===modal.ownerDocument.activeElement;
  row.remove();renumber();refreshSummary();
  if(restoreFocus){
   const target=list.children.length===1?modal.querySelector('[data-frt-receipt-add]'):neighbor?.querySelector('[data-frt-receipt-remove]');
   target?.focus();
  }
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
 return {items,notes:modal.querySelector('[name="frtLiquidationNotes"]')?.value||'',
  ...(modal.querySelector('[data-frt-supporting-documents]')?{files:[...(stagedFiles.get(modal)||[])]}:{})};
}
