# CP-FRT-PARITY-02 — Signed Fund Release Tracker audit

## Evidence and scope

On 2026-12-31 Manila time the actual signed Monday.com Fund Release view was inspected read-only (no live request, approval, transfer, liquidation, attachment, archive, deletion, comment, or export committed). The reference was compared with APSYNTRACRM's existing Fund Tracker source after #1957 and #1961. Reference-only AI controls, names, financial records, storage IDs and default values are intentionally not imported.

| Reference workflow | APSYNTRACRM status and follow-up |
| --- | --- |
| Company selector, New Fund Request three-step wizard, finance review and transfer confirmation | Existing signed role and company contracts remain authoritative, including the amount-dependent approval and actual bank execution rule. The selector is independent of action visibility. |
| Released request details, inline Complete Liquidation and activity timeline | #1957 and #1961 are already certified. Keep original requested amount, cumulative receipts, 72-hour due date, actor names and reviewed partial outstanding state. |
| Multi-select Batch Liquidation, with one shared supporting documents picker | **Confirmed gap.** CP-FRT-PARITY-02A adds shared file selection while retaining per-request receipt fields and notes, applicability checks, per-request signed storage, and sequential signed writes. |
| Registry Requestor and Intercompany Perspective (Global/Lending/Borrowing) filters | **Confirmed gap.** Existing general search is not an exact requestor filter. Implement later with authoritative paged identities and signed intercompany meanings; no page-only filtering or inference from free text. |
| Executive Dashboard pipeline, category summary, six-month trends | Existing equivalent sections; retain signed data and scope. |
| OPEX period controls, trend/category/department export, net position, risk matrix, archive inclusion | Existing authorized analytics and CSV exports. Reference also exposes a pauseable auto-refresh, Save and general download controls. Their exact persistence/export formats are not confirmed; avoid speculative implementation. Preserve actual budget-versus-requested distinctions and bounded quiet-refresh behavior. |
| Activity Log, comments, attachments, bulk import, archive storage with recovery | Existing signed activity and archive paths, including financial record preservation. Do not import unsafe permanent-removal behavior. |
| Manage Company | Three company choices were confirmed. Settings edit form not exposed on the signed reference account; APS already has independent company profile management. Do not invent options. |
| User Manual | Existing workflow guide; keep APS-specific rules and no AI. |

The reference Approved KPI filter returned an empty list despite a nonzero Approved count. Do not reproduce that defect. Exact write-side reference semantics, Finance approval side effects, and OPEX Save behavior were not tested against operational data.

## 02A acceptance

- One shared picker; copy to every currently included request only, with individual supporting documents untouched.
- Existing maximum 20 documents including saved receipts, 15 MiB per file, MIME validation and signed eligibility remain intact.
- Duplicate name/type/byte-identical documents in the same request fail before batch writes, including a duplicate in a later request. The same shared file may legitimately be recorded in separate requests, each scoped and verified by the existing contract.
- Synthetic desktop/mobile viewport light/dark browser checks; actual disposable GoTrue/PostgREST/Storage signed desktop Finance and mobile Requestor batch acceptance, exact uploaded/downloaded bytes, two unique writes per lane, no new migration, no production fixture records.
- Full CI and all hosted deployment checks required before declaring live.
