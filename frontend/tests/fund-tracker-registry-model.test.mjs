import test from 'node:test';
import assert from 'node:assert/strict';
import {projectFundTrackerRegistry,resolveFRTRequestActionScope,statusTone,friendlyStatus} from '../apps/FundTracker/registry-model.js';

const companies=['WASS','PSTI','WAO'].map(code=>({code,name:code}));
const request=(i,companyCode='WASS',status='PENDING_APPROVAL',filingStatus='NOT_FILED',dateNeeded='2026-12-07')=>
 ({requestId:String(i),companyCode,title:'Request '+i,status,filingStatus,dateNeeded,voucher:'—'});
const local=[request(1),request(2,'WASS','COMPLETED','FILED')];
const cross=[...local,request(3,'PSTI','IN_PROGRESS'),request(4,'WAO','REJECTED')];
const result={status:'PASS',companyCode:'WASS',companies,summary:{total_requests:2,pending:1,completed:1},requests:local};
const unified={...result,register:{status:'PASS',requests:cross,limitedCompanies:[],visibleLimitPerCompany:100}};
const model=(options={})=>projectFundTrackerRegistry({result:unified,...options});

test('company metrics are independent from the unified register and source order is retained',()=>{
 const projected=model();
 assert.equal(projected.summary.total_requests,2);
 assert.equal(projected.selectedCompany.code,'WASS');
 assert.deepEqual(projected.shown.map(r=>r.companyCode),['WASS','WASS','PSTI','WAO']);
 assert.deepEqual(projected.rows,cross);
});
test('single-company compatibility and unavailable unified register never substitute local rows',()=>{
 assert.deepEqual(model({result}).shown,local);
 const unavailable=model({result:{...unified,register:{status:'UNAVAILABLE',requests:cross}}});
 assert.equal(unavailable.unified,true);
 assert.equal(unavailable.registerAvailable,false);
 assert.deepEqual(unavailable.rows,[]);
});
test('partial unified register remains visible but is never represented as complete',()=>{
 const partial={...unified,register:{status:'PARTIAL',requests:cross,limitedCompanies:['WASS'],totalCount:null}};
 const projected=projectFundTrackerRegistry({result:partial});
 assert.equal(projected.registerAvailable,true);
 assert.equal(projected.registerComplete,false);
 assert.deepEqual(projected.rows,cross);
});
test('partial unified rows retain only their returned owning-company action scope',()=>{
 const partial={...unified,register:{status:'PARTIAL',requests:cross,limitedCompanies:['WASS'],totalCount:null}};
 const psti=resolveFRTRequestActionScope(partial,'3');
 assert.equal(psti.companyCode,'PSTI');
 assert.equal(psti.viewCompanyCode,'WASS');
 assert.deepEqual(psti.listedRequestIds,['3']);
 const wao=resolveFRTRequestActionScope(partial,'4');
 assert.equal(wao.companyCode,'WAO');
 assert.deepEqual(wao.listedRequestIds,['4']);
 const wass=resolveFRTRequestActionScope(partial,'1');
 assert.equal(wass.companyCode,'WASS');
 assert.deepEqual(wass.listedRequestIds,['1','2']);
 assert.equal(resolveFRTRequestActionScope(partial,'missing'),null);
 const unavailable={...partial,register:{status:'UNAVAILABLE',requests:cross}};
 assert.equal(resolveFRTRequestActionScope(unavailable,'3'),null);
});
test('status shortcuts, explicit statuses, filing and inclusive date ranges preserve semantics',()=>{
 assert.deepEqual(model({statusFilter:'pending'}).shown,[cross[0]]);
 assert.deepEqual(model({statusFilter:'completed',filingStatus:'FILED',dateFrom:'2026-12-07',dateTo:'2026-12-07'}).shown,[cross[1]]);
 assert.deepEqual(model({statusFilter:'in_progress'}).shown,[cross[2]]);
 assert.deepEqual(model({statusFilter:'REJECTED'}).shown,[cross[3]]);
 assert.equal(model({statusFilter:'invalid!',filingStatus:'invalid',dateFrom:'2026-02-30'}).shown.length,4);
 assert.equal(model({dateFrom:'2026-12-08'}).shown.length,0);
});
test('pagination clamps to 25 records and does not mutate the signed row array',()=>{
 const requests=Object.freeze(Array.from({length:51},(_,i)=>Object.freeze(request(i))));
 const report={...result,register:{status:'PASS',requests}};
 const last=model({result:report,page:99});
 assert.equal(last.pageCount,3);
 assert.equal(last.currentPage,2);
 assert.equal(last.shown.length,1);
 assert.equal(last.shown[0].requestId,'50');
 assert.equal(model({result:report,page:0}).shown.length,25);
 assert.equal(model({result:report,page:-1}).currentPage,0);
});
test('missing selected exact status remains available; label and tone match legacy',()=>{
 const projected=model({statusFilter:'PENDING_RELEASE'});
 assert.deepEqual(projected.uniqueStatusOptions.at(-1),['PENDING_RELEASE','PENDING_RELEASE']);
 assert.equal(friendlyStatus('PENDING_RELEASE'),'Pending release');
 assert.equal(statusTone('REJECTED'),'blocked');
});
