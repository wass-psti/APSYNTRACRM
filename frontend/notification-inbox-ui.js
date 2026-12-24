import {lucideMarkup} from './lucide-icons.js?v=cp-chatroom-01a-20261207';
import { describeNotification, filterNotificationItems } from "./notification-inbox.js?v=cp-notify-02-20261225";
import { memberAvatarContent, memberInitials } from "./member-avatars.js";

export const SOURCE_LABELS = Object.freeze({
  timetracker: "TimeTracker",
  "order-intake": "Order Intake",
  intracom: "IntraCom",
  chatroom: "Chatroom",
  fueltrans: "FuelTrans Support",
  tradelink: 'TradeLink',
  boards: 'Boards',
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
  if (!Number.isFinite(date.getTime())) return "Older";
  if (dayKey(value) === dayKey(now)) return "Today";
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (dayKey(value) === dayKey(yesterday)) return "Yesterday";
  const age = now.getTime() - date.getTime();
  if (age < 7 * 24 * 60 * 60 * 1000) return "Last 7 days";
  return "Older";
}

/** Short age like Monday: "now", "5m", "3h", "2 days", then the date. */
export function notificationAge(value, now = new Date()) {
  const ms = new Date(now).getTime() - Date.parse(value);
  if (!Number.isFinite(ms)) return "";
  const minutes = Math.floor(Math.max(0, ms) / 60000);
  if (minutes < 1) return "now";
  if (minutes < 60) return minutes + "m";
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours + "h";
  const days = Math.floor(hours / 24);
  if (days < 30) return days + (days === 1 ? " day" : " days");
  return formatter.format(new Date(value)).replace(/,? \d{1,2}:\d{2}.*$/, "");
}

function formatTime(value, formatter) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return formatter.format(date);
}

const formatter = new Intl.DateTimeFormat("en-PH", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

const sourceIcons = {
  timetracker: "clock",
  "order-intake": "clipboard-list",
  intracom: "messages-square",
  chatroom: "message-circle",
  fueltrans: "ticket",
  tradelink: "link",
  boards: "message-circle",
};
function icon(name) {
  return '<svg width="18" height="18" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8">' + lucideMarkup(name) + '</svg>';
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

function renderItem(item, formatter, now) {
  const sourceLabel = SOURCE_LABELS[item.source] || item.source;
  const view = describeNotification(item);
  const searchText = [view.headline, view.action, view.context, view.message, item.title, sourceLabel, item.kind]
    .join(" ").toLocaleLowerCase();
  const id = escapeHtml(item.id);
  const actorId = typeof item.metadata?.actorId === "string" ? item.metadata.actorId : "";
  const avatar = view.actor
    ? '<span class="aps-notify-avatar is-person" aria-hidden="true">' + memberAvatarContent(memberInitials(view.actor), actorId) + '</span>'
    : '<span class="aps-notify-avatar" aria-hidden="true">' + icon(sourceIcons[item.source] || "bell") + '</span>';
  const pending = item.requiresAction ? '<span class="aps-notify-flag">Needs action</span>' : "";
  const markRead = item.isUnread && !item.requiresAction
    ? '<button type="button" class="aps-notify-mark" data-notification-read="' + id + '" aria-label="Mark read, ' +
      escapeHtml(view.headline) + '" title="Mark as read">' + icon("check") + '<span class="sr-only">Mark read</span></button>'
    : "";
  return '<li data-notify-text="' + escapeHtml(searchText) + '" data-notify-source="' + escapeHtml(item.source) +
    '" data-unread="' + Boolean(item.isUnread) + '" class="aps-notify-row' + (item.isUnread ? " is-unread" : "") + '">' +
    '<button type="button" class="tt-notify-item aps-notify-card tt-notify-' + escapeHtml(item.source) + '" data-notification-open="' + id + '">' +
    avatar +
    '<span class="aps-notify-main">' +
     '<span class="aps-notify-line"><span class="aps-notify-what"><strong>' + escapeHtml(view.headline) + '</strong>' +
      (view.action ? ' <span class="aps-notify-action">' + escapeHtml(view.action) + '</span>' : "") + '</span>' +
      '<time datetime="' + escapeHtml(item.createdAt) + '" title="' + escapeHtml(formatTime(item.createdAt, formatter)) + '">' +
      escapeHtml(notificationAge(item.createdAt, now)) + '</time>' +
      (item.isUnread || item.requiresAction ? '<span class="aps-notify-dot"><span class="sr-only">' + (item.requiresAction ? "Needs action" : "Unread") + '</span></span>' : "") +
     '</span>' +
     (view.message ? '<span class="aps-message aps-notify-message">' + escapeHtml(view.message) + '</span>' : "") +
     '<span class="aps-notify-context">' + icon(sourceIcons[item.source] || "bell") + escapeHtml(sourceLabel) +
      (view.context ? ' · ' + escapeHtml(view.context) : "") + '</span>' + pending +
    '</span></button>' + markRead + '</li>';
}

/** Render only real source notifications. Pending approvals remain action items. */
export function renderNotificationInbox(snapshot, {
  filter = "all",
  unreadOnly = false,
  now = new Date(),
} = {}) {
  if (!snapshot || !Array.isArray(snapshot.items)) {
    return '<div class="aps-monday-notification-empty"><h3>Loading notifications</h3>' +
      '<p>Your signed application notifications will appear here.</p></div>';
  }

  const items = filterNotificationItems(snapshot, { filter, unreadOnly });
  const groups = ["Today", "Yesterday", "Last 7 days", "Older"];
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
  const separateActivity = '<p class="aps-monday-notification-hint">Fund Tracker alerts and general board activity remain in their existing application views. They are not recipient-specific unread notifications and do not contribute to this badge.</p>';

  const available = Array.isArray(snapshot.sources) ? snapshot.sources.filter(row => row.status === "success").length : 0;
  const health = '<details class="aps-source-health"><summary>Application status' +
    (sourceStatus ? ' · ' + available + ' of ' + snapshot.sources.length + ' available' : '') +
    '</summary>' + summary + sourceStatus + separateActivity + '</details>';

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
    } else if (filter === "mentioned") {
      message = unreadOnly ? "No unread mentions." : "No one has mentioned you yet.";
    } else if (filter === "assigned") {
      message = unreadOnly ? "Nothing new waiting on you." : "Nothing is waiting on you.";
    } else if (unreadOnly) {
      message = knownUnread > 0 ? "Unread notifications exist outside the current results." : "You're all caught up.";
    } else if (hasFailedSources) {
      message = "Some notification sources are unavailable; results may be incomplete.";
    } else if (knownUnread > 0 || knownActions > 0) {
      message = "Notifications exist outside the current results.";
    } else if (hasPartialCounts) {
      message = "No notifications in the returned results.";
    }

    return failures + health +
      '<div class="aps-monday-notification-empty"><h3>' + message + '</h3>' +
      '<p>New updates from your connected applications will appear here.</p></div>';
  }

  const byDay = new Map(groups.map(label => [label, []]));
  for (const item of items) {
    byDay.get(groupLabel(item.createdAt, now)).push(item);
  }
  const sections = groups.map((label) => {
    const rows = byDay.get(label);
    if (!rows.length) return "";
    return '<section class="tt-notify-group" aria-label="' + label + '">' +
      '<h3 class="tt-notify-group-title">' + label + '</h3>' +
      '<ul class="tt-notify-list" role="list">' + rows.map(item => renderItem(item, formatter, now)).join("") + '</ul>' +
      '</section>';
  }).join("");

  return failures + sections + health;
}
