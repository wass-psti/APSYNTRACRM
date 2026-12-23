# CP-INTRACOM-UI-03A — React-Native Portal Shell and Discussion Experience

**Objective:** Replace the demo portal's legacy HTML-string renderer with the isolated React application. Deliver the approved Linear + Slack + enterprise SaaS visual direction while retaining the existing demo domain behavior, local persistence and CRM integration boundary.

## Confirmed starting point

- CP-INTRACOM-UI-01 installed the self-contained React/Vite production bundle and shared UI components.
- CP-INTRACOM-UI-02A repaired production initialization, recovery, cache invalidation and Worker acceptance.
- The actual demo screens still used `frontend/apps/Intracom/portal.js`, which built the interface with HTML strings and `root.innerHTML`.
- `IntracomApp.js` mounted that legacy renderer inside a React root. The shared React components were not rendering the actual portal screens.

## Implementation

1. Render the demo application directly from React in the isolated INTRACOM bundle.
2. Add an internal portal shell without duplicating the CRM sidebar, global header, workspace switcher or session controls.
3. Add compact internal navigation for Discussion Feed, Daily Toolbox, Department Workspaces, New Thread, Notifications, Management Reports and Administration.
4. Rework the Discussion Feed with the five established views: All Departments, My Department, Assigned to Me, Following and Closed.
5. Add responsive thread cards with reference, title, owning department, type, priority, status, owner, last activity, due date, next action, waiting information, unread state, pinned state and closure summary.
6. Retain search across references, titles, descriptions, visible replies, tags and resolutions; preserve department, type, priority, status, owner, date and sort filters.
7. Render thread details, replies, quoted replies, revisions, activity history, resolution history and existing workflow forms as React components.
8. Render New Thread, Daily Toolbox, Department Workspaces, Notifications, Management Reports and the read-only Administration preview as React views.
9. Reuse the existing domain functions, fixtures, notification recipient rules and demo storage normalizer. Keep account-scoped browser persistence and legacy-state recovery.
10. Use the existing shared Button, Badge, StatusBadge, SurfaceCard, PageHeader, SectionNav, EmptyState, FormField, LoadingState and ErrorState components.
11. Add a responsive two-column portal layout for desktop and a compact horizontal navigation layout for tablet/mobile.
12. Preserve light and dark CRM theme tokens, visible keyboard focus, labelled form controls and reduced-motion behavior.
13. Replace the old demo renderer network import with a null demo module; the production React bundle now owns the demo screen rendering. The native renderer remains a separate inactive path.
14. Update the app-entry, host, React bundle and stylesheet cache versions.
15. Add unit/source assertions and a Chromium acceptance script against the actual local and production Cloudflare Worker.

## Preserved boundaries

- The existing CRM shell, global navigation, workspace selector, session lifecycle and sidebar remain unchanged.
- The existing INTRACOM route remains unchanged.
- React remains isolated inside the INTRACOM module; no second frontend framework is introduced.
- Native INTRACOM remains disabled.
- Demo records remain synthetic and browser-local. This phase does not activate real employee records, backend writes, real notifications or file uploads.
- Existing domain rules, fixtures, storage schema/version, workflow actions and report calculations are reused.
- No database schema, migration, RPC, API contract, role, permission or authentication change is included.
- No unrelated CRM application is modified.
- No model training, retraining, fine-tuning, gradient descent, backpropagation or model-parameter optimization is introduced.

## Acceptance criteria

