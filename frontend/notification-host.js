import { createNotificationSources, isTransientNotificationError } from "./notification-sources.js?v=cp-board-profile-notifications-19";
import { aggregateNotificationSources } from "./notification-inbox.js?v=cp-notify-02-20261225";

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

/** Desktop uses only fresh, already authorized Boards inbox receipts. No historical
 * replay on login, permission grant, preference changes or account switches. */
export function createBoardDesktopDelivery(eventTarget){
 let observedAt=null,enabled=false;
 const granted=()=>typeof eventTarget?.Notification==='function'&&eventTarget.Notification.permission==='granted';
 return {
  reset(){observedAt=null;enabled=false;},
  shouldPoll(){return enabled&&granted();},
  observe(source){
   if(source?.status!=='success')return;
   const time=Date.parse(source.desktopObservedAt);
   if(!Number.isFinite(time)||typeof source.desktopEnabled!=='boolean'){observedAt=null;enabled=false;return;}
   if(observedAt!==null&&time<observedAt)return;
   const previous=observedAt,wasEnabled=enabled;
   observedAt=time;enabled=source.desktopEnabled;
   if(!enabled||!wasEnabled||previous===null||!granted())return;
   const fresh=(source.items||[]).filter(item=>item.source==='boards'&&item.isUnread===true&&
      ['mention','reminder','own_reply','thread_reply','reactions','owned','subscribed','assigned'].includes(item.kind)&&Date.parse(item.createdAt)>previous&&Date.parse(item.createdAt)<=time);
   if(!fresh.length)return;
   // A stable tag coalesces identical deliveries across tabs; no private item
   // content is exposed in a system notification or stored in local storage.
   try{const notice=new eventTarget.Notification('New Boards activity',{
    body:'Open APSYNTRA to view your notifications.',tag:'apsyntra-boards-'+fresh[0].id,silent:false
   });notice.onclick=()=>{eventTarget.focus?.();notice.close?.();};}catch{/* Browser/OS denied delivery; don't interrupt inbox. */}
  }
 };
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
  onOpen = () => {},
  eventTarget = globalThis.window,
  createSources = createNotificationSources,
  aggregate = aggregateNotificationSources,
  now = Date.now,
  random = Math.random,
} = {}) {
  if (!eventTarget?.addEventListener || !eventTarget?.dispatchEvent ||
      typeof getContext !== "function" || typeof createSources !== "function" ||
      typeof aggregate !== "function") {
    throw new TypeError("A signed notification host context and event target are required.");
  }

  const boardDesktop=createBoardDesktopDelivery(eventTarget);
  let scopeKey = "";
  let sourceClient = null;
  let snapshot = null;
  let generation = 0;
  let inFlight = null;
  let inFlightScopeKey = "";
  let inFlightGeneration = 0;
  let refreshQueued = false;
  let disposed = false;
  let lastFullRefresh = -Infinity;
  let lastBoardPoll = -Infinity;
  let polling = false;
  let backgroundFailures = 0;
  let backgroundRetryAt = 0;
  let retryFullRefresh = false;
  let muteExpiryTimer = null;
  let muteExpiry = null;

  function clearBackgroundDelay() {
    backgroundFailures = 0;
    backgroundRetryAt = 0;
    retryFullRefresh = false;
  }

  function deferBackgroundReads({ full = false } = {}) {
    retryFullRefresh ||= full;
    backgroundFailures = Math.min(backgroundFailures + 1, 5);
    const base = 30000 * 2 ** backgroundFailures;
    const jitter = Math.max(0, Math.min(1, random())) * 0.2;
    backgroundRetryAt = now() + Math.min(300000, Math.round(base * (1 + jitter)));
  }

  function clearMuteExpiry() {
    if (muteExpiryTimer !== null) eventTarget.clearTimeout?.(muteExpiryTimer);
    muteExpiryTimer = null;
    muteExpiry = null;
  }

  // Retain the earliest suppressed unread deadline until a signed Chatroom
  // refresh resolves it. Busy reads, hidden tabs and cooldowns must not lose it.
  function scheduleMuteExpiry(loaded, scope, expectedGeneration) {
    const chatroom = loaded.sources.find(source => source.source === "chatroom");
    if (chatroom?.transient === true) return;
    clearMuteExpiry();
    if (chatroom?.status === "success" && Number.isFinite(chatroom.nextMuteExpiryAt)) {
      muteExpiry = { at: chatroom.nextMuteExpiryAt, scope, expectedGeneration };
    }
  }

  function resumeMuteExpiry() {
    if (!muteExpiry) return;
    const { at, scope, expectedGeneration } = muteExpiry;
    if (!isCurrent(scope, expectedGeneration)) {
      clearMuteExpiry();
      return;
    }
    if (muteExpiryTimer !== null || polling || inFlight ||
        eventTarget.document?.visibilityState === "hidden") return;

    const delay = Math.max(at + 50, lastFullRefresh + 5000, backgroundRetryAt) - now();
    if (delay > 0) {
      const deadline = muteExpiry;
      muteExpiryTimer = eventTarget.setTimeout?.(() => {
        if (muteExpiry !== deadline) return;
        muteExpiryTimer = null;
        resumeMuteExpiry();
      }, delay) ?? null;
    } else {
      void refresh();
    }
  }

  function resetBackground() {
    clearMuteExpiry();
    clearBackgroundDelay();
    lastFullRefresh = -Infinity;
    lastBoardPoll = -Infinity;
    boardDesktop.reset();
  }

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

  function reset({ notify = true } = {}) {
    generation += 1;
    scopeKey = "";
    sourceClient = null;
    snapshot = null;
    resetBackground();
    refreshQueued = false;
    if (notify) emit(eventTarget, "apsyntra:notifications:reset");
  }

  async function refresh({queueCurrent=false}={}) {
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
      resetBackground();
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
      if (queueCurrent || inFlightScopeKey !== nextScopeKey || inFlightGeneration !== generation) {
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

      // Explicit refresh remains available during a cooldown. Only a complete
      // successful refresh clears the delay; a partial outage remains visible.
      lastFullRefresh = now();
      if (loaded.sources.some(source => source.transient === true)) deferBackgroundReads({ full: true });
      else clearBackgroundDelay();
      if (loaded.sources.some(source => source.source === "boards" && source.status === "success")) {
        lastBoardPoll = now();
      }
      scheduleMuteExpiry(loaded, scope, expectedGeneration);
      snapshot = aggregate(loaded);
      boardDesktop.observe(loaded.sources.find(source=>source.source==='boards'));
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
        lastFullRefresh = now();
        if (isTransientNotificationError(error)) deferBackgroundReads({ full: true });
        else {
          clearBackgroundDelay();
          clearMuteExpiry();
        }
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
      resumeMuteExpiry();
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

  /** CP-NOTIFY-02: mark every unread, non-action item read, then refresh once. */
  async function markAllRead() {
    if (!snapshot || disposed) return 0;
    const scope = currentScope();
    if (!scope || scopeKey !== scope.userId + "|" + scope.workspaceId || !sourceClient) return 0;
    const expectedGeneration = generation;
    const targets = snapshot.items.filter((row) => row.isUnread && !row.requiresAction);
    let done = 0, failed = 0;
    for (const item of targets) {
      if (!isCurrent(scope, expectedGeneration)) return done;
      try { await sourceClient.markRead(item); done += 1; } catch { failed += 1; }
    }
    if (!isCurrent(scope, expectedGeneration)) return done;
    await refresh();
    if (failed) {
      emit(eventTarget, "apsyntra:notifications:error", {
        message: failed + (failed === 1 ? " notification" : " notifications") + " could not be marked read. Try again.",
      });
    }
    return done;
  }

  // While the drawer is closed, reuse the existing poll for FuelTrans and
  // once a minute for signed Board mentions/reminders. Never replay stale source
  // data over a newer full refresh or across a workspace / identity change.
  async function pollFuelTrans({ force = false } = {}) {
    const scope = currentScope(), previous = snapshot, epoch = generation;
    const hidden=eventTarget.document?.visibilityState === "hidden";
    if (!scope || polling || inFlight || (hidden&&!boardDesktop.shouldPoll()) ||
        scopeKey !== scope.userId + "|" + scope.workspaceId) return;
    if (!force && now() < backgroundRetryAt) return;
    if (!force && retryFullRefresh) {
      if(hidden)return;
      await refresh();
      return;
    }
    if (!previous || !sourceClient?.loadFuelTrans ||
        previous.workspaceId !== scope.workspaceId || previous.userId !== scope.userId) return;
    polling = true;
    try {
      const definitions=hidden?[]:[["fueltrans",()=>sourceClient.loadFuelTrans()]];
      if(sourceClient.loadBoardMentions&&now()-lastBoardPoll>=60000){lastBoardPoll=now();definitions.push(["boards",()=>sourceClient.loadBoardMentions()]);}
      if(!definitions.length)return;
      const settled=await Promise.allSettled(definitions.map(([,load])=>(async()=>load())()));
      if (!isCurrent(scope, epoch) || previous !== snapshot || inFlight) return;
      if (settled.some(result => result.status === "rejected" && isTransientNotificationError(result.reason))) {
        deferBackgroundReads();
      }
      else if (settled.every(result => result.status === "fulfilled") && !retryFullRefresh) clearBackgroundDelay();
      // Leave the signed last-known projection intact on failed polls.
      // The next successful complete refresh clears the cooldown.
      const sources=previous.sources.map(s=>({...s,items:previous.items.filter(item=>item.source===s.source)}));
      settled.forEach((result,index)=>{
        if(result.status!=="fulfilled")return;
        const source=definitions[index][0],existing=sources.findIndex(s=>s.source===source);
        if(existing>=0)sources.splice(existing,1);
        if(result.value){const projection={source,status:"success",...result.value};sources.push(projection);if(source==='boards')boardDesktop.observe(projection);}
      });
      const next = aggregate({...previous, sources});
      if (JSON.stringify(next) === JSON.stringify(previous)) return;
      snapshot = next;
      emit(eventTarget, "apsyntra:notifications:update", snapshot);
    } catch {
      // Preserve the last signed snapshot on transient failures. Full refresh reports source errors.
    } finally {
      polling = false;
      resumeMuteExpiry();
    }
  }
  const pollTimer = eventTarget.setInterval?.(pollFuelTrans, 30000);
  const handleFuelTransCreated = () => void pollFuelTrans({ force: true });
  eventTarget.addEventListener("apsyntra:fueltrans:created", handleFuelTransCreated);

  function handleRefresh() {
    void refresh();
  }

  function handleMarkRead(event) {
    void markRead(event.detail);
  }

  function handleMarkAllRead() {
    void markAllRead();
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
    if (disposed || eventTarget.document?.visibilityState === "hidden") return;
    const scope = currentScope();
    // Never apply another user's cooldown to a newly signed workspace.
    if (!scope || scopeKey !== scope.userId + "|" + scope.workspaceId) {
      void refresh();
      return;
    }
    if (muteExpiry && muteExpiry.at + 50 <= now()) {
      resumeMuteExpiry();
      return;
    }
    if (polling || inFlight || now() < backgroundRetryAt || now() - lastFullRefresh < 5000) return;
    void refresh();
  }

  eventTarget.addEventListener("apsyntra:notifications:refresh", handleRefresh);
  eventTarget.addEventListener("apsyntra:notifications:refresh-data", handleRefresh);
  eventTarget.addEventListener("apsyntra:notifications:mark-read", handleMarkRead);
  eventTarget.addEventListener("apsyntra:notifications:mark-all-read", handleMarkAllRead);
  eventTarget.addEventListener("apsyntra:notifications:open", handleOpen);
  eventTarget.addEventListener("apsyntra:notifications:reset", handleReset);
  eventTarget.addEventListener("apsyntra:notifications:background-refresh", handleVisibility);
  eventTarget.addEventListener("focus", handleVisibility);
  eventTarget.document?.addEventListener("visibilitychange", handleVisibility);

  function dispose() {
    if (disposed) return;
    disposed = true;
    eventTarget.clearInterval?.(pollTimer);
    eventTarget.removeEventListener("apsyntra:fueltrans:created", handleFuelTransCreated);
    eventTarget.removeEventListener("apsyntra:notifications:refresh", handleRefresh);
    eventTarget.removeEventListener("apsyntra:notifications:refresh-data", handleRefresh);
    eventTarget.removeEventListener("apsyntra:notifications:mark-read", handleMarkRead);
    eventTarget.removeEventListener("apsyntra:notifications:mark-all-read", handleMarkAllRead);
    eventTarget.removeEventListener("apsyntra:notifications:open", handleOpen);
    eventTarget.removeEventListener("apsyntra:notifications:reset", handleReset);
    eventTarget.removeEventListener("apsyntra:notifications:background-refresh", handleVisibility);
    eventTarget.removeEventListener("focus", handleVisibility);
    eventTarget.document?.removeEventListener("visibilitychange", handleVisibility);
    reset({ notify: false });
  }

  return Object.freeze({
    refresh,
    markRead,
    markAllRead,
    reset,
    dispose,
    getSnapshot: () => snapshot,
  });
}
