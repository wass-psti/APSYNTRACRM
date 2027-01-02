import {APP,exchangeTeams,exchangeSlack,refreshTeams,listTeams,listChannels,authorizedTarget,validTeamId,validChannelId} from '../_shared/board-channel-oauth.mjs';
const ORIGIN=new URL(APP).origin;
const HEADERS={'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'};
const cors={'Access-Control-Allow-Origin':ORIGIN,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'content-type','Vary':'Origin'};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{...HEADERS,...cors,'Content-Type':'application/json'}});
const back=(boardId,provider,outcome)=>{
 const url=new URL(APP);url.searchParams.set('boardChannel',provider);url.searchParams.set('boardChannelResult',outcome);
 if(validTeamId(boardId))url.hash='/boards/'+boardId;
 return new Response(null,{status:303,headers:{...HEADERS,Location:url.href}});
};
export function createBoardChannelOAuth({rpc,fetchImpl=fetch}){
 return async request=>{
  const url=new URL(request.url),provider=url.pathname.split('/').filter(Boolean).at(-1);
  if(request.method==='OPTIONS')return request.headers.get('origin')===ORIGIN?new Response(null,{status:204,headers:cors}):json({error:'denied'},403);
  let attempt;
  try{
   if(request.method==='GET'&&['teams','slack'].includes(provider)){
    // Multiple copies of state or code are ambiguous and must never be exchanged.
    const state=url.searchParams.get('state'),code=url.searchParams.get('code');
    if(!/^[a-f0-9]{64}$/.test(state||'')||url.searchParams.getAll('state').length!==1)return back(null,provider,'invalid');
    attempt=await rpc('claim',{p_state:state,p_provider:provider,p_purpose:'connect'});
    if(!attempt)return back(null,provider,'expired');
    if(url.searchParams.has('error')||typeof code!=='string'||code.length<1||code.length>8192||url.searchParams.getAll('code').length!==1){await rpc('abort',{p_claim_id:attempt.claimId});return back(attempt.boardId,provider,'cancelled');}
    if(provider==='slack'){
     const {credential,label}=await exchangeSlack({config:attempt.config,code,fetchImpl});
     if(await rpc('complete',{p_claim_id:attempt.claimId,p_credential:credential,p_label:label})!==true)throw Error('Connection changed');
    }else{
     const credential=await exchangeTeams({config:attempt.config,code,verifier:attempt.verifier,fetchImpl});
     if(await rpc('complete',{p_claim_id:attempt.claimId,p_credential:JSON.stringify(credential),p_label:null})!==true)throw Error('Connection changed');
    }
    return back(attempt.boardId,provider,provider==='teams'?'choose-channel':'test-queued');
   }
   if(request.method==='POST'&&provider==='target'){
    if(request.headers.get('origin')!==ORIGIN)return json({error:'denied'},403);
    const body=await request.json();
    if(!/^[a-f0-9]{64}$/.test(body?.ticket||'')||!['list','select'].includes(body?.action))return json({error:'invalid'},400);
    attempt=await rpc('claim',{p_state:body.ticket,p_provider:'teams',p_purpose:body.action});
    if(!attempt)return json({error:'expired'},403);
    const result=await refreshTeams({config:attempt.config,credential:JSON.parse(attempt.credential),fetchImpl});
    if(result.outcome)throw Error('Reauthorization required');
    let label=null,items=[];
    if(attempt.purpose==='select'){
     if(!validTeamId(attempt.teamId)||!validChannelId(attempt.channelId))throw Error('Invalid target');
     label=await authorizedTarget(result.credential,attempt.teamId,attempt.channelId,fetchImpl);
    }else if(attempt.teamId){
     const teams=await listTeams(result.credential,fetchImpl);if(!teams.some(t=>t.id===attempt.teamId))throw Error('Team not available');
     items=await listChannels(result.credential,attempt.teamId,fetchImpl);
    }else items=await listTeams(result.credential,fetchImpl);
    if(await rpc('complete',{p_claim_id:attempt.claimId,p_credential:JSON.stringify(result.credential),p_label:label})!==true)throw Error('Connection changed');
    return json({contract:'apsyntra-board-channel-target-v1',items,selected:attempt.purpose==='select'});
   }
   return json({error:'not_found'},404);
  }catch{
   if(attempt?.claimId){try{await rpc('abort',{p_claim_id:attempt.claimId});}catch{}}
   return request.method==='GET'&&['teams','slack'].includes(provider)?back(attempt?.boardId,provider,'error'):json({error:'connection_unavailable'},409);
  }
 };
}
