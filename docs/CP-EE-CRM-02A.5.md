# CP-EE-CRM-02A.5 — Controlled fixture mutation acceptance

Status: OPEN — signed mobile presentation verified; write-target disposition outstanding.

## Designated account preflight — 2026-12-01

The user explicitly designated their existing CRM account for testing. The account is active, platform employee, with active Work Management and personal workspace memberships. It has no existing Employee Evaluation record, DDA personnel record, or Employee Evaluation application access. The account is available in the existing Work Management DDA unassigned-personnel registry (one matching UUID). No account, role, credential or membership changes are necessary.

The production linking contract requires an existing DDA.person row in the selected workspace and rejects missing personnel. Actual signed personnel search returned zero matches for the designated account and restored 38 entries after clearing the search. Therefore supported DDA registration must precede enrollment. Existing DDA personnel and Employee Evaluation interfaces have no supported personnel deletion/unlink workflow. Registration and enrollment are persistent operations, and an explicit department/position selection and post-test retention or precisely authorized cleanup disposition must be established before writes. No arbitrary profile values, application grants, or irreversible test enrollment assumed.

## Genuine signed mobile acceptance

Existing authorized Chromium session; isolated temporary window; actual CSS viewport 410 x 779. The admin-gated personnel and shared DDA panels loaded from production.

| Panel | Theme | Entries | Document/app/panel horizontal overflow | Visible controls within viewport |
| --- | --- | ---: | --- | --- |
| Personnel | Light | 38 | None | 10/10 |
| Personnel | Dark | 38 | None | 10/10 |
| Departments | Light | 7 | None | 8/8 |
| Departments | Dark | 7 | None | 8/8 |

An initially hidden clear-search control was excluded from visible-control geometry checks. Dark appearance restored and the isolated temporary window closed. This is desktop Chromium at a mobile-sized viewport, not physical-device touch acceptance. The prior desktop light/dark and signed refresh checks remain valid.

## Preservation and remaining gates

Post-check production readback: 4 employee records, all linked; 7 DDA departments, 42 DDA personnel; zero canonical assignments, zero evaluations, 3 activities, 377 migrations. Identity, original employee row, DDA department, scoped role, legacy role and workspace membership fingerprints all match the 02A.4 baseline. No production directory mutations submitted. Existing bootstrap QA administrator was not modified.

M1 partial (specific account approved; registration data and final disposition outstanding); M2-M4 pending prerequisites; M5 verified at signed responsive viewport level; M6 baseline verified, post-write reconciliation pending; M7 open. No new migration, deployment or feature reconstruction is required to resolve the account onboarding prerequisite. Retain existing access separation.
