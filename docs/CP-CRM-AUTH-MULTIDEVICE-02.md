# CP-CRM-AUTH-MULTIDEVICE-02 — Controlled Production Release and Hosted Acceptance

## Status

**ACCEPTED — same-user two-device production logout isolation confirmed; the surviving primary session independently refreshed and remained authenticated.**

Assessment date: 2026-12-01.

## Objective

Publish and certify the existing local-by-default logout correction without rolling back later mainline work, changing production Auth configuration, invalidating unrelated sessions, or modifying production business data.

## 1. Release selection and artifact provenance

The originally requested release artifact was retrieved and verified:

| Property | Value |
| --- | --- |
| Source commit | `aca07d86f27388f5c16d73715b4cb7f6143cdd27` |
| Workflow run | `46564485305` |
| Artifact ID | `15447012885` |
| Artifact name | `apsyntracrm-cloudflare-production` |
| SHA-256 | `ae7063dac47496d6ba8cbcec146637374d3616a98084f8d340604acd6cf40f4d` |

Before deployment, the main branch was found to have advanced. Current main was `c35da1fc4e4d8f7fb5f3b6f54449f8b3609744fe`, whose direct parent is the requested `aca07d86f27388f5c16d73715b4cb7f6143cdd27`. The newer revision includes subsequent Native Role Configuration work. Deploying the older artifact would have replaced those newer runtime assets.

The current-main release artifact was therefore selected instead:

| Property | Value |
| --- | --- |
| Source commit | `c35da1fc4e4d8f7fb5f3b6f54449f8b3609744fe` |
| Workflow run | `46565261116` |
| Artifact ID | `15447916473` |
| Artifact name | `apsyntracrm-cloudflare-production` |
| SHA-256 | `0b8a0315011d81af5f2b46274bcbe67beab88cdd304317f58cd0d9728646ce54` |
| GitHub artifact size | 3,868,942 bytes |

The source artifact was downloaded and its ZIP digest matched GitHub's published SHA-256 exactly.

## 2. Exact runtime source correspondence

The Git tree for the selected main commit was independently enumerated. Every packaged runtime asset was checked using its Git blob SHA-1.

| Check | Result |
| --- | ---: |
| Expected runtime files | 570 |
| Artifact runtime files | 570 |
| Exact blob matches | 570 |
| Missing files | 0 |
| Unexpected files | 0 |
| Content mismatches | 0 |
| Generated root redirect file | Exact |

The selected release's `wrangler.jsonc`, manual deployment script, and production verification script also match their exact Git blobs from the selected main commit.

The package was not rebuilt locally, and no repository clone or local development environment was created.

## 3. Production deployment state

The existing Worker is `apsyntracrm` in the existing Watchdog Cloudflare account.

At inspection time, the latest production deployment was already active at 100% traffic:

| Property | Value |
| --- | --- |
| Active Worker version | `112ab910-a374-411c-a060-4a3d54d94fd4` |
| Created | 2026-12-01 03:00:12 UTC |
| Previous Worker version | `66597ac9-f3d3-4d81-9f05-a5599e41672a` |
| Previous version created | 2026-12-01 02:12:19 UTC |

The production Worker already served all checked assets byte-for-byte identical to the current-main artifact. The existing deployment was therefore retained; a duplicate deployment was deliberately not performed.

### Rollback readiness

Wrangler 4.166.0 authenticated to the existing account and listed both the active and immediately preceding Worker versions. The rollback command is available:

```sh
npx --yes wrangler@4.166.0 rollback 66597ac9-f3d3-4d81-9f05-a5599e41672a --config wrangler.jsonc
```

This command is recorded as the rollback procedure only. No rollback was executed.

## 4. Hosted asset and route acceptance

The existing read-only production verifier completed successfully against:

`https://apsyntracrm.watchdog-521.workers.dev`

Verified responses include:

- CRM root redirect and application entry point.
- `frontend/app.js`, `frontend/session.js`, Supabase Auth vendor, config, password policy, and account-flow modules.
- Native application access and role-management modules.
- FuelTrans assets.
- Paseo entry point and its legacy route fallbacks.
- Correct not-found behavior.
- Retired Pages service-worker path remains unavailable.
- Repository-only test and Supabase configuration files remain unpublished.

