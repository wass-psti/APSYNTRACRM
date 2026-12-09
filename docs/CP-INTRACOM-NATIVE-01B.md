# CP-INTRACOM-NATIVE-01B — Durable Command Receipt Recovery

**Status: CLOSED — R1–R10 verified.** R9 signed production operational acceptance is complete; R10 formal closure is recorded in this revision.
**Production project:** APSYNTRACRM (jtlusodorfnyzgyuewkz), PostgreSQL 17.6.1, ap-southeast-2.
**Public repository:** wass-psti/APSYNTRACRM. Repository visibility remains PUBLIC.
**Implementation PR:** #1244, merged as 1055b4573ad062cce205a9def64aaf1a5ad722f1.
**Current repository main at R10 closure:** 9b3374fb165402d0dd0b5c164adc3d2f952f9a79.
**Verified production Worker source:** 9b3374fb165402d0dd0b5c164adc3d2f952f9a79.

## Objective

Recover a native INTRACOM command whose database transaction committed but whose HTTP response did not reach the browser, including after a full page reload or browser closure. Preserve the existing signed session boundary, native portal, six original RPC contracts, ordinary posting roster and all existing role assignments.

## Delivered implementation

1. Added public signed receipt lookup intracom_receipt_v1 and private intracom.signed_receipt.
2. Reused the exact workspace/actor/request advisory transaction lock used by intracom.signed_submit so receipt lookup waits for an in-flight command to commit or roll back.
3. Rechecked the active Work Management session and current thread visibility before returning a committed acknowledgement.
4. Persisted only opaque request UUIDs in workspace-and-user-scoped browser storage. Command envelopes, titles, replies and discussion content are never persisted.
5. Reconciled pending request IDs during native portal initialization. A committed receipt restores the original discussion; a definitive missing receipt safely releases the pending ID; authentication, visibility and transport failures retain the pending ID and prevent a different mutation from proceeding.
6. Preserved exact-envelope retry behavior during the mounted session and existing command idempotency.

## R1–R8 — implementation and release gates

| Gate  | Acceptance                                                                                                                          | Disposition |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| R1–R6 | Native receipt recovery design, signed RPC, repository adapter, opaque storage, recovery state machine and regression qualification | VERIFIED    |
| R7    | Public-main integration, current-head checks and release certification                                                              | VERIFIED    |
| R8    | Exact production migration activation and readback                                                                                  | VERIFIED    |

Production migration 20261209000000_intracom_command_receipt_recovery_cp_intracom_native_01b.sql is registered exactly once in the APSYNTRACRM migration ledger. The R9 readback contained 431 entries; the subsequent independent Engineering migration 20261209051711 raised the current production ledger to 432 entries. The INTRACOM migration remains registered exactly once. The committed migration source is 2,620 bytes with SHA-256 56204213bb8da8e5728d355785dc4951ecde0e06e318046d7424aa7cf7c6cdc3; no second application was performed.

The migration adds only the receipt lookup functions. The six original public RPCs remain present and unchanged:

- intracom_directory_v1
- intracom_list_v1
- intracom_detail_v1
- intracom_submit_v1
- intracom_toolbox_v1
- intracom_participation_v1

The seventh public endpoint, intracom_receipt_v1, is installed. Authenticated execution is present; anonymous execution is absent. The migration did not add roles, memberships, department grants, group grants, moderators, HR/IT access or reporting permissions.

## R9 — signed production operational acceptance

**Disposition: VERIFIED.**

Production inspection and read-only acceptance established:

- The production portal was signed in as Amalia P. Señagan in the Work Management workspace, using native CRM data with live synchronization connected.
- The production profile and workspace membership matched the active Auth session record used for the database session-context probe.
- Under the authenticated database role and the active production session context, intracom_directory_v1 returned the expected actor.
- intracom_receipt_v1 returned the intracom-command-receipt-v1 contract for a previously unused request identifier, with found=false and response=null.
- The read-only acceptance transaction was rolled back. No production discussion, command or receipt test records were inserted.
- Production currently contains zero command receipts and zero incomplete receipts. Consequently, found:true replay was not manufactured in production; committed-receipt replay is covered by the isolated two-session GoTrue/Chromium acceptance.
- The six original RPC definitions remain present. All seven public RPC wrappers are executable by authenticated; anonymous execution is not granted.
- The ordinary posting roster remains exactly 35: ENG 21, FIN 3, GA 1, IT 3, ML 5 and SALES 2. Moderation grants remain zero and group grants remain zero.

The database connector performed the production SQL probe with JWT claim context bound to the existing active Auth session record; it did not independently validate a bearer JWT signature. The production portal's signed-in live session was independently observed, and the cryptographic GoTrue/PostgREST session path was exercised by the disposable acceptance workflow below.

## R10 — formal closure

**Disposition: VERIFIED.**

Current-main dedicated workflow 48234649838 completed successfully against commit 7985e5b1111faf7f4b7e13cc07a7f770ebf75c95:

- PostgreSQL job: PASS.
- GoTrue/Chromium job: PASS.
- Signed RPC fixtures: PASS.
- Independent concurrent transaction tests: PASS.
- Receipt lookup waits for submit lock: PASS.
- Two real disposable GoTrue sessions: PASS.
- Full reload and same-session refresh recovery: PASS.
- Durable receipt replay and rejected-retry preservation: PASS.
- Missing receipt, unavailable endpoint and session-error recovery: PASS.
- Four responsive viewports and light/dark themes: PASS.

Mainline production workflow 48233135215 completed successfully against commit 7985e5b1111faf7f4b7e13cc07a7f770ebf75c95. The subsequent current-main workflow 48235195129 also passed against 9b3374fb165402d0dd0b5c164adc3d2f952f9a79 and deployed the validated package to the existing Cloudflare Worker:

- Current Worker version: 91dbec30-177f-4532-9e3c-60c012b7f566.
- 970 exact public asset fingerprints recorded.
- Hosted inventory parity: 19 assets matched current repository main.
- Production deployment outcome: success.
- INTRACOM browser runtime: PASS across desktop, tablet portrait, tablet landscape and mobile, with no horizontal overflow.

## Preserved invariants

- The six original signed RPC contracts and their audience semantics are unchanged.
- The 35 ordinary posting grants remain unchanged.
- Moderation grants remain zero; group grants remain zero.
- No new roles, department memberships, group memberships, moderators, HR/IT access or reporting permissions are introduced.
- No CRM authentication or existing workspace selection behavior is replaced.
- No synthetic fallback is introduced in native mode.
- Browser storage contains only opaque request UUIDs, never command envelopes or discussion content.
- No production test discussions or receipts were created.
- No gradient descent, backpropagation, training, retraining, fine-tuning, parameter updates or model-training dependencies or execution paths were introduced.

## Final disposition

**CP-INTRACOM-NATIVE-01B is CLOSED at R10.** Production migration, signed receipt endpoint, ordinary roster preservation, current-main CI, GoTrue/Chromium recovery qualification and Cloudflare production delivery have been verified. No further implementation is required for this workstream.
