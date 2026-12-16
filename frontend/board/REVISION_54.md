# Board Revision 54 — Archived history

Based on Revision 53. Enables the read-only Settings → Archived history entry, opening Archive by default. Native modal, Archive/Trash tabs, date selectors in the toolbar and empty state (synchronized), month/year rollover, scrollable dropdowns with selection and hover states, search, type filters, and navigation tooltips. Illustration is an original SVG approximation of the supplied reference, not an original Monday.com asset.

## Host integration
This ZIP does not include the CRM's authenticated archive/trash list implementation. The new modal never fabricates records or interprets missing data as an empty archive. It shows History unavailable until the host registers an authenticated loader:

```js
import {configureBoardArchiveHistory} from './board/presentation/board-archive-history.js';
configureBoardArchiveHistory(document, async ({tab,year,month}) => {
  // Host must fetch the complete authorized set for this tab and month (month is 1-based).
  // Return [{title, type, date}, ...] or reject on unavailable/partial data.
});
```

The example is a contract, not a functional backend implementation. Register a real loader before opening the dialog; it must enforce existing workspace/user permissions and reject incomplete results. Unregister on session change with configureBoardArchiveHistory(document, null) and close any open history dialog. No new mutation or restoration APIs, no SQL, no changes to existing permanent-delete client. Separate View archive / trash submenu unchanged. The filter menu layout is inferred (not shown in reference); its count includes the selected date range plus selected record types. Year list supports 1900 through the current year. Trash results layout is a basic read-only table, not a verified replica of an unprovided screenshot. Learn more opens a local explanatory note. 

## Verification
Node syntax checks and two date tests; isolated Chromium checks with explicitly mocked empty, populated, failed and absent loaders, synchronized controls, keyboard Escape, filters, tabs, tooltip, search and responsive width at desktop and mobile sizes. Full CRM integration not tested. No live archive records were accessed.
