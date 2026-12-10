import {
  mentionCodePointOffset,
  parseMentionOccurrences,
  type MentionOccurrence,
} from "./mention-contract.ts";

export interface MentionCandidate {
  id: string;
  name: string;
}

export interface MentionQuery {
  start: number;
  end: number;
  text: string;
}

export function findMentionQuery(
  body: string,
  caret: number,
  end = caret,
): MentionQuery | null {
  if (caret !== end) return null;
  const prefix = body.slice(0, caret);
  const match = /(?:^|\s)@([^@\n\r]*)$/.exec(prefix);
  if (!match) return null;
  return {
    start: prefix.lastIndexOf("@"),
    end: caret,
    text: match[1],
  };
}

export function mentionCandidates(
  participants: MentionCandidate[],
  userId: string,
  query: string,
) {
  const normalized = query.normalize("NFC").toLocaleLowerCase();
  return participants.filter(
    (person) =>
      person.id !== userId &&
      person.name.normalize("NFC").toLocaleLowerCase().includes(normalized),
  );
}

// A contiguous native edit ends at the current caret. If that edit cannot
// be located reliably, discard identities rather than attach them to new text.
export function reconcileMentionDraft(
  before: string,
  after: string,
  ranges: MentionOccurrence[],
  caret: number,
): MentionOccurrence[] {
  if (before === after) return ranges;
  const oldChars = Array.from(before);
  const newChars = Array.from(after);
  const delta = newChars.length - oldChars.length;
  let newEnd: number;
  try {
    newEnd = mentionCodePointOffset(after, caret);
  } catch {
    return [];
  }
  const oldEnd = newEnd - delta;
  if (
    oldEnd < 0 ||
    oldEnd > oldChars.length ||
    oldChars.slice(oldEnd).join("") !== newChars.slice(newEnd).join("")
  )
    return [];
  let start = 0;
  while (
    start < Math.min(oldEnd, newEnd) &&
    oldChars[start] === newChars[start]
  )
    start++;
  const retained = ranges.flatMap((range) => {
    if (range.start + range.length <= start) return [range];
    if (range.start >= oldEnd)
      return [{ ...range, start: range.start + delta }];
    return [];
  });
  return parseMentionOccurrences(after, retained);
}

export function insertMention(
  body: string,
  ranges: MentionOccurrence[],
  query: MentionQuery,
  person: MentionCandidate,
) {
  const start = mentionCodePointOffset(body, query.start);
  const end = mentionCodePointOffset(body, query.end);
  const label = "@" + person.name;
  const length = Array.from(label).length;
  const suffix = body.slice(query.end);
  const separator = suffix.startsWith(" ") ? "" : " ";
  const inserted = label + separator;
  const next = body.slice(0, query.start) + inserted + suffix;
  const delta = Array.from(inserted).length - (end - start);
  const retained = ranges.flatMap((range) => {
    if (range.start + range.length <= start) return [range];
    if (range.start >= end) return [{ ...range, start: range.start + delta }];
    return [];
  });
  return {
    body: next,
    ranges: parseMentionOccurrences(next, [
      ...retained,
      { userId: person.id, displayName: person.name, start, length },
    ]),
    caret: query.start + inserted.length + (separator ? 0 : 1),
  };
}

export function prepareMentionDraft(body: string, ranges: MentionOccurrence[]) {
  const trimmed = body.trim();
  const offset = Array.from(body.slice(0, body.length - body.trimStart().length))
    .length;
  return {
    body: trimmed,
    mentions: parseMentionOccurrences(
      trimmed,
      ranges.map((range) => ({ ...range, start: range.start - offset })),
    ),
  };
}
