import test from "node:test";
import assert from "node:assert/strict";
import { createNotificationSources } from "../notification-sources.js";
import { WORK_MANAGEMENT_WORKSPACE_ID } from "../workspace-identity.js";

const USER = "11111111-1111-4111-8111-111111111111";
const OTHER_WORKSPACE = "22222222-2222-4222-8222-222222222222";
const ORDER_ID = "33333333-3333-4333-8333-333333333333";
const ORDER_NOTIFICATION_ID = "44444444-4444-4444-8444-444444444444";
const THREAD_ID = "55555555-5555-4555-8555-555555555555";
const INTRACOM_NOTIFICATION_ID = "66666666-6666-4666-8666-666666666666";
const CONVERSATION_ID = "77777777-7777-4777-8777-777777777777";
const TICKET_ID = "99999999-9999-4999-8999-999999999999";
const AT = "2026-12-10T10:00:00.000Z";

function fixture({ workspaceId = WORK_MANAGEMENT_WORKSPACE_ID } = {}) {
  const calls = [];
  const auth = { isSignedIn: true, userId: USER, accessToken: "signed-token" };
  const api = {
    async rpc(name, args) {
      calls.push({ name, args });
      if(name==='fueltrans_notification_inbox_v1')return null;
      if(name==='wm_board_update_mentions_inbox_v1'||name==='wm_board_update_reminders_inbox_v1'||name==='wm_board_update_inbox_v2'||(name==='wm_board_update_inbox_v3'||name==='wm_board_update_inbox_v4'))throw Object.assign(new Error('Not installed'),{code:'PGRST202'});
      if (name === "chatroom_list_conversations_v1") {
        return {
          workspaceId,
          conversations: [{
            id: CONVERSATION_ID,
            displayName: "Operations Team",
            lastMessage: { sequence: 9 },
            lastMessageAt: AT,
            unreadCount: 3,
          }],
        };
      }
      if (name === "chatroom_mark_read_v1") {
        return {
          conversationId: args.p_conversation_id,
          lastDeliveredSequence: args.p_sequence,
          lastReadSequence: args.p_sequence,
        };
      }
      if(name==='tl03_quotation_pending_approvals')throw Object.assign(new Error('Not installed'),{code:'PGRST202'});
      throw new Error("Unexpected RPC: " + name);
    },
  };
  const orderIntakeClient = {
    async notifications() {
      return {
        rows: [{
          id: ORDER_NOTIFICATION_ID,
          order_id: ORDER_ID,
          po_number: "PO-2026-001",
          status: "Approved",
          message: "Purchase order approved",
          created_at: AT,
          read_at: null,
          record_kind: "native",
        }],
        hasMore: false,
      };
    },
    async markNotificationRead(id) {
      calls.push({ name: "order-intake-read", id });
      return { id, readAt: AT };
    },
  };
  const intracomRepository = {
    async loadNotifications() {
      return {
        notifications: [{
          id: INTRACOM_NOTIFICATION_ID,
          kind: "mention",
          eventKind: "reply",
          threadId: THREAD_ID,
          threadReference: "IC-2026-001",
          threadTitle: "Cebu Operations",
          actorId: USER,
          actor: { displayName: "Alex" },
          departmentId: "OPS",
          eventVersion: 3,
          replyId: null,
          createdAt: AT,
          readAt: null,
          isUnread: true,
        }],
        unreadCount: 2,
        totalCount: 4,
        hasMore: false,
        nextCursor: null,
      };
    },
    async loadThread(id) {
      assert.equal(id, THREAD_ID);
      return { thread: { id, version: 4 } };
    },
    async submit(command) {
      calls.push({ name: "intracom-submit", command });
      return { requestId: command.requestId, threadId: command.threadId, version: 4 };
    },
  };
  const sources = createNotificationSources({
    auth,
    api,
    workspaceId,
    orderIntakeClient,
    intracomRepository,
  });

  return { auth, api, calls, sources, orderIntakeClient, intracomRepository };
}

