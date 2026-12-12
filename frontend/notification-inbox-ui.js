import { filterNotificationItems } from "./notification-inbox.js?v=cp-crm-notifications-01a6-20261211";

const SOURCE_LABELS = Object.freeze({
  timetracker: "TimeTracker",
  "order-intake": "Order Intake",
  intracom: "IntraCom",
  chatroom: "Chatroom",
  fm1: "FM1 Ticketing",
  tradelink: 'TradeLink',
});

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

function dayKey(value) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function groupLabel(value, now) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "Earlier";
  if (dayKey(value) === dayKey(now)) return "Today";
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (dayKey(value) === dayKey(yesterday)) return "Yesterday";
  const age = now.getTime() - date.getTime();
  if (age < 7 * 24 * 60 * 60 * 1000) return "Last 7 days";
  return "Earlier";
}

function formatTime(value, formatter) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return formatter.format(date);
}

function initials(source) {
  const labels = {
    timetracker: "TT",
    "order-intake": "OI",
    intracom: "IC",
    chatroom: "CR",
    fm1: "FM",
    tradelink: 'TL',
  };
  return labels[source] || "CRM";
}

function renderSourceStatus(sources) {
  if (!Array.isArray(sources) || sources.length === 0) return "";

  const rows = sources.map((source) => {
    const label = SOURCE_LABELS[source.source] || source.source;
    const status = source.status === "success"
      ? "Available"
      : source.status === "skipped"
        ? "Not available"
        : "Unavailable";
    const statusClass = source.status === "success"
      ? "success"
      : source.status === "skipped"
        ? "skipped"
        : "error";
    let counts = "";

    if (source.status === "success") {
      const returned = Number.isSafeInteger(source.itemCount) ? source.itemCount : 0;
      const unread = Number.isSafeInteger(source.unreadCount) ? source.unreadCount : 0;
      const pending = Number.isSafeInteger(source.pendingCount) ? source.pendingCount : 0;
      const unreadLabel = source.countsPartial ? "unread in returned page" : "unread";
      counts = returned + " returned · " + unread + " " + unreadLabel + " · " + pending + " need action";
    } else if (source.status === "skipped") {
      counts = (source.reason || "Not available in this workspace.") + " · counts unavailable";
    } else {
      counts = (source.error || "Source could not refresh.") + " · counts unavailable";
    }

    return '<span class="tt-notify-chip tt-notify-source-status" data-notification-source-status="' +
      statusClass + '"><strong>' + escapeHtml(label) + '</strong> · ' +
      escapeHtml(status) + ' · ' + escapeHtml(counts) + '</span>';
  }).join("");

  return '<section class="tt-notify-summary" role="group" aria-label="Notification source status" ' +
    'data-notification-sources>' + rows + '</section>';
}

function renderItem(item, formatter) {
  const sourceLabel = SOURCE_LABELS[item.source] || item.source;
  const searchText = [
    item.title,
    item.message,
    sourceLabel,
    item.kind,
  ].join(" ").toLocaleLowerCase();
  const marker = item.requiresAction
    ? '<span class="tt-notify-chip">Needs action</span>'
    : item.isUnread
      ? '<span class="tt-notify-pending"><span class="sr-only">Unread</span></span>'
      : "";

  return '<li data-notify-text="' + escapeHtml(searchText) + '">' +
    '<button type="button" class="tt-notify-item tt-notify-' + escapeHtml(item.source) +
    '" data-notification-open="' + escapeHtml(item.id) + '">' +
    '<span class="tt-notify-avatar" aria-hidden="true">' + initials(item.source) + '</span>' +
    '<span class="tt-notify-text"><strong>' + escapeHtml(item.title) + '</strong>' +
    '<span>' + escapeHtml(item.message) + '</span>' +
    '<span class="tt-notify-source">' + escapeHtml(sourceLabel) + '</span></span>' +
    '<span class="tt-notify-meta"><time datetime="' + escapeHtml(item.createdAt) + '">' +
    escapeHtml(formatTime(item.createdAt, formatter)) + '</time>' + marker + '</span></button>' +
    (item.isUnread && !item.requiresAction
      ? '<div class="tt-notify-summary"><button type="button" class="tt-notify-chip" data-notification-read="' +
        escapeHtml(item.id) + '">Mark read</button></div>'
      : "") +
    '</li>';
}

