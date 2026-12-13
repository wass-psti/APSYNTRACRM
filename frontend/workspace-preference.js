/** Account-specific last-selected workspace preference and browser cache. */
const PREFIX = "apsyntra.crm.workspace.preference.v1:";
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function validUuid(value) {
  return typeof value === "string" && UUID.test(value);
}
function browserStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function workspacePreferenceKey(userId) {
  if (!validUuid(userId)) return null;
  return PREFIX + userId.toLowerCase();
}

export function readWorkspacePreference(userId, storage = browserStorage()) {
  const key = workspacePreferenceKey(userId);
  if (!key || !storage) return null;
  try {
    const workspaceId = storage.getItem(key);
    return validUuid(workspaceId) ? workspaceId.toLowerCase() : null;
  } catch {
    return null;
  }
}

export function writeWorkspacePreference(
  userId,
  workspaceId,
  storage = browserStorage(),
) {
  const key = workspacePreferenceKey(userId);
  if (!key || !validUuid(workspaceId) || !storage) return false;
  try {
    storage.setItem(key, workspaceId.toLowerCase());
    return true;
  } catch {
    return false;
  }
}

export function watchWorkspacePreference({
  onChange,
  window = globalThis.window,
} = {}) {
  if (
    typeof onChange !== "function" ||
    typeof window?.addEventListener !== "function"
  )
    return () => {};
  const handleStorage = (event) => {
    if (
      typeof event?.key !== "string" ||
      !event.key.startsWith(PREFIX) ||
      typeof event.newValue !== "string" ||
      !validUuid(event.newValue)
    )
      return;
    const userId = event.key.slice(PREFIX.length);
    if (!validUuid(userId)) return;
    onChange({
      userId: userId.toLowerCase(),
      workspaceId: event.newValue.toLowerCase(),
    });
  };
  window.addEventListener("storage", handleStorage);
  return () => window.removeEventListener("storage", handleStorage);
}

export { validUuid as isWorkspacePreferenceUuid };

// User-editable metadata is only a hint. Signed membership and activation
// are still checked by the workspace lifecycle on every restore.
const ACCOUNT_KEY = "apsyntra_workspace_v1";
const pendingWrites = new WeakMap();

function accountChoice(user, actor) {
  const value = user?.user_metadata?.[ACCOUNT_KEY];
  return user?.id === actor && validUuid(value) ? value.toLowerCase() : null;
}

/** Called once after a confirmed explicit selection, never during restore. */
export async function syncWorkspacePreference(auth, actor, workspaceId) {
  if (
    !validUuid(actor) ||
    !validUuid(workspaceId) ||
    !auth?.isSignedIn ||
    auth.userId !== actor
  )
    return false;
  const choice = workspaceId.toLowerCase();
  async function write() {
    if (!auth.isSignedIn || auth.userId !== actor || !auth.accessToken)
      return false;
    try {
      const user = await auth.call("/auth/v1/user", {
        method: "PUT",
        accessToken: auth.accessToken,
        body: { data: { [ACCOUNT_KEY]: choice } },
      });
      return (
        auth.isSignedIn &&
        auth.userId === actor &&
        accountChoice(user, actor) === choice
      );
    } catch {
      // Timeout may follow a successful write. Do not replay it.
      return false;
    }
  }

  // A slower first write must not overwrite a later switch on this client.
  const previous = pendingWrites.get(auth);
  const pending = previous ? previous.then(write) : write();
  pendingWrites.set(auth, pending);
  try {
    return await pending;
  } finally {
    if (pendingWrites.get(auth) === pending) pendingWrites.delete(auth);
  }
}

/** Restore a saved choice through the existing signed workspace lifecycle. */
export async function restoreWorkspacePreference({
  auth,
  lifecycle,
  api,
  storage = browserStorage(),
} = {}) {
  const actor = auth?.userId;
  const local = readWorkspacePreference(actor, storage);
  const preferred = accountChoice(auth?.session?.user, actor) ?? local;
  if (!auth?.isSignedIn || !actor || !preferred)
    return { status: "NO_PREFERENCE" };
  function finish(status) {
    if (!auth.isSignedIn || auth.userId !== actor)
      return { status: "UNAVAILABLE" };
    if (
      preferred !== local &&
      readWorkspacePreference(actor, storage) === local
    )
      writeWorkspacePreference(actor, preferred, storage);
    return { status };
  }
  let catalog;
  try {
    catalog = await lifecycle?.discover?.();
  } catch (error) {
    return { status: "UNAVAILABLE", error };
  }
  if (
    !auth.isSignedIn ||
    auth.userId !== actor ||
    catalog?.status !== "SIGNED_MEMBER_DISCOVERY" ||
    !Array.isArray(catalog.rows)
  )
    return { status: "UNAVAILABLE" };
  const active = catalog.rows.filter(
    (row) => row.active === true && row.verifiedScope === "SIGNED_MEMBER_RPC",
  );
  if (active.length !== 1) return { status: "UNAVAILABLE" };
  if (active[0].id === preferred) return finish("ALREADY_ACTIVE");
  const target = catalog.rows.find(
    (row) =>
      row.id === preferred &&
      row.active === false &&
      row.verifiedScope === "SIGNED_MEMBER_RPC",
  );
  if (!target) return { status: "PREFERENCE_UNAVAILABLE" };
  try {
    const receipt = await lifecycle.select(preferred, active[0].id);
    return receipt?.workspaceId === preferred &&
      receipt?.previousWorkspaceId === active[0].id &&
      receipt?.switched === true
      ? finish("RESTORED")
      : { status: "UNCONFIRMED" };
  } catch (error) {
    // A timeout may follow a committed selection. Read back once; never retry
    // the potentially committed selection RPC automatically.
    const confirmed = await Promise.resolve()
      .then(() => api?.context?.())
      .catch(() => null);
    if (confirmed?.user_id === actor && confirmed?.workspace_id === preferred)
      return finish("RESTORED_AFTER_READBACK");
    return { status: "FALLBACK", error };
  }
}