test("loads all four core signed notification sources without changing their semantics", async () => {
  const f = fixture();
  const model = {
    total: 2,
    items: [{
      id: "OT-001",
      kind: "ot",
      name: "Jamie Employee",
      minutes: 60,
      at: AT,
      view: "ot",
    }],
  };

  const result = await f.sources.loadAll({ timeTrackerModel: model });

  assert.deepEqual(
    result.sources.map((source) => source.source),
    ["timetracker", "order-intake", "intracom", "chatroom"],
  );
  assert.equal(result.items.length, 4);
  assert.equal(result.unreadCount, 6);
  assert.equal(result.pendingCount, 2);
  assert.equal(result.failedSources.length, 0);
  assert.equal(f.calls.some((call) => /read|mark/i.test(call.name)), false);

  const timeTracker = result.items.find((item) => item.source === "timetracker");
  assert.equal(timeTracker.requiresAction, true);
  assert.equal(timeTracker.isUnread, false);

  const order = result.items.find((item) => item.source === "order-intake");
  assert.equal(order.isUnread, true);
  assert.match(order.href, /order-intake\/all-orders\/record/);

  const intracom = result.items.find((item) => item.source === "intracom");
  assert.equal(intracom.metadata.threadId, THREAD_ID);
  assert.equal(intracom.isUnread, true);
  assert.match(intracom.href, /notificationId=66666666/);
  assert.match(intracom.href, /eventVersion=3/);
  assert.match(intracom.href, /unread=true/);

  const chatroom = result.items.find((item) => item.source === "chatroom");
  assert.equal(chatroom.metadata.lastSequence, 9);
  assert.equal(chatroom.metadata.unreadCount, 3);

  assert.equal(result.items.some((item) => item.href.startsWith("#/fm1")), false);
  assert.equal(f.calls.some((call) => /^fm1_/.test(call.name)), false);
});

test("routes read acknowledgements through the owning application's existing API", async () => {
  const f = fixture();
  const result = await f.sources.loadAll({
    timeTrackerModel: {
      total: 1,
      items: [{
        id: "OT-002",
        kind: "ot",
        name: "Jamie Employee",
        minutes: 30,
        at: AT,
        view: "ot",
      }],
    },
  });
  const find = (source) => result.items.find((item) => item.source === source);

  await f.sources.markRead(find("order-intake"));
  await f.sources.markRead(find("intracom"));
  await f.sources.markRead(find("chatroom"));

  const order = f.calls.find((call) => call.name === "order-intake-read");
  assert.equal(order.id, ORDER_NOTIFICATION_ID);

  const intracom = f.calls.find((call) => call.name === "intracom-submit").command;
  assert.equal(intracom.threadId, THREAD_ID);
  assert.equal(intracom.expectedVersion, 4);
  assert.equal(intracom.action, "mark-read");
  assert.equal(intracom.record.notificationId, INTRACOM_NOTIFICATION_ID);

  const chatroom = f.calls.find((call) => call.name === "chatroom_mark_read_v1");
  assert.equal(chatroom.args.p_sequence, 9);

  const callCount = f.calls.length;
  await assert.rejects(
    f.sources.markRead({ source: "fm1", sourceId: TICKET_ID, metadata: {} }),
    /Unsupported notification source/,
  );
  assert.equal(f.calls.length, callCount);

  await assert.rejects(
    f.sources.markRead(find("timetracker")),
    /do not have an unread state/,
  );
});

test("treats valid empty responses from all four core sources as successful", async () => {
  const f = fixture();
  f.orderIntakeClient.notifications = async () => ({ rows: [], hasMore: false });
  f.intracomRepository.loadNotifications = async () => ({
    notifications: [],
    unreadCount: 0,
    totalCount: 0,
    hasMore: false,
    nextCursor: null,
  });

  const originalRpc = f.api.rpc.bind(f.api);
  f.api.rpc = async (name, args) => {
    if (name === "chatroom_list_conversations_v1") {
      return { workspaceId: WORK_MANAGEMENT_WORKSPACE_ID, conversations: [] };
    }
    return originalRpc(name, args);
  };

  const result = await f.sources.loadAll({
    timeTrackerModel: { total: 0, items: [] },
  });

  assert.deepEqual(result.sources.map((source) => source.status), [
    "success", "success", "success", "success",
  ]);
  assert.equal(result.items.length, 0);
  assert.equal(result.unreadCount, 0);
  assert.equal(result.pendingCount, 0);
  assert.deepEqual(result.failedSources, []);
});

test("reports Order Intake unread counts as page-scoped when more records remain", async () => {
  const f = fixture();
  const original = f.orderIntakeClient.notifications.bind(f.orderIntakeClient);
  f.orderIntakeClient.notifications = async (options) => ({
    ...(await original(options)),
    hasMore: true,
  });

  const result = await f.sources.loadAll({
    timeTrackerModel: { total: 0, items: [] },
  });
  const source = result.sources.find((row) => row.source === "order-intake");

  assert.equal(source.status, "success");
  assert.equal(source.unreadCount, 1);
  assert.equal(source.countsPartial, true);
});

