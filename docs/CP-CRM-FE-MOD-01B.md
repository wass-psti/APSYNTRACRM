# CP-CRM-FE-MOD-01B — React/TypeScript Foundation and Shared CRM Adapters

## Objective

Add a strict TypeScript foundation and a reusable React adapter for the existing APSYNTRA CRM runtime. Preserve the current Vite application, authentication lifecycle, DomainApi, workspace routing, application boundaries, and Cloudflare Worker delivery.

## Implementation decisions

- React and React DOM remain on the existing 19.3.1 versions.
- TypeScript 5.9.3, @types/react 19.3.0, and @types/react-dom 19.3.0 are development dependencies.
- `tsconfig.json` checks only `frontend/react/**/*.ts`; existing JavaScript remains in place and is not forced through a repository-wide TypeScript conversion.
- `AuthClientPort` and `DomainApiPort` are type aliases to the existing exported JavaScript classes. They do not define parallel services or duplicate their contracts.
- `CrmRuntime` carries the existing AuthClient, DomainApi, and a workspace snapshot containing `userId` and `workspaceId`.
- `CrmRuntimeProvider` exposes the runtime through React context. Its hooks do not create clients, subscribe to authentication events, request workspace data, or call backend RPCs.
- `mountCrmReactHost` wraps a component with the provider and delegates root creation, readiness, error handling, and disposal to the existing `mountReactHost`.
- The adapter does not replace `AuthClient.onSessionChange`, `AuthClient.onExpired`, or the main application's synchronization lifecycle.

## Files

| File                                            | Responsibility                                                  |
| ----------------------------------------------- | --------------------------------------------------------------- |
| `tsconfig.json`                                 | Strict, no-emit TypeScript configuration for the React platform |
| `frontend/react/platform/contracts.ts`          | Shared runtime, workspace, and existing service types           |
| `frontend/react/platform/crm-runtime.ts`        | Runtime factory, provider, and React hooks                      |
| `frontend/react/host/mount-react-host.d.ts`     | Type contract for the existing JavaScript React host            |
| `frontend/react/host/mount-crm-react-host.ts`   | CRM-aware host adapter                                          |
| `frontend/tests/react-platform-context.test.js` | Runtime identity, provider, hooks, and host adapter tests       |
| `docs/CP-CRM-FE-MOD-01B.md`                     | Implementation and acceptance record                            |

The root package manifest and lockfile add the pinned development dependencies and two commands:

- `npm run typecheck`
- `npm run test:react-platform`

The frontend workflow executes both commands and checks formatting before the existing delivery stages.

## Usage

A future React application can receive the existing CRM services without creating another client:

```typescript
const runtime = createCrmRuntime({
  auth: existingAuth,
  api: existingApi,
  workspace: {
    userId: existingAuth.userId,
    workspaceId,
  },
});

mountCrmReactHost(container, Application, runtime, {});
```

Inside the component tree, use `useCrmAuth()`, `useCrmApi()`, or `useCrmWorkspace()`. Use `useOptionalCrmRuntime()` for components that also run outside the CRM host.

The workspace value is a render-time snapshot supplied by the existing host. The adapter does not become another workspace authority or synchronization service.

## Acceptance register

| Milestone                   | Evidence required                                                                                              |
| --------------------------- | -------------------------------------------------------------------------------------------------------------- |
| M1 — TypeScript foundation  | Locked dependencies install and strict typecheck succeeds                                                      |
| M2 — Shared contracts       | Types reference the existing AuthClient and DomainApi classes                                                  |
| M3 — Runtime provider       | Existing object identity is preserved; hooks expose the supplied references; no implicit network or auth calls |
| M4 — React host adapter     | Existing host receives the wrapper and retains its readiness/disposal result                                   |
| M5 — IntraCom compatibility | Existing IntraCom host and native activation flag remain unchanged                                             |
| M6 — Automated verification | New tests, existing React host tests, and frontend regression suite pass                                       |
| M7 — CI/CD                  | Typecheck, adapter tests, and formatting run in the existing frontend workflow                                 |
| M8 — Production delivery    | Existing main-branch deployment and hosted asset verification succeed                                          |
| M9 — Scope certification    | No database, authentication, role, membership, permission, or application activation changes                   |

