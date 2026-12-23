# CP-CRM-APP-SIDEBAR-01J: WASS/PSTI Inventory
The CRM sidebar uses the same nine top-level destinations as the native Inventory menu. The existing `#/inventory` URL still opens Dashboard. Stock actions and record editors remain inside the app.

- Keep the same signed Inventory host, repository, company filter, and snapshot across sidebar transitions.
- Use stable subsection URLs and native browser history. A new bookmark defaults to the combined company filter, as the original app did.
- Prevent subsection changes during a save or unresolved stock command; prompt before discarding edited operation forms. Existing permissions, API calls, data model, and standalone export are unchanged.
- Retain the internal menu on smaller screens or when the CRM sidebar, Apps section, or Inventory group is collapsed or filtered.

Acceptance: all nine routes map to the expected panel, Back and Forward restore sections, company selection survives view changes, cancel preserves an unsaved editor, the in-app menu works at desktop/tablet/mobile widths, and navigation writes no records.
