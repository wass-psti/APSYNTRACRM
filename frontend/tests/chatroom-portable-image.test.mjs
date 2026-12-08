import assert from "node:assert/strict";
import test from "node:test";
import {
  createPortableImagePreview,
  isPortableImageMime,
} from "../apps/Chatroom/ui/portable-image-preview.ts";

test("TIFF conversion is opt-in; existing HEIF and native formats stay unchanged", () => {
  assert.equal(isPortableImageMime("image/tiff"), true);
  for (const mime of [
    "image/heic",
    "image/heif",
    "image/png",
    "image/jpeg",
    "application/pdf",
  ])
    assert.equal(isPortableImageMime(mime), false);
});
test("invalid and cancelled portable image previews reject before creating a worker", async () => {
  const controller = new AbortController();
  await assert.rejects(
    createPortableImagePreview(new Blob([]), "image/tiff", controller.signal),
    /file limit/,
  );
  await assert.rejects(
    createPortableImagePreview(new Blob([1]), "image/heic", controller.signal),
    /file limit/,
  );
  controller.abort();
  await assert.rejects(
    createPortableImagePreview(new Blob([1]), "image/tiff", controller.signal),
    /Preview closed/,
  );
});
