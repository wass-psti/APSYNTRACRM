# CP-INTRACOM-NATIVE-01B.4 — Supabase Migration Source Compatibility and Native Persistence Acceptance

**Disposition: CLOSED — M1–M7 accepted through the no-cost isolated compatibility route.**

**Evidence revision:** `090f07629e621d920bcbb73e70f0421a88cff567`  
**Repository:** `wass-psti/APSYNTRACRM` — PUBLIC  
**Production project:** `jtlusodorfnyzgyuewkz` — APSYNTRACRM  
**Production database:** PostgreSQL 17.6.1, `ap-southeast-2`

## Cost and environment decision

A Supabase-managed Preview branch was deliberately not created. The branch quotation was recurring hourly compute, and it was unnecessary for the acceptance objective.

Qualification used the existing GitHub Actions workflows with disposable PostgreSQL 17, the pinned Supabase CLI local replay environment, disposable GoTrue sessions and Chromium. These test services were removed at job completion.

No additional Supabase project or branch was provisioned. No new Supabase recurring compute was incurred.

**Scope qualification:** the tests establish migration-source and PostgreSQL/Supabase-CLI compatibility using disposable environments. They do not claim that a Supabase-managed Preview branch was provisioned or that its dashboard Preview check ran.

## Milestone disposition

| Milestone | Acceptance evidence | Result |
|---|---|---|
| M1 — Historical source reconciliation | Complete source manifest and SHA-256 inventory verified | VERIFIED |
| M2 — Applied-only archive preservation | Three exact archive sources remain outside the replay directory; no archived SQL replay | VERIFIED |
| M3 — Projection migration | Exact source digests and exactly one production registration per target version | VERIFIED |
| M4 — Preview compatibility | No-cost PostgreSQL 17 fresh-precondition, canonical replay, postcondition, idempotency and drift tests passed; local Supabase CLI replay also passed for the historical pair | VERIFIED — no-cost equivalent |
| M5 — Native persistence | PostgreSQL, two authenticated GoTrue sessions, lifecycle, reload, recovery and concurrency tests passed | VERIFIED |
| M6 — Responsive hosted acceptance | Current-main Worker deployment, asset parity and four-viewport INTRACOM browser acceptance passed | VERIFIED |
| M7 — Formal closure | Evidence and scope limitations recorded in this document | VERIFIED |

## M1 — Historical source reconciliation

