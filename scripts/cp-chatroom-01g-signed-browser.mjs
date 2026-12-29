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
const config=readFileSync("frontend/config.js","utf8");
const productionUrl=config.match(/SUPABASE_URL\s*=\s*['"]([^'"]+)['"]/)?.[1];
const productionKey=config.match(/SUPABASE_PUBLISHABLE_KEY\s*=\s*['"]([^'"]+)['"]/)?.[1];
assert.ok(productionUrl&&productionKey);
const originalBundle=readFileSync(files.get("/chatroom-react-host.js"),"utf8");
assert.ok(originalBundle.includes(productionUrl)&&originalBundle.includes(productionKey));
const disposableBundle=originalBundle.replaceAll(productionUrl,apiUrl.origin).replaceAll(productionKey,apiKey);
const baselineBundle=process.env.CP_CHATROOM_REACTION_BASELINE
  ? readFileSync(process.env.CP_CHATROOM_REACTION_BASELINE,"utf8").replaceAll(productionUrl,apiUrl.origin).replaceAll(productionKey,apiKey)
  : null;
const baselineCss=process.env.CP_CHATROOM_REACTION_BASELINE_CSS
  ? readFileSync(process.env.CP_CHATROOM_REACTION_BASELINE_CSS,"utf8")
  : null;
