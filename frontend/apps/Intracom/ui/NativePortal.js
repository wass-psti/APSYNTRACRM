import {
  createElement as h,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createIntracomRepository } from "../native-repository.js";
import { createIntracomAttachmentClient } from "../attachments.js";
import { AttachmentPanel } from "./AttachmentPanel.js";
import { createBrowserCommandRecoveryStore } from "../command-recovery.js";
import { PRIORITIES, OUTCOMES, STATUSES, TYPES } from "../contracts.js";
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  FormField,
  Icon,
  LoadingState,
  PageHeader,
  StatusBadge,
  SurfaceCard,
} from "./components.js";
import "./portal.css";
import "../styles.css";

const PAGE_ITEMS = [
  { id: "feed", label: "Discussion Feed", icon: "messages-square" },
  { id: "notifications", label: "Notification Inbox", icon: "bell" },
  { id: "toolbox", label: "Daily Toolbox", icon: "calendar-days" },
  { id: "departments", label: "Department Workspaces", icon: "building" },
  { id: "new", label: "New Thread", icon: "file-plus" },
  {
    id: "reports",
    label: "Management Reports",
    icon: "chart-no-axes-column-increasing",
  },
];

const FEED_ITEMS = [
  "All Departments",
  "My Department",
  "Assigned to Me",
  "Closed",
];

const TOOLBOX_WORKDAYS = [
  { id: 1, label: "Monday" },
  { id: 2, label: "Tuesday" },
  { id: 3, label: "Wednesday" },
  { id: 4, label: "Thursday" },
  { id: 5, label: "Friday" },
  { id: 6, label: "Saturday" },
  { id: 7, label: "Sunday" },
];

const TOOLBOX_QUEUE_GUIDANCE = {
  Open: "High-priority and unassigned work first, followed by newly opened discussions.",
  "In Progress":
    "Overdue and due-today work first, followed by the next target dates.",
  "Waiting for Input":
    "Longest-waiting items first, with the requested input and follow-up owner.",
  Closed: "Recent closures first, followed by the full historical closed list.",
};

const SORT_ITEMS = [
  { id: "latest", name: "Latest activity" },
  { id: "relevance", name: "Relevance" },
];

const EVENT_LABELS = {
  create: "Thread published",
  edit: "Description edited",
  rename: "Thread renamed",
  delete: "Thread deleted",
  reply: "Reply posted",
  attach: "Attachment added",
  "hide-reply": "Reply hidden",
  update: "Progress updated",
  transfer: "Thread transferred",
  "request-close": "Closure requested",
  close: "Thread closed",
  "request-reopen": "Reopening requested",
  reopen: "Thread reopened",
  pin: "Pin changed",
};

function reportRange(days = 30) {
  const end = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const start = new Date(end + "T00:00:00Z");
  start.setUTCDate(start.getUTCDate() - days + 1);
  return { start: start.toISOString().slice(0, 10), end };
}

function formatDate(value) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-PH", {
    timeZone: "Asia/Manila",
    dateStyle: "medium",
  }).format(new Date(value));
}

function formatDateTime(value) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-PH", {
    timeZone: "Asia/Manila",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function personName(id, snapshot, people) {
  if (snapshot?.name) return snapshot.name;
  return (
    people.find((person) => person.id === id)?.name ||
    (id ? "Former participant" : "Unassigned")
  );
}

function isMissingToolboxBriefingRpc(error) {
  const code = String(error?.code || "");
  return (
    code === "PGRST202" ||
    code === "42883" ||
    /intracom_toolbox_briefing_v1.*(not found|does not exist|schema cache)/i.test(
      error?.message || "",
    )
  );
}

function safeLink(value) {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) &&
      !url.username &&
      !url.password
      ? url.href
      : "";
  } catch {
    return "";
  }
}

function FormattedText({ value }) {
  const tokens =
    /(\*\*[^*\n]+\*\*|\*[^*\n]+\*|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\))/g;
  const parts = String(value ?? "")
    .split(tokens)
    .map((part, index) => {
      if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
        return h("strong", { key: index }, part.slice(2, -2));
      }
      if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
        return h("em", { key: index }, part.slice(1, -1));
      }
      const link = part.match(/^\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)$/);
      if (link) {
        const href = safeLink(link[2]);
        if (href) {
          return h(
            "a",
            {
              key: index,
              href,
              target: "_blank",
              rel: "noopener noreferrer",
            },
            link[1],
          );
        }
      }
      return part;
    });
  return h("span", { className: "ic-rich-text ic-formatted" }, ...parts);
}

function Field({
  id: suppliedId,
  name,
  label,
  value = "",
  type = "text",
  required = false,
  hint = "",
  placeholder = "",
  onChange,
}) {
  const id = suppliedId || "ic-native-" + name;
  return h(
    FormField,
    { id, label, hint },
    h("input", {
      id,
      name,
      type,
      ...(onChange
        ? { value: value ?? "", onChange }
        : { defaultValue: value ?? "" }),
      required,
      placeholder,
    }),
  );
}

function SelectField({
  id: suppliedId,
  name,
  label,
  options = [],
  value = "",
  emptyLabel = "",
  required = false,
  onChange,
}) {
  const id = suppliedId || "ic-native-" + name;
  return h(
    FormField,
    { id, label },
    h(
      "select",
      {
        id,
        name,
        ...(onChange
          ? { value: value ?? "", onChange }
          : { defaultValue: value ?? "" }),
        required,
      },
      emptyLabel ? h("option", { value: "" }, emptyLabel) : null,
      options.map((option) => {
        const item =
          typeof option === "string" ? { id: option, name: option } : option;
        return h("option", { key: item.id, value: item.id }, item.name);
      }),
    ),
  );
}

function TextAreaField({
  id: suppliedId,
  name,
  label,
  value = "",
  required = true,
  hint = "",
  rows = 4,
}) {
  const id = suppliedId || "ic-native-" + name;
  return h(
    FormField,
    { id, label, hint },
    h("textarea", {
      id,
      name,
      defaultValue: value ?? "",
      required,
      rows,
    }),
  );
}

function FieldGrid({ children }) {
  return h("div", { className: "ic-fields" }, children);
}

function NativeForm({
  kind,
  onSubmit,
  error,
  busy,
  submitLabel,
  submitIcon = "circle-check",
  children,
}) {
  return h(
    "form",
    {
      className: "ic-form",
      "data-native-form": kind,
      onSubmit,
    },
    children,
    error ? h("p", { className: "ic-form-error", role: "alert" }, error) : null,
    h(
      "div",
      { className: "ic-form__actions" },
      h(
        Button,
        { type: "submit", variant: "primary", disabled: busy },
        h(Icon, { name: submitIcon, size: 16 }),
        submitLabel,
      ),
    ),
  );
}

function ThreadList({
  items,
  people,
  departments,
  onOpen,
  onManage,
  selectionMode,
  selectedIds,
  onSelect,
  busy,
}) {
  if (!items.length) {
    return h(EmptyState, {
      title: "No matching discussions",
      description:
        "Try changing the search or filters, or create a new discussion.",
    });
  }

  return h(
    "div",
    { className: "ic-thread-list" },
    items.map((thread) =>
      h(
        "article",
        { key: thread.id, className: "ic-thread ic-thread-card" },
        h(
          "div",
          { className: "ic-thread-card__main" },
          h(
            "div",
            { className: "ic-thread-card__eyebrow" },
            selectionMode && thread.actions?.includes("delete")
              ? h("input", {
                  type: "checkbox",
                  checked: selectedIds.includes(thread.id),
                  disabled: busy,
                  onChange: () => onSelect(thread.id),
                  "aria-label": "Select " + thread.reference + " for deletion",
                })
              : null,
            h("span", { className: "ic-thread-reference" }, thread.reference),
            h(
              Badge,
              { tone: thread.priority === "High" ? "warning" : "neutral" },
              thread.priority,
            ),
            thread.pinned ? h(Badge, { tone: "info" }, "Pinned") : null,
            thread.isUnread
              ? h(Badge, { tone: "warning" }, "Unread · " + thread.unreadCount)
              : null,
            thread.isFollowing ? h(Badge, { tone: "info" }, "Following") : null,
          ),
          h(
            Button,
            {
              variant: "ghost",
              className: "ic-thread-card__title",
              "aria-label": thread.reference + " · " + thread.title,
              onClick: () => onOpen(thread.id),
            },
            thread.title,
          ),
          h(
            "p",
            { className: "ic-thread-card__meta" },
            (departments.find((item) => item.id === thread.departmentId)
              ?.name || thread.departmentId) +
              " · " +
              thread.type,
          ),
          thread.match
            ? h(
                "div",
                { className: "ic-search-excerpts" },
                h(
                  Button,
                  {
                    variant: "ghost",
                    className: "ic-search-excerpt",
                    onClick: () => onOpen(thread.id, thread.match.target || ""),
                    "aria-label":
                      "Open matching " + thread.match.label.toLowerCase(),
                  },
                  h("strong", null, thread.match.label + ": "),
                  thread.match.excerpt,
                ),
              )
            : null,
          thread.tags?.length
            ? h(
                "div",
                { className: "ic-tag-list" },
                thread.tags.map((tag) =>
                  h(Badge, { key: tag, tone: "neutral" }, tag),
                ),
              )
            : null,
        ),
        h(
          "div",
          { className: "ic-thread-card__side" },
          h(StatusBadge, { status: thread.status }),
          onManage &&
            thread.actions?.some((action) =>
              ["rename", "delete"].includes(action),
            )
            ? h(
                "div",
                { className: "ic-inline-actions" },
                thread.actions.includes("rename")
                  ? h(
                      Button,
                      {
                        variant: "ghost",
                        size: "small",
                        disabled: busy,
                        onClick: () => onManage("rename", [thread]),
                        "aria-label": "Rename " + thread.reference,
                      },
                      h(Icon, { name: "pencil", size: 15 }),
                      "Rename",
                    )
                  : null,
                thread.actions.includes("delete")
                  ? h(
                      Button,
                      {
                        variant: "ghost",
                        size: "small",
                        disabled: busy,
                        onClick: () => onManage("delete", [thread]),
                        "aria-label": "Delete " + thread.reference,
                      },
                      h(Icon, { name: "trash-2", size: 15 }),
                      "Delete",
                    )
                  : null,
              )
            : null,
          h(
            "div",
            { className: "ic-thread-card__detail" },
            h("span", null, "Owner"),
            h("strong", null, personName(thread.ownerId, null, people)),
          ),
          h(
            "div",
            { className: "ic-thread-card__detail" },
            h("span", null, "Last activity"),
            h("strong", null, formatDate(thread.lastActivity)),
          ),
          h(
            "div",
            { className: "ic-thread-card__detail" },
            h("span", null, "Due date"),
            h("strong", null, thread.targetDate || "—"),
          ),
          thread.nextAction
            ? h(
                "p",
                { className: "ic-thread-card__next" },
                h(Icon, { name: "flag", size: 14 }),
                thread.nextAction,
              )
            : null,
          thread.waitingOn
            ? h(
                "p",
                { className: "ic-thread-card__waiting" },
                "Waiting on " +
                  thread.waitingOn +
                  " · " +
                  thread.waitingFor +
                  " · " +
                  formatDate(thread.waitingSince),
              )
            : null,
        ),
      ),
    ),
  );
}

function EventLabel({ kind }) {
  return EVENT_LABELS[kind] || String(kind || "Activity").replaceAll("-", " ");
}

function notificationTitle(notification) {
  const titles = {
    mention: "You were mentioned",
    assignment: "A discussion was assigned to you",
    reply: "New reply in a discussion you're following or were quoted in",
    lifecycle: "Discussion lifecycle update",
  };
  return titles[notification.kind] || "INTRACOM update";
}

function notificationTarget(notification) {
  if (notification.replyId) return notification.replyId;
  return notification.eventKind === "create"
    ? "thread-created"
    : "event-" + notification.eventVersion;
}

