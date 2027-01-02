import {sendGraph} from '../_shared/board-channel-oauth.mjs';
/** Provider webhook delivery; only a private leased queue entry can cause a send.
 * URLs are bearer credentials. Never log URLs, requests, response bodies or exceptions.
 * An HTTP acceptance is not a guarantee of message arrival in the destination. */
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const APP='https://apsyntracrm.watchdog-521.workers.dev/APSYNTRACRM/';
const labels=Object.freeze({
 test:'Connection test: APSYNTRA Boards can submit notifications to this destination.',
 mention:'A Boards mention is available.',owned:'An item you created has a new update.',
 subscribed:'An item you follow has a new update.',own_reply:'An update you wrote has a new reply.',
 thread_reply:'A conversation you follow has a new reply.',assigned:'A Boards assignment is available.',
 reminder:'A scheduled Boards reminder is due.'
});
export function validWebhook(provider,url){
 if(typeof url!=='string'||url.length<30||url.length>2048)return false;
 if(provider==='slack')return /^https:\/\/hooks\.slack\.com\/services\/[A-Z0-9]+\/[A-Z0-9]+\/[A-Za-z0-9_-]+$/.test(url)&&!/[\r\n]/.test(url);
 if(provider!=='teams'||!/^https:\/\/[a-z0-9-]+(?:\.[a-z0-9]{1,8})?\.environment\.api\.powerplatform\.com(?::443)?\/powerautomate\/automations\/direct(?:\/cu\/[0-9]+)?\/workflows\/[a-f0-9]{32}\/triggers\/manual\/paths\/invoke\/?\?[A-Za-z0-9_%=&./-]+$/.test(url)||/[\r\n]/.test(url))return false;
 const values=url.split('?')[1].split('&');
 return values.length===4&&new Set(values.map(v=>v.split('=')[0])).size===4&&values.every(v=>/^(api-version=1|sp=%2[Ff]triggers%2[Ff]manual%2[Ff]run|sv=1\.0|sig=[A-Za-z0-9_-]+)$/.test(v));
}
export function providerPayload(provider,kind){
 if(!Object.hasOwn(labels,kind))throw Error('Invalid event');
 if(provider==='slack')return {text:'APSYNTRA Boards — '+labels[kind]+'\n'+APP,unfurl_links:false,unfurl_media:false};
 if(provider==='teams')return {type:'message',attachments:[{contentType:'application/vnd.microsoft.card.adaptive',contentUrl:null,content:{
  $schema:'http://adaptivecards.io/schemas/adaptive-card.json',type:'AdaptiveCard',version:'1.2',
  body:[{type:'TextBlock',text:'APSYNTRA Boards',weight:'Bolder'},{type:'TextBlock',text:labels[kind],wrap:true}],
  actions:[{type:'Action.OpenUrl',title:'Open APSYNTRA',url:APP}]
 }}]};
 throw Error('Invalid provider');
}
export async function sendChannel(row,fetchImpl=fetch){
 if(!row||!UUID.test(row.id)||!UUID.test(row.lease)||!validWebhook(row.provider,row.webhook)||!Object.hasOwn(labels,row.kind))return 'failed';
 try{
  const res=await fetchImpl(row.webhook,{method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),headers:{'Content-Type':'application/json'},body:JSON.stringify(providerPayload(row.provider,row.kind))});
  if(res.status===429){await res.body?.cancel().catch(()=>{});return 'retry';}
  if([401,403,404,410].includes(res.status)){await res.body?.cancel().catch(()=>{});return 'revoked';}
  if(res.ok){
   if(row.provider==='teams'){await res.body?.cancel().catch(()=>{});return 'submitted';}
   // Slack documents an HTTP 200 with plain-text "ok" for success.
   if(res.status!==200){await res.body?.cancel().catch(()=>{});return 'uncertain';}
   const reader=res.body?.getReader();if(!reader)return 'uncertain';
   try{const {value,done}=await reader.read();const body=done?'':new TextDecoder().decode(value);const next=await reader.read();return next.done&&body.trim()==='ok'?'submitted':'uncertain';}
   finally{await reader.cancel().catch(()=>{});}
  }
  await res.body?.cancel().catch(()=>{});
  return res.status>=500?'uncertain':'failed'; // no idempotency guarantee: do not retry an ambiguous send
 }catch{return 'uncertain';}
}
const response=(status,message)=>new Response(JSON.stringify({status:message}),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
export function createBoardChannelWorker({rpc,fetchImpl=fetch,clock=Date.now}={}){
 return async request=>{
  if(request.method!=='POST')return response(405,'method_not_allowed');
  const challenge=request.headers.get('x-apsyntra-board-channels-token')||'';
  if(!/^[0-9a-f]{64}$/i.test(challenge))return response(401,'denied');
  let token;
  try{token=await rpc('exchange',{p_token:challenge});if(typeof token!=='string'||!/^[0-9a-f]{64}$/i.test(token)||token===challenge)return response(401,'denied');}
  catch{return response(401,'denied');}
  try{
   if(await rpc('heartbeat',{p_token:token})!==true)return response(503,'worker_unavailable');
   const deadline=clock()+35000;
   for(let i=0;i<12&&clock()<deadline;i++){
    const row=await rpc('claim',{p_token:token});if(row===null)break;
    if(!row||!UUID.test(row.id)||!UUID.test(row.lease))return response(503,'invalid_claim');
    const outcome=row.transport==='teams_graph'&&Object.hasOwn(labels,row.kind)?await sendGraph({row,rpc,token,fetchImpl,text:'APSYNTRA Boards — '+labels[row.kind]+'\n'+APP}):await sendChannel(row,fetchImpl);
    if(await rpc('finish',{p_token:token,p_id:row.id,p_lease:row.lease,p_outcome:outcome})!==true)return response(503,'lease_unavailable');
   }
   return response(200,'processed');
  }catch{return response(503,'worker_unavailable');}
 };
}
