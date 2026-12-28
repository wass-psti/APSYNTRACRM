import {classifyAuthFailure} from './auth/failure-classification.js';

/** CP-CRM-RT01: one signed connection for existing private board broadcasts.
 * Events are invalidation hints ONLY. Every visible record is re-read from signed RPCs.
 * No data, coordinates, roles or permissions are accepted from WebSocket payloads.
 * See Supabase Realtime Protocol v2.0.0 (JSON array framing).
 */
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ENTITIES=new Set(['board','member','group','item','column','cell','update','file']);
const PHASES=new Set(['connecting','synchronized','synchronizing','reconnecting','offline','error']);
export const SYNC_MAX_BOARD_CHANNELS=24;
export const SYNC_POLL_INTERVAL_MS=30000;
export const SYNC_RECONCILE_INTERVAL_MS=90000;
export const SYNC_POLL_RECOVERY_MS=SYNC_RECONCILE_INTERVAL_MS*3;
export const SYNC_FOCUS_COOLDOWN_MS=3000;
export const SYNC_ROLE_RECHECK_COOLDOWN_MS=10000;
export const SYNC_CONNECT_TIMEOUT_MS=12000;
export const SYNC_JOIN_TIMEOUT_MS=12000;
export const SYNC_HINT_DEBOUNCE_MS=250;
export const SYNC_HINT_MIN_INTERVAL_MS=1000;
export const SYNC_RETRY_MAX_MS=300000;
const ROLE_RECHECK_REASONS=new Set(['focus','visible','cross-tab','online']);
export function shouldRecheckWorkspaceRoles({reason,roleChanged=false,lastReadAt=0,now=Date.now(),
 cooldownMs=SYNC_ROLE_RECHECK_COOLDOWN_MS}={}){
 if(roleChanged)return true;
 if(!ROLE_RECHECK_REASONS.has(reason))return false;
 return !Number.isFinite(lastReadAt)||lastReadAt<=0||now-lastReadAt>=cooldownMs;
}
export function shouldRefreshWorkspaceBoardList({reason,view}={}){
 return reason!=='broadcast'||view!=='board';
}
/**
 * A workspace-context denial is not proof that the Auth identity is invalid.
 * Keep an independently verified signed session available for a bounded retry.
 */
