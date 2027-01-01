import {normalizeFeedBadge} from './board-feed-badge.js';
import { fuelTransApplicationHref } from "./fueltrans-application-route.js";
import { OrderIntakeOperationalClient } from "./order-intake-operational-client.js";
import { orderIntakeHref } from "./order-intake-route.js";
import { createIntracomRepository } from "./apps/Intracom/native-repository.js?v=cp-crm-notifications-01a6-20261211";
import { TRADELINK_BOARD_ID } from './tradelink-board-items.js';
import { tradeLinkApplicationHref } from './tradelink-application-route.js';
import { isQuotationApprovalStage,quotationApprovalStageLabel } from './tradelink/quotation-approval-projection.js';
import { WORK_MANAGEMENT_WORKSPACE_ID, isWorkspaceId } from "./workspace-identity.js";

// Only retryable read failures signal overload. Permission, validation and
// session changes must not be mistaken for temporary service pressure.
export function isTransientNotificationError(error) {
  if ([401, 403].includes(error?.status)) return false;
  return ["NETWORK_UNAVAILABLE", "REQUEST_TIMEOUT", "57014", "53300", "PGRST003"]
    .includes(error?.code) || [408, 429, 502, 503, 504, 520].includes(error?.status);
}

const object = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const validDate = (value) =>
  typeof value === "string" && Number.isFinite(Date.parse(value));
const count = (value) =>
  Number.isSafeInteger(value) && value >= 0 ? value : 0;
const requireCount = (value, label) => {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error(label + " is invalid.");
  }
  return value;
};

function requireSession(auth, userId) {
  if (!auth?.isSignedIn || auth.userId !== userId) {
    throw new Error("The signed CRM session changed while loading notifications.");
  }
}

/** Plain one-line preview of a Board update body (text or rich JSON), at most 160 characters. */
function updateSnippet(body) {
  let text = "";
  if (typeof body === "string") text = body;
  else if (object(body) || Array.isArray(body)) {
    const parts = [];
    const walk = (node) => {
      if (parts.join(" ").length > 400 || node === null || typeof node !== "object") return;
      if (typeof node.text === "string") parts.push(node.text);
      if (typeof node.label === "string" && node.type === "mention") parts.push("@" + node.label);
      for (const child of Array.isArray(node) ? node : Array.isArray(node.content) ? node.content : []) walk(child);
    };
    walk(body);
    text = parts.join(" ");
  }
  text = text.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  return text.length > 160 ? text.slice(0, 159).trimEnd() + "…" : text;
}

function notification(source, id, values) {
  if (!source || !id || !validDate(values.createdAt)) return null;
  return Object.freeze({
    id: source + ":" + id,
    source,
    sourceId: String(id),
    kind: values.kind || "update",
    title: String(values.title || "Application update"),
    message: String(values.message || ""),
    createdAt: values.createdAt,
    href: String(values.href || ""),
    isUnread: values.isUnread === true,
    requiresAction: values.requiresAction === true,
    metadata: object(values.metadata) ? values.metadata : {},
  });
}

function mapTimeTracker(model) {
  if (!object(model) || !Array.isArray(model.items)) {
    throw new Error("TimeTracker notification projection is invalid.");
  }
  const pendingCount = requireCount(model.total, "TimeTracker pending count");
  if (pendingCount < model.items.length) {
    throw new Error("TimeTracker pending count is smaller than its returned items.");
  }

  const items = model.items.map((item) => {
    if (!object(item) || !["ot", "leave"].includes(item.kind) ||
        typeof item.id !== "string" || !item.id ||
        typeof item.name !== "string" || !item.name.trim() ||
        !validDate(item.at)) {
      throw new Error("TimeTracker notification item is invalid.");
    }
    const view = item.kind === "leave" ? "leave" : "ot";
    const title = view === "ot" ? "Overtime approval" : "Leave approval";
    const detail = view === "ot"
      ? item.name + " · " + (Number.isInteger(item.minutes) ? item.minutes + " minutes" : "Pending review")
      : item.name + " · " + (item.date || "Leave request");
    const mapped = notification("timetracker", item.id, {
      kind: item.kind,
      title,
      message: detail,
      createdAt: item.at,
      href: "#/time-tracker/" + view,
      requiresAction: true,
      metadata: {
        requestId: item.id,
        view,
        actorName: item.name.trim(),
      },
    });
    if (!mapped) throw new Error("TimeTracker notification item could not be mapped.");
    return mapped;
  });

  return {
    items,
    // Pending approvals are action-required work, not unread messages.
    unreadCount: 0,
    pendingCount,
  };
}

