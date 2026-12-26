import { count, items, record, text, uuid } from "./protocol.ts";

export const REACTIONS = [
  { kind: "love", emoji: "❤️", label: "Love" },
  { kind: "laugh", emoji: "😆", label: "Laugh" },
  { kind: "wow", emoji: "😮", label: "Wow" },
  { kind: "sad", emoji: "😢", label: "Sad" },
  { kind: "angry", emoji: "😠", label: "Angry" },
  { kind: "like", emoji: "👍", label: "Like" },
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
