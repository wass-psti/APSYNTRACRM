import assert from "node:assert/strict";
import { test } from "node:test";
import {
  changeAlbum,
  eligibleAlbumMessages,
  getAlbum,
  listAlbums,
} from "../apps/Chatroom/ui/album-service.ts";

const w = "00000000-0000-4000-8000-000000000001",
  c = "20000000-0000-4000-8000-000000000001",
  a = "20000000-0000-4000-8000-000000000002",
  id = "20000000-0000-4000-8000-000000000003",
  m = "20000000-0000-4000-8000-000000000004";
const date = "2026-12-27T00:00:00Z";
const album = {
  id,
  name: "Project photos",
  count: 1,
  version: 1,
  createdAt: date,
};
const media = {
  kind: "image",
  name: "photo.png",
  contentType: "image/png",
  sizeBytes: 34,
  objectPath: [w, c, a, m].join("/"),
};
const item = { id: m, sequence: 1, senderId: a, createdAt: date, media };
const response = { workspaceId: w, conversationId: c };
test("album detail preserves scoped immutable original metadata", async () => {
  const result = await getAlbum(
    {
      rpc: async () => ({ ...response, album, items: [item], hasMore: false }),
    },
    w,
    c,
    id,
  );
  assert.deepEqual(result.items, [item]);
  await assert.rejects(
    getAlbum(
      {
        rpc: async () => ({
          ...response,
          album,
          items: [
            {
              ...item,
              media: { ...media, objectPath: [w, id, a, m].join("/") },
            },
          ],
          hasMore: false,
        }),
      },
      w,
      c,
      id,
    ),
    /another message scope/,
  );
  await assert.rejects(
    getAlbum(
      {
        rpc: async () => ({
          ...response,
          album,
          items: [item, item],
          hasMore: false,
        }),
      },
      w,
      c,
      id,
    ),
    /Duplicate/,
  );
});
test("album reads are paginated and mutation is explicit desired state", async () => {
  const names = [];
  const api = {
    rpc: async (name, args) => {
      names.push([name, args]);
      return {
        ...response,
        album,
        albums: [album],
        hasMore: false,
        changed: false,
      };
    },
  };
  await listAlbums(api, w, c);
  await changeAlbum(api, w, c, id, {
    kind: "create",
    name: " Project photos ",
    ids: [m, m],
  });
  assert.deepEqual(
    names.map((row) => row[0]),
    ["chatroom_list_albums_v1", "chatroom_change_album_v1"],
  );
  assert.equal(names[1][1].p_name, "Project photos");
  assert.deepEqual(names[1][1].p_message_ids, [m]);
  assert.equal(names[1][1].p_album_id, id);
});
test("album selector omits deleted, document and voice rows", () => {
  const video = {
    ...media,
    kind: "file",
    contentType: "video/webm",
    name: "video.webm",
  };
  const candidates = eligibleAlbumMessages([
    { id: "photo", media },
    { id: "video", media: video },
    { id: "deleted", media, deletedAt: date },
    {
      id: "pdf",
      media: { ...media, kind: "file", contentType: "application/pdf" },
    },
    {
      id: "voice",
      media: { ...media, kind: "voice", contentType: "audio/webm" },
    },
  ]);
  assert.deepEqual(
    candidates.map((row) => row.id),
    ["video", "photo"],
  );
});
