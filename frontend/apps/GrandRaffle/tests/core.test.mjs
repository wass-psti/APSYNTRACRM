import test from "node:test";
import assert from "node:assert/strict";
import {
  commit,
  configureRecipients,
  recipientIssue,
  draw,
  eligible,
  initial,
  randomIndex,
  reset,
} from "../src/selection.ts";
import { addRows, csv, parse, pasteRows } from "../src/csv.ts";
import { landing } from "../src/geometry.ts";
test("rejects biased tail, no weak fallback", (t) => {
  const inputs = [4294967295, 4];
  t.mock.method(crypto, "getRandomValues", (a) => {
    a[0] = inputs.shift();
    return a;
  });
  assert.equal(randomIndex(3), 1);
  assert.equal(inputs.length, 0);
  const d = Object.getOwnPropertyDescriptor(globalThis, "crypto");
  try {
    Object.defineProperty(globalThis, "crypto", {
      value: undefined,
      configurable: true,
    });
    assert.throws(() => randomIndex(4), /Secure/);
  } finally {
    Object.defineProperty(globalThis, "crypto", d);
  }
});
test("center alignment across small and large pools", () => {
  for (const n of [1, 2, 3, 7, 200, 10001])
    for (let i = 0; i < n; i++)
      assert(Math.abs(landing(i, n) + ((i + 0.5) * 360) / n - 2880) < 1e-9);
});
test("normalization and spreadsheet safety", () => {
  const r = initial();
  assert.equal(
    addRows(parse('Name,Ticket\n"Á, Li",1\n"Á,   LI",1\n,\n"Á, Li",2'))(r),
    "2 added · 2 skipped",
  );
  for (const s of ["=SUM(1)", "  +5", "-1", "@x", "＝3"])
    assert(csv([[s]]).includes("'" + s));
});
test("snapshot, lock, stale reset and stale draw", (t) => {
  t.mock.method(Date, "now", () => 100);
  const r = initial();
  addRows([["A"], ["B"], ["C", "", "yes"]])(r);
  commit(r, "empty", draw);
  const saved = r.history[0];
  assert.equal(eligible(r).length, 1);
  r.repeat = true;
  assert.equal(eligible(r).length, 2);
  const before = r.revision;
  assert.throws(() => commit(r, before, reset), /Wait/);
  assert.throws(() => commit(r, before, draw), /Wait/);
  assert.throws(() => commit(r, "empty", draw), /Another/);
  r.people[0].excluded = true;
  assert(!saved.pool[0].excluded);
  Date.now.mock.mockImplementation(() => 9000);
  commit(r, before, reset);
  assert.throws(() => commit(r, before, draw), /Another/);
  assert.equal(eligible(r).length, 1);
  assert(r.repeat);
  assert.equal(r.history.length, 0);
});

test("configurable prizes support zero, one, and more than three draws", (t) => {
  let now = 100;
  t.mock.method(Date, "now", () => now);
  const r = initial();
  assert.deepEqual(
    r.prizes.map((prize) => prize.title),
    ["Third Prize", "Second Prize", "First Prize"],
  );
  r.people = Array.from({ length: 6 }, (_, i) => ({
    id: "entrant-" + i,
    name: "Entrant " + i,
    ticket: String(i + 1),
    excluded: false,
  }));
  r.repeat = true;
  const originalFirst = structuredClone(r.prizes[0]);
  r.prizes.push(
    { id: "fourth", title: "Fourth Prize", description: "A new prize" },
    { id: "fifth", title: "Fifth Prize", description: "Another new prize" },
  );
  assert.equal(r.prizes.length, 5);
  for (let i = 0; i < 5; i++) {
    commit(r, r.revision, draw);
    assert.equal(r.history.at(-1).prize.title, r.prizes[i].title);
    assert.equal(r.history.at(-1).sequence, i + 1);
    now += 9000;
  }
  assert.equal(r.history.length, 5);
  assert.throws(() => draw(r), /configured prizes/);
  assert.deepEqual(r.history[0].prize, originalFirst);
  commit(r, r.revision, reset);
  assert.equal(r.history.length, 0);
  assert.equal(r.prizes.length, 5);
  assert.equal(r.prizes[3].title, "Fourth Prize");
  assert.equal(r.prizes[4].title, "Fifth Prize");
});

