# CP-TT-CRM-02A.7 — M45 Source Recovery

**Status: SOURCE RECOVERED AND COMMITTED; PostgreSQL 17 replay and production parity remain pending.**

## Recovered source and provenance

The historical M45 source was recovered from the existing local Git object database of the original `WatchdogWorkspace` repository. No repository clone or local project setup was created.

- M45 source commit: `556e098c51281714a88e6f899254a01117b839c7`
- M45 commit message: `Implement M45 Boards collection and route recovery`
- M45 commit timestamp: `2026-09-17T16:13:26+08:00`
- M45 source path: `supabase/schema.sql`
- M45 source Git blob: `abb8d2af6b6182fb34db74696b167d32c1851f20`
- Original source SHA-256: `deee001fc7762ada0ab358fd8c826b45f1bfc4c6aa0dc0d0131ac65638459e43`
- Original source size: 236,202 bytes / 3,761 lines
- Exact M46 successor: `ae0a92ce84a7525881dfef5e2028422e15441835`
- The M46 commit's parent is the M45 commit above. Its schema snapshot change appends 436 lines to the pre-M46 file.

The source file's Git blob is unchanged from the September 14 M42 schema commit. The M43, M44 and M45 commits did not change files under `supabase/`. The M46 release documentation identifies `supabase/schema.sql` as its authoritative schema snapshot and identifies the M45 schema as the prerequisite for the forward-only M46 recovery.

The historical `WatchdogWorkspace` repository could not be fetched through the connected GitHub API (404). Provenance is therefore verified against the pre-existing local Git commit and blob objects and the adjacent M46 source documentation; independent retrieval from the historical remote is not claimed.

## Published baseline artifact

- SQL: `supabase/baselines/stage-g-m45-pre-m46-bootstrap.sql`
- Manifest: `supabase/baselines/stage-g-m45-pre-m46-manifest.json`
- The target APSYNTRACRM repository currently reports **public** visibility. The original source contained six occurrences of a hard-coded bootstrap administrator email. To avoid publishing an individual email identifier, those six literals were replaced with `bootstrap-admin@example.invalid`.
- Published SQL SHA-256: `381d1998547a126970e76ce988a9f036fe71486a977fbc50594b6dbcf38a24d5`
- Published SQL Git blob: `0b0535dcadb8a5213532a1f322270f3389cb68be`
- The SQL structure is otherwise unchanged. The original source hash is retained in the manifest. The synthetic identity is only for isolated replay; no production identity, role assignment or database row was changed.

## Source coverage

Static inspection of the M45 source establishes:

| Component | Source coverage |
|---|---:|
| Total table definitions | 17 |
| Board tables | 9 |
| Function definitions | 114 |
| Unique `wm_*` function names | 44 |
| M46 Board RPC names present | 40 / 40 |
| Policy definitions | 11 |
| Trigger definitions | 13 |
| Explicit `CREATE INDEX` statements | 14 |
| Extension declarations | 3 |

All nine Board tables required by M46 are present. The 40 RPC names in the M46 contract are all present in the M45 source. Four additional `wm_*` functions cover runtime, authentication and backup/restore functions outside the M46 Board RPC contract.

## Important historical production difference

This file is a canonical bootstrap SQL source, **not an exact production pg_dump**.

The source contains the two Board Realtime helper functions, two Realtime policies and eight Board change triggers. The M46 live-recovery documentation records that these objects were absent from the actual pre-M46 production catalog and that M46 restored them. It also records that the pre-M46 production catalog had all 40 Board RPC signatures and all nine Board tables, that `wm_board_backend_capabilities()` reported `1.34.0`, and that `wm_board_contract_attestation()` was absent.

This known source-versus-production difference must remain explicit in the reconstruction and parity checks. The M46 forward migration re-establishes the Realtime objects, so the baseline must be replayed with M46 before final-state comparison.

## Source characteristics and execution boundary

- This is not a pure schema-only dump. It includes bootstrap DML for profile normalization and default workspace/module-policy seeding.
- It contains no exported production table rows or credential/key material.
- A credential-pattern scan passed. The bootstrap administrator email literal was replaced in the published copy as described above; the generic `unknown@local.invalid` fallback remains unchanged.
- It depends on Supabase-managed Auth, Realtime and Storage schemas/functions, including `auth.users`, `auth.uid()`, `realtime.messages`, `realtime.send` and Storage objects.
- The file is deliberately stored under `supabase/baselines/`, not `supabase/migrations/`. It must not be registered as a production migration or applied to production.

## Acceptance status

| Acceptance item | Result |
|---|---|
| Historical M45 source located | **VERIFIED** |
| M45-to-M46 commit parent relationship | **VERIFIED** |
| Source checksum and Git blob | **VERIFIED** |
| Nine Board table definitions | **VERIFIED — 9/9** |
| M46 Board RPC name coverage | **VERIFIED — 40/40** |
| Public-repository identity redaction | **VERIFIED — 6/6** |
| Credential-pattern scan | **PASS** |
| Production database modified | **NO** |
| Production records exported | **NO** |
| New Supabase project/branch created | **NO** |
| Disposable PostgreSQL 17 replay | **PENDING** |
| Replay of all 383 existing migrations | **PENDING** |
| Final production schema fingerprint parity | **PENDING** |

## Next required execution

Use a disposable full Supabase/PostgreSQL 17 environment with Auth, Realtime and Storage dependencies. Apply the M45 baseline first, then replay the 383 existing migration files in chronological order. Compare the final schema against the preserved current-production snapshot (SHA-256 `918d07f90d83dcfbd557ae1979fd116f5812e7efd54a1a29808cf5d219ed61b8`).

The current Supabase backup inventory has no historical September 17 recovery point and PITR is disabled. No paid branch or restore has been initiated. Replay certification therefore remains a separate, explicit technical gate; the recovered source must not be represented as a completed M45-to-current replay.