if(baselineBundle)assert.ok(baselineCss&&!baselineBundle.includes(productionUrl)&&!baselineBundle.includes(productionKey));
assert.ok(!disposableBundle.includes(productionUrl)&&!disposableBundle.includes(productionKey));
const csp=html.match(/<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"/i)?.[1];
assert.ok(csp);
// Only disposable origin is added; production CSP is unchanged.
const localCsp=csp.replace(/connect-src ([^;]+)/,(_,sources)=>"connect-src "+sources+" "+apiUrl.origin+" "+apiUrl.origin.replace(/^http:/,"ws:"));
const server=createServer((req,res)=>{
  if(req.url==="/chatroom-reaction-baseline.js"&&baselineBundle){
    res.writeHead(200,{"Content-Type":"application/javascript"});res.end(baselineBundle);return;
  }
  if(req.url==="/chatroom-reaction-baseline.css"&&baselineCss){
    res.writeHead(200,{"Content-Type":"text/css"});res.end(baselineCss);return;
  }
  const file=files.get(req.url);
  if(file){res.writeHead(200,{"Content-Type":file.endsWith(".css")?"text/css":"application/javascript"});res.end(req.url==="/chatroom-react-host.js"?disposableBundle:readFileSync(file));return;}
  res.writeHead(200,{"Content-Type":"text/html","Content-Security-Policy":localCsp});
  const sheet=req.url==="/?variant=baseline"&&baselineCss?"/chatroom-reaction-baseline.css":"/chatroom-react-host.css";
  res.end('<!doctype html><html><head><link rel="stylesheet" href="'+sheet+'"></head><body><div id="host"></div></body></html>');
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const origin="http://127.0.0.1:"+server.address().port;
const browsers=[];
async function signup(){
  const email=randomUUID()+"@example.test",password="Disposable-"+randomUUID()+"!aA9";
  const response=await fetch(apiUrl.origin+"/auth/v1/signup",{method:"POST",headers:{apikey:apiKey,"Content-Type":"application/json"},body:JSON.stringify({email,password})});
  assert.ok(response.ok,"Disposable signup HTTP "+response.status);
  const session=await response.json();
  assert.ok(session.access_token && session.user?.id,"Genuine signed session required");
  return {userId:session.user.id,token:session.access_token,email,password};
}
async function anotherSession(account){
  const response=await fetch(apiUrl.origin+"/auth/v1/token?grant_type=password",{method:"POST",headers:{apikey:apiKey,"Content-Type":"application/json"},body:JSON.stringify({email:account.email,password:account.password})});
  assert.ok(response.ok,"Disposable second sign-in failed");
  const session=await response.json();
  assert.equal(session.user?.id,account.userId);
  assert.ok(session.access_token && session.access_token!==account.token);
  return {userId:account.userId,token:session.access_token};
}
async function browser(session,otherUser,{variant="candidate",width=1440}={}){
  const instance=await chromium.launch({args:["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream","--autoplay-policy=document-user-activation-required"]});
  browsers.push(instance);
  const context=await instance.newContext({permissions:["microphone"],hasTouch:true,viewport:{width,height:width===390?844:900}});
  const page=await context.newPage();
  await page.route("**/*",route=>{const url=new URL(route.request().url());return [origin,apiUrl.origin].includes(url.origin)?route.continue():route.abort();});
  await page.goto(variant==="baseline"?origin+"/?variant=baseline":origin);
  await page.evaluate(async ({base,key,session,workspaceId,otherUser,variant})=>{
    const {PlatformSync}=await import("/platform-sync.js");
    const {mountChatroomReactHost}=await import(variant==="baseline"?"/chatroom-reaction-baseline.js":"/chatroom-react-host.js");
    const headers={apikey:key,Authorization:"Bearer "+session.token,"Content-Type":"application/json"};
    async function signed(path,args){
      const response=await fetch(base+path,{method:args===undefined?"GET":"POST",headers,...(args===undefined?{}:{body:JSON.stringify(args)})});
      if(!response.ok){const error=await response.json().catch(()=>({}));throw Error(path+" HTTP "+response.status+" "+(error.code||""));}
      return response.json();
    }
    const auth={userId:session.userId,isSignedIn:true,token:async()=>session.token,getVerifiedUser:()=>signed("/auth/v1/user")};
    const rpcNames=[];
    let activeRpc=0;
    // Only the explicit performance scenario configures this disposable transport.
    const reactionTransport={delayMs:0,fault:null,attempts:0,sent:0,confirmed:0};
    const api={rpc:async(name,args)=>{
      rpcNames.push(name);
      activeRpc++;
      try{
        if(name!=="chatroom_set_reaction_v1")return await signed("/rest/v1/rpc/"+name,args);
        const control=reactionTransport, delay=control.delayMs, fault=control.fault;
        control.attempts++;
        if(delay)await new Promise(resolve=>setTimeout(resolve,delay));
        if(fault==="reject")throw Error("Simulated disconnected request");
        control.sent++;
        const receipt=await signed("/rest/v1/rpc/"+name,args);
        control.confirmed++;
        if(fault==="lost")throw Error("Simulated lost response");
        return receipt;
      }
      finally{activeRpc--;}
    },context:async()=>({user_id:(await auth.getVerifiedUser()).id,workspace_id:workspaceId})};
    const who=await auth.getVerifiedUser();
    if(who.id!==session.userId)throw Error("Signed identity mismatch");
    await api.rpc("chatroom_open_direct_v1",{p_workspace_id:workspaceId,p_other_user_id:otherUser});
    const peers=[],tracks=[],hints=[],sockets=[];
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
    window.qa={sync,peers,tracks,hints,sockets,mount,api,rpcNames,reactionTransport,get activeRpc(){return activeRpc;}};
  },{base:apiUrl.origin,key:apiKey,session:{userId:session.userId,token:session.token},workspaceId,otherUser,variant});
  await page.waitForFunction(()=>window.qa.sync.chatroomJoin?.joined===true,null,{timeout:20000});
  return page;
}
async function openChat(page){
  await page.getByRole("button",{name:"Chats",exact:true}).first().click();
  await page.locator(".chatroom-conversation-row").first().click();
  await page.getByRole("button",{name:"Record voice message",exact:true}).waitFor();
}
async function noCalls(page){
  assert.equal(await page.getByRole("button",{name:"Calls",exact:true}).count(),0);
  assert.equal(await page.getByRole("button",{name:"Start voice call",exact:true}).count(),0);
  assert.equal(await page.locator(".chatroom-call-panel").count(),0);
  const evidence=await page.evaluate(()=>({peers:window.qa.peers.length,callingRPCs:window.qa.rpcNames.filter(n=>n.startsWith("chatroom_call_"))}));
  assert.deepEqual(evidence,{peers:0,callingRPCs:[]});
}
async function waitForReplyFixtureQuiet(page){
  // The real backend sends existing delivered/read receipt invalidations after
  // the message first appears. Observe pending RPCs and Realtime hints until
  // settled, without disabling the real subscription or suppressing any read.
  await page.evaluate(()=>{window.replyFixtureQuiet={signature:"",since:performance.now()};});
  await page.waitForFunction(()=>{
    const q=window.qa,state=window.replyFixtureQuiet;
    const signature=q.rpcNames.length+":"+q.hints.length;
    if(q.activeRpc||signature!==state.signature){
      state.signature=signature;
      state.since=performance.now();
    }
    return !q.activeRpc&&performance.now()-state.since>=500;
  },null,{timeout:10000});
}
async function verifyQuotedReplies(){
  const a=await signup(),b=await signup(),c=await signup();
  const pa=await browser(a,b.userId),pb=await browser(b,a.userId);
  await Promise.all([openChat(pa),openChat(pb)]);
  const rpc=(page,name,args)=>page.evaluate(({name,args})=>window.qa.api.rpc(name,args),{name,args});
  const direct=await rpc(pa,"chatroom_open_direct_v1",{p_workspace_id:workspaceId,p_other_user_id:b.userId});
  const scope={p_workspace_id:workspaceId,p_conversation_id:direct.id};
  const row=(page,id)=>page.locator("#chatroom-message-"+id);
  const input=pb.getByRole("textbox",{name:"Message text"});
  const source=(await rpc(pa,"chatroom_send_message_v1",{...scope,p_client_message_id:randomUUID(),p_body:"Original quoted source"})).message;
  assert.equal(source.reply,null,"Activated capability on ordinary history");
  await row(pb,source.id).getByRole("button",{name:"Reply to message",exact:true}).waitFor({timeout:20000});
  await row(pa,source.id).locator(".chatroom-read-receipt").getByText("Read",{exact:true}).waitFor({timeout:20000});
  await waitForReplyFixtureQuiet(pb);
  const before=await pb.evaluate(()=>window.qa.rpcNames.filter(n=>n.startsWith("chatroom_send_")||n==="chatroom_list_messages_v1"));
  await row(pb,source.id).getByRole("button",{name:"Reply to message",exact:true}).click();
  const draft=pb.getByRole("group",{name:"Reply draft"});
  await draft.getByText("Original quoted source",{exact:true}).waitFor();
  await input.fill("Draft remains");
  await draft.getByRole("button",{name:"Cancel reply"}).click();
  assert.equal(await input.inputValue(),"Draft remains");
  await waitForReplyFixtureQuiet(pb);
  assert.deepEqual(await pb.evaluate(()=>window.qa.rpcNames.filter(n=>n.startsWith("chatroom_send_")||n==="chatroom_list_messages_v1")),before);
  await input.fill("");
  await row(pb,source.id).getByRole("button",{name:"Reply to message",exact:true}).click();
  // Measure physical keystroke to the second animation frame in populated signed threads.
  async function measureTyping(page,field,body){
    await field.evaluate(element=>{
      window.replyInputSamples=[];
      element.addEventListener("input",()=>{
        const start=performance.now();
        requestAnimationFrame(()=>requestAnimationFrame(()=>window.replyInputSamples.push(performance.now()-start)));
      },{signal:(window.replyInputController=new AbortController()).signal});
    });
    await field.pressSequentially(body,{delay:15});
    await page.waitForFunction(n=>window.replyInputSamples.length>=n,body.length);
    const samples=await page.evaluate(()=>{window.replyInputController.abort();return window.replyInputSamples.sort((a,b)=>a-b);});
    const p95=samples[Math.ceil(samples.length*.95)-1];
    assert.ok(p95<100,"Quoted reply physical-input p95 "+p95);
    return p95;
  }
  await pb.evaluate(()=>document.documentElement.setAttribute("data-aps-monday-theme","light"));
  const p95Desktop=await measureTyping(pb,input,"Reply typing desktop test");
  const sendsBefore=await pb.evaluate(()=>window.qa.rpcNames.filter(n=>n==="chatroom_send_message_v3").length);
  await pb.getByRole("button",{name:"Send message",exact:true}).click();
  const receive=pa.locator(".chatroom-message-row").filter({has:pa.getByText("Reply typing desktop test",{exact:true})});
  await receive.waitFor({timeout:20000});
  await receive.getByRole("button",{name:"Go to original message"}).getByText("Original quoted source",{exact:true}).waitFor();
  assert.equal(await pb.evaluate(()=>window.qa.rpcNames.filter(n=>n==="chatroom_send_message_v3").length),sendsBefore+1);
  const history=await rpc(pa,"chatroom_list_messages_v1",scope);
  const saved=history.messages.find(m=>m.body==="Reply typing desktop test");
  assert.equal(saved.reply.messageId,source.id);
  assert.equal(saved.reply.body,source.body);
  // Same stored quote survives a genuine second sign-in.
  const pb2=await browser(await anotherSession(b),a.userId);
  await openChat(pb2);
  await row(pb2,saved.id).getByRole("button",{name:"Go to original message"}).getByText(source.body,{exact:true}).waitFor();
  await row(pb2,saved.id).getByRole("button",{name:"Go to original message"}).click();
  await pb2.waitForFunction(id=>document.activeElement?.id==="chatroom-message-"+id,source.id);
  // Reply in a narrow mobile/dark layout without changing the existing composer or media.
  await pb2.setViewportSize({width:390,height:844});
  await pb2.evaluate(()=>document.documentElement.setAttribute("data-aps-monday-theme","dark"));
  const mobileInput=pb2.getByRole("textbox",{name:"Message text"});
  await row(pb2,source.id).getByRole("button",{name:"Reply to message",exact:true}).tap();
  const p95Mobile=await measureTyping(pb2,mobileInput,"Reply typing mobile test");
  assert.equal(await pb2.locator("[data-chatroom-root]").evaluate(el=>el.scrollWidth-el.clientWidth),0);
  await pb2.getByRole("button",{name:"Send message",exact:true}).click();
  await pa.locator(".chatroom-message-row").getByText("Reply typing mobile test",{exact:true}).waitFor();
  // A reply may carry the existing private media upload, with byte-identical download.
  await row(pb2,source.id).getByRole("button",{name:"Reply to message",exact:true}).tap();
  await mobileInput.fill("Quoted file reply");
  const bytes=Buffer.from("exact disposable quoted attachment bytes");
  await pb2.locator('input[aria-label="Choose attachment file"]').setInputFiles({name:"quoted.txt",mimeType:"text/plain",buffer:bytes});
  const mediaSendsBefore=await pb2.evaluate(()=>window.qa.rpcNames.filter(n=>n==="chatroom_send_media_v3").length);
  await pb2.getByRole("button",{name:"Send message",exact:true}).click();
  const fileRow=pa.locator(".chatroom-message-row").filter({has:pa.getByText("Quoted file reply",{exact:true})});
  await fileRow.getByRole("button",{name:"Load attachment",exact:true}).click();
  const download=pa.waitForEvent("download");
  await fileRow.getByRole("link",{name:"Download",exact:true}).click();
  assert.deepEqual(readFileSync(await (await download).path()),bytes);
  assert.equal(await pb2.evaluate(()=>window.qa.rpcNames.filter(n=>n==="chatroom_send_media_v3").length),mediaSendsBefore+1);
  await fileRow.getByRole("button",{name:"Go to original message"}).getByText(source.body,{exact:true}).waitFor();
  // Genuine signed cross-conversation and nonparticipant requests remain denied.
  const other=await rpc(pa,"chatroom_open_direct_v1",{p_workspace_id:workspaceId,p_other_user_id:c.userId});
  const otherScope={...scope,p_conversation_id:other.id};
  await assert.rejects(rpc(pa,"chatroom_send_message_v3",{...otherScope,p_client_message_id:randomUUID(),p_body:"Cross-thread attempt",p_mentions:[],p_reply_to_message_id:source.id}),/HTTP 400 22023/);
  assert.equal((await rpc(pa,"chatroom_list_messages_v1",otherScope)).messages.length,0);
  const denied=await fetch(apiUrl.origin+"/rest/v1/rpc/chatroom_send_message_v3",{method:"POST",headers:{apikey:apiKey,Authorization:"Bearer "+c.token,"Content-Type":"application/json"},body:JSON.stringify({...scope,p_client_message_id:randomUUID(),p_body:"Nonparticipant",p_mentions:[],p_reply_to_message_id:source.id})});
  assert.ok(!denied.ok);
  assert.equal((await denied.json()).code,"42501");
  // Create enough actual signed messages for the source to leave the default 50-row window.
  await pa.evaluate(async ({scope})=>{
    for(let i=0;i<51;i++)await window.qa.api.rpc("chatroom_send_message_v1",{...scope,p_client_message_id:crypto.randomUUID(),p_body:"Later reply fixture "+i});
  },{scope});
  const latest=(await rpc(pa,"chatroom_send_message_v3",{...scope,p_client_message_id:randomUUID(),p_body:"Reply to older source",p_mentions:[],p_reply_to_message_id:source.id})).message;
  const pb3=await browser(await anotherSession(b),a.userId);
  await openChat(pb3);
  await row(pb3,latest.id).getByRole("button",{name:"Go to original message"}).waitFor();
  assert.equal(await row(pb3,source.id).count(),0);
  await row(pa,latest.id).locator(".chatroom-read-receipt").getByText("Read",{exact:true}).waitFor({timeout:20000});
  await waitForReplyFixtureQuiet(pb3);
  const historyReads=await pb3.evaluate(()=>window.qa.rpcNames.filter(n=>n==="chatroom_list_messages_v1").length);
  await row(pb3,latest.id).getByRole("button",{name:"Go to original message"}).click();
  await pb3.waitForFunction(id=>document.activeElement?.id==="chatroom-message-"+id,source.id);
  await waitForReplyFixtureQuiet(pb3);
  assert.equal(await pb3.evaluate(()=>window.qa.rpcNames.filter(n=>n==="chatroom_list_messages_v1").length),historyReads+2);
  // Author edits then deletes the source; the reply itself stays byte-for-byte unchanged.
  await rpc(pa,"chatroom_edit_message_v1",{...scope,p_message_id:source.id,p_expected_revision:0,p_body:"Edited quoted source"});
  await row(pb3,latest.id).getByRole("button",{name:"Go to original message"}).getByText("Edited quoted source",{exact:true}).waitFor({timeout:20000});
  await rpc(pa,"chatroom_delete_message_v1",{...scope,p_message_id:source.id,p_expected_revision:1});
  await row(pb3,latest.id).getByRole("button",{name:"Go to original message"}).getByText("Original message deleted",{exact:true}).waitFor({timeout:20000});
  assert.equal(await row(pb3,latest.id).getByText("Reply to older source",{exact:true}).count(),1);
  assert.equal(await row(pb3,latest.id).getByText("Edited quoted source",{exact:true}).count(),0);
  // Opposite themes at the two physical viewport sizes.
  await pa.evaluate(()=>document.documentElement.setAttribute("data-aps-monday-theme","dark"));
  await pb2.evaluate(()=>document.documentElement.setAttribute("data-aps-monday-theme","light"));
  assert.equal(await pa.locator("[data-chatroom-root]").evaluate(el=>el.scrollWidth-el.clientWidth),0);
  assert.equal(await pb2.locator("[data-chatroom-root]").evaluate(el=>el.scrollWidth-el.clientWidth),0);
  await Promise.all([noCalls(pa),noCalls(pb2)]);
  console.log("CP_CHATROOM_MESSENGER_REPLIES_SIGNED_PASS",JSON.stringify({p95Desktop,p95Mobile,exactBytes:bytes.length,historyReadsForOlderJump:2}));
}
async function verifyReactions(){
  const a=await signup(),b=await signup(),c=await signup();
  const pa=await browser(a,b.userId),pb=await browser(b,a.userId);
  await Promise.all([openChat(pa),openChat(pb)]);
  const rpc=(page,name,args)=>page.evaluate(({name,args})=>window.qa.api.rpc(name,args),{name,args});
  const direct=await rpc(pa,"chatroom_open_direct_v1",{p_workspace_id:workspaceId,p_other_user_id:b.userId});
  const scope={p_workspace_id:workspaceId,p_conversation_id:direct.id};
  const row=(page,id)=>page.locator("#chatroom-message-"+id);
  const source=(await rpc(pa,"chatroom_send_message_v1",{...scope,p_client_message_id:randomUUID(),p_body:"Reaction fixture"})).message;
  await row(pb,source.id).getByRole("button",{name:"React to message"}).waitFor();
  await row(pa,source.id).locator(".chatroom-read-receipt").getByText("Read",{exact:true}).waitFor();
  await pb.setViewportSize({width:390,height:844});
  await pb.evaluate(()=>document.documentElement.setAttribute("data-aps-monday-theme","dark"));
  await Promise.all([waitForReplyFixtureQuiet(pa),waitForReplyFixtureQuiet(pb)]);
  const counts=page=>page.evaluate(()=>window.qa.rpcNames.length);
  const since=(page,start)=>page.evaluate(start=>window.qa.rpcNames.slice(start),start);
  const badge=(page,n)=>row(page,source.id).getByRole("button",{name:"View "+n+" message reactions"});
  async function change(sender,receiver,kind,total,removing=false){
    const emoji={Love:"❤️",Laugh:"😆",Like:"👍",Wow:"😮"}[kind];
    const start=await Promise.all([counts(sender),counts(receiver)]);
    await row(sender,source.id).getByRole("button",{name:"React to message"}).click();
    await row(sender,source.id).getByRole("button",{name:kind,exact:true}).click();
    if(total){
      await Promise.all([badge(sender,total).waitFor(),badge(receiver,total).waitFor()]);
      for(const page of [sender,receiver]) await page.waitForFunction(({id,emoji,removing})=>Boolean(document.querySelector("#chatroom-message-"+id+" .chatroom-reaction-badge")?.textContent?.includes(emoji))!==removing,{id:source.id,emoji,removing});
    }else{
      await Promise.all([row(sender,source.id).locator(".chatroom-reaction-badge").waitFor({state:"hidden"}),row(receiver,source.id).locator(".chatroom-reaction-badge").waitFor({state:"hidden"})]);
    }
    // Wait for the private hint and its coalesced signed refresh to settle.
    await Promise.all([waitForReplyFixtureQuiet(sender),waitForReplyFixtureQuiet(receiver)]);
    const senderCalls=await since(sender,start[0]),receiverCalls=await since(receiver,start[1]);
    assert.equal(senderCalls.filter(n=>n==="chatroom_set_reaction_v1").length,1);
    assert.equal(receiverCalls.filter(n=>n==="chatroom_set_reaction_v1").length,0);
    for(const calls of [senderCalls,receiverCalls]){
      assert.ok(calls.every(n=>["chatroom_set_reaction_v1","chatroom_read_reactions_v1"].includes(n)),JSON.stringify(calls));
      assert.ok(calls.filter(n=>n==="chatroom_read_reactions_v1").length<=1,JSON.stringify(calls));
    }
    assert.equal(receiverCalls.filter(n=>n==="chatroom_read_reactions_v1").length,1,"one signed batched receiver projection");
  }
  await change(pb,pa,"Love",1);
  await change(pb,pa,"Laugh",1);
  await badge(pa,1).click();
  await row(pa,source.id).getByRole("group",{name:"People who reacted"}).waitFor();
  await badge(pa,1).click();
  await change(pa,pb,"Like",2);
  await change(pb,pa,"Laugh",1,true);
  await change(pa,pb,"Like",0,true);
  const state=await rpc(pa,"chatroom_read_reactions_v1",{...scope,p_sequences:[source.sequence]});
  assert.deepEqual(state.items[0].reactionState,{version:5,entries:[]});
  await change(pb,pa,"Wow",1);
  const signedAgain=await anotherSession(b);
  const second=await browser(signedAgain,a.userId);
  await openChat(second);
  await badge(second,1).waitFor();
  await row(second,source.id).getByRole("button",{name:"React to message"}).click();
  assert.equal(await row(second,source.id).getByRole("button",{name:"Wow",exact:true}).getAttribute("aria-pressed"),"true");
  const forbidden=await fetch(apiUrl.origin+"/rest/v1/rpc/chatroom_set_reaction_v1",{method:"POST",headers:{apikey:apiKey,Authorization:"Bearer "+c.token,"Content-Type":"application/json"},body:JSON.stringify({...scope,p_message_id:source.id,p_reaction:"like",p_expected_reaction:null})});
  assert.ok(!forbidden.ok);
  assert.equal((await forbidden.json()).code,"42501");
  // A real new message still executes normal receipt delivery after reaction-only changes.
  const later=(await rpc(pa,"chatroom_send_message_v3",{...scope,p_client_message_id:randomUUID(),p_body:"Quoted reaction reply",p_mentions:[],p_reply_to_message_id:source.id})).message;
  await row(pb,later.id).getByRole("button",{name:"Go to original message"}).waitFor();
  await row(pa,later.id).locator(".chatroom-read-receipt").getByText("Read",{exact:true}).waitFor();
  // React to a real private media message without changing the file bytes.
  const bytes=Buffer.from("exact disposable reaction attachment bytes");
  await pb.getByRole("textbox",{name:"Message text"}).fill("Reaction file fixture");
  await pb.locator('input[aria-label="Choose attachment file"]').setInputFiles({name:"reaction.txt",mimeType:"text/plain",buffer:bytes});
  await pb.getByRole("button",{name:"Send message",exact:true}).click();
  const fileRow=pa.locator(".chatroom-message-row").filter({has:pa.getByText("Reaction file fixture",{exact:true})});
  await fileRow.getByRole("button",{name:"React to message"}).click();
  await fileRow.getByRole("button",{name:"Love",exact:true}).click();
  await fileRow.getByRole("button",{name:"View 1 message reactions"}).waitFor();
  await fileRow.getByRole("button",{name:"Load attachment",exact:true}).click();
  const download=pa.waitForEvent("download");
  await fileRow.getByRole("link",{name:"Download",exact:true}).click();
  assert.deepEqual(readFileSync(await (await download).path()),bytes);
  await pa.evaluate(()=>document.documentElement.setAttribute("data-aps-monday-theme","dark"));
  await pb.evaluate(()=>document.documentElement.setAttribute("data-aps-monday-theme","light"));
  for(const page of [pa,pb]){
    await row(page,source.id).getByRole("button",{name:"React to message"}).click();
    assert.equal(await page.locator("[data-chatroom-root]").evaluate(el=>el.scrollWidth-el.clientWidth),0);
    if(page===pb)assert.ok(await row(pb,source.id).getByRole("button",{name:"Love",exact:true}).evaluate(el=>el.getBoundingClientRect().height)>=44);
    await row(page,source.id).getByRole("button",{name:"React to message"}).click();
  }
  // Genuine realtime events while the mobile composer is receiving physical input.
  await Promise.all([waitForReplyFixtureQuiet(pa),waitForReplyFixtureQuiet(pb)]);
  const burstStart=await counts(pb);
  const composer=pb.getByRole("textbox",{name:"Message text"});
  await composer.evaluate(element=>{
    window.reactionSamples=[];
    element.addEventListener("input",()=>{
      const start=performance.now();
      requestAnimationFrame(()=>requestAnimationFrame(()=>window.reactionSamples.push(performance.now()-start)));
    },{signal:(window.reactionSampleController=new AbortController()).signal});
  });
  const draft="Typing during reactions";
  await Promise.all([
    composer.pressSequentially(draft,{delay:25}),
    rpc(pa,"chatroom_set_reaction_v1",{...scope,p_message_id:source.id,p_reaction:"sad",p_expected_reaction:null}),
    rpc(pa,"chatroom_set_reaction_v1",{...scope,p_message_id:later.id,p_reaction:"love",p_expected_reaction:null}),
  ]);
  await badge(pb,2).waitFor();
  await row(pb,later.id).getByRole("button",{name:"View 1 message reactions"}).waitFor();
  await pb.waitForFunction(n=>window.reactionSamples.length>=n,draft.length);
  const samples=await pb.evaluate(()=>{window.reactionSampleController.abort();return window.reactionSamples.sort((a,b)=>a-b);});
  const inputP95=samples[Math.ceil(samples.length*0.95)-1];
  assert.ok(inputP95<100,"Reaction-burst mobile input p95 "+inputP95);
  assert.equal(await composer.inputValue(),draft);
  await waitForReplyFixtureQuiet(pb);
  const burstCalls=await since(pb,burstStart);
  assert.ok(burstCalls.every(n=>n==="chatroom_read_reactions_v1"),JSON.stringify(burstCalls));
  assert.ok(burstCalls.length>=1&&burstCalls.length<=2,JSON.stringify(burstCalls));

  // Miss a hint while disconnected, then use one bounded signed reconnect recovery.
  await waitForReplyFixtureQuiet(second);
  const beforeReconnect=await counts(second);
  const socketCount=await second.evaluate(()=>window.qa.sockets.length);
  await second.context().setOffline(true);
  await second.evaluate(()=>window.qa.sockets.at(-1).close());
  await second.waitForFunction(()=>window.qa.sync.chatroomJoin?.joined!==true);
  await rpc(pa,"chatroom_set_reaction_v1",{...scope,p_message_id:later.id,p_reaction:"wow",p_expected_reaction:"love"});
  await second.context().setOffline(false);
  await second.waitForFunction(n=>window.qa.sockets.length>n&&window.qa.sync.chatroomJoin?.joined===true,socketCount,{timeout:25000});
  await row(second,later.id).getByRole("button",{name:"View 1 message reactions"}).waitFor();
  await second.waitForFunction(id=>document.querySelector("#chatroom-message-"+id+" .chatroom-reaction-badge")?.textContent.includes("😮"),later.id,{timeout:20000});
  await waitForReplyFixtureQuiet(second);
  const recovery=await since(second,beforeReconnect);
  const recoveryHistoryReads=recovery.filter(n=>n==="chatroom_list_messages_v1").length;
  assert.ok(recoveryHistoryReads>=1&&recoveryHistoryReads<=2,JSON.stringify(recovery));
  console.log("CP_CHATROOM_MESSENGER_REACTIONS_SIGNED_PASS",JSON.stringify({revisions:6,mutations:6,receiverBatchReads:6,desktopMobile:true,exactMediaBytes:bytes.length,burstReads:burstCalls.length,inputP95,recoveryHistoryReads}));
}
async function verifyForwarding(){
  const a=await signup(),b=await signup(),c=await signup(),d=await signup();
  const pa=await browser(a,b.userId),pb=await browser(b,a.userId),pc=await browser(c,a.userId);
  await Promise.all([openChat(pa),openChat(pb),openChat(pc)]);
  const rpc=(page,name,args)=>page.evaluate(({name,args})=>window.qa.api.rpc(name,args),{name,args});
  const signed=async(account,name,args)=>{
    const response=await fetch(apiUrl.origin+"/rest/v1/rpc/"+name,{method:"POST",headers:{apikey:apiKey,Authorization:"Bearer "+account.token,"Content-Type":"application/json"},body:JSON.stringify(args)});
    assert.ok(response.ok,name+" HTTP "+response.status);return response.json();
  };
  const src=await rpc(pa,"chatroom_open_direct_v1",{p_workspace_id:workspaceId,p_other_user_id:b.userId});
  const dst=await rpc(pa,"chatroom_open_direct_v1",{p_workspace_id:workspaceId,p_other_user_id:c.userId});
  const group=await rpc(pa,"chatroom_create_group_v1",{p_workspace_id:workspaceId,p_title:"Forward group fixture",p_participant_ids:[c.userId,d.userId]});
  const sourceScope={p_workspace_id:workspaceId,p_conversation_id:src.id};
  const destScope={p_workspace_id:workspaceId,p_conversation_id:dst.id};
  const groupScope={p_workspace_id:workspaceId,p_conversation_id:group.id};
  const original=(await rpc(pa,"chatroom_send_message_v1",{...sourceScope,p_client_message_id:randomUUID(),p_body:"Private quoted original"})).message;
  const label="@"+original.senderName;
  const source=(await rpc(pb,"chatroom_send_message_v3",{...sourceScope,p_client_message_id:randomUUID(),p_body:"Forward "+label,p_mentions:[{userId:a.userId,displayName:original.senderName,start:8,length:Array.from(label).length}],p_reply_to_message_id:original.id})).message;
  await rpc(pb,"chatroom_set_reaction_v1",{...sourceScope,p_message_id:source.id,p_reaction:"love",p_expected_reaction:null});
  const row=(page,id)=>page.locator("#chatroom-message-"+id);
  assert.equal(source.forwarded,false,"Signed backend exposes forwarding support");
  // A concurrent recipient sign-in can create another direct chat before openChat sorts the list.
  // Select the exact signed source via its unique message preview, not the first equally named account.
  await pa.locator(".chatroom-conversation-row").filter({has:pa.getByText(source.body,{exact:true})}).click();
  await row(pa,source.id).getByRole("button",{name:"Forward message",exact:true}).waitFor();
  assert.ok((await rpc(pa,"chatroom_list_conversations_v1",{p_workspace_id:workspaceId})).conversations.some(item=>item.id===group.id));
  // Group rows contain a nested Group badge, so exact text matching the title alone is incorrect.
  const groupRow=pa.locator(".chatroom-conversation-row").filter({hasText:"Forward group fixture"});
  try{await groupRow.waitFor();}catch(error){console.log("FORWARD_FIXTURE_ROWS",await pa.locator(".chatroom-conversation-row").allTextContents());throw error;}
  await waitForReplyFixtureQuiet(pa);
  // Forward picker, cancellation and typing perform no extra RPCs.
  const draft=pa.getByRole("textbox",{name:"Message text"});
  await draft.fill("Preserve this composer draft");
  const pickerStart=await pa.evaluate(()=>window.qa.rpcNames.length);
  await row(pa,source.id).getByRole("button",{name:"Forward message",exact:true}).click();
  const dialog=pa.getByRole("dialog",{name:"Forward message"});
  const search=dialog.getByRole("searchbox",{name:"Search people and groups"});
  const term="Forward group";
  await search.evaluate(el=>{window.forwardSearchSamples=[];el.addEventListener("input",()=>{const start=performance.now();requestAnimationFrame(()=>requestAnimationFrame(()=>window.forwardSearchSamples.push(performance.now()-start)));},{signal:(window.forwardSearchController=new AbortController()).signal});});
  await search.pressSequentially(term,{delay:25});
  await pa.waitForFunction(n=>window.forwardSearchSamples.length>=n,term.length);
  const samples=await pa.evaluate(()=>{window.forwardSearchController.abort();return window.forwardSearchSamples.sort((a,b)=>a-b);});
  const pickerP95=samples[Math.ceil(samples.length*.95)-1];assert.ok(pickerP95<100,"Forward search input p95 "+pickerP95);
  assert.equal(await dialog.locator("[data-forward-target]").count(),1);
  await search.fill("");
  await dialog.getByRole("button",{name:"Cancel",exact:true}).click();
  assert.equal(await draft.inputValue(),"Preserve this composer draft");
  assert.equal(await pa.evaluate(()=>window.qa.rpcNames.length),pickerStart);
  // Force one genuine committed send response to be lost. Retry must reuse key.
  await pa.evaluate(dest=>{
    const original=window.qa.api.rpc;let lost=false;
    window.forwardCalls=[];
    window.qa.api.rpc=async(name,args)=>{
      if(name==="chatroom_forward_message_v1")window.forwardCalls.push({...args});
      const value=await original(name,args);
      if(name==="chatroom_forward_message_v1"&&args.p_conversation_id===dest&&!lost){lost=true;throw Error("Disposable lost forward confirmation");}
      return value;
    };
  },dst.id);
  await row(pa,source.id).getByRole("button",{name:"Forward message",exact:true}).click();
  const choose=async key=>dialog.locator('[data-forward-target="'+key+'"]').getByRole("checkbox").check();
  await choose("conversation:"+dst.id);
  await choose("conversation:"+group.id);
  await dialog.getByRole("button",{name:"Forward (2)",exact:true}).click();
  await dialog.getByText("Disposable lost forward confirmation",{exact:true}).waitFor();
  await dialog.getByRole("button",{name:"Retry selected",exact:true}).click();
  await dialog.getByText("Forwarded to 2 chats.",{exact:true}).waitFor();
  await dialog.getByRole("button",{name:"Done",exact:true}).click();
  assert.equal(await draft.inputValue(),"Preserve this composer draft");
  const calls=await pa.evaluate(()=>window.forwardCalls);
  assert.equal(calls.length,3);
  const retries=calls.filter(x=>x.p_conversation_id===dst.id);
  assert.equal(retries.length,2);assert.equal(retries[0].p_client_message_id,retries[1].p_client_message_id);
  const directHistory=await rpc(pc,"chatroom_list_messages_v1",destScope);
  const groupHistory=await rpc(pc,"chatroom_list_messages_v1",groupScope);
  for(const history of [directHistory,groupHistory]){
    const forwards=history.messages.filter(m=>m.forwarded&&m.body===source.body);
    assert.equal(forwards.length,1);assert.equal(forwards[0].senderId,a.userId);
    assert.deepEqual(forwards[0].mentions,[]);assert.equal(forwards[0].reply,null);
    assert.deepEqual(forwards[0].reactionState.entries,[]);
    assert.ok(!("forwardSourceId" in forwards[0]));
  }
  const sent=directHistory.messages.find(m=>m.forwarded&&m.body===source.body);
  await pc.locator(".chatroom-conversation-row").filter({hasNot:pc.locator(".chatroom-kind-label")}).click();
  await row(pc,sent.id).getByText("Forwarded",{exact:true}).waitFor();

  // Forward a real private attachment from mobile into an existing chat and a new direct contact.
  const bytes=Buffer.from("byte-identical forward payload \x00\x01","utf8");
  await pb.getByRole("textbox",{name:"Message text"}).fill("Forward file fixture");
  await pb.locator('input[aria-label="Choose attachment file"]').setInputFiles({name:"forward.txt",mimeType:"text/plain",buffer:bytes});
  await pb.getByRole("button",{name:"Send message",exact:true}).click();
  const originalRow=pa.locator(".chatroom-message-row").filter({has:pa.getByText("Forward file fixture",{exact:true})});
  await originalRow.getByRole("button",{name:"Forward message",exact:true}).waitFor();
  const originalMedia=(await rpc(pa,"chatroom_list_messages_v1",sourceScope)).messages.find(m=>m.body==="Forward file fixture");
  assert.ok(originalMedia.media);
  await pa.setViewportSize({width:390,height:844});
  await pa.evaluate(()=>document.documentElement.setAttribute("data-aps-monday-theme","dark"));
  await originalRow.getByRole("button",{name:"Forward message",exact:true}).click();
  const geometry=await dialog.evaluate(el=>({overflow:el.scrollWidth-el.clientWidth,client:el.clientWidth,scroll:el.scrollWidth,wide:[...el.querySelectorAll("*")].filter(x=>x.scrollWidth>x.clientWidth+1&&x.clientWidth>0).map(x=>({tag:x.tagName,className:String(x.className),width:x.clientWidth,scroll:x.scrollWidth})).slice(0,12)}));
  assert.equal(geometry.overflow,0,JSON.stringify(geometry));
  for(const label of ["Cancel","Close forward dialog"]){
    const target=await dialog.getByRole("button",{name:label,exact:true}).evaluate(el=>({height:el.getBoundingClientRect().height,width:el.getBoundingClientRect().width,minHeight:getComputedStyle(el).minHeight}));
    assert.ok(target.height>=44&&target.width>=44,JSON.stringify(target));
  }
  // Retry a real committed media forward, which must verify immutable destination bytes.
  await pa.evaluate(dest=>{const original=window.qa.api.rpc;let lost=false;window.qa.api.rpc=async(name,args)=>{const result=await original(name,args);if(name==="chatroom_forward_message_v1"&&args.p_conversation_id===dest&&!lost){lost=true;throw Error("Disposable lost media confirmation");}return result;};},dst.id);
  const mediaStart=await pa.evaluate(()=>window.forwardCalls.length);
  await choose("conversation:"+dst.id);
  await choose("contact:"+d.userId);
  assert.ok(await dialog.getByRole("button",{name:"Forward (2)",exact:true}).evaluate(el=>el.getBoundingClientRect().height)>=44);
  await dialog.getByRole("button",{name:"Forward (2)",exact:true}).click();
  await dialog.getByText("Disposable lost media confirmation",{exact:true}).waitFor();
  await dialog.getByRole("button",{name:"Retry selected",exact:true}).click();
  await dialog.getByText("Forwarded to 2 chats.",{exact:true}).waitFor();
  const mediaCalls=await pa.evaluate(start=>window.forwardCalls.slice(start),mediaStart);
  assert.equal(mediaCalls.length,3);const mediaRetries=mediaCalls.filter(x=>x.p_conversation_id===dst.id);
  assert.equal(mediaRetries.length,2);assert.equal(mediaRetries[0].p_client_message_id,mediaRetries[1].p_client_message_id);
  await dialog.getByRole("button",{name:"Done",exact:true}).click();
  assert.equal(await draft.inputValue(),"Preserve this composer draft");
  const destMedia=(await rpc(pc,"chatroom_list_messages_v1",destScope)).messages.find(m=>m.forwarded&&m.body==="Forward file fixture");
  const newDirect=(await signed(d,"chatroom_list_conversations_v1",{p_workspace_id:workspaceId})).conversations.find(m=>m.kind==="direct"&&m.participants.some(p=>p.id===a.userId));
  assert.ok(newDirect);
  const newMedia=(await signed(d,"chatroom_list_messages_v1",{p_workspace_id:workspaceId,p_conversation_id:newDirect.id})).messages.find(m=>m.forwarded&&m.body==="Forward file fixture");
  // Soft deletion of the original must not break either independent destination copy.
  await rpc(pb,"chatroom_delete_message_v1",{...sourceScope,p_message_id:originalMedia.id,p_expected_revision:originalMedia.revision});
  for(const [account,message,conversation] of [[c,destMedia,dst.id],[d,newMedia,newDirect.id]]){
    assert.ok(message?.media);assert.notEqual(message.media.objectPath,originalMedia.media.objectPath);
    assert.ok(message.media.objectPath.startsWith(workspaceId+"/"+conversation+"/"+a.userId+"/"));
    const get=path=>fetch(apiUrl.origin+"/storage/v1/object/authenticated/chatroom-media/"+path,{headers:{apikey:apiKey,Authorization:"Bearer "+account.token}});
    const forwarded=await get(message.media.objectPath);assert.ok(forwarded.ok);
    assert.deepEqual(Buffer.from(await forwarded.arrayBuffer()),bytes);
    assert.ok(!(await get(originalMedia.media.objectPath)).ok,"destination must not access original object");
  }
  const fileRow=row(pc,destMedia.id);
  await fileRow.getByRole("button",{name:"Load attachment",exact:true}).click();
  const download=pc.waitForEvent("download");
  await fileRow.getByRole("link",{name:"Download",exact:true}).click();
  assert.deepEqual(readFileSync(await (await download).path()),bytes);
  const denied=await fetch(apiUrl.origin+"/rest/v1/rpc/chatroom_forward_message_v1",{method:"POST",headers:{apikey:apiKey,Authorization:"Bearer "+c.token,"Content-Type":"application/json"},body:JSON.stringify({p_workspace_id:workspaceId,p_source_conversation_id:src.id,p_source_message_id:source.id,p_source_revision:0,p_conversation_id:dst.id,p_client_message_id:randomUUID()})});
  assert.ok(!denied.ok);assert.equal((await denied.json()).code,"42501");
  const relogin=await anotherSession(c);
  assert.ok((await signed(relogin,"chatroom_list_messages_v1",destScope)).messages.some(m=>m.id===destMedia.id&&m.forwarded));
  console.log("CP_CHATROOM_MESSENGER_FORWARDING_SIGNED_PASS",JSON.stringify({textDestinations:2,mediaDestinations:2,duplicateRows:0,exactMediaBytes:bytes.length,pickerP95,mediaRetry:true,sourceDeletedCopiesPersist:true,signedDestinationAccess:true,originalDenied:true,desktopMobile:true}));
}
async function verifyArchive(){
  const a=await signup(),b=await signup(),c=await signup();
  const pa=await browser(a,b.userId),pb=await browser(b,a.userId);
  await Promise.all([openChat(pa),openChat(pb)]);
  const rpc=(page,name,args)=>page.evaluate(({name,args})=>window.qa.api.rpc(name,args),{name,args});
  const src=await rpc(pa,"chatroom_open_direct_v1",{p_workspace_id:workspaceId,p_other_user_id:b.userId});
  const scope={p_workspace_id:workspaceId,p_conversation_id:src.id};
  const bytes=Buffer.from("archive attachment bytes \x00\x01");
  await pb.getByRole("textbox",{name:"Message text"}).fill("Preserved archive file");
  await pb.locator('input[aria-label="Choose attachment file"]').setInputFiles({name:"archive.txt",mimeType:"text/plain",buffer:bytes});
  await pb.getByRole("button",{name:"Send message",exact:true}).click();
  const fileRow=pa.locator(".chatroom-message-row").filter({has:pa.getByText("Preserved archive file",{exact:true})});
  await fileRow.waitFor();
  await waitForReplyFixtureQuiet(pa); await waitForReplyFixtureQuiet(pb);
  const history=await rpc(pa,"chatroom_list_messages_v1",scope);
  const file=history.messages.find(m=>m.body==="Preserved archive file");
  assert.ok(file.media);
  const state=async page=>(await rpc(page,"chatroom_list_conversations_v1",{p_workspace_id:workspaceId})).conversations.find(x=>x.id===src.id);
  const row=page=>page.locator('[data-conversation-id="'+src.id+'"]');
  const archive=row(pa).getByRole("button",{name:/^Archive conversation:/});
  await archive.waitFor();
  const start=await pa.evaluate(()=>window.qa.rpcNames.length);
  const draft=pa.getByRole("textbox",{name:"Message text"});
  await draft.fill("Keep this draft");
  await archive.click();
  await row(pa).waitFor({state:"hidden"});
  await pa.getByRole("status").filter({hasText:"Conversation archived."}).waitFor();
  assert.equal(await draft.inputValue(),"Keep this draft");
  assert.equal((await state(pa)).archived,true);
  assert.equal((await state(pb)).archived,false);
  assert.ok(await row(pb).isVisible());
  const calls=await pa.evaluate(start=>window.qa.rpcNames.slice(start),start);
  assert.equal(calls.filter(n=>n==="chatroom_set_archived_v1").length,1);
  assert.equal(calls.filter(n=>n==="chatroom_list_messages_v1").length,0);
  const second=await browser(await anotherSession(a),b.userId);
  await second.setViewportSize({width:390,height:844});
  await second.evaluate(()=>document.documentElement.setAttribute("data-aps-monday-theme","dark"));
  await second.getByRole("tab",{name:"Archived",exact:true}).tap();
  await row(second).waitFor();
  const restore=row(second).getByRole("button",{name:/^Restore conversation:/});
  const rect=await restore.boundingBox();assert.ok(rect.width>=44&&rect.height>=44,JSON.stringify(rect));
  await row(second).locator(".chatroom-conversation-row").tap();
  const archivedFile=second.locator("#chatroom-message-"+file.id);
  await archivedFile.getByRole("button",{name:"Load attachment",exact:true}).click();
  const download=second.waitForEvent("download");
  await archivedFile.getByRole("link",{name:"Download",exact:true}).click();
  assert.deepEqual(readFileSync(await (await download).path()),bytes);
  assert.deepEqual((await rpc(second,"chatroom_list_messages_v1",scope)).messages.map(m=>[m.id,m.body,m.media]),history.messages.map(m=>[m.id,m.body,m.media]));
  await second.getByRole("button",{name:"Back to conversations",exact:true}).tap();
  await restore.tap();
  await row(second).waitFor({state:"hidden"});
  await second.getByRole("tab",{name:"All",exact:true}).tap();
  await row(second).waitFor();
  await row(pa).waitFor();
  assert.equal((await state(pa)).archived,false);
  // New signed message restores archived conversation for everyone concerned.
  await row(pa).getByRole("button",{name:/^Archive conversation:/}).click();
  await row(pa).waitFor({state:"hidden"});
  const latest=await state(pa);
  assert.equal(latest.archived,true);
  await rpc(pb,"chatroom_send_message_v1",{...scope,p_client_message_id:randomUUID(),p_body:"New after archive"});
  await row(pa).waitFor();
  assert.equal((await state(pa)).archived,false);
  const stale=await fetch(apiUrl.origin+"/rest/v1/rpc/chatroom_set_archived_v1",{method:"POST",headers:{apikey:apiKey,Authorization:"Bearer "+a.token,"Content-Type":"application/json"},body:JSON.stringify({...scope,p_archived:true,p_expected_version:latest.archiveVersion,p_expected_sequence:latest.lastSequence})});
  assert.equal(stale.status,409);
  const denied=await fetch(apiUrl.origin+"/rest/v1/rpc/chatroom_set_archived_v1",{method:"POST",headers:{apikey:apiKey,Authorization:"Bearer "+c.token,"Content-Type":"application/json"},body:JSON.stringify({...scope,p_archived:true,p_expected_version:0,p_expected_sequence:0})});
  assert.equal((await denied.json()).code,"42501");
  const group=await rpc(pa,"chatroom_create_group_v1",{p_workspace_id:workspaceId,p_title:"Archive group fixture",p_participant_ids:[b.userId,c.userId]});
  const groupRow=pa.locator('[data-conversation-id="'+group.id+'"]');
  await groupRow.getByRole("button",{name:/^Archive conversation:/}).click();
  await groupRow.waitFor({state:"hidden"});
  assert.equal((await rpc(pb,"chatroom_list_conversations_v1",{p_workspace_id:workspaceId})).conversations.find(x=>x.id===group.id).archived,false);
  await pa.getByRole("tab",{name:"Archived",exact:true}).click();
  await groupRow.getByRole("button",{name:/^Restore conversation:/}).click();
  await groupRow.waitFor({state:"hidden"});
  console.log("CP_CHATROOM_MESSENGER_ARCHIVE_SIGNED_PASS",JSON.stringify({personal:true,exactMediaBytes:bytes.length,restoredAcrossSessions:true,incomingRestores:true,group:true,staleDenied:true,outsiderDenied:true,desktopMobile:true,historyReadsOnArchive:0}));
}
async function verifyPreferences(){
  const a=await signup(),b=await signup(),outsider=await signup();
  const pa=await browser(a,b.userId),pb=await browser(b,a.userId);
  await Promise.all([openChat(pa),openChat(pb)]);
  const rpc=(page,name,args)=>page.evaluate(({name,args})=>window.qa.api.rpc(name,args),{name,args});
  const src=await rpc(pa,"chatroom_open_direct_v1",{p_workspace_id:workspaceId,p_other_user_id:b.userId});
  const scope={p_workspace_id:workspaceId,p_conversation_id:src.id};
  await rpc(pb,"chatroom_send_message_v1",{...scope,p_client_message_id:randomUUID(),p_body:"Keep read receipts"});
  await pa.getByText("Keep read receipts",{exact:true}).first().waitFor();
  await waitForReplyFixtureQuiet(pa);
  const snapshot=await rpc(pa,"chatroom_list_messages_v1",scope);
  const state=async page=>(await rpc(page,"chatroom_list_conversations_v1",{p_workspace_id:workspaceId})).conversations.find(x=>x.id===src.id);
  const row=page=>page.locator('[data-conversation-id="'+src.id+'"]');
  const open=async page=>{await row(page).getByRole("button",{name:/^Conversation options:/}).click();return page.getByRole("dialog",{name:"Conversation options"});};
  let dialog=await open(pa);
  await dialog.getByRole("button",{name:"15 minutes",exact:true}).click();
  await row(pa).locator(".chatroom-muted-icon").waitFor();
  const muted=await state(pa);
  assert.ok(Date.parse(muted.muteUntil)>Date.now());
  assert.equal((await state(pb)).muteUntil,null);
  dialog=await open(pa);
  await dialog.getByRole("button",{name:"Mark as unread",exact:true}).click();
  await row(pa).locator(".chatroom-manual-unread").waitFor();
  assert.equal((await state(pa)).manualUnread,true);
  assert.equal((await state(pb)).manualUnread,false);
  assert.deepEqual(await rpc(pa,"chatroom_list_messages_v1",scope),snapshot);
  const second=await browser(await anotherSession(a),b.userId);
  await second.setViewportSize({width:390,height:844});
  await second.evaluate(()=>document.documentElement.setAttribute("data-aps-monday-theme","dark"));
  await second.getByRole("tab",{name:"Unread",exact:true}).tap();
  await row(second).locator(".chatroom-manual-unread").waitFor();
  dialog=await open(second);
  await dialog.getByRole("button",{name:"Unmute notifications",exact:true}).tap();
  await row(pa).locator(".chatroom-muted-icon").waitFor({state:"hidden"});
  assert.equal((await state(second)).muteUntil,null);
  await row(second).locator(".chatroom-conversation-row").tap();
  await row(pa).locator(".chatroom-manual-unread").waitFor({state:"hidden"});
  assert.equal((await state(pa)).manualUnread,false);
  const denied=await fetch(apiUrl.origin+"/rest/v1/rpc/chatroom_set_preference_v1",{method:"POST",headers:{apikey:apiKey,Authorization:"Bearer "+outsider.token,"Content-Type":"application/json"},body:JSON.stringify({...scope,p_action:"unread",p_mute_minutes:null,p_manual_unread:true,p_expected_version:0})});
  assert.equal((await denied.json()).code,"42501");
  console.log("CP_CHATROOM_MESSENGER_PREFERENCES_SIGNED_PASS",JSON.stringify({personalMute:true,personalUnread:true,receiptHistoryUnchanged:true,crossSession:true,desktopMobile:true,outsiderDenied:true}));
}
async function verifyDiscovery(){
  const a=await signup(),b=await signup(),outsider=await signup();
  const signed=async(user,name,args)=>{
    const response=await fetch(apiUrl.origin+"/rest/v1/rpc/"+name,{method:"POST",headers:{apikey:apiKey,Authorization:"Bearer "+user.token,"Content-Type":"application/json"},body:JSON.stringify(args)});
    assert.ok(response.ok, name+" HTTP "+response.status);
    return response.json();
  };
  const src=await signed(a,"chatroom_open_direct_v1",{p_workspace_id:workspaceId,p_other_user_id:b.userId});
  const scope={p_workspace_id:workspaceId,p_conversation_id:src.id};
  await signed(a,"chatroom_send_message_v1",{...scope,p_client_message_id:randomUUID(),p_body:"Unique archived invoice reference"});
  const uploader=await browser(a,b.userId);
  await openChat(uploader);
  const bytes=Buffer.from("old pinned attachment exact bytes \x00\x01");
  await uploader.getByRole("textbox",{name:"Message text"}).fill("Older pinned attachment");
  await uploader.locator('input[aria-label="Choose attachment file"]').setInputFiles({name:"older-pin.txt",mimeType:"text/plain",buffer:bytes});
  await uploader.getByRole("button",{name:"Send message",exact:true}).click();
  await uploader.locator(".chatroom-message-row").filter({hasText:"Older pinned attachment"}).waitFor();
  const oldFile=(await signed(a,"chatroom_list_messages_v1",scope)).messages.find(m=>m.body==="Older pinned attachment");
  assert.ok(oldFile?.media);
  await uploader.close();
  for(let i=1;i<53;i++)await signed(a,"chatroom_send_message_v1",{...scope,p_client_message_id:randomUUID(),p_body:"Ordinary fixture "+i});
  await signed(a,"chatroom_set_pin_v1",{...scope,p_message_id:oldFile.id,p_pinned:true});
  const pa=await browser(a,b.userId),pb=await browser(b,a.userId);
  await Promise.all([openChat(pa),openChat(pb)]);
  await pa.locator(".chatroom-message-row").filter({has:pa.getByText("Ordinary fixture 52",{exact:true})}).waitFor();
  assert.equal(await pa.locator(".chatroom-message-row").filter({hasText:"Unique archived invoice reference"}).count(),0);
  await pa.locator(".chatroom-message-row").filter({has:pa.getByText("Ordinary fixture 52",{exact:true})}).getByRole("button",{name:"Pin message",exact:true}).click();
  await pa.getByRole("region",{name:"Pinned messages"}).getByText("Ordinary fixture 52",{exact:true}).waitFor();
  await pb.setViewportSize({width:390,height:844});
  await pb.evaluate(()=>document.documentElement.setAttribute("data-aps-monday-theme","dark"));
  await pb.getByRole("button",{name:"Pinned messages",exact:true}).click();
  await pb.getByRole("region",{name:"Pinned messages"}).getByText("Ordinary fixture 52",{exact:true}).waitFor();
  const peerPins=pb.getByRole("region",{name:"Pinned messages"});
  const senderPins=pa.getByRole("region",{name:"Pinned messages"});
  const recent=(await signed(a,"chatroom_list_messages_v1",scope)).messages.find(m=>m.body==="Ordinary fixture 52");
  assert.ok(recent);
  // The older file lies outside the loaded 50-message timeline. Open it from
  // the peer's pins, using the actual private media path and original bytes.
  assert.equal(await pb.locator("#chatroom-message-"+oldFile.id).count(),0);
  await Promise.all([waitForReplyFixtureQuiet(pa),waitForReplyFixtureQuiet(pb)]);
  const mediaStart=await pb.evaluate(()=>window.qa.rpcNames.length);
  await peerPins.getByRole("button",{name:/Go to message from/}).filter({hasText:"Older pinned attachment"}).click();
  const fileContext=peerPins.getByRole("region",{name:"Original message context"});
  const fileTarget=fileContext.locator("#chatroom-discovery-"+oldFile.id);
  await fileTarget.getByRole("button",{name:"Load attachment",exact:true}).click();
  const download=pb.waitForEvent("download");
  await fileTarget.getByRole("link",{name:"Download",exact:true}).click();
  assert.deepEqual(readFileSync(await (await download).path()),bytes);
  console.log("CP_CHATROOM_DISCOVERY_OLDER_ATTACHMENT_PASS",JSON.stringify({olderExactBytes:bytes.length,targetId:oldFile.id}));
  const mediaCalls=await pb.evaluate(start=>window.qa.rpcNames.slice(start),mediaStart);
  assert.equal(mediaCalls.filter(n=>n==="chatroom_list_messages_v1").length,1);
  assert.equal(mediaCalls.filter(n=>["chatroom_mark_read_v1","chatroom_mark_delivered_v1"].includes(n)).length,0);
  await fileContext.getByRole("button",{name:"Back to results",exact:true}).click();
  // Keep both pins panels open while the sender edits and deletes the pin.
  // This exercises the normal message invalidation, not a new pin mutation.
  await peerPins.getByRole("button",{name:/Go to message from/}).filter({has:pb.getByText("Ordinary fixture 52",{exact:true})}).click();
  await peerPins.getByRole("region",{name:"Original message context"}).getByText("Ordinary fixture 52",{exact:true}).waitFor();
  await Promise.all([waitForReplyFixtureQuiet(pa),waitForReplyFixtureQuiet(pb)]);
  const beforeEdit=await pb.evaluate(()=>window.qa.rpcNames.filter(n=>n==="chatroom_list_pins_v1").length);
  await signed(a,"chatroom_edit_message_v1",{...scope,p_message_id:recent.id,p_expected_revision:recent.revision,p_body:"Updated pinned handoff"});
  await peerPins.getByText("Updated pinned handoff",{exact:true}).waitFor();
  await senderPins.getByText("Updated pinned handoff",{exact:true}).waitFor();
  assert.equal((await signed(b,"chatroom_search_messages_v1",{...scope,p_query:"Updated pinned handoff",p_before_sequence:null})).messages[0].id,recent.id);
  assert.equal((await signed(b,"chatroom_search_messages_v1",{...scope,p_query:"Ordinary fixture 52",p_before_sequence:null})).messages.length,0);
  assert.equal(await peerPins.getByText("Ordinary fixture 52",{exact:true}).count(),0);
  assert.equal(await peerPins.getByRole("region",{name:"Original message context"}).count(),0);
  await Promise.all([waitForReplyFixtureQuiet(pa),waitForReplyFixtureQuiet(pb)]);
  assert.equal(await pb.evaluate(()=>window.qa.rpcNames.filter(n=>n==="chatroom_list_pins_v1").length),beforeEdit+1);
  await signed(a,"chatroom_delete_message_v1",{...scope,p_message_id:recent.id,p_expected_revision:recent.revision+1});
  await peerPins.getByText("Updated pinned handoff",{exact:true}).waitFor({state:"hidden"});
  await senderPins.getByText("Updated pinned handoff",{exact:true}).waitFor({state:"hidden"});
  await Promise.all([waitForReplyFixtureQuiet(pa),waitForReplyFixtureQuiet(pb)]);
  assert.equal(await pb.evaluate(()=>window.qa.rpcNames.filter(n=>n==="chatroom_list_pins_v1").length),beforeEdit+2);
  // Unrelated incoming messages cannot cause an additional pin-list read.
  const beforeOrdinary=await pb.evaluate(()=>window.qa.rpcNames.filter(n=>n==="chatroom_list_pins_v1").length);
  await signed(a,"chatroom_send_message_v1",{...scope,p_client_message_id:randomUUID(),p_body:"Unrelated ordinary message"});
  await pb.locator(".chatroom-message-row").filter({hasText:"Unrelated ordinary message"}).waitFor();
  await waitForReplyFixtureQuiet(pb);
  assert.equal(await pb.evaluate(()=>window.qa.rpcNames.filter(n=>n==="chatroom_list_pins_v1").length),beforeOrdinary);
  // Re-use the existing unpin path for the old file; both panels reconcile.
  await peerPins.getByRole("button",{name:"Unpin message",exact:true}).click();
  await senderPins.getByText("No pinned messages.").waitFor();
  console.log("CP_CHATROOM_DISCOVERY_ATTACHMENT_FRESHNESS_PASS",JSON.stringify({olderExactBytes:bytes.length,contextReads:1,receiptWrites:0,peerEditRefreshes:1,peerDeleteRefreshes:1,ordinaryPinReads:0}));
  // Isolate discovery from normal receipt invalidations before measuring.
  await Promise.all([waitForReplyFixtureQuiet(pa),waitForReplyFixtureQuiet(pb)]);
  const oldScope={...scope,p_before_sequence:11,p_limit:10};
  const receiptSnapshot=await signed(a,"chatroom_list_messages_v1",oldScope);
  const layouts=[[pa,1440,"light"],[pa,1440,"dark"],[pb,390,"dark"],[pb,390,"light"]];
  for(const [page,width,theme] of layouts){
    await page.setViewportSize({width,height:900});
    await page.evaluate(theme=>document.documentElement.setAttribute("data-aps-monday-theme",theme),theme);
    const start=await page.evaluate(()=>window.qa.rpcNames.length);
    await page.getByRole("button",{name:"Search conversation",exact:true}).click();
    const search=page.getByRole("region",{name:"Search conversation"});
    await search.getByRole("searchbox",{name:"Search conversation messages"}).fill("archived invoice");
    await search.getByRole("button",{name:"Search",exact:true}).click();
    await search.getByRole("button",{name:/Go to message from/}).click();
    const original=search.getByRole("region",{name:"Original message context"});
    await original.getByText("Unique archived invoice reference",{exact:true}).waitFor();
    assert.equal(await original.locator('[data-search-match="true"]').count(),1);
    assert.equal(await original.locator('[data-search-match="true"]').getAttribute("id"),"chatroom-discovery-"+receiptSnapshot.messages[0].id);
    assert.ok(await original.locator("article").count()<=40,"bounded historical context");
    assert.equal(await page.locator("[data-chatroom-root]").evaluate(el=>el.scrollWidth-el.clientWidth),0);
    await search.getByRole("button",{name:"Close message discovery",exact:true}).click();
    await search.waitFor({state:"hidden"});
    const calls=await page.evaluate(start=>window.qa.rpcNames.slice(start),start);
    assert.equal(calls.filter(n=>n==="chatroom_search_messages_v1").length,1);
    assert.equal(calls.filter(n=>n==="chatroom_list_messages_v1").length,1);
    assert.equal(calls.filter(n=>["chatroom_mark_read_v1","chatroom_mark_delivered_v1"].includes(n)).length,0);
    assert.deepEqual(await signed(a,"chatroom_list_messages_v1",oldScope),receiptSnapshot,"read receipts and original context unchanged");
    console.log("CP_CHATROOM_DISCOVERY_LAYOUT_PASS",JSON.stringify({width,theme,searchReads:1,contextReads:1,receiptWrites:0}));
  }
  const denied=await fetch(apiUrl.origin+"/rest/v1/rpc/chatroom_search_messages_v1",{method:"POST",headers:{apikey:apiKey,Authorization:"Bearer "+outsider.token,"Content-Type":"application/json"},body:JSON.stringify({...scope,p_query:"invoice",p_before_sequence:null})});
  assert.equal((await denied.json()).code,"42501");
  console.log("CP_CHATROOM_MESSENGER_DISCOVERY_SIGNED_PASS",JSON.stringify({sharedPins:true,olderSearch:true,originalContext:true,mobile:true,outsiderDenied:true,layouts:4,receiptHistoryUnchanged:true,olderAttachmentExactBytes:bytes.length,livePinEditsDeletes:true}));
}
try{
  if(process.env.CP_CHATROOM_OPTIMISTIC_REACTIONS==="1"){
    const {verifyOptimisticReactions}=await import("./cp-chatroom-optimistic-reactions-browser.mjs");
    assert.ok(baselineBundle,"Exact baseline bundle is required");
    await verifyOptimisticReactions({signup,browser,openChat,waitForReplyFixtureQuiet,workspaceId,apiUrl,apiKey});
  }else if(process.env.CP_CHATROOM_POLLS==="1"){
    const {verifyPolls}=await import("./cp-chatroom-messenger-polls-browser.mjs");
    await verifyPolls({signup,browser,anotherSession,openChat,waitForReplyFixtureQuiet,workspaceId,apiUrl,apiKey});
  }else if(process.env.CP_CHATROOM_DISCOVERY==="1"){
    await verifyDiscovery();
  }else if(process.env.CP_CHATROOM_PREFERENCES==="1"){
    await verifyPreferences();
  }else if(process.env.CP_CHATROOM_ARCHIVE==="1"){
    await verifyArchive();
  }else if(process.env.CP_CHATROOM_FORWARDING==="1"){
    await verifyForwarding();
  }else if(process.env.CP_CHATROOM_REACTIONS==="1"){
    await verifyReactions();
  }else if(process.env.CP_CHATROOM_REPLIES==="1"){
    await verifyQuotedReplies();
  }else{
  const a=await signup(),b=await signup();
  assert.notEqual(a.userId,b.userId);
  const pa=await browser(a,b.userId),pb=await browser(b,a.userId);
  await Promise.all([openChat(pa),openChat(pb)]);
  await Promise.all([noCalls(pa),noCalls(pb)]);
  const mentionInput=pa.getByRole("textbox",{name:"Message text"});
  if(process.env.CP_CHATROOM_MENTIONS==="1"){
    await mentionInput.waitFor();
    await pa.waitForFunction(()=>document.querySelector('textarea[aria-label="Message text"]')?.getAttribute("aria-autocomplete")==="list");
    await mentionInput.fill("before @Disp after");
    await mentionInput.press("Home");
    for(let i=0;i<12;i++)await mentionInput.press("ArrowRight");
    await pa.getByRole("option",{name:"Disposable caller",exact:true}).waitFor();
    await mentionInput.press("Escape");
    assert.equal(await pa.getByRole("listbox",{name:"Mention a participant"}).count(),0);
    await mentionInput.fill("");
    await mentionInput.fill("😀 @Disp");
    await pa.getByRole("option",{name:"Disposable caller",exact:true}).waitFor();
    await mentionInput.press("ArrowDown");
    await mentionInput.press("Enter");
    assert.equal(await mentionInput.inputValue(),"😀 @Disposable caller ");
    assert.equal(await mentionInput.evaluate(e=>e.selectionStart),(await mentionInput.inputValue()).length);
    await mentionInput.pressSequentially("@Disp");
    assert.equal(await mentionInput.inputValue(),"😀 @Disposable caller @Disp");
    await pa.getByRole("option",{name:"Disposable caller",exact:true}).waitFor();
    await mentionInput.press("Enter");
    await pa.getByRole("button",{name:"Send message",exact:true}).click();
    const mentioned=pb.locator(".chatroom-message-row").filter({hasText:"😀 @Disposable caller @Disposable caller"});
    await mentioned.waitFor({timeout:20000});
    assert.equal(await mentioned.locator(".chatroom-mentioned-name").count(),2);
    await pa.setViewportSize({width:390,height:844});
    await mentionInput.fill("Mobile @Disp");
    await pa.getByRole("option",{name:"Disposable caller",exact:true}).tap();
    assert.equal(await mentionInput.inputValue(),"Mobile @Disposable caller ");
    await pa.getByRole("button",{name:"Send message",exact:true}).click();
    await pb.locator(".chatroom-message-row").filter({hasText:"Mobile @Disposable caller"}).locator(".chatroom-mentioned-name").waitFor();
    await pa.setViewportSize({width:1440,height:900});
    console.log("CP_CHATROOM_02A2_SIGNED_MENTION_PASS keyboard, repeat, Unicode, mobile selection, signed persistence and recipient rendering");
  }else{
    await mentionInput.fill("@Disp");
    await pa.waitForFunction(()=>window.qa.rpcNames.includes("chatroom_list_mentions_v1"));
    assert.equal(await pa.getByRole("listbox",{name:"Mention a participant"}).count(),0);
    assert.equal(await pa.evaluate(()=>window.qa.rpcNames.filter(n=>n==="chatroom_send_message_v2").length),0);
    assert.equal(await pa.getByRole("tab",{name:"@ Mentions",exact:true}).count(),0);
    console.log("CP_CHATROOM_02A2_INACTIVE_PASS legacy backend");
  }
  await mentionInput.fill("Disposable retirement text");
  await pa.getByRole("button",{name:"Send message",exact:true}).click();
  await pb.locator(".chatroom-message-row").getByText("Disposable retirement text",{exact:true}).waitFor({timeout:20000});
  assert.equal(await pb.getByRole("button",{name:"Reply to message",exact:true}).count(),0,"Unactivated backend exposes no fake reply control");

  if(process.env.CP_CHATROOM_MENTIONS!=="1"){
    await pa.locator(".chatroom-message-row").filter({hasText:"Disposable retirement text"}).getByRole("button",{name:"Edit message"}).click();
    const dialog=pa.getByRole("dialog",{name:"Edit message"});
    await dialog.getByRole("textbox",{name:"Edited message text"}).fill("Legacy edit @Disp");
    assert.equal(await dialog.getByRole("listbox").count(),0);
    await dialog.getByRole("button",{name:"Save edit"}).click();
    await dialog.waitFor({state:"hidden"});
    await pb.locator(".chatroom-message-row").getByText("Legacy edit @Disp",{exact:true}).waitFor();
    assert.equal(await pa.evaluate(()=>window.qa.rpcNames.filter(n=>n==="chatroom_edit_message_v2").length),0);
    assert.ok(await pa.evaluate(()=>window.qa.rpcNames.includes("chatroom_edit_message_v1")));
    console.log("CP_CHATROOM_02A4_LEGACY_EDIT_PASS signed inactive-backend edit");
  }
  const record=pa.getByRole("button",{name:"Record voice message",exact:true});
  await record.click();
  await pa.getByRole("button",{name:"Stop",exact:true}).waitFor();
  await pa.getByRole("button",{name:"Cancel recording",exact:true}).click();
  await pa.waitForFunction(()=>window.qa.tracks.length>0&&window.qa.tracks.every(t=>t.readyState==="ended"));
  assert.equal(await pa.locator(".chatroom-media-draft").count(),0);
  await record.click();
  await pa.getByRole("button",{name:"Stop",exact:true}).waitFor();
  await pa.waitForTimeout(1250);
  await pa.getByRole("button",{name:"Stop",exact:true}).click();
  const preview=pa.locator(".chatroom-media-draft audio");
  await preview.waitFor();
  await preview.evaluate(audio=>audio.play());
  await pa.waitForFunction(()=>document.querySelector(".chatroom-media-draft audio")?.currentTime>0);
  await preview.evaluate(audio=>audio.pause());
  const voiceCaption=process.env.CP_CHATROOM_MENTIONS==="1"?"Voice caption @Disposable caller":"Voice message";
  if(process.env.CP_CHATROOM_MENTIONS==="1"){
    await mentionInput.fill("Voice caption @Disp");
    await pa.getByRole("option",{name:"Disposable caller",exact:true}).waitFor();
    await mentionInput.press("Enter");
    assert.equal(await mentionInput.inputValue(),voiceCaption+" ");
  }
  await pa.getByRole("button",{name:"Send message",exact:true}).click();
  const row=pb.locator(".chatroom-message-row").filter({hasText:voiceCaption});
  if(process.env.CP_CHATROOM_MENTIONS==="1"){
    await row.locator(".chatroom-mentioned-name").waitFor({timeout:30000});
    assert.ok(await pa.evaluate(()=>window.qa.rpcNames.includes("chatroom_send_media_v2")));
  }
  await row.getByRole("button",{name:"Load voice message",exact:true}).waitFor({timeout:30000});
  await row.getByRole("button",{name:"Load voice message",exact:true}).click();
  const player=row.locator("audio");
  await player.waitFor();
  await player.evaluate(audio=>audio.play());
  await pb.waitForFunction(()=>Array.from(document.querySelectorAll(".chatroom-media-content audio")).some(a=>a.currentTime>0&&!a.error));
  await pa.waitForFunction(()=>window.qa.tracks.every(t=>t.readyState==="ended"));
  await Promise.all([noCalls(pa),noCalls(pb)]);
  await pb.setViewportSize({width:390,height:844});
  await noCalls(pb);
  if(process.env.CP_CHATROOM_MENTIONS==="1"){
    await pb.setViewportSize({width:1440,height:900});
    const c=await signup();
    const group=await pa.evaluate(({workspaceId,b,c})=>window.qa.api.rpc("chatroom_create_group_v1",{p_workspace_id:workspaceId,p_title:"Disposable mention group",p_participant_ids:[b,c]}),{workspaceId,b:b.userId,c:c.userId});
    await pa.locator(".chatroom-conversation-row").filter({hasText:"Disposable mention group"}).click();
    await pb.locator(".chatroom-conversation-row").filter({hasText:"Disposable mention group"}).click();
    await mentionInput.fill("@Disp");
    const option=pa.getByRole("option").filter({hasText:b.userId.slice(-8)});
    await option.waitFor();
    assert.equal(await pa.getByRole("option").count(),2);
    await option.click();
    assert.equal(await mentionInput.evaluate(e=>e.selectionStart),(await mentionInput.inputValue()).length);
    await mentionInput.pressSequentially("@Disp");
    assert.equal(await mentionInput.inputValue(),"@Disposable caller @Disp");
    await pa.getByRole("option").filter({hasText:c.userId.slice(-8)}).click();
    await pa.getByRole("button",{name:"Send message",exact:true}).click();
    const groupRow=pb.locator(".chatroom-message-row").filter({hasText:"@Disposable caller @Disposable caller"});
    await groupRow.waitFor({timeout:20000});
    assert.equal(await groupRow.locator(".chatroom-mentioned-name").count(),2);
    const result=await pa.evaluate(({workspaceId,id})=>window.qa.api.rpc("chatroom_list_messages_v1",{p_workspace_id:workspaceId,p_conversation_id:id}),{workspaceId,id:group.id});
    assert.deepEqual(result.messages.at(-1).mentions.map(m=>m.userId),[b.userId,c.userId]);
    console.log("CP_CHATROOM_02A2_GROUP_PASS duplicate names, distinct signed UUIDs, media caption playback");
    const groupButton=pb.locator(".chatroom-conversation-row").filter({hasText:"Disposable mention group"});
    await groupButton.locator(".chatroom-mention-count").getByText("@1",{exact:true}).waitFor({timeout:20000});
    // Ordinary read receipts must not consume personal mention state.
    await groupButton.locator(".chatroom-unread-count").waitFor({state:"hidden"});
    await pb.getByRole("tab",{name:"@ Mentions",exact:true}).click();
    await groupButton.waitFor();
    await pb.getByRole("button",{name:"View mention (1)",exact:true}).click();
    await groupRow.locator(".chatroom-mentioned-name").first().waitFor();
    await pb.locator(".chatroom-message-row.is-mention-target").waitFor();
    await groupButton.waitFor({state:"hidden"});
    await pb.getByRole("tab",{name:"All",exact:true}).click();
    await groupButton.waitFor();
    assert.equal(await groupButton.locator(".chatroom-mention-count").count(),0);
    // A new introduction on an already-read message must create a new indicator.
    const edited=await pa.evaluate(async({workspaceId,id,target})=>{
      const result=await window.qa.api.rpc("chatroom_send_message_v1",{p_workspace_id:workspaceId,p_conversation_id:id,p_client_message_id:crypto.randomUUID(),p_body:"Ordinary before edit"});
      return result.message;
    },{workspaceId,id:group.id,target:b.userId});
    await pb.locator("#chatroom-message-"+edited.id).waitFor();
    await groupButton.locator(".chatroom-unread-count").waitFor({state:"hidden"});
    const senderEdited=pa.locator("#chatroom-message-"+edited.id);
    const receiverEdited=pb.locator("#chatroom-message-"+edited.id);
    const editDialog=pa.getByRole("dialog",{name:"Edit message"});
    const editInput=editDialog.getByRole("textbox",{name:"Edited message text"});
    async function openEdit(){
      await senderEdited.getByRole("button",{name:"Edit message"}).click();
      await editInput.waitFor();
    }
    async function saveEdit(){
      await editDialog.getByRole("button",{name:"Save edit"}).click();
      await editDialog.waitFor({state:"hidden"});
    }
    await openEdit();
    await editInput.fill("😀 Edited @Disp");
    await editDialog.getByRole("option").filter({hasText:b.userId.slice(-8)}).click();
    await saveEdit();
    await groupButton.locator(".chatroom-mention-count").getByText("@1",{exact:true}).waitFor();
    await pb.getByRole("button",{name:"View mention (1)",exact:true}).click();
    await pb.locator("#chatroom-message-"+edited.id+".is-mention-target").waitFor();
    await groupButton.locator(".chatroom-mention-count").waitFor({state:"hidden"});
    console.log("CP_CHATROOM_02A3_INDICATORS_PASS targeted count, filter, exact navigation, revision-aware acknowledgement");
    await openEdit();
    await editInput.press("Home");
    await editInput.pressSequentially("Prefix ");
    await saveEdit();
    await receiverEdited.getByText("Prefix 😀 Edited", {exact:false}).waitFor();
    assert.equal(await receiverEdited.locator(".chatroom-mentioned-name").count(),1);
    const readEdited=async()=>pa.evaluate(async({workspaceId,id,messageId})=>{
      const result=await window.qa.api.rpc("chatroom_list_messages_v1",{p_workspace_id:workspaceId,p_conversation_id:id});
      return result.messages.find(m=>m.id===messageId);
    },{workspaceId,id:group.id,messageId:edited.id});
    const beforeNoop=await readEdited();
    await openEdit();
    await saveEdit();
    const afterNoop=await readEdited();
    assert.equal(afterNoop.revision,beforeNoop.revision);
    assert.deepEqual(afterNoop.mentions,beforeNoop.mentions);
    const acknowledged=await pb.evaluate(({workspaceId,id})=>window.qa.api.rpc("chatroom_list_mentions_v1",{p_workspace_id:workspaceId,p_conversation_id:id}),{workspaceId,id:group.id});
    assert.equal(acknowledged.mentions.some(m=>m.messageId===edited.id),false);
    const pb2=await browser(await anotherSession(b),a.userId);
    const secondGroup=pb2.locator(".chatroom-conversation-row").filter({hasText:"Disposable mention group"});
    await secondGroup.waitFor();
    await openEdit();
    await editInput.fill("No mentions");
    await saveEdit();
    await receiverEdited.getByText("No mentions",{exact:false}).waitFor();
    assert.equal(await receiverEdited.locator(".chatroom-mentioned-name").count(),0);
    await openEdit();
    await editInput.fill("@Disp");
    await editDialog.getByRole("option").filter({hasText:c.userId.slice(-8)}).click();
    await saveEdit();
    await receiverEdited.locator(".chatroom-mentioned-name").waitFor();
    await pa.setViewportSize({width:390,height:844});
    await openEdit();
    await editInput.fill("");
    await editInput.fill("@Disp");
    await editDialog.getByRole("option").filter({hasText:b.userId.slice(-8)}).tap();
    await saveEdit();
    await pa.setViewportSize({width:1440,height:900});
    await groupButton.locator(".chatroom-mention-count").getByText("@1",{exact:true}).waitFor();
    await secondGroup.locator(".chatroom-mention-count").getByText("@1",{exact:true}).waitFor();
    const replaced=await pa.evaluate(({workspaceId,id})=>window.qa.api.rpc("chatroom_list_messages_v1",{p_workspace_id:workspaceId,p_conversation_id:id}),{workspaceId,id:group.id});
    const replacement=replaced.messages.find(m=>m.id===edited.id);
    assert.equal(replacement.recipientCount,edited.recipientCount);
    assert.deepEqual(replacement.mentions.map(m=>m.userId),[b.userId]);
    assert.ok(replacement.revision>edited.revision);
    await senderEdited.getByRole("button",{name:"Delete message"}).click();
    await pa.getByRole("dialog",{name:"Delete message"}).getByRole("button",{name:"Confirm deletion"}).click();
    await receiverEdited.getByText("Message deleted",{exact:false}).waitFor();
    await groupButton.locator(".chatroom-mention-count").waitFor({state:"hidden"});
    await secondGroup.locator(".chatroom-mention-count").waitFor({state:"hidden"});
    console.log("CP_CHATROOM_02A4_EDITING_PASS signed desktop/mobile edit dialog, Unicode retention, unchanged retry, removal, identity replacement and cross-session deletion indicator cleanup");
    // Navigate away so the recipient has not loaded the old mention window.
    await pb.getByRole("button",{name:"Chats",exact:true}).first().click();
    await pb.locator(".chatroom-conversation-row").filter({hasNotText:"Disposable mention group"}).first().click();
    const old=await pa.evaluate(async({workspaceId,id,target})=>{
      const args={p_workspace_id:workspaceId,p_conversation_id:id};
      const old=await window.qa.api.rpc("chatroom_send_message_v2",{...args,p_client_message_id:crypto.randomUUID(),p_body:"Old @Disposable caller",p_mentions:[{userId:target,displayName:"Disposable caller",start:4,length:18}]});
      for(let i=0;i<51;i++)await window.qa.api.rpc("chatroom_send_message_v1",{...args,p_client_message_id:crypto.randomUUID(),p_body:"Later message "+i});
      return old.message;
    },{workspaceId,id:group.id,target:b.userId});
    await groupButton.locator(".chatroom-mention-count").getByText("@1",{exact:true}).waitFor();
    await secondGroup.locator(".chatroom-mention-count").getByText("@1",{exact:true}).waitFor();
    assert.equal(await pb.locator("#chatroom-message-"+old.id).count(),0);
    await pb.getByRole("tab",{name:"@ Mentions",exact:true}).click();
    await groupButton.click();
    await pb.locator("#chatroom-message-"+old.id+".is-mention-target").waitFor();
    await secondGroup.locator(".chatroom-mention-count").waitFor({state:"hidden"});
    console.log("CP_CHATROOM_02A3_OLDER_PASS exact message beyond first 50, second signed session clears");
    await pb.getByRole("tab",{name:"All",exact:true}).click();
    // Close only the disposable Realtime socket and miss a broadcast.
    await pb2.evaluate(()=>{window.qa.sync.closeSocket();});
    const recovered=await pa.evaluate(({workspaceId,id,target})=>window.qa.api.rpc("chatroom_send_message_v2",{p_workspace_id:workspaceId,p_conversation_id:id,p_client_message_id:crypto.randomUUID(),p_body:"Recovered @Disposable caller",p_mentions:[{userId:target,displayName:"Disposable caller",start:10,length:18}]}),{workspaceId,id:group.id,target:b.userId});
    await groupButton.locator(".chatroom-mention-count").getByText("@1",{exact:true}).waitFor();
    assert.equal(await secondGroup.locator(".chatroom-mention-count").count(),0);
    await pb2.evaluate(()=>window.qa.sync.connect());
    await pb2.waitForFunction(()=>window.qa.sync.chatroomJoin?.joined===true);
    await secondGroup.locator(".chatroom-mention-count").getByText("@1",{exact:true}).waitFor({timeout:20000});
    await pb2.getByRole("tab",{name:"@ Mentions",exact:true}).click();
    await secondGroup.click();
    await pb2.locator("#chatroom-message-"+recovered.message.id+".is-mention-target").waitFor();
    await groupButton.locator(".chatroom-mention-count").waitFor({state:"hidden"});
    console.log("CP_CHATROOM_02A3_RECONNECT_PASS missed broadcast recovered on private rejoin and cross-session acknowledgement");
  }
  console.log("CP_CHATROOM_01H_SIGNED_VOICE_MESSAGE_PASS text, record, cancel, preview, actual private Storage, recipient playback, cleanup, desktop/mobile no calls");
  }
}finally{
  await Promise.allSettled(browsers.map(b=>b.close()));
  await new Promise(resolve=>server.close(resolve));
}
