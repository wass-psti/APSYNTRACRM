import type { AuthClientPort } from "../../../react/platform/contracts.ts";
import { count, uuid, type ChatroomApi } from "./protocol.ts";
import {
  uploadChatroomAvatar,
  discardChatroomAvatar,
} from "./media-service.ts";
import {
  groupAvatarPath,
  parseGroupIdentityResult,
  validGroupTitle,
  validateGroupAvatar,
} from "./group-identity-contract.ts";

export type GroupIdentityAction =
  | { kind: "rename"; title: string }
  | { kind: "avatar"; file: File; clientId: string }
  | { kind: "remove-avatar" };

export async function saveGroupIdentity(
  api: ChatroomApi,
  auth: AuthClientPort,
  workspace: string,
  conversation: string,
  expectedVersion: number,
  action: GroupIdentityAction,
) {
  workspace = uuid(workspace);
  conversation = uuid(conversation);
  const actor = auth.userId;
  if (!actor || !auth.isSignedIn) throw new Error("Sign in to edit the group.");
  const args = {
    p_workspace_id: workspace,
    p_conversation_id: conversation,
    p_expected_version: count(expectedVersion),
    p_action: action.kind,
  };
  let details: Record<string, unknown> = {};
  let expectedPath: string | null = null;
  if (action.kind === "rename")
    details = { p_title: validGroupTitle(action.title) };
  if (action.kind === "avatar") {
    const meta = validateGroupAvatar(action.file);
    expectedPath = groupAvatarPath(
      workspace,
      conversation,
      actor,
      action.clientId,
    );
    await uploadChatroomAvatar(
      auth,
      expectedPath,
      action.file,
      meta.contentType,
    );
    details = {
      p_client_id: uuid(action.clientId),
      p_content_type: meta.contentType,
      p_size_bytes: meta.sizeBytes,
    };
  }
  if (auth.userId !== actor || !auth.isSignedIn)
    throw new Error("CRM session changed.");
  const result = parseGroupIdentityResult(
    await api.rpc("chatroom_set_group_identity_v1", { ...args, ...details }),
    workspace,
    conversation,
  );
  if (auth.userId !== actor || !auth.isSignedIn)
    throw new Error("CRM session changed.");
  if (
    (action.kind === "rename" && result.title !== details.p_title) ||
    (action.kind === "avatar" &&
      result.identity.avatar?.objectPath !== expectedPath) ||
    (action.kind === "remove-avatar" && result.identity.avatar !== null)
  )
    throw new Error("Group identity confirmation did not match your update.");
  return result;
}

/** Discard only an unregistered immutable upload owned by this signed actor.
 * If confirmation was lost after commit, Storage denies deletion of the current photo.
 */
export async function discardPendingGroupAvatar(
  auth: AuthClientPort,
  workspace: string,
  conversation: string,
  clientId: string,
) {
  if (!auth.userId || !auth.isSignedIn) return;
  await discardChatroomAvatar(
    auth,
    groupAvatarPath(workspace, conversation, auth.userId, clientId),
  );
}
