const REACT_HOST_VERSION = "cp-ft-react-03a-20261210-cp-ft-ui-01c8-20261211-analytics-fit-components01-cp-crm-unified-visibility-vis01-20261213-cp-ft3-lightfuels-approve-42-20261217-cp-ft-user-own-refueling-01a2-20261217";
const REACT_HOST_URL = new URL(
  "./apps/FuelTrack/ui/generated/fueltrack-react-host.js?v=" + REACT_HOST_VERSION,
  import.meta.url,
).href;
const REACT_STYLESHEET_URL = new URL(
  "./apps/FuelTrack/ui/generated/fueltrack-react-host.css?v=" + REACT_HOST_VERSION,
  import.meta.url,
).href;

export const FUELTRACK_REACT_HOST_MARKUP =
  '<div id="fueltrack-react-host" data-fueltrack-react-mount>' +
  '<div class="aps-board-loading" role="status" aria-live="polite">' +
  "<span>Loading FuelTrack+…</span></div></div>";

function loadFuelTrackReactStylesheet(container) {
  const documentRef = container?.ownerDocument;
  if (!documentRef?.head || typeof documentRef.createElement !== "function") {
    return Promise.reject(new Error("The FuelTrack document head is unavailable."));
  }

  let link = documentRef.querySelector("link[data-ft-react-styles]");
  if (
    link?.dataset.ftReactStyles === "ready" &&
    link.href === REACT_STYLESHEET_URL
  ) {
    return Promise.resolve();
  }
  if (link?.dataset.ftReactStyles === "loading" && link.__ftReady) {
    return link.__ftReady;
  }

  link?.remove();
  link = documentRef.createElement("link");
  link.rel = "stylesheet";
  link.href = REACT_STYLESHEET_URL;
  link.dataset.ftReactStyles = "loading";
  link.__ftReady = new Promise((resolve, reject) => {
    link.addEventListener(
      "load",
      () => {
        link.dataset.ftReactStyles = "ready";
        resolve();
      },
      { once: true },
    );
    link.addEventListener(
      "error",
      () => {
        link.dataset.ftReactStyles = "error";
        link.remove();
        reject(new Error("The FuelTrack React stylesheet could not load."));
      },
      { once: true },
    );
  });
  documentRef.head.append(link);
  return link.__ftReady;
}

/**
 * Keep the React root attached to the existing signed CRM identity and
 * workspace. No new client, database connection, or permission model is added.
 */
export function createFuelTrackReactHostSync({
  loadHost = () => import(REACT_HOST_URL),
  loadStylesheet = loadFuelTrackReactStylesheet,
} = {}) {
  let active = null;

  function disposeActive() {
    const previous = active;
    active = null;
    try {
      previous?.mounted?.dispose?.();
    } catch (error) {
      console.error("[FuelTrack] React host disposal failed", error);
    }
  }

  return async function syncFuelTrackReact({
    container = null,
    auth = null,
    userId = "",
    workspaceId = "",
    html = "",
    screen = null,
  } = {}) {
    if (
      !container ||
      container.isConnected === false ||
      !auth ||
      auth.isSignedIn !== true ||
      auth.userId !== userId ||
      typeof userId !== "string" ||
      !userId ||
      typeof workspaceId !== "string" ||
      !screen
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
      const nextHtml = typeof html === "string" ? html : "";
      if(active.html===nextHtml&&active.screen===screen)return active.promise || active.mounted?.ready || true;
      active.html = nextHtml;
      active.screen = screen;
      try {
        active.mounted?.update?.({ screen: active.screen });
      } catch (error) {
        const failed = active;
        disposeActive();
        container.innerHTML = failed.html;
        console.error("[FuelTrack] React host update failed", error);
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
      screen,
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
        if (typeof module?.mountFuelTrackReactHost !== "function") {
          throw new Error("The FuelTrack React host module is unavailable.");
        }

        const mounted = module.mountFuelTrackReactHost(container, {
          auth,
          userId,
          screen: entry.screen,
        });
        entry.mounted = mounted;
        const ready = await mounted?.ready;

        if (active !== entry) {
          mounted?.dispose?.();
          return false;
        }
        if (ready === false) {
          disposeActive();
          container.innerHTML = entry.html;
          return false;
        }
        return true;
      } catch (error) {
        try {
          entry.mounted?.dispose?.();
        } catch (cleanupError) {
          console.error("[FuelTrack] React host cleanup failed", cleanupError);
        }
        if (active === entry) {
          active = null;
          container.innerHTML = entry.html;
        }
        console.error("[FuelTrack] React host initialization failed", error);
        return false;
      }
    })();

    return entry.promise;
  };
}

export const syncFuelTrackReact = createFuelTrackReactHostSync();
