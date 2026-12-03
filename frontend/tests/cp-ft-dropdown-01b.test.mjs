import test from 'node:test';
import assert from 'node:assert/strict';
import {FRTRecipientClient} from '../frt-recipient-client.js';
import {mountFRTRecipientUI} from '../frt-recipient-ui.js';

// The companion disposable SQL test covers WAO, WASS and PSTI with synthetic rows.

const user='11111111-1111-4111-8111-111111111111';
const workspace='22222222-2222-4222-8222-222222222222';
const scope={workspaceId:workspace,companyCode:'WAO',role:'GENERAL_MANAGER'};
const uuidFor=index=>'33333333-3333-4333-8333-'+index.toString(16).padStart(12,'0');

function clientFor(rows){
 const calls=[];
 const auth={userId:user,isSignedIn:true,async getVerifiedUser(){return {id:user};}};
 const api={
  async context(){return {user_id:user,workspace_id:workspace,profile:{status:'active'}};},
  async rpc(name,args){
   calls.push({name,args});
   if(name==='frt_bootstrap')return {
    membership:{enabled:true,status:'active',user_id:user,workspace_id:workspace,role:'GENERAL_MANAGER'},
    companies:[{code:'WAO'}]
   };
   if(name==='frt_list_saved_recipients')return rows;
   throw Error('Unexpected RPC '+name);
  }
 };
 return {
  calls,
  client:new FRTRecipientClient({
   auth,api,fetchImpl:async()=>({ok:true,status:200,json:async()=>({})}),
   baseUrl:'https://test.supabase.co',apiKey:'public-test'
  })
 };
}

test('recipient client accepts the 57-profile catalog plus 200 personal rows and preserves account strings',async()=>{
 const rows=Array.from({length:257},(_,index)=>({
  id:uuidFor(index+1),
  recipientName:'Recipient '+(index+1),
  accountName:'Account '+(index+1),
  bankName:index%2?'UBP':'BPI',
  accountNumber:index===0?'0000123456':String(index+1).padStart(10,'0'),
  isPreconfigured:index<57,
  qrPath:null
 }));
 const fixture=clientFor(rows);
 const result=await fixture.client.list(scope);
 assert.equal(result.length,257);
 assert.equal(result[0].accountNumber,'0000123456');
 assert.equal(result[0].isPreconfigured,true);
 assert.equal(result[56].isPreconfigured,true);
 assert.equal(result[57].isPreconfigured,false);
 assert.equal(fixture.calls.filter(call=>call.name==='frt_list_saved_recipients').length,1);
});

test('recipient client treats legacy missing catalog metadata as a personal saved account',async()=>{
 const row={
  id:uuidFor(1),recipientName:'Manual Supplier',accountName:'Manual Holder',
  bankName:'BPI',accountNumber:'0000000042',qrPath:null
 };
 const fixture=clientFor([row]);
 const result=await fixture.client.list(scope);
 assert.equal(result[0].isPreconfigured,false);
 assert.equal(result[0].accountNumber,'0000000042');
});

test('recipient client rejects an oversized or malformed catalog response',async()=>{
 const rows=Array.from({length:258},(_,index)=>({
  id:uuidFor(index+1),recipientName:'Recipient',accountName:'Account',
  bankName:'Bank',accountNumber:'123',isPreconfigured:index<57
 }));
 await assert.rejects(()=>clientFor(rows).client.list(scope),/Recipient list response is invalid/);
 const malformed=clientFor([{
  id:uuidFor(1),recipientName:'Recipient',accountName:'Account',
  bankName:'Bank',accountNumber:'123',isPreconfigured:'true'
 }]);
 await assert.rejects(()=>malformed.client.list(scope),/Recipient list response is invalid/);
});

class FakeControl{
 constructor(value=''){
  this.value=value;this.disabled=false;this.files=[];this.textContent='';
  this.listeners=new Map();
 }
 addEventListener(name,callback){this.listeners.set(name,callback);}
 dispatch(name){return this.listeners.get(name)?.();}
}
class FakeSelect extends FakeControl{
 constructor(){super('');this.options=[];}
 replaceChildren(...options){this.options=[...options];}
 add(option){this.options.push(option);}
}
class FakeOption{
 constructor(text,value){this.text=text;this.value=value;}
}

test('saved-account dropdown labels include account numbers and selection autofills recipient fields',async()=>{
 const previousOption=globalThis.Option;
 globalThis.Option=FakeOption;
 try{
  const select=new FakeSelect();
  const status=new FakeControl();
  const save=new FakeControl();
  const qrInput=new FakeControl();
  const upload=new FakeControl();
  const preview=new FakeControl();
  const company=new FakeControl('WAO');
  const recipientName=new FakeControl('Manual payee');
  const accountName=new FakeControl('Manual holder');
  const bankName=new FakeControl('Manual bank');
  const accountNumber=new FakeControl('0000000000');
  const controls={
   '[data-frt-saved-recipient]':select,
   '[data-frt-recipient-status]':status,
   '[data-frt-save-recipient]':save,
   '[data-frt-qr-file]':qrInput,
   '[data-frt-upload-qr]':upload,
   '[data-frt-preview-qr]':preview,
   '[name=companyCode]':company,
   '[name=recipientName]':recipientName,
   '[name=recipientAccountName]':accountName,
   '[name=recipientBank]':bankName,
   '[name=recipientAccount]':accountNumber
  };
  const view={isConnected:true,querySelector(selector){return controls[selector]||null;}};
  const preconfigured={
   id:uuidFor(1),recipientName:'Alex P. Señagan',accountName:'Alex P. Señagan',
   bankName:'BPI',accountNumber:'0000123456',qrPath:null,isPreconfigured:true
  };
  const personal={
   id:uuidFor(2),recipientName:'Manual Supplier',accountName:'Manual Holder',
   bankName:'UBP',accountNumber:'0000000042',qrPath:null,isPreconfigured:false
  };
  const client={async list(){return [preconfigured,personal];}};
  const mounted=await mountFRTRecipientUI(view,{
   client,scope:()=>({...scope,companyCode:company.value})
  });

  assert.equal(typeof mounted.reload,'function');
  assert.equal(select.options.length,3);
  assert.match(select.options[1].text,/Alex P\. Señagan — BPI \(0000123456\)/);
  assert.equal(status.textContent,'1 preconfigured account and 1 personal saved account ready.');

  // Loading the list does not overwrite manually entered form values.
  assert.equal(recipientName.value,'Manual payee');
  assert.equal(accountName.value,'Manual holder');
  assert.equal(bankName.value,'Manual bank');
  assert.equal(accountNumber.value,'0000000000');

  select.value=preconfigured.id;
  select.dispatch('change');
  assert.equal(recipientName.value,'Alex P. Señagan');
  assert.equal(accountName.value,'Alex P. Señagan');
  assert.equal(bankName.value,'BPI');
  assert.equal(accountNumber.value,'0000123456');
  assert.equal(qrInput.disabled,true);
  assert.equal(upload.disabled,true);
  assert.match(status.textContent,/Save a personal copy before attaching a QR code/);

  select.value=personal.id;
  select.dispatch('change');
  assert.equal(qrInput.disabled,false);
  qrInput.files=[{name:'synthetic-qr.png'}];
  qrInput.dispatch('change');
  assert.equal(upload.disabled,false);
 }finally{
  if(previousOption===undefined)delete globalThis.Option;
  else globalThis.Option=previousOption;
 }
});
