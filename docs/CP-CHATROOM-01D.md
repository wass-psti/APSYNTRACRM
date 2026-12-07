# CP-CHATROOM-01D — Batch group participant addition

Select multiple eligible CRM contacts in the existing Add participants dialog. Search by name, department, position, company or employee ID; select visible results or clear the selection. One confirmation sends one atomic batch RPC. Existing members are no-ops, invalid selections fail before any writes, and newly added/rejoining members share one join boundary. The existing creator rule and single-add/remove RPCs remain unchanged. A capability flag preserves the previous single-add dialog on the old backend. No new roles or dependencies.

Acceptance: existing 01B/01C database and browser regression, batch SQL atomicity and retry, service contract, desktop/mobile multi-selection and error retry, historical replay, authorized migration, production release and signed-account user acceptance.
