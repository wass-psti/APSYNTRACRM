import { count, items, record, text, uuid } from "./protocol.ts";

// Explicit fallback for older clients and search contexts.
export const POLL_BODY_PREFIX = "Poll: ";

export interface PollVote {
  userId: string;
  name: string;
  choice: number;
}
export interface PollState {
  version: number;
  options: string[];
  votes: PollVote[];
}

export function pollDraft(question: string, options: string[]) {
  const trimmed = question.trim();
  const choices = options.map((option) => option.trim());
  if (
    !trimmed ||
    [...trimmed].length > 500 ||
    choices.length < 2 ||
    choices.length > 10 ||
    choices.some((choice) => !choice || [...choice].length > 120) ||
    new Set(choices.map((choice) => choice.toLowerCase())).size !==
      choices.length
  )
    throw new Error("Enter a question and 2–10 unique answer options.");
  return { question: trimmed, options: choices };
}

export function pollChoice(value: unknown, length = 10) {
  const choice = count(value);
  if (!choice || choice > length) throw new Error("Invalid poll option.");
  return choice;
}

export function parsePollState(value: unknown): PollState {
  const row = record(value);
  const options = items(row.options).map(text);
  // A server projection is never normalized silently.
  if (
    options.length < 2 ||
    options.length > 10 ||
    options.some(
      (option) => option !== option.trim() || [...option].length > 120,
    ) ||
    new Set(options).size !== options.length
  )
    throw new Error("Invalid poll option data.");
  const votes = items(row.votes).map((value) => {
    const vote = record(value);
    return {
      userId: uuid(vote.userId),
      name: text(vote.name),
      choice: pollChoice(vote.choice, options.length),
    };
  });
  const version = count(row.version);
  if (
    new Set(votes.map((vote) => vote.userId)).size !== votes.length ||
    version < votes.length
  )
    throw new Error("Inconsistent poll votes.");
  return { options, votes, version };
}

export function ownVote(poll: PollState, userId: string) {
  return poll.votes.find((vote) => vote.userId === userId)?.choice ?? null;
}
