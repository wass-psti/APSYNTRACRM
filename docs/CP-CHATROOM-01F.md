# CP-CHATROOM-01F — Integrated attachment preview foundation

## Scope

Use the existing native Chatroom React host, signed Storage reads, object paths,
message metadata, upload limits, and original-file downloads. No new schema,
Storage policies, credentials, external preview service, dependency, or model
training is introduced. Existing media message kinds and image MIME allowlist
remain unchanged; SVG, BMP, HEIC/HEIF and TIFF selected through the image picker
are ordinary file attachments.

## Preview behavior

- Existing raster image messages and image attachments use an inline image
  element. The viewer provides a modal, fit-width image, original aspect ratio,
  zoom from 50–400%, and full-viewport mode. It never replaces the stored bytes.
- PDF is verified for its file signature and presented as a PDF-only blob to
  the browser's native viewer. Its native page/zoom controls depend on browser
  support. A download remains available. HTML is never framed as a PDF.
- TXT/CSV are decoded as text, with UTF-8 and BOM-marked UTF-16 support.
  CSV is a read-only table; formula-like text is not evaluated. Tables are
  paginated in groups of 50 rows.
- DOCX, XLSX, PPTX, ODT, ODS and ODP are projected locally into paragraphs,
  slides and read-only spreadsheet tables. The shared bounded ZIP/XML reader
  validates paths, encryption flags, size, decompression and CRC. Relationships
  are internal only. No markup, macro, external object or formula is executed.
  Worksheet and slide navigation follow package relationships where applicable.
- Modern Office/OpenDocument preview is a **content projection**, not a
  page-faithful Office renderer. Images, layout, styles, charts, notes and
  uncached calculations are not reproduced. Source archives up to 8 MiB,
  expanded XML up to 24 MiB, up to 40 sections, 1,000 rows per section,
  100 columns and 1 MiB of displayed text are supported; the existing upload
  limit remains 20 MiB. Larger or invalid previews retain the original download.
- DOC, XLS, PPT and RTF remain download fallback until an appropriate local
  conversion engine is qualified. HEIC/TIFF preview is conditional on the
  browser's image decoder; a portable decoder has not been added. PDF on
  browsers without a usable native viewer requires a later portable renderer.
- No public sharing URL or external document conversion endpoint is introduced.

## Acceptance

The existing media browser suite uses the exact served application CSP and
retains all previous upload, retry, persistence and audio assertions. Add
fixtures for image enlargement and zoom, TXT, CSV, all six modern archive
formats, slide/sheet navigation, valid/invalid PDF handling, SVG image-only
rendering, legacy download fallback, close/full viewport and message reload.
Run at desktop 1440/light and mobile 390/dark. Confirm original messaging,
signed Storage, authorization, deleted-message behavior and upload contract
remain unchanged. Perform actual-account desktop, tablet and physical mobile
acceptance after delivery.

## Outstanding full-format qualification

Qualify portable HEIC/TIFF and PDF rendering plus legacy DOC/XLS/PPT/RTF
conversion. Evaluate a maintained, pinned browser-side decoder/converter or
a separately approved, isolated private conversion service. Do not send
private attachments to public online converters. Test real-world documents,
encrypted/malformed fixtures, resource bounds, typography, pagination,
multisheet workbooks and actual mobile devices before claiming full coverage.

