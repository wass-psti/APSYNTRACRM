# CP-CRM-APP-SIDEBAR-01G | Material Sourcing

Material Sourcing's existing All items and Add Material views are available in the CRM sidebar once the signed board is loaded. The native route uses the same view-switching policy as the in-app tab strip. Add Material is included only where the existing application makes that view available; discovery of a view remains separate from the existing signed create/write check.

The All items URL is unchanged; /add opens the existing surface after signed acquisition. Back uses the existing mounted Material Sourcing state without refetching it when the scope and list query are unchanged. Pending global-search record selections retain the full router path. A busy create/recovery action prevents a same-app view switch, and confirmed completion restores the All items URL. No record IDs are used as sidebar destinations.

On desktop, only the duplicated view buttons move. Bulk Import, Batch operations, My Requests, Request Queue, supplier/PO references, detail tabs, and CRUD remain in the original interfaces. Mobile and collapsed/filtered desktop keep the native controls. No permission, SQL, dependency, or workflow change.

Acceptance: route and capability parity, no navigation during in-flight saves, preserved query and Back, preserved registry actions and mobile fallback, and four Chromium widths. Any signed hosted smoke must only browse the register, never submit a material or import.
