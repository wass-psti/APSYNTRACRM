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
  ["/frontend/vendor/react-runtime.js","frontend/vendor/react-runtime.js"],
  ["/chatroom-react-host.css","frontend/apps/Chatroom/ui/generated/chatroom-react-host.css"],
]);
const html=readFileSync("index.html","utf8");
const config=readFileSync("frontend/config.js","utf8");
const productionUrl=config.match(/SUPABASE_URL\s*=\s*['"]([^'"]+)['"]/)?.[1];
const productionKey=config.match(/SUPABASE_PUBLISHABLE_KEY\s*=\s*['"]([^'"]+)['"]/)?.[1];
assert.ok(productionUrl&&productionKey);
const originalBundle=readFileSync(files.get("/chatroom-react-host.js"),"utf8").replaceAll("../../../../vendor/react-runtime.js","/frontend/vendor/react-runtime.js");
assert.ok(originalBundle.includes(productionUrl)&&originalBundle.includes(productionKey));
const disposableBundle=originalBundle.replaceAll(productionUrl,apiUrl.origin).replaceAll(productionKey,apiKey);
assert.ok(!disposableBundle.includes(productionUrl)&&!disposableBundle.includes(productionKey));
const csp=html.match(/<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"/i)?.[1];
assert.ok(csp);
// Only disposable origin is added; production CSP is unchanged.
const localCsp=csp.replace(/connect-src ([^;]+)/,(_,sources)=>"connect-src "+sources+" "+apiUrl.origin+" "+apiUrl.origin.replace(/^http:/,"ws:"));
const server=createServer((req,res)=>{
  const reqPath=new URL(req.url,"http://127.0.0.1").pathname;const file=files.get(reqPath);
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
    let activeRpc=0;
    const api={rpc:async(name,args)=>{
      rpcNames.push(name);
      activeRpc++;
      try{return await signed("/rest/v1/rpc/"+name,args);}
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
    window.qa={sync,peers,tracks,hints,sockets,mount,api,rpcNames,get activeRpc(){return activeRpc;}};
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

try {
 const a=await signup(),b=await signup(),outsider=await signup();
 const pa=await browser(a,b.userId),pb=await browser(b,a.userId);
 await Promise.all([openChat(pa),openChat(pb)]);
 const rpc=(page,name,args)=>page.evaluate(({name,args})=>window.qa.api.rpc(name,args),{name,args});
 const direct=await rpc(pa,"chatroom_open_direct_v1",{p_workspace_id:workspaceId,p_other_user_id:b.userId});
 const scope={p_workspace_id:workspaceId,p_conversation_id:direct.id};
 const row=(page,id)=>page.locator("#chatroom-message-"+id);
 const countWrites=page=>page.evaluate(()=>window.qa.rpcNames.filter(n=>n==="chatroom_set_customization_v1").length);
 const details=async page=>{
  await page.getByRole("button",{name:"Conversation details",exact:true}).click();
  const panel=page.locator("aside.chatroom-details section.chatroom-customization");
  await panel.waitFor();await waitForReplyFixtureQuiet(page);
  assert.equal(await page.evaluate(()=>document.querySelectorAll("section.chatroom-customization").length),1,"one actual customization panel");
  assert.equal(await panel.getAttribute("aria-label"),"Customize conversation");return panel;
 };
 const close=page=>page.getByRole("button",{name:"Close details",exact:true}).click();
 const bytes=Buffer.from("M10 exact attachment bytes\0\x01");
 await pa.getByRole("textbox",{name:"Message text"}).fill("M10 original attachment");
 await pa.locator('input[aria-label="Choose attachment file"]').setInputFiles({name:"m10-original.txt",mimeType:"text/plain",buffer:bytes});
 await pa.getByRole("button",{name:"Send message",exact:true}).click();
 await pb.locator(".chatroom-message-row").filter({hasText:"M10 original attachment"}).waitFor();
 await Promise.all([waitForReplyFixtureQuiet(pa),waitForReplyFixtureQuiet(pb)]);
 const history=await rpc(pa,"chatroom_list_messages_v1",scope);
 const original=history.messages.find(m=>m.body==="M10 original attachment");
 assert.ok(original.media);
 const controls=await details(pa);
 const baseline=await countWrites(pa);
 const peerStart=await pb.evaluate(()=>window.qa.rpcNames.length);
 const violet=controls.getByRole("button",{name:"Theme Violet",exact:true});
 await violet.focus();
 await violet.press("Enter");
 await pb.locator('.chatroom-thread[data-chatroom-theme="violet"]').waitFor();
 await waitForReplyFixtureQuiet(pa);
 // Inspect the actual DOM, not a selector-picked subset: one details surface,
 // all six distinct theme buttons, one selected control and retained focus.
 const themeEvidence=await pa.evaluate(()=>{
  const panels=[...document.querySelectorAll("section.chatroom-customization")];
  return {
   panels:panels.map(p=>({visible:!!p.getClientRects().length,keys:[...p.querySelectorAll("button[data-customization-theme]")].map(b=>({key:b.dataset.customizationTheme,label:b.getAttribute("aria-label"),pressed:b.getAttribute("aria-pressed"),disabled:b.getAttribute("aria-disabled"),visible:!!b.getClientRects().length}))})),
   details:document.querySelectorAll("aside.chatroom-details").length,
   focused:document.activeElement?.dataset.customizationTheme
  };
 });
 console.log("CP_CHATROOM_M10_THEME_DOM",JSON.stringify(themeEvidence));
 assert.equal(themeEvidence.details,1);
 assert.equal(themeEvidence.panels.length,1);
 assert.equal(themeEvidence.panels[0].visible,true);
 assert.deepEqual(themeEvidence.panels[0].keys.map(x=>x.key),["default","ocean","violet","rose","teal","twilight"]);
 assert.ok(themeEvidence.panels[0].keys.every(x=>x.visible&&x.label?.startsWith("Theme ")));
 assert.deepEqual(themeEvidence.panels[0].keys.filter(x=>x.pressed==="true").map(x=>x.key),["violet"]);
 assert.equal(themeEvidence.focused,"violet","keyboard focus retained");
 const selectedTheme=pa.locator("section.chatroom-customization button[data-customization-theme=violet]");
 assert.equal(await selectedTheme.count(),1);
 assert.equal(await selectedTheme.getAttribute("aria-disabled"),"true");
 await selectedTheme.press("Enter");
 await waitForReplyFixtureQuiet(pa);
 assert.equal(await countWrites(pa),baseline+1);
 await controls.getByRole("button",{name:"Quick emoji Celebrate",exact:true}).click();
 await waitForReplyFixtureQuiet(pa);
 await controls.getByRole("combobox",{name:"Nickname participant"}).selectOption(b.userId);
 await controls.getByRole("textbox",{name:"Conversation nickname"}).fill("Project lead");
 await controls.getByRole("button",{name:"Save nickname",exact:true}).click();
 await waitForReplyFixtureQuiet(pa);
 await controls.getByRole("combobox",{name:"Reaction slot 1"}).selectOption("celebrate");
 await controls.getByRole("combobox",{name:"Reaction slot 1"}).waitFor();
 await Promise.all([waitForReplyFixtureQuiet(pa),waitForReplyFixtureQuiet(pb)]);
 assert.equal(await countWrites(pa),baseline+4);
 assert.deepEqual(await rpc(pa,"chatroom_list_messages_v1",scope),history);
 const peerCalls=await pb.evaluate(start=>window.qa.rpcNames.slice(start),peerStart);
 assert.equal(peerCalls.filter(n=>n==="chatroom_list_messages_v1"||n.startsWith("chatroom_mark_")).length,0);
 assert.ok(peerCalls.filter(n=>n==="chatroom_get_customization_v1").length<=3);
 const aState=await rpc(pa,"chatroom_get_customization_v1",scope),bState=await rpc(pb,"chatroom_get_customization_v1",scope);
 assert.equal(aState.nicknames[b.userId],"Project lead");assert.equal(bState.nicknames[b.userId],"Project lead");
 assert.equal(aState.shortcuts[0],"celebrate");assert.equal(bState.shortcuts[0],"love");
 assert.equal(bState.quickEmoji,"celebrate");
 await controls.getByRole("textbox",{name:"Conversation nickname"}).fill("My retained draft");
 const peerControls=await details(pb);
 await peerControls.getByRole("combobox",{name:"Nickname participant"}).selectOption(b.userId);
 await peerControls.getByRole("textbox",{name:"Conversation nickname"}).fill("Peer revised alias");
 const peerWrites=await countWrites(pb);
 await peerControls.getByRole("button",{name:"Save nickname",exact:true}).click();
 await controls.getByRole("status").filter({hasText:"Peer revised alias"}).waitFor();
 assert.equal(await controls.getByRole("textbox",{name:"Conversation nickname"}).inputValue(),"My retained draft");
 assert.equal(await countWrites(pa),baseline+4);
 assert.equal(await countWrites(pb),peerWrites+1);
 await close(pb);
 await close(pa);
 await pb.locator('.chatroom-thread[data-chatroom-theme="violet"]').waitFor();
 await pa.getByRole("button",{name:"Send quick emoji",exact:true}).click();
 await pb.locator(".chatroom-message-row").getByText("🎉",{exact:true}).waitFor();
 const mentionInput=pa.getByRole("textbox",{name:"Message text"});
 await mentionInput.fill("@Disp");
 await pa.getByRole("option",{name:"Disposable caller",exact:true}).waitFor();
 await mentionInput.press("Enter");
 await pa.getByRole("button",{name:"Send message",exact:true}).click();
 await pb.locator(".chatroom-message-row").filter({hasText:"@Disposable caller"}).locator(".chatroom-mentioned-name").waitFor();
 const mentioned=(await rpc(pa,"chatroom_list_messages_v1",scope)).messages.at(-1);
 assert.equal(mentioned.mentions[0].userId,b.userId);
 assert.equal(mentioned.mentions[0].displayName,"Disposable caller");
 await row(pa,original.id).getByRole("button",{name:"React to message",exact:true}).click();
 await row(pa,original.id).getByRole("button",{name:"Celebrate",exact:true}).click();
 await row(pb,original.id).getByRole("button",{name:"View 1 message reactions",exact:true}).waitFor();
 await row(pb,original.id).getByRole("button",{name:"Load attachment",exact:true}).click();
 const download=pb.waitForEvent("download");
 await row(pb,original.id).getByRole("link",{name:"Download",exact:true}).click();
 assert.deepEqual(readFileSync(await (await download).path()),bytes);
 const a2=await browser(await anotherSession(a),b.userId);
 await openChat(a2);
 await a2.locator('.chatroom-thread[data-chatroom-theme="violet"]').waitFor();
 const second=await details(a2);
 assert.equal(await second.getByRole("combobox",{name:"Reaction slot 1"}).inputValue(),"celebrate");
 await close(a2);
 for(const [page,width,theme] of [[pa,1440,"light"],[pa,1440,"dark"],[pb,390,"light"],[pb,390,"dark"]]){
  await page.setViewportSize({width,height:900});
  await page.evaluate(theme=>document.documentElement.setAttribute("data-aps-monday-theme",theme),theme);
  const pane=await details(page);
  assert.ok(await pane.evaluate(el=>el.scrollWidth-el.clientWidth<=1));
  assert.equal(await page.locator("[data-chatroom-root]").evaluate(el=>el.scrollWidth-el.clientWidth),0);
  await close(page);
  console.log("CP_CHATROOM_M10_LAYOUT_PASS",JSON.stringify({width,theme}));
 }
 for(const [name,extra] of [["chatroom_get_customization_v1",{}],["chatroom_set_customization_v1",{p_action:"theme",p_value:"rose",p_expected_version:3}]]){
  const denied=await fetch(apiUrl.origin+"/rest/v1/rpc/"+name,{method:"POST",headers:{apikey:apiKey,Authorization:"Bearer "+outsider.token,"Content-Type":"application/json"},body:JSON.stringify({...scope,...extra})});
  assert.equal((await denied.json()).code,"42501");
 }
 console.log("CP_CHATROOM_M10_CUSTOMIZATION_SIGNED_PASS",JSON.stringify({sharedTheme:true,sharedNickname:true,sharedEmoji:true,personalShortcuts:true,changedWrites:5,unchangedWrites:0,peerDraftRetained:true,canonicalMention:true,peerHistoryReads:0,exactAttachmentBytes:bytes.length,crossSession:true,outsiderDenied:true,layouts:4}));
} finally {
 await Promise.allSettled(browsers.map(b=>b.close()));
 await new Promise(resolve=>server.close(resolve));
}