function Timeline({ detail, people }) {
  const thread = detail.thread;
  const replies = detail.replies || [];
  const resolutions = detail.resolutions || [];
  const events = (detail.events || [])
    .filter((event) => event.kind !== "create")
    .map((event) => {
      const reply = replies.find((item) => item.id === event.replyId);
      const resolution = resolutions.find(
        (item) => item.version === event.version,
      );
      return {
        id: "event-" + event.version,
        kind: event.kind,
        actorId: event.actorId,
        actor: event.actor,
        recordedAt: event.recordedAt,
        reply,
        resolution,
      };
    });
  const timeline = [
    {
      id: "thread-created",
      kind: "create",
      actorId: thread.author_id,
      actor: thread.author_snapshot,
      recordedAt: thread.created_at,
      body: thread.body,
      original: true,
    },
    ...events,
  ].sort((left, right) =>
    String(left.recordedAt || "").localeCompare(String(right.recordedAt || "")),
  );

  return h(
    SurfaceCard,
    {
      title: h(
        "span",
        { className: "ic-card-heading" },
        h(Icon, { name: "activity", size: 17 }),
        "Activity timeline",
      ),
      description:
        replies.filter((reply) => !reply.hidden).length +
        " visible replies · " +
        (detail.events || []).length +
        " recorded events",
    },
    h(
      "ol",
      {
        className: "ic-activity-timeline",
        "aria-label": "Thread activity timeline",
      },
      timeline.map((event) =>
        h(
          "li",
          {
            key: event.id,
            className: "ic-timeline-item",
            "data-kind": event.kind,
            "data-native-target": event.reply?.id || event.id,
            tabIndex: -1,
          },
          h(
            "span",
            { className: "ic-timeline-item__marker" },
            h(Icon, {
              name:
                event.kind === "create"
                  ? "file-plus"
                  : event.kind === "reply"
                    ? "message-square"
                    : event.kind === "close"
                      ? "circle-check"
                      : event.kind === "reopen"
                        ? "rotate-ccw"
                        : event.kind === "transfer"
                          ? "arrow-left-right"
                          : "activity",
              size: 16,
            }),
          ),
          h(
            "article",
            { className: "ic-timeline-item__panel" },
            h(
              "header",
              { className: "ic-timeline-item__header" },
              h(
                "div",
                { className: "ic-timeline-item__heading" },
                h("strong", null, h(EventLabel, { kind: event.kind })),
                h("span", null, personName(event.actorId, event.actor, people)),
              ),
              h(
                "time",
                { dateTime: event.recordedAt || "" },
                formatDateTime(event.recordedAt),
              ),
            ),
            event.original
              ? h(
                  "p",
                  { className: "ic-timeline-item__body" },
                  "Initial publication recorded. The current description is shown in the thread overview.",
                )
              : null,
            event.kind === "reply"
              ? event.reply?.hidden
                ? h(
                    "p",
                    { className: "ic-timeline-item__body" },
                    "Reply hidden by moderator.",
                  )
                : event.reply
                  ? h(
                      "div",
                      { className: "ic-timeline-item__body" },
                      event.reply.quotedReplyId
                        ? h(
                            "blockquote",
                            null,
                            replies.find(
                              (item) =>
                                item.id === event.reply.quotedReplyId &&
                                !item.hidden,
                            )?.body || "Quoted reply unavailable.",
                          )
                        : null,
                      h(FormattedText, { value: event.reply.body }),
                    )
                  : h(
                      "p",
                      { className: "ic-timeline-item__body" },
                      "Reply details are unavailable.",
                    )
              : null,
            event.kind === "close" && event.resolution
              ? h(
                  "p",
                  { className: "ic-timeline-item__body" },
                  event.resolution.outcome + ": " + event.resolution.summary,
                )
              : null,
            event.kind === "edit"
              ? h(
                  "p",
                  { className: "ic-timeline-item__body" },
                  "The thread description was updated.",
                )
              : null,
          ),
        ),
      ),
    ),
  );
}

