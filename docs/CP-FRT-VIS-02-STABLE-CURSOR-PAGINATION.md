# CP-FRT-VIS-02 — Stable Cursor Pagination and Complete Company Register

## Objective

Remove the 100-request completeness ceiling from Fund Tracker company registers without changing the existing safe-list RPC contract, company-scoped financial projections, approval workflow, liquidation workflow, or company action semantics.

## Database contract

Add `public.frt_board_list_page_safe(uuid,text,text,timestamptz,uuid,integer)`.

- Uses the existing `private.frt_current_role(workspace_id)` membership resolver and the existing authenticated safe-read pattern.
- Filters by the same workspace, company, active/non-archived request population and title/voucher search as the existing safe-list.
- Uses descending keyset ordering on `(created_at,id)`.
- Adds a partial composite index on `(workspace_id,company_id,created_at DESC,id DESC)` for active requests, matching the company filter and cursor order.
- Accepts both cursor values together or neither; rejects incomplete cursor pairs.
- Bounds page size to 1–100.
- Returns `rows`, `nextCursor`, `hasMore` and `totalCount`.
- Preserves the existing safe projection, including filing state, approval stage and the existing request-owner edit indicator.
- Leaves `frt_board_list_safe(uuid,text,text)` in place for older consumers.

The total count represents the matching company/search population when that page query executes. Keyset pagination prevents offset drift from new records inserted ahead of the current cursor; it is not a cross-request database snapshot. The client reconciles the initial authoritative count against the rows retrieved and does not mark a partial result complete.

## Frontend integration

- `loadFRTCompanyRequests` reads pages until the cursor is exhausted, detects repeated IDs and invalid/non-advancing cursors, and returns completion metadata.
- The selected-company request projection and the WAO/WASS/PSTI unified register use the same helper.
- Company pagination is independent; one company's cursor never advances another company's register.
- Native Fund Tracker search uses the same page reader, including results beyond the former first 100.
- Collaboration's company-wide audit association now resolves IDs from the complete active company request population rather than the former bounded safe-list. Single-request reads retain their existing request-specific check.
- Existing financial dashboard reads remain company-selected and unchanged.
- If the new RPC is not yet installed, the client may use the old safe-list for compatibility, but marks that company as partial/legacy-limited. It never labels that dataset complete.

## Validation

The disposable PostgreSQL acceptance creates 125 synthetic requests for each of WAO, WASS and PSTI with tied `created_at` values. It verifies:

- Three pages per company at page size 50.
- Exact 125-row coverage with no duplicates or omissions.
- Stable descending `(created_at,id)` ordering across page boundaries.
- Independent company counts and company filtering.
- Presence of the active-company cursor index.
- Authenticated execution and no anonymous execution for the new RPC.
- Company-wide collaboration audit association beyond the old 100-row ceiling.

Frontend tests cover multi-page aggregation, more-than-100 results, search, cursor repetition, malformed responses, legacy fallback status, company projection preservation, and partial-register rendering.

## Scope exclusions

- No new roles, permissions, RLS policies, membership rules, or action authority.
- No changes to request creation, approval, release, bank execution, liquidation, audit write semantics, attachment storage/upload/download/deletion, or financial calculations. Attachment-count metadata reads only are paginated so the register can hydrate every loaded request.
- No replacement or removal of the existing safe-list RPC.
- No model training, gradient descent, backpropagation, or parameter-update loops.
