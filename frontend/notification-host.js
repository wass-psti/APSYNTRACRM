import { createNotificationSources } from "./notification-sources.js?v=cp-crm-notifications-01a6-20261211-ft-bell39";
import { aggregateNotificationSources } from "./notification-inbox.js?v=cp-crm-notifications-01a6-20261211-ft-bell39";

function emit(target, name, detail) {
  const EventType = target.CustomEvent || globalThis.CustomEvent;
  let event;
  if (typeof EventType === "function") {
    event = new EventType(name, { detail });
  } else {
    event = new Event(name);
    Object.defineProperty(event, "detail", { value: detail });
  }
  target.dispatchEvent(event);
}

function validItem(item) {
  return item !== null && typeof item === "object" &&
    typeof item.id === "string" && typeof item.source === "string";
}

// Low-priority initial inbox load waits for a short quiet navigation window.
 // Explicit refreshes never use this queue. A bounded wait prevents starvation.
export function createBackgroundNotificationRefresh({
  foreground, refresh, now = Date.now,
  setTimer = setTimeout, clearTimer = clearTimeout,
  quietMs = 150, maxWaitMs = 1500,
}) {
  let queuedAt = null, quietSince = null, lastKey = null, timer = null;
  function cancel() {
    if (timer !== null) clearTimer(timer);
    queuedAt = quietSince = lastKey = timer = null;
  }
  function check() {
    if (queuedAt === null) return;
    const time = now();
    const { busy, key } = foreground();
    if (busy || key !== lastKey) quietSince = null;
    lastKey = key;
    if (!busy && quietSince === null) quietSince = time;
    if (time - queuedAt >= maxWaitMs ||
        (quietSince !== null && time - quietSince >= quietMs)) {
      cancel();
      refresh();
    } else {
      timer = setTimer(check, 50);
    }
  }
  function queue() {
    if (queuedAt !== null) return;
    queuedAt = now();
    check();
  }
  return { queue, cancel, pending: () => queuedAt !== null };
}

/**
 * Connects the shared inbox to the current signed CRM session.
 * Source reads and acknowledgements remain owned by their application APIs.
 */
