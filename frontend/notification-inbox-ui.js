import { filterNotificationItems } from "./notification-inbox.js";

const SOURCE_LABELS = Object.freeze({
  timetracker: "TimeTracker",
  "order-intake": "Order Intake",
  intracom: "IntraCom",
  chatroom: "Chatroom",
  fm1: "FM1 Ticketing",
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

function formatTime(value) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-PH", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function renderItem(item) {
  const sourceLabel = SOURCE_LABELS[item.source] || item.source;
  const searchText = [
    item.title,
    item.message,
    sourceLabel,
    item.kind,
  ].join(" ").toLocaleLowerCase();

  return '<li class="aps-notify-row" data-notify-text="' + escapeHtml(searchText) + '">' +
    '<div class="aps-notify-item">' +
    '<button type="button" class="aps-notify-open" data-notification-open="' + escapeHtml(item.id) + '">' +
    '<span class="aps-notify-indicator' + (item.isUnread ? ' is-unread' : '') + '" aria-hidden="true"></span>' +
    '<span class="aps-notify-copy"><strong>' + escapeHtml(item.title) + '</strong>' +
    '<span class="aps-notify-message">' + escapeHtml(item.message) + '</span>' +
    '<span class="aps-notify-source">' + escapeHtml(sourceLabel) + '</span></span>' +
    '<span class="aps-notify-meta"><time datetime="' + escapeHtml(item.createdAt) + '">' +
    escapeHtml(formatTime(item.createdAt)) + '</time>' +
    (item.requiresAction ? '<span class="aps-notify-action">Needs action</span>' : '') +
    '</span></button>' +
    (item.isUnread && !item.requiresAction
      ? '<button type="button" class="aps-notify-mark-read" data-notification-read="' +
        escapeHtml(item.id) + '" aria-label="Mark ' + escapeHtml(item.title) + ' as read">Mark read</button>'
      : '') +
    '</div></li>';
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
  const summary = '<div class="aps-notify-summary">' +
    '<span>' + snapshot.unreadCount + ' unread</span>' +
    '<span>' + snapshot.pendingCount + ' need action</span></div>';
  const failures = Array.isArray(snapshot.failedSources) && snapshot.failedSources.length
    ? '<p class="aps-notify-source-warning" role="status">Some sources could not refresh: ' +
      escapeHtml(snapshot.failedSources.map((source) => SOURCE_LABELS[source] || source).join(", ")) +
      '.</p>'
    : "";

  if (!items.length) {
    const message = filter === "unread"
      ? "No unread notifications."
      : filter === "action"
        ? "No pending actions."
        : "You're all caught up.";
    return summary + failures +
      '<div class="aps-monday-notification-empty"><h3>' + message + '</h3>' +
      '<p>New updates from your connected applications will appear here.</p></div>';
  }

  const sections = groups.map((label) => {
    const rows = items.filter((item) => groupLabel(item.createdAt, now) === label);
    if (!rows.length) return "";
    return '<section class="aps-notify-group" aria-label="' + label + '">' +
      '<h3 class="aps-notify-group-title">' + label + '</h3>' +
      '<ul class="aps-notify-list" role="list">' + rows.map(renderItem).join("") + '</ul>' +
      '</section>';
  }).join("");

  return summary + failures + sections;
}
