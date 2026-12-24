import {normalizeFeedBadge} from './board-feed-badge.js';
const object = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const validDate = (value) => typeof value === "string" && Number.isFinite(Date.parse(value));
const count = (value) => Number.isSafeInteger(value) && value >= 0 ? value : 0;
const validCount = (value) => Number.isSafeInteger(value) && value >= 0;

const SOURCE_ORDER = Object.freeze([
  "timetracker",
  "order-intake",
  "intracom",
  "chatroom",
]);
const SOURCE_NAMES = new Set([...SOURCE_ORDER,'tradelink','fueltrans','boards']);
const FILTERS = new Set(["all", "unread", "action", "mentioned", "assigned"]);

function compareNotifications(left, right) {
  const dateDifference = Date.parse(right.createdAt) - Date.parse(left.createdAt);
  if (dateDifference !== 0) return dateDifference;
  return left.id.localeCompare(right.id);
}

function normalizeItem(item, source) {
  if (!object(item) || typeof item.id !== "string" ||
      typeof item.source !== "string" || item.source !== source ||
      typeof item.sourceId !== "string" || !validDate(item.createdAt) ||
      typeof item.title !== "string") {
    return null;
  }

  return Object.freeze({
    ...item,
    id: item.id,
    source,
    sourceId: item.sourceId,
    kind: String(item.kind || "update"),
    title: item.title,
    message: String(item.message || ""),
    createdAt: item.createdAt,
    href: String(item.href || ""),
    isUnread: item.isUnread === true,
    requiresAction: item.requiresAction === true,
    metadata: object(item.metadata) ? item.metadata : {},
  });
}

function failedSource(source, error) {
  return {
    source,
    status: "error",
    items: [],
    unreadCount: 0,
    pendingCount: 0,
    itemCount: 0,
    countsPartial: false,
    error: String(error || "Source unavailable."),
    reason: "",
  };
}

function normalizeSourceResult(source, sourceResult) {
  if (!object(sourceResult) || sourceResult.source !== source ||
      !["success", "error", "skipped"].includes(sourceResult.status) ||
      !Array.isArray(sourceResult.items)) {
    return failedSource(source, "Source result is incomplete or invalid.");
  }

  if (sourceResult.status === "error") {
    return failedSource(source, sourceResult.error || "Source unavailable.");
  }

  if (sourceResult.status === "skipped") {
    return {
      source,
      status: "skipped",
      items: [],
      unreadCount: 0,
      pendingCount: 0,
      itemCount: 0,
      countsPartial: false,
      error: "",
      reason: String(sourceResult.reason || "Not available in this workspace."),
    };
  }

  if (!validCount(sourceResult.unreadCount) ||
      !validCount(sourceResult.pendingCount) ||
      (sourceResult.countsPartial !== undefined && typeof sourceResult.countsPartial !== "boolean")) {
    return failedSource(source, "Source counts are invalid.");
  }

  const items = sourceResult.items.map((item) => normalizeItem(item, source));
  if (items.some((item) => item === null)) {
    return failedSource(source, "Source notification items are invalid.");
  }
  const returnedUnread = items.filter((item) => item.isUnread).length;
  const returnedActions = items.filter((item) => item.requiresAction).length;
  if (sourceResult.unreadCount < returnedUnread ||
      sourceResult.pendingCount < returnedActions) {
    return failedSource(source, "Source counts do not cover returned unread or action-required items.");
  }

  return {
    source,
    status: "success",
    items,
    unreadCount: sourceResult.unreadCount,
    pendingCount: sourceResult.pendingCount,
    itemCount: items.length,
    countsPartial: sourceResult.countsPartial === true,
    error: "",
    reason: "",
  };
}

/**
 * Combines the five source snapshots without taking ownership of their read state.
 * Source unread and pending totals remain authoritative and separate.
 */
export function aggregateNotificationSources(snapshot) {
  if (!object(snapshot) || !Array.isArray(snapshot.sources)) {
    throw new TypeError("Notification source results are required.");
  }

  const sourceResults = new Map();
  for (const sourceResult of snapshot.sources) {
    if (!object(sourceResult) || typeof sourceResult.source !== "string" ||
        !SOURCE_NAMES.has(sourceResult.source)) {
      throw new TypeError("Notification source identity is invalid.");
    }
    if (sourceResults.has(sourceResult.source)) {
      throw new TypeError("Notification source result is duplicated.");
    }
    sourceResults.set(sourceResult.source, sourceResult);
  }

  const itemsById = new Map();
  const availableOrder=[...SOURCE_ORDER,...['tradelink','fueltrans','boards'].filter(name=>sourceResults.has(name))];
  const sources = availableOrder.map((sourceName) => {
    const sourceResult = sourceResults.get(sourceName);
    const normalized = sourceResult
      ? normalizeSourceResult(sourceName, sourceResult)
      : failedSource(sourceName, "Source result is missing.");

    for (const item of normalized.items) {
      const previous = itemsById.get(item.id);
      if (!previous) {
        itemsById.set(item.id, item);
        continue;
      }

      // Repeated pages can contain the same source notification. Keep the
      // newest projection and never turn a known unread item into a read one.
      const preferred = compareNotifications(item, previous) < 0 ? item : previous;
      itemsById.set(item.id, Object.freeze({
        ...preferred,
        isUnread: item.isUnread || previous.isUnread,
        requiresAction: item.requiresAction || previous.requiresAction,
      }));
    }

    return Object.freeze({
      source: normalized.source,
      status: normalized.status,
      unreadCount: normalized.unreadCount,
      pendingCount: normalized.pendingCount,
      itemCount: normalized.itemCount,
      countsPartial: normalized.countsPartial,
      error: normalized.error,
      reason: normalized.reason,
      ...(sourceName==='boards'&&normalized.status==='success'&&normalizeFeedBadge(sourceResult?.feedBadge,snapshot.workspaceId,snapshot.userId)?{feedBadge:normalizeFeedBadge(sourceResult.feedBadge,snapshot.workspaceId,snapshot.userId)}:{}),
    });
  });

  const items = Array.from(itemsById.values()).sort(compareNotifications);
  const unreadCount = sources.reduce((total, source) => total + source.unreadCount, 0);
  const pendingCount = sources.reduce((total, source) => total + source.pendingCount, 0);
  const failedSources = sources
    .filter((source) => source.status === "error")
    .map((source) => source.source);
  const skippedSources = sources
    .filter((source) => source.status === "skipped")
    .map((source) => source.source);

  return Object.freeze({
    workspaceId: snapshot.workspaceId || "",
    userId: snapshot.userId || "",
    items: Object.freeze(items),
    sources: Object.freeze(sources),
    unreadCount,
    pendingCount,
    unreadItemCount: items.filter((item) => item.isUnread).length,
    actionItemCount: items.filter((item) => item.requiresAction).length,
    failedSources: Object.freeze(failedSources),
    skippedSources: Object.freeze(skippedSources),
    ...(sources.find(source=>source.source==='boards')?.feedBadge?{feedBadge:sources.find(source=>source.source==='boards').feedBadge}:{}),
  });
}

