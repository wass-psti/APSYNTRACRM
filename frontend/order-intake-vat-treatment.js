/** Classification is independent from the numeric VAT rate. */
export const VAT_TREATMENTS=Object.freeze(['VATable','Zero-rated','VAT-exempt']);
export function validateVatTreatment(classification,rate){
 const value=String(classification??'').trim();
 if(!value)return '';
 if(!VAT_TREATMENTS.includes(value)||!/^\d+(?:\.\d+)?$/.test(String(rate??''))||
  (value==='VATable'?Number(rate)<=0:Number(rate)!==0))throw Error('VAT treatment and rate are inconsistent.');
 return value;
}
export function vatTreatmentMarkup(value,{name='vatClassification',required=false}={}){
 const choices=[['','Select VAT treatment'],['VATable','VATable — standard or custom positive rate'],['Zero-rated','Zero-rated — 0%'],['VAT-exempt','VAT-exempt — 0%']];
 return '<label>VAT treatment'+(required?' <span class="oi-required" aria-hidden="true">*</span>':'')+
  '<select name="'+name+'"'+(required?' required':'')+'>'+choices.map(([key,label])=>
   '<option value="'+key+'"'+(String(value??'')===key?' selected':'')+'>'+label+'</option>').join('')+'</select></label>';
}
export function bindVatTreatment(form,{classificationName='vatClassification',rateName='vatRate',onChange=()=>{}}={}){
 const classification=form?.elements?.namedItem(classificationName),rate=form?.elements?.namedItem(rateName);
 if(!classification||!rate)return;
 const zero=()=>['Zero-rated','VAT-exempt'].includes(classification.value);
 rate.readOnly=zero();
 classification.addEventListener('change',()=>{
  if(zero())rate.value='0';
  else if(classification.value==='VATable'&&!(Number(rate.value)>0))rate.value='12';
  rate.readOnly=zero();
  onChange();
 });
}
