# Fund Tracker: approved partial liquidation overdue marker
**Candidate only.** Not an activated migration or production release.

The deployed register projected deadline and liquidation status, but did not expose whether approved receipts left a financial balance. With the existing exact signed bank and partial-liquidation contracts, a synthetic ₱100 request with ₱50 approved and bank execution four days ago is overdue. A fully reconciled ₱100 approved request is not overdue. Both returned the same `APPROVED`, `released` and deadline fields. The shared registry excluded all Approved rows, so the partial-approved record lost its overdue marker. Actual deployed-source desktop and mobile rendering reproduced this; the bank snapshot and Company aging already correctly distinguish the outstanding partial. No Monday.com reference behavior is inferred here.

The registered current function body is MD5 `eb57b1665f2e0dd76fe53165e716d3e2` (production schema metadata verified), postgres-owned STABLE SECURITY DEFINER with empty search path and execute grants only to postgres/authenticated. The candidate changes only its already-authorized bounded page projection:
- Materialize the original page (identical selection/filter/order/limit), use a single existing composite unique-index lookup restricted to the page's request-ID array, then join that bounded result. Return one `liquidation_outstanding` Boolean, computed from Finance approval, non-rejected status and cumulative spend below the original request amount.
- This is not an amount projection or pending-review flag. A recorded bank-execution deadline must still be in the past for an overdue marker. Approved partials (including legitimate historical closed-partial reconciliation exceptions) remain marked while financially outstanding; settled and rejected records are not newly marked. Status labels, workflow policy and 72-hour bank deadline remain unchanged.
- An older response without a Boolean retains its existing rendering, without inferring financial authority or adding requests. A malformed value fails the existing register contract. No new RPCs, grants, indexes, timers, production data writes or additional API calls.

## Local correctness evidence
Exact registered SQL and existing disposable fixtures reproduced nine scenarios in authenticated Finance and Requestor scopes. After the candidate, original 1/5/100-page responses were identical after removing the new Boolean, unauthorized/foreign/inactive/missing actors were denied, and ACL/function attributes plus request, cumulative liquidation, submission, bank, attachment and audit fingerprints were unchanged. Actual full-shell React/Solid and direct native renderer checks covered desktop/mobile light/dark (12 layouts), nine rows and exactly three overdue markers; all three registered company reads and zero per-row deadline calls were retained. Browser transport used synthetic signed SQL responses; this does not certify genuine production sessions.

## Performance acceptance (must pass before release)
The PGlite prototype's isolated 10,000-row six-pair repeat yielded median/p95 milliseconds:
| page | baseline median/p95 | candidate median/p95 |
| --- | ---: | ---: |
| 1 | 85.09 / 175.97 | 114.56 / 143.31 |
| 100 | 85.76 / 99.74 | 92.64 / 136.56 |
| 2000 | 314.96 / 517.39 | 293.44 / 380.74 |

This is local PostgreSQL-compatible evidence, **not proven performance parity**. Default-page p95 and single-row median regressed in that repeat. A separate first trial also measured a 2,000-page improvement. EXPLAIN confirmed one existing unique-index scan with exactly 1, 100 or 2,000 page-matched rows, no unbounded liquidation scan.

The existing disposable PostgreSQL CI lifecycle now runs a pre-registered performance gate using 10,000 synthetic requests, half owned by an actual signed Requestor fixture and half Finance. For each Finance/Requestor path and 1/100/2000 page size, run a warmup pair then six alternating exact baseline/candidate pairs. Existing response digests must match for every pair. Median increase must be at most 15% or 5 ms absolute; nearest-rank p95 increase at most 25% or 10 ms absolute. All six paths must pass. Raw paired timing evidence is logged even on a performance gate failure; hold the candidate if actual PostgreSQL shows material regression. No new CI job, production workload or index is introduced. Genuine signed acceptance and 11 hosted production checks remain mandatory; migration approval is separate.

The existing disposable GoTrue/PostgREST/Storage rehearsal additionally seeds a distinct partial-approved and a fully settled approved WASS record with the existing bank execution, liquidation and approval RPCs under the Finance fixture identity. It verifies the normal signed register response and one actual overdue/non-overdue row each as Finance desktop and Requestor mobile, preserving all original signed attachment, timeline and inline submission assertions. The release owner must add the exact newly allocated PR number to the existing same-repository signed rehearsal guard; no general widening or extra job. These genuine signed checks are pending CI.
