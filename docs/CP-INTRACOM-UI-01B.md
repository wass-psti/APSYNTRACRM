# CP-INTRACOM-UI-01B — Self-contained React Runtime Packaging and Production Acceptance

**Objective:** Make the INTRACOM React foundation load from the existing Cloudflare static Worker without requiring browser-side bare-module resolution.

## Root cause

The first React foundation release passed Vite-based CI browser tests, but the production Worker serves the repository's committed JavaScript files directly. The React host source imported `react` and `react-dom/client` as bare module specifiers. The static runtime has no import map or browser module resolver for those packages, so the signed-in production session displayed the existing INTRACOM load fallback.

The issue was isolated to production asset packaging. No database, RPC, session, workspace, role, or permission behavior was involved.

## Implementation

1. Build the React host from the existing `frontend/apps/Intracom/ui/mount.js` entry with the repository's pinned Vite toolchain.
2. Bundle React and ReactDOM into one self-contained ES module at `frontend/apps/Intracom/ui/generated/intracom-react-host.js`.
3. Emit the shared component styles as `intracom-react-host.css`.
4. Load the stylesheet before mounting the React root, then dynamically import the generated bundle from `frontend/intracom-host.js`.
5. Extend Cloudflare packaging to generate and copy both artifacts into the existing `/APSYNTRACRM/frontend/apps/Intracom/ui/generated/` asset path.
6. Extend static release verification to compare both generated artifacts byte-for-byte against the build output.
7. Build the bundle before isolated browser acceptance so desktop, mobile, demo and native test sessions exercise the same production module graph.

## Preserved boundaries

- Existing Cloudflare Worker, hostname and asset routing remain unchanged.
- Native INTRACOM activation remains disabled pending its separate release gate.
- Existing demo and native renderers, RPC contracts, migrations, data and role assignments remain unchanged.
- No new runtime dependency, external CDN, import map, backend endpoint or permission restriction is introduced.
- Generated bundle output is ignored by Git and recreated from locked dependencies during packaging.

## Acceptance

The candidate must pass the existing frontend build and regression suite, React foundation unit tests, self-contained bundle assertions, desktop/mobile Chromium acceptance, disposable GoTrue/PostgREST acceptance, Cloudflare local runtime checks, and exact hosted asset verification after deployment.
