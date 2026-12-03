# CP-INTRACOM-UI-02A — Production Runtime Failure Diagnosis and Recovery

**Objective:** Correct the INTRACOM production initialization failure, provide actionable recovery when a renderer fails, make demo persistence tolerant of legacy or malformed browser state, and certify the real Cloudflare Worker module graph in Chromium.

## Confirmed production root cause

The current production React bundle was served successfully but failed when Chromium evaluated it. A direct browser import of the hosted generated bundle reproduced:

`ReferenceError: process is not defined`

The unresolved expression was React's `process.env.NODE_ENV`. The self-contained Vite library build used `configFile: false` without an explicit definition for this environment expression. The static Cloudflare Worker does not provide Node.js globals.

This explains why the previous checks passed while the signed-in INTRACOM route failed: HTTP 200 and removal of bare React imports did not prove that the browser bundle was free of Node-only runtime references.

## Implementation

1. Define `process.env.NODE_ENV` as the production string in the self-contained Vite build.
2. Make the build fail if the generated browser bundle retains a `process.env` expression.
3. Add stage-specific host diagnostics and preserve the original exception in browser-console diagnostics.
4. Add a host-level retry action for failures before React can render. A retry starts a fresh initialization attempt without reloading the CRM shell.
5. Remove failed stylesheet links so a later retry can issue a fresh stylesheet request.
6. Keep renderer errors inside the React error state and provide a React-level retry action.
7. Normalize legacy persisted demo records, supply safe defaults for optional collections, discard malformed records while retaining valid records, and fall back to known-good fixtures when the persisted thread collection is wholly malformed.
8. Extend hosted static verification to compare the complete INTRACOM runtime module graph byte-for-byte.
9. Add a Playwright acceptance test that imports the actual Worker-served host, generated React bundle, stylesheet and demo renderer from a same-origin fixture under the production content-security policy.
10. Exercise clean, malformed and legacy persisted states; host-level retry; React renderer retry; desktop and mobile viewports; and browser/network error conditions.
11. Update the HTML entry-point cache key for the new app.js host import so browsers do not reuse the previous application bundle.
12. Version the demo renderer and persisted storage module imports so long-lived browser caches cannot retain the previous implementation.
13. Run the same browser acceptance against the deployed production Worker after hosted asset parity succeeds; a failure invokes the existing automatic rollback.

## Preserved boundaries

- The existing public repository, `main` branch, Cloudflare Worker and production hostname remain unchanged.
- The CRM shell and existing INTRACOM route remain unchanged.
- React, Vite and the self-contained production bundle architecture remain in use.
- Native INTRACOM activation remains disabled.
- The existing demo renderer remains synthetic and browser-local.
- Existing valid persisted demo threads, notifications, drafts and preferences are preserved.
- No RPC, database schema, migration, backend endpoint, role, permission or authentication changes are included.
- No unrelated CRM applications are modified.
- No model training, retraining, fine-tuning, gradient descent, backpropagation or parameter-update execution is introduced.

## Acceptance criteria

| ID | Acceptance criterion |
|---|---|
| AC01 | The production bundle contains no unresolved `process.env` expression |
| AC02 | The generated React bundle imports and mounts in Chromium without a Node.js global |
| AC03 | The host identifies the failing initialization stage and preserves the original exception in local diagnostics |
| AC04 | Host-level retry recovers without a full CRM reload or duplicate React root |
| AC05 | React renderer failures remain visible in the React error state and can be retried |
| AC06 | Failed stylesheet requests are removed and can be requested again |
| AC07 | Valid saved demo data remains available |
| AC08 | Malformed persisted records cannot crash initial rendering |
| AC09 | Legacy records receive safe defaults without losing their discussion content |
| AC10 | The complete INTRACOM runtime module graph is verified against the local and hosted Worker |
| AC11 | Chromium acceptance passes at 1440 × 900 and 390 × 844 |
| AC12 | No unexpected browser exceptions, failed first-party requests or horizontal overflow |
| AC13 | Existing INTRACOM and CRM regression suites pass |
| AC14 | Candidate checks pass before merge; main delivery and hosted asset parity succeed |
| AC15 | The HTML entry point references the new app.js cache key |
| AC16 | The deployed production Worker passes Chromium INTRACOM runtime acceptance; failure invokes rollback |
| AC17 | Repository visibility remains public |

## Delivery evidence

Candidate branch: `cp-intracom-ui-02a-runtime-recovery-mainline`

Production delivery remains pending until the candidate workflow passes, the pull request is merged into `main`, and the existing Cloudflare production workflow confirms hosted asset parity.
