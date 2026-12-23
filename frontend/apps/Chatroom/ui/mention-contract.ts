import { count, items, record, text, uuid } from "./protocol.ts";

export interface MentionOccurrence {
  userId: string;
  displayName: string;
  start: number;
  length: number;
}

export interface UnreadMention {
  messageId: string;
  sequence: number;
  introducedRevision: number;
}

// JavaScript carets are UTF-16 offsets; PostgreSQL counts Unicode code points.
export function mentionCodePointOffset(body: string, caret: number): number {
  if (!Number.isInteger(caret) || caret < 0 || caret > body.length)
    throw new Error("Invalid mention caret.");
  const prefix = body.slice(0, caret);
  const before = body.charCodeAt(caret - 1);
  const after = body.charCodeAt(caret);
  if (
    before >= 0xd800 &&
    before <= 0xdbff &&
    after >= 0xdc00 &&
    after <= 0xdfff
  )
    throw new Error("Mention caret splits a Unicode character.");
  return Array.from(prefix).length;
}

// Ranges refer to the exact normalized body sent to the server.
export function parseMentionOccurrences(
  body: string,
  value: unknown,
): MentionOccurrence[] {
  if (value == null) return [];
  const chars = Array.from(body);
  const ranges = items(value)
    .map((entry) => {
      const row = record(entry);
      return {
        userId: uuid(row.userId).toLowerCase(),
        displayName: text(row.displayName),
        start: count(row.start),
        length: count(row.length),
      };
    })
    .sort((a, b) => a.start - b.start);
  let end = 0;
  for (const range of ranges) {
    const label = "@" + range.displayName;
    if (
      range.start < end ||
      range.length !== Array.from(label).length ||
      range.start + range.length > chars.length ||
      chars.slice(range.start, range.start + range.length).join("") !== label
    )
      throw new Error("Invalid or overlapping mention range.");
    end = range.start + range.length;
  }
  return ranges;
}
