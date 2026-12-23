import assert from "node:assert/strict";
import test from "node:test";
import {
  createPortableImagePreview,
  isPortableImageMime,
} from "../apps/Chatroom/ui/portable-image-preview.ts";

test("portable conversion handles TIFF and HEIF without changing native formats", () => {
  for (const mime of ["image/tiff", "image/heic", "image/heif"])
    assert.equal(isPortableImageMime(mime), true);
  for (const mime of ["image/png", "image/jpeg", "application/pdf"])
    assert.equal(isPortableImageMime(mime), false);
});
test("invalid and cancelled portable image previews reject before creating a worker", async () => {
  const controller = new AbortController();
  await assert.rejects(
    createPortableImagePreview(new Blob([]), "image/tiff", controller.signal),
    /file limit/,
  );
  await assert.rejects(
    createPortableImagePreview(new Blob([1]), "image/jpeg", controller.signal),
    /file limit/,
  );
  controller.abort();
  await assert.rejects(
    createPortableImagePreview(new Blob([1]), "image/heic", controller.signal),
    /Preview closed/,
  );
  await assert.rejects(
    createPortableImagePreview(new Blob([1]), "image/tiff", controller.signal),
    /Preview closed/,
  );
});
