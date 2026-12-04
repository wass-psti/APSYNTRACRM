import {CONFIRMATION_CURRENCIES,CONFIRMATION_ENTITIES,CONFIRMATION_SIGNATORIES,CONFIRMATION_VAT_CLASSIFICATIONS,confirmationEntity,buildConfirmation,previewConfirmationAmounts} from './order-intake-confirmation.js';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const input=(label,name,value='',type='text',readonly=false)=>'<label>'+esc(label)+'<input name="'+name+'" type="'+type+'" value="'+esc(value)+'"'+(readonly?' readonly':'')+' required></label>';
const select=(label,name,options,selected='',disabled=false)=>'<label>'+esc(label)+'<select name="'+name+'"'+(disabled?' disabled':'')+' required><option value="">Select '+esc(label.toLowerCase())+'</option>'+options.map(([value,title])=>'<option value="'+esc(value)+'"'+(selected===value?' selected':'')+'>'+esc(title)+'</option>').join('')+'</select></label>';
function itemRow(index){
 return '<fieldset class="oi-confirmation-item" data-oi-confirmation-item><legend>Item '+index+'</legend>'+input('Description','description')+input('Quantity','quantity','1')+input('Unit','unit','pc') +input('VAT-inclusive unit price','unitPrice','0')+'<label>Item delivery date (defaults to order delivery date)<input name="itemDeliveryDate" type="date"></label>'+'<div class="oi-line-total"><span>Total</span><output data-oi-line-total>—</output></div><button type="button" class="secondary" data-oi-remove-item>Remove item</button></fieldset>';
}
export function confirmationFields(row){
 const entity=confirmationEntity(row);
 return '<div class="oi-confirmation-form"><section class="oi-confirmation-summary"><h3>'+esc(row.po_number)+' · Purchase Order Confirmation</h3><div class="oi-confirmation-metrics"><div><small>PO Amount</small><strong>'+esc(row.po_amount??'Unavailable')+'</strong></div><div><small>Currency</small><strong>'+esc(row.currency||'Unknown')+'</strong></div><div><small>VAT Exclusive</small><strong>'+esc(row.vat_exclusive_amount??'Unavailable')+'</strong></div><div><small>VAT Rate</small><strong>'+esc(row.vat_rate??'Unknown')+'</strong></div></div><p>Revision '+row.revision+' · '+esc(row.status)+'</p></section>'+
 '<h3 class="oi-confirmation-heading">Order Details</h3><p>Document-only details do not change the order. Item prices are VAT-inclusive.</p>'+
 select('Issuing entity','entity',CONFIRMATION_ENTITIES.map(e=>[e.id,e.name]),entity,Boolean(entity))+
 (!entity?'<label><input type="checkbox" name="confirmEntity"> I verified the issuing legal entity against the original PO.</label>':'')+
 input('Client name','client',row.client_name||'','text',Boolean(row.client_name))+
 input('PO date','poDate',row.po_date||'','date',Boolean(row.po_date))+
 input('Delivery date','deliveryDate',row.delivery_date||'','date',Boolean(row.delivery_date))+
 '<h3 class="oi-confirmation-heading">Currency &amp; VAT</h3>'+select('Currency','currency',CONFIRMATION_CURRENCIES.map(c=>[c,c+' - '+({PHP:'Philippine Peso',USD:'US Dollar',EUR:'Euro',GBP:'British Pound',JPY:'Japanese Yen',SGD:'Singapore Dollar',AUD:'Australian Dollar',CAD:'Canadian Dollar'}[c]||c)]),row.currency||'',Boolean(row.currency))+
 input('VAT rate (%)','vatRate',row.vat_rate??'','text',row.vat_rate!=null)+
 select('VAT classification','vatClassification',CONFIRMATION_VAT_CLASSIFICATIONS.map(value=>[value,value]),Number(row.vat_rate)>0?'VATable':'')+
 (row.record_kind==='legacy'?'<label><input name="confirmHistorical" type="checkbox"> I verified any missing historical details against the original purchase order.</label>':'')+
 '<h3 class="oi-confirmation-heading">Items &amp; Services</h3><div data-oi-confirmation-items>'+itemRow(1)+'</div><div class="oi-confirmation-subtotal"><span>Subtotal</span><output data-oi-subtotal>—</output></div><button type="button" class="secondary" data-oi-add-item>＋ Add item</button><h3 class="oi-confirmation-heading">Terms &amp; References</h3><label>Quotation reference<input name="quotation"></label>'+
 '<label>Payment terms<textarea name="payment" required maxlength="1000" rows="2"></textarea></label><label>Warranty terms<textarea name="warranty" required maxlength="2000" rows="3"></textarea></label>'+
 '<h3 class="oi-confirmation-heading">Authorization</h3><p class="oi-signatory-notice">The selected signatory is printed as a name, not an applied signature.</p>'+select('Authorized Signatory','signatory',CONFIRMATION_SIGNATORIES.map(s=>[s,s]))+
 '<label>Signatory title / position (document only)<input name="signatoryTitle" maxlength="160"></label>'+
 '<p data-oi-confirmation-summary role="status"></p></div>';
}
export function readConfirmationForm(form,row){
 const values=Object.fromEntries(new FormData(form));
 return {...values,entity:confirmationEntity(row)||values.entity,currency:row.currency||values.currency,
 items:[...form.querySelectorAll('[data-oi-confirmation-item]')].map(el=>{
  const {itemDeliveryDate,...item}=Object.fromEntries([...el.querySelectorAll('input')].map(input=>[input.name,input.value]));
  return {...item,deliveryDate:itemDeliveryDate};
 })};
}
export function bindConfirmationForm(form,row){
 const container=form.querySelector('[data-oi-confirmation-items]');
 const summary=form.querySelector('[data-oi-confirmation-summary]');
 function update(){
  const input=readConfirmationForm(form,row);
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