test("empty and single-prize configurations have deterministic draw availability", (t) => {
  t.mock.method(Date, "now", () => 100);
  const empty = initial();
  empty.prizes = [];
  assert.throws(() => draw(empty), /configured prizes/);
  const single = initial();
  single.prizes = [{ id: "only", title: "Only Prize", description: "" }];
  single.people = [{ id: "one", name: "One", ticket: "", excluded: false }];
  draw(single);
  assert.equal(single.history[0].prize.title, "Only Prize");
  assert.throws(() => draw(single), /configured prizes/);
});

function revealRound() {
  const r = initial();
  r.people = [
    { id: "aa", name: "Same Name", ticket: "1", excluded: false },
    { id: "bb", name: "Same Name", ticket: "2", excluded: false },
    { id: "cc", name: "Excluded", ticket: "", excluded: true },
  ];
  return r;
}

test("configured awards use exact participant IDs, no randomness, and record the method", (t) => {
  t.mock.method(Date, "now", () => 100);
  t.mock.method(crypto, "getRandomValues", () => {
    throw Error("randomness not expected");
  });
  const r = revealRound();
  configureRecipients(r, ["bb", "aa", ""]);
  draw(r);
  assert.equal(r.history[0].winner.id, "bb");
  assert.equal(r.history[0].method, "designated");
  assert.equal(r.history[0].pool.length, 2);
  assert.equal(r.history[0].prize.recipientId, "bb");
  assert.equal(r.history[0].end - r.history[0].start, 8500);
  assert.equal(landing(1, 2), 2610);
  assert.match(recipientIssue(r), /Show the next prize/);
  assert.throws(() => draw(r), /Show the next prize/);
  r.cued = true;
  Date.now.mock.mockImplementation(() => 9000);
  draw(r);
  assert.equal(r.history[1].winner.id, "aa");
  assert.equal(r.history[1].method, "designated");
});

test("invalid, missing and duplicate recipients fail atomically; repeat opt-in unchanged", () => {
  const r = revealRound();
  const snapshot = structuredClone(r);
  for (const recipients of [
    ["aa", "cc", ""],
    ["missing", "", ""],
    ["aa", "aa", ""],
    ["aa"],
  ]) {
    assert.throws(() => configureRecipients(r, recipients));
    assert.deepEqual(r, snapshot);
  }
  r.repeat = true;
  configureRecipients(r, ["aa", "aa", ""]);
  assert.equal(r.prizes[1].recipientId, "aa");
  r.people[0].excluded = true;
  assert.match(recipientIssue(r), /no longer eligible/);
  assert.throws(() => draw(r), /no longer eligible/);
  assert.equal(r.history.length, 0);
  configureRecipients(r, ["", "", ""]);
  assert.equal(r.prizes[0].recipientId, undefined);
});

test("random draws remain unbiased with no reservation or silent substitution", (t) => {
  t.mock.method(Date, "now", () => 100);
  t.mock.method(crypto, "getRandomValues", (a) => {
    a[0] = 1;
    return a;
  });
  const r = revealRound();
  configureRecipients(r, ["", "bb", ""]);
  draw(r);
  assert.equal(r.history[0].winner.id, "bb");
  assert.equal(r.history[0].method, "random");
  assert.equal(r.history[0].pool.length, 2);
  assert.throws(() => draw(r), /no longer eligible/);
  assert.equal(r.history.length, 1);
  assert.throws(
    () => configureRecipients(r, ["", "bb", ""]),
    /eligible recipient/,
  );
  configureRecipients(r, ["", "aa", ""]);
  r.cued = true;
  draw(r);
  assert.equal(r.history[1].winner.id, "aa");
  assert.equal(r.history[1].method, "designated");
  reset(r);
  assert.equal(r.prizes[1].recipientId, "aa");
  assert.equal(r.history.length, 0);
});

