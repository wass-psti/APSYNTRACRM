# Revision 56 — Recovery filters, date selectors and retrieval diagnostics

Base: APSYNTRACRM Revision 55 full source. The incremental overlay is relative to the CRM root and requires Revision 55 already installed. It changes frontend/app.js and three board files. Review diffs before applying to newer branches. The Revision 55 database migration and its manifest are unchanged.

- Date selectors: 80px year control, non-shrinking 24px chevron, constrained flex text and contained hover highlight for both control sets.
- Filters: two-column Type / Board panel (475px desktop), search, selected highlights, Clear All, board-ID based multi-select, actual filter count. The currently opened board is selected initially; Clear All expands the results to the authorized workspace. Catalog uses existing signed active/archived/trashed board lists; independent board catalog failures are not misrepresented as an empty history. No extra permission is granted. Unsupported type rows are shown disabled; Board & Doc supports boards only, and Item is disabled in Trash because item trash is unsupported. Native app records, groups, documents, columns and subitems are still outside this generic recovery implementation.
- History load failure: retry the current period without changing dates; safe diagnostics for missing function, denied session/workspace, transient service and other errors. No silent fallback to empty results. This does not deploy SQL or confirm the cause of the reported production failure.

## Read-only production diagnostic (Supabase SQL editor)

```sql
WITH f AS (
 SELECT to_regprocedure('public.wm_board_recovery_history(text,timestamp with time zone,timestamp with time zone)') AS oid
)
SELECT oid IS NOT NULL AS history_rpc_exists,
       CASE WHEN oid IS NOT NULL THEN has_function_privilege('authenticated',oid,'EXECUTE') ELSE false END AS authenticated_execute,
       CASE WHEN oid IS NOT NULL THEN has_function_privilege('anon',oid,'EXECUTE') ELSE false END AS anonymous_execute
FROM f;
```

Expected: true, true, false. If the RPC is missing, verify migration 20261129140000_cp_board_recovery_history_read.sql and apply through the normal reviewed staging/migration workflow, not by changing permissions or bypassing auth. If the RPC exists but the frontend reports PGRST202, check the deployed PostgREST schema cache. If other errors occur, inspect the authenticated request's HTTP status and code in DevTools Network (do not share tokens or authorization headers). SQL editor privileges alone do not establish signed browser access. No migration or production writes have been executed here.

## Verification
99 targeted Node tests passed; migration source manifest verification passed (222 baseline, 119 forward, 1 maintenance). Isolated Chromium with mocked history and board catalog passed at 1440x900, 390x844 and 320x640: chevron bounds, filter panel horizontal bounds, board search/selection/Clear All, type filtering, same-month retry after simulated PGRST202 and Trash item filter disabled. Not a full CRM build or live database test.
