import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { chromium } from "playwright";

const apiUrl = new URL(process.env.API_URL || "");
assert.equal(apiUrl.protocol,"http:");
assert.ok(["127.0.0.1","localhost"].includes(apiUrl.hostname),"Disposable loopback stack required");
const apiKey=process.env.PUBLISHABLE_KEY || process.env.ANON_KEY;
assert.ok(apiKey);
const workspaceId="00000000-0000-4000-8000-000000000001";
const files=new Map([
  ["/platform-sync.js","frontend/platform-sync.js"],
  ["/auth/failure-classification.js","frontend/auth/failure-classification.js"],
  ["/chatroom-react-host.js","frontend/apps/Chatroom/ui/generated/chatroom-react-host.js"],
  ["/chatroom-react-host.css","frontend/apps/Chatroom/ui/generated/chatroom-react-host.css"],
]);
const html=readFileSync("index.html","utf8");
const csp=html.match(/<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"/i)?.[1];
assert.ok(csp);
// Only disposable origin is added; production CSP is unchanged.
const localCsp=csp.replace(/connect-src ([^;]+)/,(_,sources)=>"connect-src "+sources+" "+apiUrl.origin+" "+apiUrl.origin.replace(/^http:/,"ws:"));
const server=createServer((req,res)=>{
  const file=files.get(req.url);
  if(file){res.writeHead(200,{"Content-Type":file.endsWith(".css")?"text/css":"application/javascript"});res.end(readFileSync(file));return;}
  res.writeHead(200,{"Content-Type":"text/html","Content-Security-Policy":localCsp});
  res.end('<!doctype html><html><head><link rel="stylesheet" href="/chatroom-react-host.css"></head><body><div id="host"></div></body></html>');
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const origin="http://127.0.0.1:"+server.address().port;
const browsers=[];
async function signup(){
  const response=await fetch(apiUrl.origin+"/auth/v1/signup",{method:"POST",headers:{apikey:apiKey,"Content-Type":"application/json"},body:JSON.stringify({email:randomUUID()+"@example.test",password:"Disposable-"+randomUUID()+"!aA9"})});
  assert.ok(response.ok,"Disposable signup HTTP "+response.status);
  const session=await response.json();
  assert.ok(session.access_token && session.user?.id,"Genuine signed session required");
  return {userId:session.user.id,token:session.access_token};
}
async function browser(session,otherUser,openCalls=true){
  const instance=await chromium.launch({args:["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream","--autoplay-policy=document-user-activation-required"]});
  browsers.push(instance);
  const context=await instance.newContext({permissions:["microphone"],viewport:{width:1440,height:900}});
  const page=await context.newPage();
  await page.goto(origin);
  await page.evaluate(async ({base,key,session,workspaceId,otherUser})=>{
    const {PlatformSync}=await import("/platform-sync.js");
    const {mountChatroomReactHost}=await import("/chatroom-react-host.js");
    const headers={apikey:key,Authorization:"Bearer "+session.token,"Content-Type":"application/json"};
    async function signed(path,args){
      const response=await fetch(base+path,{method:args===undefined?"GET":"POST",headers,...(args===undefined?{}:{body:JSON.stringify(args)})});
      if(!response.ok){const error=await response.json().catch(()=>({}));throw Error(path+" HTTP "+response.status+" "+(error.code||""));}
      return response.json();
    }
    const auth={userId:session.userId,isSignedIn:true,token:async()=>session.token,getVerifiedUser:()=>signed("/auth/v1/user")};
    const api={rpc:(name,args)=>signed("/rest/v1/rpc/"+name,args),context:async()=>({user_id:(await auth.getVerifiedUser()).id,workspace_id:workspaceId})};
    const who=await auth.getVerifiedUser();
    if(who.id!==session.userId)throw Error("Signed identity mismatch");
    await api.rpc("chatroom_open_direct_v1",{p_workspace_id:workspaceId,p_other_user_id:otherUser});
    const peers=[],tracks=[],hints=[],sockets=[],ringContexts=[],tones=[];
    const NativeAudioContext=window.AudioContext;
    window.AudioContext=class extends NativeAudioContext{
      constructor(...args){super(...args);ringContexts.push(this);}
      createOscillator(){
        const oscillator=super.createOscillator();
        const start=oscillator.start.bind(oscillator);
        oscillator.start=(...args)=>{tones.push(this.state);return start(...args);};
        return oscillator;
      }
    };
    const NativePeer=window.RTCPeerConnection;
    window.RTCPeerConnection=class extends NativePeer{
      constructor(configuration){super({...configuration,iceServers:[]});peers.push(this);}
    };
    const capture=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia=async constraints=>{
      const stream=await capture(constraints);
      tracks.push(...stream.getTracks());
      return stream;
    };
    class LocalSocket extends WebSocket{constructor(url){super(url.replace(/^wss:/,"ws:"));sockets.push(this);}}
    const sync=new PlatformSync({auth,api,url:base.replace(/^http:/,"https:"),publishableKey:key,WebSocketImpl:LocalSocket,locks:null,storage:null,visible:()=>true,online:()=>true,onInvalidate:async()=>true});
    sync.start({userId:session.userId,workspaceId,boardIds:[]});
    const realtime={subscribePrivateTopic(topic,callback,scope){return sync.subscribePrivateTopic(topic,event=>{hints.push(event.kind);callback(event);},scope);}};
    const mount=mountChatroomReactHost(document.querySelector("#host"),{auth,api,userId:session.userId,workspaceId,realtime});
    window.qa={sync,peers,tracks,hints,sockets,mount,api,ringContexts,tones};
  },{base:apiUrl.origin,key:apiKey,session,workspaceId,otherUser});
  await page.waitForFunction(()=>window.qa.sync.chatroomJoin?.joined===true,null,{timeout:20000});
  await page.getByRole("button",{name:"Calls",exact:true}).first().waitFor();
  if(openCalls){
    await page.getByRole("button",{name:"Calls",exact:true}).first().click();
    await page.getByRole("button",{name:"Call Disposable caller",exact:true}).waitFor({timeout:20000});
  }
  return page;
}
const panel=page=>page.getByRole("region",{name:"Voice call controls"});
async function state(page,pattern){await panel(page).getByRole("status").filter({hasText:pattern}).waitFor({timeout:25000});}
async function openChat(page){
  await page.getByRole("button",{name:"Chats",exact:true}).first().click();
  await page.locator(".chatroom-conversation-row").first().click();
}
async function ringing(page){
  await page.waitForFunction(()=>window.qa.ringContexts.length>0);
  const evidence=await page.evaluate(()=>({
    states:window.qa.ringContexts.map(context=>context.state),
    tones:window.qa.tones
  }));
  assert.ok(evidence.tones.includes("running")||evidence.states.includes("suspended"),"Expected real ringtone or browser autoplay suspension");
  await state(page,/Incoming voice call|Calling/);
  return evidence;
}
async function stats(page){
  return page.evaluate(async()=>{
    const peer=window.qa.peers.at(-1);
    if(!peer)return null;
    const rows=[...(await peer.getStats()).values()];
    const inbound=rows.find(s=>s.type==="inbound-rtp"&&s.kind==="audio");
    const outbound=rows.find(s=>s.type==="outbound-rtp"&&s.kind==="audio");
    return {state:peer.connectionState,received:inbound?.packetsReceived??0,sent:outbound?.packetsSent??0,energy:inbound?.totalAudioEnergy??0};
  });
}
try{
  const a=await signup(),b=await signup();
  assert.notEqual(a.userId,b.userId);
  const pa=await browser(a,b.userId),pb=await browser(b,a.userId,false);
  const start=()=>pa.getByRole("button",{name:"Call Disposable caller",exact:true}).click();
  await start();await state(pb,"Incoming voice call");
  await pa.waitForFunction(()=>window.qa.tones.includes("running"));
  const ringEvidence=await ringing(pb);
  console.log("CP_CHATROOM_01G_RING_PASS",JSON.stringify(ringEvidence));
  await pb.getByRole("button",{name:"Decline call",exact:true}).click();
  await state(pa,"Call declined");
  for(const page of [pa,pb])await page.waitForFunction(()=>window.qa.ringContexts.every(context=>context.state==="closed"));
  await start();await state(pb,"Incoming voice call");
  await pa.getByRole("button",{name:"Cancel call",exact:true}).click();
  await state(pb,"Call cancelled");
  await openChat(pb);
  await pb.getByRole("button",{name:"Record voice message",exact:true}).click();
  await pb.getByRole("status").filter({hasText:/Recording /}).waitFor();
  await pb.getByRole("button",{name:"Calls",exact:true}).first().click();
  await pb.waitForFunction(()=>window.qa.tracks.length===1&&window.qa.tracks.every(track=>track.readyState==="ended"));
  await pb.getByRole("button",{name:"Call Disposable caller",exact:true}).waitFor();
  await pb.waitForFunction(()=>!document.querySelector('[aria-label="Call Disposable caller"]').disabled);
  await openChat(pb);
  await pb.getByRole("button",{name:"Record voice message",exact:true}).click();
  await pb.getByRole("status").filter({hasText:/Recording /}).waitFor();
  await start();await state(pb,"Incoming voice call");
  const accept=pb.getByRole("button",{name:"Accept call",exact:true});
  assert.equal(await accept.isDisabled(),true);
  await pb.getByRole("button",{name:"Cancel recording",exact:true}).click();
  await pb.waitForFunction(()=>window.qa.tracks.every(track=>track.readyState==="ended"));
  await accept.click();
  console.log("CP_CHATROOM_01G_MICROPHONE_COORDINATION_PASS");
  await Promise.all([state(pa,"Connected"),state(pb,"Connected")]);
  const durationText=async page=>panel(page).getByRole("status").innerText();
  const parseDuration=text=>{
    const match=text.match(/Connected · (\d{2}):(\d{2}):(\d{2})/);
    assert.ok(match,text);
    return Number(match[1])*3600+Number(match[2])*60+Number(match[3]);
  };
  const initialDuration=await Promise.all([pa,pb].map(async page=>parseDuration(await durationText(page))));
  for(const [i,page] of [pa,pb].entries()){
    await page.waitForFunction(initial=>{
      const text=document.querySelector('[aria-label="Voice call controls"] [role="status"]')?.textContent||"";
      const match=text.match(/Connected · (\d{2}):(\d{2}):(\d{2})/);
      return match&&Number(match[1])*3600+Number(match[2])*60+Number(match[3])>=initial+2;
    },initialDuration[i],{timeout:10000});
  }
  const readActive=page=>page.evaluate(async workspaceId=>(await window.qa.api.rpc("chatroom_call_active_v1",{p_workspace_id:workspaceId})).call,workspaceId);
  const liveDuration=await Promise.all([pa,pb].map(async page=>parseDuration(await durationText(page))));
  const liveCalls=await Promise.all([pa,pb].map(readActive));
  assert.ok(liveCalls.every(call=>call?.status==="connected"&&call.connectedAt));
  assert.equal(liveCalls[0].id,liveCalls[1].id);
  assert.equal(liveCalls[0].connectedAt,liveCalls[1].connectedAt);
  assert.ok(liveCalls.every((call,i)=>Math.abs(call.durationSeconds-liveDuration[i])<=2),"Live duration disagrees with signed database");
  console.log("CP_CHATROOM_01G_DURATION_PASS",JSON.stringify(liveDuration));
  const before=await Promise.all([stats(pa),stats(pb)]);
  let after;
  const deadline=Date.now()+10000;
  do{await new Promise(resolve=>setTimeout(resolve,250));after=await Promise.all([stats(pa),stats(pb)]);}
  while(!after.every((s,i)=>s&&s.received>before[i].received+10&&s.sent>before[i].sent+10&&s.energy>before[i].energy)&&Date.now()<deadline);
  assert.ok(after.every((s,i)=>s.state==="connected"&&s.received>before[i].received+10&&s.sent>before[i].sent+10&&s.energy>before[i].energy),"Bidirectional decoded audio did not advance");
  await pa.getByRole("button",{name:"Mute microphone",exact:true}).click();
  assert.equal(await pa.evaluate(()=>window.qa.tracks.at(-1).enabled),false);
  await pa.getByRole("button",{name:"Unmute microphone",exact:true}).click();
  assert.equal(await pa.evaluate(()=>window.qa.tracks.at(-1).enabled),true);
  // Verify ordinary signed messaging during an established call.
  await openChat(pa);
  assert.equal(await pa.getByRole("button",{name:"Record voice message",exact:true}).isDisabled(),true);
  await pa.getByRole("textbox",{name:"Message text"}).fill("Disposable concurrent voice-call message");
  await pa.getByRole("button",{name:"Send message",exact:true}).click();
  await pa.getByText("Disposable concurrent voice-call message",{exact:true}).waitFor();
  await pa.getByRole("button",{name:"End call",exact:true}).click();
  await Promise.all([state(pa,"Call ended"),state(pb,"Call ended")]);
  const terminal=await Promise.all([pa,pb].map(page=>page.evaluate(async ({workspaceId,callId})=>(await window.qa.api.rpc("chatroom_call_get_v1",{p_workspace_id:workspaceId,p_call_id:callId})).call,{workspaceId,callId:liveCalls[0].id})));
  assert.deepEqual(terminal[0],terminal[1]);
  assert.ok(terminal[0].status==="ended"&&terminal[0].endedAt&&terminal[0].durationSeconds>=Math.min(...liveDuration));
  assert.deepEqual(await Promise.all([pa,pb].map(readActive)),[null,null]);
  console.log("CP_CHATROOM_01G_DURATION_RECONCILIATION_PASS",JSON.stringify({live:liveDuration,terminal:terminal[0].durationSeconds,active:[null,null]}));
  for(const page of [pa,pb]){
    const evidence=await page.evaluate(()=>({hints:window.qa.hints,tracks:window.qa.tracks.map(t=>t.readyState),peers:window.qa.peers.map(p=>p.connectionState),sockets:window.qa.sockets.length}));
    assert.ok(evidence.hints.includes("call-state")&&evidence.hints.includes("call-signal"));
    assert.ok(evidence.tracks.length>=1&&evidence.tracks.every(s=>s==="ended"));
    assert.ok(evidence.peers.every(s=>s==="closed"));
    assert.equal(evidence.sockets,1);
    console.log("CP_CHATROOM_01G_SIGNED_ENDPOINT_PASS",JSON.stringify(evidence));
  }
  await pa.getByRole("button",{name:"Calls",exact:true}).first().click();
  await start();await state(pb,"Incoming voice call");
  await pb.getByRole("button",{name:"Accept call",exact:true}).click();
  await Promise.all([state(pa,"Connected"),state(pb,"Connected")]);
  await pa.evaluate(()=>{window.qa.disposedAudio=document.querySelector('[aria-label="Remote call audio"]');window.qa.mount.dispose();});
  await pa.waitForFunction(()=>window.qa.tracks.every(track=>track.readyState==="ended")&&window.qa.peers.every(peer=>peer.connectionState==="closed")&&window.qa.ringContexts.every(context=>context.state==="closed")&&window.qa.disposedAudio?.srcObject===null&&document.querySelector("#host").childElementCount===0);
  await pb.getByRole("button",{name:"End call",exact:true}).click();
  await pb.waitForFunction(()=>window.qa.tracks.every(track=>track.readyState==="ended")&&window.qa.peers.every(peer=>peer.connectionState==="closed"));
  console.log("CP_CHATROOM_01G_SESSION_DISPOSAL_PASS");
  console.log("CP_CHATROOM_01G_SIGNED_AUDIO_PASS",JSON.stringify(after));
  console.log("CP_CHATROOM_01G_SIGNED_UI_PASS decline cancel accept mute unmute messaging end");
}finally{
  await Promise.allSettled(browsers.map(b=>b.close()));
  await new Promise(resolve=>server.close(resolve));
}
