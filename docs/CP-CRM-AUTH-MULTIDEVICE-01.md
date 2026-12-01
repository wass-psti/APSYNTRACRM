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

## 5. Acceptance status

- [x] Repository-level GitHub Actions re-enabled with explicit owner approval.
- [x] Real disposable GoTrue/PostgreSQL three-device acceptance passed (run `46562239341`, source SHA `008d8bb09bfc44956466a85fb9d5719e452f3fce`).
- [x] Temporary synthetic QA identity, sessions, and refresh-token records were deleted and verified absent.
- [x] Latest mainline Employee Evaluation commits were synchronized into this branch without conflicts (merge commit `d92e1084be01aeab54603908ae14944562a629bb`, main parent `b4908c70164e6266ea5a3924bc6f848589682b88`).
- [x] Three legacy frontend assertions were corrected to verify the intended local logout behavior.
- [x] Full frontend validation passed on tested source SHA `784f272ef8e47ba8171dd27c2f6416c9a8eff891` (run `46563163534`): 4,266 tests, 4,265 passed, 0 failed, 1 skipped; all seven workflow jobs succeeded.
- [x] Isolated Chromium navigation and CP-CRM-SESSION-01A recovery acceptance passed in that frontend run.
- [x] Current-head GoTrue/PostgreSQL acceptance passed on the same source SHA (run `46563168714`); temporary QA user, sessions, and refresh-token records were removed and verified absent.
- [x] The PR's 50 check entries reported 49 successes and one skipped Supabase Preview; no failed checks were present at the time of inspection.
- [ ] Mainline merge must be verified.
- [ ] Existing Cloudflare production delivery path must complete successfully.
- [ ] Deployed application source must contain the local logout correction.
- [ ] Hosted application assets and authentication entry points must remain functional.
- [ ] Existing signed-in browser session must remain intact after deployment.
- [x] No production Auth setting, production session, or business record was modified by the acceptance workflows.

## 6. CI execution and recovery

The repository owner authorized repository-level Actions re-enablement on 2026-12-01. The setting is now verified as:

`{"enabled":true,"allowed_actions":"all","sha_pinning_required":false}`

Existing workflow defaults remain `default_workflow_permissions=read` and `can_approve_pull_request_reviews=false`. No workflow permission expansion, production secret change, or repository access-role change was made.

The two manually dispatched acceptance workflows were able to start on GitHub-hosted runners after re-enablement:

- GoTrue run `46562239341` completed successfully. Its logs contain `CP_CRM_AUTH_MULTIDEVICE_01_GOTRUE_PASS devices=3 sessions=3 concurrent_refresh=3 same_client_refresh_coalesced=YES local_logout_isolation=2 global_logout=all cleanup=verified`.
- Frontend run `46562234926` completed with 4,254 passing tests, 3 failures, and 1 skipped test out of 4,258. All three failures were stale static assertions that expected the former unscoped sign-out or an obsolete mobile account-switch branch. The implementation behavior was not reverted. The assertions in `frontend/tests/auth-account-flows.test.mjs`, `frontend/tests/auth-experience.test.mjs`, and `frontend/tests/mobile-home-account-redesign.test.mjs` now verify the current explicit local-scope behavior.

After those test-only corrections, main advanced with the Employee Evaluation foundation. The latest main commit `b4908c70164e6266ea5a3924bc6f848589682b88` was merged into the feature branch as `d92e1084be01aeab54603908ae14944562a629bb`; the merge had no reported conflicts. Final frontend and GoTrue acceptance must be tied to this current head before merging the authentication PR.

Re-enablement caused the repository's existing pull-request path-filtered workflows to start for this PR. The inspected Material Sourcing 10B/10C, Workspace Invitation, Financial Workflow, TimeTracker, and Paseo workflows run unit/browser tests or disposable PostgreSQL fixtures. The frontend validation workflow builds and tests a local Cloudflare Workers runtime; it explicitly does not deploy production. The existing production Wrangler release remains a separate manual operation.

This is no longer blocked by repository Actions configuration. The corrected full frontend and current-head GoTrue acceptance have both passed. The remaining gates are direct merge, the existing Cloudflare production delivery path, and hosted acceptance.

## 7. Current technical conclusion

The confirmed defect is the global default used by ordinary application logout. The implementation now makes local sign-out the default and requires explicit global scope for account-wide revocation.

The production single-session setting is disabled. Current evidence does not demonstrate a refresh-token reuse race, so the existing Supabase refresh implementation remains unchanged.

A genuine three-client GoTrue acceptance is included in CI to prove that independent server-side sessions survive concurrent refreshes and a local logout, while explicit global logout still revokes all sessions.

The original historical incident cannot be attributed exclusively to the global logout defect without user/device-level event correlation. The correction removes that verified failure path; final hosted acceptance is still required before closure.


## Reference

Supabase Auth session lifecycle, single-session controls, JWT session IDs, and refresh-token reuse detection: https://supabase.com/docs/guides/auth/sessions
