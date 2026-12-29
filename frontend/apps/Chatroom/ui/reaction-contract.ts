import { count, items, record, text, uuid } from "./protocol.ts";

export const REACTIONS = [
  { kind: "love", emoji: "❤️", label: "Love" },
  { kind: "laugh", emoji: "😆", label: "Laugh" },
  { kind: "wow", emoji: "😮", label: "Wow" },
  { kind: "sad", emoji: "😢", label: "Sad" },
  { kind: "angry", emoji: "😠", label: "Angry" },
  { kind: "like", emoji: "👍", label: "Like" },
  { kind: "celebrate", emoji: "🎉", label: "Celebrate" },
  { kind: "thanks", emoji: "🙏", label: "Thanks" },
  { kind: "check", emoji: "✅", label: "Check" },
  { kind: "clap", emoji: "👏", label: "Clap" },
  { kind: "fire", emoji: "🔥", label: "Fire" },
  { kind: "think", emoji: "🤔", label: "Think" },
] as const;
export type ReactionKind = (typeof REACTIONS)[number]["kind"];
export interface ReactionState {
  version: number;
  entries: { userId: string; name: string; reaction: ReactionKind }[];
}

export function reactionKind(value: unknown): ReactionKind {
  if (!REACTIONS.some(({ kind }) => kind === value))
    throw new Error("Invalid Chatroom reaction.");
  return value as ReactionKind;
}

export function parseReactionState(value: unknown): ReactionState {
  const row = record(value);
  const entries = items(row.entries).map((value) => {
    const entry = record(value);
    return {
      userId: uuid(entry.userId),
      name: text(entry.name),
      reaction: reactionKind(entry.reaction),
    };
  });
  if (new Set(entries.map((entry) => entry.userId)).size !== entries.length)
    throw new Error("Duplicate Chatroom reaction actor.");
  return { version: count(row.version), entries };
}

export function ownReaction(state: ReactionState, userId: string) {
  return (
    state.entries.find((entry) => entry.userId === userId)?.reaction ?? null
  );
}

export interface PendingOwnReaction {
  userId: string;
  expected: ReactionKind | null;
  desired: ReactionKind | null;
}
export function pendingReactionEntries(
  state: ReactionState,
  userId: string,
  pending: PendingOwnReaction | null,
): ReactionState["entries"] {
  if (
    !pending ||
    pending.userId !== userId ||
    ownReaction(state, userId) !== pending.expected ||
    pending.expected === pending.desired
  )
    return state.entries;
  if (!pending.desired)
    return state.entries.filter((entry) => entry.userId !== userId);
  const desired = pending.desired;
  if (pending.expected)
    return state.entries.map((entry) =>
      entry.userId === userId ? { ...entry, reaction: desired } : entry,
    );
  return [...state.entries, { userId, name: "You", reaction: desired }];
}
