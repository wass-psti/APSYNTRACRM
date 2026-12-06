# CP-CRM-FE-MOD-01A — React Host and TypeScript Foundation Contract

## 1. Purpose

Define one reusable React root lifecycle contract for future CRM modules while retaining the current main shell, route dispatcher, authentication client, data API, and application build boundaries.

The first implementation is `frontend/react/host/mount-react-host.js`. The existing IntraCom mount adapter now uses it as a compatibility-preserving pilot.

## 2. Host API

Source: `frontend/react/host/mount-react-host.js`

```js
import { mountReactHost } from "./react/host/mount-react-host.js";

const mounted = mountReactHost(container, Component, props);

await mounted.ready; // true after Component invokes onReady
mounted.dispose();   // idempotent root teardown
```

The helper returns:

| Member | Contract |
|---|---|
| `ready` | Promise resolving `true` after the component invokes the supplied `onReady` callback |
| `dispose()` | Unmounts the React root once; if called before readiness, resolves `ready` as `false` |

The adapter injects its own `onReady` callback after the caller's props so the host owns readiness settlement. Repeated readiness calls do not change the settled result. A synchronous render failure triggers cleanup and rethrows the original failure.

The factory `createReactHostAdapter({ createElement, createRoot })` is exported so lifecycle behavior can be tested without creating a browser DOM. Production callers use the default `mountReactHost` adapter backed by React and React DOM.

## 3. IntraCom compatibility integration

`frontend/apps/Intracom/ui/mount.js` retains the existing exported function and options:

```js
mountIntracomReactHost(container, {
  module,
  mode: "demo",
  props
});
```

It delegates root creation and teardown to `mountReactHost`. Its returned `{ ready, dispose }` shape is unchanged.

The existing `IntracomApp` still owns its loading, error, demo/native rendering, and readiness signal. The outer `frontend/intracom-host.js` still owns route/session/workspace synchronization, lazy bundle loading, and error/retry presentation. The native activation flag remains unchanged.

The IntraCom Vite library build still bundles React into a self-contained production asset with no unresolved external React imports and no code splitting.

## 4. Host lifecycle rules

1. The caller supplies the existing container and component.
2. A host creates exactly one React root for that container.
3. React owns descendants of the root while mounted. Legacy code must not replace that subtree with `innerHTML` or another renderer.
4. The application component signals readiness through `onReady` after its own existing initialization boundary.
5. The existing outer host decides when the route/session/workspace scope has changed and calls `dispose()`.
6. Every component must clean up its own effects, subscriptions, timers, observers, event listeners, and nested resources.
7. `dispose()` must be safe to call more than once.
8. A disposed or superseded asynchronous load must not mount into a stale container.
9. The helper itself does not own authentication, workspace identity, permissions, route selection, storage, or backend calls.
10. Independent application builds may bundle their own React runtime. The helper is a shared source contract, not a promise of one global React singleton.

## 5. Independent application boundaries retained

| Application | Existing mount/build behavior | CP-CRM-FE-MOD-01A decision |
|---|---|---|
| IntraCom | Self-contained Vite library bundle, React 19 | Uses the shared lifecycle helper |
| Inventory | Separate Next.js export plus Vite native host; host maintains theme observer and Shadow DOM loading | No refactor in this checkpoint |
| Paseo | Separate Vite application with its own React Router provider | No refactor in this checkpoint |
| Material Sourcing integration | Separate React 18/Vite application | No refactor; do not mount into React 19 root |

The Inventory host's abortable stylesheet/module loading and theme observer remain in `frontend/inventory-host.js` and `packages/wass-psti-inventory/native-entry.tsx`. The Paseo router remains internal to its standalone application. The Material Sourcing integration retains its React 18 package.

## 6. Authentication and API adapter rules

React modules receive the existing `auth` and `api` instances from their current application host.

- Do not construct another GoTrue client inside a React feature.
- Do not store access or refresh tokens in component state, Zustand, Context, or another browser store.
- Do not create a parallel session-refresh or logout implementation.
- Do not call database tables directly from a component.
- Use the existing `DomainApi` or existing application service for reads and writes.
- Preserve existing RPC names, argument names, response shapes, error behavior, and request sequencing.
- Use existing workspace context and route manifests rather than recreating application ownership in React.

A later shared provider may expose existing references through React Context, but it must not become an independent source of truth.

## 7. React and TypeScript foundation specification

### Root package

The root package currently pins React and React DOM 19.3.1 and Vite 8.3.8. It does not currently declare TypeScript, a root `tsconfig.json`, Tailwind, Radix, React Router, TanStack Query, Zustand, React Hook Form, Zod, Vitest, or React Testing Library.

No new package was added in 01A.

### Recommended incremental TypeScript configuration for 01B

The first root TypeScript configuration should include only the new React platform and newly migrated React modules. It should not type-check or convert the entire legacy JavaScript application at once.

Recommended compiler properties:

- `target: "ES2022"`
- `lib: ["ES2022", "DOM", "DOM.Iterable"]`
- `module: "ESNext"`
- `moduleResolution: "Bundler"`
- `jsx: "react-jsx"`
- `strict: true`
- `noEmit: true`
- `allowJs: true`
- `checkJs: false` for legacy JavaScript during the initial migration
- Explicit `include` paths for the React platform and migrated modules

The root compiler and React type packages should be added in 01B only after confirming the exact versions compatible with the locked root React/Vite toolchain. Independent subprojects retain their own compiler versions and lockfiles.

### Type boundaries

- Define small TypeScript interfaces for the existing AuthClient and DomainApi references.
- Keep the runtime implementation in the existing JavaScript services.
- Do not create a second data repository or authentication provider.
- Prefer feature-local types and shared domain contracts over a global rewrite of all existing JavaScript types.
- Keep the existing separate TypeScript projects and their build scripts unchanged.

## 8. Design system and CSP constraints

- Reuse `frontend/soft-minimalist.css` as the token source.
- Keep the existing ordered CSS bundle and dark-theme adapters.
- Scope Tailwind or other utility CSS to newly migrated modules only if adopted in a later phase.
- Do not introduce a global CSS reset that changes the legacy shell or board controls.
- Test portal, dropdown, popover, and dialog primitives against the current CSP. In particular, `style-src-attr 'none'` means components that depend on inline style attributes cannot be assumed compatible.
- Preserve keyboard focus, labels, reduced-motion behavior, responsive layouts, and existing scrolling behavior.

## 9. Test contract

`frontend/tests/react-host-contract.test.mjs` verifies:

- The component and props reach the root renderer.
- The host injects a readiness callback.
- Readiness settles only once.
- Disposal before readiness resolves `false`.
- Late readiness after disposal is ignored.
- Disposal is idempotent.
- Synchronous render failure triggers unmount and preserves the original error.

The existing root test command automatically includes this file. The IntraCom build and existing browser acceptance continue to verify the actual generated production bundle.

## 10. Non-goals

This contract does not:

- Replace the main CRM shell or route dispatcher.
- Replace AuthClient or DomainApi.
- Introduce a new backend or data model.
- Change application ownership or membership.
- Convert Inventory, Paseo, or Material Sourcing to the root React build.
- Force all application modules to use React in one release.
- Add model, training, gradient descent, backpropagation, or parameter-update code.
