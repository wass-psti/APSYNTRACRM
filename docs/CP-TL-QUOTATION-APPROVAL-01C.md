# CP-TL-QUOTATION-APPROVAL-01C.1

Source-only lifecycle candidate, following qualified 01B.3. No production
migration or configuration. The live database has no activated legacy
final-decision RPC; use a quotation-specific wrapper following the existing
signed review transaction pattern rather than activate unrelated workflows.

An assigned reviewer may reject or request revision while a captured
quotation revision is pending. Decisions use the same document and board
locks as approval; the immutable record retains actor, stage, reason and
timestamp. Repeating the identical decision is idempotent. A competing
decision, stale revision, non-assigned reviewer or later approval cannot
alter the recorded outcome. Revision requests preserve the prior plan and
review evidence; a new signed save recalculates the plan.

Historical revision bundles derive negative decision state from the immutable
decision record. Fixtures exercise all four assigned stages for both negative
decisions, revision recapture and approved supersession. Separate independent
session concurrency, full read projections and frontend wiring remain gates.