function mapOrderIntake(page) {
  if (!object(page) || !Array.isArray(page.rows) ||
      page.rows.length > 50 || typeof page.hasMore !== "boolean") {
    throw new Error("Order Intake notification response is invalid.");
  }

  const items = page.rows.map((row) => {
    if (!object(row) || !isWorkspaceId(row.id) ||
        !isWorkspaceId(row.order_id) || !validDate(row.created_at) ||
        !(row.read_at === null || validDate(row.read_at))) {
      throw new Error("Order Intake notification row is invalid.");
    }
    const mapped = notification("order-intake", row.id, {
      kind: "order_update",
      title: row.po_number || "Order Intake update",
      message: [row.status, row.message].filter(Boolean).join(" · "),
      createdAt: row.created_at,
      href: orderIntakeHref("all-orders", {}, row.order_id),
      isUnread: row.read_at == null,
      metadata: {
        orderId: row.order_id,
        recordKind: row.record_kind || "native",
      },
    });
    if (!mapped) throw new Error("Order Intake notification row could not be mapped.");
    return mapped;
  });

  return {
    items,
    unreadCount: items.filter((item) => item.isUnread).length,
    pendingCount: 0,
    // Order Intake exposes a 50-row page, not a global unread count.
    countsPartial: page.hasMore,
  };
}

function mapIntracom(inbox) {
  if (!object(inbox) || !Array.isArray(inbox.notifications) ||
      typeof inbox.hasMore !== "boolean") {
    throw new Error("INTRACOM notification response is invalid.");
  }
  const unreadCount = requireCount(inbox.unreadCount, "INTRACOM unread count");
  const totalCount = requireCount(inbox.totalCount, "INTRACOM total count");
  const validNextCursor = inbox.nextCursor === null ||
    (object(inbox.nextCursor) && Object.keys(inbox.nextCursor).length === 2 &&
      isWorkspaceId(inbox.nextCursor.id) && validDate(inbox.nextCursor.createdAt));
  if (inbox.notifications.length > 50 || totalCount < inbox.notifications.length ||
      unreadCount > totalCount || !validNextCursor ||
      inbox.hasMore !== (inbox.nextCursor !== null)) {
    throw new Error("INTRACOM notification counts or cursor are invalid.");
  }

  const items = inbox.notifications.map((row) => {
    if (!object(row) || !isWorkspaceId(row.id) ||
        !isWorkspaceId(row.threadId) ||
        !["mention", "assignment", "reply", "lifecycle"].includes(row.kind) ||
        typeof row.eventKind !== "string" || !row.eventKind ||
        !Number.isSafeInteger(row.eventVersion) || row.eventVersion < 1 ||
        !isWorkspaceId(row.actorId) || !object(row.actor) ||
        typeof row.threadReference !== "string" ||
        typeof row.threadTitle !== "string" ||
        typeof row.departmentId !== "string" ||
        !(row.replyId === null || isWorkspaceId(row.replyId)) ||
        !validDate(row.createdAt) ||
        !(row.readAt === null || validDate(row.readAt)) ||
        typeof row.isUnread !== "boolean" ||
        row.isUnread !== (row.readAt === null)) {
      throw new Error("INTRACOM notification row is invalid.");
    }
    const actor = row.actor.displayName || row.actor.name || "A team member";
    const route = new URLSearchParams({
      threadId: row.threadId,
      notificationId: row.id,
      kind: row.kind,
      eventKind: row.eventKind,
      eventVersion: String(row.eventVersion),
      unread: String(row.isUnread),
    });
    if (row.replyId) route.set("replyId", row.replyId);
    const mapped = notification("intracom", row.id, {
      kind: row.kind,
      title: row.threadTitle || row.threadReference || "INTRACOM discussion",
      message: actor + " · " + String(row.eventKind || row.kind || "updated").replaceAll("_", " "),
      createdAt: row.createdAt,
      href: "#/intracom?" + route.toString(),
      isUnread: row.isUnread,
      metadata: {
        threadId: row.threadId,
        eventKind: row.eventKind,
        eventVersion: row.eventVersion,
        replyId: row.replyId,
        notificationId: row.id,
        actorId: row.actorId,
        actorName: actor,
        threadTitle: row.threadTitle || row.threadReference || "",
      },
    });
    if (!mapped) throw new Error("INTRACOM notification row could not be mapped.");
    return mapped;
  });

  return {
    items,
    unreadCount,
    pendingCount: 0,
  };
}

