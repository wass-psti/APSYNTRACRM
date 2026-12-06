import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import {
  createReactHostAdapter,
} from "../../../react/host/create-react-host-adapter.js";
import { createCrmRuntime } from "../../../react/platform/crm-runtime.ts";
import { TimeTrackerApp } from "./TimeTrackerApp.js";

const mountTimeTrackerReactRoot = createReactHostAdapter({
  createElement,
  createRoot,
  flushSync,
});

export function mountTimeTrackerReactHost(
  container,
  {
    auth,
    api,
    userId,
    workspaceId,
    html = "",
    overview = null,
    access = null,
    now = new Date(),
    filters = {},
  } = {},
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

  return mountTimeTrackerReactRoot(container, TimeTrackerApp, {
    runtime,
    html: typeof html === "string" ? html : "",
    overview,
    access,
    now,
    filters,
  });
}