export function filterNotificationItems(snapshot, {
  filter = "all",
  unreadOnly = false,
  source = "all",
  query = "",
} = {}) {
  if (!object(snapshot) || !Array.isArray(snapshot.items)) {
    throw new TypeError("A notification snapshot is required.");
  }
  if (!FILTERS.has(filter)) {
    throw new TypeError("Notification filter must be all, unread, action, mentioned or assigned.");
  }
  if (typeof source !== "string" || !source.trim()) {
    throw new TypeError("Notification source filter is invalid.");
  }

  const search = String(query || "").trim().toLocaleLowerCase();
  return snapshot.items.filter((item) => {
    if (filter === "unread" && !item.isUnread) return false;
    if (filter === "action" && !item.requiresAction) return false;
    if (filter === "mentioned" && notificationTab(item) !== "mentioned") return false;
    if (filter === "assigned" && notificationTab(item) !== "assigned") return false;
    if (unreadOnly && !item.isUnread && !item.requiresAction) return false;
    if (source !== "all" && item.source !== source) return false;
    if (!search) return true;
    return [item.title, item.message, item.source, item.kind]
      .some((value) => String(value || "").toLocaleLowerCase().includes(search));
  });
}

export function notificationBadgeCount(value) {
  const total = count(value);
  if (total > 99) return "99+";
  return total > 0 ? String(total) : "";
}

export function notificationSourceCounts(snapshot) {
  if (!object(snapshot) || !Array.isArray(snapshot.sources)) {
    throw new TypeError("A notification snapshot is required.");
  }

  return snapshot.sources.map((source) => ({
    source: source.source,
    status: source.status,
    unreadCount: source.unreadCount,
    pendingCount: source.pendingCount,
    itemCount: source.itemCount,
    countsPartial: source.countsPartial,
    error: source.error,
    reason: source.reason,
  }));
}

/** CP-NOTIFY-02: which tab an item belongs to besides All. */
export function notificationTab(item) {
  if (!object(item)) return "other";
  if (item.kind === "mention") return "mentioned";
  if (item.requiresAction === true || item.kind === "assignment") return "assigned";
  return "other";
}

const plain = (value) => typeof value === "string" ? value.trim() : "";
/**
 * CP-NOTIFY-02: one wording for every application.
 * headline: who did it (or the application); action: what happened;
 * context: where (board and item, thread, request); message: the detail.
 */
export function describeNotification(item) {
  const meta = object(item?.metadata) ? item.metadata : {};
  const actor = plain(meta.actorName);
  const join = (...parts) => parts.map(plain).filter(Boolean).join(" › ");
  const base = {actor, headline: actor || plain(item?.title), action: "", context: "", message: plain(item?.message)};
  switch (item?.source) {
    case "boards":
      return {...base, headline: actor || "Board update",
        action: item.kind === "reminder" ? "Reminder about an update" : actor ? "mentioned you in an update" : "You were mentioned in an update",
        context: join(meta.boardName, meta.itemTitle)};
    case "intracom": {
      const verbs = {mention: "mentioned you", assignment: "assigned you", reply: "replied"};
      return {...base, action: verbs[item.kind] || plain(meta.eventKind).replaceAll("_", " ") || "updated a discussion",
        context: plain(meta.threadTitle) || plain(item.title), message: verbs[item.kind] ? "" : base.message};
    }
    case "timetracker":
      return {...base, action: meta.view === "leave" ? "filed leave · needs your approval" : "filed overtime · needs your approval",
        context: meta.view === "leave" ? "Leave requests" : "Overtime requests",
        message: base.message.replace(new RegExp("^" + actor.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + " · "), "")};
    case "chatroom":
      return {...base, headline: plain(meta.conversationName) || "Chatroom", action: "sent new messages", context: "Chatroom"};
    case "tradelink":
      return {...base, headline: plain(item.title).replace(/^Quotation approval · /, "Quotation "), action: "needs your approval", context: "Quotation approvals"};
    case "order-intake":
      return {...base, headline: plain(item.title), action: "was updated", context: "Orders"};
    case "fueltrans":
      return {...base, headline: "New ticket", action: "", context: "Tickets"};
    default:
      return base;
  }
}
