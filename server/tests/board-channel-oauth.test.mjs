import test from 'node:test';
import assert from 'node:assert/strict';
import {APP,CALLBACK,exchangeTeams,exchangeSlack,listTeams,sendGraph} from '../../supabase/functions/_shared/board-channel-oauth.mjs';
import {createBoardChannelOAuth} from '../../supabase/functions/apsyntra-board-channel-oauth/handler.mjs';
const config={clientId:'fixture-app',clientSecret:'fixture-secret'};
const credential={accessToken:'fixture-access-token-abcdef',refreshToken:'fixture-refresh-token-abcdef',expiresAt:Date.now()+3600000};
const providerToken={access_token:credential.accessToken,refresh_token:credential.refreshToken,expires_in:3600,token_type:'Bearer',scope:'Team.ReadBasic.All Channel.ReadBasic.All ChannelMessage.Send'};
const team='11111111-1111-4111-8111-111111111111',channel='19:fixture@thread.tacv2',state='a'.repeat(64);
const response=(x,status=200)=>new Response(JSON.stringify(x),{status});
test('Microsoft uses confidential code exchange and PKCE; Slack retains only provider-selected destination',async()=>{
 const c=await exchangeTeams({config,code:'fixture-code',verifier:'b'.repeat(64),fetchImpl:async(url,req)=>{
  assert.equal(url,'https://login.microsoftonline.com/organizations/oauth2/v2.0/token');assert.equal(req.redirect,'error');
  assert.equal(req.body.get('code_verifier'),'b'.repeat(64));assert.equal(req.body.get('redirect_uri'),CALLBACK+'teams');return response(providerToken);
 }});
 assert.equal(c.refreshToken,credential.refreshToken);
 const s=await exchangeSlack({config,code:'fixture-code',fetchImpl:async(url,req)=>{
  assert.equal(url,'https://slack.com/api/oauth.v2.access');assert.equal(req.body.get('redirect_uri'),CALLBACK+'slack');
  return response({ok:true,access_token:'must-not-retain',team:{name:'Fixture'},incoming_webhook:{url:'https://hooks.slack.com/services/TTEST/BTEST/fixture',channel:'#alerts'}});
 }});
 assert.deepEqual(s,{credential:'https://hooks.slack.com/services/TTEST/BTEST/fixture',label:'Fixture / #alerts'});
});
test('one-use callback, cancellation, invalid state, fixed CRM return without credentials',async()=>{
 let claimed=false,exchanges=0,complete=0,aborted=0;
 const handler=createBoardChannelOAuth({rpc:async(name,args)=>{
  if(name==='claim'){if(claimed||args.p_state!==state)return null;claimed=true;return {claimId:team,boardId:team,config,verifier:'b'.repeat(64)};}
  if(name==='complete'){complete++;assert.equal(JSON.parse(args.p_credential).accessToken,credential.accessToken);return true;}
  if(name==='abort'){aborted++;return true;}
 },fetchImpl:async()=>{exchanges++;return response(providerToken);}});
 const req=query=>new Request(CALLBACK+'teams?'+query);
 let r=await handler(req('state=bad&code=x'));assert.equal(r.status,303);assert.equal(exchanges,0);
 r=await handler(req('state='+state+'&code=ok'));const url=new URL(r.headers.get('location'));assert.equal(url.origin,new URL(APP).origin);
 assert.equal(url.searchParams.get('boardChannelResult'),'choose-channel');assert.equal(url.hash,'#/boards/'+team);
 assert.equal(exchanges,1);assert.equal(complete,1);assert.ok(!url.href.includes('fixture-secret'));
 r=await handler(req('state='+state+'&code=ok'));assert.equal(new URL(r.headers.get('location')).searchParams.get('boardChannelResult'),'expired');assert.equal(exchanges,1);
 claimed=false;r=await handler(req('state='+state+'&error=access_denied'));assert.equal(aborted,1);assert.equal(exchanges,1);
});
test('Teams selection validates current joined team and standard channel and blocks foreign origin',async()=>{
 let calls=0;
 const handler=createBoardChannelOAuth({rpc:async(name,args)=>{
  if(name==='claim')return {claimId:team,purpose:'select',teamId:team,channelId:channel,config,credential:JSON.stringify(credential)};
  if(name==='complete'){assert.equal(args.p_label,'Engineering / General');return true;}
  throw Error('Unexpected RPC');
 },fetchImpl:async(url)=>{
  calls++;return response({value:url.endsWith('/joinedTeams')?[{id:team,displayName:'Engineering'}]:[{id:channel,displayName:'General',membershipType:'standard'}]});
 }});
 const req=origin=>new Request(CALLBACK+'target',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify({ticket:state,action:'select'})});
 assert.equal((await handler(req('https://evil.invalid'))).status,403);assert.equal(calls,0);
 const r=await handler(req(new URL(APP).origin));assert.equal(r.status,200);assert.equal((await r.json()).selected,true);assert.equal(calls,2);
 await assert.rejects(listTeams(credential,async()=>response({value:[],'@odata.nextLink':'https://evil.invalid/v1.0/me/joinedTeams'})),/Invalid Graph pagination/);
});
test('Graph refresh persists token before sending, no resend on ambiguous failure',async()=>{
 const row={teamId:team,channelId:channel,credential:{...credential,expiresAt:1},config,id:team,lease:team};let sent=0,rotated=0;
 const outcome=await sendGraph({row,token:'fixture-worker',text:'Boards alert',rpc:async(name,args)=>{assert.equal(name,'rotate');assert.equal(args.p_credential.accessToken,credential.accessToken);rotated++;return true;},fetchImpl:async(url,req)=>{
  if(url.includes('/token'))return response(providerToken);
  sent++;assert.equal(rotated,1);assert.equal(JSON.parse(req.body).body.content,'Boards alert');return response({},201);
 }});
 assert.equal(outcome,'submitted');assert.equal(sent,1);
 const uncertain=await sendGraph({row:{...row,credential},token:'fixture-worker',text:'Boards alert',rpc:async()=>true,fetchImpl:async()=>{sent++;throw Error('Network disconnected');}});
 assert.equal(uncertain,'uncertain');assert.equal(sent,2);
});
