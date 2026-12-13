# CP-CRM-APP-SIDEBAR-01C | FuelTrack+

FuelTrack+ now uses the CRM disclosure sidebar for its existing Dashboard, Analytics, All Requests, New Fuel Request, Approvals, LightFuels and Activity destinations. The existing app and the sidebar share their section definitions and use the same route builder. The sidebar can preserve a currently displayed Analytics view, date range and metric, but never adds a record ID, submission, approval, refueling or receipt action to a destination.

All seven sections retain their existing signed access and business controls. The new-request link only opens the composer. The original React and native navs remain available on mobile, in the compact rail, while searching, and when the desktop group is closed. No SQL, data model, role, or runtime dependency changes.

Acceptance: all seven labels and canonical hrefs match; one current sidebar link; Analytics options survive link use and Back; the original request record and activity route formats are unchanged; original mobile fallback remains visible; desktop collapse restores the original nav; existing FuelTrack tests and the four-width Chromium fixture pass. Signed hosted validation is navigation only and must not submit a request or operate on a real fuel record.
