# CP-CHATROOM-01F.2 — M7.1 portable TIFF previews

Scope: the first TIFF image directory, decoded on demand when the user opens
the viewer. Native image behavior, including the previous HEIC/HEIF browser
fallback, is unchanged. The original file card and download remain backed
by the existing signed Storage blob. No external conversion service,
database change or CSP relaxation is used.

The same-origin module worker loads pinned UTIF 3.1.0 and its resolved pako
1.0.11 dependency on demand. It returns RGBA pixels; the viewer converts to PNG
with Canvas, applies TIFF orientation and releases canvases, object URLs and
the worker when finished or closed. Limits: 20 MiB input, 24 million pixels,
16,384 pixels on either axis, 30-second worker timeout and bounded deflate
output. Unsupported codec/color layouts, malformed input or excessive images
fall back to downloading the original. TIFF JPEG-compressed, multi-page,
HDR/color-profile fidelity and unusual RAW/BigTIFF variants are not certified.

Unmodified UTIF and pako assets are separately packaged with license notices.
The sample TIFF was generated from a synthetic 64x48 red/green PNG on macOS
with sips; the orientation TIFF is a generated 2x1 RGB test pattern. Deflate
and unsupported codec fixtures are synthetic classic TIFF images.

Portable HEIC/HEIF decoding is intentionally deferred. The initial
synthetic-only prototype decoded correctly, but the published decoder
candidates embed older libde265 versions. Neither HEIC package is included
in this candidate. Qualify a reproducible, patched decoder build with
current codec provenance before enabling portable HEIC/HEIF.

Acceptance: real TIFF decoding, compressed and oriented TIFF, malformed and
unsupported TIFF fallback, pixel values, zoom, original native download bytes,
reload persistence and existing preview regression. Physical device and
additional real-world fixture acceptance remain separate from Chromium CI.
