import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PlatformSync,SYNC_MAX_BOARD_CHANNELS,SYNC_POLL_INTERVAL_MS,SYNC_FOCUS_COOLDOWN_MS,SYNC_CONNECT_TIMEOUT_MS,SYNC_JOIN_TIMEOUT_MS,shouldResumeDeferredReconciliation}
 from '../platform-sync.js';

const uid='20000000-0000-4000-8000-000000000001';
const wid='10000000-0000-4000-8000-000000000001';
const id=n=>'30000000-0000-4000-8000-'+String(n).padStart(12,'0');
const b1=id(1),b2=id(2);
function fake(){
 const sockets=[],timeouts=new Map(),intervals=new Map();
 let next=0,time=1000000,visible=true,online=true,token='signed-jwt';
 class Socket {
  constructor(url){this.url=url;this.readyState=0;this.sent=[];sockets.push(this);}
  open(){this.readyState=1;this.onopen?.();}
  send(str){this.sent.push(JSON.parse(str));}
  emit(frame){this.onmessage?.({data:JSON.stringify(frame)});}
  close(){this.readyState=3;}
 }
 const statuses=[],invalidations=[];
 const auth={
  get isSignedIn(){return true;},get userId(){return uid;},
  async getVerifiedUser(){return {id:uid};},async token(){return token;}
 };
 const api={async context(){return {user_id:uid,workspace_id:wid};}};
 const ctl=new PlatformSync({
  auth,api,url:'https://jtlusodorfnyzgyuewkz.supabase.co',
  publishableKey:'sb_publishable_test',WebSocketImpl:Socket,now:()=>time,
  visible:()=>visible,online:()=>online,random:()=>0,
  onStatus:s=>statuses.push(s),
  onInvalidate:async event=>{invalidations.push(event);return true;},
  setTimeoutFn:(fn,ms)=>{const t=++next;timeouts.set(t,{fn,ms});return t;},
  clearTimeoutFn:t=>timeouts.delete(t),
  setIntervalFn:(fn,ms)=>{const t=++next;intervals.set(t,{fn,ms});return t;},
  clearIntervalFn:t=>intervals.delete(t)
 });
 const flush=async ms=>{
  for(const [t,item] of [...timeouts]){
   if(item.ms===ms){timeouts.delete(t);item.fn();}
  }
  await Promise.resolve();await Promise.resolve();await Promise.resolve();
 };
 const wait=async()=>{for(let i=0;i<12;i++)await Promise.resolve();};
 const join=async sock=>{
  sock.open();
  for(const frame of sock.sent.filter(m=>m[3]==='phx_join'))
   sock.emit([frame[0],frame[1],frame[2],'phx_reply',{status:'ok',response:{}}]);
  await wait();
 };
 return {ctl,sockets,statuses,invalidations,wait,flush,join,intervals,timeouts,
  setVisible:v=>{visible=v;},setOnline:v=>{online=v;},setToken:v=>{token=v;},
  advance:ms=>{time+=ms;}};
}
test('private one-socket board subscriptions use v2 protocol and signed JWT',async()=>{
 const x=fake();
 x.ctl.start({userId:uid,workspaceId:wid,boardIds:[b1,b2]});
 await x.wait();
 assert.equal(x.sockets.length,1);
 assert.match(x.sockets[0].url,/^wss:\/\/jtlusodorfnyzgyuewkz.supabase.co\/realtime\/v1\/websocket\?/);
 assert.match(x.sockets[0].url,/vsn=2\.0\.0/);
 assert.doesNotMatch(x.sockets[0].url,/signed-jwt/);
 await x.join(x.sockets[0]);
 const frames=x.sockets[0].sent.filter(m=>m[3]==='phx_join');
 assert.equal(frames.length,2);
 assert.deepEqual(frames.map(m=>m[2]).sort(),
  ['realtime:board:'+b1,'realtime:board:'+b2].sort());
 for(const frame of frames){
  assert.equal(frame[4].config.private,true);
  assert.equal(frame[4].access_token,'signed-jwt');
 }
 assert.equal(x.invalidations.length,1);
 assert.equal(x.statuses.at(-1).phase,'synchronized');
 x.ctl.stop();assert.equal(x.sockets[0].readyState,3);
});
test('events only invalidate exact authorized board scopes and debounce safely',async()=>{
 const x=fake();x.ctl.start({userId:uid,workspaceId:wid,boardIds:[b1,b2]});
 await x.wait();await x.join(x.sockets[0]);
 const sock=x.sockets[0],n=x.invalidations.length;
 const emit=(topic,change,event='board-change')=>
  sock.emit([null,null,topic,'broadcast',{event,payload:change}]);
 emit('realtime:board:'+id(3),{board_id:id(3),entity:'cell'});
 emit('realtime:board:'+b1,{board_id:b2,entity:'cell'});
 emit('realtime:board:'+b1,{board_id:b1,entity:'private_password'});
 emit('realtime:board:'+b1,{board_id:b1,entity:'cell'},'untrusted-event');
 assert.equal(x.invalidations.length,n);
 emit('realtime:board:'+b1,{board_id:b1,entity:'cell'});
 emit('realtime:board:'+b1,{board_id:b1,entity:'item'});
 emit('realtime:board:'+b2,{board_id:b2,entity:'group'});
 await x.flush(250);
 assert.equal(x.invalidations.length,n+1);
 assert.deepEqual([...x.invalidations.at(-1).boardIds].sort(),[b1,b2].sort());
 assert.equal(x.invalidations.at(-1).reason,'broadcast');
 x.ctl.stop();
});
test('unavailable socket uses only bounded visible authorized polling',async()=>{
 const x=fake();x.ctl.WebSocketImpl=null;
 x.ctl.start({userId:uid,workspaceId:wid,boardIds:[b1]});
 await x.wait();
 assert.equal(x.sockets.length,0);
 assert.equal([...x.intervals.values()].filter(v=>v.ms===SYNC_POLL_INTERVAL_MS).length,1);
 await x.ctl.pollTick(x.ctl.generation);
 assert.equal(x.invalidations.length,1);
 assert.equal(x.statuses.at(-1).phase,'synchronized');
 assert.equal(x.statuses.at(-1).transport,'polling');
 x.advance(SYNC_POLL_INTERVAL_MS);
 await x.ctl.pollTick(x.ctl.generation);
 assert.equal(x.invalidations.length,2);
 x.setVisible(false);x.advance(SYNC_POLL_INTERVAL_MS);
 await x.ctl.pollTick(x.ctl.generation);
 assert.equal(x.invalidations.length,2);
 x.ctl.stop();assert.equal(x.intervals.size,0);
});
test('a WebSocket stuck in CONNECTING is closed at the deadline and reconnects with backoff',async()=>{
 const x=fake();
 x.ctl.start({userId:uid,workspaceId:wid,boardIds:[b1]});
 await x.wait();
 const socket=x.sockets[0];
 assert.equal(socket.readyState,0);
 assert.ok([...x.timeouts.values()].some(item=>item.ms===SYNC_CONNECT_TIMEOUT_MS));
 await x.flush(SYNC_CONNECT_TIMEOUT_MS);
 assert.equal(socket.readyState,3);
 assert.equal(x.ctl.socket,null);
 assert.equal(x.statuses.at(-1).phase,'reconnecting');
 assert.ok([...x.timeouts.values()].some(item=>item.ms>0&&item.ms<SYNC_CONNECT_TIMEOUT_MS));
 x.ctl.stop();
});

