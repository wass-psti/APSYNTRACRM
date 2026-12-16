# Revision 106 — Teams search empty state
Apply over Revision 105. The sidebar displays `No results found for "<query>"` in a centered status message when verified loaded teams produce no matches. The query is HTML-escaped; no empty-state message is shown for whitespace-only search, loading, or an unavailable snapshot. The clear X restores the list and retains the My teams filter. The existing overview also displays the query-specific message when empty. No backend changes.

Verification: 10/10 Teams console tests passed; isolated Chromium fixture verified search results, no-results message, clear, focus, and My teams filter preservation. Full authenticated integration not tested.
