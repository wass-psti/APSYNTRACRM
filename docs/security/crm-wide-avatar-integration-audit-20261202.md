# CRM-wide Profile Picture Integration Audit — 2026-12-02

## Outcome

The repository already has a shared profile-avatar component and a private Supabase Storage implementation. The existing component should be reused; a second avatar implementation is unnecessary.

The current backend contract does **not** expose other employees' `avatar_path` values to ordinary authenticated workspace members. This PR therefore does not claim to complete CRM-wide employee-photo rendering. It does not bypass row-level security, change profile policies, add a public bucket, or introduce an unapproved migration. The missing read contract and the smallest proposed backend addition are documented below.

## Existing profile-picture infrastructure

- The authoritative reference is nullable `public.profiles.avatar_path`, not a display name, email, user metadata value, or public image URL.
- The private `account-avatars` bucket accepts immutable UUID-named WebP objects, with a 400 KB object limit.
- The Storage read policy uses `private.profile_avatar_can_read(uuid)` to permit the owner and active users who share an active workspace. Anonymous reads and object listing are not granted.
- `public.set_own_profile_avatar(...)` is a self-service compare-and-swap update. It verifies ownership of the uploaded object and changes only the signed-in user's profile reference.
- `public.wm_auth_access_context()` includes `avatar_path` for the signed-in profile only.
- The checked-in production schema inventory records `profiles_self_or_admin_select` as `id = auth.uid() OR is_platform_admin()`. An ordinary employee therefore cannot select another employee's profile row to discover its avatar path.
- `frontend/profile-avatar.js` already provides shared fallback/image markup and hydration. Initials remain visible until a signed image loads; failed, expired, or stale loads fall back safely.
- `frontend/profile-avatar-client.js` validates the UUID-owned object path, requests a short-lived signed URL from the private bucket, validates the Supabase origin/path, and caches signed URLs by immutable object path.
- `frontend/app.js` hydrates the current user's avatar in Account Settings and the CRM topbar.
- Work Management People/Invite/Activity surfaces already pass authorized member/actor avatar paths into the shared component. Those existing paths are verified against the corresponding member UUID.

## Identity surfaces inspected

| Application / surface | Existing identity presentation | Current data limitation |
|---|---|---|
| TimeTracker Overview — `frontend/time-tracker-overview.js` | Initials beside employee names | The signed overview projection has employee UUID/name but no `avatar_path`. |
| TimeTracker Employees Directory — `frontend/apps/TimeTracker/time-tracker-application.js` | Initials avatar beside each directory name | The signed directory has member UUID/name/role/status but no `avatar_path`. |
| TimeTracker Team — `frontend/time-tracker-team.js` | Initials/acronym avatar | The signed team directory has no profile-picture reference. |
| TimeTracker Attendance Log — `frontend/time-tracker-log.js` | Initials in the session row and detail dialog | Records expose a cloud owner UUID, but not the owner's `avatar_path`. |
| TimeTracker OT — `frontend/time-tracker-overtime.js` | Initials beside the employee name | OT and reviewer projections do not include profile-picture references. |
| TimeTracker Leave Manager — `frontend/apps/TimeTracker/time-tracker-leave.js` | Initials beside employee names | Leave employee/request projections do not include profile-picture references. |
| Employee Evaluation — `frontend/apps/EmployeeEvaluation/pages/dashboard.js` | Initials on employee cards | The employee directory projection does not include an authorized profile-picture reference. |
| TradeLink Activity — `frontend/tradelink-activity.js` | Initials beside the recorded actor | The activity projection supplies actor presentation data but no profile-picture reference. |
| Work Management People, Invite and Activity | Existing shared avatar component | Already has an authorized per-user avatar path in its signed member/activity data. |
| Account Settings and CRM topbar | Existing shared avatar component | Correctly displays only the authenticated user's own avatar path. |

This is the set of concrete identity surfaces identified in this pass. It does not imply that every application in the repository has already been exhaustively browser-audited or that every identity icon is a person avatar; action, role, department, status, and application icons must remain untouched.

## Why a frontend-only CRM-wide rollout is not safe

The private Storage policy answers whether a caller may retrieve an object **after its path is known**. It does not reveal the random object path for another user. The current auth-context RPC returns only the caller's path, while the profile-table SELECT policy prevents ordinary employees from querying other profiles.

The object name contains a random UUID, so it cannot be derived from the employee UUID. Querying `public.profiles` directly from the browser would fail under the intended RLS policy for ordinary employees. Weakening that policy or making the bucket public would expose more profile data than required and is not an acceptable workaround.

## Smallest backend addition proposed — not included in this PR

Add one authenticated, read-only, batched RPC, for example:

```sql
public.crm_profile_avatar_paths(p_user_ids uuid[])
returns table(user_id uuid, avatar_path text, updated_at timestamptz)
```

Required security contract:

1. Use `SECURITY DEFINER` with a fixed empty search path and explicit schema-qualified references.
2. Require a valid authenticated caller with an active `public.profiles` row and a resolved current workspace.
3. Bound the request to a small maximum number of UUIDs (for example, 200), deduplicate the IDs, and return only active target profiles that are active members of the caller's current workspace.
4. Return only `user_id`, nullable `avatar_path`, and the profile `updated_at`; do not return email, display name, role, or other profile fields.
5. Revoke execution from `PUBLIC` and `anon`; grant execution only to `authenticated`.
6. Do not change the existing `profiles` SELECT policy, expose service-role credentials, or make Storage public.

The frontend can then batch the visible employee UUIDs through this one read contract, reuse `avatarImageMarkup` / `mountAvatarImages`, and continue using `ProfileAvatarClient.signedUrl()` for private image retrieval. Cache the UUID-to-path mapping by current workspace and authenticated session; invalidate it on workspace/session changes and refresh it when the authorized directory snapshot changes. Because uploaded objects use immutable UUID paths, a replacement photo naturally produces a new signed-URL cache key.

If an OJT or other application identity is not an active member of the caller's current workspace, it must not be returned by this generic RPC; that surface needs its own existing, explicitly authorized identity projection or a separately reviewed scope.

**No SQL migration or RPC implementation is included here.** The backend contract requires separate review and approval before the remaining CRM-wide avatar rollout can be completed.