test('a WebSocket that never acknowledges channel joins is closed at the join deadline',async()=>{
 const x=fake();
 x.ctl.start({userId:uid,workspaceId:wid,boardIds:[b1]});
 await x.wait();
 const socket=x.sockets[0];socket.open();
 assert.equal(x.ctl.joins.size,1);
 assert.ok([...x.timeouts.values()].some(item=>item.ms===SYNC_JOIN_TIMEOUT_MS));
 await x.flush(SYNC_JOIN_TIMEOUT_MS);
 assert.equal(socket.readyState,3);
 assert.equal(x.ctl.socket,null);
 assert.equal(x.statuses.at(-1).phase,'reconnecting');
 x.ctl.stop();
});

test('visibility pause closes socket and returns with fresh signed join',async()=>{
 const x=fake();x.ctl.start({userId:uid,workspaceId:wid,boardIds:[b1]});
 await x.wait();await x.join(x.sockets[0]);
 x.setVisible(false);x.ctl.visibilityChanged();
 assert.equal(x.sockets[0].readyState,3);
 x.setVisible(true);x.ctl.visibilityChanged();await x.wait();
 assert.equal(x.sockets.length,2);
 await x.join(x.sockets[1]);
 assert.equal(x.statuses.at(-1).phase,'synchronized');
 x.ctl.stop();
});
test('visible window focus forces authoritative reconciliation without reconnecting the active socket',async()=>{
 const x=fake();x.ctl.start({userId:uid,workspaceId:wid,boardIds:[b1]});
 await x.wait();await x.join(x.sockets[0]);
 const count=x.invalidations.length,socket=x.sockets[0];
 assert.equal(x.ctl.focusChanged(),true);
 await x.wait();
 assert.equal(x.invalidations.length,count+1);
 assert.equal(x.invalidations.at(-1).reason,'focus');
 assert.equal(x.sockets.length,1);
 assert.equal(x.ctl.focusChanged(),false,'duplicate focus events inside cooldown are coalesced');
 x.advance(SYNC_FOCUS_COOLDOWN_MS);
 assert.equal(x.ctl.focusChanged(),true);
 await x.wait();
 assert.equal(x.invalidations.length,count+2);
 assert.equal(x.sockets[0],socket);
 x.setVisible(false);
 assert.equal(x.ctl.focusChanged(),false,'hidden windows do not issue focus reads');
 x.setVisible(true);x.setOnline(false);
 assert.equal(x.ctl.focusChanged(),false,'offline windows do not issue focus reads');
 x.ctl.stop();
});
test('invalidations arriving during a signed reconciliation are queued rather than dropped',async()=>{
 const x=fake();x.ctl.start({userId:uid,workspaceId:wid,boardIds:[b1]});
 await x.wait();await x.join(x.sockets[0]);
 let release;
 const gate=new Promise(resolve=>{release=resolve;});
 x.ctl.onInvalidate=async event=>{
  x.invalidations.push(event);
  if(event.reason==='focus')await gate;
  return true;
 };
 const count=x.invalidations.length;
 const pending=x.ctl.syncNow('focus',[]);
 await Promise.resolve();
 assert.equal(x.ctl.inFlight,true);
 assert.equal(await x.ctl.syncNow('broadcast',[b1]),false);
 assert.equal(x.ctl.queuedSync.reason,'broadcast');
 release();await pending;await x.wait();
 assert.equal(x.invalidations.length,count+2);
 assert.equal(x.invalidations[count].reason,'focus');
 assert.equal(x.invalidations[count+1].reason,'broadcast');
 assert.deepEqual(x.invalidations.at(-1).boardIds,[b1]);
 assert.equal(x.ctl.queuedSync,null);
 x.ctl.stop();
});
test('token rotation updates private channels in-band without exposing tokens in URLs',async()=>{
 const x=fake();x.ctl.start({userId:uid,workspaceId:wid,boardIds:[b1]});
 await x.wait();await x.join(x.sockets[0]);
 const sock=x.sockets[0];
 x.setToken('rotated-jwt');
 await x.ctl.tickHeartbeat(sock,x.ctl.generation);
 const updates=sock.sent.filter(m=>m[3]==='access_token');
 assert.equal(updates.length,1);
 assert.equal(updates[0][4].access_token,'rotated-jwt');
 assert.doesNotMatch(sock.url,/rotated-jwt/);
 x.ctl.stop();
});
test('channel authorization failure does not claim synchronization and triggers backoff',async()=>{
 const x=fake();x.ctl.start({userId:uid,workspaceId:wid,boardIds:[b1]});
 await x.wait();const sock=x.sockets[0];sock.open();
 const frame=sock.sent.find(m=>m[3]==='phx_join');
 sock.emit([frame[0],frame[1],frame[2],'phx_reply',{status:'error',response:{reason:'denied'}}]);
 assert.equal(x.statuses.at(-1).phase,'reconnecting');
 assert.equal(x.invalidations.length,0);
 assert.equal(x.sockets[0].readyState,3);
 x.ctl.stop();
});
test('missed heartbeat acknowledgments trigger bounded reconnection',async()=>{
 const x=fake();x.ctl.start({userId:uid,workspaceId:wid,boardIds:[b1]});
 await x.wait();await x.join(x.sockets[0]);
 const socket=x.sockets[0],gen=x.ctl.generation;
 await x.ctl.tickHeartbeat(socket,gen);
 assert.equal(x.ctl.heartbeatsPending,1);
 const heartbeat=socket.sent.at(-1);
 assert.equal(heartbeat[3],'heartbeat');
 socket.emit([null,heartbeat[1],'phoenix','phx_reply',{status:'ok',response:{}}]);
 assert.equal(x.ctl.heartbeatsPending,0);
 await x.ctl.tickHeartbeat(socket,gen);
 await x.ctl.tickHeartbeat(socket,gen);
 assert.equal(x.ctl.heartbeatsPending,2);
 await x.ctl.tickHeartbeat(socket,gen);
 assert.equal(x.ctl.heartbeatsPending,0);
 assert.equal(socket.readyState,3);
 assert.equal(x.statuses.at(-1).phase,'reconnecting');
 x.ctl.stop();
});
test('subscription counts stay bounded and stop disposes socket/timers',async()=>{
 const x=fake();
 x.ctl.start({userId:uid,workspaceId:wid,
  boardIds:Array.from({length:50},(_,i)=>id(i+1))});
 await x.wait();x.sockets[0].open();
 assert.equal(x.sockets[0].sent.filter(m=>m[3]==='phx_join').length,SYNC_MAX_BOARD_CHANNELS);
 x.ctl.stop();assert.equal(x.intervals.size,0);
 assert.equal(x.sockets[0].readyState,3);
});
test('TimeTracker deferred startup reconciliation recovers immediately when its read completes',async()=>{
 const x=fake();let readBusy=true;
 x.ctl.onInvalidate=async event=>{
  x.invalidations.push(event);
  return !readBusy;
 };
 x.ctl.start({userId:uid,workspaceId:wid,boardIds:[b1]});
 await x.wait();await x.join(x.sockets[0]);
 assert.equal(x.statuses.at(-1).phase,'reconnecting');
 assert.equal(x.statuses.at(-1).detail,'Pending authoritative reconciliation');
 readBusy=false;
 if(shouldResumeDeferredReconciliation(x.ctl.lastStatus,{blocked:readBusy}))
  await x.ctl.syncNow('manual',[]);
 await x.wait();
 assert.equal(x.statuses.at(-1).phase,'synchronized');
 assert.equal(x.invalidations.at(-1).reason,'manual');
 x.ctl.stop();
});

