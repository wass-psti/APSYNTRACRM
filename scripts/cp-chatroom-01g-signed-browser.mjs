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
assert.ok(!disposableBundle.includes(productionUrl)&&!disposableBundle.includes(productionKey));
const csp=html.match(/<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"/i)?.[1];
assert.ok(csp);
// Only disposable origin is added; production CSP is unchanged.
const localCsp=csp.replace(/connect-src ([^;]+)/,(_,sources)=>"connect-src "+sources+" "+apiUrl.origin+" "+apiUrl.origin.replace(/^http:/,"ws:"));
const server=createServer((req,res)=>{
  const file=files.get(req.url);
  if(file){res.writeHead(200,{"Content-Type":file.endsWith(".css")?"text/css":"application/javascript"});res.end(req.url==="/chatroom-react-host.js"?disposableBundle:readFileSync(file));return;}
  res.writeHead(200,{"Content-Type":"text/html","Content-Security-Policy":localCsp});
  res.end('<!doctype html><html><head><link rel="stylesheet" href="/chatroom-react-host.css"></head><body><div id="host"></div></body></html>');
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
async function browser(session,otherUser){
  const instance=await chromium.launch({args:["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream","--autoplay-policy=document-user-activation-required"]});
  browsers.push(instance);
  const context=await instance.newContext({permissions:["microphone"],hasTouch:true,viewport:{width:1440,height:900}});
  const page=await context.newPage();
  await page.route("**/*",route=>{const url=new URL(route.request().url());return [origin,apiUrl.origin].includes(url.origin)?route.continue():route.abort();});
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
    const rpcNames=[];
    const api={rpc:(name,args)=>{rpcNames.push(name);return signed("/rest/v1/rpc/"+name,args);},context:async()=>({user_id:(await auth.getVerifiedUser()).id,workspace_id:workspaceId})};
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
    window.qa={sync,peers,tracks,hints,sockets,mount,api,rpcNames};
  },{base:apiUrl.origin,key:apiKey,session:{userId:session.userId,token:session.token},workspaceId,otherUser});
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
try{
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
}finally{
  await Promise.allSettled(browsers.map(b=>b.close()));
  await new Promise(resolve=>server.close(resolve));
}
