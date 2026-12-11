# CP-PL-PDE-ACT-04C.9 — Native quotation issuance dependency

ACT-04 M5 delivered at f4f18b401f2520cfefb985e59a25df8f3543a645. Existing production quote QT-2026-0001 is DRAFT. The private original gateway requires an actual disposable mailbox receipt and scanning before it records SENT. Neither is appropriate for the native production path.

## Inactive orchestration candidate

Separate generation and manually recorded external delivery. Reuse the existing customer-only quotation PDF definition and DOCX generator in a trusted server renderer. The new server module validates identities and source/version binding; generates two immutable artifacts through an adapter, rereads bytes and verifies size and SHA-256; requires explicit external-delivery method, real timestamp and reference; rereads both originals before a separate transaction. No SENT transition occurs in generation. No email, no false scan claim, no direct quote status mutation. The nine focused tests use isolated adapter fixtures; not actual production or genuine PDF/DOCX rendering.

## Remaining integration gates

Implement private SQL prepare/register/read/delivery functions as an inactive migration candidate. Reuse signed context, quote_current_draft, latest revision and approval checks, lead locking, existing attachment and audit records. Preserve supersession, follow-ups and procurement invalidation. Lock/recheck source and version, ensure one current generation and atomic delivery, preserve previous immutable originals. No scan attestation for unscanned native objects.

Implement a separate native quotation Edge function with existing pinned renderers, private Storage, genuine GoTrue identity and owner-only SQL functions. Do not modify deployed project-leads-procurement v1. Wire existing quotation workspace to generate, download and record manual external delivery under inactive activation; preserve disposable behavior. Qualify real PDF and DOCX bytes, signed role checks, concurrency, stale versions, replay, approval, lifecycle and full handover. Existing handover checks must be inspected for native quote compatibility without bypassing PO or procurement requirements.

No production migration or runtime activation by this slice. Consolidate remaining implementation into this draft PR; qualify disposable actual runtime before exact production authorization, merge and serialized delivery. Actual synthetic delivery must be truthful and signed; no SQL seeding SENT/ACCEPTED. No new dependencies, roles or training paths.
