import {
  count,
  flag,
  items,
  record,
  scope,
  text,
  uuid,
  type ChatroomApi,
} from "./protocol.ts";
import { reactionKind, type ReactionKind } from "./reaction-contract.ts";
export const THEMES = [
  { key: "default", label: "APSYNTRA", color: "#185bd8" },
  { key: "ocean", label: "Ocean", color: "#13578e" },
  { key: "violet", label: "Violet", color: "#6435a2" },
  { key: "rose", label: "Rose", color: "#9a315c" },
  { key: "teal", label: "Teal", color: "#14695d" },
  { key: "twilight", label: "Twilight gradient", color: "#38447f" },
] as const;
export type Theme = (typeof THEMES)[number]["key"];
export const DEFAULT_SHORTCUTS: ReactionKind[] = [
  "love",
  "laugh",
  "wow",
  "sad",
  "angry",
  "like",
];
export interface Customization {
  theme: Theme;
  quickEmoji: ReactionKind;
  nicknames: Record<string, string>;
  version: number;
  shortcuts: ReactionKind[];
  shortcutVersion: number;
}
export type Action =
  | { action: "theme"; value: Theme }
  | { action: "emoji"; value: ReactionKind }
  | { action: "nickname"; value: { id: string; nickname: string } }
  | { action: "shortcuts"; value: ReactionKind[] };
export function parseCustomization(
  value: unknown,
  workspace: string,
  conversation: string,
): Customization {
  const row = scope(value, workspace);
  if (
    row.conversationId !== conversation ||
    !THEMES.some((t) => t.key === row.theme)
  )
    throw Error("Invalid conversation customization.");
  const shortcuts = items(row.shortcuts).map(reactionKind);
  if (shortcuts.length !== 6 || new Set(shortcuts).size !== 6)
    throw Error("Invalid reaction shortcuts.");
  const nicknames: Record<string, string> = {};
  for (const [id, name] of Object.entries(record(row.nicknames))) {
    const label = text(name);
    if ([...label].length > 80 || /[\u0000-\u001f\u007f]/u.test(label))
      throw Error("Invalid conversation nickname.");
    nicknames[uuid(id)] = label;
  }
  return {
    theme: row.theme as Theme,
    quickEmoji: reactionKind(row.quickEmoji),
    nicknames,
    version: count(row.version),
    shortcuts,
    shortcutVersion: count(row.shortcutVersion),
  };
}
export function isUnchanged(state: Customization, change: Action) {
  switch (change.action) {
    case "theme":
      return state.theme === change.value;
    case "emoji":
      return state.quickEmoji === change.value;
    case "nickname":
      return (
        (state.nicknames[change.value.id] || "") ===
        change.value.nickname.trim()
      );
    case "shortcuts":
      return state.shortcuts.every((v, i) => v === change.value[i]);
  }
}
export function swapShortcut(
  shortcuts: ReactionKind[],
  index: number,
  value: ReactionKind,
) {
  const next = [...shortcuts],
    previous = next.indexOf(value);
  if (previous >= 0) next[previous] = next[index];
  next[index] = value;
  return next;
}
export function mergeCustomization(
  current: Customization | null,
  incoming: Customization,
): Customization {
  if (!current) return incoming;
  const shared = current.version > incoming.version ? current : incoming;
  const personal =
    current.shortcutVersion > incoming.shortcutVersion ? current : incoming;
  if (
    shared.version === current.version &&
    personal.shortcutVersion === current.shortcutVersion &&
    shared.theme === current.theme &&
    shared.quickEmoji === current.quickEmoji &&
    JSON.stringify(shared.nicknames) === JSON.stringify(current.nicknames) &&
    personal.shortcuts.every((v, i) => v === current.shortcuts[i])
  )
    return current;
  return {
    ...shared,
    shortcuts: personal.shortcuts,
    shortcutVersion: personal.shortcutVersion,
  };
}
export async function getCustomization(
  api: ChatroomApi,
  workspace: string,
  conversation: string,
) {
  return parseCustomization(
    await api.rpc("chatroom_get_customization_v1", {
      p_workspace_id: uuid(workspace),
      p_conversation_id: uuid(conversation),
    }),
    workspace,
    conversation,
  );
}
export async function changeCustomization(
  api: ChatroomApi,
  workspace: string,
  conversation: string,
  state: Customization,
  change: Action,
) {
  if (isUnchanged(state, change)) return state;
  const response = await api.rpc("chatroom_set_customization_v1", {
    p_workspace_id: uuid(workspace),
    p_conversation_id: uuid(conversation),
    p_action: change.action,
    p_value: change.value,
    p_expected_version:
      change.action === "shortcuts" ? state.shortcutVersion : state.version,
  });
  flag(record(response).changed);
  const confirmed = parseCustomization(response, workspace, conversation);
  if (!isUnchanged(confirmed, change))
    throw new Error(
      "Customization confirmation did not match the requested change.",
    );
  return confirmed;
}
