import test from 'node:test';
import assert from 'node:assert/strict';
import {validateFRTReceipts,projectFRTExpenseAllocation,submitFRTLiquidation,downloadFRTLiquidationAttachment} from '../frt-liquidation.js';
import {validateLiquidationFiles,stageLiquidationFiles,FRT_LIQUIDATION_FILE_BYTES} from '../frt-liquidation-attachments.js';
import {renderFRTLiquidationForm} from '../frt-liquidation-ui.js';
const actor='11111111-1111-4111-8111-111111111111',workspaceId='22222222-2222-4222-8222-222222222222',requestId='33333333-3333-4333-8333-333333333333',submissionKey='44444444-4444-4444-8444-444444444444';
const scope={workspaceId,requestId,submissionKey,allowedRequestIds:[requestId]};
const items=[{description:'Travel',receiptDate:'2026-12-15',amount:'18.25',requestedAmount:'20',vendor:'Vendor A',orInvoiceNo:'OR-1',vendorAddress:'Cebu',vendorTin:'001-002-003'},{description:'Materials',receiptDate:'2026-12-15',amount:'31.75',requestedAmount:'30.10',vendor:'Vendor B',orInvoiceNo:'INV-2'}];
const snapshot={workspaceId,requestId,eligible:true,settled:false,revision:null,requestedAmount:'100.00',spentAmount:'0.00',remainingAmount:'100.00',reconciliationState:'NOT_SUBMITTED',submissionCount:0,latestSubmissionId:null,submissions:[],items:[],detailVersion:1,attachments:[]};
const pdf=(name='receipt.pdf')=>new File(['%PDF-1.4\nfixture'],name,{type:'application/pdf'});
function storage(){
 const objects=new Map();let writes=0;
 const transport={async storageRequest(url,{method='POST',body}={}){
  const path=url.replace('/storage/v1/object/authenticated/frt-attachments/','').replace('/storage/v1/object/frt-attachments/','');
  if(method==='POST'){
   if(objects.has(path))throw Error('Object already exists');
   objects.set(path,await body.arrayBuffer());writes++;return {};
  }
  if(!objects.has(path))throw Error('Object missing');
  return objects.get(path).slice(0);
 }};
 return {objects,transport,get writes(){return writes;}};
}
test('extended receipt fields normalize without altering approved request amount or cent precision',()=>{
 const actual=validateFRTReceipts(items,{extended:true});
 assert.equal(actual.total,'50.00');
 assert.equal(actual.items[0].requestedAmount,'20.00');
 assert.equal(actual.items[0].vendorTin,'001-002-003');
 assert.equal(actual.items[1].vendorAddress,'');
 assert.deepEqual(projectFRTExpenseAllocation('100.00',items),{allocatedAmount:'50.10',allocationDifference:'49.90',allocationLabel:'Unallocated',rows:[{label:'To Return',amount:'1.75'},{label:'Excess',amount:'1.65'}]});
 assert.throws(()=>validateFRTReceipts([{...items[0],requestedAmount:'1.001'}],{extended:true}));
 assert.throws(()=>validateFRTReceipts([{...items[0],vendorTin:'x'.repeat(101)}],{extended:true}));
});
test('attachment count, MIME type, file size and path-safe name validation',()=>{
 const files=Array.from({length:20},(_,i)=>pdf('file-'+i+'.pdf'));
 assert.equal(validateLiquidationFiles(files).length,20);
 assert.throws(()=>validateLiquidationFiles([...files,pdf()]),/20/);
 assert.throws(()=>validateLiquidationFiles([pdf()],20),/20/);
 assert.throws(()=>validateLiquidationFiles([new File(['x'],'x.exe',{type:'application/octet-stream'})]));
 assert.throws(()=>validateLiquidationFiles([{name:'big.pdf',type:'application/pdf',size:FRT_LIQUIDATION_FILE_BYTES+1,arrayBuffer(){}}]));
 assert.throws(()=>validateLiquidationFiles([new File(['x'],'../x.pdf',{type:'application/pdf'})]));
});
test('20 files stage exactly once and original bytes survive exact retry',async()=>{
 const s=storage(),files=Array.from({length:20},(_,i)=>pdf('receipt-'+i+'.pdf'));
 const first=await stageLiquidationFiles({...scope,transport:s.transport,files});
 const second=await stageLiquidationFiles({...scope,transport:s.transport,files});
 assert.deepEqual(first,second);assert.equal(s.writes,20);assert.equal(s.objects.size,20);
 assert.equal(new Set(first.map(f=>f.path)).size,20);
 assert.match(first[0].path,new RegExp('^'+workspaceId+'/'+requestId+'/'));
});
test('different bytes and duplicate documents are rejected before financial submission',async()=>{
 const s=storage(),files=[pdf()];
 await assert.rejects(()=>stageLiquidationFiles({...scope,files,transport:{async storageRequest(url,options){if(options.method==='GET')return new ArrayBuffer(files[0].size);return {};}}}),/differ/);
 await assert.rejects(()=>stageLiquidationFiles({...scope,files:[pdf(),pdf()],transport:s.transport}),/duplicate/);
});
function fixture(){
 const s=storage();let saved=snapshot,financialWrites=0,firstPayload=null;
 const auth={userId:actor,async getVerifiedUser(){return {id:actor};}};
 const api={async context(){return {user_id:actor,workspace_id:workspaceId,profile:{status:'active'}};},async rpc(name,args){
  if(name==='frt_bootstrap')return {membership:{user_id:actor,workspace_id:workspaceId,status:'active',enabled:true}};
  if(name==='frt_liquidation_snapshot')return saved;
  if(name==='frt_submit_liquidation_v2'){
   const p=args.p_payload;
   if(firstPayload){assert.deepEqual(p,firstPayload);return {...saved.reply,replayed:true};}
   firstPayload=p;financialWrites++;
   const submissionId='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
   const attachments=p.attachments.map((row,i)=>({...row,id:'aaaaaaaa-aaaa-4aaa-8aaa-'+String(i+1).padStart(12,'0'),available:true}));
   const revision='2026-12-15 07:00:00+00';
   const entry={id:submissionId,revision,submittedAt:revision,totalSpent:'50.00',
    cumulativeSpentAmount:'50.00',remainingAmount:'50.00',reviewedAt:null,items:p.items,attachments};
   saved={...snapshot,revision,items:p.items,spentAmount:'50.00',remainingAmount:'50.00',
    settled:false,eligible:true,reconciliationState:'UNLIQUIDATED',submissionCount:1,
    latestSubmissionId:submissionId,submissions:[entry],attachments};
   saved.reply={ok:true,submissionId,revision,submissionTotal:'50.00',spentAmount:'50.00',
    remainingAmount:'50.00',replayed:false,submissionCount:1};
   return saved.reply;
  }
  throw Error('Unexpected RPC '+name);
 }};
 return {...s,auth,api,get financialWrites(){return financialWrites;},get saved(){return saved;}};
}
test('signed extended submit, exact retry, refresh and byte download preserve one financial record',async()=>{
 const f=fixture(),params={...scope,auth:f.auth,api:f.api,transport:f.transport,snapshot,items,files:[pdf(),new File(['image fixture'],'receipt.png',{type:'image/png'})]};
 const saved=await submitFRTLiquidation(params);
 assert.equal(saved.items[0].vendorTin,'001-002-003');assert.equal(saved.attachments.length,2);
 const replay=await submitFRTLiquidation(params);
 assert.equal(replay.revision,saved.revision);assert.equal(f.financialWrites,1);
 const download=await downloadFRTLiquidationAttachment({...scope,auth:f.auth,api:f.api,transport:f.transport,attachmentId:saved.attachments[0].id});
 assert.deepEqual(new Uint8Array(download.bytes),new Uint8Array(await pdf().arrayBuffer()));
 await assert.rejects(()=>downloadFRTLiquidationAttachment({...scope,auth:f.auth,api:f.api,transport:f.transport,attachmentId:actor}),/not linked/);
});
test('a failed staged upload or legacy contract never silently writes new details',async()=>{
 const f=fixture();
 await assert.rejects(()=>submitFRTLiquidation({...scope,auth:f.auth,api:f.api,transport:{async storageRequest(){throw Error('offline');}},snapshot,items,files:[pdf()]}),/could not be verified/);
 assert.equal(f.financialWrites,0);
 const legacy={...snapshot};delete legacy.detailVersion;delete legacy.attachments;
 await assert.rejects(()=>submitFRTLiquidation({...scope,auth:f.auth,api:f.api,transport:f.transport,snapshot:legacy,items,files:[pdf()]}),/not yet available/);
 assert.equal(f.financialWrites,0);
});
test('extended receipt markup exposes persistent details and staged document controls while legacy form remains compatible',()=>{
 const html=renderFRTLiquidationForm({...snapshot,items,attachments:[]});
 for(const field of ['requestedAmount','vendorAddress','vendorTin'])assert.match(html,new RegExp('data-frt-receipt="'+field+'"'));
 assert.match(html,/001-002-003/);assert.match(html,/multiple data-frt-liquidation-files/);
 assert.match(html,/data-frt-allocation-total/);
 const legacy={...snapshot};delete legacy.detailVersion;delete legacy.attachments;
 assert.doesNotMatch(renderFRTLiquidationForm(legacy),/data-frt-liquidation-files/);
});
