import test from 'node:test';
import assert from 'node:assert/strict';
import {boardEmailEnvelope,createResendBoardTransport,createBoardEmailWorker} from '../../supabase/functions/apsyntra-board-email/handler.mjs';
const id='00000000-0000-4000-8000-000000000001',lease='00000000-0000-4000-8000-000000000002';
const token='a'.repeat(64),session='c'.repeat(64);
const base={id,lease,to:'synthetic@example.invalid',kind:'mention',boardId:id,itemId:lease,updateId:'123'};
const request=(value=token)=>new Request('https://example.invalid',{method:'POST',headers:{'x-apsyntra-board-email-token':value}});
test('safe generic envelope uses existing signed route and no board content',()=>{
 const e=boardEmailEnvelope({...base,body:'PRIVATE BODY',url:'https://attacker.invalid'});
 assert.match(e.text,/https:\/\/apsyntracrm\.watchdog-521\.workers\.dev\/APSYNTRACRM\/#\/boards\//);
 assert.match(e.text,/update=123/);assert.doesNotMatch(e.text,/PRIVATE BODY|attacker/);
 assert.throws(()=>boardEmailEnvelope({...base,to:'a@x.test\r\nBcc:bad@example.invalid'}));
 assert.throws(()=>boardEmailEnvelope({...base,kind:'reactions'}));
});
test('Resend stable idempotency, redacted failures and retry bounds',async()=>{
 let calls=[];const transport=createResendBoardTransport({apiKey:'test-key',from:'sender@example.invalid',fetchImpl:async(url,opt)=>{calls.push(opt);return calls.length===1?new Response('',{status:429}):new Response('{"id":"provider-id"}',{status:200});}});
 assert.equal(await transport.send(boardEmailEnvelope(base)),'retry');
 assert.equal(await transport.send(boardEmailEnvelope(base)),'submitted');
 assert.equal(calls[0].headers['Idempotency-Key'],calls[1].headers['Idempotency-Key']);
 assert.deepEqual(JSON.parse(calls[0].body).to,[base.to]);
 assert.equal(createResendBoardTransport({from:'sender@example.invalid'}),null);
});
test('invalid token cannot claim or send; missing transport pauses without claiming',async()=>{
 const calls=[]; const rpc=async(n,args)=>{calls.push([n,args]);return n==='exchange'?(args.p_token===token?session:null):true;};
 const worker=createBoardEmailWorker({rpc,transport:null});
 assert.equal((await worker(request('bad'))).status,401);assert.deepEqual(calls,[]);
 assert.equal((await worker(request('b'.repeat(64)))).status,401);assert.equal(calls.length,1);
 assert.equal((await worker(request())).status,200);assert.deepEqual(calls.slice(1).map(x=>x[0]),['exchange','heartbeat']);assert.equal(calls.at(-1)[1].p_ready,false);
});
test('one leased recipient and outcome; no replay on thrown SMTP result',async()=>{
 const calls=[]; let claimed=0;const rpc=async(n,args)=>{calls.push([n,args]);return n==='exchange'?session:n==='claim'?(claimed++===0?base:null):true;};
 const worker=createBoardEmailWorker({rpc,transport:{ready:async()=>true,send:async()=>{throw Error('unknown provider error');}}});
 assert.equal((await worker(request())).status,200);
 assert.deepEqual(calls.map(x=>x[0]),['exchange','heartbeat','claim','finish','claim']);
 assert.deepEqual(calls[3][1],{p_token:session,p_id:id,p_lease:lease,p_outcome:'uncertain'});
});
