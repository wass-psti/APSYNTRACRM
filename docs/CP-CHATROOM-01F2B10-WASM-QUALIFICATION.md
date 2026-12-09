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

## 10D runtime dependency resolution and decision

Workflow 48216042640 passed and PR #1256 merged at
9710a74448660f7af7a91c8ba4c616715193e5d0 (artifact 16242967002).
The full binary (157044098 bytes; SHA-256
3c4f5f7cd390b37564a1fbe1239e9e975967bf0c22d90da545d1c44bb0bc568a)
compiled in the dedicated worker in 269 ms, with 1525 ms total probe time.
It exposes 129 imports, including env.memory and coop.notify, coop.wait32,
coop.wait64. The worker had JSPI and local shared WASM memory but no DOM,
no exposed SharedArrayBuffer constructor and no cross-origin isolation;
structured cloning the shared memory buffer raised DataCloneError.
No off-origin requests were observed in the probe. Prior four-format
conversion and unchanged CSP checks also passed, in their respective
disposable environments. No peak runtime memory, worker instantiation,
or worker-native Office conversion is claimed.

Pinned upstream source review:
- Wrapper/patch revision ff4178cc8c5e599ffd05eed4d163bfb493a2bcd7.
- build/coopwait.cjs rewrites blocking atomic waits/notify into cooperative
  host imports. coop.js implements JSPI suspension and wakeup queues and
  emulates pthreads with distinct iframe realms sharing one memory object.
- build/patchglue.cjs implements direct proxied calls and promising entries.
  This is not a standard interchangeable Web Worker runtime.
- .github/workflows/build.yml and README.md identify LibreOffice core
  7528c0d406012e10c6ce34c3f24bf277302ec695 and Emscripten 4.0.10.
  build/autogen.input selects Calc, Writer and Impress. The documented
  build takes about four hours on ten cores and 25 GB disk; the upstream
  CI time-boxes repeated builds. No independent source rebuild executed.
- Wrapper MIT license excludes the LibreOffice binaries. Retain applicable
  MPL/third-party source, notices and fonts; production distribution
  compliance remains unverified.

Decision: do not integrate the existing iframe runtime or replace its
cooperative workers with ordinary workers as a drop-in change. The
tested policy and memory-transfer boundary reject those mechanisms.
A different statically structured cooperative runtime or a source-level
port could be researched, but no qualified implementation has been
identified. This is a no-go for the pinned runtime as supplied, not a
proof that all possible browser ports are impossible.

Alternatives evaluated:
- Zrimo (MIT/Apache-2.0) advertises DOC/XLS/PPT direct browser viewing but
  not RTF or four-format PDF export. ShrimpDocViewer provides worker
  rendering of RTF and OOXML but excludes legacy OLE formats.
- Office Oxide native Rust supports legacy-to-OOXML conversion, but its
  documented published WASM API does not expose saveAs. PDF Oxide's
  published WASM Office constructors accept OOXML; no complete four-format
  chain is established. A new combined engine would require independent
  fidelity, licensing, dependency and resource qualification.
- Existing self-managed native service is the lowest implementation-risk
  alternative if an authorized, available, company-managed compute host
  already exists. Cloudflare Containers require Workers Paid; a separately
  hosted company service may use an appropriately authorized existing
  protected connection, subject to actual Free-plan quotas and CPU tests.
  A published Cloudflare Tunnel requires a Cloudflare-managed domain.
  No host, domain, credentials, route or production activation are assumed.
  Do not use temporary public tunnels or third-party conversion APIs.

Preserve the existing inactive signed native transport, PDF viewer and
original-file download. No production CSP, authorization, database,
Storage, subscription, route, credential or deployment changes are made.
Stop adding binary-only probes unless they address a concrete unresolved
runtime requirement. Next decision gate: assess existing company-managed
host availability and an approved private transport, or explicitly scope
a new browser source port. Neither is production-qualified.

References:
- https://github.com/eze-paz/libreoffice-wasm/tree/ff4178cc8c5e599ffd05eed4d163bfb493a2bcd7
- https://emscripten.org/docs/porting/pthreads.html
- https://github.com/bnku/zrimo
- https://github.com/cjo4m06/shrimp-doc-viewer
- https://github.com/yfedoseev/office_oxide
- https://pdf.oxide.fyi/rust/docs/creation/office-conversion
- https://developers.cloudflare.com/containers/
- https://developers.cloudflare.com/tunnel/get-started/
- https://developers.cloudflare.com/workers/platform/limits/
