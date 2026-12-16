/** CP02 — workspace-aware application navigation and route ownership.
 * This is presentation/routing metadata only. It does not grant or deny server
 * permissions; existing signed APIs remain authoritative for application data.
 */
import {DDA_APPLICATION} from "./dda-release.js?v=cp-crm-sidebar-label-02a-20261205";
import {
  WORK_MANAGEMENT_APPLICATIONS,
  WORK_MANAGEMENT_BOARD_IDS,
  applicationsForWorkspace,normalizeAuxiliaryApplicationAccess,
} from "./workspace-application-ownership.js?v=cp-chatroom-01a-20261207";
import {
  isWorkspaceId,
  WORK_MANAGEMENT_WORKSPACE_ID,
} from "./workspace-identity.js";

export const APPLICATION_ICONS = Object.freeze({
  "fm1-ticketing": "ticket",
  timetracker: "clock",
  fueltrans: "headset",
  orders: "clipboard-list",
  frt: "wallet",
  fueltrack: "fuel",
  tradelink: "link",
  "paseo-de-lomboy": "map-pin",
  talkbox: "message-square",
  chatroom: "message-circle",
  intracom: "messages-square",
  inventory: "archive",
  "project-leads": "clipboard-list",
  materials: "package-search",
  "daily-department-activity": "list-checks",
  tools: "wrench",
  toolbox: "wrench",
  evaluation: "clipboard-check",
  charter: "compass",
  aims: "building-2",
});

function routeParts(hash) {
  const path = String(hash || "").split("?")[0];
  return path.replace(/^#\/?/, "").split("/").filter(Boolean);
}

function applicationMatchesRoute(application, parts) {
  if (!application || !Array.isArray(parts) || parts.length === 0) return false;

  if (application.routeKind === "board") {
    return (
      parts[0] === "boards" && parts[1]?.toLowerCase() === application.boardId
    );
  }

  if (
    application.boardId &&
    parts[0] === "boards" &&
    parts[1]?.toLowerCase() === application.boardId
  ) {
    return true;
  }

  const routeSection = String(application.route || "")
    .replace(/^#\/?/, "")
    .split("/")[0];
  return !!routeSection && parts[0] === routeSection;
}

/** Find a registered application route, including nested record/deep links. */
export function applicationForWorkspaceRoute(hash) {
  const parts = routeParts(hash);
  if (parts.length === 0) return null;
  return (
    WORK_MANAGEMENT_APPLICATIONS.find((application) =>
      applicationMatchesRoute(application, parts),
    ) || (applicationMatchesRoute(DDA_APPLICATION, parts) ? DDA_APPLICATION : null)
  );
}

/**
 * A known application route is usable only in its owning workspace. Unknown
 * and ordinary CRM routes remain unchanged. This is not an authorization check.
 */
export function workspaceApplicationRouteAccess(hash, workspaceId) {
  const application = applicationForWorkspaceRoute(hash);
  if (!application) {
    return Object.freeze({
      status: "NOT_APPLICATION_ROUTE",
      allowed: true,
      application: null,
    });
  }

  const allowed =
    isWorkspaceId(workspaceId) &&
    workspaceId.toLowerCase() === application.ownerWorkspaceId;
  return Object.freeze({
    status: allowed ? "OWNER_WORKSPACE" : "WORKSPACE_MISMATCH",
    allowed,
    application,
    applicationId: application.id,
    ownerWorkspaceId: application.ownerWorkspaceId,
    workspaceId: isWorkspaceId(workspaceId) ? workspaceId.toLowerCase() : null,
  });
}

/**
 * Resolve the application section for the active workspace.
 * Board-backed entries appear only when their canonical board is in the
 * current signed workspace catalog. Native routes retain their existing links.
 */
export function workspaceApplicationsForNavigation(workspaceId, boards = [], {materialAccess=null,orderIntakeAccess=null,projectLeadsAccess=false,auxiliaryAccess=null}={}) {
  if (
    !isWorkspaceId(workspaceId) ||
    workspaceId.toLowerCase() !== WORK_MANAGEMENT_WORKSPACE_ID
  ) {
    return Object.freeze([]);
  }

  const signedAuxiliaryAccess=normalizeAuxiliaryApplicationAccess(auxiliaryAccess);
  const boardIds = new Set(
    (Array.isArray(boards) ? boards : [])
      .map((board) => String(board?.id || "").toLowerCase())
      .filter(Boolean),
  );

  const visible = applicationsForWorkspace(workspaceId).filter(
    (application) => {
      // TalkBox is the sole issue-management navigation entry. Keep the
      // Toolbox board registered for its existing data, routes and dependency.
      if (application.id === "toolbox") return false;
      if (signedAuxiliaryAccess?.[application.id]===false) return false;
      if (application.id === "project-leads") return projectLeadsAccess === true;
      if (application.id === "materials" && typeof materialAccess === "boolean") return materialAccess;
      if (application.id === "orders" && typeof orderIntakeAccess === "boolean") return orderIntakeAccess;
      if (application.routeKind === "board" || application.id === "orders" || application.id === "materials" || application.id === "tools" || application.id === "evaluation")
        return boardIds.has(application.boardId);
      if (application.requiresBoardModuleKey) {
        const dependencyBoardId =
          WORK_MANAGEMENT_BOARD_IDS[application.requiresBoardModuleKey];
        return !!dependencyBoardId && boardIds.has(dependencyBoardId);
      }
      return true;
    },
  );

  return Object.freeze(
    visible.map((application) => {
      const href =
        application.routeKind === "board"
          ? application.route.replace(":boardId", application.boardId)
          : application.route;
      const navigationKey =
        application.routeKind === "board"
          ? `recent:${application.boardId}`
          : String(application.route).replace(/^#\/?/, "").split("/")[0];
      if (!APPLICATION_ICONS[application.id]) {
        throw new Error(`Missing Lucide icon mapping for ${application.id}.`);
      }
      return Object.freeze({
        ...application,
        href,
        navigationKey,
        icon: APPLICATION_ICONS[application.id],
      });
    }),
  );
}
