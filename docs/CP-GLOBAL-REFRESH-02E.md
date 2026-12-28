# CP-GLOBAL-REFRESH-02E — Order Intake loaded registry refresh

The native All Orders registry previously only refreshed from foreground actions.
A full refresh reads the visible page plus all narrow facet pages. Use the existing
shared authoritative reconciliation, never unrelated Board broadcasts, for a quiet
refresh of the loaded server-paged view. No new timer or mutation. Existing
search/detail/archived/analytics routes keep their current behavior.

On unchanged data, keep the same page state, selection and filter inputs and
avoid rerendering. A changed page updates once using the existing stable React
registry presentation. Recheck global narrow choices on count change or a bounded
270-second audit; use the existing signed count and validated row projection.
Abort stale requests on navigation, selection change, active edit or context
change. Transient read failure retains the view and uses shared backoff;
authoritative access denial clears inaccessible rows. No broad fallback reads.

Acceptance: 20 unchanged cycles issue 20 exact-count page reads without render
state changes; facet audit adds only the existing narrow pagination; a changed
row renders once; stale and failed reads preserve drafts and never misapply data.
Browser and signed release checks must pass before promotion.

The actual React registry fixture validates 84 refresh cycles across 390px and
1440px light/dark layouts on a 150-record synthetic signed-contract catalog.
Each layout preserves page 2, cross-page selection, unapplied filter, focus and
scroll; 20 unchanged reads cause zero registry renders; one changed read renders
once. Focused input defers the read entirely. The platform integration test
verifies non-broadcast routing, open-drawer exclusion, concurrent selection and
edit guards, and no unchanged shell render unless metadata changed. These are
fixture results, not signed production evidence.