The six authentication-critical files—`session.js`, `app.js`, `auth/account-flows.js`, `auth/password-policy.js`, `vendor/supabase-auth.js`, and `config.js`—were separately fetched from production with cache-busting query parameters and compared byte-for-byte to the selected artifact. All six matched.

## 5. Authentication behavior

The production `AuthClient` implementation is:

- Default sign-out scope: `local`.
- Ordinary application logout: explicitly `auth.signOut({scope:'local'})`.
- Explicit `global` scope remains supported.
- Password recovery still invokes `/auth/v1/logout?scope=global` for intentional account-wide revocation.

A runtime contract test using the exact shipped `AuthClient` and a controlled provider verified that default sign-out sends `local`, explicit global sign-out sends `global`, and each call clears its local client state.

The existing regression test `frontend/tests/cp-crm-auth-multidevice-01.test.mjs` also verifies the ordinary logout path, explicit global support, and password-recovery global revocation.

## 6. CI and independent GoTrue evidence

Current-main frontend validation run `46565042018` completed successfully:

- 4,266 tests.
- 4,265 passed.
- 0 failed.
- 1 skipped.
- All seven workflow jobs succeeded.
- Chromium application navigation and isolated authentication-recovery acceptance passed.

The existing real GoTrue/PostgreSQL three-device acceptance run `46563168714` completed successfully on source SHA `784f272ef8e47ba8171dd27c2f6416c9a8eff891`.

The following five implementation/test blobs are identical between that tested revision and current main:

- `frontend/session.js`
- `frontend/app.js`
- `frontend/auth/account-flows.js`
- `frontend/tests/cp-crm-auth-multidevice-01.test.mjs`
- `scripts/cp-crm-auth-multidevice-01-gotrue.mjs`

That isolated test created three independent sessions against disposable GoTrue and PostgreSQL, refreshed them concurrently, signed out one client locally, verified the other two remained valid and refreshable, then explicitly revoked globally and verified cleanup. It did not use production identities, credentials, or sessions.

## 7. Browser continuity and responsive entry points

The existing signed-in Chromium CRM tab was refreshed in place at `#/role-configuration`. After refresh it retained:

- The original application route.
- The `Secure session` indicator.
- The normal sign-out control.
- The `Live synced` state and successful authoritative check.
- No login screen or session-expired state.

Separate headless Chromium acceptance against the production origin passed:

| Entry point | Viewport | Result |
| --- | --- | --- |
| CRM desktop | 1440 × 900 | PASS, no horizontal overflow |
| CRM mobile | 390 × 844 | PASS, sign-in form visible, no overflow |
| Paseo mobile | 390 × 844 | PASS, no horizontal overflow |

## 8. Hosted same-user two-device acceptance — PASS

The user explicitly confirmed that both physical devices were signed in using the same existing account.

The user then reported the genuine production interaction:

- The second device initiated ordinary logout.
- Only the device that initiated logout was signed out.
- All other devices remained signed in.

The second-device observation is user-reported evidence; it was not represented as directly instrumented by the connected browser.

### Surviving primary-device verification

After the second-device logout report, the existing primary MacBook Pro CRM tab was reloaded in place. The browser was then independently inspected.

| Post-logout primary-device check | Result |
| --- | --- |
| Original CRM route retained (`#/tool-traceability`) | PASS |
| Secure session indicator | PASS |
| Live synced / Authorized Realtime connected | PASS |
| Sign-out control remains available | PASS |
| Session Expired notification | Absent |
| Login screen after refresh | Absent |

The primary session therefore survived a real browser refresh after the other device logged out, and the application continued to report an authenticated, live-synchronized state.

### Logout and global-revocation contract

The current-main production files were fetched from the Worker with cache-busting query parameters and compared byte-for-byte with current main commit `9fe1f378eba624a11adb833ea06ead80c1a892ee`. All six authentication-critical assets matched:

- `frontend/session.js`
- `frontend/app.js`
- `frontend/auth/account-flows.js`
- `frontend/auth/password-policy.js`
- `frontend/vendor/supabase-auth.js`
- `frontend/config.js`

The shipped implementation retains:
- Default `AuthClient.signOut()` scope: `local`.
- Ordinary application logout explicitly invokes `auth.signOut({scope:'local'})`.
- Explicit account-wide revocation remains available through `/auth/v1/logout?scope=global` in the password-recovery flow.

