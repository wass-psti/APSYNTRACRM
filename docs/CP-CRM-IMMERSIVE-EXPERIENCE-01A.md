# CP-CRM-IMMERSIVE-EXPERIENCE-01A — M1 and M2

## Approved direction
- Visual identity: Cinematic Hybrid.
- Motion intensity: High, using finite entrance choreography and responsive hover transitions.
- Scope: CRM Overview only for M1/M2.
- Architecture: retain the existing JavaScript CRM shell, renderer, CSS bundle pipeline, existing React application modules, and route handlers.
- No backend, Supabase, authentication, permissions, records, workflow, or database changes.

## M1 — Design foundation
- Add frontend/immersive-overview.css as a separately scoped layer and append it last in the deterministic CSS manifest.
- Establish a cinematic deep-slate hero with restrained mint/sage lighting, light operational canvas, and matching dark-theme surfaces.
- Preserve the established typography, focus, control, and spacing system.
- Use CSS and the existing SVG illustration only; add no runtime libraries, external imagery, WebGL, or perpetual animation loops.
- Provide responsive breakpoints and reduced-motion handling.

## M2 — Overview reconstruction
- Upgrade the existing Overview hero into an immersive workspace introduction.
- Retain personalized greeting, dashboard search, Refresh, and New board actions with existing data-action contracts.
- Retain application launcher, board catalog, board search results, live metrics, workspace essentials, role/identity labels, and visibility conditions.
- Keep navigation hrefs, board IDs, menu controls, and data aggregation logic unchanged.
- Apply finite entrance transitions and restrained interactive hover states.

## Acceptance criteria
1. Overview root is scoped with data-immersive=true.
2. Existing overview() renderer and route remain the source of truth.
3. Refresh, New board, search, app navigation, board navigation, menus, live counts, and workspace essentials remain present.
4. New stylesheet is final in STYLE_SOURCES and appended to the generated CSS bundle.
5. Light, dark, tablet, and mobile layouts are explicitly styled.
6. Reduced-motion users receive no entrance animations or motion transitions.
7. No infinite animation, runtime dependency, external asset, backend/schema change, or data mutation.
8. Existing CRM regression suites and signed-in production browser acceptance must pass before deployment closeout.

## Verification
Source implementation is committed as one atomic change to main. Automated checks, CI, deployment, and signed-in browser acceptance remain pending evidence. Production deployment is not claimed until release workflow and live assets are verified.
