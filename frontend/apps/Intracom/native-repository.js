// Native RPC adapter. The signed backend contract is installed in production.
// The React host remains in demo mode until the separate activation gate opens.
import {
  WORK_MANAGEMENT_WORKSPACE_ID,
  isWorkspaceId,
} from "../../workspace-identity.js";

const actions = new Set([
  "create",
  "edit",
  "rename",
  "delete",
  "delete-batch",
  "reply",
  "attach",
  "hide-reply",
  "update",
  "transfer",
  "request-close",
  "close",
  "request-reopen",
  "reopen",
  "pin",
  "follow",
  "unfollow",
  "mark-read",
  "mark-unread",
]);
const personalActions = new Set([
  "follow",
  "unfollow",
  "mark-read",
  "mark-unread",
]);
const toolboxStatuses = new Set([
  "Open",
  "In Progress",
  "Waiting for Input",
  "Closed",
]);
const toolboxPriorities = new Set(["Low", "Normal", "High"]);
const toolboxTypes = new Set(["Topic", "Issue", "Request", "Decision"]);
const validDate = (value) =>
  typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
const validTimestamp = (value) =>
  typeof value === "string" && Number.isFinite(Date.parse(value));
const validNullable = (value, validator) => value === null || validator(value);
const object = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);
function requireValue(condition, message) {
  if (!condition) throw new Error(message);
}
const validFileName = (value) =>
  typeof value === "string" &&
  value.length > 0 &&
  value.length <= 250 &&
  value !== "." &&
  value !== ".." &&
  !/[\u0000-\u001f\u007f/\\]/.test(value);
const validContentType = (value) =>
  typeof value === "string" &&
  value === value.toLowerCase() &&
  /^[a-z0-9.+_-]+\/[a-z0-9.+_-]+$/.test(value);
function validAttachment(item, threadId, workspaceId) {
  return (
    object(item) &&
    isWorkspaceId(item.id) &&
    isWorkspaceId(item.uploaderId) &&
    object(item.uploader) &&
    item.uploader.id === item.uploaderId &&
    validFileName(item.fileName) &&
    validContentType(item.contentType) &&
    Number.isSafeInteger(item.sizeBytes) &&
    item.sizeBytes >= 0 &&
    item.sizeBytes <= 20 * 1024 * 1024 &&
    /^[0-9a-f]{64}$/.test(item.sha256 || "") &&
    item.objectPath ===
      [workspaceId, threadId, item.uploaderId, item.id].join("/") &&
    typeof item.createdAt === "string" &&
    Number.isFinite(Date.parse(item.createdAt))
  );
}
function validAttachmentRecord(record, threadId, userId, workspaceId) {
  return (
    isWorkspaceId(record.attachmentId) &&
    validFileName(record.fileName) &&
    validContentType(record.contentType) &&
    Number.isSafeInteger(record.sizeBytes) &&
    record.sizeBytes >= 0 &&
    record.sizeBytes <= 20 * 1024 * 1024 &&
    /^[0-9a-f]{64}$/.test(record.sha256 || "") &&
    record.objectPath ===
      [workspaceId, threadId, userId, record.attachmentId].join("/")
  );
}

