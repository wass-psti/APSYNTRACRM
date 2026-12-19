const moduleId = 'fund-released-tracker';

/** Read exactly the signed app identity; no board object or permission is inferred. */
export async function readFundTrackerRouteContext({ auth, api, currentContext }) {
  const userId = auth.userId;
  const accessToken = auth.accessToken;
  const workspaceId = currentContext()?.workspace_id;
  const isCurrent = () => auth.isSignedIn && auth.userId === userId &&
    auth.accessToken === accessToken && currentContext()?.user_id === userId &&
    currentContext()?.workspace_id === workspaceId;
  if (!userId || !accessToken || !workspaceId || !isCurrent())
    throw new Error('Signed Fund Tracker workspace is unavailable.');
  const context = await api.rpc('native_fund_tracker_context');
  if (!isCurrent() || context?.contract !== 'native-app-context-v1' ||
      context.moduleId !== moduleId || context.userId !== userId ||
      context.workspaceId !== workspaceId || typeof context.role !== 'string' || !context.role)
    throw new Error('Signed Fund Tracker context changed or is unavailable.');
  return Object.freeze({ userId, workspaceId, accessToken });
}