test("a missing TimeTracker projection is an error rather than a successful empty source", async () => {
  const f = fixture();
  const result = await f.sources.loadAll();
  const timeTracker = result.sources.find((source) => source.source === "timetracker");

  assert.equal(timeTracker.status, "error");
  assert.equal(timeTracker.unreadCount, 0);
  assert.equal(timeTracker.pendingCount, 0);
  assert.deepEqual(result.failedSources, ["timetracker"]);
  assert.ok(result.items.some((item) => item.source === "intracom"));
});

test("a valid empty TimeTracker projection is a successful empty source", async () => {
  const f = fixture();
  const result = await f.sources.loadAll({ timeTrackerModel: { total: 0, items: [] } });
  const timeTracker = result.sources.find((source) => source.source === "timetracker");

  assert.equal(timeTracker.status, "success");
  assert.equal(timeTracker.items.length, 0);
  assert.equal(timeTracker.pendingCount, 0);
  assert.deepEqual(result.failedSources, []);
});

test("an invalid TimeTracker count is reported as a source failure", async () => {
  const f = fixture();
  const result = await f.sources.loadAll({ timeTrackerModel: { total: -1, items: [] } });
  const timeTracker = result.sources.find((source) => source.source === "timetracker");

  assert.equal(timeTracker.status, "error");
  assert.match(timeTracker.error, /pending count/i);
});

test("one unavailable source does not suppress the other notification sources", async () => {
  const f = fixture();
  f.orderIntakeClient.notifications = async () => {
    throw new Error("Order Intake read temporarily unavailable");
  };

  const result = await f.sources.loadAll({ timeTrackerModel: { total: 0, items: [] } });

  assert.deepEqual(result.failedSources, ["order-intake"]);
  assert.equal(result.sources.find((source) => source.source === "order-intake").status, "error");
  assert.ok(result.items.some((item) => item.source === "intracom"));
  assert.ok(result.items.some((item) => item.source === "chatroom"));
});

test("INTRACOM and Chatroom report skipped status outside the Work Management workspace", async () => {
  const f = fixture({ workspaceId: OTHER_WORKSPACE });
  const result = await f.sources.loadAll({ timeTrackerModel: { total: 0, items: [] } });
  const intracom = result.sources.find((source) => source.source === "intracom");
  const chatroom = result.sources.find((source) => source.source === "chatroom");

  assert.equal(intracom.status, "skipped");
  assert.equal(chatroom.status, "skipped");
  assert.match(intracom.reason, /workspace/i);
  assert.match(chatroom.reason, /workspace/i);
  assert.equal(f.calls.some((call) => call.name === "chatroom_list_conversations_v1"), false);
});

test("a changed signed identity prevents returning cross-session notification data", async () => {
  const f = fixture();
  f.auth.userId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

  await assert.rejects(f.sources.loadAll(), /signed CRM session changed/i);
});

test('optional TradeLink approval source contributes action items, not unread messages',async()=>{
 const f=fixture(),original=f.api.rpc.bind(f.api);
 f.api.rpc=async(name,args)=>name==='tl03_quotation_pending_approvals'?{
  enabled:true,pendingCount:3,items:[{documentId:ORDER_ID,documentNumber:'Q-011130',revision:2,stage:'sales-head',createdAt:AT}]
 }:original(name,args);
 const result=await f.sources.loadAll({timeTrackerModel:{total:0,items:[]}});
 const item=result.items.find(row=>row.source==='tradelink');
 assert.equal(item.href,'#/tradelink/documents/record/'+ORDER_ID);
 assert.equal(item.requiresAction,true);assert.equal(item.isUnread,false);
 assert.equal(result.pendingCount,3);
 assert.equal(result.sources.find(row=>row.source==='tradelink').pendingCount,3);
 await assert.rejects(f.sources.markRead(item),/do not have an unread state/);
});
test('invalid TradeLink count is a source error rather than a false empty result',async()=>{
 const f=fixture(),original=f.api.rpc.bind(f.api);
 f.api.rpc=async(name,args)=>name==='tl03_quotation_pending_approvals'?{enabled:true,pendingCount:-1,items:[]}:original(name,args);
 const result=await f.sources.loadAll({timeTrackerModel:{total:0,items:[]}});
 assert.ok(result.failedSources.includes('tradelink'));assert.ok(result.items.some(row=>row.source==='intracom'));
});

