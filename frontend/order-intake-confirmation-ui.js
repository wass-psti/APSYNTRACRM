import {oiIcon} from './order-intake-icons.js';
import {CONFIRMATION_CURRENCIES,CONFIRMATION_ENTITIES,CONFIRMATION_SIGNATORIES,CONFIRMATION_VAT_CLASSIFICATIONS,confirmationEntity,buildConfirmation,previewConfirmationAmounts,confirmationVatRate,confirmationCurrencyDiffers,confirmationFinancialPreview} from './order-intake-confirmation.js';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const input=(label,name,value='',type='text',readonly=false)=>'<label>'+esc(label)+'<input name="'+name+'" type="'+type+'" value="'+esc(value)+'"'+(readonly?' readonly':'')+' required></label>';
const select=(label,name,options,selected='',disabled=false)=>'<label>'+esc(label)+'<select name="'+name+'"'+(disabled?' disabled':'')+' required><option value="">Select '+esc(label.toLowerCase())+'</option>'+options.map(([value,title])=>'<option value="'+esc(value)+'"'+(selected===value?' selected':'')+'>'+esc(title)+'</option>').join('')+'</select></label>';
function itemRow(index){
 return '<fieldset class="oi-confirmation-item" data-oi-confirmation-item><legend>Item '+index+'</legend>'+input('Description','description')+input('Quantity','quantity','1')+input('Unit','unit','pc') +input('VAT-inclusive unit price','unitPrice','0')+'<label>Item delivery date (defaults to order delivery date)<input name="itemDeliveryDate" type="date"></label>'+'<div class="oi-line-total"><span>Total</span><output data-oi-line-total>—</output></div><button type="button" class="secondary" data-oi-remove-item>'+oiIcon('x')+'Remove item</button></fieldset>';
}
const currencySymbols={PHP:'₱',USD:'US$',EUR:'€',GBP:'£',JPY:'¥',SGD:'S$',AUD:'A$',CAD:'C$'};
function displayAmount(value,currency){
 if(value==null)return 'Unavailable';
 const raw=String(value),match=/^(-?)(\d+)(?:\.(\d+))?$/.exec(raw);
 if(!match)return raw;
 return (currencySymbols[currency]||'')+match[1]+match[2].replace(/\B(?=(\d{3})+(?!\d))/g,',')+'.'+(match[3]||'').padEnd(2,'0');
}
export function confirmationFields(row){
 const entity=confirmationEntity(row),rate=confirmationVatRate(row);
 const preview=confirmationFinancialPreview(row);
 return '<div class="oi-confirmation-form"><section class="oi-confirmation-summary"><h3>'+esc(row.po_number)+' · Purchase Order Confirmation</h3><div class="oi-confirmation-metrics"><div><small>Recorded PO Amount</small><strong>'+esc(displayAmount(row.po_amount,row.currency))+'</strong></div><div><small>Currency</small><strong data-oi-document-currency>'+esc(preview.currency||'Select currency')+'</strong></div><div><small>VAT Exclusive</small><strong data-oi-vat-exclusive>'+esc(displayAmount(preview.vatExclusiveAmount,preview.currency))+'</strong></div><div><small>VAT Rate</small><strong data-oi-vat-rate>'+esc(rate)+'%</strong></div></div><p>Revision '+row.revision+' · '+esc(row.status)+'</p><p data-oi-financial-note></p></section>'+
 '<h3 class="oi-confirmation-heading">'+oiIcon('clipboard-list')+'Order Details</h3><p>Document-only details do not change the order. Item prices are VAT-inclusive.</p>'+
 (entity?input('Issuing entity','issuingEntity',CONFIRMATION_ENTITIES.find(e=>e.id===entity).name,'text',true):select('Issuing entity','entity',CONFIRMATION_ENTITIES.map(e=>[e.id,e.name])))+
 (!entity?'<label><input type="checkbox" name="confirmEntity"> I verified the issuing legal entity against the original PO.</label>':'')+
 input('Client name','client',row.client_name||'','text',Boolean(row.client_name))+
 input('PO date','poDate',row.po_date||'','date',Boolean(row.po_date))+
 input('Delivery date','deliveryDate',row.delivery_date||'','date',Boolean(row.delivery_date))+
 '<h3 class="oi-confirmation-heading">'+oiIcon('wallet')+'Currency &amp; VAT</h3>'+select('Currency','currency',CONFIRMATION_CURRENCIES.map(c=>[c,c+' - '+({PHP:'Philippine Peso',USD:'US Dollar',EUR:'Euro',GBP:'British Pound',JPY:'Japanese Yen',SGD:'Singapore Dollar',AUD:'Australian Dollar',CAD:'Canadian Dollar'}[c]||c)]),row.currency||'')+
 input('VAT rate (%)','vatRate',rate,'text',row.vat_rate!=null)+
 select('VAT classification','vatClassification',CONFIRMATION_VAT_CLASSIFICATIONS.map(value=>[value,value]),row.vat_classification??(Number(rate)>0?'VATable':''),row.vat_classification!=null)+
 '<label class="oi-confirmation-currency-check" data-oi-currency-check hidden><input type="checkbox" name="confirmCurrency" disabled> I verified the selected currency and unchanged numeric PO total against the original purchase order. No currency conversion is applied.</label>'+
 (row.record_kind==='legacy'?'<label><input name="confirmHistorical" type="checkbox"> I verified any missing historical details against the original purchase order.</label>':'')+
 '<h3 class="oi-confirmation-heading">'+oiIcon('list-checks')+'Items &amp; Services</h3><div data-oi-confirmation-items>'+itemRow(1)+'</div><div class="oi-confirmation-subtotal"><span>Subtotal</span><output data-oi-subtotal>—</output></div><button type="button" class="secondary" data-oi-add-item>'+oiIcon('plus')+'Add item</button><h3 class="oi-confirmation-heading">'+oiIcon('file-text')+'Terms &amp; References</h3><label>Quotation reference<input name="quotation"></label>'+
 '<label>Payment terms<textarea name="payment" required maxlength="1000" rows="2"></textarea></label><label>Warranty terms<textarea name="warranty" required maxlength="10000" rows="3"></textarea></label>'+
 '<h3 class="oi-confirmation-heading">'+oiIcon('users')+'Authorization</h3><p class="oi-signatory-notice">The selected signatory is printed as a name, not an applied signature.</p>'+select('Authorized Signatory','signatory',CONFIRMATION_SIGNATORIES.map(s=>[s,s]))+
 '<label>Signatory title / position (document only)<input name="signatoryTitle" maxlength="160"></label>'+
 '<p data-oi-confirmation-summary role="status"></p></div>';
}
export function readConfirmationForm(form,row){
 const values=Object.fromEntries(new FormData(form));
 return {...values,entity:confirmationEntity(row)||values.entity,currency:values.currency,
 items:[...form.querySelectorAll('[data-oi-confirmation-item]')].map(el=>{
  const {itemDeliveryDate,...item}=Object.fromEntries([...el.querySelectorAll('input')].map(input=>[input.name,input.value]));
  return {...item,deliveryDate:itemDeliveryDate};
 })};
}
export function bindConfirmationForm(form,row){
 const container=form.querySelector('[data-oi-confirmation-items]');
 const summary=form.querySelector('[data-oi-confirmation-summary]');
 const currencyCheck=form.querySelector('[data-oi-currency-check]'),confirmCurrency=form.elements.confirmCurrency;
 const currencyField=form.elements.currency;
 let lastCurrency=currencyField.value,lastRate=String(form.elements.vatRate.value);
 function update(){
  if(currencyField.value!==lastCurrency){confirmCurrency.checked=false;lastCurrency=currencyField.value;}
  const differs=confirmationCurrencyDiffers(row,currencyField.value);
  currencyCheck.hidden=!differs;confirmCurrency.disabled=!differs;
  const input=readConfirmationForm(form,row);
  const preview=confirmationFinancialPreview(row,input);
  form.querySelector('[data-oi-document-currency]').textContent=preview.currency||'Select currency';
  form.querySelector('[data-oi-vat-exclusive]').textContent=differs&&!input.confirmCurrency?'Verify currency':displayAmount(preview.vatExclusiveAmount,preview.currency);
  form.querySelector('[data-oi-vat-rate]').textContent=preview.vatRate!==''?preview.vatRate+'%':'Enter rate';
  const note=form.querySelector('[data-oi-financial-note]');
  note.textContent=(row.vat_rate==null?'Document VAT rate (default 12%; verify against PO). ':'')+
   (differs?'Recorded currency: '+row.currency+'. Document currency correction only; no FX conversion. ' :'')+
   (preview.vatAmount!==null?'Calculated document VAT: '+displayAmount(preview.vatAmount,preview.currency):'');
  const vatClass=form.elements.vatClassification;
  if(!vatClass.disabled&&preview.vatRate!==lastRate){
   lastRate=preview.vatRate;
   const classification=Number(preview.vatRate)>0?'VATable':vatClass.value==='VATable'?'':vatClass.value;
   if(vatClass.value!==classification){
    vatClass.value=classification;
    vatClass.dispatchEvent(new Event('change',{bubbles:true}));
   }
  }
  const subtotal=form.querySelector('[data-oi-subtotal]');
  [...container.children].forEach((item,index)=>{
   const output=item.querySelector('[data-oi-line-total]');
   try{output.textContent=input.currency+' '+previewConfirmationAmounts([input.items[index]]).total;}catch{output.textContent='—';}
  });
  try{subtotal.textContent=input.currency+' '+previewConfirmationAmounts(input.items).total;}catch{subtotal.textContent='—';}
  try{const doc=buildConfirmation(row,input);summary.textContent='Reconciled: '+doc.currency+' '+doc.total+' · VAT '+doc.vatAmount;}
  catch(error){summary.textContent=error.message;}
 }
 form.addEventListener('input',update);
 form.addEventListener('change',update);
 form.addEventListener('click',event=>{
  if(event.target.closest('[data-oi-add-item]')&&container.children.length<100){container.insertAdjacentHTML('beforeend',itemRow(container.children.length+1));update();}
  const remove=event.target.closest('[data-oi-remove-item]');
  if(remove&&container.children.length>1){remove.closest('[data-oi-confirmation-item]').remove();[...container.children].forEach((item,i)=>item.querySelector('legend').textContent='Item '+(i+1));update();}
 });
 update();
}
