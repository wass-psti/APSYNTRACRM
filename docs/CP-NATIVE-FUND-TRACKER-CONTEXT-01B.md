# Fund Tracker native context pilot

This candidate returns signed app identity and the existing module role without querying a Board. The endpoint uses the existing active-profile, signed workspace, membership, module entitlement and role contracts. Existing portal routes and database functions are untouched; the candidate is not registered and is not executed by production deployment.

## Acceptance

Run the setup, candidate SQL and assertions in that order against an empty disposable PostgreSQL database. The setup substitutes configured responses for the existing workspace and role resolvers and intentionally omits the board table. It checks actual execution for Finance Approver and Requestor, signed-only grants, and denial for missing actor, inactive profile, inactive member, wrong workspace, denied module and missing role. This fixture is not production-role parity.

Before application wiring, run the old and new resolver side by side in the real disposable migration fixture, with and without the canonical board, and verify exact module, user, workspace and role, including disabled and switched-account cases. Then wire the canonical Fund Tracker route and verify signed cross-company list, details, approvals, accounting and attachment behaviors without a production record mutation. Leave old compatibility and stored board references in place until consumers are removed and parity is proven.
