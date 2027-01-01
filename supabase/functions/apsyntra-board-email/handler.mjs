/** Trusted Boards email dispatch. Only leased DB-derived recipients/IDs are sent.
 * No arbitrary send API, user-provided URLs, message bodies or email addresses.
 * Provider submission is not inbox delivery. SMTP ambiguity is terminal. */
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL=/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/u;
const labels=Object.freeze({
 mention:'You were mentioned in Boards',owned:'An item you created has a new update',
 subscribed:'An item you follow has a new update',own_reply:'Someone replied to your update',
 thread_reply:'A conversation you follow has a new reply',assigned:'An item was assigned to you',
 reminder:'Your scheduled update reminder is due'
});
const APP='https://apsyntracrm.watchdog-521.workers.dev/APSYNTRACRM/';
export function boardEmailEnvelope(row){
 if(!row||!UUID.test(row.id)||!UUID.test(row.lease)||!UUID.test(row.boardId)||!UUID.test(row.itemId)||
  !(row.updateId===null||typeof row.updateId==='string'&&/^[1-9][0-9]{0,18}$/.test(row.updateId))||
  typeof row.to!=='string'||row.to.length>254||!EMAIL.test(row.to)||!Object.hasOwn(labels,row.kind))throw Error('Invalid board receipt');
 const link=APP+'#/boards/'+row.boardId+'/items?updateItem='+row.itemId+(row.updateId?'&update='+row.updateId:'');
 return {to:row.to,subject:'APSYNTRA Boards — '+labels[row.kind],text:'Hello,\n\n'+labels[row.kind]+'.\n\nOpen APSYNTRA to view the activity securely:\n'+link+'\n\nManage email alerts in Boards → Profile → Notifications.\nAPSYNTRA CRM',invitationId:row.id};
}
export function createResendBoardTransport({apiKey,from,fetchImpl=fetch}={}){
 if(typeof apiKey!=='string'||!apiKey.trim()||typeof from!=='string'||from.length>254||!EMAIL.test(from))return null;
 return {ready:async()=>true,send:async(envelope)=>{
  try{
   const res=await fetchImpl('https://api.resend.com/emails',{method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),
    headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json','Idempotency-Key':'apsyntra-boards-'+envelope.invitationId},
    body:JSON.stringify({from,to:[envelope.to],subject:envelope.subject,text:envelope.text})});
   if(res.ok){const data=await res.json().catch(()=>null);return typeof data?.id==='string'&&data.id.length>0?'submitted':'retry';}
   if(res.status===429||res.status>=500||res.status===409)return 'retry';
   if(res.status===401||res.status===403)return 'pause';
   return 'failed';
  }catch{return 'retry';} // provider idempotency key stays identical within the queue's 24h TTL.
 }};
}
const response=(status,message)=>new Response(JSON.stringify({status:message}),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
export function createBoardEmailWorker({rpc,transport,clock=Date.now}={}){
 return async request=>{
  if(request.method!=='POST')return response(405,'method_not_allowed');
  const challenge=request.headers.get('x-apsyntra-board-email-token')||'';
  if(!/^[0-9a-f]{64}$/i.test(challenge))return response(401,'denied');
  let token;
  try{
   token=await rpc('exchange',{p_token:challenge});
   if(typeof token!=='string'||! /^[0-9a-f]{64}$/i.test(token)||token===challenge)return response(401,'denied');
  }catch{return response(401,'denied');}
  try{
   let ready=false;try{ready=Boolean(transport&&await transport.ready());}catch{}
   if(await rpc('heartbeat',{p_token:token,p_ready:ready})!==true)return response(503,'worker_unavailable');
   if(!ready)return response(200,'provider_not_configured_or_unavailable');
   const deadline=clock()+45000;
   for(let i=0;i<8&&clock()<deadline;i++){
    const row=await rpc('claim',{p_token:token});
    if(row===null)break;
    let outcome='failed';
    let envelope;try{envelope=boardEmailEnvelope(row);}catch{}
    if(envelope){try{outcome=await transport.send(envelope);}catch{outcome='uncertain';}}
    const pause=outcome==='pause';
    if(pause)outcome='retry';
    if(!['submitted','retry','failed','uncertain'].includes(outcome))outcome='uncertain';
    if(await rpc('finish',{p_token:token,p_id:row.id,p_lease:row.lease,p_outcome:outcome})!==true)return response(503,'lease_unavailable');
    if(pause){await rpc('heartbeat',{p_token:token,p_ready:false});return response(200,'provider_unavailable');}
   }
   return response(200,'processed');
  }catch{return response(503,'worker_unavailable');}
 };
}
