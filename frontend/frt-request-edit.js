import {PO_EXPENSE_FIELDS,normalizePoExpenseReference} from './frt-po-expenses.js';
import {restoreFRTWizardDraft,collectFRTWizardRequest} from './frt-request-wizard.js?v=cp-ft-dropdown-01a-department-restore-20261209-cp-frt-wizard-navigation-03a-20261217-dir-07';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const date=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value);
export function validateFRTEditSnapshot(value,{workspaceId,requestId,companyCode,voucherNumber}){
 if(value?.workspaceId!==workspaceId||value?.requestId!==requestId||value?.companyCode!==companyCode||
  value?.voucherNumber!==voucherNumber||!Number.isFinite(Date.parse(value.revision))||
  !date(value.requestDate)||!date(value.dateNeeded)||typeof value.canEditFinancial!=='boolean'||
  !Array.isArray(value.items)||value.items.length<1||value.items.length>100||
  value.items.some(i=>!uuid.test(i.id)||typeof i.category!=='string'||!/^\d{1,12}(?:\.\d{1,2})?$/.test(i.amount))||
  new Set(value.items.map(i=>i.id)).size!==value.items.length||
  ['title','department','fundSource','description','recipientName','recipientBank','checkNo','orderIntakeNo'].some(k=>typeof value[k]!=='string'))
  throw Error('Signed edit snapshot is unavailable or inconsistent.');
 if(Object.hasOwn(value,'poExpenseNumber'))normalizePoExpenseReference(value);
 return value;
}
export function hydrateFRTEditWizard(view,snapshot,companies){
 if(!restoreFRTWizardDraft(view,{...snapshot,step:1},{companies}))return false;
 const form=view.querySelector('#modal-form');
 const department=form.elements.namedItem('department');
 if(department&&snapshot.department&&department.value!==snapshot.department){
  const option=document.createElement('option');option.value=snapshot.department;option.textContent=snapshot.department;
  department.append(option);department.value=snapshot.department;
 }
 for(const [i,row] of [...view.querySelectorAll('[data-frt-expenses] .frt-wizard-expense')].entries())
  row.dataset.frtEditItemId=snapshot.items[i].id;
 for(const name of ['companyCode','requestDate'])form.elements.namedItem(name).disabled=true;
 const account=form.elements.namedItem('recipientAccount');account.required=false;
 account.placeholder=snapshot.hasDestinationAccount?'Leave blank to retain existing account':'Enter a replacement account if needed';
 for(const selector of ['[data-frt-saved-recipient]','[data-frt-save-recipient]','[data-frt-qr-file]','[data-frt-upload-qr]','[data-frt-preview-qr]','[name=recipientAccountName]']){
  const control=view.querySelector(selector);if(control)control.disabled=true;
 }
 const recipientStatus=view.querySelector('[data-frt-recipient-status]');
 if(recipientStatus)recipientStatus.textContent='Existing recipient account is retained unless a replacement is entered.';
 if(!snapshot.canEditFinancial){
  for(const control of form.querySelectorAll('.frt-wizard-scroll input,.frt-wizard-scroll select,.frt-wizard-scroll textarea,.frt-wizard-scroll button'))
   if(control.name!=='dateNeeded')control.disabled=true;
 }
 const status=view.querySelector('[data-frt-draft-status]');
 if(status)status.textContent=snapshot.canEditFinancial?
  'Edit mode: saves to the existing voucher; no new request or local draft is created.':
  'Existing financial review state permits date correction only. Other fields are shown for reference.';
 return true;
}
export function collectFRTEditPayload(formData,view,snapshot){
 formData.set('companyCode',snapshot.companyCode);
 formData.set('requestDate',snapshot.requestDate);
 const data=collectFRTWizardRequest(formData);
 const rows=[...view.querySelectorAll('[data-frt-expenses] .frt-wizard-expense')];
 if(rows.length!==data.items.length)throw Error('Expense lines are incomplete.');
 return {dateNeeded:data.dateNeeded,department:data.department,fundSource:data.fundSource,
 description:data.description,recipientName:data.recipientName,recipientBank:data.recipientBank,
 recipientAccount:data.recipientAccount,checkNo:data.checkNo,orderIntakeNo:data.orderIntakeNo,
 ...(data.onBehalfOf.trim()!==(snapshot.onBehalfOf||'')?{onBehalfOf:data.onBehalfOf.trim()}:{}),
 ...Object.fromEntries(PO_EXPENSE_FIELDS.filter(key=>Object.hasOwn(data,key)).map(key=>[key,data[key]])),
 items:data.items.map((item,i)=>({...item,id:rows[i].dataset.frtEditItemId||null}))};
}
