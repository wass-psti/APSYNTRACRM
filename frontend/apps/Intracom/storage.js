// Synthetic prototype persistence only. Never use for production discussions or credentials.
import {
  DEPARTMENTS,
  OUTCOMES,
  PEOPLE,
  PRIORITIES,
  STATUSES,
  TYPES,
} from "./domain.js";

const personIds = new Set(PEOPLE.map((person) => person.id));

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function stringValue(value, fallback = "") {
  return typeof value === "string" ? value : fallback;
}

function stringList(value) {
  return Array.isArray(value)
    ? value.filter((item) => typeof item === "string")
    : [];
}

function personList(value) {
  return stringList(value).filter((id) => personIds.has(id));
}

function validTimestamp(value) {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

function validDay(value) {
  return (
    value === "" ||
    (typeof value === "string" &&
      /^\\d{4}-\\d{2}-\\d{2}$/.test(value) &&
      Number.isFinite(Date.parse(value + "T00:00:00Z")))
  );
}

function normalizeRevision(value, author, fallbackAt) {
  if (!isRecord(value) || typeof value.body !== "string") return null;
  return {
    ...value,
    actor: personIds.has(value.actor) ? value.actor : author,
    at: validTimestamp(value.at) ? value.at : fallbackAt,
  };
}

function normalizeReply(value, author, department, fallbackAt) {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    typeof value.body !== "string"
  ) {
    return null;
  }

  return {
    ...value,
    author: personIds.has(value.author) ? value.author : author,
    quote: stringValue(value.quote),
    at: validTimestamp(value.at) ? value.at : fallbackAt,
    hidden: value.hidden === true,
    attachment: stringValue(value.attachment),
    mentions: personList(value.mentions),
    publicationDepartment: DEPARTMENTS.includes(value.publicationDepartment)
      ? value.publicationDepartment
      : department,
  };
}

function normalizeHistoryEvent(value, author, fallbackAt, threadId, index) {
  if (!isRecord(value)) return null;
  return {
    ...value,
    id:
      typeof value.id === "string" && value.id
        ? value.id
        : threadId + ":legacy:" + (index + 1),
    kind: stringValue(value.kind, "Updated"),
    actor: personIds.has(value.actor) ? value.actor : author,
    at: validTimestamp(value.at) ? value.at : fallbackAt,
    detail: stringValue(value.detail),
  };
}

function normalizeResolution(value, author, fallbackAt, threadId, index) {
  if (!isRecord(value)) return null;
  return {
    ...value,
    id:
      typeof value.id === "string" && value.id
        ? value.id
        : threadId + ":resolution:" + (index + 1),
    outcome: OUTCOMES.includes(value.outcome)
      ? value.outcome
      : "Discussion Completed",
    summary: stringValue(value.summary),
    duplicate: stringValue(value.duplicate),
    credited: personIds.has(value.credited) ? value.credited : "",
    overrideReason: stringValue(value.overrideReason),
    closer: personIds.has(value.closer) ? value.closer : author,
    at: validTimestamp(value.at) ? value.at : fallbackAt,
  };
}

