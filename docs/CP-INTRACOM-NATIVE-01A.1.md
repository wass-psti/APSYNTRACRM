# CP-INTRACOM-NATIVE-01A.1 — Ordinary Posting Roster and Controlled Native Activation

**Status:** M1–M5 VERIFIED — production deployment and authenticated hosted acceptance complete  
**Repository:** `wass-psti/APSYNTRACRM` (public)  
**Production Supabase migration:** `20261208135043` — `cp_intracom_native_01a1_ordinary_posting_roster`  
**Native asset cache key:** `cp-intracom-native-01a1-20261208`

## Objective

Activate the existing React INTRACOM portal after provisioning only the approved ordinary posting memberships. Preserve the existing six signed RPC contracts, CRM roles, TimeTracker-first identity projection, and all deferred moderation/reporting boundaries.

## Approved roster

| Department | Ordinary posting members |
|---|---:|
| Engineering (ENG) | 21 |
| Finance (FIN) | 3 |
| General Administration (GA) | 1 |
| Information Technology (IT) | 3 |
| Materials & Logistics (ML) | 5 |
| Sales & Marketing (SALES) | 2 |
| **Total** | **35** |

The 35 approved UUIDs were reconciled against the live TimeTracker-first INTRACOM directory before the production migration: 35 unique identities, 35 exact department matches, zero missing identities, and zero department mismatches.

## Explicit exclusions and authority boundary

- Four HR identities: no HR posting grant and no HR read access.
- Three OJT_PENDING identities: no department posting grant.
- One unassigned identity: no department posting grant.
- All 35 grants have `can_post=true` and `can_moderate=false`.
- No department moderator or backup moderator is assigned.
- No group-moderator grant is assigned.
- No Management reporting grant is assigned.
- The three IT assignments provide ordinary IT workspace posting only; they do not grant access to HR.
- Existing CRM roles, TimeTracker/DDA source rows, RLS policies, and the six signed RPC contracts remain unchanged.

## Milestones and acceptance

| Milestone | Required execution | Acceptance |
|---|---|---|
| M1 | Reconcile approved roster | **VERIFIED:** 35/35 unique UUIDs match the authoritative department projection |
| M2 | Apply ordinary posting grants | **VERIFIED:** 35 grants; 35 post-enabled; zero moderator, HR, group, or reporting grants; zero excluded identities granted |
| M3 | Verify signed integration | **VERIFIED:** mainline run `48091229639` passed two genuine GoTrue sessions, assigned-department creation, group-visible read/reply, cross-department create denial, and no moderator/report actions |
| M4 | Enable native React host | **VERIFIED:** `INTRACOM_NATIVE_ENABLED=true`; host and bundle cache key `cp-intracom-native-01a1-20261208`; native React source and browser acceptance passed |
| M5 | Deploy and verify hosted assets | **VERIFIED:** mainline run `48091228640` deployed Worker version `471d5722-7505-48f5-bee1-c5773d5658fc`; hosted asset fingerprints matched commit `b77ec71960e36f67627c0a8fea55a398f601666d`; live Worker INTRACOM responsive browser acceptance passed |

## Mainline delivery evidence

- PR #1245 merged to public `main` as `b77ec71960e36f67627c0a8fea55a398f601666d`.
- Mainline frontend deployment and hosted verification: [workflow 48091228640](https://github.com/wass-psti/APSYNTRACRM/actions/runs/48091228640) — successful.
- Native persistence and genuine GoTrue acceptance: [workflow 48091229639](https://github.com/wass-psti/APSYNTRACRM/actions/runs/48091229639) — successful.
- Production Worker version: `471d5722-7505-48f5-bee1-c5773d5658fc`.
- The currently authenticated hosted session rendered `Native CRM data`; no demo participant or synthetic production records were shown. No production thread or reply was created during acceptance.

## Production migration and verification

The production-specific migration is archived at:

`supabase/applied-only/20261208135043_cp_intracom_native_01a1_ordinary_posting_roster.sql`

It is deliberately kept outside the replay directory because its exact UUID roster is specific to the production Work Management directory. The source manifest records its version, byte length, and SHA-256. A same-version canonical counterpart under `supabase/migrations/` is intentionally a no-op: historical and disposable replay must never seed production UUID memberships. The M45 cumulative replay verifies the exact archive/counterpart mapping and explicitly excludes this post-baseline applied-only version.

Production readback after application:

| Check | Result |
|---|---:|
| Active Work Management directory identities | 43 |
| Ordinary department grants | 35 |
| `can_post=true` | 35 |
| `can_moderate=true` | 0 |
| HR grants | 0 |
| Group moderator/reporting grants | 0 |
| Grants for HR/OJT_PENDING/unassigned identities | 0 |
| IT identities with HR read access | 0 |
| Grant rows without an active directory identity | 0 |

No production thread or reply was created for testing.

## Deferred work

Department moderators/backups, group moderation, restricted HR/IT cross-access, and Management reporting remain separate assignments requiring their own explicit scope. Moderator-only lifecycle operations remain unavailable until those separate assignments are made. No additional authority is inferred from ordinary posting membership.

## Engineering constraints

The implementation reuses the existing React host, repository adapter, and signed RPC contracts. It adds no new permission surface, authentication flow, model-training path, gradient descent, backpropagation, fine-tuning, model-parameter update, or training dependency.