| ID | Acceptance criterion |
|---|---|
| AC01 | The generated production React bundle contains the new portal renderer and has no unresolved React or Node.js runtime imports |
| AC02 | The demo route renders the real portal through React; it does not invoke the legacy HTML-string renderer |
| AC03 | All seven internal portal sections render and navigate without full-page reloads |
| AC04 | All five Discussion Feed views work |
| AC05 | Search, filters, date range, sorting, status metrics and thread navigation retain existing behavior |
| AC06 | Thread details, replies, quote references, follow/mute/pin, edit, update, transfer, close, reopen and moderation actions preserve existing domain behavior |
| AC07 | New Thread drafts, publish flow, notification events, Daily Toolbox, Department Workspaces and Management Reports retain their current demo behavior |
| AC08 | Account-scoped persisted demo data and legacy/malformed-state recovery continue to work |
| AC09 | The browser no longer requests the legacy `portal.js` or `storage.js` modules at runtime; those dependencies are bundled in the self-contained React asset |
| AC10 | Light and dark themes remain legible and use the CRM theme tokens |
| AC11 | Chromium acceptance passes at 1440 × 900 and 390 × 844 with no horizontal page overflow, unexpected browser errors or failed first-party requests |
| AC12 | Navigation and forms remain keyboard-operable with labelled controls and visible focus |
| AC13 | Reduced-motion preferences are respected |
| AC14 | Existing INTRACOM domain, presentation, storage and React-host tests pass |
| AC15 | Existing CRM route, workspace, authentication and other application regressions pass |
| AC16 | Candidate checks pass before merge; the main branch deploys and production Worker asset parity and Chromium acceptance pass |
| AC17 | Repository Prettier formatting, full frontend regression and desktop/mobile Chromium acceptance pass |
| AC18 | Repository visibility remains public |
| AC19 | Tablet portrait (834 × 1112) and landscape (1024 × 768) Chromium acceptance pass against the production React bundle |
| AC20 | All seven internal navigation items remain reachable and all five Discussion Feed views switch correctly at desktop, tablet and mobile viewport sizes |
| AC21 | Status metrics, search/filter controls and thread cards remain within the portal content bounds at all four viewport sizes |
| AC22 | The 980px responsive transition uses the intended single-column horizontal-navigation and two-column sidebar layouts |
| AC23 | Light/dark theme tokens render distinctly at all four viewport sizes without page-level horizontal overflow or unexpected browser/network errors |
| AC24 | The isolated browser fixture loads the production CRM global stylesheet so layout measurements use the deployed box model |

## CP-INTRACOM-UI-03A closeout

**Disposition:** CLOSED — IMPLEMENTED, DEPLOYED AND PRODUCTION-VERIFIED.

The React-native portal shell and Discussion Feed replacement satisfied the original desktop/mobile release criteria and was deployed to the existing Cloudflare Worker. The later tablet item was a missing viewport-verification dimension, not a confirmed production defect. It is tracked independently under CP-INTRACOM-UI-03A.1 and does not reopen the completed 03A implementation release.

## Delivery evidence

