import { OrderIntakeOperationalClient } from "./order-intake-operational-client.js";
import { orderIntakeHref } from "./order-intake-route.js";
import { createIntracomRepository } from "./apps/Intracom/native-repository.js";
import { Fm1ApiClient } from "./fm1/api-client.js";
import { WORK_MANAGEMENT_WORKSPACE_ID, isWorkspaceId } from "./workspace-identity.js";

const object = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const validDate = (value) =>
  typeof value === "string" && Number.isFinite(Date.parse(value));
const count = (value) =>
  Number.isSafeInteger(value) && value >= 0 ? value : 0;

function requireSession(auth, userId) {
  if (!auth?.isSignedIn || auth.userId !== userId) {
    throw new Error("The signed CRM session changed while loading notifications.");
  }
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
  if (!model) return { items: [], unreadCount: 0, pendingCount: 0 };
  if (!Array.isArray(model.items)) {
    throw new Error("TimeTracker notification projection is invalid.");
  }

  const items = model.items.map((item) => {
    const title =
      item.kind === "ot" ? "Overtime approval" : "Leave approval";
    const detail =
      item.kind === "ot"
        ? item.name + " · " + (Number.isInteger(item.minutes) ? item.minutes + " minutes" : "Pending review")
        : item.name + " · " + (item.date || "Leave request");
    return notification("timetracker", item.id, {
      kind: item.kind,
      title,
      message: detail,
      createdAt: item.at,
      href: "#/time-tracker/" + (item.view === "leave" ? "leave" : "ot"),
      requiresAction: true,
      metadata: {
        requestId: item.id,
        view: item.view,
      },
    });
  }).filter(Boolean);

  return {
    items,
    // Pending approvals are action-required work, not unread messages.
    unreadCount: 0,
    pendingCount: count(model.total),
  };
}

