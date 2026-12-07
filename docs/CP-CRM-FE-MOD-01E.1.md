# CP-CRM-FE-MOD-01E.1 — Clock React migration

## Scope

Migrate verified employee and shared-OJT Clock presentations to React. Keep the native renderer as the existing fallback for unverified/loading states, failed React bundles, and unmigrated screens. The existing CRM controller owns signed reads, GPS capture, attendance mutations, uncertain-write recovery, and automatic clock-out; React owns presentation and form state.

## Contract inventory

| Contract | Preservation |
| --- | --- |
| Signed snapshot / Clock-only read | Existing CRM state and existing OJT projection; no React RPC |
| Clock In / Clock Out | `#tt-clock-form`, submitter `tt-action`, original values and location form field |
| Work location | Existing preference and shortcut actions; React owns displayed selection and note visibility |
| Work Plan | Existing scoped draft storage; required/optional Home policy; readonly active plan, signed correction deferred during focus |
| Pending write | Verify-only button; ordinary `tt-clock-verify`, OJT `tt-refresh` |
| OJT | Verified projection and `tt-ojt-clock`, existing intern selection and shared access rules |
| GPS | Existing controller and diagnostics; progress/error state projected to React |
| Automatic Clock Out / OT | Existing signed cutoff, grace, overtime, pending foreground GPS and unavailable status |
| Clock tick | Existing CRM interval emits `tt-clock-tick`; native sync is only for fallback |
| Signed remote correction | React host update; no native DOM morph inside React Clock |
| Navigation / fallback | Existing Overview, native secondary views, action IDs and styles |

## Acceptance

- `frontend/tests/cp-crm-fe-mod-01e1-clock-react.test.mjs`: React markup and deterministic model, signed availability, GPS states, pending recovery, OJT and no extra RPC.
- Existing TimeTracker controller, pending recovery, auto-clockout, native presentation and Overview tests remain required.
- `scripts/cp-crm-fe-mod-01e1-worker-browser.mjs`: four viewports, light/dark, command/reference shell, actual DOM form submission intercepted in synthetic fixture, location/Work Plan, tick and signed correction, verify-only state, asset/runtime errors, overflow and disposal.
- Existing frontend workflow validates candidate, merges only after required gates pass, then verifies exact hosted Worker and synthetic Clock acceptance.

No authorization, authentication, attendance/OT RPC, schema, dependency or inference/training changes. The public repository remains public. Synthetic tests must never mutate production attendance.

## Evidence disposition

Candidate implementation and test registration are not equivalent to passing CI, merge, deployment, or signed real-user attendance acceptance. Record those independently from actual GitHub workflow and hosted results.
