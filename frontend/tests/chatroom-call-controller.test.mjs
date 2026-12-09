import test from "node:test";
import assert from "node:assert/strict";
import { CallController } from "../apps/Chatroom/ui/calls/call-controller.ts";

const id = n => "00000000-0000-4000-8000-" + String(n).padStart(12,"0");
const a=id(1),b=id(2),ae=id(3),be=id(4),cid=id(5),callId=id(6);
const date=new Date().toISOString();
const base={id:callId,conversationId:cid,callerId:a,calleeId:b,callerEndpoint:ae,calleeEndpoint:null,
  status:"ringing",createdAt:date,acceptedAt:null,connectedAt:null,endedAt:null,
  expiresAt:new Date(Date.now()+30000).toISOString(),endReason:null,durationSeconds:0};
const desc=kind=>({kind,sdp:"synthetic"});
const tick=()=>new Promise(resolve=>setImmediate(resolve));
async function until(predicate){for(let i=0;i<30;i++){if(predicate())return;await tick();}assert.fail("controller did not settle");}
function fixture({user=a,endpoint=ae,initial=null,missing=false,open=async()=>{},offer=async()=>desc("offer"),answer=async()=>desc("answer"),micBusy=false}={}){
  let row=initial,view,peerOptions,closed=0,opens=0,muted=false;
  const actions=[],signals=[],reads=[];
  const service={
    userId:user,endpointId:endpoint,
    active:async()=>{reads.push("active");if(missing)throw Error("PGRST202");return row;},
    get:async()=>{reads.push("get");return row;},
    start:async()=>{row={...base};return row;},
    action:async(_id,action)=>{
      actions.push(action);
      if(action==="accept")row={...row,status:"accepted",acceptedAt:date,calleeEndpoint:endpoint};
      else if(action==="connect")row={...row,status:"connected",connectedAt:date};
      else if(action!=="keepalive")row={...row,status:({decline:"declined",cancel:"cancelled",end:"ended",fail:"failed"})[action],endedAt:date};
      return row;
    },
    signal:async(_id,value)=>{signals.push(value);},
    signals:async()=>user===a?[desc("answer")]:[desc("offer")],
  };
  const controller=new CallController({service,onChange:value=>{view=value;},microphoneBusy:()=>micBusy,createPeer:options=>{
    peerOptions=options;opens++;
    return {open,offer,answer,
      acceptAnswer:async()=>{},setMuted:value=>{muted=value;},close:()=>{closed++;}};
  }});
  return {controller,service,actions,signals,reads,view:()=>view,opens:()=>opens,closed:()=>closed,muted:()=>muted,
    row:value=>{row=value;},connected:()=>peerOptions.onState("connected")};
}
test("inactive database does not expose controls or create a microphone",async()=>{
  const x=fixture({missing:true});try{await x.controller.initialize();await x.controller.start(cid);assert.equal(x.view().available,false);assert.equal(x.opens(),0);assert.deepEqual(x.reads,["active"]);}finally{x.controller.dispose();}
});
test("outgoing call cancellation never opens a microphone",async()=>{
  const x=fixture();try{await x.controller.initialize();await x.controller.start(cid);assert.equal(x.view().call.status,"ringing");await x.controller.finish();assert.equal(x.view().call.status,"cancelled");assert.deepEqual(x.actions,["cancel"]);assert.equal(x.opens(),0);}finally{x.controller.dispose();}
});
test("incoming decline and competing voice recording do not capture audio",async()=>{
  const x=fixture({user:b,endpoint:be,initial:base,micBusy:true});try{await x.controller.initialize();await x.controller.accept();assert.deepEqual(x.actions,[]);await x.controller.finish();assert.equal(x.view().call.status,"declined");assert.equal(x.opens(),0);}finally{x.controller.dispose();}
});
test("caller negotiates one offer, acknowledges media and supports mute and end",async()=>{
  const x=fixture();try{await x.controller.initialize();await x.controller.start(cid);x.row({...base,status:"accepted",acceptedAt:date,calleeEndpoint:be});await x.controller.refresh();await until(()=>x.signals.length===1);await tick();x.connected();await until(()=>x.view().call.status==="connected");x.controller.toggleMute();assert.equal(x.muted(),true);x.controller.toggleMute();assert.equal(x.muted(),false);await x.controller.finish();assert.equal(x.view().call.status,"ended");assert.deepEqual(x.signals,[desc("offer")]);assert.equal(x.closed(),1);}finally{x.controller.dispose();}
});
test("winning recipient answers; losing device never opens media",async()=>{
  const x=fixture({user:b,endpoint:be,initial:base});const y=fixture({user:b,endpoint:id(9),initial:{...base,status:"accepted",acceptedAt:date,calleeEndpoint:be}});
  try{await x.controller.initialize();await y.controller.initialize();assert.equal(y.opens(),0);await x.controller.accept();await until(()=>x.signals.length===1);await tick();x.connected();await until(()=>x.view().call.status==="connected");assert.deepEqual(x.signals,[desc("answer")]);}finally{x.controller.dispose();y.controller.dispose();}
});
test("cancellation during delayed media acquisition invalidates late work",async()=>{
  let resolveOpen;const x=fixture({user:b,endpoint:be,initial:base,open:()=>new Promise(resolve=>{resolveOpen=resolve;})});
  try{await x.controller.initialize();await x.controller.accept();assert.equal(x.opens(),1);await x.controller.finish();resolveOpen();await tick();assert.equal(x.view().call.status,"ended");assert.equal(x.closed(),1);assert.deepEqual(x.signals,[]);}finally{x.controller.dispose();}
});
test("lost hangup response cannot reopen the local microphone",async()=>{
  const x=fixture({user:b,endpoint:be,initial:base});try{await x.controller.initialize();await x.controller.accept();await until(()=>x.signals.length===1);x.service.action=async()=>{throw Error("network unavailable");};await x.controller.finish();await tick();await x.controller.refresh();assert.equal(x.opens(),1);assert.equal(x.closed(),1);assert.match(x.view().error,/network unavailable/);}finally{x.controller.dispose();}
});

