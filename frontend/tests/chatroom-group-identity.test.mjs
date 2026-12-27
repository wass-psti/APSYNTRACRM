import test from "node:test";
import assert from "node:assert/strict";
import {
  assertGroupAvatarScope,
  groupAvatarPath,
  parseGroupAvatar,
  parseGroupIdentity,
  parseGroupIdentityResult,
  validateGroupAvatar,
  validGroupTitle,
} from "../apps/Chatroom/ui/group-identity-contract.ts";

const w = "00000000-0000-4000-8000-000000000001";
const c = "20000000-0000-4000-8000-000000000001";
const owner = "20000000-0000-4000-8000-000000000002";
const client = "20000000-0000-4000-8000-000000000003";
const path = groupAvatarPath(w, c, owner, client);
const avatar = {
  objectPath: path,
  ownerId: owner,
  contentType: "image/png",
  sizeBytes: 73,
};
test("group avatar paths cannot collide with ordinary message storage", () => {
  assert.equal(path, [w, c, owner, "avatar", client].join("/"));
  assert.deepEqual(parseGroupAvatar(avatar), avatar);
  assert.throws(() =>
    parseGroupAvatar({
      ...avatar,
      objectPath: [w, c, owner, client].join("/"),
    }),
  );
  assert.throws(() => parseGroupAvatar({ ...avatar, ownerId: client }));
  assertGroupAvatarScope(avatar, w, c);
  assert.throws(() => assertGroupAvatarScope(avatar, w, client));
});
test("avatar types and byte limits are bounded and raster-only", () => {
  const img = new File([new Uint8Array(73)], "test.png", { type: "image/png" });
  assert.deepEqual(validateGroupAvatar(img), {
    contentType: "image/png",
    sizeBytes: 73,
  });
  assert.throws(() =>
    validateGroupAvatar(
      new File(["<svg/>"], "x.svg", { type: "image/svg+xml" }),
    ),
  );
  assert.throws(() => parseGroupAvatar({ ...avatar, sizeBytes: 0 }));
  assert.throws(() => parseGroupAvatar({ ...avatar, sizeBytes: 5242881 }));
});
test("identity parsing preserves absence for legacy clients and explicit null reset", () => {
  assert.equal(parseGroupIdentity({}), undefined);
  assert.deepEqual(
    parseGroupIdentity({ groupIdentityVersion: 0, groupAvatar: null }),
    { version: 0, avatar: null },
  );
  assert.throws(() => parseGroupIdentity({ groupAvatar: avatar }));
  assert.throws(() =>
    parseGroupIdentity({ groupIdentityVersion: -1, groupAvatar: null }),
  );
  assert.deepEqual(
    parseGroupIdentityResult(
      {
        workspaceId: w,
        conversationId: c,
        title: "Site team",
        groupIdentityVersion: 1,
        groupAvatar: avatar,
        changed: true,
      },
      w,
      c,
    ),
    {
      conversationId: c,
      title: "Site team",
      identity: { version: 1, avatar },
      changed: true,
    },
  );
  assert.throws(() =>
    parseGroupIdentityResult(
      {
        workspaceId: w,
        conversationId: client,
        title: "Site",
        groupIdentityVersion: 1,
        groupAvatar: avatar,
        changed: true,
      },
      w,
      c,
    ),
  );
});
test("name limit is Unicode code points and excludes controls", () => {
  assert.equal(validGroupTitle("  Team 🌅  "), "Team 🌅");
  assert.equal(validGroupTitle("😀".repeat(80)).length, 160);
  assert.throws(() => validGroupTitle("😀".repeat(81)));
  assert.throws(() => validGroupTitle("   "));
  assert.throws(() => validGroupTitle("abc\n123"));
});
