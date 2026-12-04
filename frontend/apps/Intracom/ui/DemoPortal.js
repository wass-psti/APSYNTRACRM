import { createElement as h, useEffect, useMemo, useState } from "react";
import {
  DEPARTMENTS,
  HR,
  TYPES,
  PRIORITIES,
  STATUSES,
  OUTCOMES,
  PEOPLE,
  makeThread,
  addReply,
  changeThread,
  findThreads,
  captureToolbox,
  toolboxQueues,
  participation,
  recognition,
  dateInManila,
} from "../domain.js";
import { createFixtures, DEMO_ACTOR } from "../fixtures.js";
import { eventRecipients } from "../notifications.js";
import { createDemoStorage } from "../storage.js";
import {
  searchMatches,
  daysWaiting,
  dueLabel,
  weeklyActivity,
  departmentGroups,
} from "../presentation.js";
import {
  Badge,
  Button,
  EmptyState,
  FormField,
  Icon,
  PageHeader,
  SectionNav,
  StatusBadge,
  SurfaceCard,
} from "./components.js";
import "./portal.css";

const PAGE_ITEMS = [
  { id: "feed", label: "Discussion Feed", icon: "messages-square" },
  { id: "toolbox", label: "Daily Toolbox", icon: "calendar-days" },
  { id: "departments", label: "Department Workspaces", icon: "building" },
  { id: "new", label: "New Thread", icon: "file-plus" },
  { id: "notifications", label: "Notifications", icon: "bell" },
  {
    id: "reports",
    label: "Management Reports",
    icon: "chart-no-axes-column-increasing",
  },
  { id: "admin", label: "Administration", icon: "settings" },
];

const PAGE_DESCRIPTIONS = {
  feed: "Follow discussions, find open work and keep cross-team actions moving.",
  toolbox: "Review the daily workload and agree on the next actions.",
  departments: "Browse pinned, active and closed discussions by workspace.",
  new: "Start a discussion and make the requested outcome clear.",
  notifications: "Review mentions, assignments and discussion activity.",
  reports: "Understand participation across group-visible workspaces.",
  admin: "Review the prototype directory and workspace configuration.",
  detail: "Read the discussion, review its history and update the next action.",
};

function reportRange(days) {
  const end = dateInManila();
  const start = new Date(end + "T00:00:00Z");
  start.setUTCDate(start.getUTCDate() - days + 1);
  return { start: start.toISOString().slice(0, 10), end };
}

function personName(id) {
  return PEOPLE.find((person) => person.id === id)?.name || "Unassigned";
}

function formatDate(value) {
  return value ? dateInManila(value) : "—";
}

function formatDateTime(value) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-PH", {
    timeZone: "Asia/Manila",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function cardHeading(icon, label) {
  return h(
    "span",
    { className: "ic-card-heading" },
    h(Icon, { name: icon, size: 17 }),
    h("span", null, label),
  );
}

function timelineIcon(kind) {
  const icons = {
    Published: "file-plus",
    Reply: "message-square",
    Updated: "activity",
    Transferred: "arrow-left-right",
    "Closure requested": "flag",
    Closed: "circle-check",
    Reopened: "rotate-ccw",
    "Reopening requested": "rotate-ccw",
    Edited: "pencil",
    "Reply hidden": "eye-off",
    Pinned: "pin",
    Unpinned: "pin-off",
  };
  return icons[kind] || "activity";
}

function descriptionAfterRevision(thread, event) {
  const revisionIndex = thread.revisions.findIndex(
    (revision) => revision.actor === event.actor && revision.at === event.at,
  );
  return thread.revisions[revisionIndex + 1]?.body || thread.body;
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
            { key: index, href, target: "_blank", rel: "noopener noreferrer" },
            link[1],
          );
        }
      }
      return part;
    });
  return h("span", { className: "ic-rich-text ic-formatted" }, ...parts);
}

function Field({
  id,
  name,
  label,
  value = "",
  type = "text",
  required = false,
  hint = "",
  placeholder = "",
  onChange,
}) {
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

function TextAreaField({
  id,
  name,
  label,
  value = "",
  required = false,
  hint = "",
  rows = 4,
  placeholder = "",
  onChange,
}) {
  return h(
    FormField,
    { id, label, hint },
    h("textarea", {
      id,
      name,
      ...(onChange
        ? { value: value ?? "", onChange }
        : { defaultValue: value ?? "" }),
      required,
      rows,
      placeholder,
    }),
  );
}

function SelectField({
  id,
  name,
  label,
  options = [],
  value = "",
  emptyLabel = "",
  hint = "",
  onChange,
}) {
  return h(
    FormField,
    { id, label, hint },
    h(
      "select",
      {
        id,
        name,
        ...(onChange
          ? { value: value ?? "", onChange }
          : { defaultValue: value ?? "" }),
      },
      emptyLabel ? h("option", { value: "" }, emptyLabel) : null,
      options.map((option) => {
        const optionValue = typeof option === "string" ? option : option.id;
        const optionLabel = typeof option === "string" ? option : option.name;
        return h(
          "option",
          { key: optionValue, value: optionValue },
          optionLabel,
        );
      }),
    ),
  );
}

function FieldGrid({ children, className = "" }) {
  return h(
    "div",
    { className: ["ic-field-grid", className].filter(Boolean).join(" ") },
    children,
  );
}

function FormPanel({
  formKey,
  title,
  description,
  submitLabel,
  submitIcon = "",
  onSubmit,
  error,
  children,
  actions,
  className = "",
  onChange,
}) {
  return h(
    SurfaceCard,
    { title, description, actions, className },
    h(
      "form",
      {
        className: "ic-form",
        "data-ic-form": formKey,
        onSubmit,
        onChange,
      },
      children,
      error
        ? h("p", { className: "ic-form-error", role: "alert" }, error)
        : null,
      submitLabel
        ? h(
            "div",
            { className: "ic-form__actions" },
            h(
              Button,
              { type: "submit", variant: "primary" },
              submitIcon ? h(Icon, { name: submitIcon, size: 16 }) : null,
              submitLabel,
            ),
          )
        : null,
    ),
  );
}

function TagList({ tags = [] }) {
  if (!tags.length) return null;
  return h(
    "div",
    { className: "ic-tag-list" },
    tags.map((tag) => h(Badge, { key: tag, tone: "neutral" }, tag)),
  );
}

function ThreadCard({ thread, actor, query = "", onOpen, asOf = new Date() }) {
  const due = dueLabel(thread, asOf);
  const matches = searchMatches(thread, query);
  const owner = personName(thread.owner);
  return h(
    "article",
    { className: "ic-thread ic-thread-card" },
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
        !thread.readBy.includes(actor)
          ? h(Badge, { tone: "info" }, "Unread")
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
        thread.department + " · " + thread.type,
      ),
      thread.body
        ? h("p", { className: "ic-thread-card__summary" }, thread.body)
        : null,
      matches.length
        ? h(
            "div",
            { className: "ic-search-excerpts" },
            matches.slice(0, 2).map((match, index) =>
              h(
                "button",
                {
                  key: match.label + index,
                  type: "button",
                  className: "ic-search-excerpt",
                  "aria-label": "Open matching " + match.label.toLowerCase(),
                  onClick: () => onOpen(thread.id, match.target || ""),
                },
                h("strong", null, match.label + ": "),
                match.excerpt,
              ),
            ),
          )
        : null,
      h(TagList, { tags: thread.tags }),
    ),
    h(
      "div",
      { className: "ic-thread-card__side" },
      h(StatusBadge, { status: thread.status }),
      h(
        "div",
        { className: "ic-thread-card__detail" },
        h("span", null, "Owner"),
        h("strong", null, owner),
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
        h(
          "strong",
          { className: due ? "ic-due-label" : "" },
          (thread.targetDate || "—") + (due ? " · " + due : ""),
        ),
      ),
      thread.nextAction
        ? h(
            "p",
            { className: "ic-thread-card__next" },
            "Next: " + thread.nextAction,
          )
        : null,
      thread.status === "Waiting for Input"
        ? h(
            "p",
            { className: "ic-thread-card__waiting" },
            "Waiting on " +
              (thread.waitingOn || "—") +
              " · " +
              (thread.waitingFor || "Input needed") +
              " · " +
              daysWaiting(thread, asOf) +
              " day(s)",
          )
        : null,
      thread.status === "Closed" && thread.resolutions.at(-1)
        ? h(
            "p",
            { className: "ic-thread-card__resolution" },
            thread.resolutions.at(-1).outcome +
              " · " +
              thread.resolutions.at(-1).summary,
          )
        : null,
    ),
  );
}

function ThreadList({ threads, actor, query, onOpen, asOf }) {
  if (!threads.length) {
    return h(EmptyState, {
      title: "No matching discussions",
      description: "Try another view or adjust the search and filters.",
    });
  }
  return h(
    "div",
    { className: "ic-thread-list" },
    threads.map((thread) =>
      h(ThreadCard, {
        key: thread.id,
        thread,
        actor,
        query,
        onOpen,
        asOf,
      }),
    ),
  );
}