export function createIntracomRepository({ auth, api, workspaceId } = {}) {
  const userId = auth?.userId;
  requireValue(
    auth?.isSignedIn &&
      isWorkspaceId(userId) &&
      workspaceId === WORK_MANAGEMENT_WORKSPACE_ID &&
      typeof api?.rpc === "function",
    "INTRACOM requires the existing signed Work Management session.",
  );
  function checkSession() {
    requireValue(
      auth.isSignedIn && auth.userId === userId,
      "INTRACOM session changed.",
    );
  }
  async function request(name, args, contract) {
    checkSession();
    const value = await api.rpc(name, { p_workspace_id: workspaceId, ...args });
    checkSession();
    requireValue(
      object(value) &&
        value.contract === contract &&
        value.workspaceId === workspaceId,
      "INTRACOM server returned an unexpected contract.",
    );
    return value;
  }
  return {
    async loadDirectory() {
      const value = await request(
        "intracom_directory_v1",
        {},
        "intracom-directory-v1",
      );
      requireValue(
        value.actor?.id === userId &&
          Array.isArray(value.departments) &&
          Array.isArray(value.people) &&
          typeof value.officeAvailable === "boolean",
        "Invalid INTRACOM directory response.",
      );
      return value;
    },
    async listThreads(filter = {}, { limit = 50, cursor = null } = {}) {
      requireValue(
        object(filter) &&
          Number.isInteger(limit) &&
          limit >= 1 &&
          limit <= 100 &&
          (cursor === null || object(cursor)),
        "Invalid discussion filter or page size.",
      );
      const value = await request(
        "intracom_list_v1",
        { p_filter: filter, p_limit: limit, p_cursor: cursor },
        "intracom-list-v1",
      );
      requireValue(
        Array.isArray(value.items) &&
          value.items.every((item) => {
            if (!object(item)) return false;
            const hasPersonalState = [
              "isFollowing",
              "isUnread",
              "unreadCount",
              "lastReadVersion",
            ].some((key) => key in item);
            return (
              !hasPersonalState ||
              (typeof item.isFollowing === "boolean" &&
                typeof item.isUnread === "boolean" &&
                Number.isSafeInteger(item.unreadCount) &&
                item.unreadCount >= 0 &&
                Number.isSafeInteger(item.lastReadVersion) &&
                item.lastReadVersion >= 0)
            );
          }) &&
          (value.nextCursor === null || object(value.nextCursor)),
        "Invalid INTRACOM discussion list.",
      );
      return value;
    },
    async loadNotifications({ kind = "all", limit = 50, cursor = null } = {}) {
      const kinds = new Set([
        "all",
        "unread",
        "mention",
        "assignment",
        "reply",
        "lifecycle",
      ]);
      const validCursor =
        cursor === null ||
        (object(cursor) &&
          Object.keys(cursor).length === 2 &&
          isWorkspaceId(cursor.id) &&
          typeof cursor.createdAt === "string" &&
          Number.isFinite(Date.parse(cursor.createdAt)));
      requireValue(
        kinds.has(kind) &&
          Number.isInteger(limit) &&
          limit >= 1 &&
          limit <= 50 &&
          validCursor,
        "Invalid INTRACOM notification filter, cursor or page size.",
      );
      const value = await request(
        "intracom_list_v1",
        {
          p_filter: { notificationInbox: true, notificationKind: kind },
          p_limit: limit,
          p_cursor: cursor,
        },
        "intracom-list-v1",
      );
      const validNextCursor =
        value?.nextCursor === null ||
        (object(value?.nextCursor) &&
          Object.keys(value.nextCursor).length === 2 &&
          isWorkspaceId(value.nextCursor.id) &&
          typeof value.nextCursor.createdAt === "string" &&
          Number.isFinite(Date.parse(value.nextCursor.createdAt)));
      requireValue(
        object(value) &&
          Array.isArray(value.notifications) &&
          value.notifications.length <= limit &&
          Number.isSafeInteger(value.unreadCount) &&
          value.unreadCount >= 0 &&
          Number.isSafeInteger(value.totalCount) &&
          value.totalCount >= value.notifications.length &&
          typeof value.hasMore === "boolean" &&
          validNextCursor &&
          value.hasMore === (value.nextCursor !== null) &&
          value.notifications.every(
            (item) =>
              object(item) &&
              isWorkspaceId(item.id) &&
              ["mention", "assignment", "reply", "lifecycle"].includes(
                item.kind,
              ) &&
              typeof item.eventKind === "string" &&
              item.eventKind.length > 0 &&
              isWorkspaceId(item.threadId) &&
              typeof item.threadReference === "string" &&
              typeof item.threadTitle === "string" &&
              typeof item.departmentId === "string" &&
              Number.isSafeInteger(item.eventVersion) &&
              item.eventVersion > 0 &&
              isWorkspaceId(item.actorId) &&
              object(item.actor) &&
              (item.replyId === null || isWorkspaceId(item.replyId)) &&
              typeof item.createdAt === "string" &&
              Number.isFinite(Date.parse(item.createdAt)) &&
              (item.readAt === null ||
                (typeof item.readAt === "string" &&
                  Number.isFinite(Date.parse(item.readAt)))) &&
              typeof item.isUnread === "boolean" &&
              item.isUnread === (item.readAt === null),
          ),
        "Invalid INTRACOM notification inbox response.",
      );
      return value;
    },
    async loadThread(threadId) {
      requireValue(isWorkspaceId(threadId), "Invalid discussion identifier.");
      const value = await request(
        "intracom_detail_v1",
        { p_thread_id: threadId },
        "intracom-detail-v1",
      );
      const attachments =
        value.attachments === undefined ? [] : value.attachments;
      requireValue(
        value.thread?.id === threadId &&
          Number.isSafeInteger(value.thread.version) &&
          value.thread.version > 0 &&
          Array.isArray(value.replies) &&
          Array.isArray(value.events) &&
          Array.isArray(value.resolutions) &&
          Array.isArray(attachments) &&
          attachments.every((item) =>
            validAttachment(item, threadId, workspaceId),
          ) &&
          (value.personalState === undefined ||
            (object(value.personalState) &&
              typeof value.personalState.isFollowing === "boolean" &&
              typeof value.personalState.isUnread === "boolean" &&
              Number.isSafeInteger(value.personalState.unreadCount) &&
              value.personalState.unreadCount >= 0 &&
              Number.isSafeInteger(value.personalState.lastReadVersion) &&
              value.personalState.lastReadVersion >= 0)),
        "Invalid INTRACOM discussion detail.",
      );
      return { ...value, attachments };
    },
    async submit(command) {
      requireValue(
        object(command) &&
          actions.has(command.action) &&
          isWorkspaceId(command.requestId) &&
          object(command.record),
        "Invalid INTRACOM command.",
      );
      const creating = command.action === "create";
      requireValue(
        creating
          ? command.threadId == null && command.expectedVersion == null
          : isWorkspaceId(command.threadId) &&
              Number.isSafeInteger(command.expectedVersion) &&
              command.expectedVersion >= 1,
        "Invalid INTRACOM thread version.",
      );
      const deleting = ["delete", "delete-batch"].includes(command.action);
      let targetIds = [];
      if (command.action === "rename")
        requireValue(
          Object.keys(command.record).length === 1 &&
            typeof command.record.title === "string" &&
            command.record.title.trim().length > 0,
          "A non-empty discussion title is required.",
        );
      if (command.action === "delete") {
        requireValue(
          Object.keys(command.record).length === 0,
          "Invalid deletion payload.",
        );
        targetIds = [command.threadId];
      }
      if (command.action === "delete-batch") {
        const targets = command.record.targets;
        requireValue(
          Object.keys(command.record).length === 1 &&
            Array.isArray(targets) &&
            targets.length >= 1 &&
            targets.length <= 50 &&
            targets.every(
              (target) =>
                object(target) &&
                Object.keys(target).length === 2 &&
                isWorkspaceId(target.id) &&
                Number.isSafeInteger(target.version) &&
                target.version > 0,
            ) &&
            new Set(targets.map((target) => target.id)).size ===
              targets.length &&
            targets.some(
              (target) =>
                target.id === command.threadId &&
                target.version === command.expectedVersion,
            ),
          "Invalid batch deletion targets.",
        );
        targetIds = targets.map((target) => target.id);
      }
      if (command.action === "attach")
        requireValue(
          validAttachmentRecord(
            command.record,
            command.threadId,
            userId,
            workspaceId,
          ),
          "Invalid INTRACOM attachment command.",
        );
      if (personalActions.has(command.action)) {
        const emptyRecord = Object.keys(command.record).length === 0;
        const notificationRecord =
          ["mark-read", "mark-unread"].includes(command.action) &&
          Object.keys(command.record).length === 1 &&
          isWorkspaceId(command.record.notificationId);
        requireValue(
          emptyRecord || notificationRecord,
          "Personal thread-state commands do not accept arbitrary record payloads; only an empty record or a notification ID is allowed.",
        );
      }
      // Caller retains the same requestId on ambiguous transport failures.
      // Never generate a fresh ID or silently retry a stale version here.
      const value = await request(
        "intracom_submit_v1",
        {
          p_request_id: command.requestId,
          p_thread_id: command.threadId ?? null,
          p_expected_version: command.expectedVersion ?? null,
          p_action: command.action,
          p_record: command.record,
        },
        "intracom-command-v1",
      );
      requireValue(
        value.requestId === command.requestId &&
          isWorkspaceId(value.threadId) &&
          (creating || value.threadId === command.threadId) &&
          value.version ===
            (creating
              ? 1
              : personalActions.has(command.action)
                ? command.expectedVersion
                : command.expectedVersion + 1) &&
          typeof value.replayed === "boolean",
        "INTRACOM server did not acknowledge this command.",
      );
      if (deleting)
        requireValue(
          Array.isArray(value.deletedThreadIds) &&
            value.deletedThreadIds.length === targetIds.length &&
            new Set(value.deletedThreadIds).size === targetIds.length &&
            targetIds.every((id) => value.deletedThreadIds.includes(id)),
          "INTRACOM server did not acknowledge every deletion target.",
        );
      return value;
    },
    async loadReceipt(requestId) {
      requireValue(
        isWorkspaceId(requestId),
        "Invalid command receipt identifier.",
      );
      const value = await request(
        "intracom_receipt_v1",
        { p_request_id: requestId },
        "intracom-command-receipt-v1",
      );
      requireValue(
        value.requestId === requestId && typeof value.found === "boolean",
        "Invalid INTRACOM command receipt response.",
      );
      if (value.found) {
        requireValue(
          object(value.response) &&
            value.response.contract === "intracom-command-v1" &&
            value.response.workspaceId === workspaceId &&
            value.response.requestId === requestId &&
            isWorkspaceId(value.response.threadId) &&
            value.response.replayed === true &&
            (value.response.deletedThreadIds === undefined ||
              (Array.isArray(value.response.deletedThreadIds) &&
                value.response.deletedThreadIds.length >= 1 &&
                value.response.deletedThreadIds.length <= 50 &&
                value.response.deletedThreadIds.every(isWorkspaceId) &&
                new Set(value.response.deletedThreadIds).size ===
                  value.response.deletedThreadIds.length &&
                value.response.deletedThreadIds.includes(
                  value.response.threadId,
                ))),
          "Invalid recovered INTRACOM command acknowledgement.",
        );
      } else {
        requireValue(
          value.response === null,
          "Invalid missing INTRACOM command receipt response.",
        );
      }
      return value;
    },
    async loadToolbox({ departmentId = null, ownerId = null } = {}) {
      const value = await request(
        "intracom_toolbox_v1",
        { p_department_id: departmentId, p_owner_id: ownerId },
        "intracom-toolbox-v1",
      );
      requireValue(
        object(value.counts) &&
          ["Open", "In Progress", "Waiting for Input", "Closed"].every(
            (key) =>
              Number.isSafeInteger(value.counts[key]) && value.counts[key] >= 0,
          ),
        "Invalid INTRACOM toolbox counts.",
      );
      return value;
    },
    async loadToolboxBriefing({
      audience = "group",
      departmentId = null,
      ownerId = null,
      live = false,
    } = {}) {
      requireValue(
        ["group", "hr"].includes(audience) &&
          (departmentId === null ||
            (typeof departmentId === "string" && departmentId.length > 0)) &&
          (ownerId === null || isWorkspaceId(ownerId)) &&
          typeof live === "boolean",
        "Invalid INTRACOM briefing scope.",
      );
      const value = await request(
        "intracom_toolbox_briefing_v1",
        {
          p_audience: audience,
          p_department_id: departmentId,
          p_owner_id: ownerId,
          p_live: live,
        },
        "intracom-toolbox-briefing-v1",
      );
      const counts = value.counts;
      const schedule = value.schedule;
      const validSchedule =
        object(schedule) &&
        schedule.contract === "intracom-toolbox-settings-v1" &&
        schedule.timezone === "Asia/Manila" &&
        /^\d{2}:\d{2}$/.test(schedule.scheduleTime || "") &&
        Array.isArray(schedule.workdays) &&
        schedule.workdays.length >= 1 &&
        schedule.workdays.length <= 7 &&
        schedule.workdays.every(
          (day) => Number.isInteger(day) && day >= 1 && day <= 7,
        ) &&
        new Set(schedule.workdays).size === schedule.workdays.length &&
        typeof schedule.enabled === "boolean" &&
        typeof schedule.canConfigure === "boolean" &&
        typeof schedule.canReadHr === "boolean";
      const validRow = (row) =>
        object(row) &&
        isWorkspaceId(row.id) &&
        typeof row.reference === "string" &&
        typeof row.departmentId === "string" &&
        typeof row.departmentName === "string" &&
        toolboxTypes.has(row.type) &&
        typeof row.title === "string" &&
        toolboxStatuses.has(row.status) &&
        toolboxPriorities.has(row.priority) &&
        (row.ownerId === null || isWorkspaceId(row.ownerId)) &&
        validNullable(row.ownerName, (value) => typeof value === "string") &&
        validTimestamp(row.createdAt) &&
        validTimestamp(row.lastActivity) &&
        validNullable(row.targetDate, validDate) &&
        typeof row.nextAction === "string" &&
        validNullable(row.waitingOn, (value) => typeof value === "string") &&
        validNullable(row.waitingFor, (value) => typeof value === "string") &&
        validNullable(row.waitingSince, validTimestamp) &&
        (row.waitingDays === null ||
          (Number.isSafeInteger(row.waitingDays) && row.waitingDays >= 0)) &&
        validNullable(row.outcome, (value) => typeof value === "string") &&
        validNullable(
          row.resolutionSummary,
          (value) => typeof value === "string",
        ) &&
        validNullable(row.closedAt, validTimestamp) &&
        typeof row.recentlyClosed === "boolean";
      requireValue(
        ["live", "snapshot", "fallback"].includes(value.mode) &&
          value.audience === audience &&
          validNullable(value.briefingDate, validDate) &&
          validNullable(value.asOf, validTimestamp) &&
          validNullable(value.previousBriefingAt, validTimestamp) &&
          validTimestamp(value.liveAsOf) &&
          object(counts) &&
          ["Open", "In Progress", "Waiting for Input", "Closed"].every(
            (key) => Number.isSafeInteger(counts[key]) && counts[key] >= 0,
          ) &&
          [
            "highPriority",
            "dueOrOverdue",
            "unassigned",
            "waitingForInput",
          ].every(
            (key) => Number.isSafeInteger(value[key]) && value[key] >= 0,
          ) &&
          Array.isArray(value.rows) &&
          value.rows.every(validRow) &&
          validSchedule &&
          validNullable(
            value.lastError,
            (error) => typeof error === "string",
          ) &&
          validNullable(value.lastAttemptAt, validTimestamp),
        "Invalid INTRACOM toolbox briefing response.",
      );
      return value;
    },
    async saveToolboxSettings({ scheduleTime, workdays } = {}) {
      requireValue(
        /^\d{2}:\d{2}$/.test(scheduleTime || "") &&
          Array.isArray(workdays) &&
          workdays.length >= 1 &&
          workdays.length <= 7 &&
          workdays.every(
            (day) => Number.isInteger(day) && day >= 1 && day <= 7,
          ) &&
          new Set(workdays).size === workdays.length,
        "Choose a valid briefing time and one or more workdays.",
      );
      const value = await request(
        "intracom_toolbox_settings_save_v1",
        {
          p_schedule_time: scheduleTime,
          p_workdays: [...workdays].sort((a, b) => a - b),
        },
        "intracom-toolbox-settings-v1",
      );
      requireValue(
        value.timezone === "Asia/Manila" &&
          /^\d{2}:\d{2}$/.test(value.scheduleTime || "") &&
          Array.isArray(value.workdays) &&
          typeof value.canConfigure === "boolean" &&
          typeof value.canReadHr === "boolean" &&
          value.canConfigure,
        "INTRACOM did not confirm the schedule update.",
      );
      return value;
    },
    async loadParticipation({
      start,
      end,
      departmentId = null,
      company = null,
      office = null,
    } = {}) {
      requireValue(
        /^\d{4}-\d{2}-\d{2}$/.test(start ?? "") &&
          /^\d{4}-\d{2}-\d{2}$/.test(end ?? "") &&
          start <= end,
        "Select a valid reporting date range.",
      );
      const value = await request(
        "intracom_participation_v1",
        {
          p_start: start,
          p_end: end,
          p_department_id: departmentId,
          p_company: company,
          p_office: office,
        },
        "intracom-participation-v1",
      );
      requireValue(
        Array.isArray(value.people) &&
          Array.isArray(value.departments) &&
          Array.isArray(value.weekly) &&
          Number.isSafeInteger(value.contributors) &&
          value.contributors >= 0,
        "Invalid INTRACOM participation response.",
      );
      return value;
    },
  };
}