test("FuelTrans bell uses recipient scope, creator, ticket route and signed receipt",async()=>{
 const f=fixture(), ws=WORK_MANAGEMENT_WORKSPACE_ID, rpc=f.api.rpc;
 const inbox={workspaceId:ws,userId:USER,unread:51,items:[{
  id:ORDER_NOTIFICATION_ID,ticket_id:TICKET_ID,message:'Created by Robin · UNI-001',
  created_by:USER,created_at:AT,read_at:null
 }]};
 f.api.rpc=async(name,args)=>{
  if(name==='fueltrans_notification_inbox_v1'){assert.deepEqual(args,{p_workspace_id:ws});return inbox;}
  if(name==='fueltrans_notification_read_v1'){
   assert.deepEqual(args,{p_workspace_id:ws,p_id:ORDER_NOTIFICATION_ID});
   return args.p_id;
  }
  return rpc(name,args);
 };
 const result=await f.sources.loadAll({timeTrackerModel:{total:0,items:[]}});
 const item=result.items.find(i=>i.source==='fueltrans');
 assert.equal(item.href,'#/fueltrans/ticket/'+TICKET_ID);
 assert.equal(item.message,inbox.items[0].message);
 assert.equal(item.isUnread,true);
 assert.equal(result.sources.find(i=>i.source==='fueltrans').unreadCount,51);
 assert.equal(await f.sources.markRead(item),ORDER_NOTIFICATION_ID);
 inbox.userId=OTHER_WORKSPACE;
 await assert.rejects(f.sources.loadFuelTrans(),/scope/);
});

test('Board mentions contribute authoritative unread count and use exact signed recipient receipt',async()=>{
 const f=fixture(),ws=WORK_MANAGEMENT_WORKSPACE_ID,rpc=f.api.rpc;
 const inbox={workspaceId:ws,userId:USER,unread:2,items:[{id:ORDER_NOTIFICATION_ID,createdAt:AT,readAt:null,updateId:'9007199254740993',replyId:null,boardId:ORDER_ID,itemId:THREAD_ID,boardName:'IT',itemTitle:'Task'}]};
 f.api.rpc=async(name,args)=>{
  if(name==='wm_board_update_mentions_inbox_v1'){assert.deepEqual(args,{p_workspace_id:ws});return inbox;}
  if(name==='wm_board_update_mention_read_v1'){assert.deepEqual(args,{p_workspace_id:ws,p_id:ORDER_NOTIFICATION_ID});return args.p_id;}
  return rpc(name,args);
 };
 const result=await f.sources.loadAll({timeTrackerModel:{total:0,items:[]}}),item=result.items.find(i=>i.source==='boards');
 assert.equal(item.href,'#/boards/'+ORDER_ID+'/items?updateItem='+item.metadata.itemId+'&update=9007199254740993');assert.equal(item.metadata.updateId,'9007199254740993');assert.equal(item.isUnread,true);
 assert.equal(result.sources.find(s=>s.source==='boards').unreadCount,2);
 assert.equal(await f.sources.markRead(item),ORDER_NOTIFICATION_ID);
 inbox.userId=OTHER_WORKSPACE;
 assert.ok((await f.sources.loadAll({timeTrackerModel:{total:0,items:[]}})).failedSources.includes('boards'));
});

test('Board reminder and mention counts share the bell; exact reminder receipt stays personal',async()=>{
 const f=fixture(),ws=WORK_MANAGEMENT_WORKSPACE_ID,rpc=f.api.rpc;
 const mention={id:ORDER_NOTIFICATION_ID,createdAt:AT,readAt:null,updateId:'41',replyId:null,boardId:ORDER_ID,itemId:THREAD_ID,boardName:'IT',itemTitle:'Task'};
 const reminder={...mention,id:INTRACOM_NOTIFICATION_ID,updateId:'42'};
 f.api.rpc=async(name,args)=>{
  if(name==='wm_board_update_inbox_v2')return {mentions:{workspaceId:ws,userId:USER,unread:1,items:[mention]},reminders:{workspaceId:ws,userId:USER,unread:1,items:[reminder]},feedBadge:{workspaceId:ws,userId:USER,unreadCount:'127',asOf:AT}};
  if(name==='wm_board_update_reminder_read_v1'){assert.equal(args.p_id,reminder.id);return args.p_id;}
  return rpc(name,args);
 };
 const result=await f.sources.loadAll({timeTrackerModel:{total:0,items:[]}});
 assert.equal(result.sources.find(x=>x.source==='boards').unreadCount,2);
 assert.equal(result.sources.find(x=>x.source==='boards').feedBadge.unreadCount,'127');
 const item=result.items.find(x=>x.kind==='reminder');assert.equal(item.metadata.updateId,'42');assert.ok(item.href.endsWith('&update=42'));
 assert.equal(await f.sources.markRead(item),reminder.id);
});