function MetricCard({ label, value, tone = "neutral", onClick }) {
  return h(
    "button",
    {
      type: "button",
      className: "ic-metric-card",
      "aria-label": label + " · " + String(value),
      onClick,
    },
    h("span", { className: "ic-metric-card__label" }, label),
    h("strong", { className: "ic-metric-card__value" }, String(value)),
    h(Badge, { tone }, "View list"),
  );
}

function DataTable({
  columns,
  rows,
  emptyLabel = "No activity in this period.",
}) {
  if (!rows.length) {
    return h("p", { className: "ic-muted-copy" }, emptyLabel);
  }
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
          columns.map((column) =>
            h("th", { key: column.key, scope: "col" }, column.label),
          ),
        ),
      ),
      h(
        "tbody",
        null,
        rows.map((row) =>
          h(
            "tr",
            { key: row.id || row.week || row.name },
            columns.map((column) =>
              h(
                "td",
                { key: column.key },
                column.render ? column.render(row) : row[column.key],
              ),
            ),
          ),
        ),
      ),
    ),
  );
}

export function DemoPortal({ accountId = "" }) {
  const [initial] = useState(() => {
    let browserStorage;
    try {
      browserStorage = globalThis.localStorage;
    } catch {
      browserStorage = null;
    }
    const storage = createDemoStorage(browserStorage, accountId);
    const saved = storage.load();
    const threads = saved?.threads || createFixtures();
    return {
      storage,
      saved,
      threads,
      snapshot: captureToolbox(threads),
    };
  });

  const [threads, setThreads] = useState(initial.threads);
  const [notifications, setNotifications] = useState(
    initial.saved?.notifications || [],
  );
  const [nextId, setNextId] = useState(initial.saved?.nextId || 7);
  const [drafts, setDrafts] = useState(initial.saved?.drafts || {});
  const [preferences, setPreferences] = useState(
    initial.saved?.preferences || {},
  );
  const [actor, setActor] = useState(DEMO_ACTOR);
  const [page, setPage] = useState("feed");
  const [feed, setFeed] = useState("All Departments");
  const [selectedId, setSelectedId] = useState("");
  const [transferDepartment, setTransferDepartment] = useState("");
  const [targetFocus, setTargetFocus] = useState("");
  const [filters, setFilters] = useState({ sort: "latest" });
  const [draft, setDraft] = useState(initial.saved?.drafts?.[DEMO_ACTOR] || {});
  const [draftNote, setDraftNote] = useState("");
  const [departmentSelection, setDepartmentSelection] = useState("");
  const [toolboxFilter, setToolboxFilter] = useState({});
  const [queue, setQueue] = useState("Open");
  const [live, setLive] = useState(false);
  const [meeting, setMeeting] = useState(false);
  const [reportFilters, setReportFilters] = useState(() => reportRange(30));
  const [reportTab, setReportTab] = useState("Participation");
  const [month, setMonth] = useState(dateInManila().slice(0, 7));
  const [showAllReports, setShowAllReports] = useState(false);
  const [formErrors, setFormErrors] = useState({});
  const [replyDrafts, setReplyDrafts] = useState({});
  const [replyNote, setReplyNote] = useState("");

  useEffect(() => {
    initial.storage.save({
      threads,
      notifications,
      nextId,
      drafts,
      preferences,
    });
  }, [initial.storage, threads, notifications, nextId, drafts, preferences]);

  useEffect(() => {
    if (page !== "detail" || !targetFocus) return;
    const target = Array.from(
      document.querySelectorAll("[data-ic-target]"),
    ).find((element) => element.dataset.icTarget === targetFocus);
    if (target) {
      target.focus();
      target.scrollIntoView({ block: "nearest" });
    }
    setTargetFocus("");
  }, [page, selectedId, targetFocus]);

  const user = PEOPLE.find((person) => person.id === actor) || PEOPLE[0];
  const selectedThread = threads.find((thread) => thread.id === selectedId);
  const inbox = notifications.filter(
    (notification) => notification.recipient === actor,
  );
  const unreadCount = inbox.filter((notification) => !notification.read).length;

  const feedThreads = useMemo(() => {
    const scoped = threads.filter((thread) => {
      if (feed === "My Department")
        return thread.department === user.department;
      if (feed === "Assigned to Me") return thread.owner === actor;
      if (feed === "Following") return thread.followers.includes(actor);
      if (feed === "Closed") return thread.status === "Closed";
      return thread.department !== HR;
    });
    return findThreads(scoped, filters);
  }, [threads, feed, user.department, actor, filters]);

  const reportRows = useMemo(
    () => participation(threads, reportFilters),
    [threads, reportFilters],
  );
  const recognitionRows = useMemo(
    () => recognition(threads, month),
    [threads, month],
  );
  const currentPage =
    PAGE_ITEMS.find((item) => item.id === page) || PAGE_ITEMS[0];

  function openThread(id, target = "") {
    const thread = threads.find((item) => item.id === id);
    if (!thread) return;
    setSelectedId(id);
    setTransferDepartment(thread.department);
    setThreads((current) =>
      current.map((item) =>
        item.id === id
          ? { ...item, readBy: [...new Set([...(item.readBy || []), actor])] }
          : item,
      ),
    );
    setTargetFocus(target);
    setReplyNote("");
    setPage("detail");
    setMeeting(false);
  }

  function notify(thread, event, previous = null) {
    const kind = thread.history.at(-1)?.kind || event;
    const recipients = eventRecipients(thread, kind, actor, {
      previous,
      preferences,
    });
    setNotifications((current) => [
      ...recipients.map((recipient, index) => ({
        id: current.length + index + 1,
        recipient,
        thread: thread.id,
        target:
          kind === "Reply"
            ? thread.replies.at(-1)?.id
            : thread.history.at(-1)?.id,
        text: kind + " · " + thread.title,
        read: false,
      })),
      ...current,
    ]);
  }

  function replaceThread(thread, event) {
    const previous = threads.find((item) => item.id === thread.id);
    setThreads((current) =>
      current.map((item) => (item.id === thread.id ? thread : item)),
    );
    notify(thread, event, previous);
  }

  function handleNavigation(nextPage) {
    if (nextPage === "new" && page !== "new") {
      setDraft(drafts[actor] || draft);
    }
    setPage(nextPage);
    setMeeting(false);
    setFormErrors({});
  }

  function handleAction(action, value = "") {
    if (action === "page") {
      handleNavigation(value);
      return;
    }
    if (action === "feed") {
      setFeed(value);
      setFilters({ sort: "latest" });
      setPage("feed");
      return;
    }
    if (action === "thread") {
      openThread(value);
      return;
    }
    if (action === "target") {
      const [id, target] = JSON.parse(value);
      openThread(id, target);
      return;
    }
    if (action === "pin" && selectedThread) {
      replaceThread(
        changeThread(selectedThread, { action: "pin" }, { actor, threads }),
        "pin",
      );
      return;
    }
    if (action === "department") {
      setDepartmentSelection(value);
      setPage("departments");
      return;
    }
    if (action === "department-new") {
      const nextDraft = { ...draft, department: value };
      setDraft(nextDraft);
      setDrafts((current) => ({ ...current, [actor]: nextDraft }));
      setPage("new");
      return;
    }
    if (action === "queue") {
      setQueue(value);
      return;
    }
    if (action === "live") {
      setLive((current) => !current);
      return;
    }
    if (action === "meeting") {
      setMeeting((current) => !current);
      return;
    }
    if (action === "report-tab") {
      setReportTab(value);
      return;
    }
    if (action === "report-all") {
      setShowAllReports((current) => !current);
      return;
    }
    if (action === "draft") {
      const saved = initial.storage.save({
        threads,
        notifications,
        nextId,
        drafts,
        preferences,
      });
      setDraftNote(
        saved
          ? "Draft saved in this browser."
          : "Draft retained in this demo session.",
      );
      return;
    }
    if (action === "range") {
      setReportFilters((current) => ({
        ...current,
        ...reportRange(Number(value)),
      }));
      return;
    }
    if (action === "notice") {
      const notification = inbox.find((item) => String(item.id) === value);
      if (notification) {
        setNotifications((current) =>
          current.map((item) =>
            item.id === notification.id ? { ...item, read: true } : item,
          ),
        );
        openThread(notification.thread, notification.target);
      }
      return;
    }
    if (action === "read-all") {
      setNotifications((current) =>
        current.map((item) =>
          item.recipient === actor ? { ...item, read: true } : item,
        ),
      );
      return;
    }
    if ((action === "follow" || action === "mute") && selectedThread) {
      const key = action === "follow" ? "followers" : "muted";
      setThreads((current) =>
        current.map((thread) => {
          if (thread.id !== selectedThread.id) return thread;
          const values = thread[key] || [];
          return {
            ...thread,
            [key]: values.includes(actor)
              ? values.filter((id) => id !== actor)
              : [...values, actor],
          };
        }),
      );
    }
  }

  function handleDraftChange(event) {
    const values = Object.fromEntries(
      new FormData(event.currentTarget).entries(),
    );
    setDraft(values);
    setDrafts((current) => ({ ...current, [actor]: values }));
  }

  function updateReplyDraftField(threadId, actorId, field, value) {
    const key = actorId + ":" + threadId;
    setReplyDrafts((current) => ({
      ...current,
      [key]: { ...(current[key] || {}), [field]: value },
    }));
    setReplyNote("");
  }

  function handleParticipantChange(event) {
    const nextActor = event.target.value;
    setActor(nextActor);
    setDraft(drafts[nextActor] || {});
    setDraftNote("");
    setPage("feed");
    setFilters({ sort: "latest" });
    setFormErrors({});
  }

  function handleSubmit(kind, event) {
    event.preventDefault();
    const values = Object.fromEntries(
      new FormData(event.currentTarget).entries(),
    );
    setFormErrors((current) => ({ ...current, [kind]: "" }));

    try {
      if (kind === "filter") {
        setFilters(values);
      } else if (kind === "toolbox") {
        setToolboxFilter(values);
      } else if (kind === "report") {
        if (values.start && values.end && values.start > values.end) {
          throw new Error("Start must be on or before end.");
        }
        setReportFilters(values);
      } else if (kind === "month") {
        if (!/^\d{4}-\d{2}$/.test(values.month)) {
          throw new Error("Choose a month.");
        }
        setMonth(values.month);
      } else if (kind === "preferences") {
        setPreferences((current) => ({
          ...current,
          [actor]: {
            mute: Boolean(values.mute),
            digest: Boolean(values.digest),
          },
        }));
      } else if (kind === "create") {
        setDraft(values);
        setDrafts((current) => ({ ...current, [actor]: values }));
        if (
          values.related &&
          !threads.some(
            (thread) =>
              thread.id === values.related &&
              (thread.department === HR) === (values.department === HR),
          )
        ) {
          throw new Error("Choose a related thread in the same demo audience.");
        }
        const thread = makeThread(values, {
          id: String(nextId).padStart(4, "0"),
          actor,
        });
        setNextId((current) => current + 1);
        setThreads((current) => [...current, thread]);
        notify(thread, "Published");
        setDraft({});
        setDrafts((current) => {
          const next = { ...current };
          delete next[actor];
          return next;
        });
        setDraftNote("");
        setSelectedId(thread.id);
        setPage("detail");
      } else if (kind === "reply") {
        if (!selectedThread) {
          throw new Error("Open a discussion before posting a reply.");
        }
        replaceThread(addReply(selectedThread, values, actor), "Reply");
        setReplyDrafts((current) => {
          const next = { ...current };
          delete next[actor + ":" + selectedThread.id];
          return next;
        });
        setReplyNote("Reply posted in this synthetic demo session.");
      } else {
        if (!selectedThread)
          throw new Error("Open a discussion before updating it.");
        replaceThread(
          changeThread(
            selectedThread,
            { ...values, action: kind },
            { actor, threads },
          ),
          kind,
        );
      }

      setFormErrors((current) => ({ ...current, [kind]: "" }));
    } catch (error) {
      setFormErrors((current) => ({
        ...current,
        [kind]: error?.message || "The action could not be completed.",
      }));
    }
  }

  function renderThreadList(items, query = "", asOf = new Date()) {
    return h(ThreadList, {
      threads: items,
      actor,
      query,
      onOpen: openThread,
      asOf,
    });
  }

  function renderFeed() {
    const tabs = [
      "All Departments",
      "My Department",
      "Assigned to Me",
      "Following",
      "Closed",
    ];
    const counts = STATUSES.map((status) => ({
      status,
      count: feedThreads.filter((thread) => thread.status === status).length,
    }));
    return h(
      "div",
      { className: "ic-page-stack" },
      h(PageHeader, {
        eyebrow: "INTRACOM / DISCUSSIONS",
        title: "Discussion Feed",
        description: PAGE_DESCRIPTIONS.feed,
        actions: h(
          Button,
          { variant: "primary", onClick: () => handleNavigation("new") },
          h(Icon, { name: "plus", size: 16 }),
          "New thread",
        ),
      }),
      h(SectionNav, {
        items: tabs.map((label) => ({ id: label, label })),
        activeId: feed,
        onSelect: (value) => handleAction("feed", value),
        label: "Discussion feed views",
      }),
      h(
        "div",
        { className: "ic-metric-row" },
        counts.map((item) =>
          h(MetricCard, {
            key: item.status,
            label: item.status,
            value: item.count,
            tone:
              item.status === "Closed"
                ? "success"
                : item.status === "Waiting for Input"
                  ? "warning"
                  : "neutral",
            onClick: () =>
              setFilters((current) => ({
                ...current,
                status: current.status === item.status ? "" : item.status,
              })),
          }),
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
          "form",
          {
            key: feed + ":" + JSON.stringify(filters),
            className: "ic-form",
            "data-ic-form": "filter",
            onSubmit: (event) => handleSubmit("filter", event),
          },
          h(
            FieldGrid,
            null,
            h(Field, {
              id: "ic-filter-query",
              name: "query",
              label: "Search",
              value: filters.query,
              placeholder: "Search discussions…",
            }),
            h(SelectField, {
              id: "ic-filter-department",
              name: "department",
              label: "Department",
              options: DEPARTMENTS.filter((item) => item !== HR),
              value: filters.department,
              emptyLabel: "All departments",
            }),
            h(SelectField, {
              id: "ic-filter-type",
              name: "type",
              label: "Type",
              options: TYPES,
              value: filters.type,
              emptyLabel: "All types",
            }),
            h(SelectField, {
              id: "ic-filter-priority",
              name: "priority",
              label: "Priority",
              options: PRIORITIES,
              value: filters.priority,
              emptyLabel: "All priorities",
            }),
            h(SelectField, {
              id: "ic-filter-status",
              name: "status",
              label: "Status",
              options: STATUSES,
              value: filters.status,
              emptyLabel: "All statuses",
            }),
            h(SelectField, {
              id: "ic-filter-owner",
              name: "owner",
              label: "Owner",
              options: PEOPLE,
              value: filters.owner,
              emptyLabel: "All owners",
            }),
            h(Field, {
              id: "ic-filter-start",
              name: "start",
              label: "From",
              type: "date",
              value: filters.start,
            }),
            h(Field, {
              id: "ic-filter-end",
              name: "end",
              label: "To",
              type: "date",
              value: filters.end,
            }),
            h(SelectField, {
              id: "ic-filter-sort",
              name: "sort",
              label: "Sort",
              options: [
                { id: "latest", name: "Latest activity" },
                { id: "relevance", name: "Relevance" },
              ],
              value: filters.sort || "latest",
            }),
          ),
          h(
            "div",
            { className: "ic-form__actions" },
            h(Button, { type: "submit", variant: "primary" }, "Apply filters"),
            h(
              Button,
              {
                type: "button",
                variant: "ghost",
                onClick: () => setFilters({ sort: "latest" }),
              },
              "Clear",
            ),
          ),
        ),
      ),
      h(
        "div",
        { className: "ic-list-heading" },
        h("h2", null, "Discussions"),
        h(
          "span",
          { className: "ic-muted-copy" },
          feedThreads.length + " result(s)",
        ),
      ),
      renderThreadList(feedThreads, filters.query),
    );
  }

  function renderCreate() {
    const selectedDepartment = draft.department || user.department;
    const relatedOptions = threads
      .filter(
        (thread) => (thread.department === HR) === (selectedDepartment === HR),
      )
      .map((thread) => ({
        id: thread.id,
        name: thread.reference + " · " + thread.title,
      }));
    const audience =
      selectedDepartment === HR
        ? "Restricted to authorized HR and IT staff (simulated audience only)."
        : "Visible to all APSGroup users (simulated audience only).";
    return h(
      "div",
      { className: "ic-page-stack" },
      h(PageHeader, {
        eyebrow: "INTRACOM / COMPOSE",
        title: "New Thread",
        description: PAGE_DESCRIPTIONS.new,
      }),
      h(
        FormPanel,
        {
          formKey: "create",
          title: "Thread details",
          description:
            "Drafts and published records in this screen use synthetic demo data only.",
          submitLabel: "Publish thread",
          onSubmit: (event) => handleSubmit("create", event),
          onChange: handleDraftChange,
          error: formErrors.create,
        },
        h(
          FieldGrid,
          null,
          h(SelectField, {
            id: "ic-create-type",
            name: "type",
            label: "Type",
            options: TYPES,
            value: draft.type || "Topic",
          }),
          h(SelectField, {
            id: "ic-create-department",
            name: "department",
            label: "Owning workspace",
            options: DEPARTMENTS,
            value: draft.department || user.department,
          }),
          h(SelectField, {
            id: "ic-create-priority",
            name: "priority",
            label: "Priority",
            options: PRIORITIES,
            value: draft.priority || "Normal",
          }),
          h(SelectField, {
            id: "ic-create-owner",
            name: "owner",
            label: "Owner (optional)",
            options: PEOPLE,
            value: draft.owner,
            emptyLabel: "Unassigned",
          }),
          h(Field, {
            id: "ic-create-date",
            name: "targetDate",
            label: "Target date",
            type: "date",
            value: draft.targetDate,
          }),
        ),
        h(Field, {
          id: "ic-create-title",
          name: "title",
          label: "Title",
          value: draft.title,
          required: true,
        }),
        h(TextAreaField, {
          id: "ic-create-body",
          name: "body",
          label: "Description",
          value: draft.body,
          required: true,
          hint: "For issues, describe what happened, the affected team or site, the impact and the requested action.",
        }),
        h(
          FieldGrid,
          null,
          h(Field, {
            id: "ic-create-tags",
            name: "tags",
            label: "Tags",
            value: draft.tags,
            placeholder: "Comma-separated tags",
          }),
          h(Field, {
            id: "ic-create-next-action",
            name: "nextAction",
            label: "Next action",
            value: draft.nextAction,
          }),
          h(SelectField, {
            id: "ic-create-mentions",
            name: "mentions",
            label: "Mention demo participant",
            options: PEOPLE,
            value: draft.mentions,
            emptyLabel: "No mention",
          }),
          h(SelectField, {
            id: "ic-create-related",
            name: "related",
            label: "Related thread",
            options: relatedOptions,
            value: draft.related,
            emptyLabel: "No related thread",
          }),
          h(Field, {
            id: "ic-create-attachment",
            name: "attachment",
            label: "Attachment name",
            value: draft.attachment,
            hint: "Prototype only; this field does not upload a file.",
          }),
        ),
        h(
          "div",
          { className: "ic-form__actions" },
          h(Button, { onClick: () => handleAction("draft") }, "Save draft"),
        ),
        h("p", { className: "ic-audience-note", role: "status" }, audience),
        h(
          "p",
          { className: "ic-muted-copy" },
          "Formatting supported in the prototype: **bold**, *italic* and [label](https://example.com).",
        ),
        draftNote
          ? h("p", { className: "ic-success-note", role: "status" }, draftNote)
          : null,
      ),
    );
  }

  function renderDetail() {
    if (!selectedThread) {
      return h(EmptyState, {
        title: "Discussion unavailable",
        description:
          "The selected discussion may have been removed from this demo session.",
        action: h(
          Button,
          { onClick: () => handleNavigation("feed") },
          "Back to feed",
        ),
      });
    }
    const thread = selectedThread;
    const closed = thread.status === "Closed";
    const resolution = thread.resolutions.at(-1);
    const replyDraftKey = actor + ":" + thread.id;
    const replyDraft = replyDrafts[replyDraftKey] || {};
    const timelineEvents = [...thread.history].sort((left, right) =>
      left.at.localeCompare(right.at),
    );
    const duplicateOptions = threads
      .filter(
        (item) =>
          item.id !== thread.id &&
          (item.department === HR) === (thread.department === HR),
      )
      .map((item) => ({
        id: item.id,
        name: item.reference + " · " + item.title,
      }));
    const detailActions = [
      h(
        Button,
        {
          key: "follow",
          variant: "secondary",
          onClick: () => handleAction("follow"),
        },
        h(Icon, { name: "bookmark", size: 15 }),
        thread.followers.includes(actor) ? "Unfollow" : "Follow",
      ),
      h(
        Button,
        {
          key: "mute",
          variant: "secondary",
          onClick: () => handleAction("mute"),
        },
        h(Icon, { name: "volume-x", size: 15 }),
        thread.muted.includes(actor) ? "Unmute" : "Mute",
      ),
      h(
        Button,
        {
          key: "pin",
          variant: "secondary",
          onClick: () => handleAction("pin"),
        },
        h(Icon, { name: thread.pinned ? "pin-off" : "pin", size: 15 }),
        thread.pinned ? "Unpin thread" : "Pin thread",
      ),
    ];
    return h(
      "div",
      { className: "ic-page-stack" },
      h(
        "div",
        { className: "ic-detail-back" },
        h(
          Button,
          { variant: "ghost", onClick: () => handleNavigation("feed") },
          h(Icon, { name: "arrow-left", size: 16 }),
          "Back to discussion feed",
        ),
      ),
      h(PageHeader, {
        eyebrow: thread.reference + " / " + thread.department,
        title: thread.title,
        description: PAGE_DESCRIPTIONS.detail,
        actions: detailActions,
      }),
      h(
        "div",
        { className: "ic-detail-meta" },
        h(StatusBadge, { status: thread.status }),
        h(
          Badge,
          { tone: thread.priority === "High" ? "warning" : "neutral" },
          thread.priority + " priority",
        ),
        h(Badge, { tone: "neutral" }, thread.type),
        h(
          "span",
          { className: "ic-detail-meta__item" },
          h(Icon, { name: "users", size: 14 }),
          "Author: " +
            personName(thread.author) +
            " · Owner: " +
            personName(thread.owner),
        ),
        h(
          "span",
          { className: "ic-detail-meta__item" },
          h(Icon, { name: "calendar-days", size: 14 }),
          "Due: " + (thread.targetDate || "—"),
        ),
      ),
      h(
        "p",
        { className: "ic-thread-detail-summary" },
        thread.reference +
          " · " +
          thread.department +
          " · " +
          thread.type +
          " · " +
          thread.priority +
          " · " +
          thread.status,
      ),
      h(
        "div",
        {
          key: thread.id + ":" + thread.lastActivity,
          className: "ic-detail-layout",
        },
        h(
          "div",
          { className: "ic-detail-main" },
          h(
            SurfaceCard,
            { title: cardHeading("file-plus", "Thread overview") },
            h(
              "div",
              { className: "ic-thread-overview-grid" },
              h(
                "div",
                { className: "ic-thread-overview-item" },
                h("span", null, "Created"),
                h("strong", null, formatDateTime(thread.createdAt)),
              ),
              h(
                "div",
                { className: "ic-thread-overview-item" },
                h("span", null, "Last activity"),
                h("strong", null, formatDateTime(thread.lastActivity)),
              ),
              h(
                "div",
                { className: "ic-thread-overview-item" },
                h("span", null, "Assigned owner"),
                h("strong", null, personName(thread.owner)),
              ),
              h(
                "div",
                { className: "ic-thread-overview-item" },
                h("span", null, "Target date"),
                h("strong", null, thread.targetDate || "Not set"),
              ),
            ),
            thread.revisions.length
              ? h(
                  "div",
                  { className: "ic-thread-current-description" },
                  h("strong", null, "Current description"),
                  h(FormattedText, { value: thread.body }),
                )
              : null,
            thread.nextAction
              ? h(
                  "p",
                  { className: "ic-next-action ic-inline-icon" },
                  h(Icon, { name: "flag", size: 15 }),
                  "Next action: " + thread.nextAction,
                )
              : null,
            thread.status === "Waiting for Input"
              ? h(
                  "p",
                  { className: "ic-audience-note" },
                  "Waiting on " +
                    thread.waitingOn +
                    " for " +
                    thread.waitingFor +
                    " · Since " +
                    formatDate(thread.waitingSince),
                )
              : null,
            thread.attachment
              ? h(
                  "p",
                  { className: "ic-muted-copy ic-inline-icon" },
                  h(Icon, { name: "paperclip", size: 14 }),
                  "Demo attachment reference: " + thread.attachment,
                )
              : null,
            thread.mentions.length
              ? h(
                  "p",
                  { className: "ic-muted-copy ic-inline-icon" },
                  h(Icon, { name: "at-sign", size: 14 }),
                  "Mentions: " + thread.mentions.map(personName).join(", "),
                )
              : null,
            thread.related
              ? h(
                  Button,
                  {
                    variant: "ghost",
                    onClick: () => openThread(thread.related),
                  },
                  h(Icon, { name: "arrow-up-right", size: 15 }),
                  "Open related discussion",
                )
              : null,
            h(TagList, { tags: thread.tags }),
          ),
          closed && resolution
            ? h(
                SurfaceCard,
                { title: "Resolution", description: resolution.outcome },
                h(FormattedText, { value: resolution.summary }),
                h(
                  "p",
                  { className: "ic-muted-copy" },
                  "Closed by " +
                    personName(resolution.closer) +
                    " · " +
                    formatDate(resolution.at) +
                    " · Credited: " +
                    personName(resolution.credited),
                ),
                resolution.duplicate
                  ? h(
                      Button,
                      {
                        variant: "ghost",
                        onClick: () => openThread(resolution.duplicate),
                      },
                      "Open canonical discussion",
                    )
                  : null,
              )
            : null,
          h(
            SurfaceCard,
            {
              title: cardHeading("activity", "Activity timeline"),
              description:
                thread.replies.filter((reply) => !reply.hidden).length +
                " visible replies · " +
                thread.history.length +
                " recorded events",
            },
            thread.history.length
              ? h(
                  "ol",
                  {
                    className: "ic-activity-timeline",
                    "aria-label": "Thread activity timeline",
                  },
                  timelineEvents.map((event) => {
                    const reply =
                      event.kind === "Reply"
                        ? thread.replies.find(
                            (item) => item.id === event.detail,
                          )
                        : null;
                    const eventResolution =
                      event.kind === "Closed"
                        ? thread.resolutions.find(
                            (item) => item.at === event.at,
                          )
                        : null;
                    return h(
                      "li",
                      {
                        key: event.id,
                        className: "ic-timeline-item",
                        "data-kind": event.kind,
                        tabIndex: -1,
                        "data-ic-target": event.id,
                      },
                      h(
                        "span",
                        { className: "ic-timeline-item__marker" },
                        h(Icon, {
                          name: timelineIcon(event.kind),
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
                            h(
                              "strong",
                              null,
                              event.kind === "Published"
                                ? "Thread published"
                                : event.kind,
                            ),
                            h("span", null, personName(event.actor)),
                          ),
                          h(
                            "time",
                            { dateTime: event.at },
                            formatDateTime(event.at),
                          ),
                        ),
                        event.kind === "Published"
                          ? h(
                              "div",
                              { className: "ic-timeline-item__body" },
                              h(FormattedText, {
                                value: thread.revisions[0]?.body || thread.body,
                              }),
                              thread.attachment
                                ? h(
                                    "p",
                                    { className: "ic-muted-copy ic-inline-icon" },
                                    h(Icon, { name: "paperclip", size: 14 }),
                                    "Demo attachment reference: " +
                                      thread.attachment,
                                  )
                                : null,
                              thread.mentions.length
                                ? h(
                                    "p",
                                    { className: "ic-muted-copy ic-inline-icon" },
                                    h(Icon, { name: "at-sign", size: 14 }),
                                    "Mentions: " +
                                      thread.mentions.map(personName).join(", "),
                                  )
                                : null,
                              h(TagList, { tags: thread.tags }),
                            )
                          : event.kind === "Edited"
                            ? h(
                                "div",
                                { className: "ic-timeline-item__body" },
                                h(
                                  "p",
                                  null,
                                  event.detail || "Description revised.",
                                ),
                                h(
                                  "strong",
                                  { className: "ic-timeline-item__revision-label" },
                                  "Updated description",
                                ),
                                h(FormattedText, {
                                  value: descriptionAfterRevision(thread, event),
                                }),
                              )
                            : event.kind === "Reply"
                              ? reply
                              ? h(
                                  "div",
                                  {
                                    className: "ic-timeline-item__body",
                                    "data-ic-target": reply.id,
                                  },
                                  reply.hidden
                                    ? h(
                                        Badge,
                                        { tone: "warning" },
                                        "Reply hidden by demo moderator",
                                      )
                                    : h(
                                        "div",
                                        { className: "ic-reply__body" },
                                        reply.quote
                                          ? h(
                                              "blockquote",
                                              null,
                                              h(FormattedText, {
                                                value:
                                                  thread.replies.find(
                                                    (item) =>
                                                      item.id === reply.quote &&
                                                      !item.hidden,
                                                  )?.body ||
                                                  "Quoted reply unavailable.",
                                              }),
                                            )
                                          : null,
                                        h(FormattedText, { value: reply.body }),
                                        reply.attachment
                                          ? h(
                                              "p",
                                              {
                                                className:
                                                  "ic-muted-copy ic-inline-icon",
                                              },
                                              h(Icon, {
                                                name: "paperclip",
                                                size: 14,
                                              }),
                                              "Demo attachment reference: " +
                                                reply.attachment,
                                            )
                                          : null,
                                        reply.mentions.length
                                          ? h(
                                              "p",
                                              {
                                                className:
                                                  "ic-muted-copy ic-inline-icon",
                                              },
                                              h(Icon, {
                                                name: "at-sign",
                                                size: 14,
                                              }),
                                              "Mentions: " +
                                                reply.mentions
                                                  .map(personName)
                                                  .join(", "),
                                            )
                                          : null,
                                      ),
                                  reply.hidden
                                    ? null
                                    : h(
                                        "div",
                                        { className: "ic-timeline-item__actions" },
                                        h(
                                          Button,
                                          {
                                            size: "small",
                                            variant: "ghost",
                                            onClick: () => {
                                              updateReplyDraftField(
                                                thread.id,
                                                actor,
                                                "quote",
                                                reply.id,
                                              );
                                              setTargetFocus(
                                                "ic-reply-composer",
                                              );
                                            },
                                          },
                                          h(Icon, {
                                            name: "reply",
                                            size: 14,
                                          }),
                                          "Quote reply",
                                        ),
                                      ),
                                )
                              : h(
                                  "p",
                                  { className: "ic-muted-copy" },
                                  "Reply details are unavailable in this demo record.",
                                )
                            : h(
                                "div",
                                { className: "ic-timeline-item__body" },
                                eventResolution
                                  ? h(
                                      Badge,
                                      { tone: "success" },
                                      eventResolution.outcome,
                                    )
                                  : null,
                                h(
                                  "p",
                                  null,
                                  event.detail || "Discussion activity recorded.",
                                ),
                              ),
                      ),
                    );
                  }),
                )
              : h(EmptyState, {
                  title: "No activity yet",
                  description: "The first post and replies will appear here.",
                }),
          ),
          !closed
            ? h(
                "div",
                {
                  className: "ic-reply-composer",
                  tabIndex: -1,
                  "data-ic-target": "ic-reply-composer",
                },
                h(
                  FormPanel,
                  {
                    formKey: "reply",
                    title: cardHeading("message-square", "Write a reply"),
                    submitLabel: "Post reply",
                    submitIcon: "send",
                    onSubmit: (event) => handleSubmit("reply", event),
                    error: formErrors.reply,
                  },
                  h(TextAreaField, {
                    id: "ic-reply-body",
                    name: "body",
                    label: "Reply",
                    value: replyDraft.body || "",
                    onChange: (event) =>
                      updateReplyDraftField(
                        thread.id,
                        actor,
                        "body",
                        event.target.value,
                      ),
                    required: true,
                    rows: 5,
                    placeholder: "Share an update or ask a follow-up question…",
                  }),
                  h(
                    "div",
                    { className: "ic-reply-composer__toolbar" },
                    h(
                      "span",
                      { className: "ic-reply-composer__hint" },
                      "Formatting: **bold**, *italic* and [link](https://example.com).",
                    ),
                    h(
                      "span",
                      {
                        className: "ic-reply-composer__count",
                        "aria-live": "polite",
                      },
                      (replyDraft.body || "").length + " characters",
                    ),
                  ),
                  h(
                    FieldGrid,
                    null,
                    h(SelectField, {
                      id: "ic-reply-quote",
                      name: "quote",
                      label: "Quote reply",
                      options: thread.replies
                        .filter((reply) => !reply.hidden)
                        .map((reply) => ({
                          id: reply.id,
                          name: reply.body.slice(0, 72),
                        })),
                      value: replyDraft.quote || "",
                      onChange: (event) =>
                        updateReplyDraftField(
                          thread.id,
                          actor,
                          "quote",
                          event.target.value,
                        ),
                      emptyLabel: "No quote",
                    }),
                    h(SelectField, {
                      id: "ic-reply-mention",
                      name: "mentions",
                      label: "Mention demo participant",
                      options: PEOPLE,
                      value: replyDraft.mentions || "",
                      onChange: (event) =>
                        updateReplyDraftField(
                          thread.id,
                          actor,
                          "mentions",
                          event.target.value,
                        ),
                      emptyLabel: "No mention",
                    }),
                    h(Field, {
                      id: "ic-reply-attachment",
                      name: "attachment",
                      label: "Attachment reference",
                      value: replyDraft.attachment || "",
                      onChange: (event) =>
                        updateReplyDraftField(
                          thread.id,
                          actor,
                          "attachment",
                          event.target.value,
                        ),
                      hint: "Demo reference only; no file is uploaded.",
                    }),
                  ),
                ),
              )
            : h(
                "p",
                { className: "ic-audience-note" },
                "This thread is closed and read-only.",
              ),
          replyNote
            ? h(
                "p",
                { className: "ic-success-note", role: "status" },
                replyNote,
              )
            : null,
          ),
          h(
            "details",
            { className: "ic-disclosure" },
            h("summary", null, "Description revisions and resolution history"),
            h(
              SurfaceCard,
              { title: "Description revisions" },
              thread.revisions.length
                ? thread.revisions.map((revision, index) =>
                    h(
                      "p",
                      { key: index },
                      formatDate(revision.at) + " · " + revision.body,
                    ),
                  )
                : h(
                    "p",
                    { className: "ic-muted-copy" },
                    "No description revisions.",
                  ),
            ),
            h(
              SurfaceCard,
              { title: "Resolution history" },
              thread.resolutions.length
                ? thread.resolutions.map((item) =>
                    h(
                      "p",
                      { key: item.id, tabIndex: -1, "data-ic-target": item.id },
                      item.outcome + " · " + item.summary,
                    ),
                  )
                : h(
                    "p",
                    { className: "ic-muted-copy" },
                    "No resolution recorded.",
                  ),
            ),
          ),
        ),
        h(
          "aside",
          { className: "ic-detail-aside", "aria-label": "Discussion workflow" },
          closed
            ? h(
                "div",
                { className: "ic-workflow-forms" },
                h(
                  FormPanel,
                  {
                    formKey: "request-reopen",
                    title: cardHeading("rotate-ccw", "Request reopening"),
                    submitLabel: "Request reopening",
                    onSubmit: (event) =>
                      handleSubmit("request-reopen", event),
                    error: formErrors["request-reopen"],
                  },
                  h(TextAreaField, {
                    id: "ic-request-reopen-reason",
                    name: "reason",
                    label: "Reason",
                    required: true,
                  }),
                ),
                h(
                  FormPanel,
                  {
                    formKey: "reopen",
                    title: cardHeading("rotate-ccw", "Reopen discussion"),
                    submitLabel: "Reopen thread",
                    onSubmit: (event) => handleSubmit("reopen", event),
                    error: formErrors.reopen,
                  },
                  h(TextAreaField, {
                    id: "ic-reopen-reason",
                    name: "reason",
                    label: "Reopening reason",
                    required: true,
                  }),
                  h(
                    FieldGrid,
                    null,
                    h(SelectField, {
                      id: "ic-reopen-owner",
                      name: "owner",
                      label: "Owner",
                      options: PEOPLE,
                      value: thread.owner,
                      emptyLabel: "Keep current owner",
                    }),
                    h(Field, {
                      id: "ic-reopen-date",
                      name: "targetDate",
                      label: "Target date",
                      type: "date",
                      value: thread.targetDate,
                    }),
                  ),
                  h(
                    "p",
                    { className: "ic-muted-copy" },
                    "Reopening restores the active discussion and preserves previous resolution history.",
                  ),
                ),
              )
            : h(
                "div",
                { className: "ic-workflow-forms" },
                h(
                  FormPanel,
                  {
                    formKey: "update",
                    title: "Update progress",
                    submitLabel: "Save progress",
                    onSubmit: (event) => handleSubmit("update", event),
                    error: formErrors.update,
                  },
                  h(
                    FieldGrid,
                    null,
                    h(SelectField, {
                      id: "ic-update-status",
                      name: "status",
                      label: "Status",
                      options: STATUSES.slice(0, 3),
                      value: thread.status,
                    }),
                    h(SelectField, {
                      id: "ic-update-priority",
                      name: "priority",
                      label: "Priority",
                      options: PRIORITIES,
                      value: thread.priority,
                    }),
                    h(SelectField, {
                      id: "ic-update-owner",
                      name: "owner",
                      label: "Owner",
                      options: PEOPLE,
                      value: thread.owner,
                      emptyLabel: "Unassigned",
                    }),
                    h(Field, {
                      id: "ic-update-date",
                      name: "targetDate",
                      label: "Target date",
                      type: "date",
                      value: thread.targetDate,
                    }),
                    h(Field, {
                      id: "ic-update-next",
                      name: "nextAction",
                      label: "Next action",
                      value: thread.nextAction,
                    }),
                    h(Field, {
                      id: "ic-update-waiting-on",
                      name: "waitingOn",
                      label: "Waiting on",
                      value: thread.waitingOn,
                    }),
                    h(Field, {
                      id: "ic-update-waiting-for",
                      name: "waitingFor",
                      label: "Input needed",
                      value: thread.waitingFor,
                    }),
                  ),
                ),
                h(
                  FormPanel,
                  {
                    formKey: "transfer",
                    title: "Transfer discussion",
                    submitLabel: "Transfer thread",
                    onSubmit: (event) => handleSubmit("transfer", event),
                    error: formErrors.transfer,
                  },
                  h(
                    FieldGrid,
                    null,
                    h(SelectField, {
                      id: "ic-transfer-department",
                      name: "department",
                      label: "Destination workspace",
                      options: DEPARTMENTS.filter(
                        (item) => (item === HR) === (thread.department === HR),
                      ),
                      value: transferDepartment || thread.department,
                      onChange: (event) =>
                        setTransferDepartment(event.target.value),
                    }),
                    h(SelectField, {
                      id: "ic-transfer-owner",
                      name: "owner",
                      label: "Destination owner",
                      options: PEOPLE.filter(
                        (person) =>
                          person.department ===
                          (transferDepartment || thread.department),
                      ),
                      value: "",
                      emptyLabel: "Destination triage queue",
                    }),
                  ),
                ),
                h(
                  FormPanel,
                  {
                    formKey: "request-close",
                    title: "Request closure",
                    submitLabel: "Request closure",
                    onSubmit: (event) => handleSubmit("request-close", event),
                    error: formErrors["request-close"],
                  },
                  h(SelectField, {
                    id: "ic-request-close-outcome",
                    name: "outcome",
                    label: "Proposed outcome",
                    options: OUTCOMES,
                    emptyLabel: "Choose outcome",
                  }),
                  h(TextAreaField, {
                    id: "ic-request-close-summary",
                    name: "summary",
                    label: "Proposed resolution",
                    required: true,
                  }),
                ),
                h(
                  FormPanel,
                  {
                    formKey: "close",
                    title: "Close discussion",
                    submitLabel: "Close thread",
                    onSubmit: (event) => handleSubmit("close", event),
                    error: formErrors.close,
                  },
                  h(SelectField, {
                    id: "ic-close-outcome",
                    name: "outcome",
                    label: "Closing outcome",
                    options: OUTCOMES,
                    emptyLabel: "Choose outcome",
                  }),
                  h(TextAreaField, {
                    id: "ic-close-summary",
                    name: "summary",
                    label: "Resolution summary",
                    required: true,
                  }),
                  h(SelectField, {
                    id: "ic-close-duplicate",
                    name: "duplicate",
                    label: "Canonical duplicate",
                    options: duplicateOptions,
                    emptyLabel: "Not applicable",
                  }),
                  h(SelectField, {
                    id: "ic-close-credited",
                    name: "credited",
                    label: "Credited employee",
                    options: PEOPLE,
                    value: thread.owner,
                    emptyLabel: "Choose employee",
                  }),
                  h(Field, {
                    id: "ic-close-override",
                    name: "overrideReason",
                    label: "Attribution override reason",
                  }),
                ),
                h(
                  FormPanel,
                  {
                    formKey: "edit",
                    title: "Edit description",
                    submitLabel: "Save revision",
                    onSubmit: (event) => handleSubmit("edit", event),
                    error: formErrors.edit,
                  },
                  h(TextAreaField, {
                    id: "ic-edit-body",
                    name: "body",
                    label: "Edit description",
                    value: thread.body,
                    required: true,
                  }),
                ),
                thread.replies.some((reply) => !reply.hidden)
                  ? h(
                      FormPanel,
                      {
                        formKey: "hide-reply",
                        title: "Moderate a reply",
                        submitLabel: "Hide reply",
                        onSubmit: (event) => handleSubmit("hide-reply", event),
                        error: formErrors["hide-reply"],
                      },
                      h(SelectField, {
                        id: "ic-hide-reply-id",
                        name: "reply",
                        label: "Reply to moderate",
                        options: thread.replies
                          .filter((reply) => !reply.hidden)
                          .map((reply) => ({
                            id: reply.id,
                            name: reply.body.slice(0, 72),
                          })),
                        emptyLabel: "Choose reply",
                      }),
                      h(TextAreaField, {
                        id: "ic-hide-reply-reason",
                        name: "reason",
                        label: "Moderation reason",
                        required: true,
                      }),
                    )
                  : null,
              ),
          closed
            ? h(
                FormPanel,
                {
                  formKey: "reopen",
                  title: "Reopen discussion",
                  submitLabel: "Reopen thread",
                  onSubmit: (event) => handleSubmit("reopen", event),
                  error: formErrors.reopen,
                },
                h(TextAreaField, {
                  id: "ic-reopen-reason",
                  name: "reason",
                  label: "Reopening reason",
                  required: true,
                }),
                h(SelectField, {
                  id: "ic-reopen-owner",
                  name: "owner",
                  label: "Owner",
                  options: PEOPLE,
                  value: thread.owner,
                  emptyLabel: "Unassigned",
                }),
                h(Field, {
                  id: "ic-reopen-date",
                  name: "targetDate",
                  label: "Target date",
                  type: "date",
                  value: thread.targetDate,
                }),
              )
            : null,
        ),
      ),
    );
  }

  function renderToolbox() {
    const model = live ? captureToolbox(threads) : initial.snapshot;
    const queues = toolboxQueues(model, toolboxFilter);
    const visible = queues[queue] || [];
    const queueCounts = STATUSES.map((status) => ({
      status,
      count: queues[status].length,
    }));
    const allRows = Object.values(queues).flat();
    const highPriority = allRows.filter(
      (thread) => thread.status !== "Closed" && thread.priority === "High",
    ).length;
    const due = allRows.filter(
      (thread) =>
        thread.status !== "Closed" &&
        thread.targetDate &&
        thread.targetDate <= dateInManila(model.asOf),
    ).length;
    const unassigned = allRows.filter(
      (thread) => thread.status !== "Closed" && !thread.owner,
    ).length;
    return h(
      "div",
      {
        className: ["ic-page-stack", meeting ? "ic-meeting-mode" : ""]
          .filter(Boolean)
          .join(" "),
      },
      h(PageHeader, {
        eyebrow: "INTRACOM / DAILY BRIEFING",
        title: "Daily Toolbox",
        description:
          "Status as of " +
          new Date(model.asOf).toLocaleString("en-PH", {
            timeZone: "Asia/Manila",
          }) +
          " PHT · " +
          (toolboxFilter.department || "All Group Workspaces"),
        actions: h(
          Button,
          { variant: "secondary", onClick: () => handleAction("meeting") },
          meeting ? "Exit meeting view" : "Meeting view",
        ),
      }),
      h(
        "div",
        { className: "ic-toolbar-row" },
        h(
          Badge,
          { tone: live ? "success" : "info" },
          live ? "Live view" : "Entry snapshot",
        ),
        h(
          Button,
          { variant: "ghost", onClick: () => handleAction("live") },
          live ? "Show snapshot" : "Show live",
        ),
      ),
      h(
        FormPanel,
        {
          formKey: "toolbox",
          title: "Briefing scope",
          submitLabel: "Apply scope",
          onSubmit: (event) => handleSubmit("toolbox", event),
          error: formErrors.toolbox,
        },
        h(
          FieldGrid,
          null,
          h(SelectField, {
            id: "ic-toolbox-department",
            name: "department",
            label: "Workspace",
            options: DEPARTMENTS.filter((item) => item !== HR),
            value: toolboxFilter.department,
            emptyLabel: "All Group Workspaces",
          }),
          h(SelectField, {
            id: "ic-toolbox-owner",
            name: "owner",
            label: "Owner",
            options: PEOPLE.filter((person) => person.department !== HR),
            value: toolboxFilter.owner,
            emptyLabel: "All owners",
          }),
        ),
      ),
      h(
        "div",
        { className: "ic-metric-row ic-metric-row--four" },
        queueCounts.map((item) =>
          h(MetricCard, {
            key: item.status,
            label: item.status,
            value: item.count,
            tone:
              item.status === "Closed"
                ? "success"
                : item.status === "Waiting for Input"
                  ? "warning"
                  : "neutral",
            onClick: () => handleAction("queue", item.status),
          }),
        ),
      ),
      h(
        "div",
        { className: "ic-briefing-highlights" },
        h(Badge, { tone: "warning" }, "High priority · " + highPriority),
        h(
          Badge,
          { tone: due ? "warning" : "neutral" },
          "Due / overdue · " + due,
        ),
        h(
          Badge,
          { tone: unassigned ? "info" : "neutral" },
          "Unassigned · " + unassigned,
        ),
        h(
          Badge,
          { tone: "warning" },
          "Waiting · " + queues["Waiting for Input"].length,
        ),
      ),
      h(
        "div",
        { className: "ic-list-heading" },
        h("h2", null, queue),
        h("span", { className: "ic-muted-copy" }, visible.length + " item(s)"),
      ),
      renderThreadList(visible, "", model.asOf),
    );
  }

  function renderDepartments() {
    const groups = departmentGroups(
      findThreads(threads, { department: departmentSelection }),
    );
    const sections = [
      ["Pinned threads", groups.pinned],
      ["Active threads", groups.active],
      ["Closed threads", groups.closed],
    ];
    return h(
      "div",
      { className: "ic-page-stack" },
      h(PageHeader, {
        eyebrow: "INTRACOM / WORKSPACES",
        title: "Department Workspaces",
        description: PAGE_DESCRIPTIONS.departments,
      }),
      h(
        "div",
        { className: "ic-department-grid" },
        DEPARTMENTS.map((department) => {
          const count = threads.filter(
            (thread) => thread.department === department,
          ).length;
          return h(
            Button,
            {
              key: department,
              variant:
                departmentSelection === department ? "primary" : "secondary",
              className: "ic-department-tile",
              "aria-label": department + " · " + count,
              onClick: () =>
                setDepartmentSelection(
                  departmentSelection === department ? "" : department,
                ),
            },
            h("span", null, department),
            h(Badge, { tone: "neutral" }, String(count)),
          );
        }),
      ),
      departmentSelection
        ? h(
            "div",
            { className: "ic-page-stack" },
            h(
              "div",
              { className: "ic-list-heading" },
              h("h2", null, departmentSelection),
              h(
                Button,
                {
                  variant: "primary",
                  onClick: () =>
                    handleAction("department-new", departmentSelection),
                },
                "New thread",
              ),
            ),
            sections.map(([label, items]) =>
              h(
                SurfaceCard,
                {
                  key: label,
                  title: label + " · " + items.length,
                  description: items.length + " discussion(s)",
                },
                renderThreadList(items, ""),
              ),
            ),
          )
        : h(EmptyState, {
            title: "Choose a department",
            description:
              "Select a workspace above to browse its pinned, active and closed discussions.",
          }),
    );
  }

  function renderNotifications() {
    return h(
      "div",
      { className: "ic-page-stack" },
      h(PageHeader, {
        eyebrow: "INTRACOM / INBOX",
        title: "Notifications",
        description:
          "Review activity for the selected synthetic demo participant.",
        actions: h(
          Button,
          { variant: "secondary", onClick: () => handleAction("read-all") },
          "Mark all read",
        ),
      }),
      inbox.length
        ? h(
            "div",
            { className: "ic-notification-list" },
            inbox.map((notification) =>
              h(
                "article",
                { key: notification.id, className: "ic-notification" },
                h(
                  "div",
                  null,
                  h(
                    Button,
                    {
                      variant: "ghost",
                      className: "ic-notification__title",
                      onClick: () =>
                        handleAction("notice", String(notification.id)),
                    },
                    notification.text,
                  ),
                  h(
                    "p",
                    { className: "ic-muted-copy" },
                    notification.read ? "Read" : "Unread",
                  ),
                ),
              ),
            ),
          )
        : h(EmptyState, {
            title: "You're all caught up",
            description:
              "New mentions, assignments and discussion activity will appear here in the demo.",
          }),
      h(
        FormPanel,
        {
          formKey: "preferences",
          title: "Notification preferences",
          description: "These preferences affect synthetic demo events only.",
          submitLabel: "Save preferences",
          onSubmit: (event) => handleSubmit("preferences", event),
          error: formErrors.preferences,
        },
        h(
          "label",
          { className: "ic-check-field" },
          h("input", {
            type: "checkbox",
            name: "mute",
            defaultChecked: Boolean(preferences[actor]?.mute),
          }),
          h("span", null, "Mute routine updates"),
        ),
        h(
          "label",
          { className: "ic-check-field" },
          h("input", {
            type: "checkbox",
            name: "digest",
            defaultChecked: Boolean(preferences[actor]?.digest),
          }),
          h("span", null, "Daily digest preference (demo only)"),
        ),
      ),
    );
  }

  function renderReports() {
    const limit = showAllReports ? reportRows.length : 10;
    const weekly = weeklyActivity(threads, reportFilters);
    const cutoff = recognitionRows[2];
    const shortlisted = recognitionRows.filter(
      (row, index) =>
        index < 3 ||
        (cutoff &&
          row.points === cutoff.points &&
          row.closures === cutoff.closures &&
          row.total === cutoff.total),
    );
    const renderRanking = (rows, metric) =>
      h(DataTable, {
        columns: [
          { key: "name", label: "Employee" },
          {
            key: metric,
            label:
              metric === "total"
                ? "Participation"
                : metric === "threads"
                  ? "Threads"
                  : "Replies",
          },
        ],
        rows: rows,
      });
    return h(
      "div",
      { className: "ic-page-stack" },
      h(PageHeader, {
        eyebrow: "INTRACOM / INSIGHTS",
        title: "Management Reports",
        description:
          "Participation volume · synthetic group-visible activity only. HR activity is excluded.",
      }),
      h(SectionNav, {
        items: [
          { id: "Participation", label: "Participation" },
          { id: "Monthly Top 3", label: "Monthly Top 3" },
        ],
        activeId: reportTab,
        onSelect: (value) => handleAction("report-tab", value),
        label: "Management report views",
      }),
      reportTab === "Monthly Top 3"
        ? h(
            "div",
            { className: "ic-page-stack" },
            h(
              FormPanel,
              {
                formKey: "month",
                title: "Recognition month",
                submitLabel: "Apply month",
                onSubmit: (event) => handleSubmit("month", event),
                error: formErrors.month,
              },
              h(Field, {
                id: "ic-report-month",
                name: "month",
                label: "Month",
                type: "month",
                value: month,
                required: true,
              }),
            ),
            h(
              "p",
              { className: "ic-muted-copy" },
              month +
                (month === dateInManila().slice(0, 7)
                  ? " · Preliminary"
                  : " · Demo historical result"),
            ),
            shortlisted.length
              ? shortlisted.map((row) =>
                  h(
                    SurfaceCard,
                    {
                      key: row.id,
                      title: row.name + " · " + row.points + " points",
                      description: row.department,
                    },
                    h(
                      "p",
                      null,
                      row.threads +
                        " threads · " +
                        row.replies +
                        " replies · " +
                        row.closures +
                        " qualifying closures" +
                        (row.tied ? " · Tie" : ""),
                    ),
                    h(
                      "div",
                      { className: "ic-inline-actions" },
                      row.evidence.map((id) =>
                        h(
                          Button,
                          {
                            key: id,
                            variant: "ghost",
                            onClick: () => openThread(id),
                          },
                          threads.find((thread) => thread.id === id)
                            ?.reference || id,
                        ),
                      ),
                    ),
                  ),
                )
              : h(EmptyState, {
                  title: "No qualifying contributors",
                  description:
                    "No participant currently meets the prototype recognition criteria.",
                }),
          )
        : h(
            "div",
            { className: "ic-page-stack" },
            h(
              "div",
              { className: "ic-range-actions" },
              [7, 30, 90].map((days) =>
                h(
                  Button,
                  {
                    key: days,
                    variant: "secondary",
                    onClick: () => handleAction("range", days),
                  },
                  days + " days",
                ),
              ),
            ),
            h(
              FormPanel,
              {
                formKey: "report",
                title: "Report filters",
                submitLabel: "Apply filters",
                onSubmit: (event) => handleSubmit("report", event),
                error: formErrors.report,
              },
              h(
                FieldGrid,
                null,
                h(Field, {
                  id: "ic-report-start",
                  name: "start",
                  label: "Start",
                  type: "date",
                  value: reportFilters.start,
                }),
                h(Field, {
                  id: "ic-report-end",
                  name: "end",
                  label: "End",
                  type: "date",
                  value: reportFilters.end,
                }),
                h(SelectField, {
                  id: "ic-report-department",
                  name: "department",
                  label: "Workspace",
                  options: DEPARTMENTS.filter((item) => item !== HR),
                  value: reportFilters.department,
                  emptyLabel: "All Group Workspaces",
                }),
                h(SelectField, {
                  id: "ic-report-company",
                  name: "company",
                  label: "Company",
                  options: [...new Set(PEOPLE.map((person) => person.company))],
                  value: reportFilters.company,
                  emptyLabel: "All companies",
                }),
                h(SelectField, {
                  id: "ic-report-office",
                  name: "office",
                  label: "Office",
                  options: [...new Set(PEOPLE.map((person) => person.office))],
                  value: reportFilters.office,
                  emptyLabel: "All offices",
                }),
              ),
            ),
            h(
              "p",
              { className: "ic-muted-copy" },
              reportRows.length +
                " distinct contributors · " +
                reportFilters.start +
                " to " +
                reportFilters.end +
                " · Refreshed " +
                new Date().toLocaleString("en-PH", {
                  timeZone: "Asia/Manila",
                }) +
                " PHT",
            ),
            h(
              SurfaceCard,
              { title: "Weekly activity" },
              h(DataTable, {
                columns: [
                  { key: "week", label: "Week starting" },
                  { key: "threads", label: "Threads" },
                  { key: "replies", label: "Replies" },
                  {
                    key: "total",
                    label: "Total",
                    render: (row) => row.threads + row.replies,
                  },
                ],
                rows: weekly,
              }),
            ),
            h(
              "div",
              { className: "ic-list-heading" },
              h("h2", null, "Participation rankings"),
              h(
                Button,
                { variant: "ghost", onClick: () => handleAction("report-all") },
                showAllReports ? "Show top 10" : "View all",
              ),
            ),
            h(
              SurfaceCard,
              { title: "Most Active Users" },
              renderRanking(reportRows.slice(0, limit), "total"),
            ),
            h(
              SurfaceCard,
              { title: "Most Thread Creators" },
              renderRanking(
                [...reportRows]
                  .sort(
                    (a, b) =>
                      b.threads - a.threads ||
                      a.name.localeCompare(b.name) ||
                      a.id.localeCompare(b.id),
                  )
                  .slice(0, limit),
                "threads",
              ),
            ),
            h(
              SurfaceCard,
              { title: "Most Replies" },
              renderRanking(
                [...reportRows]
                  .sort(
                    (a, b) =>
                      b.replies - a.replies ||
                      a.name.localeCompare(b.name) ||
                      a.id.localeCompare(b.id),
                  )
                  .slice(0, limit),
                "replies",
              ),
            ),
            h(
              SurfaceCard,
              { title: "Participation by Department" },
              DEPARTMENTS.filter(
                (department) =>
                  department !== HR &&
                  (!reportFilters.department ||
                    department === reportFilters.department),
              ).map((department) => {
                const rows = participation(threads, {
                  ...reportFilters,
                  department,
                });
                return h(
                  "p",
                  { key: department },
                  department +
                    " · " +
                    rows.reduce((sum, row) => sum + row.total, 0) +
                    " contributions · " +
                    rows.length +
                    " contributors",
                );
              }),
            ),
          ),
    );
  }

  function renderAdmin() {
    return h(
      "div",
      { className: "ic-page-stack" },
      h(PageHeader, {
        eyebrow: "INTRACOM / CONFIGURATION",
        title: "Administration",
        description:
          "Read-only synthetic directory and workspace preview. No CRM role or membership changes are made here.",
      }),
      h(
        SurfaceCard,
        {
          title: "Demo directory",
          description: "Fictional participants used by the frontend prototype.",
        },
        h(
          "div",
          { className: "ic-directory-grid" },
          PEOPLE.map((person) =>
            h(
              "article",
              { key: person.id, className: "ic-directory-person" },
              h(
                "span",
                { className: "ic-avatar" },
                person.name
                  .split(" ")
                  .map((part) => part[0])
                  .slice(0, 2)
                  .join(""),
              ),
              h(
                "div",
                null,
                h("strong", null, person.name),
                h("p", { className: "ic-muted-copy" }, person.department),
                h(
                  "p",
                  { className: "ic-muted-copy" },
                  person.company + " · " + person.office,
                ),
              ),
            ),
          ),
        ),
      ),
      h(
        SurfaceCard,
        { title: "Workspace audiences" },
        DEPARTMENTS.map((department) =>
          h(
            "div",
            { key: department, className: "ic-workspace-audience" },
            h("strong", null, department),
            h(
              Badge,
              { tone: department === HR ? "warning" : "success" },
              department === HR ? "Restricted HR · prototype" : "Group",
            ),
          ),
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
    if (page === "notifications") return renderNotifications();
    if (page === "reports") return renderReports();
    return renderAdmin();
  }

  return h(
    "section",
    {
      className: "intracom ic-portal",
      "aria-label": "INTRACOM Portal",
      "data-ic-renderer": "react",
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
        PAGE_ITEMS.map((item) =>
          h(
            Button,
            {
              key: item.id,
              variant: page === item.id ? "secondary" : "ghost",
              className: [
                "ic-portal__nav-item",
                page === item.id ? "is-active" : "",
              ]
                .filter(Boolean)
                .join(" "),
              "aria-current": page === item.id ? "page" : undefined,
              onClick: () => handleNavigation(item.id),
            },
            h(
              "span",
              { className: "ic-portal__nav-icon", "aria-hidden": "true" },
              h(Icon, { name: item.icon, size: 18 }),
            ),
            h("span", { className: "ic-portal__nav-label" }, item.label),
            item.id === "notifications" && unreadCount
              ? h(
                  "span",
                  { className: "ic-portal__nav-count" },
                  String(unreadCount),
                )
              : null,
          ),
        ),
      ),
      h(
        "div",
        { className: "ic-portal__sidebar-footer" },
        h("label", { htmlFor: "ic-demo-participant" }, "Demo participant"),
        h(
          "select",
          {
            id: "ic-demo-participant",
            value: actor,
            onChange: handleParticipantChange,
          },
          PEOPLE.map((person) =>
            h("option", { key: person.id, value: person.id }, person.name),
          ),
        ),
        h(Badge, { tone: "warning" }, "Synthetic data only"),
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
          h("span", null, "Workspace"),
          h(Icon, { name: "chevron-right", size: 14 }),
          h("strong", null, currentPage.label),
        ),
        h(
          "div",
          { className: "ic-portal__topbar-actions" },
          h("span", { className: "ic-portal__actor" }, user.name),
          h(
            Button,
            {
              variant: "primary",
              size: "small",
              onClick: () => handleNavigation("new"),
            },
            h(Icon, { name: "plus", size: 15 }),
            "New thread",
          ),
        ),
      ),
      h(
        "div",
        { className: "ic-portal__notice" },
        "Frontend prototype · Synthetic demo records only. No CRM backend writes, real employee data or file uploads are performed.",
      ),
      h(
        "main",
        { className: "ic-portal__content", id: "ic-main-content" },
        renderPage(),
      ),
      h(
        "footer",
        { className: "ic-portal__footer" },
        "INTRACOM Portal · Discuss issues. Assign actions. Track resolutions.",
      ),
    ),
  );
}
