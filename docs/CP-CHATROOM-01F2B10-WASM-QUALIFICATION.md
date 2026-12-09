# CP-CHATROOM-01F.2B.10 — Subscription-free browser conversion qualification

This is a disposable qualification only. No deployment, paid subscription,
production dependency, CRM service worker, CSP change, authentication change,
or native fallback change is introduced.

## Candidate

eze-paz/libreoffice-wasm, release build-6, commit
ff4178cc8c5e599ffd05eed4d163bfb493a2bcd7. The wrapper is MIT; the binaries are
LibreOffice MPL-2.0 with third-party notices. The exact source files and release
SHA-256 digests are pinned in upstream.json. License notices are retrieved and
verified for the disposable test. Redistribution/source and font obligations
must be reviewed before any product packaging.

Alternatives: matbeedotcom/libreoffice-document-converter (MPL-2.0) uses
SharedArrayBuffer and cross-origin isolation; Skitionek/serverless-office-converter
has a compact compressed engine but its wrapper licensing is not clearly
declared. Neither is selected for redistribution.

## Acceptance and boundaries

The candidate advertises DOC/XLS/PPT/RTF and requires WebAssembly JSPI.
It uses same-origin cooperative iframe realms and JavaScript evaluation.
The current CRM meta CSP restricts frames to blob: and scripts to approved
origins without unsafe-eval. A successful disposable conversion is not proof
that the runtime can be integrated without changing those controls.
Do not relax the main application's CSP or restore its retired service worker.

The test stages compressed binary assets in 16 MiB parts; it verifies each
part and reconstructed bytes and serves only exact virtual runtime paths
through a service worker scoped to the disposable test page. No application
document is sent to a server. The static asset count and size are measured;
the pinned Wrangler dry-run is not a production upload or complete
production asset-manifest qualification. Browser conversion asserts real
two-page PDFs, content markers and original SHA-256 preservation for the
existing synthetic legacy fixtures. Off-origin page requests are observed;
full worker network and malicious-input qualification are separate gates.

M1 candidate evaluation; M2 actual four-format conversion; M3 disposable
packaging are the current gates. M4-M9 production integration, lazy loading,
genuine original integrity, physical mobile, failure handling and regression
remain pending. JSPI support, memory pressure, cooperative main-thread
blocking, cancellation, macro/external link behavior and isolation need
independent qualification before production. No new subscription is authorized.

## 10A closeout and 10B compatibility probe

PR #1252 qualified four legacy conversions (8 pages, 10 content markers,
4 original SHA-256 matches), reconstructed 1,886 runtime files, and
credential-free packaging (19 assets, largest 16 MiB). Workflow 48213987367
recorded eight same-origin blob requests and zero observed off-origin
requests; evidence artifact 16242244293. Merge 67d6ded860ae7676b5f1411b0687ff05045d8b4d
contains only disposable qualification files.

The new probe extracts the exact CSP from index.html and serves it on
a disposable fixture page. It checks real browser enforcement against
the upstream engine iframe, main-page WASM compilation and dynamic
evaluation, and checks a minimal WASM module in a network-loaded same-origin
dedicated worker (an existing supported browser execution mechanism).
This does not prove a worker-native Office conversion engine exists or
that the full application can ship one. It does not change production CSP,
add a converter route, register a CRM service worker, or introduce a policy
exception. The worker primitive is not a license to relocate dynamic evaluation
or iframe execution. Production activation requires a genuinely worker-native
engine with actual four-format fidelity, suitable licensing, resource and
cancellation behavior, full network and failure acceptance, and release checks.

The browser converter remains inactive in CRM. Preserve the existing signed
attachment read, native transport, original download and portable PDF viewer.

## 10C worker-native feasibility

PR #1254 passed actual Chromium enforcement of the unchanged CRM CSP
(workflow 48214803999, artifact 16241159029) and merged at
e0d93790b9c98b1120a212fbe35f9a49be601331. Main-document WASM and eval
were blocked, as was the original engine frame; a minimal network-loaded
same-origin worker compiled WASM with JSPI available.

The new worker-binary probe loads only the pinned compressed WASM chunks,
checks each hash, decompresses and checks the whole binary, and compiles
it inside a dedicated worker under the unchanged page policy. It inventories
cooperative imports and checks shared-memory structured cloning without
cross-origin isolation. It reports binary size and compilation timing, not
peak memory or actual Office conversion. It terminates the disposable
worker and does not execute dynamic evaluation or use a service worker.

Alternative assessment: Matbee and Erseco LibreOffice converters require
cross-origin isolation for threaded memory. Emscripten documents that
threaded builds cannot automatically fall back to non-threaded builds.
The single-threaded x2t option in unestgroup/office-wasm-viewer still uses
the ONLYOFFICE editor frame for layout and PDF drawing-stream generation,
and has AGPL redistribution obligations. None is an accepted replacement.

References:
- https://github.com/LibreOffice/core/blob/master/static/README.wasm.md
- https://emscripten.org/docs/porting/pthreads.html
- https://github.com/matbeedotcom/libreoffice-document-converter
- https://erseco.github.io/libreoffice-document-converter/
- https://github.com/unestgroup/office-wasm-viewer

No production converter is activated. Do not treat compiling the full binary
as resolving the cooperative runtime imports, or as evidence of PDF fidelity,
device compatibility, cancellation during conversion, or distribution compliance.
