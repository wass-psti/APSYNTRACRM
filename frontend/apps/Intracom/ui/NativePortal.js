import {
  createElement as h,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createIntracomRepository } from "../native-repository.js";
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

const SORT_ITEMS = [
  { id: "latest", name: "Latest activity" },
  { id: "relevance", name: "Relevance" },
];

const EVENT_LABELS = {
  create: "Thread published",
  edit: "Description edited",
  reply: "Reply posted",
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
  threadStates = {},
  onToggleFollow,
  followBusyId = "",
  followReadStateEnabled = false,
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
    items.map((thread) => {
      const state = threadStates[thread.id] || {};
      const following = state.following === true;
      const unread = state.unread === true;

      return h(
        "article",
        { key: thread.id, className: "ic-thread ic-thread-card" },
        h(
          "div",
          { className: "ic-thread-card__main" },
          h(
            "div",
            { className: "ic-thread-card__eyebrow" },
            h("span", { className: "ic-thread-reference" }, thread.reference),
            h(
              Badge,
              { tone: thread.priority === "High" ? "warning" : "neutral" },
              thread.priority,
            ),
            thread.pinned ? h(Badge, { tone: "info" }, "Pinned") : null,
            followReadStateEnabled && unread
              ? h(Badge, { tone: "warning" }, "Unread")
              : null,
            followReadStateEnabled && following
              ? h(Badge, { tone: "info" }, "Following")
              : null,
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
          followReadStateEnabled
            ? h(
                "div",
                { className: "ic-thread-card__actions" },
                h(
                  Button,
                  {
                    variant: following ? "secondary" : "ghost",
                    className: "ic-thread-follow-button",
                    "aria-label":
                      (following ? "Unfollow " : "Follow ") + thread.reference,
                    "aria-pressed": following,
                    disabled: followBusyId === thread.id,
                    onClick: () => onToggleFollow(thread.id),
                  },
                  h(Icon, {
                    name: following ? "bell" : "bell-plus",
                    size: 14,
                  }),
                  following ? "Following" : "Follow",
                ),
              )
            : null,
          h(StatusBadge, { status: thread.status }),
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
      );
    }),
  );
}

function EventLabel({ kind }) {
  return EVENT_LABELS[kind] || String(kind || "Activity").replaceAll("-", " ");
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
  onReady,
  followReadStateEnabled = false,
}) {
  const signedUser = auth?.userId;
  const repository = useMemo(
    () => createIntracomRepository({ auth, api, workspaceId }),
    [auth, api, workspaceId],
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
  const rootRef = useRef(null);

  const [attempt, setAttempt] = useState(0);
  const [focusTarget, setFocusTarget] = useState("");
  const [directory, setDirectory] = useState(null);
  const [items, setItems] = useState([]);
  const [threadStates, setThreadStates] = useState({});
  const [unreadCount, setUnreadCount] = useState(0);
  const [followBusyId, setFollowBusyId] = useState("");
  const [cursor, setCursor] = useState(null);
  const [detail, setDetail] = useState(null);
  const [toolbox, setToolbox] = useState(null);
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
  const [recoveryPending, setRecoveryPending] = useState(false);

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

    const state = followReadStateEnabled
      ? await repository.loadUserState(result.items.map((item) => item.id))
      : { items: [], unreadCount: 0 };
    if (!active()) return;

    const nextStates = Object.fromEntries(
      state.items.map((item) => [item.threadId, item]),
    );
    setThreadStates((current) =>
      append ? { ...current, ...nextStates } : nextStates,
    );
    setUnreadCount(state.unreadCount);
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

  async function loadToolboxPage(nextScope = scope, nextQueue = queue) {
    const value = await repository.loadToolbox(nextScope);
    if (!active()) return;
    setToolbox(value);
    const nextFilter = {
      ...nextScope,
      status: nextQueue,
      groupOnly: true,
    };
    setFilter(nextFilter);
    await loadList(nextFilter);
  }

  async function loadReportPage(nextFilter = reportFilter) {
    const value = await repository.loadParticipation(nextFilter);
    if (!active()) return;
    setReports(value);
  }

  async function refreshPageData(nextDirectory = directory) {
    if (page === "detail" && detail?.thread?.id) {
      const threadId = detail.thread.id;
      const value = await repository.loadThread(threadId);
      let state = null;
      if (followReadStateEnabled) {
        await repository.markThreadRead(threadId);
        state = await repository.loadUserState([threadId]);
      }
      if (active()) {
        setDetail(value);
        if (state) {
          setThreadStates((current) => ({
            ...current,
            ...Object.fromEntries(
              state.items.map((item) => [item.threadId, item]),
            ),
          }));
          setUnreadCount(state.unreadCount);
        }
      }
    } else if (page === "feed") {
      await loadList(filter);
    } else if (page === "departments" && department) {
      const nextFilter = { departmentId: department, groupOnly: false };
      setFilter(nextFilter);
      await loadList(nextFilter);
    } else if (page === "toolbox") {
      await loadToolboxPage(scope, queue);
    } else if (page === "reports" && nextDirectory?.canReport) {
      await loadReportPage(reportFilter);
    }
  }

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

  async function mutate(action, record) {
    const thread = action === "create" ? null : detail?.thread;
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
    setNotice("Saved to CRM.");
    setFormErrors({});
    setPage("detail");
    setDetail(null);
    setDetailLoading(true);
    try {
      const refreshed = await repository.loadThread(result.threadId);
      const state = followReadStateEnabled
        ? await repository.loadUserState([result.threadId])
        : null;
      if (active()) {
        setDetail(refreshed);
        if (state) {
          setThreadStates((current) => ({
            ...current,
            ...Object.fromEntries(
              state.items.map((item) => [item.threadId, item]),
            ),
          }));
          setUnreadCount(state.unreadCount);
        }
      }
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

  function navigate(nextPage, preferredDepartment = "") {
    if (blockPendingNavigation()) return;
    void perform(async () => {
      setFormErrors({});
      setPage(nextPage);
      if (nextPage === "feed") {
        setFeed("All Departments");
        const nextFilter = { groupOnly: true };
        setFilter(nextFilter);
        await loadList(nextFilter);
      } else if (nextPage === "toolbox") {
        await loadToolboxPage(scope, queue);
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
  }

  function selectFeed(value) {
    if (blockPendingNavigation()) return;
    void perform(async () => {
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
    void perform(async () => {
      setQueue(value);
      const nextFilter = { ...scope, status: value, groupOnly: true };
      setFilter(nextFilter);
      await loadList(nextFilter);
    });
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
        const nextScope = {
          departmentId: record.departmentId || null,
          ownerId: record.ownerId || null,
        };
        setScope(nextScope);
        await loadToolboxPage(nextScope, queue);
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
      setDetailLoading(true);
      setTransferDepartment("");
      setTransferOwner("");
      try {
        const value = await repository.loadThread(id);
        if (!active()) return;
        setDetail(value);
        setPage("detail");
        setFocusTarget(target || "");

        if (followReadStateEnabled) {
          try {
            await repository.markThreadRead(id);
            const state = await repository.loadUserState([id]);
            if (!active()) return;
            setThreadStates((current) => ({
              ...current,
              ...Object.fromEntries(
                state.items.map((item) => [item.threadId, item]),
              ),
            }));
            setUnreadCount(state.unreadCount);
          } catch {
            if (active()) {
              setNotice(
                "Discussion opened, but its read state could not be saved. Select Refresh to retry.",
              );
            }
          }
        }
      } finally {
        if (active()) setDetailLoading(false);
      }
    });
  }

  function toggleFollow(threadId) {
    if (!followReadStateEnabled) return;
    const current = threadStates[threadId] || {};
    void perform(async () => {
      setFollowBusyId(threadId);
      try {
        await repository.setThreadFollowing(
          threadId,
          current.following !== true,
        );
        const state = await repository.loadUserState([threadId]);
        if (!active()) return;
        setThreadStates((previous) => ({
          ...previous,
          ...Object.fromEntries(
            state.items.map((item) => [item.threadId, item]),
          ),
        }));
        setUnreadCount(state.unreadCount);
        setNotice(
          current.following === true
            ? "You are no longer following this discussion."
            : "You are now following this discussion.",
        );
      } finally {
        if (active()) setFollowBusyId("");
      }
    });
  }

  function loadMore() {
    if (blockPendingNavigation()) return;
    void perform(async () => {
      await loadList(filter, true);
    });
  }

  function applyToolboxScope(event) {
    submitForm("toolbox", event);
  }

  function applyReportFilter(event) {
    submitForm("report", event);
  }

  function renderThreadList(list = items) {
    return h(ThreadList, {
      items: list,
      people,
      departments,
      onOpen: openThread,
      threadStates,
      onToggleFollow: toggleFollow,
      followBusyId,
      followReadStateEnabled,
    });
  }

  function renderFeed() {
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
      followReadStateEnabled
        ? h(
            "div",
            { className: "ic-user-state-summary", "aria-live": "polite" },
            h(
              Badge,
              { tone: unreadCount > 0 ? "warning" : "neutral" },
              unreadCount === 1
                ? "1 unread discussion"
                : unreadCount + " unread discussions",
            ),
            h(
              "span",
              null,
              "Open a discussion to mark it read. Follow discussions to retain your follow preference.",
            ),
          )
        : null,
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
        actions: can("pin")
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
        followReadStateEnabled
          ? h(
              Button,
              {
                variant: threadStates[thread.id]?.following
                  ? "secondary"
                  : "ghost",
                className: "ic-detail-follow",
                "aria-pressed": threadStates[thread.id]?.following === true,
                disabled: followBusyId === thread.id,
                onClick: () => toggleFollow(thread.id),
              },
              h(Icon, {
                name: threadStates[thread.id]?.following ? "bell" : "bell-plus",
                size: 14,
              }),
              threadStates[thread.id]?.following
                ? "Following"
                : "Follow discussion",
            )
          : null,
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

  function renderToolbox() {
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
    if (page === "toolbox") return renderToolbox();
    if (page === "departments") return renderDepartments();
    if (page === "new") return renderCreate();
    if (page === "detail") return renderDetail();
    if (page === "reports") return renderReports();
    return h(EmptyState, { title: "Page unavailable" });
  }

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
  const navItems = PAGE_ITEMS.filter(
    (item) =>
      (item.id !== "reports" || directory?.canReport) &&
      (item.id !== "new" || postingDepartments.length > 0),
  );

  return h(
    "section",
    {
      ref: rootRef,
      className: "intracom ic-portal",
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