Global revocation was not invoked against the real production account. The current-main disposable GoTrue acceptance run `46572421484` exercised the real GoTrue v2.189.0 server and disposable PostgreSQL 17, reporting:

```text
CP_CRM_AUTH_MULTIDEVICE_01_GOTRUE_PASS
devices=3
sessions=3
concurrent_refresh=3
same_client_refresh_coalesced=YES
local_logout_isolation=2
global_logout=all
cleanup=verified
```

This verifies explicit global revocation semantics without terminating the real user's production sessions.

## 9. Scope safeguards

- No production Supabase Auth setting was changed.
- No production user was created or deleted.
- No production session was globally revoked.
- No password or recovery credential was changed.
- No database migration, role, permission, RLS policy, or business record was changed.
- No additional Worker, deployment pipeline, or credential was created.
- No unrelated runtime feature was rolled back.
- No gradient descent, backpropagation, training, retraining, fine-tuning, or model-parameter update mechanism was introduced or executed.

## Conclusion

The authentication correction is present in the current-main production Worker and is byte-exact to the verified release artifact. The existing signed-in browser session survived a real refresh. Desktop/mobile CRM and mobile Paseo entry points passed. Local logout and explicit global revocation contracts are preserved.

**CP-CRM-AUTH-MULTIDEVICE-02 and CP-CRM-AUTH-MULTIDEVICE-03 are ACCEPTED. The same-user hosted logout-isolation test passed, the surviving primary session refreshed successfully, and explicit global revocation remains covered by isolated GoTrue acceptance without revoking the real production account.**


## 10. Post-release mainline continuity

After the selected runtime release commit `c35da1fc4e4d8f7fb5f3b6f54449f8b3609744fe`, main continued to advance through independent CP-EE-CRM work, including the current-main Employee Evaluation route activation at `9fe1f378eba624a11adb833ea06ead80c1a892ee`. The earlier 570-file runtime-tree comparison was valid for the mainline state at the time of CP-02 verification; it is not asserted as a full-runtime comparison against the later Employee Evaluation activation.

For final CP-03 authentication acceptance, the six authentication-critical production assets were independently compared byte-for-byte with the latest mainline revision `9fe1f378eba624a11adb833ea06ead80c1a892ee`. All six matched exactly. The current-main application logout code still explicitly uses local scope, and the current-main session and account-flow implementations preserve the verified local/global logout contract.

## 11. CP-CRM-AUTH-MULTIDEVICE-03 final certification

**Final result: ACCEPTED.**

The final hosted test was completed after the user confirmed the same existing account was authenticated on both devices. The user observed that signing out on the second device logged out only that device and left all other devices signed in. The connected primary MacBook Pro browser was then refreshed in place and independently verified to retain its secure session, live synchronization, and authenticated CRM controls without a session-expired notification or login screen.

Current-main GitHub Actions evidence on `9fe1f378eba624a11adb833ea06ead80c1a892ee`:

- Frontend validation run `46572421448`: 4,267 tests, 4,266 passed, zero failed, one skipped; the separate authentication/backend contract suite reported 57 passed, zero failed.
- Disposable GoTrue run `46572421484`: the three-device multi-device acceptance marker passed with three independent sessions, three concurrent refreshes, two surviving sessions after local logout, explicit global revocation of disposable test sessions, and verified cleanup.
- Cloudflare release-validation run `46572598169`: static release job succeeded. Its hosted-smoke job was skipped; CP-03 therefore relies on the direct production asset comparisons and live authenticated-browser refresh recorded above, not on a claim that this skipped job ran.

### Final scope and safety record

- No production Supabase Auth configuration was changed.
- No production password, recovery token, user, or session was modified.
- No global logout was issued against the real production account.
- No production database migration, role, permission, RLS policy, or business record was changed.
- No Worker deployment or rollback was needed for this acceptance.
- No unrelated application functionality was changed.
- No gradient descent, backpropagation, model training, retraining, fine-tuning, or model-parameter update process was introduced or executed.

The multi-device authentication issue is closed. Ordinary logout is verified to terminate only the initiating device's session; other same-user device sessions remain active. Explicit global revocation remains available for intentional account-wide revocation and was verified only against disposable GoTrue sessions.