/** Render only real source notifications. Pending approvals remain action items. */
export function renderNotificationInbox(snapshot, {
  filter = "all",
  now = new Date(),
} = {}) {
  if (!snapshot || !Array.isArray(snapshot.items)) {
    return '<div class="aps-monday-notification-empty"><h3>Loading notifications</h3>' +
      '<p>Your signed application notifications will appear here.</p></div>';
  }

  const items = filterNotificationItems(snapshot, { filter });
  const groups = ["Today", "Yesterday", "Last 7 days", "Earlier"];
  const partialCounts = (Array.isArray(snapshot.failedSources) && snapshot.failedSources.length > 0) ||
    (Array.isArray(snapshot.sources) && snapshot.sources.some((source) => source.countsPartial === true));
  const unreadLabel = partialCounts ? "known unread" : "unread";
  const actionLabel = partialCounts ? "known need action" : "need action";
  const summary = '<div class="tt-notify-summary">' +
    '<span class="tt-notify-chip">' + snapshot.unreadCount + ' ' + unreadLabel + '</span>' +
    '<span class="tt-notify-chip">' + snapshot.pendingCount + ' ' + actionLabel + '</span></div>';
  const failures = Array.isArray(snapshot.failedSources) && snapshot.failedSources.length
    ? '<div class="tt-notify-summary" role="status"><span class="tt-notify-chip">Some sources could not refresh: ' +
      escapeHtml(snapshot.failedSources.map((source) => SOURCE_LABELS[source] || source).join(", ")) +
      '</span></div>'
    : "";
  const sourceStatus = renderSourceStatus(snapshot.sources);
  const separateActivity = '<p class="aps-monday-notification-hint">Fund Tracker alerts and board activity remain in their existing application views. They are not recipient-specific unread notifications and do not contribute to this badge.</p>';

  if (!items.length) {
    const knownUnread = Number.isSafeInteger(snapshot.unreadCount) ? snapshot.unreadCount : 0;
    const knownActions = Number.isSafeInteger(snapshot.pendingCount) ? snapshot.pendingCount : 0;
    const hasFailedSources = (Array.isArray(snapshot.failedSources) && snapshot.failedSources.length > 0) ||
      (Array.isArray(snapshot.sources) && snapshot.sources.some((source) => source.status === "error"));
    const hasPartialCounts = Array.isArray(snapshot.sources) &&
      snapshot.sources.some((source) => source.countsPartial === true);
    let message = "You're all caught up.";

    if (filter === "unread") {
      if (knownUnread > 0) {
        message = "Unread notifications exist outside the current results.";
      } else if (hasFailedSources) {
        message = "No unread notifications in available sources; some sources are unavailable.";
      } else if (hasPartialCounts) {
        message = "No unread notifications in the returned results.";
      } else {
        message = "No unread notifications.";
      }
    } else if (filter === "action") {
      if (knownActions > 0) {
        message = "Action-required items exist outside the current results.";
      } else if (hasFailedSources) {
        message = "No pending actions in available sources; some sources are unavailable.";
      } else {
        message = "No pending actions.";
      }
    } else if (hasFailedSources) {
      message = "Some notification sources are unavailable; results may be incomplete.";
    } else if (knownUnread > 0 || knownActions > 0) {
      message = "Notifications exist outside the current results.";
    } else if (hasPartialCounts) {
      message = "No notifications in the returned results.";
    }

    return summary + sourceStatus + failures + separateActivity +
      '<div class="aps-monday-notification-empty"><h3>' + message + '</h3>' +
      '<p>New updates from your connected applications will appear here.</p></div>';
  }

  const formatter = new Intl.DateTimeFormat("en-PH", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
  const byDay = new Map(groups.map(label => [label, []]));
  for (const item of items) {
    byDay.get(groupLabel(item.createdAt, now)).push(item);
  }
  const sections = groups.map((label) => {
    const rows = byDay.get(label);
    if (!rows.length) return "";
    return '<section class="tt-notify-group" aria-label="' + label + '">' +
      '<h3 class="tt-notify-group-title">' + label + '</h3>' +
      '<ul class="tt-notify-list" role="list">' + rows.map(item => renderItem(item, formatter)).join("") + '</ul>' +
      '</section>';
  }).join("");

  return summary + sourceStatus + failures + separateActivity + sections;
}
