# Material Sourcing: Requestor register creation

An active signed Material Request Hub REQUESTOR in Work Management can create
a new entry directly in the existing Main group. The server checks the existing
active workspace, role, and module access. No board EDIT, admin role, new role,
or membership change is required.

The Requestor form accepts the item name and existing ordinary sourcing fields.
Buying price, cost, currencies and vendor details retain their existing control.
Bulk import, editing, archive, approval, record access and administrative rules
are unchanged. The Material Request Hub request/review workflow stays available.

The inactive/new backend advertises no/true register-create capability in the
existing signed bootstrap. The write and recovery use the same opaque request
ID, signed scope checks and independent transaction receipt. Existing Admin
creation and recovery are untouched. The new command writes only the canonical
register group and allowlisted public columns, with one audit event.

Qualification: activate the exact SQL only after testing creation and receipt,
existing board edit denial, rejected protected fields, duplicate and changed
retry, another actor, viewer, wrong workspace and revocation. Do not create
production test rows. Keep the existing list and public fields as readback.
