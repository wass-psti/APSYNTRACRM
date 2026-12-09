import test from "node:test";
import assert from "node:assert/strict";
import { CallService, parseCall, parseVoiceDescription } from "../apps/Chatroom/ui/calls/call-service.ts";

const id = n => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const w = id(1), user = id(2), other = id(3), endpoint = id(4), cid = id(5), callId = id(6), request = id(7);
const now = "2026-12-09T00:00:00Z";
const call = {id:callId, conversationId:cid, callerId:user, calleeId:other, callerEndpoint:endpoint,
  calleeEndpoint:null, status:"ringing", createdAt:now, acceptedAt:null, connectedAt:null,
  endedAt:null, expiresAt:"2026-12-09T00:00:30Z", endReason:null, durationSeconds:0};
const description = {kind:"offer", sdp:"v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\na=candidate:1 1 UDP 1 192.0.2.1 9 typ host\r\n"};
function fixture(response) {
  const calls = [];
  const service = new CallService({rpc:async(name,args)=>{calls.push({name,args});return {workspaceId:w,...response};}},w,user,endpoint);
  return {service,calls};
}

test("all seven RPCs preserve signed scope and endpoint correlation", async()=>{
  const x=fixture({call, calls:[call], hasMore:false, callId, stored:true, signals:[description]});
  assert.deepEqual(await x.service.active(),call);
  assert.deepEqual(await x.service.start(cid,request),call);
  assert.deepEqual(await x.service.get(callId),call);
  assert.deepEqual(await x.service.action(callId,"cancel"),call);
  assert.deepEqual(await x.service.list(null,500),{calls:[call],hasMore:false});
  await x.service.signal(callId,description);
  assert.deepEqual(await x.service.signals(callId),[description]);
  assert.deepEqual(x.calls.map(c=>c.name),["chatroom_call_active_v1","chatroom_call_start_v1","chatroom_call_get_v1",
    "chatroom_call_action_v1","chatroom_call_list_v1","chatroom_call_signal_v1","chatroom_call_signals_v1"]);
  assert.ok(x.calls.every(c=>c.args.p_workspace_id===w));
  assert.deepEqual(x.calls[1].args,{p_workspace_id:w,p_conversation_id:cid,p_request_id:request,p_endpoint_id:endpoint});
  assert.equal(x.calls[4].args.p_limit,100);
  assert.deepEqual(x.calls[5].args,{p_workspace_id:w,p_call_id:callId,p_endpoint_id:endpoint,p_kind:"offer",p_sdp:description.sdp});
});
test("null active call and stable history cursor",async()=>{
  const x=fixture({call:null,calls:[],hasMore:false});
  assert.equal(await x.service.active(),null);
  await x.service.list({createdAt:now,id:callId},10);
  assert.deepEqual(x.calls[1].args,{p_workspace_id:w,p_before:now,p_before_id:callId,p_limit:10});
});
test("foreign workspace, call identity, endpoint and participant rejected",async()=>{
  await assert.rejects(fixture({workspaceId:id(99),call}).service.active(),/different workspace/);
  await assert.rejects(fixture({call:{...call,id:id(99)}}).service.get(callId),/did not match/);
  await assert.rejects(fixture({call:{...call,callerEndpoint:id(99)}}).service.start(cid,request),/did not match/);
  assert.throws(()=>parseCall({...call,callerId:id(99)},user),/foreign call/);
});
test("invalid lifecycle responses and duplicate history rejected",async()=>{
  for(const patch of [{status:"unknown"},{status:"connected"},{endedAt:now},{status:"ended"},{durationSeconds:-1}]){
    assert.throws(()=>parseCall({...call,...patch},user));
  }
  await assert.rejects(fixture({calls:[call,call],hasMore:false}).service.list(),/Duplicate/);
});
test("audio-only ICE-complete descriptions are bounded and validated",()=>{
  assert.deepEqual(parseVoiceDescription(description),description);
  for(const sdp of ["", "v=0\r\nm=audio 9\r\n", description.sdp+"m=video 9\r\n",
    description.sdp+"m=application 9\r\n",description.sdp+"x".repeat(65536)]){
    assert.throws(()=>parseVoiceDescription({kind:"offer",sdp}));
  }
  assert.throws(()=>parseVoiceDescription({...description,kind:"candidate"}));
});
test("signal responses must confirm exact call and no excess descriptions",async()=>{
  await assert.rejects(fixture({callId:id(99),stored:true}).service.signal(callId,description),/not confirmed/);
  await assert.rejects(fixture({callId,stored:false}).service.signal(callId,description),/not confirmed/);
  await assert.rejects(fixture({callId,signals:[description,description]}).service.signals(callId),/count/);
});
