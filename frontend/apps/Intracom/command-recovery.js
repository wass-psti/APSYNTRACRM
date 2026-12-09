import { isWorkspaceId } from "../../workspace-identity.js";

export function createCommandRecoveryStore({
  storage = null,
  workspaceId,
  userId,
} = {}) {
  const prefix =
    isWorkspaceId(workspaceId) && isWorkspaceId(userId)
      ? "intracom.pending-command:" + workspaceId + ":" + userId + ":"
      : "";
  const available =
    Boolean(prefix) &&
    typeof storage?.setItem === "function" &&
    typeof storage?.removeItem === "function" &&
    typeof storage?.key === "function";

  return {
    remember(requestId) {
      if (!available || !isWorkspaceId(requestId)) return false;
      try {
        storage.setItem(prefix + requestId, "1");
        return true;
      } catch {
        return false;
      }
    },

    pending() {
      if (!available) return [];
      try {
        const result = [];
        for (let index = 0; index < storage.length; index += 1) {
          const key = storage.key(index);
          if (!key || !key.startsWith(prefix)) continue;
          const requestId = key.slice(prefix.length);
          if (isWorkspaceId(requestId)) result.push(requestId);
        }
        return [...new Set(result)].sort();
      } catch {
        return [];
      }
    },

    clear(requestId) {
      if (!available || !isWorkspaceId(requestId)) return false;
      try {
        storage.removeItem(prefix + requestId);
        return true;
      } catch {
        return false;
      }
    },
  };
}

export function createBrowserCommandRecoveryStore({
  storage,
  workspaceId,
  userId,
} = {}) {
  let browserStorage = storage;
  if (browserStorage === undefined) {
    try {
      browserStorage = globalThis.localStorage;
    } catch {
      browserStorage = null;
    }
  }

  return createCommandRecoveryStore({
    storage: browserStorage,
    workspaceId,
    userId,
  });
}
