import test from "node:test";
import assert from "node:assert/strict";
import {
  adjacentNamePairs,
  randomizedRoster,
  randomizeRoster,
} from "../src/roster-order.ts";
import {
  initial,
  commit,
  eligible,
  configureRecipients,
  draw,
} from "../src/selection.ts";

function entries(counts) {
  return counts.flatMap((count, name) =>
    Array.from({ length: count }, (_, i) => ({
      id: name + ":" + i,
      name: name === 0 && i % 2 ? "  PERSON 0 " : "Person " + name,
      ticket: String(i + 1),
      excluded: false,
    })),
  );
}

function* partitions(n, maximum = n) {
  if (!n) {
    yield [];
    return;
  }
  for (let i = Math.min(n, maximum); i > 0; i--)
    for (const rest of partitions(n - i, i)) yield [i, ...rest];
}

test("circular adjacency is mathematically minimal for every partition through 20 tickets", () => {
  let cases = 0;
  for (let n = 2; n <= 20; n++)
    for (const counts of partitions(n)) {
      const before = entries(counts);
      const result = randomizedRoster(before);
      assert.equal(adjacentNamePairs(result), Math.max(0, 2 * counts[0] - n));
      assert.deepEqual(
        result.map((p) => p.id).sort(),
        before.map((p) => p.id).sort(),
      );
      assert.notDeepEqual(result, before);
      cases++;
    }
  assert(cases > 2000);
  assert.deepEqual(randomizedRoster([]), []);
  assert.equal(adjacentNamePairs(randomizedRoster(entries([1]))), 0);
});

test("20,000 tickets, identities and eligibility preserved, no circular adjacency", () => {
  const r = initial();
  r.people = entries([8000, 6000, 4000, 2000]);
  const before = structuredClone(r.people);
  assert.equal(
    randomizeRoster(r),
    "Randomized 20000 entries · no adjacent names",
  );
  assert.equal(adjacentNamePairs(r.people), 0);
  assert.deepEqual(
    r.people.toSorted((a, b) => a.id.localeCompare(b.id)),
    before.toSorted((a, b) => a.id.localeCompare(b.id)),
  );
  assert.equal(eligible(r).length, 20000);
});

test("randomizing only changes roster order and uses the existing transaction lock", (t) => {
  let now = 100;
  t.mock.method(Date, "now", () => now);
  const r = initial();
  r.people = entries([4, 3, 3]);
  configureRecipients(r, ["0:0", "1:0", ""]);
  commit(r, r.revision, draw);
  const before = structuredClone(r);
  assert.throws(() => commit(r, r.revision, randomizeRoster), /Wait/);
  assert.deepEqual(r, before);
  now += 9000;
  const oldRevision = r.revision;
  commit(r, oldRevision, randomizeRoster);
  assert.deepEqual(r.history, before.history);
  assert.deepEqual(r.prizes, before.prizes);
  assert.deepEqual(
    eligible(r)
      .map((p) => p.id)
      .sort(),
    eligible(before)
      .map((p) => p.id)
      .sort(),
  );
  assert.throws(() => commit(r, oldRevision, randomizeRoster), /Another tab/);
});
