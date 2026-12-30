/** FRT three-step wizard; native form ownership with SolidJS presentation with native fallback. No RPC or persistence. */
import {workspaceDepartments} from './organization/workspace-directory.js?v=cp-ws-dir-07';
import {renderPoExpenseField,collectPoExpenseReference,PO_EXPENSE_FIELDS} from './frt-po-expenses.js';
import {lucideMarkup} from './lucide-icons.js';
const wizardIcon=name=>'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+lucideMarkup(name)+'</svg>';
import { generateFRTRequestName } from './frt-request-name.js?v=cp-frt-request-optional-payee-20261209';
import {
  FRT_DEPARTMENT_OPTIONS,
  FRT_EXPENSE_CATEGORY_GROUPS,
  FRT_FUND_SOURCE_GROUPS,
  resolveFRTFundSourceClassification,
} from './frt-dropdown-config.js?v=cp-frt-request-optional-payee-20261209';
const esc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const field=(label,name,{type='text',required=false,placeholder='',max=180}={})=>
 `<div class="frt-wizard-field"><label for="frt-wizard-${name}">${esc(label)}${required?' <b aria-hidden="true">*</b>':''}</label>`+
 `<input id="frt-wizard-${name}" name="${name}" type="${type}" ${required?'required':''} maxlength="${max}" placeholder="${esc(placeholder)}" autocomplete="off"/></div>`;
