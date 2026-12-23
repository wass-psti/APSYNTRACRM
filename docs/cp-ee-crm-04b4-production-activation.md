# CP-EE-CRM-04B.4 — Production activation and confirmed mappings

## Activation record (2026-12-05 Philippine time)

The user explicitly approved the exact coordinated SQL package and the two department mappings, while leaving supervisor assignments, evaluation period and opening/closing dates unconfirmed. The closed evaluation window was preserved.

Frontend: PR #1120, main revision `3f5318aa7678469dc2fdd86135c1fc1fd3b3c375`, Cloudflare Worker version `b8771e69-fb29-43ae-a3f0-63ae5363f8c2`. Principal workflow 47465137935 succeeded; Employee Evaluation workflow 47465137795 succeeded. Seven independently retrieved hosted application assets matched the main revision. No new frontend change was needed.

Production schema activation used the exact committed review candidates, in one transaction with preflight fingerprints, bounded lock/statement timeouts and postconditions before commit:

| Component | Git blob | SHA-256 |
|---|---|---|
| Preflight | 1c61b6ee2aa89c3f81c8ef5ff6c5a99cf5d8f4a9 | e241c630a58081c24f63971255f563826b4431232051f24007be85ceb3f4dd7a |
| Framework uniqueness | ca952285ddb6685940d5bddbddcfc478703eeefe | 9681a0fae044adf99a714f0c0ec527d414d2a3e339d536760264ee27825c4e5b |
| Catalog and persistence | 83033c942fa4959614d1e46dd640925581089ff0 | cc3e2093653e8fd77bd8e3a0ea31d5c43c28613c1d15ce83f4338f027ce134af |
| Snapshot activation | 17673bb65e9ad3d89859cd2c816c25824a0fe76d | 63b882c63f7565c1085420feaf6fec29a206be1a87364eb41b33d06b9137a0c9 |

Commit marker: `CP_EE_CRM_04B4_ATOMIC_PRODUCTION_ACTIVATION_COMMITTED`. Independent live query confirmed `UNIQUE NULLS NOT DISTINCT (workspace_id, employee_id, period, framework_key)`, new catalog version `v3-approved-catalog-3` and the following deployed function-definition MD5 fingerprints:

- employee_evaluation_save_v3: 318186c91d5dd359023829d281a6948b
- employee_evaluation_management_snapshot: 7041061690c68d1d448d6057fbb55017
- employee_evaluation_catalog_versioned: 68c1b11d9eb99599450c9daab0dda2d1
- employee_evaluation_score_versioned: 92b5dc8217127b31185daaea8f4ce65e

Existing function ACLs, owners, security-definer attributes, search paths and all other existing evaluation function definitions were checked inside the transaction. New scoring/catalog helpers remain internal. The eight approved catalogs (six Staff departments, Quick, Leadership) returned the expected counts and score 4.00 for all-four test ratings; OJT is unsupported. No evaluation or personnel records were created by activation. The historical candidate filenames are retained as immutable provenance: despite their NOT-APPLIED names, these exact three blobs are now applied in production. This direct SQL execution does not itself establish migration-history or full replay parity; reconcile under the existing migration governance before claiming replay certification.

## Confirmed department reconciliation

Using the signed hosted management interface and the existing revision-aware canonical assignment RPC:
- QA ONLY → Information Technology: revision 3 to 4, signed audit confirmed, supported IT Staff catalog.
- HR and Administration → General Administration: revision 1 to 2, signed audit confirmed. General Administration already existed in TimeTracker/Teams but not DDA. One missing shared DDA reference was created through existing department management; no new Team or TimeTracker department was created. The existing HR and Administration department was retained. General Administration does not have an approved Staff criteria mapping; do not silently reuse HR criteria. Quick and Leadership catalogs do not require a departmental Staff catalog.

Live readback: 8 DDA departments, 8 TimeTracker departments, 8 Teams, 5 active enrolled employees, zero missing DDA mappings, zero supervisor assignments, zero evaluations. Period remains Not configured / Closed, settings revision 1, dates null. No role changes or authority expansion.

Hosted Chromium and Brave management views showed all three framework choices, both corrected department labels, closed period and zero creation buttons after refresh. Neither was verified as an ordinary employee session; no genuine supervisor session exists yet. No production lifecycle test records were created.

## Outstanding acceptance

Keep CP-EE-CRM-04B.4 open. Confirm General Administration Staff criteria (or explicitly exclude Staff assessment for that department), actual supervisor/subordinate assignments, first evaluation period and dates, and authorized acceptance records. Certify genuine admin/supervisor/employee workflows before final operational readiness. Do not open the period until confirmed. No training, backpropagation, gradient descent, model updates or training dependencies were added.