function normalizeThread(value, fallbackAt) {
  if (!isRecord(value)) return null;

  const department = DEPARTMENTS.includes(value.department)
    ? value.department
    : null;
  const author = personIds.has(value.author) ? value.author : null;
  if (
    typeof value.id !== "string" ||
    !value.id ||
    typeof value.reference !== "string" ||
    !value.reference ||
    !department ||
    !TYPES.includes(value.type) ||
    !author ||
    typeof value.title !== "string" ||
    !value.title.trim() ||
    typeof value.body !== "string" ||
    !value.body.trim()
  ) {
    return null;
  }

  const createdAt = validTimestamp(value.createdAt)
    ? value.createdAt
    : fallbackAt;
  const lastActivity = validTimestamp(value.lastActivity)
    ? value.lastActivity
    : createdAt;
  const owner = personIds.has(value.owner) ? value.owner : "";

  return {
    ...value,
    publicationDepartment: DEPARTMENTS.includes(value.publicationDepartment)
      ? value.publicationDepartment
      : department,
    priority: PRIORITIES.includes(value.priority) ? value.priority : "Normal",
    tags: stringList(value.tags),
    related: stringValue(value.related),
    attachment: stringValue(value.attachment),
    mentions: personList(value.mentions),
    revisions: Array.isArray(value.revisions)
      ? value.revisions
          .map((revision) => normalizeRevision(revision, author, lastActivity))
          .filter(Boolean)
      : [],
    status: STATUSES.includes(value.status) ? value.status : "Open",
    author,
    owner,
    targetDate: validDay(value.targetDate) ? value.targetDate : "",
    nextAction: stringValue(value.nextAction),
    waitingOn: stringValue(value.waitingOn),
    waitingFor: stringValue(value.waitingFor),
    waitingSince: validTimestamp(value.waitingSince) ? value.waitingSince : "",
    createdAt,
    lastActivity,
    replies: Array.isArray(value.replies)
      ? value.replies
          .map((reply) =>
            normalizeReply(reply, author, department, lastActivity),
          )
          .filter(Boolean)
      : [],
    history: Array.isArray(value.history)
      ? value.history
          .map((event, index) =>
            normalizeHistoryEvent(
              event,
              author,
              lastActivity,
              value.id,
              index,
            ),
          )
          .filter(Boolean)
      : [],
    resolutions: Array.isArray(value.resolutions)
      ? value.resolutions
          .map((resolution, index) =>
            normalizeResolution(
              resolution,
              author,
              lastActivity,
              value.id,
              index,
            ),
          )
          .filter(Boolean)
      : [],
    followers: personList(value.followers).length
      ? personList(value.followers)
      : [...new Set([author, owner].filter(Boolean))],
    muted: personList(value.muted),
    readBy: personList(value.readBy),
    pinned: value.pinned === true,
  };
}

export function normalizeDemoState(value, now = new Date()) {
  if (
    !isRecord(value) ||
    value.version !== 1 ||
    !Array.isArray(value.threads) ||
    !Array.isArray(value.notifications)
  ) {
    return null;
  }

  const fallbackAt = now.toISOString();
  const threads = value.threads
    .map((thread) => normalizeThread(thread, fallbackAt))
    .filter(Boolean);

  // A wholly malformed thread collection should use the known-good fixtures.
  // Mixed collections retain every valid thread and leave the stored source untouched.
  if (value.threads.length > 0 && threads.length === 0) return null;

  const notifications = value.notifications
    .filter(
      (notification) =>
        isRecord(notification) &&
        personIds.has(notification.recipient) &&
        typeof notification.thread === "string" &&
        typeof notification.text === "string",
    )
    .map((notification, index) => ({
      ...notification,
      id: notification.id ?? index + 1,
      target: stringValue(notification.target),
      read: notification.read === true,
    }));

  const highestThreadId = threads.reduce((highest, thread) => {
    const numericId = Number.parseInt(thread.id, 10);
    return Number.isSafeInteger(numericId)
      ? Math.max(highest, numericId)
      : highest;
  }, 0);
  const storedNextId =
    Number.isSafeInteger(value.nextId) && value.nextId >= 7
      ? value.nextId
      : 7;

  return {
    ...value,
    version: 1,
    threads,
    notifications,
    nextId: Math.max(storedNextId, highestThreadId + 1, 7),
    drafts: isRecord(value.drafts) ? value.drafts : {},
    preferences: isRecord(value.preferences) ? value.preferences : {},
  };
}

export function createDemoStorage(storage, accountId) {
  const key = accountId ? "intracom-demo:v1:" + accountId : "";
  return {
    load() {
      if (!key) return null;
      try {
        const value = JSON.parse(storage.getItem(key));
        return normalizeDemoState(value);
      } catch {
        return null;
      }
    },
    save(state) {
      if (!key) return false;
      try {
        storage.setItem(key, JSON.stringify({ ...state, version: 1 }));
        return true;
      } catch {
        return false;
      }
    },
  };
}
