# CP-EE-CRM-02A.5 — Controlled fixture mutation acceptance

Status: VERIFIED — signed production acceptance complete; authorized personnel records retained.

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

## Final signed mutation certification — 2026-12-01

The user explicitly approved persistent registration and enrollment of the designated existing CRM account, Work Management, IT department, position Information Technology, retention after acceptance, restoration to active participation and IT, and preservation of existing CRM access and roles.

- Genuine signed DDA form selected the canonical account and saved IT and Information Technology. Optional company and employee identifier remained unspecified; no department-head flag. Independent production readback and one save-person creation event confirmed registration.
- Genuine signed EE personnel selection returned exactly one matching account after DDA registration (39 eligible overall). Explicit enrollment committed one new linked employee at revision 2. No module grant was made. Subsequent signed selection identified the enrolled account and disabled duplicate enrollment. Server-side duplicate rejection was previously verified in disposable simultaneous PostgreSQL tests; no unsupported production RPC replay was attempted.
- Signed department assignment IT -> ENG committed revision 3, UI reported Employee change saved and confirmed, independent readback verified ENG. Reopening the panel returned ENG. Restoration ENG -> IT committed revision 4, UI confirmation and database readback passed. DDA personnel department remained IT throughout.
- Signed linked deactivation committed revision 5, UI confirmation and four active cards; CRM profile remained active, platform and domain roles employee, membership active, no module grant. Signed reactivation committed revision 6, UI confirmation and five active cards. Final readback verified active participation, IT canonical department, job title Information Technology, employee role, same account link, null supervisor, and unchanged account/access state.
- Reload of the isolated Chromium acceptance window retained signed Work Management management view, five active cards, 39 personnel, five enrolled, five employee choices, seven departments, target IT and active state.
- Six target-specific EE audit records at revisions 1 through 6: creation, linking, IT to ENG, ENG to IT, deactivation, reactivation. All six attributed to one active domain administrator. One DDA creation audit event. Audit records retained intentionally.
- Final production counts: 5 linked employees (+1), 43 DDA personnel (+1), 7 departments (unchanged), 1 canonical assignment (+1), 0 evaluations, 9 EE activity records (+6), 377 migrations (unchanged).
- Excluding only the approved new employee, original identity fingerprint b5686217bd789676e5fe6843622c4a43 and original employee row fingerprint 41f0973ca6cc84051b0d9a7b43c5f764 match the pretest baseline. Department registry fingerprint 3cb33d29541a1f44b1eaabdf982fd3ce, scoped role fingerprint 278a26b83c84efcfba2640c4f9e948d5, legacy role fingerprint 5dbfc6116aad3bb67a5b52ee8c51572d, workspace membership fingerprint 5b58a732a6a0f216deff3413863852e1 all unchanged.
- M1 approved target and retention; M2 signed linking and duplicate UI prevention plus prior disposable backend rejection; M3 department writes and persistence; M4 linked lifecycle and restoration; M5 prior signed 410 x 779 mobile light/dark; M6 final audit and preservation; M7 final certification record: all satisfied. No runtime changes, new migration, new access grant, or redeployment required.
- Scope limitation: no physical mobile touch test, no live forced duplicate RPC replay, no new evaluation submission or review workflow certification. Existing V3.0 evaluation submission foundation remains outside directory acceptance. Original browser tab changed routes during initial testing; a separate acceptance window was used for remaining operations. No demonstrated product defect inferred from navigation.

CP-EE-CRM-02A directory integration and its signed acceptance are closed. The approved new personnel and employee records remain active in IT.
