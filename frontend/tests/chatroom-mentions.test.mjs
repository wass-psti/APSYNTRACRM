import test from "node:test";
import assert from "node:assert/strict";
import {
  mentionCodePointOffset,
  parseMentionOccurrences,
} from "../apps/Chatroom/ui/mention-contract.ts";

const a = "20000000-0000-4000-8000-000000000001";
const b = "20000000-0000-4000-8000-000000000002";
const body = "😀 @José @José @José";
const first = { userId: a, displayName: "José", start: 2, length: 5 };
const second = { ...first, start: 8 };
const third = { ...first, userId: b, start: 14 };

test("Unicode caret offsets match PostgreSQL code points", () => {
  assert.equal(mentionCodePointOffset(body, 3), 2);
  assert.throws(() => mentionCodePointOffset(body, 1), /splits/);
  assert.throws(() => mentionCodePointOffset(body, -1), /caret/);
});

test("ordered occurrences preserve repeated and same-name identities", () => {
  assert.deepEqual(
    parseMentionOccurrences(body, [third, second, first]),
    [first, second, third],
  );
});

test("legacy messages and unselected email text have no mention", () => {
  assert.deepEqual(parseMentionOccurrences("x@example.com", undefined), []);
  assert.deepEqual(parseMentionOccurrences(body, []), []);
});

test("invalid identities, offsets, labels and overlap are rejected", () => {
  for (const occurrence of [
    { ...first, userId: "invalid" },
    { ...first, start: 3 },
    { ...first, length: 4 },
    { ...first, displayName: "Jose" },
    { ...first, start: -1 },
  ]) {
    assert.throws(() => parseMentionOccurrences(body, [occurrence]));
  }
  assert.throws(() => parseMentionOccurrences(body, [first, first]));
});