export function startNotificationHost({
  auth,
  api,
  getContext,
  getTimeTrackerModel = () => null,
  getForegroundState = () => ({busy: false, key: ""}),
  backgroundClock = {},
  onOpen = () => {},
  eventTarget = globalThis.window,
  createSources = createNotificationSources,
  aggregate = aggregateNotificationSources,
} = {}) {
  if (!eventTarget?.addEventListener || !eventTarget?.dispatchEvent ||
      typeof getContext !== "function" || typeof createSources !== "function" ||
      typeof aggregate !== "function") {
    throw new TypeError("A signed notification host context and event target are required.");
  }

  let scopeKey = "";
  let sourceClient = null;
  let snapshot = null;
  let generation = 0;
  let inFlight = null;
  let inFlightScopeKey = "";
  let inFlightGeneration = 0;
  let refreshQueued = false;
  let disposed = false;

  function currentScope() {
    const context = getContext();
    if (!auth?.isSignedIn || !auth.userId ||
        !context || context.user_id !== auth.userId ||
        !context.workspace_id || context.workspaceTransitionPending === true) {
      return null;
    }
    return {
      userId: auth.userId,
      workspaceId: context.workspace_id,
    };
  }

  function isCurrent(scope, expectedGeneration) {
    const current = currentScope();
    return !disposed && generation === expectedGeneration &&
      current?.userId === scope.userId &&
      current?.workspaceId === scope.workspaceId;
  }

  const backgroundRefresh = createBackgroundNotificationRefresh({
    foreground: getForegroundState,
    refresh: () => { void refresh(); },
    ...backgroundClock,
  });

  function reset({ notify = true } = {}) {
    backgroundRefresh.cancel();
    generation += 1;
    scopeKey = "";
    sourceClient = null;
    snapshot = null;
    refreshQueued = false;
    if (notify) emit(eventTarget, "apsyntra:notifications:reset");
  }

  async function refresh() {
    backgroundRefresh.cancel();
    if (disposed) return null;

    const scope = currentScope();
    if (!scope) {
      reset();
      return null;
    }

    const nextScopeKey = scope.userId + "|" + scope.workspaceId;
    if (nextScopeKey !== scopeKey) {
      generation += 1;
      scopeKey = nextScopeKey;
      snapshot = null;
      try {
        sourceClient = createSources({
          auth,
          api,
          workspaceId: scope.workspaceId,
        });
      } catch (error) {
        scopeKey = "";
        sourceClient = null;
        emit(eventTarget, "apsyntra:notifications:error", {
          message: error instanceof Error ? error.message : "Notification sources are unavailable.",
        });
        return null;
      }
    }

    if (inFlight) {
      if (inFlightScopeKey !== nextScopeKey || inFlightGeneration !== generation) {
        refreshQueued = true;
      }
      return inFlight;
    }

    const expectedGeneration = generation;
    const client = sourceClient;
    const task = (async () => {
      let timeTrackerModel = null;
      let timeTrackerError = null;
      try {
        timeTrackerModel = await getTimeTrackerModel();
      } catch (error) {
        // Keep the failure attached to TimeTracker; other sources still refresh.
        timeTrackerError = error;
      }

      if (!isCurrent(scope, expectedGeneration)) return null;
      const loaded = await client.loadAll({ timeTrackerModel, timeTrackerError });
      if (!isCurrent(scope, expectedGeneration)) return null;

      snapshot = aggregate(loaded);
      emit(eventTarget, "apsyntra:notifications:update", snapshot);
      return snapshot;
    })();

    inFlight = task;
    inFlightScopeKey = nextScopeKey;
    inFlightGeneration = expectedGeneration;
    try {
      return await task;
    } catch (error) {
      if (isCurrent(scope, expectedGeneration)) {
        emit(eventTarget, "apsyntra:notifications:error", {
          message: error instanceof Error ? error.message : "Unable to refresh notifications.",
        });
      }
      return null;
    } finally {
      if (inFlight === task) {
        inFlight = null;
        inFlightScopeKey = "";
        inFlightGeneration = 0;
      }
      if (refreshQueued && !disposed) {
        refreshQueued = false;
        void refresh();
      }
    }
  }

  async function markRead(item) {
    if (!validItem(item) || !snapshot || disposed) return false;
    const scope = currentScope();
    if (!scope || scopeKey !== scope.userId + "|" + scope.workspaceId ||
        !sourceClient) return false;

    const existing = snapshot.items.find((row) => row.id === item.id);
    if (!existing || !existing.isUnread || existing.requiresAction) return false;

    const expectedGeneration = generation;
    try {
      await sourceClient.markRead(existing);
      if (isCurrent(scope, expectedGeneration)) await refresh();
      return true;
    } catch (error) {
      if (isCurrent(scope, expectedGeneration)) {
        emit(eventTarget, "apsyntra:notifications:error", {
          message: error instanceof Error ? error.message : "Unable to update notification read state.",
        });
      }
      return false;
    }
  }

  // While the drawer is closed, poll just FuelTrans. Never replay stale source
  // data over a newer full refresh or across a workspace / identity change.
  let polling = false;
  async function pollFuelTrans() {
    const scope = currentScope(), previous = snapshot, epoch = generation;
    if (!scope || !previous || polling || inFlight || !sourceClient?.loadFuelTrans ||
        eventTarget.document?.visibilityState === "hidden" ||
        previous.workspaceId !== scope.workspaceId || previous.userId !== scope.userId) return;
    polling = true;
    try {
      const fresh = await sourceClient.loadFuelTrans();
      if (!isCurrent(scope, epoch) || previous !== snapshot || inFlight) return;
      const sources = previous.sources.filter(s => s.source !== "fueltrans").map(s => ({
        ...s, items: previous.items.filter(item => item.source === s.source),
      }));
      if (fresh) sources.push({source:"fueltrans", status:"success", ...fresh});
      const next = aggregate({...previous, sources});
      if (JSON.stringify(next) === JSON.stringify(previous)) return;
      snapshot = next;
      emit(eventTarget, "apsyntra:notifications:update", snapshot);
    } catch {
      // Preserve the last signed snapshot on transient failures. Full refresh reports source errors.
    } finally {
      polling = false;
    }
  }
  const pollTimer = eventTarget.setInterval?.(pollFuelTrans, 30000);
  eventTarget.addEventListener("apsyntra:fueltrans:created", pollFuelTrans);

  function handleRefresh() {
    void refresh();
  }

  function handleBackgroundRefresh() {
    if (!disposed && currentScope()) backgroundRefresh.queue();
  }

  function handleMarkRead(event) {
    void markRead(event.detail);
  }

  function handleOpen(event) {
    if (!validItem(event.detail)) return;
    try {
      onOpen(event.detail);
    } catch (error) {
      emit(eventTarget, "apsyntra:notifications:error", {
        message: error instanceof Error ? error.message : "Unable to open notification.",
      });
    }
  }

  function handleReset() {
    reset({ notify: false });
  }

  function handleVisibility() {
    if (!eventTarget.document || eventTarget.document.visibilityState !== "hidden") {
      if (!backgroundRefresh.pending()) void refresh();
    }
  }

  eventTarget.addEventListener("apsyntra:notifications:refresh", handleRefresh);
  eventTarget.addEventListener("apsyntra:notifications:refresh-data", handleRefresh);
  eventTarget.addEventListener("apsyntra:notifications:refresh-background", handleBackgroundRefresh);
  eventTarget.addEventListener("apsyntra:notifications:mark-read", handleMarkRead);
  eventTarget.addEventListener("apsyntra:notifications:open", handleOpen);
  eventTarget.addEventListener("apsyntra:notifications:reset", handleReset);
  eventTarget.addEventListener("focus", handleVisibility);
  eventTarget.document?.addEventListener("visibilitychange", handleVisibility);

  function dispose() {
    if (disposed) return;
    disposed = true;
    eventTarget.clearInterval?.(pollTimer);
    eventTarget.removeEventListener("apsyntra:fueltrans:created", pollFuelTrans);
    eventTarget.removeEventListener("apsyntra:notifications:refresh", handleRefresh);
    eventTarget.removeEventListener("apsyntra:notifications:refresh-data", handleRefresh);
    eventTarget.removeEventListener("apsyntra:notifications:refresh-background", handleBackgroundRefresh);
    eventTarget.removeEventListener("apsyntra:notifications:mark-read", handleMarkRead);
    eventTarget.removeEventListener("apsyntra:notifications:open", handleOpen);
    eventTarget.removeEventListener("apsyntra:notifications:reset", handleReset);
    eventTarget.removeEventListener("focus", handleVisibility);
    eventTarget.document?.removeEventListener("visibilitychange", handleVisibility);
    reset({ notify: false });
  }

  return Object.freeze({
    refresh,
    markRead,
    reset,
    dispose,
    getSnapshot: () => snapshot,
  });
}