function optionMarkup(option, selectedValue) {
 const value=typeof option==='string'?option:option.value;
 const label=typeof option==='string'?option:(option.label||option.value);
 return '<option value="'+esc(value)+'"'+(value===selectedValue?' selected':'')+'>'+esc(label)+'</option>';
}
function renderGroupedOptions(groups, selectedValue='') {
 const canonical=groups.flatMap(group=>group.options.map(option=>typeof option==='string'?option:option.value));
 let html=groups.map(group=>'<optgroup label="'+esc(group.label)+'">'+
  group.options.map(option=>optionMarkup(option,selectedValue)).join('')+'</optgroup>').join('');
 if(selectedValue&&!canonical.includes(selectedValue)){
  html+='<optgroup label="Previously saved value">'+
   optionMarkup({value:selectedValue,label:selectedValue},selectedValue)+'</optgroup>';
 }
 return html;
}
export function renderFRTExpenseCategoryOptions(selectedValue='') {
 return renderGroupedOptions(FRT_EXPENSE_CATEGORY_GROUPS,selectedValue);
}
export function renderFRTFundSourceOptions(selectedValue='') {
 return renderGroupedOptions(FRT_FUND_SOURCE_GROUPS,selectedValue);
}
// CP-WS-DIRECTORY-SOURCE-07: departments come from Manage workspace -> Teams. The
// old fixed list is used only until the Teams directory has loaded.
export function frtDepartmentChoices(){
 const teams=workspaceDepartments();
 return teams.length?[...teams]:[...FRT_DEPARTMENT_OPTIONS];
}
export function renderFRTDepartmentOptions(selectedValue='') {
 return '<optgroup label="Departments">'+frtDepartmentChoices().map(option=>optionMarkup(option,selectedValue)).join('')+'</optgroup>';
}
function renderCompanyOptions(companies,selectedCompany) {
 const preferredOrder=['WASS','WAO','PSTI'];
 const valid=companies.filter(company=>/^[A-Za-z0-9_-]{1,32}$/.test(company?.code||''));
 valid.sort((left,right)=>{
  const leftOrder=preferredOrder.indexOf(left.code);
  const rightOrder=preferredOrder.indexOf(right.code);
  if(leftOrder<0&&rightOrder<0)return 0;
  if(leftOrder<0)return 1;
  if(rightOrder<0)return -1;
  return leftOrder-rightOrder;
 });
 return '<option value="" selected>Select company</option>'+valid.map(company=>{
  const name=company.name||company.code;
  return '<option value="'+esc(company.code)+'"'+
   (company.code===selectedCompany?' selected':'')+' data-company-name="'+esc(name)+'">'+
   esc(company.code)+'</option>';
 }).join('');
}
function renderFRTFundSourceField() {
 return '<div class="frt-wizard-field"><label for="frt-wizard-fund-source">Fund Source Account <b aria-hidden="true">*</b></label>'+
  '<select id="frt-wizard-fund-source" name="fundSource" required>'+
  '<option value="">Select fund source</option>'+renderFRTFundSourceOptions()+'</select></div>'+
  '<p class="frt-wizard-helper" data-frt-fund-source-preview data-classification="unselected" role="status" aria-live="polite">'+
  'Select a fund source to preview its classification.</p>';
}
function renderFRTDepartmentField() {
 return '<div class="frt-wizard-field"><label for="frt-wizard-department">Department <b aria-hidden="true">*</b></label>'+
  '<select id="frt-wizard-department" name="department" required>'+
  '<option value="">Select department</option>'+renderFRTDepartmentOptions()+'</select></div>';
}
function companiesFromView(view) {
 const select=view?.querySelector('[name="companyCode"]');
 return [...(select?.options||[])].filter(option=>option.value).map(option=>({
  code:option.value,name:option.dataset.companyName||option.textContent
 }));
}
function updateFRTFundSourcePreview(view) {
 const preview=view?.querySelector('[data-frt-fund-source-preview]');
 if(!preview)return null;
 const classification=resolveFRTFundSourceClassification({
  companyCode:view.querySelector('[name="companyCode"]')?.value||'',
  fundSource:view.querySelector('[name="fundSource"]')?.value||'',
  companies:companiesFromView(view)
 });
 preview.textContent=classification.message;
 preview.dataset.classification=classification.kind;
 return classification;
}
const validAmount=value=>/^\d{1,12}(?:\.\d{1,2})?$/.test(String(value||'').trim())&&Number(value)>0;
/** Exact PHP total of completed amounts; incomplete entries are never estimated. */
function itemsTotalLabel(items) {
 if(!items.length||!items.every(item=>validAmount(item.amount)))return '—';
 const cents=items.reduce((sum,item)=>{
  const [whole,fraction='']=String(item.amount).trim().split('.');
  return sum+BigInt(whole)*100n+BigInt(fraction.padEnd(2,'0'));
 },0n);
 return '₱'+(cents/100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g,',')+'.'+(cents%100n).toString().padStart(2,'0');
}
function updateFRTRequestName(view) {
 const companyCode=view?.querySelector('[name="companyCode"]')?.value||'';
 const categories=[...(view?.querySelectorAll('[name="expenseCategory"]')||[])];
 const amounts=[...(view?.querySelectorAll('[name="expenseAmount"]')||[])];
 const items=categories.map((control,index)=>({category:control.value,amount:amounts[index]?.value||''}));
 const title=generateFRTRequestName({companyCode,items});
 const control=view?.querySelector('[name="requestName"]');
 if(control)control.value=title;
 const totalLabel=title?'₱'+title.slice(title.lastIndexOf(' - ')+3):itemsTotalLabel(items);
 for(const total of view?.querySelectorAll('[data-frt-wizard-total],[data-frt-wizard-recap-total]')||[])total.textContent=totalLabel;
 const itemCount=view?.querySelector('[data-frt-wizard-items]');
 if(itemCount)itemCount.textContent=items.length+(items.length===1?' item':' items');
 const entriesComplete=items.length>0&&items.every(item=>item.category&&validAmount(item.amount));
 view?.querySelector('[data-frt-expense-card]')?.classList.toggle('is-complete',entriesComplete);
 const breakdown=view?.querySelector('[data-frt-wizard-breakdown]');
 if(breakdown)breakdown.replaceChildren(...items.map(item=>{
  const row=document.createElement('div'),name=document.createElement('dt'),amount=document.createElement('dd');
  name.textContent=item.category||'No category selected';amount.textContent=itemsTotalLabel([item]);
  row.append(name,amount);return row;
 }));
 return title;
}
function renderFRTRequestNameField() {
 return '<div class="frt-wizard-field"><label for="frt-wizard-requestName">Fund Request Name <small>Automatically generated</small></label>'+
  '<input id="frt-wizard-requestName" name="requestName" type="text" readonly aria-readonly="true" maxlength="250" placeholder="Generated automatically" autocomplete="off"/>'+
  '<small>Generated from Expense Category, Company Account, and total Amount.</small></div>';
}
const category=(number,selectedValue='')=>'<div class="frt-wizard-expense" data-expense-index="'+number+'">'+
 ' <div class="frt-wizard-expense-heading"><span class="frt-wizard-index">'+number+'</span><strong>Expense Item</strong>'+
 (number>1?'<button type="button" class="frt-wizard-remove" data-frt-remove-expense aria-label="Remove expense item '+number+'">'+wizardIcon('trash-2')+'<span>Remove</span></button>':'')+'</div>'+
 ' <div class="frt-wizard-grid"><div class="frt-wizard-field"><label for="frt-expense-category-'+number+'">Category <b aria-hidden="true">*</b></label>'+
 ' <select id="frt-expense-category-'+number+'" name="expenseCategory" required>'+
 ' <option value="">Select category</option>'+renderFRTExpenseCategoryOptions(selectedValue)+'</select></div>'+
 ' <div class="frt-wizard-field"><label for="frt-expense-amount-'+number+'">Amount (PHP) <b aria-hidden="true">*</b></label>'+
 ' <input id="frt-expense-amount-'+number+'" name="expenseAmount" required inputmode="decimal" placeholder="0.00" pattern="[0-9]+(\\.[0-9]{1,2})?" autocomplete="off"/></div></div></div>';
