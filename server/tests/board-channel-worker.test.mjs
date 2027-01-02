import test from 'node:test';
import assert from 'node:assert/strict';
import {validWebhook,providerPayload,sendChannel,createBoardChannelWorker} from '../../supabase/functions/apsyntra-board-channels/handler.mjs';
const slack='https://hooks.slack.com/services/TTEST/BTEST/fictional_fixture_token';
const teams='https://default-test.environment.api.powerplatform.com/powerautomate/automations/direct/cu/20/workflows/0123456789abcdef0123456789abcdef/triggers/manual/paths/invoke?api-version=1&sp=%2Ftriggers%2Fmanual%2Frun&sv=1.0&sig=synthetic_fixture_token';
const id='00000000-0000-4000-8000-000000000001',lease='00000000-0000-4000-8000-000000000002';
const row=(provider='slack',kind='test')=>({id,lease,provider,kind,webhook:provider==='slack'?slack:teams,boardName:'DO NOT SEND',content:'PRIVATE CONTENT'});
test('current Slack and Teams callbacks only; no alternate hosts, query injection or redirect syntax',()=>{
 assert.equal(validWebhook('slack',slack),true);assert.equal(validWebhook('teams',teams),true);assert.equal(validWebhook('teams',teams.replace('/cu/20','')),true);
 assert.equal(validWebhook('teams',teams.replace('default-test.environment','default-test.g6.environment').replace('powerplatform.com/','powerplatform.com:443/').replace('invoke?','invoke/?')),true);
 assert.equal(validWebhook('teams',teams.replace('powerplatform.com/','powerplatform.com:8443/')),false);
 assert.equal(validWebhook('teams',teams.replace('default-test.environment','default-test.a.b.environment')),false);
 for(const url of [slack+'\n',slack+'?a=1',slack+'#fragment',slack.replace('hooks.slack.com','hooks.slack.com.evil.invalid'),slack.replace('https:','http:'),slack.replace('hooks.slack.com','hooks.slack.com@evil.invalid'),slack.replace('hooks.slack.com','hooks.slack.com:443')])assert.equal(validWebhook('slack',url),false);
 for(const url of [teams+'&sig=abc',teams.replace('api-version=1','x=1'),teams.replace('environment.api.powerplatform.com','environment.api.powerplatform.com.evil.invalid'),teams.replace('manual/paths','%2e%2e/paths'),teams+'#a',teams.replace('powerplatform.com','logic.azure.com')])assert.equal(validWebhook('teams',url),false);
});
test('provider payloads are protocol-correct and generic; Slack link preview disabled',async()=>{
 for(const provider of ['slack','teams']){
  const r=row(provider,'mention');
  assert.equal(await sendChannel(r,async(url,options)=>{
   assert.equal(url,r.webhook);assert.equal(options.method,'POST');assert.equal(options.redirect,'error');
   const p=JSON.parse(options.body);assert(!options.body.includes('PRIVATE CONTENT'));assert(!options.body.includes(r.webhook));assert(!options.body.includes('DO NOT SEND'));
   if(provider==='slack'){assert.equal(p.unfurl_links,false);return new Response('ok');}
   assert.equal(p.attachments[0].content.type,'AdaptiveCard');assert.equal(p.attachments[0].content.version,'1.2');return new Response(null,{status:202});
  }),'submitted');
 }
 assert.throws(()=>providerPayload('slack','unknown'));
});
test('delivery does not retry ambiguous outcomes; rate limiting retry, revoked target disabled',async()=>{
 for(const [status,outcome] of [[429,'retry'],[401,'revoked'],[403,'revoked'],[404,'revoked'],[410,'revoked'],[500,'uncertain'],[400,'failed']])assert.equal(await sendChannel(row(),async()=>new Response(null,{status})),outcome);
 assert.equal(await sendChannel(row(),async()=>new Response('unexpected')),'uncertain');
 assert.equal(await sendChannel(row(),async()=>{throw Error('timeout');}),'uncertain');
 assert.equal(await sendChannel({...row(),webhook:'https://localhost'},()=>{assert.fail('unsafe outbound');}),'failed');
});
test('worker exchanges short-lived challenge, stores lease outcome, returns no credentials',async()=>{
 const challenge='a'.repeat(64),token='b'.repeat(64),calls=[];let remaining=[row(),null],sent=0;
 const worker=createBoardChannelWorker({rpc:async(name,args)=>{calls.push(name);assert.equal(args.p_token,name==='exchange'?challenge:token);if(name==='exchange')return token;if(name==='claim')return remaining.shift();if(name==='finish'){assert.equal(args.p_lease,lease);assert.equal(args.p_outcome,'submitted');}return true;},fetchImpl:async()=>{sent++;return new Response('ok');}});
 assert.equal((await worker(new Request('https://fixture.invalid'))).status,405);
 assert.equal((await worker(new Request('https://fixture.invalid',{method:'POST'}))).status,401);assert.equal(sent,0);
 const res=await worker(new Request('https://fixture.invalid',{method:'POST',headers:{'x-apsyntra-board-channels-token':challenge}}));
 assert.equal(res.status,200);assert.equal(sent,1);assert.deepEqual(calls,['exchange','heartbeat','claim','finish','claim']);assert.deepEqual(await res.json(),{status:'processed'});
});