test("overload classification neither retries stale conflicts nor treats permission denial as pressure", async () => {
  const {isTransientNotificationError}=await import("../notification-sources.js");
  for(const error of [{status:429},{status:503},{code:"57014"},{code:"53300"},{code:"PGRST003"},{code:"NETWORK_UNAVAILABLE"},{code:"REQUEST_TIMEOUT"}]) {
    assert.equal(isTransientNotificationError(error),true);
  }
  for(const error of [{code:"40001",status:409},{code:"PT409",status:409},{status:403,code:"REQUEST_TIMEOUT"},{status:401},{code:"REQUEST_ABORTED"},{status:400},{code:"42501"}]) {
    assert.equal(isTransientNotificationError(error),false);
  }
});

test("Chatroom mute suppresses only alert projection, not message unread state or other sources", async () => {
  const f=fixture();
  const original=f.api.rpc.bind(f.api);
  for(const muteUntil of ["forever",new Date(Date.now()+60000).toISOString(),new Date(Date.now()-60000).toISOString(),null]){
    const row={id:CONVERSATION_ID,displayName:"Operations Team",lastMessage:{sequence:9},lastMessageAt:AT,unreadCount:3,manualUnread:true,muteUntil};
    f.api.rpc=async(name,args)=>name==="chatroom_list_conversations_v1"?{workspaceId:WORK_MANAGEMENT_WORKSPACE_ID,conversations:[row]}:original(name,args);
    const result=await f.sources.loadAll({timeTrackerModel:{total:0,items:[]}});
    const source=result.sources.find(x=>x.source==="chatroom");
    const muted=muteUntil==="forever" || Date.parse(muteUntil)>Date.now();
    assert.equal(source.unreadCount,muted?0:3);
    assert.equal(source.nextMuteExpiryAt,muted&&muteUntil!=="forever"?Date.parse(muteUntil):undefined);
    assert.equal(result.items.some(x=>x.source==="chatroom"),!muted);
    assert.equal(row.unreadCount,3);
    assert.equal(result.items.some(x=>x.source==="order-intake"),true);
  }
});

test('filtered Board inbox replaces v2 without changing reminders, Feed or mandatory sources',async()=>{
 const f=fixture(),ws=WORK_MANAGEMENT_WORKSPACE_ID,rpc=f.api.rpc,requests=[];
 const reminder={id:ORDER_NOTIFICATION_ID,createdAt:AT,readAt:null,updateId:'42',boardId:ORDER_ID,itemId:THREAD_ID,boardName:'IT',itemTitle:'Task'};
 f.api.rpc=async(name,args)=>{
  requests.push(name);
  if(name==='wm_board_update_inbox_v3')return {mentions:{workspaceId:ws,userId:USER,unread:0,items:[]},reminders:{workspaceId:ws,userId:USER,unread:1,items:[reminder]},feedBadge:{workspaceId:ws,userId:USER,unreadCount:'127',asOf:AT}};
  return rpc(name,args);
 };
 const filtered=await f.sources.loadAll({timeTrackerModel:{total:1,items:[{id:'OT-001',kind:'ot',name:'QA',minutes:60,at:AT,view:'ot'}]}});
 const boards=filtered.sources.find(x=>x.source==='boards');
 assert.equal(boards.unreadCount,1);assert.equal(boards.feedBadge.unreadCount,'127');
 assert.equal(filtered.items.filter(x=>x.source==='boards').every(x=>x.kind==='reminder'),true);
 assert.equal(requests.filter(n=>n==='wm_board_update_inbox_v3').length,1);
 assert.equal(requests.includes('wm_board_update_inbox_v2'),false);
 assert.ok(filtered.items.some(x=>x.requiresAction));
 for(const failure of [{status:404},{status:403,code:'42501'},{status:503},{code:'PT409',status:409}]){
  requests.length=0;
  f.api.rpc=async(name,args)=>{requests.push(name);if(name==='wm_board_update_inbox_v3')throw Object.assign(new Error('Expected failure'),failure);return rpc(name,args);};
  await assert.rejects(f.sources.loadBoardMentions());
  assert.deepEqual(requests,['wm_board_update_inbox_v4','wm_board_update_inbox_v3'],'Never fall back on denied/unavailable/failed v3');
 }
});