export function renderFRTRequestWizard({companies=[],requestDate='',editing=false,filingStatus='NOT_FILED'}={}){
 const options=renderCompanyOptions(companies,'');
 return `<div class="frt-wizard-intro" data-frt-wizard-mode="${editing?'edit':'new'}"><p>Set up basic request information</p><span class="frt-wizard-status">Filing status: ${editing&&filingStatus==='FILED'?'Filed':'Not Filed'}</span></div>
 <div data-frt-wizard-progress><div class="frt-wizard-steps" role="list" aria-label="${editing?'Edit Fund Request':'New Fund Request'} steps">
 <div role="listitem" data-frt-step-indicator="1" class="is-active" aria-current="step"><button type="button" data-frt-step-go="1"><span>1</span><strong>Basic Info</strong></button></div>
 <div role="listitem" data-frt-step-indicator="2"><button type="button" data-frt-step-go="2"><span>2</span><strong>Recipient</strong></button></div>
 <div role="listitem" data-frt-step-indicator="3"><button type="button" data-frt-step-go="3"><span>3</span><strong>Details</strong></button></div></div></div>
 <div class="frt-wizard-summary"><div><span>Draft total</span><strong data-frt-wizard-total>—</strong></div><span data-frt-wizard-items>1 expense item</span></div>
 <div class="frt-wizard-scroll">
 <section class="frt-wizard-page" data-frt-step="1" aria-label="Basic Info">
 <p class="frt-wizard-section-lead">Company and funding details</p><div class="frt-wizard-grid"><div class="frt-wizard-field"><label for="frt-wizard-company">Company Account <b aria-hidden="true">*</b></label>
 <select id="frt-wizard-company" name="companyCode" required>${options}</select></div>
 <div class="frt-wizard-field"><label for="frt-wizard-request-date">Request Date <b aria-hidden="true">*</b></label>
 <input id="frt-wizard-request-date" name="requestDate" type="date" required value="${esc(requestDate)}"/></div></div>
 ${field('Date Needed','dateNeeded',{type:'date',required:true})}
 ${renderFRTFundSourceField()}
 <fieldset class="frt-wizard-expenses"><legend>Expense Categories</legend><div data-frt-expenses>${category(1)}</div>
 <button type="button" class="frt-wizard-add" data-frt-add-expense>${wizardIcon('plus')} Add Category</button>
 <p class="frt-wizard-helper">Complete each expense category and amount before continuing.</p></fieldset>
 ${renderPoExpenseField()}
 ${field('Check # (optional)','checkNo',{placeholder:'Enter check number'})}
 </section>
 <section class="frt-wizard-page" data-frt-step="2" aria-label="Recipient" hidden>
 <p class="frt-wizard-section-lead">Configure payment recipient</p>
 ${field('Payee / Supplier (optional)','recipientName',{placeholder:'Search or type payee name'})}
 <div class="frt-wizard-field"><label for="frt-wizard-saved-recipient">Select Saved Account</label>
 <select id="frt-wizard-saved-recipient" data-frt-saved-recipient disabled><option value="">Loading saved accounts…</option></select></div>
 <div class="frt-wizard-divider"></div>
 <div class="frt-wizard-grid">${field('Account Name','recipientAccountName',{placeholder:'Account holder for saved account'})}
 ${field('Bank','recipientBank',{placeholder:'Bank name (optional)'})}</div>
 ${field('Account Number / GCash Number','recipientAccount',{required:true,placeholder:'Enter destination account or GCash number'})}
 <div class="frt-wizard-recipient-actions"><button type="button" class="secondary" data-frt-save-recipient disabled>Save Recipient Account</button>
 <span data-frt-recipient-status role="status" aria-live="polite">Checking saved-account availability…</span></div>
 <div class="frt-wizard-field"><label for="frt-wizard-qr-file">QR Code <small>Optional · private PNG, JPEG or WebP, up to 3 MB</small></label>
 <input id="frt-wizard-qr-file" type="file" accept="image/png,image/jpeg,image/webp" data-frt-qr-file disabled />
 <button type="button" class="secondary" data-frt-upload-qr disabled>Upload QR to saved recipient</button>
 <button type="button" class="secondary" data-frt-preview-qr disabled>View private QR</button></div>
 <p class="frt-wizard-helper">Choose or save a recipient account before attaching a QR. The QR is private and belongs to the saved recipient; the signed request stores recipient, bank and account details.</p>
 </section>
 <section class="frt-wizard-page" data-frt-step="3" aria-label="Details" hidden>
 <p class="frt-wizard-section-lead">Add description and references</p>
 ${renderFRTRequestNameField()}
 ${renderFRTDepartmentField()}
 <div class="frt-wizard-field"><label for="frt-wizard-description">Expense Description <b aria-hidden="true">*</b></label>
 <textarea id="frt-wizard-description" name="description" rows="4" required maxlength="2500" placeholder="Describe the purpose, project details, or requirements..."></textarea><small>Provide context and justification for this expense</small></div>
 <div class="frt-wizard-grid">${field('Order / Project No. (optional)','orderIntakeNo',{placeholder:'e.g., OI-2026-001'})}
 <div class="frt-wizard-field"><label>Check Number <small>Optional</small></label><div class="frt-wizard-optional-note">Set in Basic Info</div></div></div>
 <div class="frt-wizard-field"><label for="frt-wizard-onBehalfOf">On Behalf Of <small>Optional</small></label><input id="frt-wizard-onBehalfOf" name="onBehalfOf" type="text" minlength="2" maxlength="120" autocomplete="off" placeholder="Name of the person this is for" /><small>You remain the requestor of this request.</small></div>
 <p class="frt-wizard-helper">${editing?'Saving updates this selected request without creating a new voucher.':'Submitting creates one signed financial request, with the initial filing status Not Filed.'}</p>
 </section></div>
 <p class="frt-wizard-helper" data-frt-draft-status role="status" aria-live="polite">Draft autosaves locally every 10 seconds for 24 hours. Bank account numbers and QR files are not stored. Duplicate warnings are browser-local.</p>
 <div class="frt-wizard-counter" role="status" aria-live="polite">Step 1 of 3 · Basic Info</div>`;
}
/** Dispatched on the dialog when code, not the person, fills its fields. */
export const FRT_WIZARD_SYNC='frt-wizard-sync';
export function enhanceFRTRequestWizard(view){
 if(!view?.querySelector('[data-frt-step]'))return null;
 view.classList.add('frt-wizard-backdrop');
 const dialog=view.querySelector('.modal');
 dialog?.classList.add('frt-wizard-modal');
 const form=view.querySelector('#modal-form'),footer=view.querySelector('.modal-actions');
 const submit=footer?.querySelector('[type="submit"]');
 if(!form||!footer||!submit)return null;
 const back=document.createElement('button');back.type='button';back.className='secondary frt-wizard-back';back.innerHTML=wizardIcon('chevron-left')+' Back';back.hidden=true;
 const next=document.createElement('button');next.type='button';next.className='primary frt-wizard-next';next.innerHTML='Continue '+wizardIcon('chevron-right');
 const close=view.querySelector('.modal-close');if(close)close.innerHTML=wizardIcon('x');
 footer.insertBefore(back,submit);footer.insertBefore(next,submit);
 const hint=document.createElement('p');hint.className='frt-wizard-missing';hint.dataset.frtWizardMissing='';hint.setAttribute('role','status');hint.hidden=true;
 footer.before(hint);
 const lead=form.querySelector(':scope > .note'),steps=view.querySelector('[data-frt-wizard-progress]');
 if(lead&&steps)steps.after(lead);
 const solid=view.querySelector("[data-frt-wizard-host]")?.frtWizardController;
 let nativeStep=1,entry=Math.max(1,view.querySelectorAll('[data-frt-expenses] .frt-wizard-expense').length);
 let progress=null,disposed=false;
 const getStep=()=>solid?solid.getStep():nativeStep;
 const setStep=nextStep=>{if(solid)solid.setStep(nextStep);else nativeStep=nextStep;};
 const show=()=>{
  const step=getStep();
  if(!solid){
  for(const section of view.querySelectorAll('[data-frt-step]'))section.hidden=Number(section.dataset.frtStep)!==step;
  for(const indicator of view.querySelectorAll('[data-frt-step-indicator]')){
   const current=Number(indicator.dataset.frtStepIndicator);
   indicator.classList.toggle('is-active',current===step);
   if(current===step)indicator.setAttribute('aria-current','step');else indicator.removeAttribute('aria-current');
  }
  const name=['Basic Info','Recipient','Details'][step-1];
  view.querySelector('.frt-wizard-counter').textContent=`Step ${step} of 3 · ${name}`;
  view.querySelector('.frt-wizard-intro p').textContent=['Set up basic request information','Configure payment recipient','Add description and references'][step-1];
  }
  back.hidden=step===1;next.hidden=step===3;submit.hidden=step!==3;
  const scroller=view.querySelector('.frt-wizard-scroll');if(scroller)scroller.scrollTop=0;
  markReadiness();
 };
 // Steps open freely; only filing needs every entry. A field hidden in another step still counts.
 const stepFields=step=>[...view.querySelectorAll(`[data-frt-step="${step}"] input:not(:disabled),[data-frt-step="${step}"] select:not(:disabled),[data-frt-step="${step}"] textarea:not(:disabled)`)];
 const problemWith=control=>{
  const value=String(control.value||'').trim();
  if(control.name==='expenseAmount'&&value&&!(Number(value)>0&&Number(value)<=999999999999.99))return 'Enter a positive expense amount.';
  if(control.required&&control.type!=='file'&&!value)return 'Please fill out this field.';
  const shortest={description:3,recipientAccount:3,recipientName:2,onBehalfOf:2}[control.name];
  if(value&&shortest&&value.length<shortest)return 'Enter at least '+shortest+' characters.';
  return control.validity.valid||control.validity.customError?'':control.validationMessage||'Check this entry.';
 };
 const report=control=>{
  control.setCustomValidity(problemWith(control));control.reportValidity();control.focus();control.setCustomValidity('');
 };
 const missingIn=step=>stepFields(step).filter(control=>problemWith(control));
 const labelOf=control=>String(control.labels?.[0]?.textContent||control.name).replace(/\*|Optional/g,'').trim();
 const markReadiness=()=>{
  const missing=[1,2,3].map(missingIn),completed=missing.map(fields=>!fields.length),ready=completed.every(Boolean),step=getStep();
  if(solid)solid.setCompleted?.(completed);
  else{
   for(const indicator of view.querySelectorAll('[data-frt-step-indicator]')){
    const number=Number(indicator.dataset.frtStepIndicator);
    indicator.classList.toggle('is-complete',number!==step&&completed[number-1]);
   }
   progress?.update({step,completed});
  }
  // The dialog host also disables this button while saving; only undo our own lock.
  if(!ready&&!submit.disabled){submit.disabled=true;submit.dataset.frtIncomplete='true';}
  else if(ready&&submit.dataset.frtIncomplete){submit.disabled=false;delete submit.dataset.frtIncomplete;}
  hint.hidden=ready||step!==3;
  if(hint.hidden){hint.replaceChildren();return;}
  const parts=missing.flatMap((fields,index)=>{
   if(!fields.length)return [];
   const names=[...new Set(fields.map(labelOf))],link=document.createElement('button');
   link.type='button';link.dataset.frtStepGo=String(index+1);link.textContent=['Basic Info','Recipient','Details'][index];
   return [link,' ('+names.slice(0,3).join(', ')+(names.length>3?' and '+(names.length-3)+' more':'')+')'];
  });
  hint.replaceChildren('Still needed: ',...parts.flatMap((part,index)=>index&&index%2===0?['; ',part]:[part]));
 };
 const validate=()=>{
  const [control]=missingIn(getStep());
  if(control)report(control);
  return !control;
 };
 const open=step=>{setStep(step);show();};
 next.addEventListener('click',()=>open(Math.min(3,getStep()+1)));
 back.addEventListener('click',()=>open(Math.max(1,getStep()-1)));
 view.addEventListener('click',event=>{
  const go=event.target.closest('[data-frt-step-go]');
  if(go){open(Number(go.dataset.frtStepGo));return;}
  if(event.target.closest('[data-frt-add-expense]')){
   const host=view.querySelector('[data-frt-expenses]');
   const unfinished=missingIn(1).find(control=>host.contains(control));
   if(unfinished){report(unfinished);return;}
   if(host.children.length>=100)return;
   if(solid)solid.appendExpense();
   else{
    entry=Math.max(entry,...[...host.children].map(row=>Number(row.dataset.expenseIndex)||0))+1;
    host.insertAdjacentHTML('beforeend',category(entry));
   }
   updateFRTRequestName(view);markReadiness();
   host.lastElementChild.querySelector('input')?.focus();
  }
  const remove=event.target.closest('[data-frt-remove-expense]');
  if(remove){
   const row=remove.closest('.frt-wizard-expense');
   if(solid)solid.removeExpense(Number(row?.dataset.expenseIndex));else row?.remove();
   updateFRTRequestName(view);markReadiness();
  }
 });
 view.addEventListener('input',event=>{
  updateFRTRequestName(view);markReadiness();
 });
 view.addEventListener('change',event=>{
  if(event.target.matches('[name="companyCode"],[name="fundSource"]'))updateFRTFundSourcePreview(view);
  updateFRTRequestName(view);markReadiness();
 });
 // Restored drafts and saved recipients fill fields without typing.
 view.addEventListener(FRT_WIZARD_SYNC,markReadiness);
 form.addEventListener('keydown',event=>{
  if(event.key==='Enter'&&event.target.tagName!=='TEXTAREA'&&getStep()<3){event.preventDefault();next.click();}
 });
 form.addEventListener('submit',event=>{
  const step=[1,2,3].find(number=>missingIn(number).length);
  if(getStep()===3&&!step)return;
  event.preventDefault();event.stopImmediatePropagation();
  if(step){if(step!==getStep())open(step);report(missingIn(step)[0]);}
 },true);
 updateFRTFundSourcePreview(view);
 updateFRTRequestName(view);
 show();
 // The fallback can still enhance only its progress indicator. Solid forms have their own stepper.
 const progressHost=view.querySelector('[data-frt-wizard-progress]');
 if(!solid&&progressHost&&view.parentNode){
  const observer=new MutationObserver(()=>{
   if(view.isConnected)return;
   disposed=true;observer.disconnect();progress?.dispose();progress=null;
  });
  observer.observe(view.parentNode,{childList:true});
  void import('./fund-tracker-solid-host.js?v=cp-frt-wizard-navigation-03a-20261217').then(async host=>{
   if(disposed||!view.isConnected)return;
   const mounted=await host.mountFundTrackerWizardProgress(progressHost,{step:getStep(),editing:view.querySelector('[data-frt-wizard-mode]')?.dataset.frtWizardMode==='edit'});
   if(disposed||!view.isConnected){mounted?.dispose();return;}
   progress=mounted;markReadiness();
  }).catch(()=>{/* Native presentation remains complete when the optional bundle is unavailable. */});
 }
 return {getStep,setStep(nextStep){if(Number.isInteger(nextStep)&&nextStep>=1&&nextStep<=3){setStep(nextStep);show();}},validate};
}
// Prefill only supported fields from a validated signed voucher.
export function buildFRTRepeatDraft(voucher,requestDate){
 if(!voucher?.company?.code||!Array.isArray(voucher.items)||
    voucher.items.length<1||voucher.items.length>100)return null;
 if(!/^\d{4}-\d{2}-\d{2}$/.test(requestDate||''))return null;
 const items=voucher.items.map(item=>({category:item.category,amount:item.amount}));
 if(items.some(item=>typeof item.category!=='string'||!item.category.trim()||
    !/^\d{1,12}(?:\.\d{1,2})?$/.test(item.amount||'')||Number(item.amount)<=0))return null;
 return {companyCode:voucher.company.code,requestDate,dateNeeded:'',
  fundSource:voucher.fundSource||'',department:voucher.department||'',
  description:voucher.description||'',orderIntakeNo:voucher.requestReference?.orderIntakeNo||'',
  recipientName:voucher.payee||'',recipientBank:voucher.payeeBank||'',checkNo:'',items,step:1};
}
export function restoreFRTWizardDraft(view,draft,{companies=[]}={}){
 const allowed=new Set(companies.map(company=>company?.code).filter(code=>typeof code==='string'));
 if(!draft||!allowed.has(draft.companyCode))return false;
 const form=view?.querySelector('#modal-form');
 const host=view?.querySelector('[data-frt-expenses]');
 if(!form||!host||!Array.isArray(draft.items)||draft.items.length<1||draft.items.length>100)return false;
 const departmentControl=form.elements.namedItem('department');
 if(departmentControl){
  departmentControl.value=frtDepartmentChoices().includes(draft.department)?draft.department:'';
 }
 const fields=['companyCode','requestDate','dateNeeded','fundSource','checkNo',
  'description','orderIntakeNo','onBehalfOf','recipientName','recipientBank',...PO_EXPENSE_FIELDS];
 for(const name of fields){
  const control=form.elements.namedItem(name);
  if(control&&typeof draft[name]==='string'){
   if(control.tagName==='SELECT'){
    if(name!=='department')ensureFRTSelectValue(control,draft[name]);
   }
   control.value=draft[name];
  }
 }
 const solid=view.querySelector('[data-frt-wizard-host]')?.frtWizardController;
 if(solid)solid.restoreExpenses(draft.items.map(item=>({category:String(item?.category||''),amount:String(item?.amount||'')})));
 else host.innerHTML=draft.items.map((item,index)=>category(index+1,String(item?.category||''))).join('');
 for(const [index,item] of draft.items.entries()){
  const row=host.children[index];
  const categoryField=row?.querySelector('[name="expenseCategory"]');
  const amountField=row?.querySelector('[name="expenseAmount"]');
  if(categoryField){
   if(categoryField.tagName==='SELECT')ensureFRTSelectValue(categoryField,String(item?.category||''));
   categoryField.value=String(item?.category||'');
  }
  if(amountField)amountField.value=String(item?.amount||'');
 }
 updateFRTFundSourcePreview(view);
 updateFRTRequestName(view);
 view.dispatchEvent?.(new Event(FRT_WIZARD_SYNC));
 return true;
}
function ensureFRTSelectValue(select,value){
 if(!select||!value||[...select.options].some(option=>option.value===value))return;
 let group=[...select.querySelectorAll('optgroup')].find(item=>item.label==='Previously saved value');
 if(!group){group=document.createElement('optgroup');group.label='Previously saved value';select.append(group);}
 const option=document.createElement('option');option.value=value;option.textContent=value;group.append(option);
}
export function collectFRTWizardRequest(formData){
 const categories=formData.getAll('expenseCategory').map(v=>String(v||'').trim());
 const amounts=formData.getAll('expenseAmount').map(v=>String(v||'').trim());
 if(!categories.length||categories.length!==amounts.length)throw Error('Expense lines are incomplete.');
 const companyCode=String(formData.get('companyCode')||'');
 const items=categories.map((category,i)=>({category,amount:amounts[i]}));
 const title=generateFRTRequestName({companyCode,items});
 if(!title)throw Error('Select a company, expense category and valid amount to generate the Fund Request Name.');
 return {
  companyCode,title,department:String(formData.get('department')||''),
  fundSource:String(formData.get('fundSource')||''),description:String(formData.get('description')||''),
  requestDate:String(formData.get('requestDate')||''),
  dateNeeded:String(formData.get('dateNeeded')||''),checkNo:String(formData.get('checkNo')||''),
  orderIntakeNo:String(formData.get('orderIntakeNo')||''),
  ...collectPoExpenseReference(formData),
  recipientName:String(formData.get('recipientName')||''),recipientBank:String(formData.get('recipientBank')||''),
  recipientAccount:String(formData.get('recipientAccount')||''),
  onBehalfOf:String(formData.get('onBehalfOf')||''),
  items
 };
}
