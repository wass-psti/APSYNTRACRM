import { createCrmRuntime } from "../../../react/platform/crm-runtime.ts";
import { mountReactHost } from "../../../react/host/mount-react-host.js";
import { TimeTrackerApp } from "./TimeTrackerApp.js";

export function mountTimeTrackerReactHost(
  container,
  { auth, api, userId, workspaceId, html = "" } = {},
) {
  if (!container || typeof container !== "object") {
    throw new TypeError("A TimeTracker React host container is required.");
  }

  if (
    !auth ||
    !api ||
    typeof userId !== "string" ||
    !userId ||
    typeof workspaceId !== "string" ||
    !workspaceId ||
    auth.isSignedIn !== true ||
    auth.userId !== userId
  ) {
    throw new Error("The existing signed CRM runtime is unavailable.");
  }

  const runtime = createCrmRuntime({
    auth,
    api,
    workspace: { userId, workspaceId },
  });

  return mountReactHost(container, TimeTrackerApp, {
    runtime,
    html: typeof html === "string" ? html : "",
  });
}
