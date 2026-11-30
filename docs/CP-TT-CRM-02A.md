# CP-TT-CRM-02A — Production inventory reset and inspection clearance

Status: VERIFIED / CLOSED, 2026-11-30 (Asia/Manila).

User explicitly confirmed all 77 active tools and equipment are physically available and fit for borrowing, including TRC-0001's ladder, and authorized production reconciliation while preserving history. This attestation is the operational basis; physical condition was not independently inspected by the software.

Production Supabase project: jtlusodorfnyzgyuewkz. Application baseline: b5d37c85d3da422ccfcb526fb3a0c877bb0f588e.

## Execution

- Baseline at 2026-11-30 03:23:10.698657 UTC: 77 active tools (16 Available, 25 In Use, 36 Returned); 79 total including 2 archived. Five request rows, five custody rows, 87 audit events.
- Existing signed ADMIN session called tool_traceability_return_request for TRC-0001 with expected version 2 and return date 2026-11-30 (date of confirmed availability, not a claimed earlier physical return date). Receipt: Returned, version 3; custody returned_at 03:23:35.7948 UTC; borrowed quantity zero and current assignment null. Original request remains unarchived.
- One transactional maintenance operation reconciled exactly 24 legacy equipment IDs, each version 1, stock 1, stale borrowed quantity 1, no request link, assignee, leader, historical custody or open defect. Rows locked in stable ID order; canonical private inventory recalculation followed by availability/version update; all-or-nothing count assertion. One legacy_custody_reconciled audit event per record stores prior and corrected state and reason. Actor field null intentionally denotes direct authorized maintenance, not fabricated signed identity.
- Existing signed inspection RPC release_inspected_v1 returned verified receipts for 37 items (36 original returned items plus TRC-0001 ladder) using each current expected tool version. No retry or uncertain outcome.
- Final database and signed API: 77 Available, zero In Use, zero Returned equipment, zero borrowed quantities, zero assigned equipment, zero outstanding borrowing requests and zero open custody rows. TRC-0001 retained as Returned. Refreshed signed Chromium rendered Total Tools 77, Available 77, In Use 0, Active Requests 0, Returned requests 1, Inspection Queue 0, no items awaiting inspection, zero disabled visible catalog chips and no notice error.

## Preservation evidence

Pre/post matching deterministic MD5 row digests (sorted stable IDs; expected mutable fields excluded where noted):

| Dataset | Matching digest |
|---|---|
| Original 87 audit rows (full rows) | 0854a3693a51ad59d0116a6fd4a0452f |
| Tools excluding availability, borrowed_quantity, current_request_id, assigned_to, updated_at, version | dcc6bb12031b2b704787d5ade084c65d |
| Requests excluding request_status, actual_return, updated_at, version | 63262ff4e00d78e050a2269724755863 |
| Custody excluding returned_at | 48ddad87c9da4c4aac414767204ebc9c |
| Archived tools (full rows) | c96ff233df6dc6a75353670ce9726c5c |
| Archived requests (full rows) | 952c2d6ff85469c76904d748cab2f947 |
| Personnel (full rows) | 468b2973229df1b4f244dbbaa5113c47 |

Total row counts remained 79 tools, 5 requests, 5 custody rows. Added 62 audit events: 24 legacy reconciliation, 37 signed inspection releases, 1 signed request update. Original 87 audit rows unchanged. No deletions, schema changes, permission changes, runtime source changes, dependencies, or training mechanisms. No local repository setup. Previous reservation concurrency correction preserved. No further implementation needed for this approved scope.
