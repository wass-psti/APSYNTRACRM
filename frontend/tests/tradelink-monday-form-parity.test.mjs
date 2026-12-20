import assert from 'node:assert/strict';
import test from 'node:test';
import {TRADELINK_BOARD_ID} from '../tradelink-board-items.js';
import {captureRecoveryFields} from '../tradelink/draft-recovery-state.js';
import {
 initialTradeLinkDraftView, parseTradeLinkDraftForm, renderTradeLinkDraftLineItem,
 renderTradeLinkDraftWorkspace, updateTradeLinkLineRowTotals, updateTradeLinkPaymentInstrumentFields,
} from '../tradelink-draft-workspace.js';

const workspaceId='00000000-0000-4000-8000-000000000001';
const detail={board:{id:TRADELINK_BOARD_ID,workspace_id:workspaceId,name:'TradeLink',
 status:'active',description:'[APSYNTRA:MODULE:tradelink:v1]'},groups:[],items:[],columns:[]};
const render=(type,formValues,record)=>renderTradeLinkDraftWorkspace({
 detail,workspaceId,canManage:true,view:{...initialTradeLinkDraftView(type),...(formValues?{formValues:{documentType:type,...formValues}}:{}),
  ...(record?{mode:'edit',selected:{documentId:record.id,record}}:{})},
});
const address='Example plant\nBuilding 4';
const contact={customerName:'Fixture customer',customerAddress:address,customerEmail:'buyer@example.com',
 customerPhone:'09171234567',customerTin:'001-234-567-000',paymentTerms:'__custom__',
 paymentTermsCustom:'40% after delivery'};
const payment={...contact,documentType:'payment',documentNumber:'AR-QA-1',
 paymentParticulars:'Invoice reference\nSecond line',receivedBy:'msenagan@watchdogautomation.com.ph',
 verifiedBy:'asenagan@watchdogautomation.com.ph',currency:'USD',exchangeRate:'56.25'};
const parse=(values,options={})=>parseTradeLinkDraftForm(new Map(Object.entries(values)),{
 lineId:()=> 'fixture-line',...options,
});

test('all six forms expose one instance of each common contact and terms input',()=>{
 for(const type of ['esi','packing','delivery','payment','quotation','po']){
  const result=render(type);
  for(const field of ['customerName','customerAddress','customerEmail','customerPhone',
   'customerTin','paymentTerms','paymentTermsCustom']){
   assert.equal([...result.matchAll(new RegExp('name="'+field+'"','g'))].length,1,type+':'+field);
  }
 }
 const po=render('po');
 assert.match(po,/Supplier Information/);
 assert.match(po,/Supplier TIN/);
 assert.match(po,/Validity of PO/);
 assert.match(po,/name="deliveryCommitmentCustom"/);
 assert.match(po,/name="targetDeliveryDate"[^>]*required/);
});

test('PO saves contact and commercial choices using existing fields only',()=>{
 const draft=parse({...contact,documentType:'po',documentNumber:'PO-QA-1',
  validity:'__custom__',validityCustom:'2027-01-31',deliveryCommitment:'4 Weeks',
  targetDeliveryDate:'2027-01-15',lineQuantity:'1',lineUnitPrice:'250',
  lineDescription:'Fixture item',currency:'PHP'},{approvalFreePreview:true});
 assert.equal(draft.customerAddress,address);
 assert.equal(draft.customerEmail,contact.customerEmail);
 assert.equal(draft.customerPhone,contact.customerPhone);
 assert.equal(draft.customerTin,contact.customerTin);
 assert.equal(draft.paymentTerms,'40% after delivery');
 assert.equal(draft.validity,'2027-01-31');
 assert.equal(draft.deliveryCommitment,'4 Weeks');
 assert.ok(!JSON.stringify(draft).includes('__custom__'));
});

