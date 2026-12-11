import test from 'node:test';
import assert from 'node:assert/strict';
import {quotationRequiredStages,validQuotationApprovalProjection,validTradeLinkQuotationProjection,quotationApprovalStageLabel} from '../tradelink/quotation-approval-projection.js';
const time='2026-12-11T06:00:00Z';
function plan(policy='quotation-local-high-v1',approved=false){
 const assignments=quotationRequiredStages(policy).map((stage,i)=>({stage,actorId:'00000000-0000-4000-8000-'+String(i+1).padStart(12,'0'),assignedName:'Synthetic '+stage,assignedEmail:stage+'@example.test',recordedAt:approved?time:null,latestValidation:null}));
 return {policy,revision:2,phpTotalCentavos:policy==='quotation-foreign-gm-v1'?null:policy==='quotation-local-high-v1'?'100000000':'99999999',complete:assignments.every(a=>a.recordedAt!==null),assignments,decision:null};
}
for(const policy of ['quotation-local-high-v1','quotation-local-heads-v1','quotation-local-gm-exempt-v1','quotation-foreign-gm-v1']){
 for(const approved of [false,true])test(policy+' '+approved,()=>assert.ok(validQuotationApprovalProjection(plan(policy,approved),policy,2)));
}
const valid=plan();
const cases=[
 ['wrong revision',p=>p.revision=3],['wrong policy',p=>p.policy='quotation-local-heads-v1'],
 ['wrong stage order',p=>p.assignments.reverse()],['missing assignment',p=>p.assignments.pop()],
 ['duplicate actor',p=>p.assignments[1].actorId=p.assignments[0].actorId],
 ['false completion',p=>p.complete=true],['incorrect threshold',p=>p.phpTotalCentavos='99999999'],
 ['unsafe numeric centavos',p=>p.phpTotalCentavos=100000000],['missing name',p=>p.assignments[0].assignedName=''],
 ['invalid time',p=>p.assignments[0].recordedAt='invalid'],
 ['validation without approval',p=>p.assignments[0].latestValidation={requestId:p.assignments[0].actorId,recordedAt:time}],
 ['foreign decision actor',p=>p.decision={stage:'gm',actorId:p.assignments[0].actorId,action:'reject',reason:'Synthetic reason',recordedAt:time}]
];
for(const [name,mutate] of cases)test(name,()=>{const p=structuredClone(valid);mutate(p);assert.equal(validQuotationApprovalProjection(p,valid.policy,2),false);});
test('immutable negative decision',()=>{const p=plan();p.decision={stage:'gm',actorId:p.assignments[3].actorId,action:'request-revision',reason:'Synthetic reason',recordedAt:time};assert.ok(validQuotationApprovalProjection(p,p.policy,2));});
test('legacy and deliberately omitted list projection',()=>{assert.ok(validTradeLinkQuotationProjection('standard-dual-v1',2,null));assert.equal(validTradeLinkQuotationProjection('standard-dual-v1',2,valid),false);assert.ok(validTradeLinkQuotationProjection(valid.policy,2,null,{allowMissing:true}));assert.equal(validTradeLinkQuotationProjection(valid.policy,2,null),false);});
test('designation labels',()=>assert.equal(quotationApprovalStageLabel('rd-head'),'R&D Department Head'));