## Explicit exclusions

- No replacement of the Vanilla JavaScript/Vite CRM shell.
- No second Supabase or authentication client.
- No new session persistence or token storage.
- No authentication callback replacement.
- No workspace or permission policy changes.
- No database migrations or backend RPC changes.
- No activation of native IntraCom.
- No conversion of Inventory, Paseo, or Material Sourcing.
- No production URL or repository visibility changes.

## Inference-only constraint

This implementation adds ordinary TypeScript compilation and deterministic tests only. It introduces no gradient descent, backpropagation, training, retraining, fine-tuning, model-weight updates, or training-related dependencies or execution paths.

## Verified closeout — 2026-12-06

**Disposition: COMPLETE.** The approved CP-CRM-FE-MOD-01B scope is implemented and its acceptance evidence is recorded below.

### Source and integration

- The six CP-CRM-FE-MOD-01B commits are integrated into the public `main` history. The integration is included in merge commit `254fd7e01a3c79038e040b06f8ae5c6bc7a1aa3d`; the validated main source revision is `96988188ac13c5c5be9bdadf19dae5d15a6da3e2`.
- The repository remains public and `main` remains the default branch.
- The scope-specific comparison from the preceding React foundation baseline contains only the React platform contracts/adapter, TypeScript configuration, focused tests, package/lockfile updates, and frontend CI workflow. It contains no database migration, session implementation, role, membership, permission, or application-activation change.
- `frontend/session.js` and `frontend/intracom-host.js` are unchanged against the preceding baseline. `INTRACOM_NATIVE_ENABLED` remains `false`.

### Acceptance results

| Milestone                   | Verified result | Evidence                                                                                                                               |
| --------------------------- | --------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| M1 — TypeScript foundation  | PASS            | Locked TypeScript 5.9.3 and React type packages; strict no-emit typecheck completed                                                    |
| M2 — Shared contracts       | PASS            | `AuthClientPort` and `DomainApiPort` alias the existing CRM classes                                                                    |
| M3 — Runtime provider       | PASS            | Identity, workspace snapshot, optional/required hooks, and no implicit auth/network calls covered by focused tests                     |
| M4 — React host adapter     | PASS            | CRM wrapper delegates mounting and returns the existing host lifecycle result                                                          |
| M5 — IntraCom compatibility | PASS            | Existing host source and native activation flag unchanged; existing production Worker browser acceptance passed                        |
| M6 — Automated verification | PASS            | Focused platform tests 6/6; full frontend suite 4,752 passed, 0 failed, 2 skipped; existing React host tests included                  |
| M7 — CI/CD                  | PASS            | Workflow `47624565714`; all 8 jobs successful; typecheck, adapter tests, and formatting steps successful                               |
| M8 — Production delivery    | PASS            | Cloudflare Worker deployment successful; production smoke passed; 19 tracked hosted release assets matched the validated main revision |
| M9 — Scope certification    | PASS            | No database, authentication, role, membership, permission, or native application activation changes in this implementation             |

### Production evidence

- Worker: `apsyntracrm`
- Production origin: `https://apsyntracrm.watchdog-521.workers.dev`
- Deployed Worker version: `097709e3-b970-4072-917f-a009e8628e0f`
- Workflow run: `47624565714`
- Frontend job: `146003706593`
- Hosted parity result: `Hosted asset-manifest parity: 19 assets match 96988188ac13c5c5be9bdadf19dae5d15a6da3e2`

### Inference-only constraint

The only added development dependencies are TypeScript and React type declarations. The added CI execution consists of TypeScript compilation, deterministic Node tests, and formatting checks. No model-training dependency, gradient-descent/backpropagation routine, model-weight update, fine-tuning process, or training execution path was introduced.

### Scope boundary

CP-CRM-FE-MOD-01B establishes the reusable React/TypeScript integration foundation. It does not migrate existing standalone applications, replace the Vanilla JavaScript/Vite CRM shell, or activate native IntraCom. Those remain separate decisions and are not required to close this foundation milestone.
