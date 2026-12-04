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
