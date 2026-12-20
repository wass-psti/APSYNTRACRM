# R143E6 — Boards frontend + backend reconciliation draft

**Release hold. This is not the completed local-to-production parity rollout.**

Source: APSYNTRACRM-main(6).zip, reviewed against main
40ba7faea874acad7702642f192a1873e3e34682 (previous R143E5 merge).
The archive was a mixed working tree; its shared app.js and data.js are older
than main for many native apps. No native-app files or production data were copied.

## Runtime candidate
- Keep the R143E5 presentation, current main security guards, signed access,
  scoped Board cache and R143E4C recovery logic.
- Add local signed text-update clients and a scoped update panel to the existing
  ordinary item drawer. Posting requires the signed read's canPost, existing
  editor access, revalidation, and a matching receipt. Do not retry uncertain
  writes. File metadata behavior is not changed.
- Add lazy explicit child expansion using the archive's signed, parent-scoped
  subitem panel and compare-and-swap mutation contract. Disable automatic
  unauthorized mutation replay and close the expansion on host rerender.
- New local Board modules are imported for reconciliation. They are not all
  wired to production entry points. No fake data, unsupported control or
  preference change is enabled merely because the source module exists.

## Continuation: group management and column descriptions
- For signed ordinary boards, add group accent editing with compare-and-swap,
  duplicate items or text updates, compatible-board move with signed destination
  discovery and fresh readback of source/destination and item counts, and XLSX
  export of loaded group rows. Unsupported records remain blocked by the RPC.
- Add revision-bound, optional column-description reads, header indicators and
  manager-only signed editing with readback. Ambiguous write outcomes disable
  repeat submission; neither these features nor the earlier item updates/subitems
  changes modify production data during qualification.
- Reconcile the production catalog against the local SQL using read-only
  observations. The 12 public RPCs and private helper checked match the final
  R143D1 candidate's normalized routine bodies. The two ledger projections
  and verified hashes are in backend-source/verified-ledger. Item ID RPCs
  are still absent. The archives are not executable migrations.

## Source-only inventory
source-manifest.json records archive source paths and SHA-256 hashes.
source-review holds conflicting implementations, local acceptance source and
ordinary-board host excerpts for the next integration slices. The original
stylesheet delta is intentionally not applied over R143E5. Historical installers,
generated evidence, node_modules, and non-board features are excluded.
The legacy acceptance source is not registered as passing mainline tests.

backend-source contains original SQL candidates, including staged R142
appearance/updates, subitems, group operation expansion and column descriptions;
older item-ID, recovery, column metadata and group operation revisions; and
R143D1 group recovery. Some are alternate or superseded versions of the same
contract, **not a migration sequence**. No SQL under supabase/migrations or its
manifest is changed; no production migration has been executed. Do not run
every candidate, do not introduce old ledger versions, and do not reapply
already installed versions.

## Merge blockers
- Reconcile remaining board host wiring: multi-field search/sort/filter,
  pinning and display, remaining local group menu and recovery parity,
  column types/Item ID, menus, discussion, activity export, board
  options, collaboration and item drawer. Validate actual behavior, rather than
  treating transfer of modules as completion.
- Hosted migration ledger and normalized routine comparison is recorded;
  disposable replay reconciliation and the missing Item ID RPCs remain unresolved.
  Resolve only outstanding schema via
  new forward migrations or governed staged activation; test in disposable
  PostgreSQL/Supabase with editor/viewer/unauthenticated denials, native-board
  restrictions, preservation of IDs, subitems, values, updates and attachments.
- Run actual signed browser workflows at desktop/mobile and visual acceptance
  against the ZIP. In addition to baseline checks, run new update and subitem
  create/read/edit/recovery workflows and an uncertain-write/no-retry test.
- Verify the exact PR head and deployed asset version. Do not mark ready
  solely because static tests or inherited CI checks pass.

No production deployment is authorized by this source-transfer draft.

## R143E7 qualification continuation
- Temporary two-field search, two filter rules (all/any), secondary sort,
  column pin range and independent row/header heights on ordinary Boards.
  Candidate Item ID display/configuration uses a signed availability probe,
  revision-guarded mutation, fresh readback and authoritative ordinal batches.
  Height-aware virtual windows preserve spacer geometry. Activity export uses
  the signed loaded history window and rechecks view authority.
- Reviewed Item ID candidate in backend-source/qualification: fixes the
  INSERT/UPDATE/DELETE trigger branches, requires the ordinary-board signed
  capability and excludes hidden groups from reads and activation backfill.
  It is not registered for production replay.
- The dedicated local Supabase CI fixture installs the candidate after a
  loopback-only guard. Using actual GoTrue JWTs and PostgREST/Storage, it checks
  owner adoption, viewer/anonymous/native denial, stale revisions, immutable
  numeric values, preservation across Archive/Trash restore and continued
  allocation. The fixture models the board schema and related rows; it does
  not replace full production-schema replay or prove all collaboration APIs.
- Discussion has no signed durable local contract; do not silently enable its
  in-memory prototype. Additional column settings, complete collaboration
  parity, conditional coloring and production visual acceptance remain gates.

The live public login HTML observed on 2026-12-20 references team-boards-r143e5.
R143E7 changes the entry and ordinary-board theme markers to team-boards-r143e7.
A draft branch is not deployed; authenticated production Board comparison
requires a reviewed deployment and signed access.
