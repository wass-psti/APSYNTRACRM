import test from 'node:test';
import assert from 'node:assert/strict';
import {renderFRTVoucherDocument} from '../frt-voucher-document.js';

test('voucher workspace preserves all output gates and signed document fields',()=>{
 const html=renderFRTVoucherDocument({company:{code:'WASS',name:'Example'},voucherNumber:'DV-FIXTURE',title:'<unsafe>',totalAmount:'205.75',items:[{category:'Office',amount:'205.75'}],accounting:{balanced:false,lines:[],debitTotal:'0.00',creditTotal:'0.00'}});
 assert.match(html,/data-frt-voucher-navigation hidden/);
 for(const section of ['accounting','document','workflow'])assert.match(html,new RegExp('data-frt-voucher-section="'+section+'"'));
 for(const action of ['preview','download','print','reprint'])assert.match(html,new RegExp('data-frt-voucher-'+action+' disabled'));
 assert.match(html,/₱205.75/);assert.match(html,/DV-FIXTURE/);
 assert.equal((html.match(/class="frt-voucher-table-scroll"/g)||[]).length,2);
 assert.doesNotMatch(html,/<unsafe>/);
});
