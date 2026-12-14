/** Shared shell entry; existing application links remain authoritative. */
import { sidebarIcon } from "./sidebar-visuals.js";
import { applicationForWorkspaceRoute } from "./workspace-application-routing.js";
import { mountUserManual } from "./global-search-react-host.js?v=cp-platform-user-manual-01a";

const linkSelector = 'nav[aria-label="Primary"] a.nav-link[data-global-search-application="true"]';
export function manualApplications(sidebar) {
  const byId = new Map();
  for (const link of sidebar?.querySelectorAll(linkSelector) ?? []) {
    const href = link.getAttribute("href") || "";
    if (!/^#\/[a-z0-9][a-z0-9/_-]*(?:\?[^#]*)?$/i.test(href)) continue;
    const routeId = href.split("?")[0].replace(/^#\//, "").split("/")[0];
    const id = applicationForWorkspaceRoute(href)?.id ?? routeId;
    const label = (link.querySelector(".nav-label")?.textContent || link.getAttribute("aria-label") || link.textContent || "").trim();
    const sections = [...(link.closest(".aps-sidebar-app-group")?.querySelectorAll("a[data-sidebar-child]") ?? [])]
      .map(child => child.textContent.trim()).filter(Boolean);
    if (label) byId.set(id, {id, label, href, sections});
  }
  return [...byId.values()];
}

export function mountUserManualTools(host) {
  const doc = host.ownerDocument;
  const win = doc.defaultView;
  let trigger = null;
  let opened = null;

  function close(restore = true) {
    const entry = opened;
    if (!entry) return;
    opened = null;
    entry.handle?.dispose();
    if (entry.dialog.open) entry.dialog.close();
    entry.dialog.remove();
    entry.trigger.setAttribute("aria-expanded", "false");
    if (restore && entry.trigger.isConnected) entry.trigger.focus({preventScroll: true});
  }

  async function open(button) {
    if (opened) return;
    const sidebar = host.querySelector(".aps-sidebar");
    if (!sidebar || !button.isConnected) return;
    const applications = manualApplications(sidebar);
    const activeId = applicationForWorkspaceRoute(win.location.hash)?.id ??
      applications.find(app => app.href.split("?")[0] === win.location.hash.split("?")[0])?.id ?? "";
    const dialog = doc.createElement("dialog");
    dialog.id = "aps-user-manual-dialog";
    dialog.setAttribute("aria-labelledby", "aps-user-manual-title");
    const header = doc.createElement("header");
    header.className = "aps-manual-header";
    const heading = doc.createElement("h2");
    heading.id = "aps-user-manual-title";
    heading.textContent = "User Manual";
    const dismiss = doc.createElement("button");
    dismiss.type = "button";
    dismiss.textContent = "Close";
    dismiss.addEventListener("click", () => close());
    header.append(heading, dismiss);
    const content = doc.createElement("div");
    content.className = "aps-manual-body";
    const status = doc.createElement("p");
    status.setAttribute("role", "status");
    status.textContent = "Loading user manual…";
    content.append(status);
    dialog.append(header, content);
    doc.body.append(dialog);
    const entry = {dialog, trigger: button, scope: sidebar.dataset.appOrderScope, route: win.location.hash, applicationSignature: JSON.stringify(applications), handle: null};
    opened = entry;
    dialog.addEventListener("cancel", event => {event.preventDefault();close();});
    dialog.addEventListener("close", () => {if (opened === entry) close();});
    try {
      dialog.showModal();
      button.setAttribute("aria-expanded", "true");
      const handle = await mountUserManual(content, {applications, currentApplicationId: activeId});
      if (opened !== entry) {handle.dispose();return;}
      entry.handle = handle;
    } catch {
      if (opened !== entry) return;
      content.replaceChildren(status);
      status.textContent = "The user manual could not be loaded. Close it and try again.";
    }
  }

  function sync(sidebar) {
    const top = host.querySelector(".shell .top-actions");
    if (opened && (!sidebar || opened.scope !== sidebar.dataset.appOrderScope ||
        opened.route !== win.location.hash || !opened.trigger.isConnected ||
        opened.applicationSignature !== JSON.stringify(manualApplications(sidebar)))) close(false);
    if (!sidebar || !top) {
      trigger?.remove();
      trigger = null;
      return;
    }
    if (trigger?.parentElement === top) return;
    trigger?.remove();
    trigger = doc.createElement("button");
    trigger.type = "button";
    trigger.className = "aps-global-search-trigger aps-user-manual-trigger";
    trigger.setAttribute("aria-label", "User Manual");
    trigger.setAttribute("aria-haspopup", "dialog");
    trigger.setAttribute("aria-expanded", "false");
    trigger.title = "User Manual";
    trigger.innerHTML = '<span class="aps-global-search-trigger-icon" aria-hidden="true">' + sidebarIcon("file-text") + '</span><span class="aps-global-search-trigger-label">User Manual</span>';
    trigger.addEventListener("click", () => {void open(trigger);});
    const search = top.querySelector("[data-global-search-open]");
    if (search) search.after(trigger); else top.prepend(trigger);
  }

  const routeChanged = () => {if (opened && opened.route !== win.location.hash) close(false);};
  win.addEventListener("hashchange", routeChanged);
  win.addEventListener("popstate", routeChanged);
  return {
    sync,
    dispose() {
      close(false);
      trigger?.remove();
      win.removeEventListener("hashchange", routeChanged);
      win.removeEventListener("popstate", routeChanged);
    },
  };
}