test("prize reordering preserves mapped recipient, completed prize cannot be edited", () => {
  const r = revealRound();
  configureRecipients(r, ["aa", "bb", ""]);
  const [first] = r.prizes.splice(0, 1);
  r.prizes.push(first);
  assert.equal(r.prizes[2].recipientId, "aa");
  draw(r);
  const saved = structuredClone(r.history[0]);
  configureRecipients(r, ["", "", "aa"]);
  assert.equal(r.prizes[0].recipientId, "bb");
  assert.deepEqual(r.history[0], saved);
});

test("stale config revisions do not modify another tab's awards", () => {
  const r = revealRound();
  commit(r, r.revision, (round) => configureRecipients(round, ["aa", "", ""]));
  assert.throws(
    () =>
      commit(r, "empty", (round) => configureRecipients(round, ["bb", "", ""])),
    /Another tab/,
  );
  assert.equal(r.prizes[0].recipientId, "aa");
});

test("20,000 entries, duplicate replay and bulk removal preserve historical snapshots", async () => {
  const { removeParticipants, protectedParticipantIds } =
    await import("../src/selection.ts");
  const r = initial();
  const names = Array.from({ length: 10000 }, (_, i) => ["Person " + i]);
  const tickets = Array.from({ length: 10000 }, (_, i) => [
    "Person " + i,
    "Ticket " + i,
  ]);
  assert.equal(addRows(names)(r), "10000 added · 0 skipped");
  assert.equal(
    addRows(parse(csv([["Name", "Ticket"], ...tickets])))(r),
    "10000 added · 0 skipped",
  );
  assert.equal(addRows(names)(r), "0 added · 10000 skipped");
  assert.equal(r.people.length, 20000);
  assert.equal(new Set(r.people.map((person) => person.id)).size, 20000);
  const assigned = r.people[0];
  configureRecipients(r, ["", assigned.id, ""]);
  draw(r);
  const winner = r.history[0].winner;
  const originalHistory = structuredClone(r.history);
  const originalPrizes = structuredClone(r.prizes);
  const locked = protectedParticipantIds(r);
  const removable = r.people.filter((p) => !locked.has(p.id));
  assert.throws(
    () => removeParticipants([removable[0].id, winner.id])(r),
    /cannot be removed/,
  );
  assert.throws(
    () => removeParticipants([removable[0].id, assigned.id])(r),
    /cannot be removed/,
  );
  assert.throws(
    () => removeParticipants(["missing", removable[0].id])(r),
    /Roster changed/,
  );
  assert.equal(r.people.length, 20000);
  assert.equal(
    removeParticipants(removable.map((p) => p.id))(r),
    removable.length + " removed",
  );
  assert.deepEqual(r.history, originalHistory);
  assert.deepEqual(r.prizes, originalPrizes);
  assert.equal(r.people.length, locked.size);
});

test("repeated pasted names remain distinct only when explicitly requested", () => {
  const names = "Ada\nBob\nADA\nAda";
  const deduped = initial();
  assert.equal(
    addRows(pasteRows(names, false))(deduped),
    "2 added · 2 skipped",
  );
  const separate = initial();
  assert.equal(
    addRows(pasteRows(names, true))(separate),
    "4 added · 0 skipped",
  );
  assert.deepEqual(
    separate.people.map((p) => p.ticket),
    ["", "", "Entry 2", "Entry 3"],
  );
  assert.equal(
    addRows(pasteRows(names, true))(separate),
    "0 added · 4 skipped",
  );
});