function mapChatroom(result, workspaceId) {
  if (!object(result) || result.workspaceId !== workspaceId ||
      !Array.isArray(result.conversations)) {
    throw new Error("Chatroom conversation response is invalid.");
  }

  const now = Date.now();
  let nextMuteExpiryAt = null;
  const unreadCounts = result.conversations.map((row) => {
    if (!object(row) || !isWorkspaceId(row.id)) {
      throw new Error("Chatroom conversation row is invalid.");
    }
    const count = requireCount(row.unreadCount, "Chatroom unread count");
    // Personal mute suppresses alerts, never underlying message unread state.
    const deadline = typeof row.muteUntil === "string" ? Date.parse(row.muteUntil) : NaN;
    const muted = row.muteUntil === "forever" || deadline > now;
    if (count > 0 && deadline > now && (nextMuteExpiryAt === null || deadline < nextMuteExpiryAt)) nextMuteExpiryAt = deadline;
    return muted ? 0 : count;
  });
  const items = result.conversations.map((row, index) => {
    const unread = unreadCounts[index];
    if (unread === 0) return null;
    if (!validDate(row.lastMessageAt)) {
      throw new Error("Chatroom unread conversation timestamp is invalid.");
    }
    // The existing RPC returns the latest sequence inside its lastMessage object.
    const lastSequence = row.lastMessage?.sequence ?? row.lastSequence;
    if (!Number.isSafeInteger(lastSequence) || lastSequence < 1) {
      throw new Error("Chatroom unread conversation sequence is invalid.");
    }
    const name = row.displayName || row.title || "Chatroom conversation";
    const mapped = notification("chatroom", row.id + ":" + lastSequence, {
      kind: "unread_messages",
      title: "New messages · " + name,
      message: unread + (unread === 1 ? " unread message" : " unread messages"),
      createdAt: row.lastMessageAt,
      href: "#/chatroom?conversationId=" + encodeURIComponent(row.id),
      isUnread: true,
      metadata: {
        conversationId: row.id,
        lastSequence,
        unreadCount: unread,
        conversationName: name,
      },
    });
    if (!mapped) throw new Error("Chatroom notification could not be mapped.");
    return mapped;
  }).filter(Boolean);

  return {
    items,
    unreadCount: unreadCounts.reduce((total, value) => total + value, 0),
    pendingCount: 0,
    ...(nextMuteExpiryAt !== null ? {nextMuteExpiryAt} : {}),
  };
}

function mapTradeLinkApprovalInbox(inbox){
 if(!object(inbox)||typeof inbox.enabled!=='boolean'||!Array.isArray(inbox.items)||inbox.items.length>50)throw new Error('TradeLink approval notification response is invalid.');
 const pendingCount=requireCount(inbox.pendingCount,'TradeLink pending count');
 if(pendingCount<inbox.items.length||(!inbox.enabled&&(pendingCount!==0||inbox.items.length!==0)))throw new Error('TradeLink notification count is invalid.');
 if(!inbox.enabled)return null;
 const ids=new Set();
 const items=inbox.items.map(row=>{
  if(!object(row)||!isWorkspaceId(row.documentId)||!Number.isSafeInteger(row.revision)||row.revision<1||!isQuotationApprovalStage(row.stage)||
   typeof row.documentNumber!=='string'||!row.documentNumber||!validDate(row.createdAt))throw new Error('TradeLink approval notification row is invalid.');
  const id=row.documentId+':'+row.revision+':'+row.stage;
  if(ids.has(id))throw new Error('Duplicate TradeLink approval notification.');ids.add(id);
  return notification('tradelink',id,{kind:'quotation_approval',title:'Quotation approval · '+row.documentNumber,
   message:quotationApprovalStageLabel(row.stage)+' · Revision '+row.revision,createdAt:row.createdAt,
   href:tradeLinkApplicationHref('documents/record/'+row.documentId),requiresAction:true,
   metadata:{documentId:row.documentId,revision:row.revision,stage:row.stage}});
 });
 return {items,unreadCount:0,pendingCount};
}