Current-main workflow [48260635594](https://github.com/wass-psti/APSYNTRACRM/actions/runs/48260635594), revision `090f07629e621d920bcbb73e70f0421a88cff567`, reported:

- 222 recovered baseline migration files matched their SHA-256 manifest.
- 221 forward migration files matched their SHA-256 manifest.
- 443 unique migration versions reconciled.
- Three applied-only archive files matched their recorded SHA-256 digests.
- Three explicit same-version compatibility pairs passed source validation.

The manifest verifier reported no source digest mismatch.

## M2 — Applied-only archive preservation

The three production-applied archive files remain under `supabase/applied-only/`, outside the replay directory:

| Version | Archive bytes | SHA-256 |
|---|---:|---|
| `20261126044952` | 5,658 | `26f2050fdbb2c74147545ec9c35c525b20647d6cd7ea69b7a73f0b9c2160939c` |
| `20261203031632` | 1,463 | `33a277d31bf0488d14e93b54065bebd506b50a6c5147aeefb8dfa2c72f482cf5` |
| `20261208135043` | 8,842 | `d6a546388ac0c3ffae3f59eaa182d53c8fc4bdcd47489fc9a603dd918b1eaa7f` |

The `20261203031632` replayable counterpart is a validation-only same-version marker. It checks the historical precondition or canonical postcondition and does not execute the archived SQL or mutate the function.

The `20261208135043` replayable counterpart is a 375-byte no-op source. The exact 35-user production roster remains byte-preserved in the applied-only archive and is not seeded into disposable or unrelated environments.

## M3 — Projection and registration verification

The current-main source checks established these exact replayable source digests:

| Migration | Bytes | SHA-256 |
|---|---:|---|
| `20261208024123_intracom_directory_reconciliation_cp_intracom_native_01a.sql` | 6,351 | `30f735c3938d9b2bc761ab3deef193a992580a22bd990233db528c54b81c9082` |
| `20261208024930_intracom_ga_canonical_identity_cp_intracom_native_01a.sql` | 2,701 | `b58936e98329dfc6d315dfe2f7a6237f67138f96e55f0b56ef62f7dbbef5d42c` |
| `20261208135043_cp_intracom_native_01a1_ordinary_posting_roster.sql` | 375 | `95837bea42cee2146bdef3936a2cfb73f0527ffc2a0e5c8fa807629776b67694` |

A read-only production ledger query confirmed exactly one registration for each of:

- `20261208024123`
- `20261208024930`
- `20261208135043`
- `20261209000000`

The existing receipt migration `20261209000000_intracom_command_receipt_recovery_cp_intracom_native_01b.sql` remains registered exactly once. Its source is 2,620 bytes with SHA-256 `56204213bb8da8e5728d355785dc4951ecde0e06e318046d7424aa7cf7c6cdc3`.

No migration was applied or re-applied during this acceptance.

## M4 — No-cost migration compatibility

### Dedicated source-compatibility workflow

[Workflow 48260635594](https://github.com/wass-psti/APSYNTRACRM/actions/runs/48260635594) passed on current main.

Verified assertions:

1. The validation-only marker contains no schema or data mutation.
2. The fresh-replay historical precondition is accepted.
3. Canonical migration `20261203091000` applies the function change.
4. The expected postcondition and function comment are present.
5. Production-like replay of the marker and canonical migration is idempotent.
6. The exact historical multiline predecessor remains unchanged.
7. A deliberately unexpected function definition is rejected with `Bootstrap OT compatibility source drift`.

### Supplementary Supabase CLI replay

[Workflow 48260635591](https://github.com/wass-psti/APSYNTRACRM/actions/runs/48260635591) passed using the pinned Supabase CLI 2.121.0 and a disposable local Supabase stack.

The replay log confirms chronological execution of:

- `20261203031632_cp_tt_ot_bootstrap_self_review_recovery.sql`
- `20261203090000_cp_tt_ot_overnight_01.sql`
- `20261203091000_cp_tt_ot_bootstrap_self_review_recovery.sql`

The workflow reported `CP_TT_CRM_02A_8_REPLAY_PASS`, replayed its M45 baseline and 400 replayable production migrations (402 production ledger versions), and matched production/replay application-schema fingerprints and object identities.

The M45 replay is supplementary evidence for the historical migration pair; it is not represented as a full replay of every later migration in the repository.

## M5 — Native persistence acceptance

[Workflow 48260635600](https://github.com/wass-psti/APSYNTRACRM/actions/runs/48260635600) passed on the same current-main revision.

Both PostgreSQL and GoTrue/Chromium jobs succeeded.

Recorded acceptance markers include:

- `INTRACOM_M6_ALL_11_LIFECYCLE_ACTIONS_PASS`
- `INTRACOM_M10_IDEMPOTENCY_AND_CROSS_SESSION_CONCURRENCY_PASS`
- `INTRACOM_NATIVE_AMBIGUOUS_COMMIT_RECOVERY_PASS`
- `INTRACOM_M9_RELOAD_AND_TWO_SESSION_PERSISTENCE_PASS`
- `INTRACOM_NATIVE_DURABLE_RECEIPT_RECOVERY_PASS`
- `INTRACOM_M11_RESPONSIVE_ALL_PAGES_PASS` — four viewports, six surfaces, two themes
- `INTRACOM_REAL_GOTRUE_NATIVE_BROWSER_PASS` — two real disposable authenticated sessions, four viewports, light/dark themes

## M6 — Hosted responsive acceptance

[Workflow 48260635718](https://github.com/wass-psti/APSYNTRACRM/actions/runs/48260635718) passed on current main.

- Existing Cloudflare Worker `apsyntracrm` deployment completed.
- Current Worker version reported by the deployment job: `c15306f9-2d08-4b7c-9e81-b88cc73e3e06`.
- 973 exact public asset fingerprints were recorded.
- INTRACOM assets returned HTTP 200 and matched their repository bytes.
- Production Worker browser acceptance passed for desktop (1440×900), tablet portrait (834×1112), tablet landscape (1024×768) and mobile (390×844).
- INTRACOM responsive navigation, filters, thread cards and theme rendering passed without horizontal page overflow.
- The INTRACOM hosted browser acceptance reported zero page errors, console errors and failed requests.

The separate GoTrue/Chromium acceptance in M5 supplies the native authenticated persistence evidence; the hosted UI check is not misrepresented as a production data mutation test.

## Production preservation

Read-only checks confirmed:

- Production project `jtlusodorfnyzgyuewkz` remains `ACTIVE_HEALTHY`.
- PostgreSQL remains 17.6.1.
- Each of the four target migration versions listed in M3 is registered exactly once.
- No new Preview branch was created.
- No migration was applied to production, and no production ledger row was repaired or re-registered.
- The receipt migration remains outside this authorization for activation.
- Repository visibility remains PUBLIC.

## Inference-only and scope constraints

This implementation introduces no gradient descent, backpropagation, training, retraining, fine-tuning, model-parameter updates, training loops or model-training dependencies.

No unrelated security, authorization, role, grant or policy changes were made.

## Final disposition

**CP-INTRACOM-NATIVE-01B.4 is CLOSED using the no-cost isolated compatibility route.**

The migration source, applied-only archive, same-version compatibility marker, canonical migration, projection checksums, single production registrations, native persistence, hosted responsive acceptance and retained evidence have been verified.

A Supabase-managed Preview branch was intentionally not created. If a future requirement specifically demands that managed dashboard Preview integration, it remains a separate optional platform check and is not a prerequisite for this no-cost closure.