function mapOrderIntake(page) {
  if (!object(page) || !Array.isArray(page.rows)) {
    throw new Error("Order Intake notification response is invalid.");
  }

  const items = page.rows.map((row) => {
    if (!object(row) || !isWorkspaceId(row.id) ||
        !isWorkspaceId(row.order_id) || !validDate(row.created_at)) return null;
    return notification("order-intake", row.id, {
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
  }).filter(Boolean);

  return {
    items,
    unreadCount: items.filter((item) => item.isUnread).length,
    pendingCount: 0,
  };
}

function mapIntracom(inbox) {
  if (!object(inbox) || !Array.isArray(inbox.notifications)) {
    throw new Error("INTRACOM notification response is invalid.");
  }

  const items = inbox.notifications.map((row) => {
    if (!object(row) || !isWorkspaceId(row.id) ||
        !isWorkspaceId(row.threadId) || !validDate(row.createdAt)) return null;
    const actor = row.actor?.displayName || row.actor?.name || "A team member";
    const route = new URLSearchParams({
      threadId: row.threadId,
      notificationId: row.id,
      kind: row.kind,
      eventKind: row.eventKind,
      eventVersion: String(row.eventVersion),
      unread: String(row.isUnread === true),
    });
    if (row.replyId) route.set("replyId", row.replyId);
    return notification("intracom", row.id, {
      kind: row.kind,
      title: row.threadTitle || row.threadReference || "INTRACOM discussion",
      message: actor + " · " + String(row.eventKind || row.kind || "updated").replaceAll("_", " "),
      createdAt: row.createdAt,
      href: "#/intracom?" + route.toString(),
      isUnread: row.isUnread === true,
      metadata: {
        threadId: row.threadId,
        eventKind: row.eventKind,
        eventVersion: row.eventVersion,
        replyId: row.replyId,
        notificationId: row.id,
      },
    });
  }).filter(Boolean);

  return {
    items,
    unreadCount: count(inbox.unreadCount),
    pendingCount: 0,
  };
}

function mapChatroom(result, workspaceId) {
  if (!object(result) || result.workspaceId !== workspaceId ||
      !Array.isArray(result.conversations)) {
    throw new Error("Chatroom conversation response is invalid.");
  }

  const items = result.conversations.map((row) => {
    if (!object(row) || !isWorkspaceId(row.id) ||
        !validDate(row.lastMessageAt) || count(row.unreadCount) < 1) return null;
    // The existing RPC returns the latest sequence inside its lastMessage object.
    const lastSequence = row.lastMessage?.sequence ?? row.lastSequence;
    if (!Number.isSafeInteger(lastSequence) || lastSequence < 1) return null;
    const name = row.displayName || row.title || "Chatroom conversation";
    const unread = count(row.unreadCount);
    return notification("chatroom", row.id + ":" + lastSequence, {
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
      },
    });
  }).filter(Boolean);

  return {
    items,
    unreadCount: items.reduce((total, item) => total + count(item.metadata.unreadCount), 0),
    pendingCount: 0,
  };
}

function mapFm1(inbox) {
  if (!object(inbox) || !Array.isArray(inbox.items)) {
    throw new Error("FM1 notification response is invalid.");
  }

  const items = inbox.items.map((row) => {
    if (!object(row) || !isWorkspaceId(row.id) ||
        !isWorkspaceId(row.ticket_id) || !validDate(row.created_at)) return null;
    return notification("fm1", row.id, {
      kind: row.event_type || "ticket_update",
      title: row.title || row.ticket_number || "FM1 ticket update",
      message: row.message || row.subject || "",
      createdAt: row.created_at,
      href: "#/fm1/ticket/" + encodeURIComponent(row.ticket_id) + "?source=notification",
      isUnread: row.read_at == null,
      metadata: {
        ticketId: row.ticket_id,
        ticketNumber: row.ticket_number || "",
      },
    });
  }).filter(Boolean);

  return {
    items,
    unreadCount: count(inbox.unread_total),
    pendingCount: 0,
  };
}

/**
 * Adapters for the five existing signed notification sources.
 * Every read and acknowledgement continues through its owning application API.
 */
export function createNotificationSources({
  auth,
  api,
  workspaceId,
  orderIntakeClient = null,
  intracomRepository = null,
  fm1Client = null,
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
  const fm1 = fm1Client || new Fm1ApiClient(api);

  function current() {
    requireSession(auth, userId);
  }

  async function loadTimeTracker(model) {
    current();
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
    if (!intracom) return { items: [], unreadCount: 0, pendingCount: 0 };
    const inbox = await intracom.loadNotifications({ kind: "all", limit: 50 });
    current();
    return mapIntracom(inbox);
  }

  async function loadChatroom() {
    current();
    if (workspaceId !== WORK_MANAGEMENT_WORKSPACE_ID) {
      return { items: [], unreadCount: 0, pendingCount: 0 };
    }
    const result = await api.rpc("chatroom_list_conversations_v1", {
      p_workspace_id: workspaceId,
    });
    current();
    return mapChatroom(result, workspaceId);
  }

  async function loadFm1() {
    current();
    const inbox = await fm1.notificationInbox(workspaceId, {
      limit: 50,
      offset: 0,
    });
    current();
    return mapFm1(inbox);
  }

  async function loadAll({ timeTrackerModel = null } = {}) {
    current();
    const definitions = [
      ["timetracker", () => loadTimeTracker(timeTrackerModel)],
      ["order-intake", loadOrderIntake],
      ["intracom", loadIntracom],
      ["chatroom", loadChatroom],
      ["fm1", loadFm1],
    ];

    const results = await Promise.all(definitions.map(async ([source, load]) => {
      try {
        const value = await load();
        return {
          source,
          status: "success",
          items: value.items,
          unreadCount: value.unreadCount,
          pendingCount: value.pendingCount,
        };
      } catch (error) {
        return {
          source,
          status: "error",
          items: [],
          unreadCount: 0,
          pendingCount: 0,
          error: error instanceof Error ? error.message : "Source unavailable.",
        };
      }
    }));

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
    } else if (item.source === "fm1") {
      receipt = await fm1.markNotificationRead(workspaceId, item.sourceId);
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
    markRead,
  });
}
