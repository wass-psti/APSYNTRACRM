# CP-CHATROOM-01F.2 — M8.1 engine qualification and M10 portable PDF

M7's residual genuine saved HEIC/HEIF and physical-mobile acceptance is not
certified by this work. This increment independently qualifies the document
rendering foundation, without activating a production Office converter.

The synthetic fixtures in scripts/fixtures/chatroom-office were generated
with the retained Python input generator and LibreOffice 26.8.3.1, from the
ARM64 Gotenberg 9 LibreOffice image pinned at
sha256:ac680103c32f5b681a1da16cac8a75bba6c4b76a0100b52e3d9282bdd7ca8395.
No private attachments, external conversion services, or network access during
conversion were used. The shell recipe creates actual Office 97 DOC, XLS and
PPT binary documents and converts those plus RTF to PDFs, checking original
SHA-256 fingerprints. Run the recipe only inside a disposable container with
the synthetic working directory mounted at /work; create input, legacy and
pdf directories and run the generator from that working directory first.
The initial narrow-column spreadsheet fixture clipped labels; the corrected
fixture explicitly sizes columns and preserves both sheet markers and values.
Independent Apple PDFKit validation passed all four two-page exports and ten
expected text markers. The encrypted PDF is a synthetic derivative of word.pdf,
written by Apple PDFKit with a test-only password.

Portable PDF rendering uses exact pdfjs-dist 6.5.438 API and worker builds,
including packaged CMaps, standard fonts, ICC resources and licenses. The
same-origin worker is created explicitly, WASM is disabled, font rendering
uses glyph paths, and no CSP relaxation is needed. The viewer renders one page
at a time, provides navigation and zoom, and retains the original download
and native-browser opening. Page raster resolution is bounded; conversion
errors, password protection and cancellation do not rewrite the original.

The isolated proof of concept rendered both pages of each four converted PDFs,
including 125% zoom, across Chromium 141, WebKit 26 and Firefox 142.0.1.
All 18 cases (including encrypted and malformed PDFs) passed, zero browser
errors and zero external requests. Input fingerprints matched. This is engine
evidence, not integrated production acceptance. The integrated Chatroom browser
suite covers page controls, canvas pixels, zoom, full viewport, encrypted and
malformed fallback, native original download bytes and prior preview regression.

The PDF canvas is a read-only display, not a PDF editor, interactive form
runtime or PDF JavaScript environment. Text selection, annotations and native
browser PDF features remain accessible via optional native opening where
supported. Full Office layout fidelity and representative production document
acceptance remain outstanding.

A private native conversion execution environment, authenticated attachment
transport, resource and concurrency limits, font inventory and failure behavior
must be qualified before enabling Office conversion in production. No public
conversion URL or new production infrastructure has been activated.

The actual portable PDF adapter subsequently passed 21/21 isolated browser
cases across Chromium, WebKit and Firefox: four valid two-page documents,
two rejection fixtures and active worker cancellation on each engine.
Every case retained its original input hash, zero browser errors and zero
external requests. The exact npm tarball matches its lockfile integrity.
The pinned PDF.js package declares Node 22.13 or newer (or Node 24+);
qualification used Node 22.23.4, with no change to the CRM engine policy.
The baseline and candidate npm audits both reported the same cross-spawn
critical and minimatch low advisories; neither concerns a newly introduced
PDF dependency. Unrelated dependency remediation is outside this increment.
