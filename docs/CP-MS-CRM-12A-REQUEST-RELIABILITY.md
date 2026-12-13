# Material Sourcing request reliability

This change affects the request panel and signed Material Sourcing entry. The
material register, sidebar, role assignments, approval rules, pricing and
procurement contracts are not changed.

- Each view owns its read. Late list and detail replies cannot replace a new
  view, and write actions can finish without a mid-save view switch.
- Save feedback leaves the same form and file input mounted. A version
  conflict or unconfirmed write keeps the user's draft, stops a blind retry and
  asks the user to check the current request. A lost create receipt is never
  automatically replayed.
- The deployed RPC continues to work: a bounded scan looks past empty
  client-filtered pages and offers more results rather than falsely reporting
  an empty view. Next-page rows are deduplicated by request ID.
- An open, idle request list or detail uses the existing signed RPC when the
  tab regains focus, reconnects, or every 30 seconds. Polling stops outside
  the active panel or while hidden. Drafts, focus and expanded pagination
  are not interrupted; manual refresh remains available. This is not a
  realtime subscription or a five-second guarantee.
- Same-user renewal retries the signed entry from page one once. A real
  change in actor or workspace still fails closed.

## Database candidate

`supabase/migration-candidates/material-sourcing-request-window.sql` opts the
native list into server-side ownership or unreleased filtering and stable
keyset pagination. The existing offset contract and grants are retained.
The UI remains compatible until the candidate is registered and applied.
The disposable fixture exercises owner filtering after 128 other rows,
tie-breaking through an intervening insert, release queues, unchanged grants
and cross-workspace denial. Do not apply to production from this fixture.

## Qualification

- Browser: `CHROME_BIN=/path/to/chromium node scripts/cp-ms-crm-12a-browser.mjs`
- Request and signed entry contracts: `node --test frontend/tests/material-sourcing-{request-lifecycle,native-entry}.test.mjs`
- Dispose-test SQL: Apply the existing CP-MS-CRM-11A.3 setup and three
  integrations, then apply the candidate and run the existing lifecycle and
  new CP-MS-CRM-12A request-window acceptance SQL.
- Signed production acceptance is a separate record. Review which accounts
  are supposed to use approval and release before changing any assignments.