/**
 * Adapters for the five existing signed notification sources and optional TradeLink approvals.
 * Every read and acknowledgement continues through its owning application API.
 */
export function createNotificationSources({
  auth,
  api,
  workspaceId,
  orderIntakeClient = null,
  intracomRepository = null,
} = {}) {
  const userId = auth?.userId;
  if (!auth?.isSignedIn || !isWorkspaceId(userId) ||
      !isWorkspaceId(workspaceId) || typeof api?.rpc !== "function") {
    throw new TypeError("Unified notifications require the existing signed CRM session.");
  }

  const orderClient = orderIntakeClient ||
    new OrderIntakeOperationalClient({ auth, api, workspaceId });
  const intracom = workspaceId === WORK_MANAGEMENT_WORKSPACE_ID
    ? intracomRepository || createIntracomRepository({ auth, api, workspaceId })
    : null;

  function current() {
    requireSession(auth, userId);
  }

  async function loadTimeTracker(model, error) {
    current();
    if (error) {
      throw error instanceof Error ? error : new Error(String(error));
    }
    return mapTimeTracker(model);
  }

  async function loadOrderIntake() {
    current();
    const page = await orderClient.notifications({ offset: 0 });
    current();
    return mapOrderIntake(page);
  }

  async function loadIntracom() {
    current();
    if (!intracom) {
      return {
        status: "skipped",
        reason: "Not available in this workspace.",
        items: [],
        unreadCount: 0,
        pendingCount: 0,
      };
    }
    const inbox = await intracom.loadNotifications({ kind: "all", limit: 50 });
    current();
    return mapIntracom(inbox);
  }

  async function loadChatroom() {
    current();
    if (workspaceId !== WORK_MANAGEMENT_WORKSPACE_ID) {
      return {
        status: "skipped",
        reason: "Not available in this workspace.",
        items: [],
        unreadCount: 0,
        pendingCount: 0,
      };
    }
    const result = await api.rpc("chatroom_list_conversations_v1", {
      p_workspace_id: workspaceId,
    });
    current();
    return mapChatroom(result, workspaceId);
  }

  async function loadFuelTrans() {
    current();
    let inbox;
    try {
      inbox = await api.rpc("fueltrans_notification_inbox_v1", {p_workspace_id: workspaceId});
    } catch (error) {
      if (error?.code === "PGRST202") return null;
      throw error;
    }
    current();
    if (inbox === null) return null;
    if (inbox?.workspaceId !== workspaceId || inbox.userId !== userId ||
        !Array.isArray(inbox.items) || inbox.items.length > 50) {
      throw new Error("FuelTrans inbox scope is invalid.");
    }
    const items = inbox.items.map(row => {
      if (!isWorkspaceId(row?.id) || !validDate(row.created_at) || typeof row.message !== "string" ||
          !(row.read_at === null || validDate(row.read_at))) throw new Error("Invalid FuelTrans alert.");
      const ticketId = row.ticket_id;
      return notification("fueltrans", row.id, {
        kind: "ticket.created", title: "New FuelTrans ticket", message: row.message,
        createdAt: row.created_at, isUnread: row.read_at === null,
        href: fuelTransApplicationHref(ticketId ? "ticket/" + encodeURIComponent(ticketId) : "tickets"),
        metadata: {ticketId, createdBy: row.created_by},
      });
    });
    return {items, unreadCount: requireCount(inbox.unread, "FuelTrans unread count"), pendingCount: 0};
  }

  // CP-NOTIFY-02: who mentioned you and what they wrote. Optional: before its
  // migration, or on any failure, mentions keep their board and item context.
  async function addMentionDetails(items){
    if(!items.length)return;
    let details;
    try{details=await api.rpc('wm_board_update_mention_details_v1',{p_workspace_id:workspaceId,p_ids:items.map(item=>item.sourceId)});current();}
    catch(error){if(error?.message?.includes('signed CRM session'))throw error;return;}
    if(details?.workspaceId!==workspaceId||details.userId!==userId||!Array.isArray(details.items))return;
    const byId=new Map(details.items.filter(row=>isWorkspaceId(row?.id)&&typeof row.authorName==='string').map(row=>[row.id,row]));
    items.forEach((item,index)=>{
      const row=byId.get(item.sourceId);if(!row)return;
      items[index]=Object.freeze({...item,message:updateSnippet(row.snippet)||item.message,
        metadata:Object.freeze({...item.metadata,actorId:isWorkspaceId(row.authorId)?row.authorId:item.metadata.actorId,actorName:row.authorName.trim()||item.metadata.actorName})});
    });
  }
  async function loadBoardMentions(){
    current();let inbox,reminders=null,feedBadge=null,combined,desktopMeta={},activities=null;
    try{
      try{combined=await api.rpc('wm_board_update_inbox_v4',{p_workspace_id:workspaceId});}
      catch(v4Error){if(v4Error?.code!=='PGRST202')throw v4Error;combined=await api.rpc('wm_board_update_inbox_v3',{p_workspace_id:workspaceId});}
    }catch(v3Error){
      // Fall back only if this new RPC is absent during a mixed-version release.
      // An actual denial or a failed query must not reveal muted alerts via v2.
      if(v3Error?.code!=='PGRST202')throw v3Error;
      try{combined=await api.rpc('wm_board_update_inbox_v2',{p_workspace_id:workspaceId});}
      catch(v2Error){
        if(v2Error?.code!=='PGRST202'&&v2Error?.status!==404)throw v2Error;
        try{inbox=await api.rpc('wm_board_update_mentions_inbox_v1',{p_workspace_id:workspaceId});}
        catch(fallback){if(fallback?.code==='PGRST202'||fallback?.status===404)return null;throw fallback;}
      }
    }
    if(combined){inbox=combined.mentions;reminders=combined.reminders;activities=combined.activities??null;feedBadge=normalizeFeedBadge(combined.feedBadge,workspaceId,userId);
      if(typeof combined.desktopEnabled==='boolean'&&validDate(combined.desktopObservedAt))desktopMeta={desktopEnabled:combined.desktopEnabled,desktopObservedAt:combined.desktopObservedAt};
    }
    current();
    if(inbox?.workspaceId!==workspaceId||inbox.userId!==userId||!Array.isArray(inbox.items)||inbox.items.length>50)throw Error('Board mention inbox scope is invalid.');
    const ids=new Set(),items=inbox.items.map(row=>{
      if(!isWorkspaceId(row?.id)||ids.has(row.id)||!isWorkspaceId(row.boardId)||!isWorkspaceId(row.itemId)||!(/^[1-9][0-9]{0,18}$/.test(row.updateId||''))||
       !(row.replyId===null||isWorkspaceId(row.replyId))||!validDate(row.createdAt)||!(row.readAt===null||validDate(row.readAt))||typeof row.boardName!=='string'||typeof row.itemTitle!=='string')throw Error('Invalid Board mention.');
      ids.add(row.id);
      // CP-NOTIFY-02: the update text is the message; board and item are the context.
      return notification('boards',row.id,{kind:'mention',title:row.itemId===row.boardId?'Mentioned in Board Discussion':'Mentioned in a Board update',message:updateSnippet(row.body)||row.boardName+' · '+row.itemTitle,createdAt:row.createdAt,isUnread:row.readAt===null,
       href:'#/boards/'+row.boardId+'/items?updateItem='+row.itemId+'&update='+row.updateId,
       metadata:{boardId:row.boardId,itemId:row.itemId,updateId:row.updateId,replyId:row.replyId,boardName:row.boardName,itemTitle:row.itemTitle,
        actorId:isWorkspaceId(row.authorId)?row.authorId:null,actorName:typeof row.authorName==='string'&&row.authorName.trim()?row.authorName.trim():null}});
    });
    const unread=requireCount(inbox.unread,'Board mentions unread count');
    await addMentionDetails(items);
    if(reminders===null)return {items,unreadCount:unread,pendingCount:0};
    current();
    if(reminders?.workspaceId!==workspaceId||reminders.userId!==userId||!Array.isArray(reminders.items)||reminders.items.length>50)throw Error('Board reminder inbox scope is invalid.');
    const remindersSeen=new Set(),reminderItems=reminders.items.map(row=>{
      if(!isWorkspaceId(row?.id)||remindersSeen.has(row.id)||ids.has(row.id)||!isWorkspaceId(row.boardId)||!isWorkspaceId(row.itemId)||!(/^[1-9][0-9]{0,18}$/.test(row.updateId||''))||
       !validDate(row.createdAt)||!(row.readAt===null||validDate(row.readAt))||typeof row.boardName!=='string'||typeof row.itemTitle!=='string')throw Error('Invalid Board reminder.');
      remindersSeen.add(row.id);
      return notification('boards',row.id,{kind:'reminder',title:'Board update reminder',message:row.boardName+' · '+row.itemTitle,createdAt:row.createdAt,isUnread:row.readAt===null,
       href:'#/boards/'+row.boardId+'/items?updateItem='+row.itemId+'&update='+row.updateId,metadata:{boardId:row.boardId,itemId:row.itemId,updateId:row.updateId,boardName:row.boardName,itemTitle:row.itemTitle}});
    });
    let activityItems=[],activityUnread=0;
    if(activities!==null){
      if(activities.workspaceId!==workspaceId||activities.userId!==userId||!Array.isArray(activities.items)||activities.items.length>50)throw Error('Board activity inbox scope is invalid.');
      const titles={own_reply:'Replied to your update',thread_reply:'Replied in a followed thread',reactions:'Reacted to your update',owned:'Posted on your item',subscribed:'Posted on a followed item',assigned:'Assigned an item to you'};
      activityItems=activities.items.map(row=>{
        if(!Object.hasOwn(titles,row?.kind)||!isWorkspaceId(row.id)||ids.has(row.id)||remindersSeen.has(row.id)||!isWorkspaceId(row.boardId)||!isWorkspaceId(row.itemId)||!(row.kind==='assigned'?row.updateId===null&&row.replyId===null:/^[1-9][0-9]{0,18}$/.test(row.updateId||''))||!(row.replyId===null||isWorkspaceId(row.replyId))||!validDate(row.createdAt)||!(row.readAt===null||validDate(row.readAt))||typeof row.boardName!=='string'||typeof row.itemTitle!=='string')throw Error('Invalid Board activity notification.');
        ids.add(row.id);
        return notification('boards',row.id,{kind:row.kind,title:titles[row.kind],message:row.boardName+' · '+row.itemTitle,createdAt:row.createdAt,isUnread:row.readAt===null,
         href:'#/boards/'+row.boardId+'/items?updateItem='+row.itemId+(row.updateId?'&update='+row.updateId:''),metadata:{boardId:row.boardId,itemId:row.itemId,updateId:row.updateId,replyId:row.replyId,boardName:row.boardName,itemTitle:row.itemTitle}});
      });
      activityUnread=requireCount(activities.unread,'Board activity unread count');
    }
    return {items:[...items,...reminderItems,...activityItems].sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt)).slice(0,50),
      unreadCount:unread+requireCount(reminders.unread,'Board reminders unread count')+activityUnread,pendingCount:0,...(feedBadge?{feedBadge}:{}),...desktopMeta};
  }

  async function loadTradeLink(){
    current();
    if(workspaceId!==WORK_MANAGEMENT_WORKSPACE_ID)return null;
    let inbox;
    try{inbox=await api.rpc('tl03_quotation_pending_approvals',{p_board_id:TRADELINK_BOARD_ID,p_limit:50});}
    catch(error){if(error?.code==='PGRST202')return null;throw error;}
    current();
    return mapTradeLinkApprovalInbox(inbox);
  }

  async function loadAll({ timeTrackerModel = null, timeTrackerError = null } = {}) {
    current();
    const definitions = [
      ["timetracker", () => loadTimeTracker(timeTrackerModel, timeTrackerError)],
      ["order-intake", loadOrderIntake],
      ["intracom", loadIntracom],
      ["chatroom", loadChatroom],
      ['tradelink',loadTradeLink],
      ['fueltrans',loadFuelTrans],
      ['boards',loadBoardMentions],
    ];

    const results = (await Promise.all(definitions.map(async ([source, load]) => {
      try {
        const value = await load();
        if((source==='tradelink'||source==='fueltrans'||source==='boards')&&value===null)return null;
        const status = value.status === "skipped" ? "skipped" : "success";
        return {
          source,
          status,
          items: status === "success" ? value.items : [],
          unreadCount: status === "success" ? value.unreadCount : 0,
          pendingCount: status === "success" ? value.pendingCount : 0,
          countsPartial: status === "success" && value.countsPartial === true,
          ...(source==='boards'&&status==='success'&&value.feedBadge?{feedBadge:value.feedBadge}:{}),
          ...(source==='boards'&&status==='success'&&typeof value.desktopEnabled==='boolean'?{desktopEnabled:value.desktopEnabled,desktopObservedAt:value.desktopObservedAt}:{}),
          ...(source==='chatroom'&&status==='success'&&Number.isFinite(value.nextMuteExpiryAt)?{nextMuteExpiryAt:value.nextMuteExpiryAt}:{}),
          reason: status === "skipped" ? String(value.reason || "Not available in this workspace.") : "",
        };
      } catch (error) {
        return {
          source,
          status: "error",
          items: [],
          unreadCount: 0,
          pendingCount: 0,
          error: error instanceof Error ? error.message : "Source unavailable.",
          transient: isTransientNotificationError(error),
        };
      }
    }))).filter(Boolean);

    current();
    const items = results.flatMap((result) => result.items);
    return Object.freeze({
      workspaceId,
      userId,
      items: Object.freeze(items),
      sources: Object.freeze(results),
      unreadCount: results.reduce((total, result) => total + result.unreadCount, 0),
      pendingCount: results.reduce((total, result) => total + result.pendingCount, 0),
      failedSources: results.filter((result) => result.status === "error").map((result) => result.source),
      skippedSources: results.filter((result) => result.status === "skipped").map((result) => result.source),
    });
  }

  async function markRead(item) {
    current();
    if (!object(item) || typeof item.source !== "string" ||
        !object(item.metadata)) {
      throw new TypeError("A valid notification item is required.");
    }

    let receipt;
    if (item.source === "order-intake") {
      receipt = await orderClient.markNotificationRead(item.sourceId);
    } else if (item.source === "intracom") {
      if (!intracom) throw new Error("INTRACOM is not available in this workspace.");
      const threadId = item.metadata.threadId;
      const detail = await intracom.loadThread(threadId);
      current();
      receipt = await intracom.submit({
        requestId: globalThis.crypto?.randomUUID?.(),
        threadId,
        expectedVersion: detail.thread.version,
        action: "mark-read",
        record: { notificationId: item.metadata.notificationId || item.sourceId },
      });
    } else if (item.source === "chatroom") {
      const conversationId = item.metadata.conversationId;
      const sequence = item.metadata.lastSequence;
      if (!isWorkspaceId(conversationId) ||
          !Number.isSafeInteger(sequence) || sequence < 1) {
        throw new Error("Chatroom read-state reference is invalid.");
      }
      const chatroomReceipt = await api.rpc("chatroom_mark_read_v1", {
        p_workspace_id: workspaceId,
        p_conversation_id: conversationId,
        p_sequence: sequence,
      });
      if (!object(chatroomReceipt) || chatroomReceipt.conversationId !== conversationId) {
        throw new Error("Chatroom receipt thread mismatch.");
      }
      const delivered = count(chatroomReceipt.lastDeliveredSequence);
      const read = count(chatroomReceipt.lastReadSequence);
      if (read > delivered || read < sequence) {
        throw new Error("Invalid Chatroom receipt.");
      }
      receipt = read;
    } else if (item.source === "fueltrans") {
      receipt = await api.rpc("fueltrans_notification_read_v1", {p_workspace_id: workspaceId, p_id: item.sourceId});
      if (receipt !== item.sourceId) throw new Error("FuelTrans receipt mismatch.");
    } else if (item.source === 'boards') {
      if(!isWorkspaceId(item.sourceId))throw Error('Invalid mention receipt reference.');
      receipt=await api.rpc(item.kind==='reminder'?'wm_board_update_reminder_read_v1':['own_reply','thread_reply','reactions','owned','subscribed','assigned'].includes(item.kind)?'wm_board_activity_notification_read_v1':'wm_board_update_mention_read_v1',{p_workspace_id:workspaceId,p_id:item.sourceId},{retryUnauthorized:false});
      if(receipt!==item.sourceId)throw Error('Board mention receipt mismatch.');
    } else if (item.source === 'tradelink') {
      throw new Error('TradeLink approvals are action-required items and do not have an unread state.');
    } else if (item.source === "timetracker") {
      throw new Error("TimeTracker approvals are action-required items and do not have an unread state.");
    } else {
      throw new Error("Unsupported notification source.");
    }

    current();
    return receipt;
  }

  return Object.freeze({
    loadAll,
    loadFuelTrans,
    loadBoardMentions,
    markRead,
  });
}