test('deferred initial reconciliation resumes only after the blocking read is clear',()=>{
 const deferred={phase:'reconnecting',detail:'Pending authoritative reconciliation'};
 assert.equal(shouldResumeDeferredReconciliation(deferred),true);
 assert.equal(shouldResumeDeferredReconciliation(deferred,{blocked:true}),false);
 assert.equal(shouldResumeDeferredReconciliation({...deferred,detail:'Realtime connection attempt timed out'}),false);
 assert.equal(shouldResumeDeferredReconciliation({...deferred,phase:'synchronized'}),false);
});

test('frontend integration preserves signed state, edits and background-independent status',()=>{
 const app=readFileSync('frontend/app.js','utf8');
 const index=readFileSync('index.html','utf8');
 const css=readFileSync('frontend/platform-sync.css','utf8');
 assert.match(app,/const platformSync=new PlatformSync/);
 assert.match(app,/function reconcilePlatformSync\(/);
 assert.match(app,/function platformSyncEditInProgress\(/);
 assert.match(app,/root\.querySelector\('\.aps-sync'\)/);
 assert.match(app,/if\(platformSyncEditInProgress\(\)\)return false/);
 assert.match(app,/shouldResumeDeferredReconciliation\(platformSync\.lastStatus/);
 assert.match(app,/void platformSync\.syncNow\('manual',\[\]\)/);
 assert.match(app,/if\(state\.context&&auth\.isSignedIn&&!state\.workspaceTransitionPending\)platformSync\.start/);
 const logout=app.split("case 'logout':{")[1];
 assert.ok(logout,'Logout handler must exist');
 assert.match(logout,/closeWorkspacePanels\(\);clearBulkActivation\(\);platformSync\.stop\(\)/);
 const expired=app.split('auth.onExpired=()=>{')[1];
 assert.ok(expired,'Session-expiration cleanup must exist');
 assert.match(expired,/closeWorkspacePanels\(\);state\.context=null/);
 assert.match(app,/state\.userRoleData=null;state\.systemAdminData=null;state\.systemAdminError='';state\.boards=\[\];platformSync\.stop\(\)/);
 assert.match(index,/wss:\/\/jtlusodorfnyzgyuewkz.supabase.co/);
 assert.match(index,/frontend\/platform-sync.css/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
 assert.match(css,/\[data-sync-state="synchronized"\]/);
 assert.match(css,/\.aps-sync-orbit/);
 assert.doesNotMatch(css,/WebGL|canvas|will-change/);
});

test('bulk import summary broadcast invalidates the authorized board once',async()=>{
 const x=fake();
 x.ctl.start({userId:uid,workspaceId:wid,boardIds:[b1,b2]});
 await x.wait();
 await x.join(x.sockets[0]);
 const n=x.invalidations.length;
 x.sockets[0].emit([null,null,'realtime:board:'+b1,'broadcast',{
  event:'board-change',
  payload:{board_id:b1,entity:'board',entity_id:b1,item_id:null,
   action:'BULK_IMPORT',actor_id:uid,change_count:1500}
 }]);
 await x.flush(250);
 assert.equal(x.invalidations.length,n+1);
 assert.deepEqual(x.invalidations.at(-1).boardIds,[b1]);
 assert.equal(x.invalidations.at(-1).reason,'broadcast');
 x.ctl.stop();
});

test('Chatroom joins one private user topic on the existing signed socket',async()=>{
 const x=fake(),received=[];
 x.ctl.start({userId:uid,workspaceId:wid,boardIds:[b1]});
 const dispose=x.ctl.subscribePrivateTopic('chatroom:user:'+uid,event=>received.push(event),{userId:uid,workspaceId:wid});
 await x.wait();await x.join(x.sockets[0]);
 const socket=x.sockets[0],topic='realtime:chatroom:user:'+uid;
 assert.equal(x.sockets.length,1);
 const frame=socket.sent.find(m=>m[2]===topic&&m[3]==='phx_join');
 assert.ok(frame);
 assert.equal(frame[4].config.private,true);
 assert.equal(frame[4].access_token,'signed-jwt');
 socket.emit([null,null,topic,'broadcast',{event:'chatroom-change',payload:{conversation_id:b2,kind:'message',sequence:1,body:'not trusted'}}]);
 assert.deepEqual(received,[{conversation_id:b2,kind:'message',sequence:1}]);
 socket.emit([null,null,'realtime:chatroom:user:'+id(9),'broadcast',{event:'chatroom-change',payload:{conversation_id:b2,kind:'message',sequence:2}}]);
 assert.equal(received.length,1);
 x.setToken('rotated-token');await x.ctl.tickHeartbeat(socket,x.ctl.generation);
 assert.ok(socket.sent.some(m=>m[2]===topic&&m[3]==='access_token'&&m[4].access_token==='rotated-token'));
 dispose();
 assert.ok(socket.sent.some(m=>m[2]===topic&&m[3]==='phx_leave'));
 assert.equal(socket.readyState,1);
 x.ctl.stop();
});
test('Chatroom subscription refusal preserves board transport',async()=>{
 const x=fake();x.ctl.start({userId:uid,workspaceId:wid,boardIds:[b1]});
 x.ctl.subscribePrivateTopic('chatroom:user:'+uid,()=>{},{userId:uid,workspaceId:wid});
 await x.wait();const socket=x.sockets[0];socket.open();
 for(const m of socket.sent.filter(m=>m[3]==='phx_join')){
  socket.emit([m[0],m[1],m[2],'phx_reply',{status:m[2].startsWith('realtime:board:')?'ok':'error'}]);
 }
 await x.wait();
 assert.equal(socket.readyState,1);
 assert.equal(x.ctl.joined.size,1);
 x.ctl.stop();
});

// Supabase protocol-v2 server User Broadcast (0x04) carries JSON in a binary frame.
function chatroomBinaryFrame(topic,event,payload,{encoding=1,metadata={id:id(8)}}={}){
 const encode=value=>new TextEncoder().encode(value);
 const topicBytes=encode(topic),eventBytes=encode(event),metadataBytes=encode(JSON.stringify(metadata));
 const body=encode(JSON.stringify(payload));
 const header=new Uint8Array([4,topicBytes.length,eventBytes.length,metadataBytes.length,encoding]);
 const frame=new Uint8Array(header.length+topicBytes.length+eventBytes.length+metadataBytes.length+body.length);
 let offset=0;
 for(const part of [header,topicBytes,eventBytes,metadataBytes,body]){frame.set(part,offset);offset+=part.length;}
 return frame.buffer;
}
test('Chatroom handles production v2 binary JSON message and receipt invalidations',async()=>{
 const x=fake(),received=[];
 x.ctl.start({userId:uid,workspaceId:wid,boardIds:[b1]});
 const dispose=x.ctl.subscribePrivateTopic('chatroom:user:'+uid,event=>received.push(event),{userId:uid,workspaceId:wid});
 await x.wait();await x.join(x.sockets[0]);
 const socket=x.sockets[0],topic='realtime:chatroom:user:'+uid;
 const hint={conversation_id:b2,kind:'message',sequence:8};
 const emit=(frame)=>socket.onmessage?.({data:frame});
 emit(chatroomBinaryFrame(topic,'chatroom-change',{...hint,body:'not trusted'}));
 assert.deepEqual(received,[hint],'documented production binary frame must invoke the existing Chatroom invalidation path');
 assert.equal(socket.binaryType,'arraybuffer');
 emit(chatroomBinaryFrame(topic,'chatroom-change',{...hint,kind:'receipt',sequence:8}));
 assert.deepEqual(received,[hint,{...hint,kind:'receipt'}]);
 assert.ok(received.every(Object.isFrozen));
 // Existing exact identity, topic, event and payload checks also govern binary frames.
 emit(chatroomBinaryFrame('realtime:chatroom:user:'+id(9),'chatroom-change',hint));
 emit(chatroomBinaryFrame('realtime:board:'+b1,'board-change',{board_id:b1,entity:'cell'}));
 emit(chatroomBinaryFrame(topic,'untrusted-event',hint));
 emit(chatroomBinaryFrame(topic,'chatroom-change',{...hint,conversation_id:'invalid'}));
 emit(chatroomBinaryFrame(topic,'chatroom-change',{...hint,kind:'unknown'}));
 emit(chatroomBinaryFrame(topic,'chatroom-change',{...hint,sequence:-1}));
 emit(chatroomBinaryFrame(topic,'chatroom-change',{...hint,sequence:1.5}));
 emit(chatroomBinaryFrame(topic,'chatroom-change',hint,{encoding:0}));
 emit(new Uint8Array([4,200,20,0,1,1]).buffer);
 emit(new Uint8Array([4,1,1]).buffer);
 emit(chatroomBinaryFrame(topic,'chatroom-change',hint).slice(0,-2));
 assert.equal(received.length,2);
 const n=x.invalidations.length;await x.flush(250);assert.equal(x.invalidations.length,n+1);
 assert.deepEqual(x.invalidations.at(-1).boardIds,[b1]);
 // Unsubscribed and stale socket deliveries are ignored.
 dispose();emit(chatroomBinaryFrame(topic,'chatroom-change',hint));
 assert.equal(received.length,2);
 x.ctl.stop();
});

test('Chatroom reaction hints are isolated and strip payload data',async()=>{
 const x=fake(),received=[];
 x.ctl.start({userId:uid,workspaceId:wid,boardIds:[b1]});
 x.ctl.subscribePrivateTopic('chatroom:user:'+uid,event=>received.push(event),{userId:uid,workspaceId:wid});
 await x.wait();await x.join(x.sockets[0]);
 const socket=x.sockets[0],topic='realtime:chatroom:user:'+uid;
 const hint={conversation_id:b2,kind:'reaction',sequence:8};
 socket.onmessage?.({data:chatroomBinaryFrame(topic,'chatroom-change',{...hint,entries:['untrusted']})});
 socket.onmessage?.({data:chatroomBinaryFrame(topic,'chatroom-change',{...hint,sequence:0})});
 assert.deepEqual(received,[hint]);
 x.ctl.stop();
});
test('Chatroom archive hints use the existing private topic without message content',async()=>{
 const x=fake(),received=[];
 x.ctl.start({userId:uid,workspaceId:wid,boardIds:[b1]});
 x.ctl.subscribePrivateTopic('chatroom:user:'+uid,event=>received.push(event),{userId:uid,workspaceId:wid});
 await x.wait();await x.join(x.sockets[0]);
 const socket=x.sockets[0],topic='realtime:chatroom:user:'+uid;
 const hint={conversation_id:b2,kind:'archive',sequence:0};
 socket.onmessage?.({data:chatroomBinaryFrame(topic,'chatroom-change',{...hint,archived:true,userId:uid})});
 assert.deepEqual(received,[hint]);
 x.ctl.stop();
});
test('Chatroom mute and unread invalidations are personal metadata only',async()=>{
 const x=fake(),received=[];
 x.ctl.start({userId:uid,workspaceId:wid,boardIds:[b1]});
 x.ctl.subscribePrivateTopic('chatroom:user:'+uid,event=>received.push(event),{userId:uid,workspaceId:wid});
 await x.wait();await x.join(x.sockets[0]);
 const socket=x.sockets[0],topic='realtime:chatroom:user:'+uid;
 const expected=['mute','unread'].map(kind=>({conversation_id:b2,kind,sequence:0}));
 for(const hint of expected)socket.onmessage?.({data:chatroomBinaryFrame(topic,'chatroom-change',{...hint,manualUnread:true,muteUntil:'forever'})});
 assert.deepEqual(received,expected);
 x.ctl.stop();
});
test('INTRACOM receives normalized activity and personal-state invalidations on the existing private topic',async()=>{
 const x=fake(),received=[];
 x.ctl.start({userId:uid,workspaceId:wid,boardIds:[b1]});
 const dispose=x.ctl.subscribePrivateTopic('chatroom:user:'+uid,event=>received.push(event),{userId:uid,workspaceId:wid});
 await x.wait();await x.join(x.sockets[0]);
 const socket=x.sockets[0],topic='realtime:chatroom:user:'+uid;
 const activity={thread_id:b2,event_version:3,change_type:'activity'};
 const personal={thread_id:b2,event_version:3,change_type:'personal-state'};
 socket.emit([null,null,topic,'broadcast',{event:'intracom-change',payload:{...activity,body:'not trusted'}}]);
 assert.deepEqual(received,[{kind:'intracom',...activity}]);
 socket.onmessage?.({data:chatroomBinaryFrame(topic,'intracom-change',personal)});
 assert.deepEqual(received,[{kind:'intracom',...activity},{kind:'intracom',...personal}]);
 assert.ok(received.every(Object.isFrozen));
 socket.emit([null,null,'realtime:chatroom:user:'+id(9),'broadcast',{event:'intracom-change',payload:activity}]);
 socket.emit([null,null,topic,'broadcast',{event:'intracom-change',payload:{...activity,thread_id:'invalid'}}]);
 socket.emit([null,null,topic,'broadcast',{event:'intracom-change',payload:{...activity,event_version:0}}]);
 socket.emit([null,null,topic,'broadcast',{event:'intracom-change',payload:{...activity,event_version:1.5}}]);
 socket.emit([null,null,topic,'broadcast',{event:'intracom-change',payload:{...activity,change_type:'unknown'}}]);
 socket.onmessage?.({data:chatroomBinaryFrame(topic,'untrusted-event',activity)});
 socket.onmessage?.({data:chatroomBinaryFrame(topic,'intracom-change',activity,{encoding:0})});
 assert.equal(received.length,2,'foreign topics, invalid versions and unsupported events are ignored');
 dispose();
 socket.emit([null,null,topic,'broadcast',{event:'intracom-change',payload:activity}]);
 assert.equal(received.length,2,'unsubscribed callbacks do not receive later events');
 x.ctl.stop();
});

test('Retired Chatroom call hints are ignored while messaging continues',async()=>{
 const x=fake(),received=[];
 x.ctl.start({userId:uid,workspaceId:wid,boardIds:[b1]});
 const dispose=x.ctl.subscribePrivateTopic('chatroom:user:'+uid,event=>received.push(event),{userId:uid,workspaceId:wid});
 await x.wait();await x.join(x.sockets[0]);
 const socket=x.sockets[0],topic='realtime:chatroom:user:'+uid;
 assert.equal(x.sockets.length,1);
 const state={call_id:id(7),kind:'call-state'};
 const signal={call_id:id(7),kind:'call-signal'};
 socket.emit([null,null,topic,'broadcast',{event:'chatroom-call',payload:{...state,sdp:'not trusted',conversation_id:b2}}]);
 socket.onmessage?.({data:chatroomBinaryFrame(topic,'chatroom-call',{...signal,sdp:'not trusted'})});
 assert.deepEqual(received,[]);
 for(const bad of [{call_id:'bad',kind:'call-state'},{call_id:id(7),kind:'message'},{conversation_id:b2,kind:'call-state'}]){
  socket.onmessage?.({data:chatroomBinaryFrame(topic,'chatroom-call',bad)});
 }
 socket.onmessage?.({data:chatroomBinaryFrame('realtime:chatroom:user:'+id(9),'chatroom-call',state)});
 socket.onmessage?.({data:chatroomBinaryFrame(topic,'chatroom-change',state)});
 assert.equal(received.length,0);
 const message={conversation_id:b2,kind:'message',sequence:4};
 socket.onmessage?.({data:chatroomBinaryFrame(topic,'chatroom-change',message)});
 assert.deepEqual(received,[message]);
 const n=x.invalidations.length;await x.flush(250);assert.equal(x.invalidations.length,n);
 dispose();
 socket.onmessage?.({data:chatroomBinaryFrame(topic,'chatroom-call',state)});
 assert.equal(received.length,1);
 x.ctl.stop();
});

test('Chatroom successful rejoin requests recovery exactly once for the same signed scope',async()=>{
 const x=fake();let recoveries=0;
 x.ctl.start({userId:uid,workspaceId:wid,boardIds:[b1]});
 const dispose=x.ctl.subscribePrivateTopic('chatroom:user:'+uid,()=>{},{
  userId:uid,workspaceId:wid,onReconnect:()=>recoveries++
 });
 await x.wait();await x.join(x.sockets[0]);
 assert.equal(recoveries,0);
 x.ctl.closeSocket();await x.ctl.connect();await x.wait();
 await x.join(x.sockets[1]);assert.equal(recoveries,1);
 const frame=x.sockets[1].sent.find(m=>m[2]==='realtime:chatroom:user:'+uid&&m[3]==='phx_join');
 x.sockets[1].emit([frame[0],frame[1],frame[2],'phx_reply',{status:'ok'}]);
 assert.equal(recoveries,1);
 dispose();x.ctl.closeSocket();await x.ctl.connect();await x.wait();
 await x.join(x.sockets[2]);assert.equal(recoveries,1);
 x.ctl.stop();
});

test('Chatroom pin hints are scoped positive-sequence invalidations only',async()=>{
 const x=fake(),received=[];
 x.ctl.start({userId:uid,workspaceId:wid,boardIds:[b1]});
 x.ctl.subscribePrivateTopic('chatroom:user:'+uid,event=>received.push(event),{userId:uid,workspaceId:wid});
 await x.wait();await x.join(x.sockets[0]);
 const socket=x.sockets[0],topic='realtime:chatroom:user:'+uid;
 const hint={conversation_id:b2,kind:'pin',sequence:8};
 socket.onmessage?.({data:chatroomBinaryFrame(topic,'chatroom-change',{...hint,body:'untrusted'})});
 socket.onmessage?.({data:chatroomBinaryFrame(topic,'chatroom-change',{...hint,sequence:0})});
 assert.deepEqual(received,[hint]);x.ctl.stop();
});

test('Chatroom customization hints contain no user data and accept empty conversations',async()=>{
 const x=fake(),received=[];
 x.ctl.start({userId:uid,workspaceId:wid,boardIds:[b1]});
 x.ctl.subscribePrivateTopic('chatroom:user:'+uid,event=>received.push(event),{userId:uid,workspaceId:wid});
 await x.wait();await x.join(x.sockets[0]);
 const socket=x.sockets[0],topic='realtime:chatroom:user:'+uid;
 const hint={conversation_id:b2,kind:'customization',sequence:0};
 socket.onmessage?.({data:chatroomBinaryFrame(topic,'chatroom-change',{...hint,nickname:'not trusted'})});
 socket.onmessage?.({data:chatroomBinaryFrame('realtime:chatroom:user:'+id(9),'chatroom-change',hint)});
 socket.onmessage?.({data:chatroomBinaryFrame(topic,'chatroom-change',{...hint,sequence:-1})});
 assert.deepEqual(received,[hint]);x.ctl.stop();
});

test('Chatroom poll hints are scoped positive-sequence invalidations only',async()=>{
 const x=fake(),received=[];
 x.ctl.start({userId:uid,workspaceId:wid,boardIds:[b1]});
 x.ctl.subscribePrivateTopic('chatroom:user:'+uid,event=>received.push(event),{userId:uid,workspaceId:wid});
 await x.wait();await x.join(x.sockets[0]);
 const socket=x.sockets[0],topic='realtime:chatroom:user:'+uid;
 const hint={conversation_id:b2,kind:'poll',sequence:8};
 socket.onmessage?.({data:chatroomBinaryFrame(topic,'chatroom-change',{...hint,body:'untrusted'})});
 socket.onmessage?.({data:chatroomBinaryFrame(topic,'chatroom-change',{...hint,sequence:0})});
 assert.deepEqual(received,[hint]);x.ctl.stop();
});

test('Chatroom album hints are scoped positive-sequence invalidations only',async()=>{
 const x=fake(),received=[];
 x.ctl.start({userId:uid,workspaceId:wid,boardIds:[b1]});
 x.ctl.subscribePrivateTopic('chatroom:user:'+uid,event=>received.push(event),{userId:uid,workspaceId:wid});
 await x.wait();await x.join(x.sockets[0]);
 const socket=x.sockets[0],topic='realtime:chatroom:user:'+uid;
 const hint={conversation_id:b2,kind:'album',sequence:8};
 socket.onmessage?.({data:chatroomBinaryFrame(topic,'chatroom-change',{...hint,body:'untrusted'})});
 socket.onmessage?.({data:chatroomBinaryFrame(topic,'chatroom-change',{...hint,sequence:0})});
 assert.deepEqual(received,[hint]);x.ctl.stop();
});

test('Chatroom identity hints accept zero sequence and strip payload data',async()=>{
 const x=fake(),received=[];
 x.ctl.start({userId:uid,workspaceId:wid,boardIds:[b1]});
 x.ctl.subscribePrivateTopic('chatroom:user:'+uid,event=>received.push(event),{userId:uid,workspaceId:wid});
 await x.wait();await x.join(x.sockets[0]);
 const socket=x.sockets[0],topic='realtime:chatroom:user:'+uid;
 const hint={conversation_id:b2,kind:'identity',sequence:0};
 socket.onmessage?.({data:chatroomBinaryFrame(topic,'chatroom-change',{...hint,body:'untrusted'})});
 socket.onmessage?.({data:chatroomBinaryFrame(topic,'chatroom-change',{...hint,sequence:-1})});
 assert.deepEqual(received,[hint]);x.ctl.stop();
});

// Global auto-refresh regression cases. Existing signed scope and read contracts remain unchanged.
test('moving between already subscribed boards does not reconnect or reauthorize',async()=>{
 const x=fake(),boards=Array.from({length:30},(_,i)=>id(i+1));
 x.ctl.start({userId:uid,workspaceId:wid,boardIds:boards});
 await x.wait();await x.join(x.sockets[0]);
 const socket=x.sockets[0],generation=x.ctl.generation,count=x.invalidations.length;
 for(let i=1;i<=20;i++){
  x.ctl.start({userId:uid,workspaceId:wid,boardIds:boards,priorityBoardId:boards[i]});
  await x.wait();
  if(x.sockets.at(-1).readyState===0)await x.join(x.sockets.at(-1));
 }
 assert.equal(x.sockets.length,1);
 assert.equal(x.ctl.generation,generation);
 assert.equal(x.ctl.socket,socket);
 assert.equal(x.invalidations.length,count);
 // A board outside the authorized subscription window must still be joined.
 x.ctl.start({userId:uid,workspaceId:wid,boardIds:boards,priorityBoardId:boards[29]});
 await x.wait();await x.join(x.sockets.at(-1));
 assert.equal(x.sockets.length,2);
 assert.ok(x.ctl.joined.has(boards[29]));
 x.ctl.stop();
});
test('resume and focus from the same foreground transition issue one initial signed reconciliation',async()=>{
 const x=fake();x.ctl.start({userId:uid,workspaceId:wid,boardIds:[b1]});
 await x.wait();await x.join(x.sockets[0]);
 x.setVisible(false);x.ctl.visibilityChanged();
 const count=x.invalidations.length;
 x.setVisible(true);x.ctl.visibilityChanged();x.ctl.focusChanged();await x.wait();
 assert.equal(x.invalidations.length,count+1);
 assert.equal(x.invalidations.at(-1).reason,'visible');
 // Keep post-join catch-up to close the subscribe/read gap.
 await x.join(x.sockets.at(-1));assert.equal(x.invalidations.length,count+2);
 x.ctl.stop();
});
test('a later poll cannot replace a queued role-refresh reason',async()=>{
 const x=fake();x.ctl.start({userId:uid,workspaceId:wid,boardIds:[b1]});await x.wait();await x.join(x.sockets[0]);
 let release;const gate=new Promise(resolve=>{release=resolve;});
 x.ctl.onInvalidate=async event=>{x.invalidations.push(event);if(event.reason==='broadcast')await gate;return true;};
 const pending=x.ctl.syncNow('broadcast',[b1]);
 await x.ctl.syncNow('cross-tab',[]);await x.ctl.syncNow('poll',[]);
 release();await pending;await x.wait();
 assert.equal(x.invalidations.at(-1).reason,'cross-tab');x.ctl.stop();
});
test('transient signed read failures preserve queued work and honor retry-after',async()=>{
 const x=fake();x.ctl.start({userId:uid,workspaceId:wid,boardIds:[b1]});await x.wait();await x.join(x.sockets[0]);
 let calls=0;x.ctl.onInvalidate=async()=>{calls++;throw Object.assign(Error('rate limited'),{status:429,retryAfterMs:60000});};
 await x.ctl.syncNow('broadcast',[b1]);
 for(let i=0;i<10;i++)await x.ctl.syncNow('broadcast',[b1]);
 assert.equal(calls,1);assert.equal(x.statuses.at(-1).phase,'error');
 x.advance(30000);await x.ctl.pollTick(x.ctl.generation);assert.equal(calls,1);
 x.ctl.onInvalidate=async event=>{calls++;x.invalidations.push(event);return true;};
 x.advance(30000);await x.flush(60000);await x.wait();
 assert.equal(calls,2);assert.equal(x.statuses.at(-1).phase,'synchronized');
 x.ctl.stop();assert.equal(x.timeouts.size,0);
});

test('binary board events and cross-window hints share one bounded signed read',async()=>{
 const x=fake();x.ctl.start({userId:uid,workspaceId:wid,boardIds:[b1,b2]});await x.wait();await x.join(x.sockets[0]);
 const count=x.invalidations.length,socket=x.sockets[0];
 for(let i=0;i<100;i++){
  x.ctl.requestHint(b1);
  socket.onmessage({data:chatroomBinaryFrame('realtime:board:'+b1,'board-change',{board_id:b1,entity:'cell'})});
 }
 // Malformed or unjoined board events must not enter the batch.
 socket.onmessage({data:chatroomBinaryFrame('realtime:board:'+id(9),'board-change',{board_id:id(9),entity:'cell'})});
 socket.onmessage({data:chatroomBinaryFrame('realtime:board:'+b2,'board-change',{board_id:b1,entity:'cell'})});
 await x.flush(250);
 assert.equal(x.invalidations.length,count+1);
 assert.deepEqual(x.invalidations.at(-1).boardIds,[b1]);
 x.advance(100);x.ctl.requestHint(b1);x.ctl.requestHint(b2);x.ctl.requestHint(null);
 await x.flush(250);assert.equal(x.invalidations.length,count+1);
 x.advance(900);await x.flush(900);
 assert.equal(x.invalidations.length,count+2);assert.equal(x.invalidations.at(-1).reason,'cross-tab');
 x.ctl.stop();
});

test('frequent targeted broadcasts do not postpone the full periodic reconciliation',async()=>{
 const x=fake();x.ctl.start({userId:uid,workspaceId:wid,boardIds:[b1,b2]});await x.wait();await x.join(x.sockets[0]);
 for(let i=0;i<3;i++){x.advance(30000);await x.ctl.syncNow('broadcast',[b1]);}
 await x.ctl.pollTick(x.ctl.generation);
 assert.equal(x.invalidations.at(-1).reason,'poll');x.ctl.stop();
});

test('hidden, offline and stopped scopes do not issue delayed recovery reads',async()=>{
 const x=fake();x.ctl.start({userId:uid,workspaceId:wid,boardIds:[b1]});await x.wait();await x.join(x.sockets[0]);
 let calls=0;
 x.ctl.onInvalidate=async()=>{calls++;throw Object.assign(Error('network'),{status:503});};
 await x.ctl.syncNow('broadcast',[b1]);assert.equal(calls,1);
 x.setVisible(false);x.ctl.visibilityChanged();
 x.advance(30000);await x.flush(30000);assert.equal(calls,1);
 x.ctl.onInvalidate=async()=>{calls++;return true;};
 x.setVisible(true);x.ctl.visibilityChanged();await x.wait();assert.equal(calls,2);
 x.ctl.requestHint(b1);x.ctl.stop();await x.flush(250);assert.equal(calls,2);
 assert.equal(x.timeouts.size,0);
});

test('manual verification remains available during automatic backoff',async()=>{
 const x=fake();x.ctl.start({userId:uid,workspaceId:wid,boardIds:[b1]});await x.wait();await x.join(x.sockets[0]);
 x.ctl.onInvalidate=async()=>{throw Object.assign(Error('timeout'),{status:408});};
 await x.ctl.syncNow('broadcast',[b1]);
 x.ctl.onInvalidate=async event=>{x.invalidations.push(event);return true;};
 assert.equal(await x.ctl.syncNow('manual',[]),true);
 assert.equal(x.ctl.retryAt,0);assert.equal(x.ctl.retryTimer,null);x.ctl.stop();
});

test('cross-window bursts of many distinct board IDs collapse into one full reconciliation',async()=>{
 const x=fake();x.ctl.start({userId:uid,workspaceId:wid,boardIds:[b1]});await x.wait();await x.join(x.sockets[0]);
 for(let i=1;i<=1000;i++)x.ctl.requestHint(id(i));
 assert.equal(x.ctl.pending.size,0);
 await x.flush(250);
 assert.equal(x.invalidations.at(-1).reason,'cross-tab');
 assert.deepEqual(x.invalidations.at(-1).boardIds,[]);
 x.ctl.stop();
});

test('an unrelated targeted hint cannot dismiss a deferred full role reconciliation',async()=>{
 const x=fake();x.ctl.start({userId:uid,workspaceId:wid,boardIds:[b1,b2]});
 await x.wait();await x.join(x.sockets[0]);
 x.ctl.onInvalidate=async event=>{x.invalidations.push(event);return event.reason==='broadcast';};
 await x.ctl.syncNow('cross-tab',[]);
 assert.equal(x.ctl.lastStatus.detail,'Pending authoritative reconciliation');
 await x.ctl.syncNow('broadcast',[b2]);
 assert.equal(x.invalidations.at(-1).reason,'cross-tab');
 assert.equal(x.ctl.lastStatus.detail,'Pending authoritative reconciliation');
 x.ctl.onInvalidate=async()=>true;
 await x.ctl.syncNow('focus',[]);
 assert.equal(x.ctl.lastStatus.phase,'synchronized');
 x.ctl.stop();
});
