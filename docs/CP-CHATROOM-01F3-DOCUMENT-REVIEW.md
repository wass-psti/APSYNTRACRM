# CP-CHATROOM-01F.3 — Simplified universal document review

The business requirement is readable in-conversation content, not pixel-perfect
Office rendering. Suspend CP-CHATROOM-01F.2B.11 and retain its inactive work and
previously merged native/WASM qualification evidence. Do not activate hosting,
VPC, external conversion services or a new subscription.

## Existing implementation audit

- PDF: existing PDF.js local viewer, page navigation and zoom.
- Images: native browser formats plus existing HEIC and TIFF decoders.
- TXT and CSV: bounded text and paginated tables.
- DOCX/ODT: local text projection. XLSX/ODS: local worksheet tables.
  PPTX/ODP: local slide text and section navigation.
- DOC/XLS/PPT: existing native preview client; actual active converter is not
  established. Preserve its implementation and original download.
- RTF: this candidate reads the original bytes locally into the existing
  OfficeSection interface, with navigation at explicit page breaks. Plain text,
  paragraph/tab breaks, common punctuation, ANSI Windows-1252 and Unicode
  escapes are supported. No exact automatic pagination, embedded images,
  field execution, font/layout reconstruction or other code pages promised.
  Unsupported/malformed files retain the original-download fallback.

No new dependency, service, CSP exception, auth, Storage or database change
is introduced by the RTF implementation. The current attachment byte limit
and content-preview limits remain in place. The existing shared dialog
provides zoom, section/row navigation and original download.

## Next legacy formats

Prefer a small, local, extraction-only parser, not a replacement PDF engine.
Reamkit 1.36.1 (MIT; pure TypeScript, fflate and fast-xml-parser) is a candidate
for DOC/XLS/PPT. Inspect its pinned package/source and qualify actual legacy
fixtures, sheet/slide ordering, resource bounds, original integrity and no
external requests before introducing a locked production dependency.
Office Oxide's extraction API is another candidate, but its published WASM
version and worker packaging need review. Do not reuse old full-layout
converter qualification as proof of content extraction.

Browser acceptance must retain existing PDF, images and modern Office
fixtures, navigate both RTF sections, verify the actual original download
and observe no conversion endpoint request for RTF. Genuine authenticated
device acceptance is separate from synthetic browser tests.

Reference: https://github.com/alex-krassavin/reamkit/tree/v1.36.1
