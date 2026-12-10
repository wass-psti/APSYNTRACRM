# CP-DB-CPU-20B — Migration ledger identity reconciliation

## Production identities

The live production Supabase migration ledger registers:

| Migration | Production version |
| --- | --- |
| CP-DB-CPU-19A | `20261209085646` |
| CP-DB-CPU-20A | `20261209093908` |

The repository previously assigned these migrations the source versions `20261209040000` and `20261209063527`. The migration files are renamed to the exact production versions. Their SQL bodies, byte lengths and SHA-256 digests remain unchanged.

## Historical replay semantics

The cumulative M45 replay baseline was captured on 2026-12-05 and ends at version `20261205110000`. Both CPU migrations were created after that baseline. They therefore remain in `unapplied_repository_versions` under their corrected production identities. This is a historical-baseline exclusion, not a statement that either migration is pending in the current production database.

The replay runner remains version-driven. It validates the source manifest, excludes the explicitly listed post-baseline migrations, and checks every replayed source against the captured migration ledger.

## Scope and preservation

- No production SQL is reapplied.
- No new database migration or schema change is introduced.
- No production data, RLS policies, grants, roles, permissions or authentication behavior are changed.
- The repository remains public.
- No training, gradient descent, fine-tuning or model-parameter update mechanism is introduced.

## Acceptance

1. Both source files use the exact production ledger versions.
2. Manifest entries retain the original byte counts and SHA-256 values.
3. Historical baseline exclusions contain the corrected versions and no obsolete versions.
4. TimeTracker and workspace-context tests and workflows reference the renamed files.
5. The migration-source verifier, focused Node regression suite, PostgreSQL 17 CP-20A acceptance and cumulative M45 replay pass.
