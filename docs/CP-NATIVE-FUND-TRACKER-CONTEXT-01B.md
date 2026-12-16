# Fund Tracker native context pilot

This candidate returns signed app identity and the existing module role without querying a Board. It preserves the existing active-profile, signed workspace, membership, module entitlement and role contracts. Existing routes and database functions are untouched; this candidate is not registered or executed by production deployment.

## Acceptance

In an empty **disposable** PostgreSQL database run the setup, candidate and assertions in that order. To exercise parity, then install the synthetic board fixture in `cp-native-fund-tracker-context-01b-parity-setup.sql` and install the exact private and public `native_application_board_context` functions found in `20261119033532_cp_crm_conn02f_native_context_compatibility.sql` (only the two context definitions). Run `cp-native-fund-tracker-context-01b-parity.sql`.

This passed in a disposable PostgreSQL engine: all four Fund Tracker role projections match; six denied cases stay denied; removing the synthetic board blocks only the legacy resolver. The shared signed workspace and entitlement functions in this fixture return controlled values, so the result does **not** assert real production authorization parity.

Before wiring or registering the migration, repeat with the actual deployed workspace and module access functions in the real disposable migration fixture. Then qualify cross-company list, details, approvals, accounting, attachment flows and signed context changes. Leave the old compatibility and stored board references in place until their remaining consumers are removed and data parity is proven.
