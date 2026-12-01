# CP-CRM-AUTH-MULTIDEVICE-01 — Independent Device Sessions and Refresh Reliability

## Status

**IMPLEMENTED — pending CI acceptance, merge, production delivery, and hosted runtime verification.**

Investigation and implementation date: 2026-12-01.

## Objective

Allow one user to remain signed in on three or more independent devices. A normal logout on one device must not revoke the user's other device sessions. Explicit global revocation remains available for workflows that require it.

The implementation preserves the existing Supabase Auth provider, pinned browser SDK, token refresh authority, browser persistence, and authentication-state listeners.

## 1. Production investigation findings

### 1.1 Auth session configuration

The production Supabase Dashboard Authentication → Sessions page was inspected.

| Setting | Observed value |
| --- | --- |
| Enforce single session per user | Disabled |
| Time-box user sessions | Never |
| Inactivity timeout | Never |
| Detect and revoke potentially compromised refresh tokens | Enabled |
| Numeric refresh-token reuse interval | Project value not independently readable; Supabase documents a 10-second default |
| Numeric access-token lifetime | Not independently readable from the available dashboard context |

The single-session-per-user setting is not enabled. The configured time-box and inactivity controls do not explain periodic session termination.

No production Auth setting was changed.

### 1.2 Production session inventory

Read-only queries against the production Auth schema returned:

| Measurement | Result |
| --- | ---: |
| Current Auth sessions | 176 |
| Users with sessions | 32 |
| Sessions with not_after unset | 176 |
| Sessions past not_after | 0 |
| Sessions refreshed during the rolling 24-hour query | 13 |
| Non-revoked refresh-token records | 176 |
| Session IDs represented by non-revoked refresh tokens | 176 |
| Sessions with multiple active refresh-token records | 0 |

These results establish that the production project currently stores multiple simultaneous sessions per user and one active refresh-token record per active session. They do not identify the devices belonging to a particular user.

### 1.3 Production Auth logs

The rolling production Auth audit/log query returned:

| Event | Observed count |
| --- | ---: |
| Login | 70 |
| Token refreshed | 68 |
| Token revoked | 68 |
| Logout | 32 |
| refresh_token_not_found | 6 in the final rolling snapshot |
| session_not_found | 6 |
| refresh_token_already_used | 0 observed |

The one-to-one token_refreshed and token_revoked counts are consistent with normal refresh-token rotation. The missing-token/session errors establish that some requests attempted to use sessions that were no longer available. The exposed log fields did not include a usable user/device correlation for those failures, and the logout audit event did not expose its sign-out scope.

Therefore, the logs do not prove that a specific refresh_token_not_found event came from a multi-device refresh race or a global logout.

### 1.4 Application logout root cause

The production application logout action in frontend/app.js called auth.signOut().

The AuthClient.signOut() default in frontend/session.js was scope='global'.

The provider-backed path forwarded that scope to Supabase Auth. The direct REST fallback omitted ?scope=local for global scope. Consequently, an ordinary logout from one device could revoke other sessions belonging to the same user. Those devices could continue temporarily with already-issued access tokens, then fail on a later refresh and display the Session Expired experience.

This is a confirmed, incorrect default for ordinary application logout and a direct multi-device session-isolation defect.

It does not prove that signing into a second or third device alone caused the observed incident. The production single-session restriction is disabled, and the audit logs do not correlate the incident to a particular logout event.

### 1.5 Refresh coordination

The repository pins @supabase/auth-js 2.119.2. Its bundled provider already implements:

- In-flight refresh coordination within a client.
- Storage-key lock coordination for tabs sharing browser storage.
- BroadcastChannel synchronization across tabs.
- A guard against committing a stale refresh result over a newer session.
- Transient refresh retry handling.

Separate devices have separate browser storage and do not share a browser lock or BroadcastChannel. Each successful password sign-in receives its own Supabase session and refresh-token chain.

Supabase documents a 10-second default refresh-token reuse interval. Reuse outside the permitted interval can terminate the affected session's refresh-token family. The production dashboard field did not expose the effective numeric project value, so the documented default is not treated as proof of the configured value. Each device's separate Auth session should have its own refresh-token family; a refresh race within one session should not by itself revoke the other independent device sessions.

No refresh_token_already_used errors were observed in the sampled production logs. The current evidence does not justify replacing the SDK, adding another refresh scheduler, disabling reuse detection, or changing the refresh-token reuse interval.

## 2. Implemented changes

### 2.1 Local sign-out is the application default

frontend/session.js

- Changed the AuthClient.signOut() default scope from global to local.
- Added an explanatory code comment: ordinary sign-out is local; account-wide revocation must be explicitly requested.
- Retained scope validation.
- Retained explicit scope: global support.

### 2.2 Ordinary application logout is explicitly local

frontend/app.js

- Changed the ordinary logout path to call auth.signOut({scope:'local'}).
- Mobile account switching continues to sign out only the current browser session.
- Special existing local-revocation acceptance paths remain unchanged.

### 2.3 Intentional global revocation is preserved

frontend/auth/account-flows.js

Password recovery still explicitly calls:

/auth/v1/logout?scope=global

The password-recovery workflow continues to report whether global revocation was acknowledged. It was not changed.

No database migrations, Auth settings, roles, permissions, RLS policies, workspace memberships, or production records were changed.

## 3. Automated regression coverage

