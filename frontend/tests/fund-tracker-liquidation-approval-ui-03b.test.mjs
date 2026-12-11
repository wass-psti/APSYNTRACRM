import test from 'node:test';
import assert from 'node:assert/strict';
import {renderFRTLiquidationForm} from '../frt-liquidation-ui.js';
import {renderFRTActionReview} from '../frt-finance-ui.js';

test('liquidation preserves signed balance labels, native receipt fields and draft distinction',()=>{
 const html=renderFRTLiquidationForm({requestedAmount:'100.00',spentAmount:'18.25',remainingAmount:'81.75',reconciliationState:'UNLIQUIDATED',items:[{description:'<unsafe>',receiptDate:'2026-12-11',amount:'18.25'}]});
 for(const name of ['description','receiptDate','amount','orInvoiceNo','vendor'])assert.match(html,new RegExp('data-frt-receipt="'+name+'"'));
 assert.match(html,/data-frt-liquidation-draft-total/);assert.match(html,/81.75/);
 assert.match(html,/name="frtLiquidationNotes"/);assert.doesNotMatch(html,/<unsafe>/);
});
test('financial review escapes signed values and retains native payload field',()=>{
 const html=renderFRTActionReview({label:'Reject request',title:'<unsafe>',voucher:'DV-FIXTURE',status:'PENDING_APPROVAL',payloadMarkup:'<input name="reason" required>'});
 assert.match(html,/Reject request/);assert.match(html,/DV-FIXTURE/);
 assert.match(html,/name="reason" required/);assert.match(html,/changes a financial request/);
 assert.doesNotMatch(html,/<unsafe>/);
});
