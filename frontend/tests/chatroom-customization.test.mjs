import assert from "node:assert/strict";
import test from "node:test";
import {
  parseCustomization,
  changeCustomization,
  mergeCustomization,
  swapShortcut,
  DEFAULT_SHORTCUTS,
  THEMES,
} from "../apps/Chatroom/ui/chat-customization.ts";
import {
  REACTIONS,
  parseReactionState,
} from "../apps/Chatroom/ui/reaction-contract.ts";
const w = "00000000-0000-4000-8000-000000000001",
  c = "00000000-0000-4000-8000-000000000002",
  u = "00000000-0000-4000-8000-000000000003";
const raw = {
  workspaceId: w,
  conversationId: c,
  theme: "default",
  quickEmoji: "like",
  nicknames: {},
  version: 0,
  shortcuts: DEFAULT_SHORTCUTS,
  shortcutVersion: 0,
};
const original = parseCustomization(raw, w, c);
test("strict projection and canonical identity keys", () => {
  assert.throws(() => parseCustomization({ ...raw, theme: "other" }, w, c));
  assert.throws(() =>
    parseCustomization({ ...raw, shortcuts: Array(6).fill("love") }, w, c),
  );
  assert.throws(() =>
    parseCustomization({ ...raw, nicknames: { unknown: "Alias" } }, w, c),
  );
  assert.throws(() =>
    parseCustomization({ ...raw, nicknames: { [u]: "A".repeat(81) } }, w, c),
  );
  assert.equal(
    parseCustomization({ ...raw, nicknames: { [u]: "Alias" } }, w, c).nicknames[
      u
    ],
    "Alias",
  );
});
test("one signed desired-state write and zero unchanged writes", async () => {
  const seen = [];
  const api = {
    rpc: async (name, args) => {
      seen.push([name, args]);
      return { ...raw, theme: "violet", version: 1, changed: true };
    },
  };
  assert.equal(
    await changeCustomization(api, w, c, original, {
      action: "theme",
      value: "default",
    }),
    original,
  );
  assert.equal(seen.length, 0);
  assert.equal(
    (
      await changeCustomization(api, w, c, original, {
        action: "theme",
        value: "violet",
      })
    ).version,
    1,
  );
  assert.equal(seen.length, 1);
  assert.equal(seen[0][1].p_expected_version, 0);
});
test("swapping slots preserves unique tray, monotonic independent revisions", () => {
  assert.deepEqual(swapShortcut(DEFAULT_SHORTCUTS, 0, "like"), [
    "like",
    "laugh",
    "wow",
    "sad",
    "angry",
    "love",
  ]);
  assert.equal(swapShortcut(DEFAULT_SHORTCUTS, 1, "celebrate")[1], "celebrate");
  assert.deepEqual(
    mergeCustomization(
      { ...original, version: 2, theme: "rose" },
      {
        ...original,
        shortcutVersion: 3,
        shortcuts: swapShortcut(DEFAULT_SHORTCUTS, 1, "celebrate"),
      },
    ),
    {
      ...original,
      version: 2,
      theme: "rose",
      shortcutVersion: 3,
      shortcuts: swapShortcut(DEFAULT_SHORTCUTS, 1, "celebrate"),
    },
  );
  assert.equal(THEMES.length, 6);
});
test("all twelve supported reaction keys round-trip", () => {
  assert.equal(REACTIONS.length, 12);
  for (const r of REACTIONS)
    assert.equal(
      parseReactionState({
        version: 1,
        entries: [{ userId: u, name: "Canonical identity", reaction: r.kind }],
      }).entries[0].reaction,
      r.kind,
    );
});
test("reject mismatched signed confirmation", async () => {
  const api = { rpc: async () => ({ ...raw, changed: true }) };
  await assert.rejects(
    changeCustomization(api, w, c, original, {
      action: "theme",
      value: "violet",
    }),
    /confirmation/,
  );
});
