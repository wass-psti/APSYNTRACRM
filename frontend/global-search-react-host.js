const REACT_HOST_VERSION =
  "cp-crm-ui-redesign-01a-20261213-components01b-shell01-cp-native-application-discovery-01a-cp-crm-profile-settings-01b";

const loadGlobalSearchReactBundle = () =>
  import(
    new URL(
      "./apps/CrmShell/ui/generated/global-search-react-host.js?v=" +
        REACT_HOST_VERSION,
      import.meta.url,
    ).href
  );

let stylesheetPromise = null;

function loadGlobalSearchReactStylesheet(container) {
  if (stylesheetPromise) return stylesheetPromise;

  const document = container.ownerDocument;
  if (!document?.head) {
    return Promise.reject(
      new Error("Global Search document head is unavailable."),
    );
  }

  const existing = document.querySelector(
    "link[data-crm-global-search-react-styles]",
  );
  if (existing?.dataset.crmGlobalSearchReactStyles === "ready") {
    stylesheetPromise = Promise.resolve(true);
    return stylesheetPromise;
  }
  if (
    existing?.dataset.crmGlobalSearchReactStyles === "loading" &&
    existing.__crmGlobalSearchReactReady
  ) {
    stylesheetPromise = existing.__crmGlobalSearchReactReady;
    return stylesheetPromise;
  }

  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = new URL(
    "./apps/CrmShell/ui/generated/global-search-react-host.css?v=" +
      REACT_HOST_VERSION,
    import.meta.url,
  ).href;
  link.dataset.crmGlobalSearchReactStyles = "loading";

  link.__crmGlobalSearchReactReady = new Promise((resolve, reject) => {
    link.addEventListener(
      "load",
      () => {
        link.dataset.crmGlobalSearchReactStyles = "ready";
        resolve(true);
      },
      { once: true },
    );
    link.addEventListener(
      "error",
      () => {
        link.remove();
        stylesheetPromise = null;
        reject(
          new Error("Global Search React stylesheet could not be loaded."),
        );
      },
      { once: true },
    );
    document.head.append(link);
  });

  stylesheetPromise = link.__crmGlobalSearchReactReady;
  return stylesheetPromise;
}

export async function mountGlobalSearchReactHost(container, props = {}) {
  if (!container?.ownerDocument) {
    throw new TypeError("A Global Search React container is required.");
  }

  await loadGlobalSearchReactStylesheet(container);
  const bundle = await loadGlobalSearchReactBundle();
  if (typeof bundle.mountGlobalSearchReactHost !== "function") {
    throw new TypeError("Global Search React bundle has no mount function.");
  }
  return bundle.mountGlobalSearchReactHost(container, props);
}

export async function mountNotificationTools(container, props) {
  const [bundle] = await Promise.all([
    loadGlobalSearchReactBundle(),
    loadGlobalSearchReactStylesheet(container),
  ]);
  return bundle.mountNotificationTools(container, props);
}

export async function mountAppearance(container, props) {
  const [bundle] = await Promise.all([
    loadGlobalSearchReactBundle(),
    loadGlobalSearchReactStylesheet(container),
  ]);
  return bundle.mountAppearance(container, props);
}

export async function mountProfileSettingsModal(container, props) {
  const [bundle] = await Promise.all([
    loadGlobalSearchReactBundle(),
    loadGlobalSearchReactStylesheet(container),
  ]);
  return bundle.mountProfileSettingsModal(container, props);
}

export async function mountPersonalProfileDetailsHost(container, props) {
  const [bundle] = await Promise.all([
    loadGlobalSearchReactBundle(),
    loadGlobalSearchReactStylesheet(container),
  ]);
  return bundle.mountPersonalProfileDetailsHost(container, props);
}