export function shouldPreserveSignedSessionOnContextFailure(error,{authSignedIn=false}={}){
 const failure=classifyAuthFailure(error,{operation:'workspace-context'});
 return authSignedIn===true&&failure.category==='WORKSPACE_CONTEXT_UNAVAILABLE'&&
  failure.preserveSession===true;
}
/** Retry a deferred reconciliation after a blocking local read/edit has cleared. */
export function shouldResumeDeferredReconciliation(status,{blocked=false}={}){
 return !blocked&&status?.phase==='reconnecting'&&
  status?.detail==='Pending authoritative reconciliation';
}
const noop=()=>{};
// Protocol v2 can deliver JSON broadcasts in binary envelopes. Only accept
// the existing private Board and per-user event families; neither carries trusted data.
function decodePrivateUserBroadcast(raw){
 if(!(raw instanceof ArrayBuffer))return null;
 const bytes=new Uint8Array(raw);
 if(bytes.length<5||bytes[0]!==4||bytes[4]!==1)return null;
 const topicEnd=5+bytes[1];
 const eventEnd=topicEnd+bytes[2];
 const payloadStart=eventEnd+bytes[3];
 if(payloadStart>=bytes.length)return null;
 const decoder=new TextDecoder('utf-8',{fatal:true});
 const topic=decoder.decode(bytes.subarray(5,topicEnd));
 const event=decoder.decode(bytes.subarray(topicEnd,eventEnd));
 const board=topic.startsWith('realtime:board:')&&event==='board-change';
 const user=topic.startsWith('realtime:chatroom:user:')&&['chatroom-change','intracom-change'].includes(event);
 if(!board&&!user)return null;
 const payload=JSON.parse(decoder.decode(bytes.subarray(payloadStart)));
 return [null,null,topic,'broadcast',{event,payload}];
}
export class PlatformSync {
 constructor({auth,api,url,publishableKey,WebSocketImpl=globalThis.WebSocket,
  setTimeoutFn=globalThis.setTimeout?.bind(globalThis),
  clearTimeoutFn=globalThis.clearTimeout?.bind(globalThis),
  setIntervalFn=globalThis.setInterval?.bind(globalThis),
  clearIntervalFn=globalThis.clearInterval?.bind(globalThis),
  now=()=>Date.now(),random=Math.random,
  locks=globalThis.navigator?.locks,storage=undefined,
  visible=()=>!globalThis.document?.hidden,
  online=()=>globalThis.navigator?.onLine!==false,
  onStatus=noop,onInvalidate=async()=>false}={}){
  Object.assign(this,{auth,api,url,publishableKey,WebSocketImpl,
   setTimeoutFn,clearTimeoutFn,setIntervalFn,clearIntervalFn,
   now,random,locks,visible,online,onStatus,onInvalidate});
  try{this.storage=storage===undefined?globalThis.localStorage:storage;}
  catch{this.storage=null;}
  this.running=false;this.generation=0;this.timer=null;this.flushTimer=null;
  this.heartbeat=null;this.reconnectTimer=null;this.connectTimeout=null;this.joinTimeout=null;this.socket=null;this.connectPending=null;
  this.ref=0;this.attempt=0;this.pending=new Set();this.joins=new Map();
  this.joined=new Map();this.chatroomSubscription=null;this.chatroomJoin=null;
  this.inFlight=false;this.heartbeatsPending=0;this.lastSyncAt=null;
  this.lastCheckAt=null;this.lastTransport='none';
  this.scope=null;this.lastStatus=null;this.boardIds=[];
  this.lastFocusSyncAt=null;this.queuedSync=null;
  this.pollRecoveryAt=null;this.lastLocalAuditAt=null;
  this.pendingFullHint=false;this.lastHintAt=null;
  this.retryAt=0;this.retryAttempts=0;this.retryTimer=null;this.deferredReason=null;
 }
 status(phase,detail=''){
  if(!PHASES.has(phase))throw new Error('Invalid sync state');
  const snapshot={phase,detail,transport:this.lastTransport,lastSyncAt:this.lastSyncAt};
  if(JSON.stringify(snapshot)!==JSON.stringify(this.lastStatus)){
   this.lastStatus=snapshot;this.onStatus(Object.freeze(snapshot));
  }
 }
 sameScope(userId,workspaceId){
  return this.running&&this.scope?.userId===userId&&
   this.scope?.workspaceId===workspaceId&&this.auth?.isSignedIn&&
   this.auth?.userId===userId;
 }
 start({userId,workspaceId,boardIds=[],priorityBoardId=null}={}){
  if(!UUID.test(userId||'')||!UUID.test(workspaceId||'')||
   !this.auth?.isSignedIn||this.auth.userId!==userId){
   this.stop();return;
  }
  const ids=[...new Set([priorityBoardId,...boardIds].filter(id=>UUID.test(id||'')))];
  // Priority affects which boards fit inside the cap, not the order of an
  // already-authorized set. Navigation within that set must not reconnect.
  const previous=this.boardIds.slice(0,SYNC_MAX_BOARD_CHANNELS);
  const next=ids.slice(0,SYNC_MAX_BOARD_CHANNELS);
  if(this.sameScope(userId,workspaceId)&&previous.length===next.length&&
     next.every(id=>previous.includes(id))){
   this.boardIds=ids;return;
  }
  const saved=this.chatroomSubscription;
  this.stop();
  if(saved?.userId===userId&&saved?.workspaceId===workspaceId)this.chatroomSubscription=saved;
  this.running=true;this.scope={userId,workspaceId};
  this.boardIds=ids;this.pollRecoveryAt=this.now();
  const gen=this.generation;
  this.timer=this.setIntervalFn?.(()=>this.pollTick(gen),SYNC_POLL_INTERVAL_MS);
  if(!this.online()){this.status('offline','Network connection unavailable');return;}
  if(!this.visible()){this.status('connecting','Suspended in background');return;}
  this.status('connecting','Authorizing board subscriptions');
  void this.connect(gen);
 }
 stop(){
  this.running=false;this.generation++;
  if(this.timer!==null)this.clearIntervalFn?.(this.timer);
  if(this.reconnectTimer!==null)this.clearTimeoutFn?.(this.reconnectTimer);
  if(this.flushTimer!==null)this.clearTimeoutFn?.(this.flushTimer);
  if(this.retryTimer!==null)this.clearTimeoutFn?.(this.retryTimer);
  this.timer=null;this.reconnectTimer=null;this.flushTimer=null;this.connectPending=null;
  this.retryTimer=null;this.retryAt=0;this.retryAttempts=0;this.deferredReason=null;
  this.pendingFullHint=false;this.lastHintAt=null;
  this.pending.clear();this.boardIds=[];this.scope=null;this.chatroomSubscription=null;
  this.closeSocket();this.inFlight=false;this.lastTransport='none';
  this.lastSyncAt=null;this.lastCheckAt=null;this.attempt=0;
  this.lastFocusSyncAt=null;this.queuedSync=null;
  this.pollRecoveryAt=null;this.lastLocalAuditAt=null;
  this.status('offline','Not connected');
 }
 closeSocket(){
  if(this.heartbeat!==null)this.clearIntervalFn?.(this.heartbeat);
  if(this.connectTimeout!==null)this.clearTimeoutFn?.(this.connectTimeout);
  if(this.joinTimeout!==null)this.clearTimeoutFn?.(this.joinTimeout);
  this.heartbeat=null;this.connectTimeout=null;this.joinTimeout=null;
  const ws=this.socket;this.socket=null;
  this.joins.clear();this.joined.clear();this.chatroomJoin=null;this.heartbeatsPending=0;
  if(ws){ws.onopen=ws.onclose=ws.onmessage=ws.onerror=null;try{ws.close();}catch{}}
 }
 async authenticate(gen){
  if(gen!==this.generation||!this.running||!this.auth?.isSignedIn)
   throw new Error('Inactive signed scope');
  const who=await this.auth.getVerifiedUser();
  const context=await this.api.context({expectedWorkspaceId:this.scope?.workspaceId});
  if(gen!==this.generation||!this.sameScope(who?.id,context?.workspace_id)||
   context.user_id!==this.scope.userId||context.workspace_id!==this.scope.workspaceId)
   throw new Error('Signed workspace scope changed');
  const token=await this.auth.token();
  if(gen!==this.generation||!this.sameScope(who.id,context.workspace_id)||!token)
   throw new Error('Signed session changed during connection');
  return token;
 }
 async connect(gen=this.generation){
  if(!this.running||gen!==this.generation||!this.visible()||!this.online())return;
  if(this.socket&&[0,1].includes(this.socket.readyState))return;
  if(this.connectPending?.generation===gen)return this.connectPending.promise;
  const entry={generation:gen,promise:null};
  entry.promise=this.connectOnce(gen);
  this.connectPending=entry;
  try{return await entry.promise;}
  finally{if(this.connectPending===entry)this.connectPending=null;}
 }
 async connectOnce(gen=this.generation){
  if(!this.WebSocketImpl||!this.url||!this.publishableKey){
   this.lastTransport='polling';this.status('reconnecting','Secure Realtime unavailable; polling fallback');
   return;
  }
  try{
   const token=await this.authenticate(gen);
   if(gen!==this.generation||!this.running||!this.visible()||!this.online())return;
   if(this.socket&&[0,1].includes(this.socket.readyState))return;
   this.closeSocket();
   this.token=token;
   const base=new URL(this.url);
   if(base.protocol!=='https:')throw Error('Secure Realtime origin required');
   const endpoint='wss://'+base.host+'/realtime/v1/websocket?apikey='+
    encodeURIComponent(this.publishableKey)+'&vsn=2.0.0';
   const ws=new this.WebSocketImpl(endpoint);
   ws.binaryType='arraybuffer';
   this.socket=ws;
   this.connectTimeout=this.setTimeoutFn?.(()=>{
    this.connectTimeout=null;
    if(gen!==this.generation||this.socket!==ws||ws.readyState!==0)return;
    this.closeSocket();
    this.status('reconnecting','Realtime connection attempt timed out');
    this.reconnect(gen);
   },SYNC_CONNECT_TIMEOUT_MS)??null;
   ws.onopen=()=>{
    if(this.connectTimeout!==null)this.clearTimeoutFn?.(this.connectTimeout);
    this.connectTimeout=null;
    this.joinChannels(ws,gen);
   };
   ws.onmessage=event=>this.receive(ws,gen,event.data);
   ws.onerror=()=>{}; // onclose or the bounded connect deadline controls backoff
   ws.onclose=()=>{
    if(this.connectTimeout!==null)this.clearTimeoutFn?.(this.connectTimeout);
    this.connectTimeout=null;
    if(gen===this.generation&&this.running&&this.socket===ws)this.reconnect(gen);
   };
  }catch(error){
   if(gen!==this.generation||!this.running)return;
   if(/scope changed|Inactive signed scope|session changed/i.test(String(error.message))){
    this.stop();this.status('error','Signed workspace requires reauthentication');return;
   }
   this.reconnect(gen);
  }
 }
 /** Reuse the signed socket. Chatroom events contain invalidation hints only. */
 subscribePrivateTopic(topic,onEvent,{userId,workspaceId,onReconnect}={}){
  if(!UUID.test(userId||'')||!UUID.test(workspaceId||'')||
   topic!=='chatroom:user:'+userId||typeof onEvent!=='function')return noop;
  if(this.auth?.userId!==userId)return noop;
  if(this.chatroomSubscription)this.leaveChatroom();
  const subscription={topic,userId,workspaceId,onEvent,onReconnect,joinedOnce:false};
  this.chatroomSubscription=subscription;
  this.joinChatroom(this.socket,this.generation);
  return ()=>{
   if(this.chatroomSubscription===subscription){
    this.leaveChatroom();
    this.chatroomSubscription=null;
   }
  };
 }
 leaveChatroom(){
  const join=this.chatroomJoin;
  if(join&&this.socket?.readyState===1)
   this.send(this.socket,join.joinRef,'realtime:'+join.topic,'phx_leave',{});
  this.chatroomJoin=null;
 }
 joinChatroom(ws,gen){
  const subscription=this.chatroomSubscription;
  if(!ws||ws!==this.socket||ws.readyState!==1||gen!==this.generation||
   !subscription||!this.sameScope(subscription.userId,subscription.workspaceId)||this.chatroomJoin)return;
  const joinRef=String(++this.ref),topic=subscription.topic;
  const requestRef=this.send(ws,joinRef,'realtime:'+topic,'phx_join',{
   config:{broadcast:{ack:false,self:false},presence:{enabled:false},
    postgres_changes:[],private:true},access_token:this.token
  });
  if(requestRef)this.chatroomJoin={topic,joinRef,requestRef,joined:false,startedAt:this.now()};
 }
 send(ws,joinRef,topic,event,payload={}){
  if(ws!==this.socket||ws.readyState!==1)return false;
  try{const ref=String(++this.ref);ws.send(JSON.stringify([joinRef,ref,topic,event,payload]));return ref;}
  catch{return false;}
 }
 joinChannels(ws,gen){
  if(ws!==this.socket||gen!==this.generation)return;
  this.joins.clear();this.joined.clear();
  const boardIds=this.boardIds.slice(0,SYNC_MAX_BOARD_CHANNELS);
  for(const id of boardIds){
   const joinRef=String(++this.ref),topic='realtime:board:'+id;
   const requestRef=this.send(ws,joinRef,topic,'phx_join',{
    config:{broadcast:{ack:false,self:false},presence:{enabled:false},
     postgres_changes:[],private:true},access_token:this.token
   });
   if(!requestRef)return this.reconnect(gen);
   this.joins.set(requestRef,{boardId:id,joinRef});
  }
  if(this.joins.size){
   this.joinTimeout=this.setTimeoutFn?.(()=>{
    this.joinTimeout=null;
    if(ws===this.socket&&gen===this.generation&&this.joins.size>0)this.reconnect(gen);
   },SYNC_JOIN_TIMEOUT_MS)??null;
  }
  this.joinChatroom(ws,gen);
  this.heartbeat=this.setIntervalFn?.(()=>this.tickHeartbeat(ws,gen),20000);
  if(boardIds.length===0){this.lastTransport='polling';void this.syncNow('join',[]);}
 }
 async tickHeartbeat(ws,gen){
  if(ws!==this.socket||gen!==this.generation)return;
  if(!this.online()){this.network(false);return;}
  try{
   const token=await this.auth.token();
   if(gen!==this.generation||ws!==this.socket)return;
   if(token!==this.token){
    this.token=token;
    for(const [id,ref] of this.joined)
     this.send(ws,ref,'realtime:board:'+id,'access_token',{access_token:token});
    if(this.chatroomJoin?.joined)this.send(ws,this.chatroomJoin.joinRef,'realtime:'+this.chatroomJoin.topic,'access_token',{access_token:token});
   }
   if(this.chatroomJoin&&!this.chatroomJoin.joined&&this.now()-this.chatroomJoin.startedAt>=SYNC_JOIN_TIMEOUT_MS)
    this.leaveChatroom();
   this.joinChatroom(ws,gen);
   if(this.heartbeatsPending>=2){this.reconnect(gen);return;}
   if(this.send(ws,null,'phoenix','heartbeat',{}))this.heartbeatsPending++;
  }catch{this.stop();this.status('error','Signed session verification failed');}
 }
 receive(ws,gen,raw){
  if(ws!==this.socket||gen!==this.generation)return;
  let packet;try{packet=typeof raw==='string'?JSON.parse(raw):decodePrivateUserBroadcast(raw);}catch{return;}
  if(!Array.isArray(packet)||packet.length!==5)return;
  const [joinRef,ref,topic,event,payload]=packet;
  if(typeof topic!=='string'||typeof event!=='string')return;
  if(topic==='phoenix'&&event==='phx_reply'){
   if(payload?.status==='ok')this.heartbeatsPending=0;
   else this.reconnect(gen);
   return;
  }
  if(topic.startsWith('realtime:chatroom:user:')){
   const join=this.chatroomJoin,subscription=this.chatroomSubscription;
   if(!join||!subscription||topic!=='realtime:'+join.topic||
      !this.sameScope(subscription.userId,subscription.workspaceId))return;
   if(event==='phx_reply'&&String(ref)===join.requestRef){
    if(payload?.status==='ok'){
     const rejoined=subscription.joinedOnce&&!join.joined;
     join.joined=true;
     subscription.joinedOnce=true;
     if(rejoined&&typeof subscription.onReconnect==='function'){
      try{subscription.onReconnect();}catch{/* Application owns recovery state. */}
     }
    }
    else this.chatroomJoin=null;
    return;
   }
   if(event==='phx_error'||event==='phx_close'){
    if(joinRef===join.joinRef)this.chatroomJoin=null;
    return;
   }
   if(event!=='broadcast'||!join.joined)return;
   const change=payload?.payload;
   let normalized=null;
   if(payload?.event==='chatroom-change'&&
      UUID.test(change?.conversation_id||'')&&['message','receipt','reaction','archive','mute','unread','pin','customization','poll','identity','album'].includes(change?.kind)&&
      Number.isSafeInteger(change?.sequence)&&change.sequence>=0&&
      (!['reaction','pin','poll','album'].includes(change.kind)||change.sequence>0)){
    normalized={
     conversation_id:change.conversation_id,kind:change.kind,sequence:change.sequence
    };
   }else if(payload?.event==='intracom-change'&&
      UUID.test(change?.thread_id||'')&&Number.isSafeInteger(change?.event_version)&&
      change.event_version>0&&['activity','personal-state'].includes(change?.change_type)){
    normalized={
     kind:'intracom',thread_id:change.thread_id,
     event_version:change.event_version,change_type:change.change_type
    };
   }
   if(normalized){
    try{subscription.onEvent(Object.freeze(normalized));}
    catch{/* Application owns its refresh/error state. */}
   }
   return;
  }
  if(event==='phx_reply'&&this.joins.has(String(ref))){
   const requested=this.joins.get(String(ref));this.joins.delete(String(ref));
   if(payload?.status!=='ok'){this.reconnect(gen);return;}
   this.joined.set(requested.boardId,requested.joinRef);
   if(this.joins.size===0){
    if(this.joinTimeout!==null)this.clearTimeoutFn?.(this.joinTimeout);
    this.joinTimeout=null;
    this.attempt=0;this.lastTransport='realtime';
    void this.syncNow('join',[]);
   }
   return;
  }
  if(event==='phx_error'||event==='phx_close'){
   this.reconnect(gen);return;
  }
  if(event!=='broadcast')return;
  const prefix='realtime:board:';
  if(!topic.startsWith(prefix)||payload?.event!=='board-change')return;
  const id=topic.slice(prefix.length),change=payload?.payload;
  if(!this.joined.has(id)||!this.boardIds.includes(id)||!UUID.test(id)||
   change?.board_id!==id||!ENTITIES.has(change?.entity))return;
  this.requestHint(id);
 }
 /** Coalesce same-scope Board events from Realtime and BroadcastChannel.
  * Let the first change through quickly, but bound sustained bursts.
  */
 requestHint(boardId=null){
  if(!this.scope||!this.sameScope(this.scope.userId,this.scope.workspaceId)||
     (boardId!==null&&!UUID.test(boardId)))return false;
  if(boardId===null||this.pending.size>=SYNC_MAX_BOARD_CHANNELS*2){
   this.pendingFullHint=true;this.pending.clear();
  }else if(!this.pendingFullHint)this.pending.add(boardId);
  if(this.flushTimer===null){
   const gen=this.generation;
   const delay=Math.max(SYNC_HINT_DEBOUNCE_MS,
    this.lastHintAt===null?0:SYNC_HINT_MIN_INTERVAL_MS-(this.now()-this.lastHintAt));
   this.flushTimer=this.setTimeoutFn?.(()=>{
    this.flushTimer=null;
    if(gen!==this.generation)return;
    const ids=[...this.pending],full=this.pendingFullHint;
    this.pending.clear();this.pendingFullHint=false;this.lastHintAt=this.now();
    if(full)void this.syncNow('cross-tab',[]);
    else void this.syncNow('broadcast',ids);
   },delay)??null;
  }
  return true;
 }
 reconnect(gen){
  if(gen!==this.generation||!this.running)return;
  this.closeSocket();
  if(!this.online()){this.status('offline','Network disconnected');return;}
  this.lastTransport='polling';this.status('reconnecting','Reconnecting secure board updates');
  if(this.reconnectTimer!==null)return;
  const wait=Math.min(30000,1000*2**Math.min(this.attempt++,5));
  const jitter=Math.round(wait*0.2*this.random());
  this.reconnectTimer=this.setTimeoutFn?.(()=>{
   this.reconnectTimer=null;void this.connect(gen);
  },wait+jitter);
 }
 async pollTick(gen){
  if(gen!==this.generation||!this.running||!this.visible()||!this.online())return;
  const interval=this.lastTransport==='realtime'?SYNC_RECONCILE_INTERVAL_MS:SYNC_POLL_INTERVAL_MS;
  const now=this.now();
  const localDue=this.lastTransport==='realtime'&&this.pollRecoveryAt!==null&&
   now-(this.lastLocalAuditAt??this.pollRecoveryAt)>=SYNC_POLL_RECOVERY_MS;
  if(!localDue&&this.lastCheckAt!==null&&now-this.lastCheckAt<interval)return;
  // Only healthy Realtime windows share their periodic audit. Offline sockets,
  // missed messages and focus/reconnect checks retain independent signed reads.
  if(this.lastTransport!=='realtime'||!this.locks?.request||!this.storage){
   await this.syncNow('poll',[]);return;
  }
  if(this.pollRecoveryAt===null)this.pollRecoveryAt=now;
  const scope=this.scope;
  if(!scope||!this.sameScope(scope.userId,scope.workspaceId))return;
  const name='apsyntra:poll:v1:'+scope.userId+':'+scope.workspaceId;
  try{
   await this.locks.request(name,{mode:'exclusive',ifAvailable:true},async lock=>{
    if(!lock||gen!==this.generation||!this.sameScope(scope.userId,scope.workspaceId)
       ||!this.visible()||!this.online())return;
    const current=this.now();
    const saved=Number(this.storage.getItem(name));
    const peerRecent=Number.isFinite(saved)&&saved>0&&saved<=current&&
      current-saved<SYNC_RECONCILE_INTERVAL_MS;
    const localDueNow=current-(this.lastLocalAuditAt??this.pollRecoveryAt)>=SYNC_POLL_RECOVERY_MS;
    if(peerRecent&&!localDueNow)return;
    // A lock is held until this authoritative read ends; a crashed tab
    // releases the lock automatically. Failed reads do not publish success.
    const verified=await this.syncNow('poll',[]);
    if(verified&&gen===this.generation&&this.sameScope(scope.userId,scope.workspaceId)){
     this.lastLocalAuditAt=this.now();
     try{this.storage.setItem(name,String(this.lastLocalAuditAt));}
     catch{/* No shared optimization if storage becomes unavailable. */}
    }
   });
  }catch{
   // Private browsing, disabled storage, or Web Locks errors must never
   // prevent a tab from its ordinary signed authoritative reconciliation.
   if(gen===this.generation&&this.sameScope(scope.userId,scope.workspaceId))
    await this.syncNow('poll',[]);
  }
 }
 queueSync(reason,boardIds=[]){
  const full=reason!=='broadcast';
  // A poll or join must not replace a queued focus/role reconciliation.
  const priority=value=>ROLE_RECHECK_REASONS.has(value)?3:value==='manual'?2:value==='broadcast'?0:1;
  if(!this.queuedSync||(full&&priority(reason)>priority(this.queuedSync.reason))){
   this.queuedSync={reason,boardIds:new Set(full?[]:boardIds)};
  }
  if(!full&&this.queuedSync.reason==='broadcast')
   for(const id of boardIds)this.queuedSync.boardIds.add(id);
 }
 drainQueued(){
  if(!this.queuedSync||this.inFlight||!this.running||!this.visible()||!this.online())return;
  const remaining=this.retryAt-this.now();
  if(remaining>0){
   if(this.retryTimer===null){
    const gen=this.generation;
    this.retryTimer=this.setTimeoutFn?.(()=>{
     this.retryTimer=null;
     if(gen===this.generation)this.drainQueued();
    },remaining)??null;
   }
   return;
  }
  const queued=this.queuedSync;
  void this.syncNow(queued.reason,[...queued.boardIds]);
 }
 backoff(error,reason){
  const failure=classifyAuthFailure(error);
  if(!failure.retryable)return;
  const base=Math.min(SYNC_RETRY_MAX_MS,SYNC_POLL_INTERVAL_MS*2**Math.min(this.retryAttempts++,4));
  const delay=Math.min(SYNC_RETRY_MAX_MS,Math.max(failure.retryAfterMs??0,
   base+Math.round(base*0.2*this.random())));
  this.retryAt=this.now()+delay;
  // A full read after a failure also recovers any hints missed in the interval.
  this.queueSync(ROLE_RECHECK_REASONS.has(reason)?reason:'poll');
 }
 async syncNow(reason='manual',boardIds=[]){
  if(!this.running||!this.visible()||!this.online())return false;
  if(this.inFlight){this.queueSync(reason,boardIds);return false;}
  const gen=this.generation,scope=this.scope;
  if(!scope||!this.sameScope(scope.userId,scope.workspaceId))return false;
  if(reason!=='manual'&&this.retryAt>this.now()){
   this.queueSync(reason,boardIds);this.drainQueued();return false;
  }
  // A deferred full reconciliation cannot be marked complete by an unrelated
  // targeted hint. Retry it on the next eligible trigger, not in a busy loop.
  if(this.deferredReason){
   this.queueSync(this.deferredReason);
   this.deferredReason=null;
  }
  // Merge retained work before starting, including after visibility recovery.
  if(this.queuedSync){
   this.queueSync(reason,boardIds);
   ({reason,boardIds}=this.queuedSync);boardIds=[...boardIds];this.queuedSync=null;
  }
  if(this.retryTimer!==null){this.clearTimeoutFn?.(this.retryTimer);this.retryTimer=null;}
  this.inFlight=true;
  if(reason!=='broadcast')this.lastCheckAt=this.now();
  this.status('synchronizing',reason==='broadcast'?'Board changes detected':'Checking authorized updates');
  try{
   const ok=await this.onInvalidate(Object.freeze({
    reason,boardIds:Object.freeze([...boardIds]),userId:scope.userId,
    workspaceId:scope.workspaceId
   }));
   if(gen!==this.generation||!this.sameScope(scope.userId,scope.workspaceId))return false;
   if(ok===true){
    this.retryAt=0;this.retryAttempts=0;
    this.lastSyncAt=this.now();
    this.status('synchronized',this.lastTransport==='realtime'?
     'Authorized Realtime connected':'Authorized polling fallback');
    return true;
   }
   this.deferredReason=reason==='broadcast'?'poll':reason;
   this.status('reconnecting','Pending authoritative reconciliation');
   return false;
  }catch(error){
   if(gen===this.generation){
    if(error?.code==='SIGNED_CONTEXT_INVALIDATED'||error?.code==='WORKSPACE_REFRESH_SUPERSEDED'){
     this.deferredReason=reason==='broadcast'?'poll':reason;
     this.status('reconnecting','Pending authoritative reconciliation');
    }else{
     this.backoff(error,reason);
     this.status('error','Signed refresh unavailable');
    }
   }
   return false;
  }finally{
   if(gen===this.generation){
    this.inFlight=false;
    if(this.queuedSync)Promise.resolve().then(()=>{
     if(gen===this.generation)this.drainQueued();
    });
   }
  }
 }
 focusChanged(){
  if(!this.running||!this.visible()||!this.online())return false;
  const now=this.now();
  if(this.lastFocusSyncAt!==null&&now-this.lastFocusSyncAt<SYNC_FOCUS_COOLDOWN_MS)
   return false;
  this.lastFocusSyncAt=now;
  void this.syncNow('focus',[]);
  return true;
 }
 visibilityChanged(){
  if(!this.running)return;
  if(!this.visible()){
   this.closeSocket();this.status('connecting','Paused while tab is hidden');
  }else if(this.online()){
   if(this.reconnectTimer!==null){this.clearTimeoutFn?.(this.reconnectTimer);this.reconnectTimer=null;}
   this.lastFocusSyncAt=this.now();
   this.status('connecting','Restoring authorized updates');
   void this.connect(this.generation);
   void this.syncNow('visible',[]);
  }
 }
 network(isOnline){
  if(!this.running)return;
  if(!isOnline){
   this.closeSocket();this.status('offline','Network disconnected');
  }else if(this.visible()){
   if(this.reconnectTimer!==null){
    this.clearTimeoutFn?.(this.reconnectTimer);this.reconnectTimer=null;
   }
   this.lastFocusSyncAt=this.now();
   this.status('reconnecting','Reconnecting authenticated updates');
   void this.connect(this.generation);
   void this.syncNow('online',[]);
  }
 }
}
