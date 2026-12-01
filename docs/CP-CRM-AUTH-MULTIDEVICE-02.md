# CP-CRM-AUTH-MULTIDEVICE-02 — Controlled Production Release and Hosted Acceptance

## Status

**PARTIALLY ACCEPTED — current-main production release and hosted static/browser checks verified; genuine same-user two-device production logout acceptance remains pending a second authenticated device.**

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

## 8. Remaining acceptance gate

**The only uncompleted criterion is a genuine hosted two-device test using two independent production sessions for the same existing user.**

The accessible browser inventory contained one signed-in CRM session. A second authenticated device was not available for this test.

No production QA identity was created, no magic-link or OTP email was sent, no password was requested, and no existing production session was revoked to manufacture a second session.

Required final interaction:

1. Sign in to the CRM on a second physical device using the same existing account.
2. Confirm that both devices show an active CRM session.
3. Sign out locally on the second device.
4. Verify that the first device remains signed in and can refresh and continue making authenticated requests.

Do not test global revocation against the real production account because it would intentionally terminate all of that account's sessions. Its explicit behavior is covered by the existing isolated GoTrue acceptance and the production-shipped password-recovery flow.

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

**CP-CRM-AUTH-MULTIDEVICE-02 remains partially accepted until the same user's second independent production device session is available for the final hosted logout-isolation test.**


## 10. Post-release mainline continuity

After the selected runtime release commit `c35da1fc4e4d8f7fb5f3b6f54449f8b3609744fe`, main advanced through a separate CP-EE-CRM-01B.4 commit (`62993819645f15d143bee7199d7d0a1763bbb268`) and this CP-02 certification record. The CP-EE commit added its own documentation and migration-source/manifest updates; those changes are outside CP-02 and were not executed by this initiative.

A fresh Git-tree comparison between the selected release commit and the latest main tree returned **570 runtime files in each tree with zero path or blob-SHA differences**. The deployed artifact therefore remains byte-exact to the current mainline runtime despite those independent documentation/database-source changes.
