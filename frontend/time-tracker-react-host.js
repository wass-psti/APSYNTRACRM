const REACT_HOST_VERSION = "cp-crm-fe-mod-01d-20261207";
const REACT_HOST_URL = new URL(
  "./apps/TimeTracker/ui/generated/timetracker-react-host.js?v=" +
    REACT_HOST_VERSION,
  import.meta.url,
).href;
const REACT_STYLESHEET_URL = new URL(
  "./apps/TimeTracker/ui/generated/timetracker-react-host.css?v=" +
    REACT_HOST_VERSION,
  import.meta.url,
).href;

export const TIMETRACKER_REACT_HOST_MARKUP =
  '<div id="timetracker-react-host" data-tt-react-mount>' +
  '<div class="aps-board-loading" role="status" aria-live="polite">' +
  "<span>Loading TimeTracker…</span></div></div>";

function loadTimeTrackerReactStylesheet(container) {
  const documentRef = container?.ownerDocument;
  if (!documentRef?.head || typeof documentRef.createElement !== "function") {
    return Promise.reject(
      new Error("The TimeTracker document head is unavailable."),
    );
  }

  let link = documentRef.querySelector("link[data-tt-react-styles]");
  if (
    link?.dataset.ttReactStyles === "ready" &&
    link.href === REACT_STYLESHEET_URL
  ) {
    return Promise.resolve();
  }
  if (link?.dataset.ttReactStyles === "loading" && link.__ttReady) {
    return link.__ttReady;
  }

  link?.remove();
  link = documentRef.createElement("link");
  link.rel = "stylesheet";
  link.href = REACT_STYLESHEET_URL;
  link.dataset.ttReactStyles = "loading";
  link.__ttReady = new Promise((resolve, reject) => {
    link.addEventListener(
      "load",
      () => {
        link.dataset.ttReactStyles = "ready";
        resolve();
      },
      { once: true },
    );
    link.addEventListener(
      "error",
      () => {
        link.dataset.ttReactStyles = "error";
        link.remove();
        reject(new Error("The TimeTracker React stylesheet could not load."));
      },
      { once: true },
    );
  });
  documentRef.head.append(link);
  return link.__ttReady;
}

/**
 * Keep React mounting scoped to the same signed CRM identity and workspace.
 * This mirrors the host lifecycle already used by other native applications;
 * it does not create or change application permissions.
 */
export function createTimeTrackerReactHostSync({
  loadHost = () => import(REACT_HOST_URL),
  loadStylesheet = loadTimeTrackerReactStylesheet,
} = {}) {
  let active = null;

  function disposeActive() {
    const previous = active;
    active = null;
    try {
      previous?.mounted?.dispose?.();
    } catch (error) {
      console.error("[TimeTracker] React host disposal failed", error);
    }
  }

  return async function syncTimeTrackerReact({
    container = null,
    auth = null,
    api = null,
    userId = "",
    workspaceId = "",
    html = "",
    overview = null,
    access = null,
    now = new Date(),
    filters = {},
  } = {}) {
    if (
      !container ||
      !auth ||
      auth.isSignedIn !== true ||
      auth.userId !== userId ||
      !api ||
      typeof userId !== "string" ||
      !userId ||
      typeof workspaceId !== "string" ||
      !workspaceId
    ) {
      disposeActive();
      return false;
    }

    if (
      active &&
      active.container === container &&
      active.userId === userId &&
      active.workspaceId === workspaceId
    ) {
      active.html = typeof html === "string" ? html : "";
      active.overview = overview;
      active.access = access;
      active.now = now;
      active.filters = filters;
      try {
        active.mounted?.update?.({
          html: active.html,
          overview: active.overview,
          access: active.access,
          now: active.now,
          filters: active.filters,
        });
      } catch (error) {
        const failed = active;
        disposeActive();
        container.innerHTML = failed.html;
        console.error("[TimeTracker] React host update failed", error);
        return false;
      }
      return active.promise || active.mounted?.ready || true;
    }

    disposeActive();
    const entry = {
      container,
      userId,
      workspaceId,
      html: typeof html === "string" ? html : "",
      overview,
      access,
      now,
      filters,
      mounted: null,
      promise: null,
    };
    active = entry;

    entry.promise = (async () => {
      try {
        await loadStylesheet(container);
        if (active !== entry) return false;

        const module = await loadHost();
        if (active !== entry) return false;
        if (typeof module?.mountTimeTrackerReactHost !== "function") {
          throw new Error("The TimeTracker React host module is unavailable.");
        }

        const mounted = module.mountTimeTrackerReactHost(container, {
          auth,
          api,
          userId,
          workspaceId,
          html: entry.html,
          overview: entry.overview,
          access: entry.access,
          now: entry.now,
          filters: entry.filters,
        });
        entry.mounted = mounted;
        const ready = await mounted?.ready;

        if (active !== entry) {
          mounted?.dispose?.();
          return false;
        }
        return ready !== false;
      } catch (error) {
        try {
          entry.mounted?.dispose?.();
        } catch (cleanupError) {
          console.error(
            "[TimeTracker] React host cleanup failed",
            cleanupError,
          );
        }
        if (active === entry) {
          active = null;
          container.innerHTML = entry.html;
        }
        console.error("[TimeTracker] React host initialization failed", error);
        return false;
      }
    })();

    return entry.promise;
  };
}

export const syncTimeTrackerReact = createTimeTrackerReactHostSync();
