# CP-CRM-TEAMS-03A.1 production activation review
Status: preflight, not activation certification.

The candidate is additive and transactional: four private feature tables and three functions. No existing functions, roles or policies are modified. No team-derived authority, automatic team seeding or employee duplication. Existing signed workspace and CRM admin predicates are reused. The public RPC wrappers use the existing definer convention to avoid exposing private tables directly. No credentials or personnel data are in fixtures.

The signed fixture executes seven production pg_get_functiondef definitions with synthetic Auth, workspace and role rows. It validates database session/selection semantics, not cryptographic JWT issuance or live GoTrue login.

## Activation and rollback
1. Require focused signed/rollback and mainline validation; compare exact runtime hashes to hosted Worker.
2. Confirm prerequisites and absence of new objects; record candidate SHA-256 and tracked migration identity with established project migration tooling. Confirm recovery point. Apply the exact validated additive transaction once, verify catalog and migration history.
3. Verify signed actual-account readback and controlled acceptance. Do not populate teams from TimeTracker or mutate departments. Use disposable acceptance records.
4. If rollback is required, suspend only the two new RPCs by revoking authenticated EXECUTE in one transaction; retain organizational rows and audit. Restore only those two grants after corrective validation. Never drop populated tables or revert existing CRM/session functions. Before commit the DDL transaction can roll back atomically.
5. Final certification requires hosted functional and responsive evidence.

Production activation and actual-account acceptance remain separate gates.