export function NativePortal({
  auth,
  api,
  workspaceId,
  realtime = null,
  onReady,
  navigation = null,
  onNavigation,
}) {
  const signedUser = auth?.userId;
  const repository = useMemo(
    () => createIntracomRepository({ auth, api, workspaceId }),
    [auth, api, workspaceId],
  );
  const attachmentClient = useMemo(
    () =>
      typeof auth?.token === "function"
        ? createIntracomAttachmentClient({ auth, workspaceId })
        : null,
    [auth, workspaceId],
  );
  const recoveryStore = useMemo(
    () =>
      createBrowserCommandRecoveryStore({
        workspaceId,
        userId: signedUser,
      }),
    [workspaceId, signedUser],
  );
  const readyRef = useRef(false);
  const pendingRef = useRef(null);
  const busyRef = useRef(false);
  const feedReadRef = useRef(null);
  const rootRef = useRef(null);
  const realtimeRefreshRef = useRef(null);
  const realtimeReconnectRef = useRef(null);
  const initialNotificationHandled = useRef(false);
  const realtimeRefreshState = useRef({
    running: false,
    pending: false,
    latestEvent: null,
  });

  const [attempt, setAttempt] = useState(0);
  const [focusTarget, setFocusTarget] = useState("");
  const [directory, setDirectory] = useState(null);
  const [items, setItems] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [notificationFilter, setNotificationFilter] = useState("all");
  const [notificationUnreadCount, setNotificationUnreadCount] = useState(0);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [notificationsLoadingMore, setNotificationsLoadingMore] =
    useState(false);
  const [notificationCursor, setNotificationCursor] = useState(null);
  const [notificationHasMore, setNotificationHasMore] = useState(false);
  const [notificationTotalCount, setNotificationTotalCount] = useState(0);
  const [cursor, setCursor] = useState(null);
  const [detail, setDetail] = useState(null);
  const [toolbox, setToolbox] = useState(null);
  const [toolboxBriefing, setToolboxBriefing] = useState(null);
  const [toolboxAudience, setToolboxAudience] = useState("group");
  const [toolboxLive, setToolboxLive] = useState(false);
  const [toolboxLegacy, setToolboxLegacy] = useState(false);
  const [toolboxPresentation, setToolboxPresentation] = useState(false);
  const [reports, setReports] = useState(null);
  const [page, setPage] = useState("feed");
  const [feed, setFeed] = useState("All Departments");
  const [filter, setFilter] = useState({ groupOnly: true });
  const [department, setDepartment] = useState("");
  const [queue, setQueue] = useState("Open");
  const [scope, setScope] = useState({ departmentId: null, ownerId: null });
  const [reportFilter, setReportFilter] = useState(() => reportRange());
  const [createDepartment, setCreateDepartment] = useState("");
  const [createOwner, setCreateOwner] = useState("");
  const [createMention, setCreateMention] = useState("");
  const [transferDepartment, setTransferDepartment] = useState("");
  const [transferOwner, setTransferOwner] = useState("");
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [loadError, setLoadError] = useState("");
  const [formErrors, setFormErrors] = useState({});
  const [management, setManagement] = useState(null);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [recoveryPending, setRecoveryPending] = useState(false);
  const [pendingNotification, setPendingNotification] = useState(null);
  const initialNotification = useMemo(() => {
    if (typeof window === "undefined") return null;
    const query = window.location.hash.split("?")[1] || "";
    const params = new URLSearchParams(query);
    const id = params.get("notificationId");
    const threadId = params.get("threadId");
    const kind = params.get("kind");
    const eventVersion = Number(params.get("eventVersion"));
    const eventKind = params.get("eventKind");
    const uuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (
      !id ||
      !threadId ||
      !uuid.test(id) ||
      !uuid.test(threadId) ||
      typeof kind !== "string" ||
      !/^[a-z][a-z0-9_-]{0,47}$/i.test(kind) ||
      !eventKind ||
      !Number.isSafeInteger(eventVersion) ||
      eventVersion < 1
    ) {
      return null;
    }
    const replyId = params.get("replyId");
    if (replyId && !uuid.test(replyId)) return null;
    return {
      id,
      threadId,
      kind,
      eventKind,
      eventVersion,
      replyId: replyId || null,
      isUnread: params.get("unread") === "true",
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleNotificationOpen = (event) => {
      const notification = event.detail;
      const uuid =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
      if (
        !notification ||
        !uuid.test(notification.id || "") ||
        !uuid.test(notification.threadId || "") ||
        typeof notification.kind !== "string" ||
        typeof notification.eventKind !== "string" ||
        !Number.isSafeInteger(notification.eventVersion) ||
        notification.eventVersion < 1 ||
        (notification.replyId && !uuid.test(notification.replyId))
      ) {
        return;
      }
      setPendingNotification(notification);
    };
    window.addEventListener("apsyntra:intracom:open", handleNotificationOpen);
    return () =>
      window.removeEventListener(
        "apsyntra:intracom:open",
        handleNotificationOpen,
      );
  }, []);

  const active = useCallback(
    () => auth?.isSignedIn === true && auth.userId === signedUser,
    [auth, signedUser],
  );

  const recoverPendingCommands = useCallback(async () => {
    const pendingRequests = recoveryStore.pending();
    if (!pendingRequests.length) {
      setRecoveryPending(false);
      return true;
    }

    setRecoveryPending(true);
    const recovered = [];
    let notCommitted = 0;
    let recoveredDeletions = 0;
    let unresolved = 0;
    let receiptEndpointUnavailable = false;

    for (const requestId of pendingRequests) {
      try {
        const receipt = await repository.loadReceipt(requestId);
        if (!active()) return false;

        if (!receipt.found) {
          if (pendingRef.current?.command?.requestId === requestId) {
            pendingRef.current = null;
          }
          recoveryStore.clear(requestId);
          notCommitted += 1;
          continue;
        }

        if (receipt.response.deletedThreadIds?.length) {
          if (pendingRef.current?.command?.requestId === requestId)
            pendingRef.current = null;
          recoveryStore.clear(requestId);
          recoveredDeletions += receipt.response.deletedThreadIds.length;
          continue;
        }
        const value = await repository.loadThread(receipt.response.threadId);
        if (!active()) return false;
        if (pendingRef.current?.command?.requestId === requestId) {
          pendingRef.current = null;
        }
        recoveryStore.clear(requestId);
        recovered.push(value);
      } catch (error) {
        const code = String(error?.code || "");
        if (["PGRST202", "42883"].includes(code)) {
          receiptEndpointUnavailable = true;
          continue;
        }
        unresolved += 1;
        if (["42501", "28000", "P0002"].includes(code)) {
          setNotice(
            "A previous submission could not be confirmed with the current session or access. Select Refresh after restoring access before submitting another command.",
          );
        }
      }
    }

    setRecoveryPending(false);
    if (unresolved > 0) {
      setNotice(
        "A previous submission could not be confirmed. Select Refresh to retry before starting another command.",
      );
      return false;
    }

    if (receiptEndpointUnavailable) {
      setRecoveryPending(false);
      setNotice(
        "A previous submission is awaiting confirmation. Receipt recovery is not deployed yet. Do not submit the same action again; select Refresh after the backend update.",
      );
      return true;
    }

    if (recovered.length) {
      setDetail(recovered[recovered.length - 1]);
      setPage("detail");
      setNotice(
        recovered.length === 1
          ? "Recovered a previously committed submission."
          : "Recovered " +
              recovered.length +
              " previously committed submissions.",
      );
    } else if (recoveredDeletions) {
      setDetail(null);
      setPage("feed");
      setManagement(null);
      setSelectedIds([]);
      setSelectionMode(false);
      setNotice(
        "Recovered deletion of " + recoveredDeletions + " discussion(s).",
      );
    } else if (notCommitted) {
      setNotice(
        notCommitted === 1
          ? "A previous submission did not commit. You can safely submit it again."
          : "Previous submissions did not commit. You can safely submit them again.",
      );
    }

    return true;
  }, [active, recoveryStore, repository]);

  const departments = directory?.departments || [];
  const people = directory?.people || [];
  const actor = directory?.actor || null;
  const postingDepartments = departments.filter((item) => item.canPost);
  const selectedCreateDepartment =
    createDepartment ||
    postingDepartments.find((item) => item.id === actor?.departmentId)?.id ||
    postingDepartments[0]?.id ||
    "";
  const selectedTransferDepartment = transferDepartment;
  const departmentName = (id) =>
    departments.find((item) => item.id === id)?.name || id || "—";
  const owners = (departmentId) =>
    people.filter((person) =>
      (person.eligibleDepartments || []).includes(departmentId),
    );
  const mentionPeople = (departmentId) =>
    people.filter((person) => departmentId !== "HR" || person.hrReadable);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError("");

    async function initialize() {
      try {
        const nextDirectory = await repository.loadDirectory();
        if (cancelled || !active()) return;
        setDirectory(nextDirectory);
        const hadPendingCommands = recoveryStore.pending().length > 0;
        await recoverPendingCommands();
        if (cancelled || !active()) return;
        const result = await repository.listThreads({ groupOnly: true });
        if (cancelled || !active()) return;
        setItems(result.items);
        setCursor(result.nextCursor);
        await refreshNotificationCount(() => !cancelled && active());
        setFilter({ groupOnly: true });
        if (!hadPendingCommands) setNotice("Connected to native CRM data.");
      } catch (error) {
        if (!cancelled && active()) {
          setLoadError(
            error?.message || "INTRACOM could not load native CRM data.",
          );
        }
      } finally {
        if (!cancelled && active()) setLoading(false);
        if (!cancelled && !readyRef.current) {
          readyRef.current = true;
          onReady?.();
        }
      }
    }

    void initialize();
    return () => {
      cancelled = true;
    };
  }, [repository, active, attempt, onReady, recoverPendingCommands]);

  useEffect(() => {
    if (!rootRef.current || page !== "detail" || !detail || !focusTarget) {
      return;
    }
    const target = [
      ...rootRef.current.querySelectorAll("[data-native-target]"),
    ].find((item) => item.dataset.nativeTarget === focusTarget);
    target?.focus();
    setFocusTarget("");
  }, [page, detail, focusTarget]);

  function blockPendingNavigation() {
    if (recoveryPending) {
      setNotice(
        "A previous submission is still being checked. Select Refresh to retry.",
      );
      return true;
    }
    if (!pendingRef.current) return false;
    setNotice(
      "Retry the unchanged submission before navigating or starting another command.",
    );
    return true;
  }

  async function loadList(nextFilter = filter, append = false) {
    const result = await repository.listThreads(nextFilter, {
      cursor: append ? cursor : null,
    });
    if (!active()) return;
    if (!append) setSelectedIds([]);
    setItems((current) =>
      append
        ? [
            ...current,
            ...result.items.filter(
              (item) => !current.some((existing) => existing.id === item.id),
            ),
          ]
        : result.items,
    );
    setCursor(result.nextCursor);
  }

  async function loadToolboxPage(
    nextScope = scope,
    nextQueue = queue,
    nextAudience = toolboxAudience,
    nextLive = toolboxLive,
  ) {
    const audience = nextAudience === "hr" ? "hr" : "group";
    const effectiveScope =
      audience === "hr"
        ? { departmentId: "HR", ownerId: nextScope.ownerId }
        : nextScope;
    try {
      const value = await repository.loadToolboxBriefing({
        audience,
        departmentId: audience === "group" ? nextScope.departmentId : null,
        ownerId: nextScope.ownerId,
        live: nextLive,
      });
      if (!active()) return;
      setToolboxBriefing(value);
      setToolbox(null);
      setToolboxLegacy(false);
      setToolboxAudience(audience);
      setToolboxLive(value.mode === "live");
      setFilter({
        ...effectiveScope,
        status: nextQueue,
        groupOnly: audience === "group",
      });
      setItems([]);
      setCursor(null);
    } catch (error) {
      if (!isMissingToolboxBriefingRpc(error)) throw error;
      const legacyScope =
        audience === "group"
          ? nextScope
          : { departmentId: null, ownerId: nextScope.ownerId };
      const value = await repository.loadToolbox(legacyScope);
      if (!active()) return;
      setToolbox(value);
      setToolboxBriefing(null);
      setToolboxLegacy(true);
      setToolboxAudience("group");
      setToolboxLive(true);
      setFilter({
        ...legacyScope,
        status: nextQueue,
        groupOnly: true,
      });
      await loadList({
        ...legacyScope,
        status: nextQueue,
        groupOnly: true,
      });
    }
  }

  async function loadReportPage(nextFilter = reportFilter) {
    const value = await repository.loadParticipation(nextFilter);
    if (!active()) return;
    setReports(value);
  }

  async function refreshNotificationCount(isCurrent = () => true) {
    const value = await repository.loadNotifications({ kind: "all", limit: 1 });
    if (!isCurrent() || !active()) return;
    setNotificationUnreadCount(value.unreadCount);
  }

  async function loadNotifications(
    nextKind = notificationFilter,
    { append = false } = {},
  ) {
    if (append) setNotificationsLoadingMore(true);
    else setNotificationsLoading(true);
    const nextCursor = append ? notificationCursor : null;
    try {
      const value = await repository.loadNotifications({
        kind: nextKind,
        limit: 50,
        cursor: nextCursor,
      });
      if (!active()) return;
      setNotifications((current) =>
        append ? [...current, ...value.notifications] : value.notifications,
      );
      setNotificationUnreadCount(value.unreadCount);
      setNotificationTotalCount(value.totalCount);
      setNotificationCursor(value.nextCursor);
      setNotificationHasMore(value.hasMore);
      setNotificationFilter(nextKind);
    } finally {
      if (active()) {
        if (append) setNotificationsLoadingMore(false);
        else setNotificationsLoading(false);
      }
    }
  }

  async function refreshPageData(nextDirectory = directory) {
    if (page === "detail" && detail?.thread?.id) {
      try {
        const value = await repository.loadThread(detail.thread.id);
        if (active()) setDetail(value);
      } catch (error) {
        if (String(error?.code) !== "P0002") throw error;
        if (!active()) return;
        setDetail(null);
        setManagement(null);
        setPage("feed");
        setFilter({ groupOnly: true });
        await loadList({ groupOnly: true });
        setNotice("This discussion is no longer available.");
      }
    } else if (page === "feed") {
      await loadList(filter);
    } else if (page === "departments" && department) {
      const nextFilter = { departmentId: department, groupOnly: false };
      setFilter(nextFilter);
      await loadList(nextFilter);
    } else if (page === "toolbox") {
      await loadToolboxPage(scope, queue);
    } else if (page === "notifications") {
      await loadNotifications(notificationFilter);
    } else if (page === "reports" && nextDirectory?.canReport) {
      await loadReportPage(reportFilter);
    }
  }

  realtimeReconnectRef.current = async (isCurrent = () => true) => {
    if (page === "notifications") {
      await loadNotifications(notificationFilter);
      return;
    }
    await refreshNotificationCount(isCurrent);
    if (!isCurrent() || !active()) return;
    await refreshPageData();
  };

  realtimeRefreshRef.current = async (event, isCurrent) => {
    if (!isCurrent() || !active()) return;

    if (page === "notifications") {
      await loadNotifications(notificationFilter);
      return;
    }

    void refreshNotificationCount(isCurrent).catch(() => {});
    if (!isCurrent() || !active()) return;

    if (page === "detail") {
      if (detail?.thread?.id !== event.thread_id) return;
      if (pendingRef.current?.command?.threadId === event.thread_id) return;
      try {
        const value = await repository.loadThread(event.thread_id);
        if (!isCurrent() || !active()) return;
        setDetail(value);
      } catch (error) {
        if (String(error?.code) !== "P0002") throw error;
        if (!isCurrent() || !active()) return;
        setDetail(null);
        setManagement(null);
        setPage("feed");
        setFilter({ groupOnly: true });
        await loadList({ groupOnly: true });
        setNotice("This discussion is no longer available.");
      }
      return;
    }

    let nextFilter = filter;
    if (page === "departments" && department) {
      nextFilter = { departmentId: department, groupOnly: false };
    } else if (page === "toolbox") {
      if (!toolboxLegacy) {
        await loadToolboxPage(scope, queue, toolboxAudience, toolboxLive);
        return;
      }
      const value = await repository.loadToolbox(scope);
      if (!isCurrent() || !active()) return;
      setToolbox(value);
      nextFilter = { ...scope, status: queue, groupOnly: true };
    } else if (page !== "feed") {
      return;
    }

    const result = await repository.listThreads(nextFilter);
    if (!isCurrent() || !active()) return;
    if (page !== "feed") setFilter(nextFilter);
    setItems(result.items);
    setCursor(result.nextCursor);
  };

  useEffect(() => {
    if (typeof realtime?.subscribePrivateTopic !== "function" || !signedUser) {
      return;
    }

    let cancelled = false;
    const unsubscribe = realtime.subscribePrivateTopic(
      "chatroom:user:" + signedUser,
      (event) => {
        if (
          event?.kind !== "intracom" ||
          typeof event.thread_id !== "string" ||
          !Number.isSafeInteger(event.event_version) ||
          event.event_version < 1 ||
          !["activity", "personal-state"].includes(event.change_type)
        ) {
          return;
        }
        if (cancelled || !active()) return;

        const state = realtimeRefreshState.current;
        state.latestEvent = event;
        if (state.running) {
          state.pending = true;
          return;
        }

        state.running = true;
        void (async () => {
          try {
            do {
              state.pending = false;
              await realtimeRefreshRef.current?.(
                state.latestEvent,
                () => !cancelled && active(),
              );
            } while (state.pending && !cancelled && active());
          } catch {
            if (!cancelled && active()) {
              setNotice(
                "A live discussion update could not be loaded. Select Refresh to reconcile.",
              );
            }
          } finally {
            state.running = false;
          }
        })();
      },
      {
        userId: signedUser,
        workspaceId,
        onReconnect: () => {
          void realtimeReconnectRef
            .current?.(() => !cancelled && active())
            .catch(() => {
              if (!cancelled && active()) {
                setNotice(
                  "Live updates reconnected, but the latest portal data could not be refreshed. Select Refresh to reconcile.",
                );
              }
            });
        },
      },
    );

    return () => {
      cancelled = true;
      unsubscribe?.();
      realtimeRefreshState.current = {
        running: false,
        pending: false,
        latestEvent: null,
      };
    };
  }, [realtime, signedUser, workspaceId, active]);

  function recordFrom(form) {
    const record = Object.fromEntries(new FormData(form));
    if ("mentions" in record) {
      record.mentions = record.mentions ? [record.mentions] : [];
    }
    if ("tags" in record) {
      record.tags = record.tags
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean);
    }
    return record;
  }

  async function mutate(action, record, threadOverride = null, options = {}) {
    const thread =
      action === "create" ? null : threadOverride || detail?.thread;
    if (action !== "create" && !thread) {
      throw new Error("Open a discussion before updating it.");
    }
    if (!pendingRef.current && recoveryStore.pending().length > 0) {
      throw new Error(
        "A previous submission is awaiting confirmation. Select Refresh after receipt recovery is available before submitting another command.",
      );
    }
    const key = JSON.stringify([
      action,
      thread?.id ?? null,
      thread?.version ?? null,
      record,
    ]);
    if (pendingRef.current && pendingRef.current.key !== key) {
      throw new Error(
        "A previous command has an uncertain outcome. Retry the same submission before making another change.",
      );
    }
    const retrying = Boolean(pendingRef.current);
    if (!pendingRef.current) {
      const command = {
        requestId: globalThis.crypto.randomUUID(),
        threadId: thread?.id ?? null,
        expectedVersion: thread?.version ?? null,
        action,
        record,
      };
      pendingRef.current = { key, command };
      if (!recoveryStore.remember(command.requestId)) {
        setNotice(
          "This browser could not save the recovery reference. Keep this tab open until the submission is confirmed.",
        );
      }
    }

    let result;
    try {
      result = await repository.submit(pendingRef.current.command);
    } catch (error) {
      // A rejected retry does not establish that the original command failed.
      if (
        !retrying &&
        /^(PT409|22[A-Z0-9]{3}|23[A-Z0-9]{3}|42501|P0002|28000)$/.test(
          String(error?.code || ""),
        )
      ) {
        recoveryStore.clear(pendingRef.current.command.requestId);
        pendingRef.current = null;
      }
      throw error;
    }

    recoveryStore.clear(pendingRef.current.command.requestId);
    pendingRef.current = null;
    const personalMessages = {
      follow: "Following this discussion.",
      unfollow: "Stopped following this discussion.",
      "mark-read": record.notificationId
        ? "Notification marked as read."
        : "Discussion marked as read.",
      "mark-unread": record.notificationId
        ? "Notification marked as unread."
        : "Discussion marked as unread.",
      attach: "Attachment added.",
    };
    setNotice(personalMessages[action] || "Saved to CRM.");
    setFormErrors({});
    if (result.deletedThreadIds?.length) {
      setItems((current) =>
        current.filter((item) => !result.deletedThreadIds.includes(item.id)),
      );
      setDetail(null);
      setManagement(null);
      setSelectedIds([]);
      setSelectionMode(false);
      setPage("feed");
      setNotice(
        "Deleted " + result.deletedThreadIds.length + " discussion(s).",
      );
      const nextFilter = page === "detail" ? { groupOnly: true } : filter;
      setFilter(nextFilter);
      try {
        await loadList(nextFilter);
      } catch {
        setNotice("Deletion saved. Refresh to reload the discussion feed.");
      }
      void refreshNotificationCount().catch(() => {});
      return;
    }
    if (action === "rename") {
      setManagement(null);
      setNotice("Thread renamed.");
      if (page !== "detail") {
        try {
          await loadList(filter);
        } catch {
          setNotice("Rename saved. Refresh to reload the discussion feed.");
        }
        return;
      }
    }
    if (record.notificationId && !options.keepPage)
      void refreshNotificationCount().catch(() => {});
    if (options.keepPage) {
      await loadNotifications(notificationFilter);
      return;
    }
    if (options.keepDetail) {
      try {
        const refreshed = await repository.loadThread(result.threadId);
        if (active()) setDetail(refreshed);
      } catch {
        if (active())
          setNotice(
            "Attachment saved to CRM. Refresh to load the attachment list.",
          );
      }
      return;
    }
    setPage("detail");
    setDetail(null);
    setDetailLoading(true);
    try {
      const refreshed = await repository.loadThread(result.threadId);
      if (active()) setDetail(refreshed);
    } catch {
      if (active()) {
        setPage("feed");
        setItems([]);
        setCursor(null);
        setNotice("Saved to CRM. Refresh to load the committed record.");
      }
    } finally {
      if (active()) setDetailLoading(false);
    }
  }

  async function attachFile(file, attachmentId, thread) {
    if (busyRef.current || !active()) {
      throw new Error("Another INTRACOM action is still processing.");
    }
    const pending = pendingRef.current;
    if (
      pending &&
      !(
        pending.command.action === "attach" &&
        pending.command.record?.attachmentId === attachmentId
      )
    ) {
      throw new Error(
        "Retry the previous INTRACOM submission before adding another file.",
      );
    }
    if (!pending && recoveryStore.pending().length > 0) {
      throw new Error(
        "A previous submission is awaiting confirmation. Refresh before attaching another file.",
      );
    }

    busyRef.current = true;
    setBusy(true);
    setNotice("");
    try {
      let commandThread = thread;
      let record;
      if (pending) {
        commandThread = { ...thread, version: pending.command.expectedVersion };
        record = pending.command.record;
      } else {
        const latest = await repository.loadThread(thread.id);
        if (!active()) throw new Error("INTRACOM session changed.");
        commandThread = latest.thread;
        record = await attachmentClient.upload(thread.id, file, attachmentId);
      }
      await mutate("attach", record, commandThread, { keepDetail: true });
    } catch (error) {
      if (active() && error?.code === "PT409") {
        setNotice(
          "The discussion changed. Retry the attachment to use the latest version.",
        );
      } else if (active()) {
        setNotice(error?.message || "Attachment upload failed.");
      }
      throw error;
    } finally {
      busyRef.current = false;
      if (active()) setBusy(false);
    }
  }

  async function perform(task, formKind = "") {
    if (busyRef.current || !active()) return;
    busyRef.current = true;
    setBusy(true);
    setNotice("");
    try {
      await task();
    } catch (error) {
      if (active()) {
        const code = String(error?.code || "");
        const message = error?.message || "INTRACOM request failed.";
        if (["42501", "28000", "P0002"].includes(code)) {
          setDirectory(null);
          setDetail(null);
          setItems([]);
          setCursor(null);
          setReports(null);
          setToolbox(null);
          setToolboxBriefing(null);
          setToolboxAudience("group");
          setToolboxLive(false);
          setToolboxLegacy(false);
          setToolboxPresentation(false);
          setPage("feed");
          setFilter({ groupOnly: true });
          pendingRef.current = null;
          setNotice(message);
        } else if (formKind) {
          setFormErrors((current) => ({
            ...current,
            [formKind]: message,
          }));
        } else {
          setNotice(message);
        }
      }
    } finally {
      busyRef.current = false;
      if (active()) setBusy(false);
    }
  }

  function navigate(nextPage, preferredDepartment = "", fromSidebar = false) {
    if (busyRef.current || blockPendingNavigation()) return false;
    void perform(async () => {
      setFormErrors({});
      setManagement(null);
      setSelectedIds([]);
      setSelectionMode(false);
      setPage(nextPage);
      if (nextPage !== "toolbox") setToolboxPresentation(false);
      if (nextPage === "feed") {
        if (!fromSidebar) setFeed("All Departments");
        const nextFilter = fromSidebar ? filter : { groupOnly: true };
        setFilter(nextFilter);
        await loadList(nextFilter);
      } else if (nextPage === "toolbox") {
        await loadToolboxPage(scope, queue);
      } else if (nextPage === "notifications") {
        await loadNotifications("all");
      } else if (nextPage === "departments") {
        setDepartment("");
        setItems([]);
        setCursor(null);
      } else if (nextPage === "new") {
        if (preferredDepartment) setCreateDepartment(preferredDepartment);
        setCreateOwner("");
        setCreateMention("");
      } else if (nextPage === "reports" && directory?.canReport) {
        await loadReportPage(reportFilter);
      }
    });
    return true;
  }

  async function loadFeedView(value) {
    setManagement(null);
    setSelectedIds([]);
    setSelectionMode(false);
    setFeed(value);
    let nextFilter = { groupOnly: value === "All Departments" };
    if (value === "My Department") {
      if (!actor?.departmentId) {
        setFilter(nextFilter);
        setItems([]);
        setCursor(null);
        return;
      }
      nextFilter = { departmentId: actor.departmentId, groupOnly: false };
    } else if (value === "Assigned to Me") {
      nextFilter = { ownerId: actor?.id || "", groupOnly: false };
    } else if (value === "Closed") {
      nextFilter = { status: "Closed", groupOnly: false };
    }
    setFilter(nextFilter);
    await loadList(nextFilter);
  }

  function selectFeed(value) {
    if (blockPendingNavigation() || !active()) return;
    if (feedReadRef.current) {
      // Keep only the last view chosen during this read. Do not queue behind
      // unrelated actions, and keep the same signed read and error handling.
      feedReadRef.current.next = value;
      return;
    }
    if (busyRef.current) return;
    const read = { next: value };
    feedReadRef.current = read;
    void perform(async () => {
      while (read.next && active()) {
        const next = read.next;
        read.next = null;
        await loadFeedView(next);
      }
    }).finally(() => {
      if (feedReadRef.current === read) feedReadRef.current = null;
    });
  }

  function selectDepartment(value) {
    if (blockPendingNavigation()) return;
    void perform(async () => {
      setDepartment(value);
      setPage("departments");
      const nextFilter = { departmentId: value, groupOnly: false };
      setFilter(nextFilter);
      await loadList(nextFilter);
    });
  }

  function selectQueue(value) {
    if (blockPendingNavigation()) return;
    setQueue(value);
    if (page === "toolbox" && !toolboxLegacy) return;
    void perform(async () => {
      const nextFilter = {
        ...scope,
        status: value,
        groupOnly: true,
      };
      setFilter(nextFilter);
      await loadList(nextFilter);
    });
  }

  function toggleToolboxLive(nextLive) {
    if (blockPendingNavigation()) return;
    void perform(async () => {
      await loadToolboxPage(scope, queue, toolboxAudience, nextLive);
    });
  }

  function saveToolboxSchedule(event) {
    submitForm("toolbox-settings", event);
  }

  function submitForm(kind, event) {
    event.preventDefault();
    const record = recordFrom(event.currentTarget);
    if (
      pendingRef.current &&
      ![
        "create",
        "reply",
        "edit",
        "hide-reply",
        "update",
        "transfer",
        "request-close",
        "close",
        "request-reopen",
        "reopen",
        "pin",
      ].includes(kind)
    ) {
      blockPendingNavigation();
      return;
    }

    void perform(async () => {
      if (kind === "filter") {
        let nextFilter = {
          ...record,
          groupOnly: !record.departmentId && feed === "All Departments",
        };
        if (feed === "My Department") {
          if (!actor?.departmentId) {
            setItems([]);
            setCursor(null);
            return;
          }
          nextFilter = { ...nextFilter, departmentId: actor.departmentId };
        } else if (feed === "Assigned to Me") {
          nextFilter = { ...nextFilter, ownerId: actor?.id || "" };
        } else if (feed === "Closed") {
          nextFilter = { ...nextFilter, status: "Closed" };
        }
        setFilter(nextFilter);
        await loadList(nextFilter);
      } else if (kind === "toolbox") {
        const nextAudience = record.audience === "hr" ? "hr" : "group";
        const nextScope = {
          departmentId:
            nextAudience === "group" ? record.departmentId || null : null,
          ownerId: record.ownerId || null,
        };
        setScope(nextScope);
        setToolboxAudience(nextAudience);
        await loadToolboxPage(nextScope, queue, nextAudience, false);
      } else if (kind === "toolbox-settings") {
        const workdays = TOOLBOX_WORKDAYS.filter((day) =>
          Boolean(record["workday" + day.id]),
        ).map((day) => day.id);
        await repository.saveToolboxSettings({
          scheduleTime: record.scheduleTime,
          workdays,
        });
        await loadToolboxPage(scope, queue, toolboxAudience, toolboxLive);
        setNotice("Morning briefing schedule saved.");
      } else if (kind === "report") {
        const nextFilter = {
          start: record.start,
          end: record.end,
          departmentId: record.departmentId || null,
          company: record.company || null,
        };
        setReportFilter(nextFilter);
        await loadReportPage(nextFilter);
      } else {
        await mutate(kind, record);
      }
    }, kind);
  }

  function refresh() {
    if (recoveryPending || recoveryStore.pending().length > 0) {
      void perform(async () => {
        const resolved = await recoverPendingCommands();
        if (!resolved || !active()) return;
        const nextDirectory = await repository.loadDirectory();
        if (!active()) return;
        setDirectory(nextDirectory);
        await refreshPageData(nextDirectory);
      });
      return;
    }
    if (blockPendingNavigation()) return;
    void perform(async () => {
      const nextDirectory = await repository.loadDirectory();
      if (!active()) return;
      setDirectory(nextDirectory);
      await refreshPageData(nextDirectory);
      setNotice("Native CRM data refreshed.");
    });
  }

  function openThread(id, target = "") {
    if (blockPendingNavigation()) return;
    void perform(async () => {
      setManagement(null);
      setSelectedIds([]);
      setSelectionMode(false);
      setDetailLoading(true);
      setToolboxPresentation(false);
      setTransferDepartment("");
      setTransferOwner("");
      try {
        const value = await repository.loadThread(id);
        if (!active()) return;
        setDetail(value);
        setPage("detail");
        setFocusTarget(target || "");
        if (value.personalState?.isUnread) {
          await mutate("mark-read", {}, value.thread);
        }
      } finally {
        if (active()) setDetailLoading(false);
      }
    });
  }

  function changeNotificationReadState(notification, read) {
    if (blockPendingNavigation()) return;
    void perform(async () => {
      const value = await repository.loadThread(notification.threadId);
      if (!active()) return;
      await mutate(
        read ? "mark-read" : "mark-unread",
        { notificationId: notification.id },
        value.thread,
        { keepPage: true },
      );
    });
  }

  function openNotification(notification) {
    if (blockPendingNavigation()) return;
    void perform(async () => {
      setDetailLoading(true);
      try {
        let value = await repository.loadThread(notification.threadId);
        if (!active()) return;
        if (notification.isUnread) {
          await mutate(
            "mark-read",
            { notificationId: notification.id },
            value.thread,
            { keepPage: true },
          );
          if (!active()) return;
          value = await repository.loadThread(notification.threadId);
          if (!active()) return;
        }
        if (value.personalState?.isUnread) {
          await mutate("mark-read", {}, value.thread, { keepPage: true });
          if (!active()) return;
          value = await repository.loadThread(notification.threadId);
          if (!active()) return;
        }
        setDetail(value);
        setPage("detail");
        setFocusTarget(notificationTarget(notification));
      } finally {
        if (active()) setDetailLoading(false);
      }
    });
  }

  useEffect(() => {
    if (pendingNotification) {
      if (loading || recoveryPending || !directory || !active()) return;
      initialNotificationHandled.current = true;
      setPendingNotification(null);
      openNotification(pendingNotification);
      return;
    }
    if (
      !initialNotification ||
      initialNotificationHandled.current ||
      loading ||
      recoveryPending ||
      !directory ||
      !active()
    ) {
      return;
    }
    initialNotificationHandled.current = true;
    openNotification(initialNotification);
  }, [
    pendingNotification,
    initialNotification,
    loading,
    recoveryPending,
    directory,
    active,
  ]);

  function loadMore() {
    if (blockPendingNavigation()) return;
    void perform(async () => {
      await loadList(filter, true);
    });
  }

  function loadMoreNotifications() {
    if (
      blockPendingNavigation() ||
      !notificationHasMore ||
      notificationsLoadingMore
    )
      return;
    void perform(async () => {
      await loadNotifications(notificationFilter, { append: true });
    });
  }

  function applyToolboxScope(event) {
    submitForm("toolbox", event);
  }

  function applyReportFilter(event) {
    submitForm("report", event);
  }

  useEffect(() => {
    if (!management?.targets) return;
    const form = rootRef.current?.querySelector(
      '[data-native-form="thread-management"]',
    );
    form?.scrollIntoView({ block: "nearest" });
    form?.querySelector("input, button")?.focus();
  }, [management?.targets]);

  function startManagement(action, targets) {
    if (blockPendingNavigation() || busy || !targets.length) return;
    setFormErrors({});
    setManagement({ action, targets, title: targets[0].title });
  }

  function toggleThreadSelection(id) {
    setSelectedIds((current) =>
      current.includes(id)
        ? current.filter((value) => value !== id)
        : current.length < 50
          ? [...current, id]
          : current,
    );
  }

  function renderManagement() {
    if (!management) return null;
    const { action, targets, title } = management;
    const renaming = action === "rename";
    return h(
      SurfaceCard,
      {
        title: renaming
          ? "Rename thread"
          : targets.length === 1
            ? "Delete thread"
            : "Delete selected threads",
        description: renaming
          ? "Change the title without altering the discussion content."
          : "Remove the selected discussions from the portal. Their history is retained.",
      },
      h(
        "form",
        {
          className: "ic-form",
          "data-native-form": "thread-management",
          onSubmit: (event) => {
            event.preventDefault();
            const record = renaming
              ? { title: title.trim() }
              : action === "delete-batch"
                ? {
                    targets: targets.map((item) => ({
                      id: item.id,
                      version: item.version,
                    })),
                  }
                : {};
            void perform(
              () => mutate(action, record, targets[0]),
              "thread-management",
            );
          },
        },
        renaming
          ? h(Field, {
              name: "thread-title",
              label: "Thread title",
              value: title,
              required: true,
              onChange: (event) => {
                if (!pendingRef.current)
                  setManagement((current) => ({
                    ...current,
                    title: event.target.value,
                  }));
              },
            })
          : h(
              "ul",
              null,
              targets.map((item) =>
                h("li", { key: item.id }, item.reference + " · " + item.title),
              ),
            ),
        formErrors["thread-management"]
          ? h(
              "p",
              { className: "ic-form-error", role: "alert" },
              formErrors["thread-management"],
            )
          : null,
        h(
          "div",
          { className: "ic-form__actions" },
          h(
            Button,
            {
              variant: "secondary",
              disabled: busy || Boolean(pendingRef.current),
              onClick: () => setManagement(null),
            },
            "Cancel",
          ),
          h(
            Button,
            {
              type: "submit",
              variant: renaming ? "primary" : "danger",
              disabled: busy || (renaming && !title.trim()),
            },
            h(Icon, { name: renaming ? "pencil" : "trash-2", size: 16 }),
            renaming ? "Save title" : "Confirm delete (" + targets.length + ")",
          ),
        ),
      ),
    );
  }

  function renderThreadList(list = items) {
    return h(ThreadList, {
      items: list,
      people,
      departments,
      onOpen: openThread,
      onManage: page === "feed" ? startManagement : null,
      selectionMode: page === "feed" && selectionMode,
      selectedIds,
      onSelect: toggleThreadSelection,
      busy,
    });
  }

  function renderFeed() {
    const deletableItems = items.filter((item) =>
      item.actions?.includes("delete"),
    );
    const selectedItems = deletableItems.filter((item) =>
      selectedIds.includes(item.id),
    );
    const counts = STATUSES.map((status) => ({
      status,
      count: items.filter((item) => item.status === status).length,
    }));
    return h(
      "div",
      { className: "ic-page-stack" },
      h(PageHeader, {
        eyebrow: "INTRACOM / DISCUSSIONS",
        title: "Discussion Feed",
        description:
          "Find discussions, track active work and keep cross-team actions moving.",
        actions:
          postingDepartments.length > 0
            ? h(
                Button,
                { variant: "primary", onClick: () => navigate("new") },
                h(Icon, { name: "plus", size: 16 }),
                "New thread",
              )
            : null,
      }),
      h(
        "nav",
        {
          className: "ic-ui-section-nav",
          "aria-label": "Discussion feed views",
        },
        h(
          "div",
          { className: "ic-ui-section-nav__list" },
          FEED_ITEMS.map((label) =>
            h(
              Button,
              {
                key: label,
                variant: feed === label ? "secondary" : "ghost",
                className: "ic-ui-section-nav__item",
                "aria-current": feed === label ? "page" : undefined,
                onClick: () => selectFeed(label),
              },
              label,
            ),
          ),
        ),
      ),
      h(
        "div",
        { className: "ic-metric-row" },
        counts.map((item) =>
          h(
            Button,
            {
              key: item.status,
              variant: filter.status === item.status ? "primary" : "secondary",
              className: "ic-metric-card",
              onClick: () => {
                if (blockPendingNavigation()) return;
                const nextFilter = {
                  ...filter,
                  status: filter.status === item.status ? "" : item.status,
                };
                setFilter(nextFilter);
                void perform(() => loadList(nextFilter));
              },
            },
            h("span", { className: "ic-metric-card__label" }, item.status),
            h("strong", { className: "ic-metric-card__value" }, item.count),
          ),
        ),
      ),
      h(
        SurfaceCard,
        {
          title: "Find a discussion",
          description:
            "Search by reference, title, description, replies or resolution.",
        },
        h(
          NativeForm,
          {
            key: feed + ":" + JSON.stringify(filter),
            kind: "filter",
            onSubmit: (event) => submitForm("filter", event),
            error: formErrors.filter,
            busy,
            submitLabel: "Apply filters",
            submitIcon: "activity",
          },
          h(
            FieldGrid,
            null,
            h(Field, {
              name: "query",
              label: "Search",
              value: filter.query || "",
              placeholder: "Search discussions…",
            }),
            h(SelectField, {
              name: "departmentId",
              label: "Department",
              options: departments,
              value: filter.departmentId || "",
              emptyLabel: "All departments",
            }),
            h(SelectField, {
              name: "type",
              label: "Type",
              options: TYPES,
              value: filter.type || "",
              emptyLabel: "All types",
            }),
            h(SelectField, {
              name: "priority",
              label: "Priority",
              options: PRIORITIES,
              value: filter.priority || "",
              emptyLabel: "All priorities",
            }),
            h(SelectField, {
              name: "status",
              label: "Status",
              options: STATUSES,
              value: filter.status || "",
              emptyLabel: "All statuses",
            }),
            h(SelectField, {
              name: "ownerId",
              label: "Owner",
              options: people,
              value: filter.ownerId || "",
              emptyLabel: "All owners",
            }),
            h(Field, {
              name: "start",
              label: "From",
              value: filter.start || "",
              type: "date",
            }),
            h(Field, {
              name: "end",
              label: "To",
              value: filter.end || "",
              type: "date",
            }),
            h(SelectField, {
              name: "sort",
              label: "Sort",
              options: SORT_ITEMS,
              value: filter.sort || "latest",
            }),
          ),
        ),
      ),
      deletableItems.length > 0
        ? h(
            "div",
            { className: "ic-inline-actions" },
            h(
              Button,
              {
                variant: "secondary",
                disabled: busy,
                onClick: () => {
                  setSelectionMode(!selectionMode);
                  setSelectedIds([]);
                },
              },
              selectionMode ? "Cancel selection" : "Select threads",
            ),
            selectionMode
              ? h(
                  Button,
                  {
                    variant: "secondary",
                    disabled: busy,
                    onClick: () =>
                      setSelectedIds(
                        deletableItems.slice(0, 50).map((item) => item.id),
                      ),
                  },
                  "Select visible (up to 50)",
                )
              : null,
            selectionMode
              ? h(
                  Button,
                  {
                    variant: "danger",
                    disabled: busy || !selectedItems.length,
                    onClick: () =>
                      startManagement("delete-batch", selectedItems),
                  },
                  h(Icon, { name: "trash-2", size: 16 }),
                  "Delete selected (" + selectedItems.length + ")",
                )
              : null,
          )
        : null,
      renderThreadList(),
      cursor
        ? h(
            "div",
            { className: "ic-form__actions" },
            h(
              Button,
              { variant: "secondary", onClick: loadMore, disabled: busy },
              h(Icon, { name: "chevron-right", size: 16 }),
              "Load more",
            ),
          )
        : null,
    );
  }

  function renderCreate() {
    if (!selectedCreateDepartment) {
      return h(
        "div",
        { className: "ic-page-stack" },
        h(PageHeader, {
          eyebrow: "INTRACOM / DISCUSSIONS",
          title: "New Thread",
          description: "Start a discussion in an available workspace.",
        }),
        h(EmptyState, {
          title: "No posting workspace available",
          description:
            "This account does not have a native posting workspace in the current directory projection.",
        }),
      );
    }
    return h(
      "div",
      { className: "ic-page-stack" },
      h(PageHeader, {
        eyebrow: "INTRACOM / DISCUSSIONS",
        title: "New Thread",
        description:
          "Create a persistent discussion in an available native workspace.",
      }),
      h(
        SurfaceCard,
        { title: "Discussion details" },
        h(
          NativeForm,
          {
            kind: "create",
            onSubmit: (event) => submitForm("create", event),
            error: formErrors.create,
            busy,
            submitLabel: "Publish thread",
            submitIcon: "send",
          },
          h(
            FieldGrid,
            null,
            h(SelectField, {
              name: "type",
              label: "Type",
              options: TYPES,
              value: "Topic",
            }),
            h(SelectField, {
              name: "departmentId",
              label: "Owning workspace",
              options: postingDepartments,
              value: selectedCreateDepartment,
              onChange: (event) => {
                setCreateDepartment(event.target.value);
                setCreateOwner("");
                setCreateMention("");
              },
            }),
            h(SelectField, {
              name: "priority",
              label: "Priority",
              options: PRIORITIES,
              value: "Normal",
            }),
            h(SelectField, {
              name: "ownerId",
              label: "Owner (optional)",
              options: owners(selectedCreateDepartment),
              value: createOwner,
              emptyLabel: "Unassigned",
              onChange: (event) => setCreateOwner(event.target.value),
            }),
            h(Field, {
              name: "targetDate",
              label: "Target date",
              type: "date",
            }),
          ),
          h(Field, {
            name: "title",
            label: "Title",
            required: true,
          }),
          h(TextAreaField, {
            name: "body",
            label: "Description",
          }),
          h(
            FieldGrid,
            null,
            h(Field, {
              name: "tags",
              label: "Tags (comma separated)",
            }),
            h(Field, {
              name: "nextAction",
              label: "Next action",
            }),
            h(SelectField, {
              name: "mentions",
              label: "Mention participant",
              options: mentionPeople(selectedCreateDepartment),
              value: createMention,
              emptyLabel: "No mention",
              onChange: (event) => setCreateMention(event.target.value),
            }),
            h(Field, {
              name: "relatedThreadId",
              label: "Related thread ID (optional)",
            }),
          ),
          h(
            "p",
            { className: "ic-audience-note" },
            selectedCreateDepartment === "HR"
              ? "Restricted HR workspace"
              : "Visible to APSGroup members",
          ),
        ),
      ),
    );
  }

  function renderDetail() {
    if (detailLoading || !detail) {
      return h(LoadingState, { label: "Loading discussion details…" });
    }

    const thread = detail.thread;
    const actions = new Set(detail.actions || []);
    const can = (action) => actions.has(action);
    const personalState = detail.personalState || {};
    const closed = thread.status === "Closed";
    const visibleReplies = detail.replies.filter((reply) => !reply.hidden);
    const destinationDepartments = departments.filter(
      (item) =>
        item.id !== thread.department_id &&
        (item.id === "HR") === (thread.department_id === "HR"),
    );
    const currentResolution = detail.resolutions.at(-1);
    const ownerField = (prefix) =>
      detail.canReassign
        ? h(SelectField, {
            id: "ic-native-" + prefix + "-ownerId",
            name: "ownerId",
            label: "Owner",
            options: owners(thread.department_id),
            value: thread.owner_id || "",
            emptyLabel: "Unassigned",
          })
        : null;

    return h(
      "div",
      {
        className: "ic-page-stack",
        key: thread.id + ":" + thread.version,
      },
      h(
        "div",
        { className: "ic-detail-back" },
        h(
          Button,
          {
            variant: "ghost",
            onClick: () => navigate("feed"),
          },
          h(Icon, { name: "arrow-left", size: 16 }),
          "Back to discussion feed",
        ),
      ),
      h(PageHeader, {
        eyebrow:
          thread.reference + " / " + departmentName(thread.department_id),
        title: thread.title,
        description:
          "Review the original post, replies and recorded workflow activity.",
        actions: h(
          "div",
          { className: "ic-inline-actions" },
          can("rename")
            ? h(
                Button,
                {
                  variant: "secondary",
                  disabled: busy,
                  onClick: () => startManagement("rename", [thread]),
                },
                h(Icon, { name: "pencil", size: 15 }),
                "Rename",
              )
            : null,
          can("delete")
            ? h(
                Button,
                {
                  variant: "danger",
                  disabled: busy,
                  onClick: () => startManagement("delete", [thread]),
                },
                h(Icon, { name: "trash-2", size: 15 }),
                "Delete",
              )
            : null,
          detail.personalState
            ? h(
                Button,
                {
                  variant: "secondary",
                  onClick: () =>
                    perform(() =>
                      mutate(
                        personalState.isFollowing ? "unfollow" : "follow",
                        {},
                        thread,
                      ),
                    ),
                  disabled: busy,
                },
                h(Icon, { name: "bookmark", size: 15 }),
                personalState.isFollowing ? "Following" : "Follow",
              )
            : null,
          detail.personalState
            ? h(
                Button,
                {
                  variant: "secondary",
                  onClick: () =>
                    perform(() =>
                      mutate(
                        personalState.isUnread ? "mark-read" : "mark-unread",
                        {},
                        thread,
                      ),
                    ),
                  disabled: busy,
                },
                h(Icon, {
                  name: personalState.isUnread ? "mail-check" : "mail",
                  size: 15,
                }),
                personalState.isUnread ? "Mark read" : "Mark unread",
              )
            : null,
          can("pin")
            ? h(
                Button,
                {
                  variant: "secondary",
                  onClick: () => perform(() => mutate("pin", {})),
                  disabled: busy,
                },
                h(Icon, { name: "pin", size: 15 }),
                thread.pinned ? "Unpin thread" : "Pin thread",
              )
            : null,
        ),
      }),
      h(
        "div",
        { className: "ic-detail-meta" },
        h(StatusBadge, { status: thread.status }),
        h(
          "span",
          { className: "ic-detail-meta__item" },
          "Author: " +
            personName(thread.author_id, thread.author_snapshot, people),
        ),
        h(
          "span",
          { className: "ic-detail-meta__item" },
          "Owner: " + personName(thread.owner_id, null, people),
        ),
        h(
          "span",
          { className: "ic-detail-meta__item" },
          "Due: " + (thread.target_date || "—"),
        ),
      ),
      h(
        "p",
        { className: "ic-thread-detail-summary" },
        thread.reference +
          " · " +
          departmentName(thread.department_id) +
          " · " +
          thread.thread_type +
          " · " +
          thread.priority +
          " · " +
          thread.status,
      ),
      closed
        ? h(
            "p",
            { className: "ic-audience-note" },
            "This thread is closed and read-only.",
          )
        : null,
      h(
        "div",
        { className: "ic-detail-layout" },
        h(
          "div",
          { className: "ic-detail-main" },
          h(
            SurfaceCard,
            { title: "Thread overview" },
            h(
              "div",
              { className: "ic-thread-overview-grid" },
              h(
                "div",
                { className: "ic-thread-overview-item" },
                h("span", null, "Created"),
                h("strong", null, formatDateTime(thread.created_at)),
              ),
              h(
                "div",
                { className: "ic-thread-overview-item" },
                h("span", null, "Last activity"),
                h("strong", null, formatDateTime(thread.last_activity)),
              ),
              h(
                "div",
                { className: "ic-thread-overview-item" },
                h("span", null, "Assigned owner"),
                h("strong", null, personName(thread.owner_id, null, people)),
              ),
              h(
                "div",
                { className: "ic-thread-overview-item" },
                h("span", null, "Target date"),
                h("strong", null, thread.target_date || "Not set"),
              ),
            ),
            h(
              "div",
              { className: "ic-thread-current-description" },
              h("strong", null, "Current description"),
              h(FormattedText, { value: thread.body }),
            ),
            thread.related_thread_id
              ? h(
                  Button,
                  {
                    variant: "ghost",
                    onClick: () => openThread(thread.related_thread_id),
                  },
                  "Open related thread",
                )
              : null,
            thread.next_action
              ? h(
                  "p",
                  { className: "ic-next-action" },
                  h(Icon, { name: "flag", size: 15 }),
                  "Next action: " + thread.next_action,
                )
              : null,
            thread.waiting_on
              ? h(
                  "p",
                  { className: "ic-audience-note" },
                  "Waiting on " +
                    thread.waiting_on +
                    " for " +
                    thread.waiting_for +
                    " · Since " +
                    formatDate(thread.waiting_since),
                )
              : null,
            detail.revisionCount
              ? h(
                  "p",
                  { className: "ic-muted-copy" },
                  "Edited · " + detail.revisionCount + " prior revision(s)",
                )
              : null,
          ),
          detail.attachments?.length || can("attach")
            ? h(AttachmentPanel, {
                threadId: thread.id,
                attachments: detail.attachments || [],
                canUpload:
                  Boolean(attachmentClient) && can("attach") && !closed,
                service: attachmentClient,
                onUpload: (file, attachmentId) =>
                  attachFile(file, attachmentId, thread),
              })
            : null,
          currentResolution
            ? h(
                SurfaceCard,
                { title: "Latest resolution" },
                h(StatusBadge, { status: currentResolution.outcome }),
                h("p", null, currentResolution.summary),
                currentResolution.duplicateThreadId
                  ? h(
                      Button,
                      {
                        variant: "ghost",
                        onClick: () =>
                          openThread(currentResolution.duplicateThreadId),
                      },
                      "Open canonical discussion",
                    )
                  : null,
              )
            : null,
          h(Timeline, { detail, people }),
          h(
            SurfaceCard,
            {
              title: "Resolution history",
              description: "Recorded outcomes for this discussion.",
            },
            detail.resolutions.length
              ? detail.resolutions.map((resolution) =>
                  h(
                    "article",
                    {
                      key: resolution.version,
                      className: "ic-resolution-entry",
                      tabIndex: -1,
                      "data-native-target": String(resolution.version),
                    },
                    h(
                      "strong",
                      null,
                      resolution.outcome +
                        " · " +
                        formatDateTime(resolution.closedAt),
                    ),
                    h("p", null, resolution.summary),
                    resolution.credited
                      ? h(
                          "p",
                          { className: "ic-muted-copy" },
                          "Credited: " + resolution.credited.name,
                        )
                      : null,
                  ),
                )
              : h(EmptyState, {
                  title: "No resolution recorded",
                  description:
                    "A resolution will appear here when the thread is closed.",
                }),
          ),
        ),
        h(
          "aside",
          { className: "ic-detail-aside" },
          h(
            SurfaceCard,
            { title: "Discussion" },
            h(
              "p",
              { className: "ic-muted-copy" },
              visibleReplies.length + " visible replies",
            ),
            visibleReplies.length
              ? h(
                  "p",
                  { className: "ic-muted-copy" },
                  "Replies are shown in the activity timeline.",
                )
              : h(EmptyState, {
                  title: "No replies yet",
                  description:
                    "Replies will appear here after they are posted.",
                }),
          ),
          can("reply") && !closed
            ? h(
                SurfaceCard,
                { title: "Post a reply" },
                h(
                  NativeForm,
                  {
                    kind: "reply",
                    onSubmit: (event) => submitForm("reply", event),
                    error: formErrors.reply,
                    busy,
                    submitLabel: "Post reply",
                    submitIcon: "send",
                  },
                  h(TextAreaField, {
                    id: "ic-native-reply-body",
                    name: "body",
                    label: "Reply",
                  }),
                  h(SelectField, {
                    name: "quotedReplyId",
                    label: "Quote reply",
                    options: visibleReplies.map((reply) => ({
                      id: reply.id,
                      name: String(reply.body || "").slice(0, 80),
                    })),
                    emptyLabel: "No quote",
                  }),
                  h(SelectField, {
                    name: "mentions",
                    label: "Mention participant",
                    options: mentionPeople(thread.department_id),
                    emptyLabel: "No mention",
                  }),
                ),
              )
            : null,
          can("edit")
            ? h(
                SurfaceCard,
                { title: "Edit description" },
                h(
                  NativeForm,
                  {
                    kind: "edit",
                    onSubmit: (event) => submitForm("edit", event),
                    error: formErrors.edit,
                    busy,
                    submitLabel: "Save revision",
                  },
                  h(TextAreaField, {
                    id: "ic-native-edit-body",
                    name: "body",
                    label: "Description",
                    value: thread.body,
                  }),
                ),
              )
            : null,
          can("hide-reply") && visibleReplies.length
            ? h(
                SurfaceCard,
                { title: "Moderate reply" },
                h(
                  NativeForm,
                  {
                    kind: "hide-reply",
                    onSubmit: (event) => submitForm("hide-reply", event),
                    error: formErrors["hide-reply"],
                    busy,
                    submitLabel: "Hide reply",
                  },
                  h(SelectField, {
                    name: "replyId",
                    label: "Reply to moderate",
                    options: visibleReplies.map((reply) => ({
                      id: reply.id,
                      name: String(reply.body || "").slice(0, 80),
                    })),
                    emptyLabel: "Choose reply",
                    required: true,
                  }),
                  h(TextAreaField, {
                    name: "reason",
                    label: "Moderation reason",
                  }),
                ),
              )
            : null,
          can("update")
            ? h(
                SurfaceCard,
                { title: "Update workflow" },
                h(
                  NativeForm,
                  {
                    kind: "update",
                    onSubmit: (event) => submitForm("update", event),
                    error: formErrors.update,
                    busy,
                    submitLabel: "Save progress",
                  },
                  h(
                    FieldGrid,
                    null,
                    h(SelectField, {
                      id: "ic-native-update-status",
                      name: "status",
                      label: "Status",
                      options: STATUSES.slice(0, 3),
                      value: thread.status,
                    }),
                    h(SelectField, {
                      id: "ic-native-update-priority",
                      name: "priority",
                      label: "Priority",
                      options: PRIORITIES,
                      value: thread.priority,
                    }),
                    ownerField("update"),
                    h(Field, {
                      id: "ic-native-update-targetDate",
                      name: "targetDate",
                      label: "Target date",
                      type: "date",
                      value: thread.target_date || "",
                    }),
                    h(Field, {
                      name: "nextAction",
                      label: "Next action",
                      value: thread.next_action || "",
                    }),
                    h(Field, {
                      name: "waitingOn",
                      label: "Waiting on",
                      value: thread.waiting_on || "",
                    }),
                    h(Field, {
                      name: "waitingFor",
                      label: "Input needed",
                      value: thread.waiting_for || "",
                    }),
                  ),
                ),
              )
            : null,
          can("transfer")
            ? h(
                SurfaceCard,
                { title: "Transfer workspace" },
                h(
                  NativeForm,
                  {
                    kind: "transfer",
                    onSubmit: (event) => submitForm("transfer", event),
                    error: formErrors.transfer,
                    busy,
                    submitLabel: "Transfer thread",
                    submitIcon: "arrow-left-right",
                  },
                  h(
                    FieldGrid,
                    null,
                    h(SelectField, {
                      id: "ic-native-transfer-departmentId",
                      name: "departmentId",
                      label: "Destination workspace",
                      options: destinationDepartments,
                      value: selectedTransferDepartment,
                      emptyLabel: "Choose destination",
                      onChange: (event) => {
                        setTransferDepartment(event.target.value);
                        setTransferOwner("");
                      },
                      required: true,
                    }),
                    h(SelectField, {
                      id: "ic-native-transfer-ownerId",
                      name: "ownerId",
                      label: "Destination owner",
                      options: owners(selectedTransferDepartment),
                      value: transferOwner,
                      emptyLabel: "Destination triage queue",
                      onChange: (event) => setTransferOwner(event.target.value),
                    }),
                  ),
                ),
              )
            : null,
          can("request-close")
            ? h(
                SurfaceCard,
                { title: "Request closure" },
                h(
                  NativeForm,
                  {
                    kind: "request-close",
                    onSubmit: (event) => submitForm("request-close", event),
                    error: formErrors["request-close"],
                    busy,
                    submitLabel: "Request closure",
                  },
                  h(SelectField, {
                    id: "ic-native-request-close-outcome",
                    name: "outcome",
                    label: "Proposed outcome",
                    options: OUTCOMES,
                    emptyLabel: "Choose outcome",
                    required: true,
                  }),
                  h(TextAreaField, {
                    id: "ic-native-request-close-summary",
                    name: "summary",
                    label: "Proposed resolution",
                  }),
                ),
              )
            : null,
          can("close")
            ? h(
                SurfaceCard,
                { title: "Close discussion" },
                h(
                  NativeForm,
                  {
                    kind: "close",
                    onSubmit: (event) => submitForm("close", event),
                    error: formErrors.close,
                    busy,
                    submitLabel: "Close thread",
                  },
                  h(SelectField, {
                    id: "ic-native-close-outcome",
                    name: "outcome",
                    label: "Closing outcome",
                    options: OUTCOMES,
                    emptyLabel: "Choose outcome",
                    required: true,
                  }),
                  h(TextAreaField, {
                    id: "ic-native-close-summary",
                    name: "summary",
                    label: "Resolution summary",
                  }),
                  h(Field, {
                    name: "duplicateThreadId",
                    label: "Canonical duplicate thread ID",
                  }),
                  h(SelectField, {
                    name: "creditedId",
                    label: "Credited employee",
                    options: mentionPeople(thread.department_id),
                    value: thread.owner_id || "",
                    emptyLabel: "Choose employee",
                  }),
                  h(Field, {
                    name: "overrideReason",
                    label: "Attribution override reason",
                  }),
                ),
              )
            : null,
          can("request-reopen")
            ? h(
                SurfaceCard,
                { title: "Request reopening" },
                h(
                  NativeForm,
                  {
                    kind: "request-reopen",
                    onSubmit: (event) => submitForm("request-reopen", event),
                    error: formErrors["request-reopen"],
                    busy,
                    submitLabel: "Request reopening",
                  },
                  h(TextAreaField, {
                    id: "ic-native-request-reopen-reason",
                    name: "reason",
                    label: "Reason for requesting reopening",
                  }),
                ),
              )
            : null,
          can("reopen")
            ? h(
                SurfaceCard,
                { title: "Reopen discussion" },
                h(
                  NativeForm,
                  {
                    kind: "reopen",
                    onSubmit: (event) => submitForm("reopen", event),
                    error: formErrors.reopen,
                    busy,
                    submitLabel: "Reopen thread",
                    submitIcon: "rotate-ccw",
                  },
                  h(TextAreaField, {
                    id: "ic-native-reopen-reason",
                    name: "reason",
                    label: "Reopening reason",
                  }),
                  ownerField("reopen"),
                  h(Field, {
                    id: "ic-native-reopen-targetDate",
                    name: "targetDate",
                    label: "Target date",
                    type: "date",
                    value: thread.target_date || "",
                  }),
                ),
              )
            : null,
        ),
      ),
    );
  }

  function renderLegacyToolbox() {
    if (!toolbox) {
      return h(LoadingState, { label: "Loading Daily Toolbox…" });
    }
    return h(
      "div",
      { className: "ic-page-stack" },
      h(PageHeader, {
        eyebrow: "INTRACOM / OPERATIONS",
        title: "Daily Toolbox",
        description:
          "Live workload counts from the native discussion repository. Scheduled snapshots are not available.",
      }),
      h(
        SurfaceCard,
        {
          title: "Workload scope",
          description: "Filter live counts and the selected status queue.",
        },
        h(
          NativeForm,
          {
            kind: "toolbox",
            onSubmit: applyToolboxScope,
            error: formErrors.toolbox,
            busy,
            submitLabel: "Apply scope",
            submitIcon: "activity",
          },
          h(
            FieldGrid,
            null,
            h(SelectField, {
              name: "departmentId",
              label: "Workspace",
              options: departments.filter((item) => item.id !== "HR"),
              value: scope.departmentId || "",
              emptyLabel: "All Group Workspaces",
            }),
            h(SelectField, {
              name: "ownerId",
              label: "Owner",
              options: people,
              value: scope.ownerId || "",
              emptyLabel: "All owners",
            }),
          ),
        ),
      ),
      h(
        "div",
        { className: "ic-metric-row ic-metric-row--four" },
        STATUSES.map((status) =>
          h(
            Button,
            {
              key: status,
              variant: queue === status ? "primary" : "secondary",
              className: "ic-metric-card",
              onClick: () => selectQueue(status),
              disabled: busy,
            },
            h("span", { className: "ic-metric-card__label" }, status),
            " · ",
            h(
              "strong",
              { className: "ic-metric-card__value" },
              toolbox.counts?.[status] ?? 0,
            ),
          ),
        ),
      ),
      h(
        "div",
        { className: "ic-metric-row" },
        [
          ["High priority", toolbox.highPriority ?? 0],
          ["Due / overdue", toolbox.dueOrOverdue ?? 0],
          ["Unassigned", toolbox.unassigned ?? 0],
        ].map(([label, value]) =>
          h(
            SurfaceCard,
            { key: label, title: label },
            h("strong", { className: "ic-metric-card__value" }, value),
          ),
        ),
      ),
      h(
        SurfaceCard,
        { title: queue + " queue" },
        renderThreadList(),
        cursor
          ? h(
              "div",
              { className: "ic-form__actions" },
              h(Button, { onClick: loadMore, disabled: busy }, "Load more"),
            )
          : null,
      ),
    );
  }

  function renderToolboxRows(rows) {
    if (!rows.length) {
      return h(EmptyState, {
        title: "No discussions in this queue",
        description:
          "There are no matching threads in the selected workspace and owner scope.",
      });
    }
    return h(
      "div",
      { className: "ic-toolbox-list" },
      rows.map((row) =>
        h(
          "article",
          { key: row.id, className: "ic-toolbox-row" },
          h(
            "div",
            { className: "ic-toolbox-row__main" },
            h(
              "div",
              { className: "ic-toolbox-row__eyebrow" },
              h("span", { className: "ic-thread-reference" }, row.reference),
              h(StatusBadge, { status: row.status }),
              h(
                Badge,
                { tone: row.priority === "High" ? "warning" : "neutral" },
                row.priority + " priority",
              ),
            ),
            h("h3", { className: "ic-toolbox-row__title" }, row.title),
            h(
              "div",
              { className: "ic-toolbox-row__meta" },
              h("span", null, row.departmentName),
              h("span", null, "Owner: " + (row.ownerName || "Unassigned")),
              h("span", null, "Due: " + formatDate(row.targetDate)),
              h("span", null, "Updated: " + formatDateTime(row.lastActivity)),
            ),
            row.nextAction
              ? h(
                  "p",
                  { className: "ic-toolbox-row__detail" },
                  h("strong", null, "Next action: "),
                  row.nextAction,
                )
              : null,
            row.status === "Waiting for Input"
              ? h(
                  "p",
                  { className: "ic-toolbox-row__detail" },
                  h("strong", null, "Waiting on: "),
                  row.waitingOn || "Not specified",
                  " · ",
                  h("strong", null, "Input needed: "),
                  row.waitingFor || "Not specified",
                  " · ",
                  row.waitingDays ?? 0,
                  " day(s)",
                )
              : null,
            row.status === "Closed"
              ? h(
                  "p",
                  { className: "ic-toolbox-row__detail" },
                  h("strong", null, "Resolution: "),
                  row.resolutionSummary || row.outcome || "No summary recorded",
                )
              : null,
          ),
          h(
            "div",
            { className: "ic-toolbox-row__actions" },
            row.recentlyClosed
              ? h(Badge, { tone: "success" }, "Recently closed")
              : null,
            h(
              Button,
              {
                variant: "secondary",
                size: "small",
                onClick: () => openThread(row.id),
                disabled: busy,
              },
              h(Icon, { name: "external-link", size: 15 }),
              "Open current thread",
            ),
          ),
        ),
      ),
    );
  }

  function renderToolbox() {
    if (toolboxLegacy) return renderLegacyToolbox();
    if (!toolboxBriefing) {
      return h(LoadingState, { label: "Loading Daily Toolbox briefing…" });
    }

    const briefing = toolboxBriefing;
    const schedule = briefing.schedule;
    const live = briefing.mode === "live";
    const hasSavedBriefing = Boolean(briefing.briefingDate && briefing.asOf);
    const audienceLabel =
      toolboxAudience === "hr" ? "HR & Administration" : "All Group Workspaces";
    const scopeLabel =
      toolboxAudience === "hr"
        ? audienceLabel
        : scope.departmentId
          ? departmentName(scope.departmentId)
          : audienceLabel;
    const rows = briefing.rows.filter((row) => row.status === queue);
    const ownerOptions =
      toolboxAudience === "hr"
        ? people.filter((person) => ["HR", "IT"].includes(person.departmentId))
        : people;

    let briefingDescription;
    if (live) {
      briefingDescription =
        "Live workload as of " +
        formatDateTime(briefing.liveAsOf) +
        ". Changes are reflected immediately.";
    } else if (briefing.mode === "fallback") {
      briefingDescription =
        "Today's scheduled briefing is pending. Showing the last successful snapshot from " +
        formatDate(briefing.briefingDate) +
        ", captured " +
        formatDateTime(briefing.asOf) +
        ".";
    } else {
      briefingDescription =
        "Stable snapshot captured " +
        formatDateTime(briefing.asOf) +
        ". Thread links open the latest discussion state.";
    }

    return h(
      "div",
      {
        className:
          "ic-page-stack" +
          (toolboxPresentation ? " ic-toolbox-page--presentation" : ""),
      },
      h(PageHeader, {
        eyebrow: "INTRACOM / OPERATIONS",
        title: "Daily Toolbox",
        description:
          "Morning briefing for APSGroup workspaces, with saved status queues and live discussion links.",
        actions: h(
          Button,
          {
            variant: "secondary",
            size: "small",
            onClick: () => setToolboxPresentation((value) => !value),
          },
          h(Icon, {
            name: toolboxPresentation ? "minimize-2" : "maximize-2",
            size: 15,
          }),
          toolboxPresentation ? "Exit presentation" : "Presentation mode",
        ),
      }),
      h(
        SurfaceCard,
        {
          title: live
            ? "Live workload"
            : briefing.mode === "fallback"
              ? "Last successful briefing"
              : "Morning briefing",
          description: briefingDescription,
        },
        h(
          "div",
          { className: "ic-toolbox-status" },
          h(
            "div",
            null,
            h(
              "span",
              { className: "ic-toolbox-status__label" },
              "Briefing scope",
            ),
            h("strong", null, scopeLabel),
          ),
          h(
            "div",
            null,
            h(
              "span",
              { className: "ic-toolbox-status__label" },
              "Briefing date",
            ),
            h(
              "strong",
              null,
              briefing.briefingDate
                ? formatDate(briefing.briefingDate)
                : "Not published",
            ),
          ),
          h(
            "div",
            null,
            h(
              "span",
              { className: "ic-toolbox-status__label" },
              "Status as of",
            ),
            h(
              "strong",
              null,
              live
                ? formatDateTime(briefing.liveAsOf)
                : formatDateTime(briefing.asOf),
            ),
          ),
          h(
            "div",
            null,
            h("span", { className: "ic-toolbox-status__label" }, "Schedule"),
            h("strong", null, schedule.scheduleTime + " · Asia/Manila"),
          ),
        ),
        briefing.lastError && schedule.canConfigure
          ? h(
              "div",
              { className: "ic-toolbox-alert", role: "alert" },
              h(Icon, { name: "alert-circle", size: 18 }),
              h(
                "div",
                null,
                h("strong", null, "Scheduled briefing needs attention"),
                h("p", null, briefing.lastError),
                h(
                  "span",
                  null,
                  "Last attempt: " +
                    formatDateTime(briefing.lastAttemptAt) +
                    ". The scheduler retries automatically.",
                ),
              ),
            )
          : null,
        live && hasSavedBriefing
          ? h(
              Button,
              {
                variant: "secondary",
                size: "small",
                onClick: () => toggleToolboxLive(false),
                disabled: busy,
              },
              h(Icon, { name: "calendar-check", size: 15 }),
              "Return to saved briefing",
            )
          : !live
            ? h(
                Button,
                {
                  variant: "secondary",
                  size: "small",
                  onClick: () => toggleToolboxLive(true),
                  disabled: busy,
                },
                h(Icon, { name: "activity", size: 15 }),
                "Open live view",
              )
            : null,
      ),
      h(
        SurfaceCard,
        {
          title: "Workload scope",
          description:
            "The group briefing excludes the restricted HR workspace. HR scope must be selected explicitly.",
        },
        h(
          NativeForm,
          {
            kind: "toolbox",
            onSubmit: applyToolboxScope,
            error: formErrors.toolbox,
            busy,
            submitLabel: "Apply scope",
            submitIcon: "sliders-horizontal",
          },
          h(
            FieldGrid,
            null,
            h(SelectField, {
              name: "audience",
              label: "Briefing scope",
              options: [
                { id: "group", name: "All Group Workspaces" },
                ...(schedule.canReadHr
                  ? [{ id: "hr", name: "HR & Administration" }]
                  : []),
              ],
              value: toolboxAudience,
            }),
            toolboxAudience === "group"
              ? h(SelectField, {
                  name: "departmentId",
                  label: "Workspace",
                  options: departments.filter(
                    (item) => !["HR", "OJT_PENDING"].includes(item.id),
                  ),
                  value: scope.departmentId || "",
                  emptyLabel: "All Group Workspaces",
                })
              : h(
                  "div",
                  { className: "ic-toolbox-scope-label" },
                  h("span", { className: "ic-ui-field__label" }, "Workspace"),
                  h("strong", null, "HR & Administration"),
                  h("span", null, "Restricted HR briefing"),
                ),
            h(SelectField, {
              name: "ownerId",
              label: "Owner",
              options: ownerOptions,
              value: scope.ownerId || "",
              emptyLabel: "All owners",
            }),
          ),
        ),
      ),
      schedule.canConfigure
        ? h(
            SurfaceCard,
            {
              title: "Morning briefing schedule",
              description:
                "IT can adjust the start time and workdays. The default is 7:00 a.m. Philippines time, Monday to Friday.",
            },
            h(
              NativeForm,
              {
                kind: "toolbox-settings",
                onSubmit: saveToolboxSchedule,
                error: formErrors["toolbox-settings"],
                busy,
                submitLabel: "Save schedule",
                submitIcon: "calendar-clock",
              },
              h(Field, {
                name: "scheduleTime",
                label: "Start time (Philippines time)",
                type: "time",
                value: schedule.scheduleTime,
                required: true,
              }),
              h(
                "fieldset",
                { className: "ic-toolbox-workdays" },
                h("legend", null, "Workdays"),
                TOOLBOX_WORKDAYS.map((day) =>
                  h(
                    "label",
                    { key: day.id, className: "ic-check-field" },
                    h("input", {
                      type: "checkbox",
                      name: "workday" + day.id,
                      value: String(day.id),
                      defaultChecked: schedule.workdays.includes(day.id),
                    }),
                    day.label,
                  ),
                ),
              ),
            ),
          )
        : null,
      h(
        "div",
        { className: "ic-metric-row ic-metric-row--four" },
        STATUSES.map((status) =>
          h(
            Button,
            {
              key: status,
              variant: queue === status ? "primary" : "secondary",
              className: "ic-metric-card",
              onClick: () => selectQueue(status),
              disabled: busy,
            },
            h("span", { className: "ic-metric-card__label" }, status),
            " · ",
            h(
              "strong",
              { className: "ic-metric-card__value" },
              briefing.counts[status] ?? 0,
            ),
          ),
        ),
      ),
      h(
        "div",
        { className: "ic-metric-row ic-metric-row--four" },
        [
          ["High priority", briefing.highPriority],
          ["Due / overdue", briefing.dueOrOverdue],
          ["Unassigned", briefing.unassigned],
          ["Waiting for input", briefing.waitingForInput],
        ].map(([label, value]) =>
          h(
            SurfaceCard,
            { key: label, title: label },
            h("strong", { className: "ic-metric-card__value" }, value ?? 0),
          ),
        ),
      ),
      h(
        SurfaceCard,
        {
          title: queue + " queue",
          description: TOOLBOX_QUEUE_GUIDANCE[queue],
        },
        renderToolboxRows(rows),
      ),
    );
  }

  function renderDepartments() {
    return h(
      "div",
      { className: "ic-page-stack" },
      h(PageHeader, {
        eyebrow: "INTRACOM / WORKSPACES",
        title: "Department Workspaces",
        description:
          "Browse real native discussions in the departments available to the signed CRM account.",
      }),
      h(
        "div",
        { className: "ic-department-grid" },
        departments.map((item) =>
          h(
            Button,
            {
              key: item.id,
              variant: department === item.id ? "primary" : "secondary",
              className: "ic-department-tile",
              onClick: () => selectDepartment(item.id),
              disabled: busy,
            },
            h(Icon, { name: "building", size: 17 }),
            h("span", null, item.name),
            h(
              Badge,
              { tone: item.canPost ? "success" : "neutral" },
              item.canPost ? "Can post" : "Read",
            ),
          ),
        ),
      ),
      department
        ? h(
            "div",
            { className: "ic-page-stack" },
            h(
              "div",
              { className: "ic-list-heading" },
              h("h2", null, departmentName(department)),
              postingDepartments.some((item) => item.id === department)
                ? h(
                    Button,
                    {
                      variant: "primary",
                      onClick: () => navigate("new", department),
                    },
                    h(Icon, { name: "plus", size: 15 }),
                    "New thread in this department",
                  )
                : null,
            ),
            ...[
              ["Pinned threads", items.filter((item) => item.pinned)],
              [
                "Active threads",
                items.filter(
                  (item) => !item.pinned && item.status !== "Closed",
                ),
              ],
              [
                "Closed threads",
                items.filter(
                  (item) => !item.pinned && item.status === "Closed",
                ),
              ],
            ].map(([label, rows]) =>
              h(
                SurfaceCard,
                { key: label, title: label },
                h(ThreadList, {
                  items: rows,
                  people,
                  departments,
                  onOpen: openThread,
                }),
              ),
            ),
            cursor
              ? h(
                  "div",
                  { className: "ic-form__actions" },
                  h(Button, { onClick: loadMore, disabled: busy }, "Load more"),
                )
              : null,
          )
        : h(EmptyState, {
            title: "Select a department",
            description:
              "Choose a department to view its pinned, active and closed discussions.",
          }),
    );
  }

  function renderTable(headers, rows) {
    return h(
      "div",
      { className: "ic-table-wrap" },
      h(
        "table",
        { className: "ic-data-table" },
        h(
          "thead",
          null,
          h(
            "tr",
            null,
            headers.map((header) => h("th", { key: header }, header)),
          ),
        ),
        h(
          "tbody",
          null,
          rows.length
            ? rows.map((row, index) =>
                h(
                  "tr",
                  { key: index },
                  row.map((value, cellIndex) =>
                    h("td", { key: cellIndex }, value ?? "—"),
                  ),
                ),
              )
            : h(
                "tr",
                null,
                h(
                  "td",
                  { colSpan: headers.length },
                  "No activity in this reporting range.",
                ),
              ),
        ),
      ),
    );
  }

  function renderNotifications() {
    const filters = [
      { id: "all", label: "All" },
      { id: "unread", label: "Unread" },
      { id: "mention", label: "Mentions" },
      { id: "assignment", label: "Assignments" },
      { id: "reply", label: "Replies" },
      { id: "lifecycle", label: "Lifecycle" },
    ];
    return h(
      "div",
      { className: "ic-page-stack" },
      h(PageHeader, {
        eyebrow: "INTRACOM / INBOX",
        title: "Notification Inbox",
        description:
          "Mentions, assignments, replies and discussion lifecycle updates.",
      }),
      h(
        SurfaceCard,
        {
          title: "Your notifications",
          description:
            notificationUnreadCount +
            " unread notification(s). Opening an item takes you to its exact discussion activity.",
        },
        h(
          "nav",
          {
            className: "ic-ui-section-nav",
            "aria-label": "Notification filters",
          },
          h(
            "div",
            { className: "ic-ui-section-nav__list" },
            filters.map((item) =>
              h(
                Button,
                {
                  key: item.id,
                  size: "small",
                  variant:
                    notificationFilter === item.id ? "primary" : "secondary",
                  "aria-current":
                    notificationFilter === item.id ? "page" : undefined,
                  onClick: () => {
                    if (notificationFilter !== item.id) {
                      void perform(() => loadNotifications(item.id));
                    }
                  },
                  disabled: busy,
                },
                item.label,
              ),
            ),
          ),
        ),
        notificationsLoading
          ? h(LoadingState, { label: "Loading notifications…" })
          : notifications.length
            ? h(
                "div",
                { className: "ic-notification-list" },
                notifications.map((item) =>
                  h(
                    "article",
                    {
                      key: item.id,
                      className:
                        "ic-notification" +
                        (item.isUnread ? " ic-notification--unread" : ""),
                      "data-notification-id": item.id,
                      "data-unread": item.isUnread ? "true" : "false",
                    },
                    h(
                      "div",
                      { className: "ic-notification__main" },
                      h(
                        "div",
                        { className: "ic-notification__meta" },
                        h(
                          Badge,
                          { tone: item.isUnread ? "info" : "neutral" },
                          item.kind,
                        ),
                        item.isUnread
                          ? h(Badge, { tone: "warning" }, "Unread")
                          : null,
                      ),
                      h(
                        "p",
                        { className: "ic-notification__title" },
                        notificationTitle(item),
                      ),
                      h(
                        "p",
                        { className: "ic-notification__copy" },
                        item.threadReference + " · " + item.threadTitle,
                      ),
                      h(
                        "p",
                        { className: "ic-notification__copy" },
                        personName(item.actorId, item.actor, people) +
                          " · " +
                          (EVENT_LABELS[item.eventKind] ||
                            String(item.eventKind).replaceAll("-", " ")),
                      ),
                      h(
                        "time",
                        {
                          className: "ic-notification__time",
                          dateTime: item.createdAt,
                        },
                        formatDateTime(item.createdAt),
                      ),
                    ),
                    h(
                      "div",
                      { className: "ic-notification__actions" },
                      h(
                        Button,
                        {
                          variant: "primary",
                          size: "small",
                          onClick: () => openNotification(item),
                          disabled: busy,
                        },
                        "Open discussion",
                      ),
                      h(
                        Button,
                        {
                          variant: "ghost",
                          size: "small",
                          onClick: () =>
                            changeNotificationReadState(item, item.isUnread),
                          disabled: busy,
                        },
                        item.isUnread ? "Mark read" : "Mark unread",
                      ),
                    ),
                  ),
                ),
              )
            : h(EmptyState, {
                title: "No notifications",
                description:
                  "New mentions, assignments, replies and lifecycle updates will appear here.",
              }),
        notifications.length
          ? h(
              "p",
              { className: "ic-muted-copy" },
              "Showing " +
                notifications.length +
                " of " +
                notificationTotalCount +
                " notification(s).",
            )
          : null,
        notificationHasMore
          ? h(
              "div",
              { className: "ic-notification__more" },
              h(
                Button,
                {
                  variant: "secondary",
                  size: "small",
                  onClick: loadMoreNotifications,
                  disabled: busy || notificationsLoadingMore,
                },
                notificationsLoadingMore ? "Loading more…" : "Load more",
              ),
            )
          : null,
      ),
    );
  }

  function renderReports() {
    if (!directory?.canReport) {
      return h(EmptyState, {
        title: "Management Reports unavailable",
        description:
          "The native repository did not provide the reporting capability for this account.",
      });
    }
    if (!reports) {
      return h(LoadingState, { label: "Loading Management Reports…" });
    }
    const reportPeople = reports.people || [];
    const rankings = [
      ["Most Active Users", "total"],
      ["Most Thread Creators", "threads"],
      ["Most Replies", "replies"],
    ];
    return h(
      "div",
      { className: "ic-page-stack" },
      h(PageHeader, {
        eyebrow: "INTRACOM / ANALYTICS",
        title: "Management Reports",
        description:
          "Published group activity. HR is excluded; office attribution and Monthly Top 3 finalization are not available.",
      }),
      h(
        SurfaceCard,
        { title: "Reporting filters" },
        h(
          NativeForm,
          {
            kind: "report",
            onSubmit: applyReportFilter,
            error: formErrors.report,
            busy,
            submitLabel: "Apply filters",
            submitIcon: "activity",
          },
          h(
            FieldGrid,
            null,
            h(Field, {
              name: "start",
              label: "Start",
              value: reportFilter.start,
              type: "date",
              required: true,
            }),
            h(Field, {
              name: "end",
              label: "End",
              value: reportFilter.end,
              type: "date",
              required: true,
            }),
            h(SelectField, {
              name: "departmentId",
              label: "Workspace",
              options: departments.filter((item) => item.id !== "HR"),
              value: reportFilter.departmentId || "",
              emptyLabel: "All Group Workspaces",
            }),
            h(SelectField, {
              name: "company",
              label: "Company",
              options: [
                ...new Set(
                  people.map((person) => person.company).filter(Boolean),
                ),
              ],
              value: reportFilter.company || "",
              emptyLabel: "All companies",
            }),
          ),
        ),
      ),
      h(
        "p",
        { className: "ic-report-summary" },
        (reports.contributors ?? 0) +
          " distinct contributors · Refreshed " +
          formatDateTime(reports.refreshedAt),
      ),
      h(
        SurfaceCard,
        { title: "Weekly activity" },
        renderTable(
          ["Week starting", "Threads", "Replies"],
          (reports.weekly || []).map((week) => [
            week.week,
            week.threads,
            week.replies,
          ]),
        ),
      ),
      rankings.map(([label, key]) =>
        h(
          SurfaceCard,
          { key, title: label },
          renderTable(
            ["Employee", "Threads", "Replies", "Total"],
            [...reportPeople]
              .sort(
                (left, right) =>
                  right[key] - left[key] ||
                  left.name.localeCompare(right.name) ||
                  String(left.author_id || "").localeCompare(
                    String(right.author_id || ""),
                  ),
              )
              .map((person) => [
                person.name,
                person.threads,
                person.replies,
                person.total,
              ]),
          ),
        ),
      ),
      h(
        SurfaceCard,
        { title: "Participation by Department" },
        renderTable(
          ["Department", "Threads", "Replies", "Contributors"],
          (reports.departments || []).map((item) => [
            departmentName(item.department_id),
            item.threads,
            item.replies,
            item.contributors,
          ]),
        ),
      ),
    );
  }

  function renderPage() {
    if (page === "feed") return renderFeed();
    if (page === "notifications") return renderNotifications();
    if (page === "toolbox") return renderToolbox();
    if (page === "departments") return renderDepartments();
    if (page === "new") return renderCreate();
    if (page === "detail") return renderDetail();
    if (page === "reports") return renderReports();
    return h(EmptyState, { title: "Page unavailable" });
  }

  const navItems = PAGE_ITEMS.filter(
    (item) =>
      (item.id !== "reports" || directory?.canReport) &&
      (item.id !== "new" || postingDepartments.length > 0),
  );

  // The outer sidebar mirrors the existing signed menu, never record links
  // or the New Thread write form. Keep the existing view controller in charge.
  useEffect(() => {
    if (!navigation || !active()) return;
    if (!directory) {
      if (!loading && loadError) onNavigation?.({ unavailable: true });
      return;
    }
    // The signed directory owns menu eligibility. Feed and unread count may
    // arrive later without holding the first usable navigation or app frame.
    const sections = navItems.filter((item) => item.id !== "new");
    const select = (next) => {
      if (!sections.some((item) => item.id === next)) return false;
      if (next === page) return true;
      const writing = [
        ...(rootRef.current?.querySelectorAll(
          'form textarea, form input[name="title"], form input[type="file"]',
        ) || []),
      ].some((input) =>
        input.type === "file" ? input.files?.length : input.value.trim(),
      );
      if (writing || management || detailLoading) {
        setNotice(
          "Finish or cancel the open form or thread action before switching sections.",
        );
        return false;
      }
      return navigate(next, "", true);
    };
    navigation.select = select;
    const pending = navigation.pending;
    navigation.pending = null;
    if (pending && page !== "detail" && pending !== page && select(pending)) {
      return () => {
        if (navigation.select === select) navigation.select = null;
      };
    }
    onNavigation?.({
      selected: sections.some((item) => item.id === page) ? page : null,
      sections: sections.map(({ id, label }) => ({ id, label })),
      unread: notificationUnreadCount,
    });
    return () => {
      if (navigation.select === select) navigation.select = null;
    };
  });

  if (loading && !directory) {
    return h(
      "section",
      {
        className: "intracom ic-portal",
        "aria-label": "INTRACOM Portal",
        "data-ic-renderer": "react-native",
      },
      h(LoadingState, { label: "Loading native INTRACOM data…" }),
    );
  }

  if (loadError) {
    return h(
      "section",
      {
        className: "intracom ic-portal",
        "aria-label": "INTRACOM Portal",
        "data-ic-renderer": "react-native",
      },
      h(ErrorState, {
        title: "Native INTRACOM could not load",
        description: loadError,
        onRetry: () => setAttempt((value) => value + 1),
        retryLabel: "Retry INTRACOM",
      }),
    );
  }

  const currentPage =
    page === "detail"
      ? { label: "Thread detail" }
      : PAGE_ITEMS.find((item) => item.id === page) || PAGE_ITEMS[0];

  return h(
    "section",
    {
      ref: rootRef,
      className:
        "intracom ic-portal" +
        (page === "toolbox" && toolboxPresentation
          ? " ic-portal--toolbox-presentation"
          : ""),
      "aria-label": "INTRACOM Portal",
      "data-ic-renderer": "react-native",
      "aria-busy": busy ? "true" : "false",
    },
    h(
      "aside",
      { className: "ic-portal__sidebar", "aria-label": "INTRACOM navigation" },
      h(
        "div",
        { className: "ic-portal__brand" },
        h(
          "span",
          { className: "ic-portal__brand-mark", "aria-hidden": "true" },
          "IC",
        ),
        h(
          "div",
          null,
          h("strong", null, "INTRACOM"),
          h("span", null, "Internal communications"),
        ),
      ),
      h(
        "nav",
        { className: "ic-portal__nav", "aria-label": "Portal sections" },
        navItems.map((item) =>
          h(
            Button,
            {
              key: item.id,
              variant: page === item.id ? "secondary" : "ghost",
              className:
                "ic-portal__nav-item" + (page === item.id ? " is-active" : ""),
              "aria-current": page === item.id ? "page" : undefined,
              onClick: () => navigate(item.id),
              disabled: busy,
            },
            h(
              "span",
              { className: "ic-portal__nav-icon", "aria-hidden": "true" },
              h(Icon, { name: item.icon, size: 18 }),
            ),
            h("span", { className: "ic-portal__nav-label" }, item.label),
            item.id === "notifications" && notificationUnreadCount > 0
              ? h(
                  "span",
                  {
                    className: "ic-portal__nav-count",
                    "aria-label":
                      notificationUnreadCount + " unread notifications",
                  },
                  notificationUnreadCount > 99
                    ? "99+"
                    : notificationUnreadCount,
                )
              : null,
          ),
        ),
      ),
      h(
        "div",
        { className: "ic-portal__sidebar-footer" },
        h("span", null, actor?.name || "Signed in employee"),
        h(Badge, { tone: "success" }, "Native CRM data"),
      ),
    ),
    h(
      "div",
      { className: "ic-portal__main" },
      h(
        "header",
        { className: "ic-portal__topbar" },
        h(
          "div",
          { className: "ic-portal__breadcrumb" },
          h("span", null, "Work Management"),
          h(Icon, { name: "chevron-right", size: 14 }),
          h("strong", null, currentPage.label),
        ),
        h(
          "div",
          { className: "ic-portal__topbar-actions" },
          h(
            "span",
            { className: "ic-portal__actor" },
            "Signed in as " + (actor?.name || "employee"),
          ),
          h(
            Button,
            {
              variant: "secondary",
              size: "small",
              onClick: refresh,
              disabled: busy,
            },
            h(Icon, { name: "rotate-ccw", size: 15 }),
            refreshingLabel(notice),
          ),
          postingDepartments.length > 0
            ? h(
                Button,
                {
                  variant: "primary",
                  size: "small",
                  onClick: () => navigate("new"),
                  disabled: busy,
                },
                h(Icon, { name: "plus", size: 15 }),
                "New thread",
              )
            : null,
        ),
      ),
      h(
        "div",
        {
          className: "ic-portal__notice",
          role: "status",
          "aria-live": "polite",
        },
        notice || "Native CRM data · Changes are saved to the CRM.",
      ),
      h(
        "main",
        { className: "ic-portal__content", id: "ic-main-content" },
        renderManagement(),
        renderPage(),
      ),
      h(
        "footer",
        { className: "ic-portal__footer" },
        "INTRACOM Portal · Native repository integration.",
      ),
    ),
  );
}

function refreshingLabel(notice) {
  return notice === "Native CRM data refreshed." ? "Refreshed" : "Refresh";
}
