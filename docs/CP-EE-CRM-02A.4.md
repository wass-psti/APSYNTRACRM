# CP-EE-CRM-02A.4 — Signed runtime acceptance record

Status: OPEN — genuine signed read-only administrator acceptance verified; controlled writes and mobile acceptance outstanding.

## Fresh production evidence (2026-12-01)

- Existing production Worker version a0c6592a-1316-44cf-8cfb-47717a052d8c remains at 100%.
- Six hosted Employee Evaluation assets match their current main Git blobs: host, application, personnel editor, dashboard, repository, stylesheet.
- Production employee rows: 4, all linked; canonical department assignments: 0; evaluations: 0; activities: 3.
- DDA: 7 departments, 42 personnel. Exact candidate eligibility join returns 38 personnel, including 4 already linked and 34 not linked. None of the 34 unlinked personnel has Employee Evaluation module access.
- Three active domain administrators satisfy stored active profile, active membership, current workspace and module access conditions. This does not establish a genuine signed browser session.
- Original employee row fingerprint 41f0973ca6cc84051b0d9a7b43c5f764; identity fingerprint b5686217bd789676e5fe6843622c4a43; DDA department fingerprint 3cb33d29541a1f44b1eaabdf982fd3ce.
- Scoped role fingerprint 278a26b83c84efcfba2640c4f9e948d5; legacy role fingerprint 5dbfc6116aad3bb67a5b52ee8c51572d; workspace membership fingerprint 5b58a732a6a0f216deff3413863852e1. All match 02A.3.
- Production migration count remains 377. No production data, roles, credentials, migrations or Worker deployment changed during this checkpoint.

## Blockers

Browser connector list-tabs operation failed: Browser access requires the originating browser context. Open ChatGPT in the browser with the connected extension and try again. No genuine authenticated interaction was observed. Read-only SQL and static asset checks are not substitutes.

The live Employee Evaluation RPC inventory contains linking and lifecycle operations but no unlink or delete RPC. Existing employee update protects linked account identity. A link is not a reversible test action through the supported UI. No isolated target and exact cleanup procedure specific to this checkpoint have been established. Do not select an arbitrary real employee, create persistent test records, grant access, change credentials, or delete production records to satisfy acceptance.

## Remaining signed acceptance protocol

1. Attach the originating connected browser, with an actual Employee Evaluation domain administrator signed in to Work Management. Verify application view, actor scope and workspace without exposing credentials or tokens.
2. Open Personnel & departments. Verify expected 38 personnel, 4 enrolled, 34 unlinked, and the same seven DDA departments (reconcile any legitimate intervening changes). Search/select without submitting. Verify duplicate enrollment disabled and manual Add employee still available.
3. Open Departments and verify existing names, hierarchy, abbreviations and agreement with DDA. Do not create a test department merely for acceptance: the shared registry has no supported delete action.
4. Use an explicitly approved isolated test target and separately agreed cleanup/retention procedure for genuine linking. Capture the test record identity, membership, role, current revision, department and supervisor before writes. Verify success and duplicate rejection with fresh server readback. Do not alter real identities or application grants.
5. For a designated linked fixture, select an allowed existing department, verify revision and persisted stable ID; restore the agreed fixture state. Deactivate and reactivate only that fixture, verify role and identity preservation, stale revision rejection and refresh. Reconcile audit evidence and approved fixture disposition. Do not assume a restored active flag deletes audit or revision history.
6. Verify signed desktop and mobile, light and dark rendering; confirm no horizontal overflow, access to controls, selection and cancel behavior. Refresh and confirm session and data persist.
7. Reconcile original employee identities, rows, role assignments, department registry and memberships against pretest baseline, accounting separately for approved fixture audit evidence. Record actual signed evidence and close only after all acceptance gates pass.

No new feature work or migrations are required solely because the signed browser gate is unavailable.

## Resumed signed acceptance — 2026-12-01

- User provided a hosted Employee Evaluation management-view screenshot showing Work Management, four active employees, and the existing manual and personnel controls.
- In-app browser connector still returned originating-context error. On the authorized deployment device an existing Chromium CRM session was available. A separate acceptance tab opened the production Employee Evaluation route using the existing session, without extracting tokens, changing credentials, or navigating the existing TimeTracker tab.
- Actual signed UI displayed Management view, Work Management, Secure session, four employee cards and the existing QA fixture. The admin-gated personnel and shared DDA RPC-backed panels loaded successfully.
- Personnel panel: 38 selectable personnel entries, 4 already enrolled, 4 employee choices, 7 canonical department choices. Empty selection disabled enrollment; enrolled selection disabled duplicate enrollment; unlinked selection enabled explicit enrollment. Name search narrowed 38 to 1 and clearing restored 38. Manual employee form opened and canceled without saving.
- Shared DDA catalog: all seven IDs, names, abbreviations and parent fields matched fresh independent database readback: ENG, FIN, HR, IT, ML, OJT_PENDING, SALES. All parent fields null; abbreviations empty. No shared department mutation submitted.
- Desktop signed viewport 2056 x 1114: dark and light appearance both rendered without document or app horizontal overflow. Actual appearance toggle used; original Chromium dark appearance restored.
- Browser reload preserved signed management access and Work Management context, four employee cards and the fixture. Reopened panel returned 38 personnel, four enrolled, four employees, seven departments. Selected fixture showed linked participation and canonical department controls; canceled without saving.
- Temporary mobile acceptance window initially reported desktop viewport despite requested narrow bounds; later tab became unavailable. No mobile pass claimed.
- Existing M19635-QA-BOOTSTRAP is a linked active domain admin at revision 3, QA ONLY department, no canonical department, no active direct reports or related evaluations. Original QA record retained; earlier authorization was for bootstrap self-read, not a new lifecycle or linking mutation. No separately approved isolated write target or disposition has been established.
- Post-interaction production reconciliation: four linked employees, seven DDA departments, 42 DDA personnel, zero evaluations, three activities, zero canonical assignments, 377 migrations; fixture revision 3. All six original fingerprints listed above unchanged. No employee, department, access, role, membership, credential or migration changes.
- Milestones: M1-M3 verified using actual signed Chromium UI; M4 blocked by isolated write-target/disposition requirement; M5 read-only reload and continuity verified, post-write persistence pending; M6 desktop light/dark verified, mobile pending; M7 read-only preservation verified, post-write reconciliation pending; M8 open. No additional implementation or deployment required unless a demonstrated defect emerges.
