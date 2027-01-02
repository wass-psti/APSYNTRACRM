/** Confidential OAuth clients. Never include provider credentials or response bodies in logs. */
export const APP='https://apsyntracrm.watchdog-521.workers.dev/APSYNTRACRM/';
export const CALLBACK='https://jtlusodorfnyzgyuewkz.supabase.co/functions/v1/apsyntra-board-channel-oauth/';
export const TEAMS_SCOPE='offline_access https://graph.microsoft.com/Team.ReadBasic.All https://graph.microsoft.com/Channel.ReadBasic.All https://graph.microsoft.com/ChannelMessage.Send';
const TOKEN='https://login.microsoftonline.com/organizations/oauth2/v2.0/token';
const GRAPH='https://graph.microsoft.com/v1.0';
const requiredScopes=['Team.ReadBasic.All','Channel.ReadBasic.All','ChannelMessage.Send'];
export const validTeamId=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
export const validChannelId=x=>typeof x==='string'&&x.length<=300&&/^19:[A-Za-z0-9_.-]+@thread\.[A-Za-z0-9_.-]+$/.test(x);
const safeText=x=>typeof x==='string'?x.replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,140):'';
export function validToken(v){return !!v&&typeof v.accessToken==='string'&&v.accessToken.length>=16&&v.accessToken.length<=20000&&typeof v.refreshToken==='string'&&v.refreshToken.length>=16&&v.refreshToken.length<=20000&&Number.isSafeInteger(v.expiresAt);}
async function parsed(res){try{return await res.json();}catch{return null;}}
function tokenBundle(data,old){
 const seconds=Number(data?.expires_in),v={accessToken:data?.access_token,refreshToken:data?.refresh_token||old?.refreshToken,expiresAt:Date.now()+Math.min(86400,Math.floor(seconds))*1000};
 if(!Number.isFinite(seconds)||seconds<60||!validToken(v)||!/^Bearer$/i.test(data?.token_type||''))throw Error('Invalid token response');
 if(typeof data.scope==='string'&&!requiredScopes.every(s=>data.scope.split(/\s+/).some(x=>x===s||x.endsWith('/'+s))))throw Error('Required scopes unavailable');
 return v;
}
const formPost=(fetchImpl,url,fields)=>fetchImpl(url,{method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),headers:{'Content-Type':'application/x-www-form-urlencoded',Accept:'application/json'},body:new URLSearchParams(fields)});
export async function exchangeTeams({config,code,verifier,fetchImpl=fetch}){
 const res=await formPost(fetchImpl,TOKEN,{client_id:config.clientId,client_secret:config.clientSecret,grant_type:'authorization_code',code,code_verifier:verifier,scope:TEAMS_SCOPE,redirect_uri:CALLBACK+'teams'});
 if(!res.ok){await res.body?.cancel().catch(()=>{});throw Error('Microsoft denied the authorization');}
 return tokenBundle(await parsed(res));
}
export async function exchangeSlack({config,code,fetchImpl=fetch}){
 const res=await formPost(fetchImpl,'https://slack.com/api/oauth.v2.access',{client_id:config.clientId,client_secret:config.clientSecret,code,redirect_uri:CALLBACK+'slack'});
 const data=await parsed(res),hook=data?.incoming_webhook;
 if(!res.ok||data?.ok!==true||typeof hook?.url!=='string'||!/^https:\/\/hooks\.slack\.com\/services\/[A-Z0-9]+\/[A-Z0-9]+\/[A-Za-z0-9_-]+$/.test(hook.url)||/[\r\n]/.test(hook.url))throw Error('Slack did not grant a destination');
 const label=[safeText(data?.team?.name),safeText(hook.channel)].filter(Boolean).join(' / ').slice(0,300)||'Authorized Slack channel';
 return {credential:hook.url,label};
}
/** Only a failed token refresh is retried. A message POST with an ambiguous response is never repeated. */
export async function refreshTeams({config,credential,fetchImpl=fetch,force=false}){
 if(!validToken(credential))return {outcome:'revoked'};
 if(!force&&credential.expiresAt>Date.now()+90000)return {credential,changed:false};
 try{
  const res=await formPost(fetchImpl,TOKEN,{client_id:config.clientId,client_secret:config.clientSecret,grant_type:'refresh_token',refresh_token:credential.refreshToken,scope:TEAMS_SCOPE});
  const data=await parsed(res);
  if(!res.ok){return {outcome:[429,500,502,503,504].includes(res.status)?'retry':'revoked'};}
  return {credential:tokenBundle(data,credential),changed:true};
 }catch{return {outcome:'retry'};}
}
async function graphCollection(path,credential,fetchImpl){
 const first=GRAPH+path,expected=new URL(first).pathname;let next=first,rows=[];
 for(let i=0;i<10&&next;i++){
  const url=new URL(next);
  if(url.origin!=='https://graph.microsoft.com'||url.pathname!==expected||url.username||url.password||url.hash)throw Error('Invalid Graph pagination');
  const r=await fetchImpl(url.href,{redirect:'error',signal:AbortSignal.timeout(8000),headers:{Authorization:'Bearer '+credential.accessToken,Accept:'application/json'}});
  if(!r.ok){await r.body?.cancel().catch(()=>{});throw Error('Team directory unavailable');}
  const data=await parsed(r);if(!Array.isArray(data?.value)||data.value.length>1000)throw Error('Invalid Graph collection');
  rows.push(...data.value);next=data['@odata.nextLink']||null;
 }
 if(next)throw Error('Team directory exceeds the current selection limit');
 return rows;
}
export async function listTeams(credential,fetchImpl=fetch){
 const rows=await graphCollection('/me/joinedTeams',credential,fetchImpl);
 return rows.filter(x=>validTeamId(x.id)&&x.isArchived!==true&&safeText(x.displayName)).map(x=>({id:x.id,label:safeText(x.displayName)}));
}
export async function listChannels(credential,teamId,fetchImpl=fetch){
 if(!validTeamId(teamId))throw Error('Invalid team');
 const rows=await graphCollection('/teams/'+encodeURIComponent(teamId)+'/channels',credential,fetchImpl);
 // Current connector selects standard, non-archived channels of a joined team.
 return rows.filter(x=>validChannelId(x.id)&&x.membershipType==='standard'&&x.isArchived!==true&&safeText(x.displayName)).map(x=>({id:x.id,label:safeText(x.displayName)}));
}
export async function authorizedTarget(credential,teamId,channelId,fetchImpl=fetch){
 const team=(await listTeams(credential,fetchImpl)).find(x=>x.id===teamId);if(!team)throw Error('Team not available');
 const channel=(await listChannels(credential,teamId,fetchImpl)).find(x=>x.id===channelId);if(!channel)throw Error('Channel not available');
 return team.label+' / '+channel.label;
}
export async function sendGraph({row,rpc,token,text,fetchImpl=fetch}){
 if(!validTeamId(row.teamId)||!validChannelId(row.channelId)||!validToken(row.credential)||typeof row.config?.clientId!=='string'||typeof row.config?.clientSecret!=='string')return 'failed';
 const send=async(credential)=>{
  const r=await fetchImpl(GRAPH+'/teams/'+encodeURIComponent(row.teamId)+'/channels/'+encodeURIComponent(row.channelId)+'/messages',
   {method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),headers:{Authorization:'Bearer '+credential.accessToken,'Content-Type':'application/json'},body:JSON.stringify({body:{contentType:'text',content:text}})});
  await r.body?.cancel().catch(()=>{});return r.status;
 };
 const rotate=async(force)=>{
  const refreshed=await refreshTeams({config:row.config,credential:row.credential,fetchImpl,force});
  if(refreshed.outcome)return refreshed;
  if(refreshed.changed){
   if(await rpc('rotate',{p_token:token,p_id:row.id,p_lease:row.lease,p_credential:refreshed.credential})!==true)return {outcome:'failed'};
   row={...row,credential:refreshed.credential};
  }
  return refreshed;
 };
 try{
  let current=await rotate(false);if(current.outcome)return current.outcome;
  let status=await send(current.credential);
  // Explicit 401 means Graph declined the message; retry once after refresh.
  if(status===401){current=await rotate(true);if(current.outcome)return current.outcome;status=await send(current.credential);}
  if(status===201)return 'submitted';if(status===429)return 'retry';
  if([401,403,404,410].includes(status))return 'revoked';
  return status>=500||status>=200&&status<300?'uncertain':'failed';
 }catch{return 'uncertain';}
}
