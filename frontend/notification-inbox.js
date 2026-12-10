const object = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const validDate = (value) =>
  typeof value === "string" && Number.isFinite(Date.parse(value));
const count = (value) =>
  Number.isSafeInteger(value) && value >= 0 ? value : 0;

const FILTERS = new Set(["all", "unread", "action"]);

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

/**
 * Combines source snapshots without taking ownership of their read state.
 * Source unread and pending totals remain authoritative and separate.
 */
export function aggregateNotificationSources(snapshot) {
  if (!object(snapshot) || !Array.isArray(snapshot.sources)) {
    throw new TypeError("Notification source results are required.");
  }

  const itemsById = new Map();
  const sources = snapshot.sources.map((sourceResult) => {
    if (!object(sourceResult) || typeof sourceResult.source !== "string" ||
        !["success", "error"].includes(sourceResult.status) ||
        !Array.isArray(sourceResult.items)) {
      throw new TypeError("Notification source result is invalid.");
    }

    const items = sourceResult.status === "success"
      ? sourceResult.items
          .map((item) => normalizeItem(item, sourceResult.source))
          .filter(Boolean)
      : [];

    for (const item of items) {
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
      source: sourceResult.source,
      status: sourceResult.status,
      unreadCount: sourceResult.status === "success" ? count(sourceResult.unreadCount) : 0,
      pendingCount: sourceResult.status === "success" ? count(sourceResult.pendingCount) : 0,
      itemCount: items.length,
      error: sourceResult.status === "error"
        ? String(sourceResult.error || "Source unavailable.")
        : "",
    });
  });

  const items = Array.from(itemsById.values()).sort(compareNotifications);
  const unreadCount = sources.reduce((total, source) => total + source.unreadCount, 0);
  const pendingCount = sources.reduce((total, source) => total + source.pendingCount, 0);
  const failedSources = sources
    .filter((source) => source.status === "error")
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
  });
}

export function filterNotificationItems(snapshot, {
  filter = "all",
  source = "all",
  query = "",
} = {}) {
  if (!object(snapshot) || !Array.isArray(snapshot.items)) {
    throw new TypeError("A notification snapshot is required.");
  }
  if (!FILTERS.has(filter)) {
    throw new TypeError("Notification filter must be all, unread or action.");
  }
  if (typeof source !== "string" || !source.trim()) {
    throw new TypeError("Notification source filter is invalid.");
  }

  const search = String(query || "").trim().toLocaleLowerCase();
  return snapshot.items.filter((item) => {
    if (filter === "unread" && !item.isUnread) return false;
    if (filter === "action" && !item.requiresAction) return false;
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
  }));
}
