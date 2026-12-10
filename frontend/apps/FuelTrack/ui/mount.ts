import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { createReactHostAdapter } from "../../../react/host/create-react-host-adapter.js";
import { FuelTrackApp } from "./FuelTrackApp";
import type { FuelTrackReactScreen } from "./types";

const mountFuelTrackReactRoot = createReactHostAdapter({
  createElement,
  createRoot,
  flushSync,
});

type SignedAuth = {
  isSignedIn: boolean;
  userId: string;
};

type MountOptions = {
  auth: SignedAuth;
  api: unknown;
  userId: string;
  workspaceId: string;
  screen: FuelTrackReactScreen;
};

export function mountFuelTrackReactHost(
  container: Element,
  { auth, api, userId, workspaceId, screen }: MountOptions,
) {
  if (!container || typeof container !== "object") {
    throw new TypeError("A FuelTrack React host container is required.");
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

  return mountFuelTrackReactRoot(container, FuelTrackApp, { screen });
}
