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