### 3.1 Frontend tests

Added frontend/tests/cp-crm-auth-multidevice-01.test.mjs to verify:

- The normal application logout action explicitly uses local scope.
- No unscoped auth.signOut() remains in that action.
- AuthClient defaults to local sign-out.
- Explicit global scope remains supported.
- Password recovery retains explicit global revocation.

Updated frontend/tests/workspace-b3-revoked-session-denial.test.mjs to verify that the default AuthClient sign-out uses ?scope=local and that scope: global remains an explicit account-wide operation.

### 3.2 Real GoTrue three-device acceptance

Added scripts/cp-crm-auth-multidevice-01-gotrue.mjs and wired it into the existing disposable GoTrue/PostgreSQL GitHub Actions workflow.

The test uses the repository's actual bundled GoTrueClient and AuthClient against the workflow's isolated GoTrue container and disposable PostgreSQL 17 database.

The test creates one temporary, auto-confirmed synthetic QA identity and signs it in through three independent clients with separate storage keys.

Acceptance sequence:

1. Create one isolated synthetic user.
2. Sign in on desktop, phone, and tablet clients.
3. Verify three distinct server-side Auth session IDs and refresh tokens.
4. Refresh all three devices concurrently.
5. Verify refresh-token rotation preserves each device's session ID.
6. Issue two simultaneous refresh calls through one AuthClient and verify the wrapper coalesces them into one refresh request.
7. Sign out of the desktop client using the default local scope.
8. Verify exactly two server-side sessions and active refresh tokens remain.
9. Verify the phone and tablet identities remain valid and can refresh.
10. Explicitly sign out globally from the phone client.
11. Verify all server-side sessions and active refresh tokens are removed and the tablet cannot refresh.
12. Delete the temporary identity and verify that no user or session records remain.

The script refuses to run unless the CI, localhost GoTrue, and disposable PostgreSQL environment markers match. It blocks non-local Auth requests, does not print the temporary email, user ID, password, JWT, or signing secret, and deletes the synthetic identity in a finally cleanup path.

### 3.3 CI integration

- The existing frontend validation workflow is manually dispatchable from the implementation branch; the branch was deliberately not added to its automatic push list.
- The disposable real-GoTrue workflow has a pull-request path filter covering the changed Auth implementation and acceptance script, plus manual dispatch.
- The existing GoTrue version, PostgreSQL fixture, and other workspace acceptance steps are preserved.
- No production Auth credentials or user identities are used.

## 4. Scope safeguards

- No production Supabase Auth settings were changed.
- No production sessions were revoked.
- No user password was changed.
- No new production or staging user was created.
- No database schema, RPC, migration, role, permission, or RLS policy was changed.
- No device-count restriction was added.
- No refresh-token reuse protection was disabled.
- No replacement refresh scheduler or competing token authority was introduced.
- No local repository clone or local development setup was used.
- No gradient descent, backpropagation, training, retraining, fine-tuning, or model-parameter update mechanism was introduced or executed.

## 5. Outstanding acceptance gates

The implementation is not certified complete until the following are evidenced:

- [ ] Full frontend CI passes, including all existing regression tests.
- [ ] Disposable GoTrue/PostgreSQL three-device acceptance passes.
- [ ] The temporary QA identity is deleted and its sessions are absent.
- [ ] Mainline merge is verified.
- [ ] The existing Cloudflare production delivery path completes successfully.
- [ ] The deployed application source contains the local logout correction.
- [ ] Hosted application assets and authentication entry points remain functional.
- [ ] Existing signed-in browser session remains intact after deployment.
- [ ] No production Auth setting or session was modified during acceptance.

## 6. CI execution blocker

At the latest repository inspection, GitHub's repository Actions permissions endpoint returned:

`{"enabled":false,"sha_pinning_required":false}`

The repository has zero registered self-hosted runners. The two manually dispatched validation runs (IDs `46557815990` and `46557820492`) remained queued with no jobs, and the PR check rollup exposed only the unrelated Supabase Preview check as skipped.

This is a repository-level Actions configuration issue, not a failed test result. The frontend validation workflow is configured for manual dispatch; the GoTrue workflow is configured for pull requests and manual dispatch. Neither has produced acceptance evidence while Actions are disabled.

Re-enabling repository Actions would affect the repository's workflow execution capability beyond this implementation and could activate unrelated CI/CD or maintenance workflows. No repository Actions setting was changed. Explicit repository-owner authorization is required before enabling it. Once authorized, rerun both acceptance workflows against the current PR head SHA, require successful completion, then merge and verify the existing production delivery path.

## 7. Current technical conclusion

The confirmed defect is the global default used by ordinary application logout. The implementation now makes local sign-out the default and requires explicit global scope for account-wide revocation.

The production single-session setting is disabled. Current evidence does not demonstrate a refresh-token reuse race, so the existing Supabase refresh implementation remains unchanged.

A genuine three-client GoTrue acceptance is included in CI to prove that independent server-side sessions survive concurrent refreshes and a local logout, while explicit global logout still revokes all sessions.

The original historical incident cannot be attributed exclusively to the global logout defect without user/device-level event correlation. The correction removes that verified failure path; final hosted acceptance is still required before closure.


## Reference

Supabase Auth session lifecycle, single-session controls, JWT session IDs, and refresh-token reuse detection: https://supabase.com/docs/guides/auth/sessions
