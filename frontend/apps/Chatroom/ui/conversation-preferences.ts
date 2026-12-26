import {
  count,
  flag,
  scope,
  timestamp,
  uuid,
  type ChatroomApi,
} from "./protocol.ts";

export type MuteDuration = -1 | 0 | 15 | 60 | 480 | 1440;
export type ConversationPreferenceAction =
  { kind: "mute"; minutes: MuteDuration } | { kind: "unread"; unread: boolean };
export interface ConversationPreferences {
  muteUntil: string | null;
  manualUnread: boolean;
  preferenceVersion: number;
}
export const MUTE_DURATIONS: ReadonlyArray<{
  minutes: MuteDuration;
  label: string;
}> = [
  { minutes: 15, label: "15 minutes" },
  { minutes: 60, label: "1 hour" },
  { minutes: 480, label: "8 hours" },
  { minutes: 1440, label: "24 hours" },
  { minutes: -1, label: "Until I turn it back on" },
];
export function parsePreferences(
  row: Record<string, unknown>,
): ConversationPreferences | undefined {
  if (row.preferenceVersion === undefined) return undefined;
  return {
    muteUntil:
      row.muteUntil === null
        ? null
        : row.muteUntil === "forever"
          ? "forever"
          : timestamp(row.muteUntil),
    manualUnread: flag(row.manualUnread),
    preferenceVersion: count(row.preferenceVersion),
  };
}
export function isConversationMuted(
  until: string | null | undefined,
  now = Date.now(),
): boolean {
  return (
    until === "forever" ||
    (typeof until === "string" && Date.parse(until) > now)
  );
}
export async function setConversationPreference(
  api: ChatroomApi,
  workspaceId: string,
  conversation: { id: string; preferences?: ConversationPreferences },
  action: ConversationPreferenceAction,
): Promise<ConversationPreferences> {
  const previous = conversation.preferences;
  if (!previous) throw new Error("Conversation preferences are unavailable.");
  if (action.kind === "unread" && action.unread === previous.manualUnread)
    return previous;
  if (
    action.kind === "mute" &&
    ![0, ...MUTE_DURATIONS.map((x) => x.minutes)].includes(action.minutes)
  )
    throw new Error("Invalid mute duration.");
  if (
    action.kind === "mute" &&
    ((action.minutes === 0 && previous.muteUntil === null) ||
      (action.minutes === -1 && previous.muteUntil === "forever"))
  )
    return previous;
  const response = scope(
    await api.rpc("chatroom_set_preference_v1", {
      p_workspace_id: uuid(workspaceId),
      p_conversation_id: uuid(conversation.id),
      p_action: action.kind,
      p_mute_minutes: action.kind === "mute" ? action.minutes : null,
      p_manual_unread: action.kind === "unread" ? action.unread : null,
      p_expected_version: previous.preferenceVersion,
    }),
    workspaceId,
  );
  const next = parsePreferences(response);
  const changed = flag(response.changed);
  if (
    !next ||
    response.conversationId !== conversation.id ||
    next.preferenceVersion < previous.preferenceVersion ||
    (changed && next.preferenceVersion !== previous.preferenceVersion + 1) ||
    (action.kind === "unread" && next.manualUnread !== action.unread) ||
    (action.kind === "mute" &&
      (action.minutes === 0
        ? next.muteUntil !== null
        : action.minutes === -1
          ? next.muteUntil !== "forever"
          : next.muteUntil === null || next.muteUntil === "forever"))
  )
    throw new Error("Invalid conversation preference confirmation.");
  return next;
}