- Pull request: [#1096](https://github.com/wass-psti/APSYNTRACRM/pull/1096) — merged 2026-12-04.
- Merge commit: `cfb520ea585db000b3573ac5291cd1423625fefc`.
- Main-branch workflow: [run 47266629836](https://github.com/wass-psti/APSYNTRACRM/actions/runs/47266629836) — successful.
- Production release intent: `true`; Cloudflare deployment: `success`; hosted asset verification: `success`; rollback: `skipped`.
- Production Worker: [https://apsyntracrm.watchdog-521.workers.dev/APSYNTRACRM/](https://apsyntracrm.watchdog-521.workers.dev/APSYNTRACRM/).
- Production browser acceptance: `CP_INTRACOM_UI_03A_WORKER_BROWSER_PASS` at 1440 × 900 and 390 × 844. React renderer mounted, all seven navigation items present, legacy/malformed persistence recovery passed, no legacy renderer module requests and no horizontal overflow.
- Actual signed-in Chromium acceptance: React renderer confirmed on the deployed INTRACOM route; all seven internal sections rendered; all five feed views returned their expected counts; search, latest/relevance sorting, combined filters and clear behavior passed; light/dark computed foreground colors differed and the original theme was restored.
- Full mainline frontend regression: 4,509 tests passed, zero failed. The dedicated INTRACOM persistence workflow also passed, including the two-session GoTrue/Chromium acceptance.
- Repository visibility remained public.

**Disposition:** CP-INTRACOM-UI-03A is merged, deployed and production-verified. No database migrations, role changes, permission changes, authentication-policy changes or model-training paths were introduced.


## CP-INTRACOM-UI-03A.1 — Tablet Viewport Acceptance and Responsive Closure

**Objective:** Certify the existing responsive React portal at tablet portrait and landscape dimensions. Preserve the completed 03A implementation unless Chromium demonstrates a reproducible layout defect.

### Acceptance matrix

| Viewport | Dimensions | Expected layout |
|---|---:|---|
| Desktop | 1440 × 900 | Two-column portal with sidebar navigation |
| Tablet portrait | 834 × 1112 | Single-column portal with horizontally scrollable internal navigation |
| Tablet landscape | 1024 × 768 | Two-column portal with sidebar navigation |
| Mobile | 390 × 844 | Single-column portal with horizontally scrollable internal navigation |

### Required verification

1. All seven internal portal navigation items remain reachable within their navigation container.
2. All five Discussion Feed views are present and switch to the selected view.
3. Four status metric cards render within the portal content area.
4. All nine existing search/filter controls remain visible and fit within the filter form.
5. Discussion thread cards remain within the content bounds and do not create page-level horizontal overflow.
6. The existing 980px breakpoint produces the expected one-column or two-column shell.
7. Light and dark CRM theme tokens produce distinct, legible portal foreground and background colors.
8. React persistence recovery, legacy-state recovery, retry behavior, no-legacy-module loading, and zero unexpected browser/network errors remain passing.
9. The existing desktop and mobile acceptance remains passing alongside both tablet orientations.

### Implementation boundary

- Extend the existing Playwright worker acceptance script; do not add another browser framework.
- Load the exact CRM global stylesheet in the isolated browser fixture so the measured box model and theme baseline match the production shell.
- Extend the existing INTRACOM source/contract tests.
- Change responsive CSS only when a browser assertion identifies a reproducible defect.
- Reuse the existing frontend validation workflow and current Cloudflare Worker packaging path.
- No database, RPC, backend, role, permission, authentication or production data changes.
- No gradient descent, backpropagation, training, retraining, fine-tuning or model-parameter update mechanisms.

**Final disposition:** VERIFIED — candidate and production Worker acceptance passed.

- Candidate frontend validation: [run 47275944025](https://github.com/wass-psti/APSYNTRACRM/actions/runs/47275944025) — successful; 4,531 tests passed, zero failed, one skipped; four-viewport local Worker acceptance passed.
- Mainline production release: [run 47276379490](https://github.com/wass-psti/APSYNTRACRM/actions/runs/47276379490) — successful; release intent true, Cloudflare deployment successful, hosted assets matched the validated main commit, and four-viewport production Worker acceptance passed.
- INTRACOM persistence contract: [run 47276379372](https://github.com/wass-psti/APSYNTRACRM/actions/runs/47276379372) — successful; real GoTrue two-session RPC, ambiguous commit recovery and native browser acceptance passed.
- Production Worker version: `eb14d905-1103-4322-91f7-100a2c46f4c8`.
- Rollback: skipped; no post-deployment acceptance failure occurred.


### Final implementation result

**CP-INTRACOM-UI-03A.1 is CLOSED — IMPLEMENTED, CANDIDATE-VERIFIED AND PRODUCTION-VERIFIED.**

- Production acceptance ran against the existing Cloudflare Worker after the main-branch deployment.
- Desktop, tablet portrait, tablet landscape and mobile all passed.
- Seven internal navigation items, five Discussion Feed views, four status metrics, nine search/filter controls and thread-card bounds passed at every viewport.
- Light/dark theme colors and the existing 980px layout transition passed.
- No page-level horizontal overflow, unexpected browser errors, failed first-party requests or legacy renderer module requests were reported.
- The acceptance fixture uses the production CRM global stylesheet; no application CSS or React runtime workaround was necessary.
- Only the acceptance script, its source/contract test and this implementation record changed. No database, RPC, backend, production data, role, permission, authentication or authorization changes were introduced.
- No gradient descent, backpropagation, training, retraining, fine-tuning or model-parameter update mechanisms were introduced or executed.
- Repository visibility remains public.
