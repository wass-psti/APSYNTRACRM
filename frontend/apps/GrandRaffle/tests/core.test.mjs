import test from "node:test";
import assert from "node:assert/strict";
import {
  commit,
  draw,
  eligible,
  initial,
  randomIndex,
  reset,
} from "../src/selection.ts";
import { addRows, csv, parse } from "../src/csv.ts";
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

test("retired designated settings cannot influence the random draw and prior history remains intact", (t) => {
  t.mock.method(Date, "now", () => 9000);
  const r = initial();
  r.people = ["A", "B", "C"].map((id) => ({
    id,
    name: id,
    ticket: "",
    excluded: false,
  }));
  r.history.push({
    method: "designated",
    prize: { ...r.prizes[0], recipientId: "A" },
    winner: { ...r.people[0] },
    pool: structuredClone(r.people),
    sequence: 1,
    start: 0,
    end: 8500,
  });
  const historical = structuredClone(r.history[0]);
  r.prizes[1].recipientId = "B";
  let calls = 0;
  t.mock.method(crypto, "getRandomValues", (a) => {
    calls++;
    a[0] = 1;
    return a;
  });
  commit(r, r.revision, draw);
  assert.equal(calls, 1);
  assert.equal(r.history[1].winner.id, "C");
  assert.equal(r.history[1].prize.recipientId, undefined);
  assert.deepEqual(r.history[0], historical);
  assert.deepEqual(
    eligible(r).map((p) => p.id),
    ["B"],
  );
});
