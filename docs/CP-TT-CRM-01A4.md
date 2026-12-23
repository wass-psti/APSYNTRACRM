# CP-TT-CRM-01A.4 — terminal reservation conflict

Production PostgREST 14.5 (pg_stat_activity), TRC-0003 committed 2026-11-30 01:44:54.917404 UTC, released 01:46:27.894817, timed-out TRC-0004 created 01:46:27.916320. Logs show two OPTIONS and one successful POST, no definitive rejection for timed-out call. Supabase documents retries of custom 40001/40P01: https://supabase.com/kb/troubleshooting/high-cpu-and-infinite-transaction-retries-when-using-custom-error-codes-in-rpc-functions-77326b. Two deterministic stock/custody conflicts in exact live functions raise 40001. Change only these to PT409; do not intercept genuine serialization errors. Existing predicates, permissions, numbering, architecture unchanged. Frontend recognizes PT409 as definitive; timeout remains uncertain, no auto replay. Other lifecycle codes outside this correction. Candidate outside replay migrations; production activation requires explicit approval. Run disposable real PostgREST 14.5 with two JWT identities and hold winner until both terminal outcomes; rollback restores exact definitions/ACL. Production retest must archive fixture before releasing if an outcome is uncertain. No production writes from this branch.

## CP-TT-CRM-01A.4A — production activation

- Approved migration: `20261130020604_cp_tt_crm_01a4_terminal_conflict.sql`, blob `d95bc68a19fc05ebd7a9d65e91441ada1a8bf8a5`.
- Production project: `jtlusodorfnyzgyuewkz`. Both function bodies and ACLs verified after application. Source manifest reconciled on main at `95a8cab36cf45c024089093787202f3bc10c00a2`.
- CRM validation: https://github.com/wass-psti/APSYNTRACRM/actions/runs/46339043544. Cloudflare delivery: https://github.com/wass-psti/APSYNTRACRM/actions/runs/46339191350.

## CP-TT-CRM-01A.4B — authenticated production terminal acceptance, 2026-11-30 UTC

Status: VERIFIED / CLOSED for the Tool Traceability foundation reservation conflict scope.

Tested against the genuine existing signed Chromium session on the Cloudflare production origin. Existing ADMIN access in Work Management was confirmed. The normal deployed DomainApi/AuthClient and roster-aware request RPC were used; no synthetic JWT, service-role mutation, credential extraction, role changes, or local repository setup. Two independent concurrent calls used the same authorized identity; this certifies the stock/custody race, not distinct-user isolation or two independent UI form submissions. Each call had a distinct clientSubmissionId, requestKind mutation, and unauthorized retry disabled. One temporary stock-one equipment record was created and read back before the race.

| Attempt | Client submission ID | HTTP | SQLSTATE | HTTP duration | Receipt |
|---|---|---:|---|---:|---|
| A | 17bb5716-a163-4857-8c51-b937362e571e | 409 | PT409 | 364 ms | None; definitive rejection |
| B | 38636a04-62d4-4ee7-a7dd-4680e79d0da2 | 200 | — | 347 ms | TRC-0005 |

Fixture equipment: `tt-tool-b4120469-8c92-42b4-80ed-c76b6ab97336`. Winning request: `tt-req-a399ecb0-e17c-4616-8dfe-d9e67825f155`. Both calls settled; one persisted request and one custody line, borrowed quantity 1; losing rows 0. At 02:29:08 UTC no outstanding reservation queries were found. Equipment archived at 02:29:27.308323 UTC before releasing the winner at 02:29:52.069565 UTC. The request was archived at 02:30:21.856741 UTC. All three cleanup RPCs returned 200. At 02:31:19 UTC: losing rows 0, winning rows 1 (archived), outstanding reservation queries 0, fixture open custody 0, fixture borrowed quantity 0, assignment null. Three fixture audit events retained (request_created, tool_archived, request_updated). No active conflicting tools. Signed final listing: 77 active tools, 1 active request; neither fixture present.

Original dataset integrity: deterministic full-row MD5 digests before and after (excluding only exact new fixture IDs), sorted by stable keys. All five matched:

| Dataset | Original rows | Matching digest |
|---|---:|---|
| Tools | 78 | c72ffb71c928037fbdd9acc0c1d278ce |
| Requests | 4 | 9c1c913ca5fef9c2bc47d6268dbdacce |
| Custody | 4 | 5a83f91a200e35f9d23f9f60a0e57de9 |
| Personnel | 15 | 468b2973229df1b4f244dbbaa5113c47 |
| Audit | 84 | 73dd44d9f835a050282bce445bd5b3c5 |

No additional defect was demonstrated in the scoped reservation creation path. No runtime code, schema, authorization, dependency, integration or training changes required in 01A.4B. Preserve the previous activated migration; do not reapply. Other lifecycle SQLSTATE paths remain outside this targeted correction. No further foundation implementation checkpoint is required for the accepted scope.