test("session disposal invalidates pending media and prevents late reads or signaling",async()=>{
  let resolveOpen;const x=fixture({user:b,endpoint:be,initial:base,open:()=>new Promise(resolve=>{resolveOpen=resolve;})});
  try{
    await x.controller.initialize();await x.controller.accept();assert.equal(x.opens(),1);
    x.controller.dispose();const reads=x.reads.length;const view=x.view();
    resolveOpen();await tick();x.controller.hint();await x.controller.refresh();
    assert.equal(x.closed(),1);assert.deepEqual(x.signals,[]);assert.equal(x.reads.length,reads);assert.equal(x.view(),view);
  }finally{x.controller.dispose();}
});

test("zero-candidate offer or answer fails once without signaling and preserves the actionable error",async()=>{
  const message="No WebRTC network candidates were gathered by this browser. Try another supported browser or network.";
  const rejected=async()=>{throw Error(message);};
  const accepted={...base,status:"accepted",acceptedAt:date,calleeEndpoint:be};
  for(const x of [
    fixture({initial:accepted,offer:rejected}),
    fixture({user:b,endpoint:be,initial:accepted,answer:rejected}),
  ]){
    try{
      await x.controller.initialize();
      await until(()=>x.view().call?.status==="failed"&&!x.view().busy);
      await x.controller.refresh();
      assert.deepEqual(x.actions,["fail"]);
      assert.deepEqual(x.signals,[]);
      assert.equal(x.closed(),1);
      assert.equal(x.opens(),1);
      assert.equal(x.view().remote,null);
      assert.equal(x.view().error,message);
    }finally{x.controller.dispose();}
  }
});
