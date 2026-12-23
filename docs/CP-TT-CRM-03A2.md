# CP-TT-CRM-03A.2 — Authenticated role configuration acceptance

Status: PARTIALLY VERIFIED — independent Logistics and Employee sign-in acceptance pending. 2026-11-30 (Asia/Manila).

Production project jtlusodorfnyzgyuewkz. Applied migration 20261130040758, approved Git blob 7a4d2991a4f7143b98fad07828f7240b53b6f85d, SHA-256 08414659be7c5c12e86fd8252fd657419c255c039104455922d8667c2a1d8989. Source/manifest readback at 9a036326ab722b2af75dcedce3a9aa225ab54a3a: 371 production versions, 371 registered replayable versions, zero missing. Supabase Preview success. Cloudflare run 46356495109 executed actual deployment and hosted verification successfully.

## Signed production tests

Existing genuine signed ADMIN identity in Work Management. Baseline all three effective policies at version 0; no persisted policy rows. Signed role_policy_get_v1 read all three defaults. Signed role_policy_save_v1 temporarily disabled Admin dashboard, returned version 1; independent read RPC confirmed persistence and application Refresh hid dashboard. Reusing version 0 definitively rejected with PT409. Restored original sections/actions via version 2; refresh showed dashboard. Logistics configuration (no assigned Logistics members) saved inspection_queue false and add_catalog false, read back version 1, restored original effective values at version 2.

Admin inspection_release tested using a deliberately invalid equipment identifier, confirmed absent. Enabled RPC reached ordinary validation (22023); disabled policy at version 3 returned 42501 with action-disabled message; restored at version 4 and probe again reached ordinary validation (22023). No equipment mutation. Fresh browser tab restored existing signed Admin identity, rendered visible dashboard, inspection section, role configuration and metrics 77 total / 77 available / 0 in use / 0 active requests / 1 returned. No error notice. This is cross-tab readback, not an independent identity or login.

## Restoration and preservation

Admin v4 and Logistics v2 persisted records exactly equal original defaults, Employee remains version 0 with no stored override. Zero effective non-default overrides. All six successful configuration writes retained as signed role_policy_configured audit events; stale write and invalid action probes did not add events. Original 150 audit events hash unchanged (0aa338f3c1cc8086b7acb59d56fd800b); total 156.

Matching before/after row digests:
- Memberships f58b6f9d25d8287970bda5b8a9d1a2a6
- Tools 44a3ed4de380ec07f6861a2468ca274f
- Requests 2528356cf3262717ccbd008f59866bcb
- Custody 532e6c7cd9da82142f9c7091662871e6
- Personnel be0102ebb9400a2fe7fd3e88b16e3277

No operational account reassignment, new equipment/request/personnel, runtime source, migration, schema or authorization boundary changes. No model training or local repository setup.

## Remaining acceptance

Work Management has 3 enabled ADMIN and 38 enabled USER memberships, zero LOGISTICS. No genuine independent Logistics session can exist for this workspace until an authorized QA role assignment is provisioned. An independent Employee session was not available in the connected browser. Do not claim independent multi-role production certification based on Admin readback or disposable test fixtures. Require dedicated authorized QA identity/role assignment and genuine sign-ins, isolated from operational users; preserve original effective policies and audit history, retire temporary QA membership/account according to established lifecycle. No new development indicated by these results. CP-TT-CRM-03A remains open solely for this acceptance scope.