test('new Payment AR shows Cash, and switching mode excludes inactive amounts from a save',()=>{
 const html=render('payment');
 assert.match(html,/<select name="paymentForm"><option value="cash" selected>/);
 assert.match(html,/data-tl-payment-instrument="cheque" hidden disabled/);
 assert.match(html,/<textarea name="paymentParticulars"/);
 assert.doesNotMatch(html,/Existing cash and cheque/);
 const cash=parse({...payment,paymentForm:'cash',cashAmount:'250',chequeAmount:'900',
  bankName:'Inactive bank',chequeNumber:'0001'});
 assert.equal(cash.cashAmount,250);
 assert.equal(cash.paymentForm,'cash');
 assert.equal(cash.exchangeRate,56.25);
 for(const key of ['chequeAmount','bankName','chequeNumber'])assert.ok(!(key in cash),key);
 const cheque=parse({...payment,paymentForm:'cheque',cashAmount:'250',chequeAmount:'900',
  bankName:'Fixture bank',chequeNumber:'0001'});
 assert.equal(cheque.chequeAmount,900);
 assert.equal(cheque.chequeNumber,'0001');
 assert.equal(cheque.paymentForm,'cheque');
 assert.ok(!('cashAmount' in cheque));
 assert.throws(()=>parse({...payment,paymentForm:'cheque',cashAmount:'250',chequeAmount:'0'}),/positive amount/);
 assert.throws(()=>parse({...payment,paymentForm:'cash',cashAmount:'250',exchangeRate:'0'}),/exchange rate/);
 assert.ok(!('exchangeRate' in parse({...payment,currency:'PHP',paymentForm:'cash',cashAmount:'250'})));
 assert.equal(captureRecoveryFields(new Map([['paymentForm','cheque']])).paymentForm,'cheque');
});

test('an existing mixed payment reopens and keeps both historical amounts',()=>{
 const mixed=parse({...payment,cashAmount:'250',chequeAmount:'900',
  bankName:'Fixture bank',chequeNumber:'0001'});
 assert.equal(mixed.cashAmount,250);
 assert.equal(mixed.chequeAmount,900);
 assert.ok(!('paymentForm' in mixed));
 const record={id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',board_id:TRADELINK_BOARD_ID,
  workspace_id:workspaceId,board_item_id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  revision:1,document_type:'payment',workflow_state:'draft',document_number:mixed.documentNumber,content:mixed};
 const html=render('payment',undefined,record);
 assert.match(html,/value="legacy-mixed" selected/);
 assert.doesNotMatch(html,/data-tl-payment-instrument="(?:cash|cheque)" hidden/);
 assert.deepEqual(parse({...payment,paymentForm:'legacy-mixed',cashAmount:'250',chequeAmount:'900',
  bankName:'Fixture bank',chequeNumber:'0001'}),mixed);
});

test('payment instrument and exchange controls can switch back without erasing in-memory values',()=>{
 const cash={dataset:{tlPaymentInstrument:'cash'},value:'250'};
 const cheque={dataset:{tlPaymentInstrument:'cheque'},value:'900'};
 const mode={value:'cash'},currency={value:'PHP'},rate={value:'56.25'};
 const fields={'[name="paymentForm"]':mode,'[name="currency"]':currency,'[data-tl-payment-exchange]':rate};
 const editor={querySelector:k=>fields[k],querySelectorAll:()=>[cash,cheque]};
 updateTradeLinkPaymentInstrumentFields(editor);
 assert.ok(!cash.disabled&&cheque.disabled&&rate.disabled);
 mode.value='cheque';
 currency.value='USD';
 updateTradeLinkPaymentInstrumentFields(editor);
 assert.ok(cash.disabled&&!cheque.disabled&&!rate.disabled);
 assert.equal(cash.value,'250');
 assert.equal(cheque.value,'900');
 assert.equal(rate.value,'56.25');
});

test('Delivery Receipt swaps serial and price visibility without dropping the saved serial',()=>{
 const item={id:'one',description:'Fixture equipment',quantity:2,unitPrice:19.95,serialNumber:'0012'};
 const withoutPrice=renderTradeLinkDraftLineItem(item,'delivery','PHP',0,false);
 const priced=renderTradeLinkDraftLineItem(item,'delivery','PHP',0,true);
 assert.match(withoutPrice,/data-tl-delivery-serial><label/);
 assert.match(withoutPrice,/tl-ref-item-price" hidden/);
 assert.match(priced,/data-tl-delivery-serial hidden/);
 assert.match(priced,/name="lineSerialNumber" value="0012"/);
 const priceInput={required:false},price={hidden:true,querySelector:()=>priceInput};
 const serial={hidden:false},total={hidden:true};
 const toggle={checked:true};
 const fields={'[name="currency"]':{value:'PHP'},'[name="drIncludePricing"]':toggle};
 const rowFields={'.tl-ref-item-price':price,'[data-tl-delivery-serial]':serial,
  '[data-tradelink-line-total]':total,'[name="lineQuantity"]':{value:'2'},'[name="lineUnitPrice"]':{value:'19.95'}};
 const editor={querySelector:k=>fields[k],querySelectorAll:()=>[{querySelector:k=>rowFields[k]}]};
 updateTradeLinkLineRowTotals(editor);
 assert.ok(serial.hidden&&!price.hidden&&priceInput.required);
 assert.equal(total.textContent,'39.90 PHP');
 toggle.checked=false;
 updateTradeLinkLineRowTotals(editor);
 assert.ok(!serial.hidden&&price.hidden&&!priceInput.required);
});
