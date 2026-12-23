import test from 'node:test';
import assert from 'node:assert/strict';
import {validateVatTreatment,vatTreatmentMarkup} from '../order-intake-vat-treatment.js';
import {orderEditorDraft,orderEditorMarkup,validateOrderDraft} from '../order-intake-editor.js';
import {historicalEditorMarkup,historicalPatch} from '../order-intake-historical-editor.js';
const draft={...orderEditorDraft(null,{vatClassificationAvailable:true}),poNumber:'SYNTHETIC',clientName:'Fixture',company:'WASS',industry:'Water',currency:'PHP',poDate:'2099-01-01',dateReceived:'2099-01-01',deliveryDate:'2099-01-02',poAmount:'112.00',procurementExpenses:'5.00'};
test('VAT treatment separates zero-rated from exempt and preserves custom positive VAT',()=>{
 for(const value of ['Zero-rated','VAT-exempt']){
  const {order,preview}=validateOrderDraft({...draft,vatClassification:value,vatRate:'0'});
  assert.equal(order.vatClassification,value);assert.equal(preview.vatAmount,'0.00');
 }
 assert.equal(validateOrderDraft({...draft,vatClassification:'VATable',vatRate:'12'}).preview.vatAmount,'12.00');
 assert.equal(validateVatTreatment('VATable','5.5'),'VATable');
 for(const [v,r] of [['VATable','0'],['VAT-exempt','12'],['Zero-rated','12'],['invalid','0']])assert.throws(()=>validateVatTreatment(v,r));
});
test('native selector requires a choice when schema is available; old records retain compatibility',()=>{
 assert.match(orderEditorMarkup(draft),/name="vatClassification" required/);
 assert.match(vatTreatmentMarkup('VAT-exempt'),/value="VAT-exempt" selected/);
 assert.doesNotMatch(orderEditorMarkup(orderEditorDraft()),/name="vatClassification"/);
});
test('historical classification correction is explicit and never recalculates reported totals',()=>{
 const row={record_kind:'legacy',historical_details_editable:true,archived:false,revision:1,vat_rate:'0',vat_classification:null,po_amount:'123.456',vat_amount:'0.00'};
 assert.match(historicalEditorMarkup(row),/name="vat_classification"/);
 assert.throws(()=>historicalPatch(row,{vat_classification:'Zero-rated'}),/Verify/);
 assert.deepEqual(historicalPatch(row,{vat_classification:'Zero-rated',confirmFinancialCorrection:true}),{vat_classification:'Zero-rated'});
});
