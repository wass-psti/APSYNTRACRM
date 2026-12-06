# CP-INV-CRM-02A.2 — native foundation registration

## Certification provenance
- PR #1151, original head c93108258ca3de501c6d250fd26052524ff21535, tested PR merge SHA acef1d2b9facff07b77b84ada41c39bbbfe14bfe.
- Workflow 47613731227, job 145969021537, terminal SUCCESS; artifact 15972711697, ZIP SHA-256 b369a10e3689058d90bd3b28ac1a52fe2527a901ce6c20bb7f4246ab9a17c1eb.
- Generated SQL: 20261206053624_cp_inv_crm_02a_inventory_foundation.sql; 18328 bytes; SHA-256 9b1be8b5348f03137225146e44434d3f8941e40876d5ae748e3545aadebfe9bc; Git blob ef93ade2a0634e61f0840a074c3f220d5531f1d0. Artifact SQL and original candidate are byte-identical.
- Read-only production recheck: 403 ledger versions, latest 20261205153336; 6227 objects, SHA-256 4db9c9898cde9a85cc761293409f6ae31f2a09223a1513fa08a890df82370c43. Inventory schema absent.
- Artifact: all five steps PASS, 6227 unchanged existing catalog identities, 149 additive identities (including four public RPCs). Signed SQL fixture CRUD, hierarchy and duplicate checks, pagination, archival, concurrent version conflict, committed cross-connection readback and revoked session denial passed. These are disposable SQL tests, not actual hosted account acceptance.

## Registration and release boundary
The historical OT replay now explicitly excludes 20261206053624 as an additional repository-only version; its captured applied ledger, baseline fingerprint, catalog fixture and OT candidate evidence are unchanged. The Inventory replay applies only the fixed certified migration to the reconstructed 403-entry production baseline and reruns acceptance. Three preexisting unrelated unapplied versions and two ledger-only FuelTrans histories remain excluded as previously reconciled. The registered migration is not applied to production by this checkpoint. No blanket database push; production activation requires the separate controlled exact-source gate. No frontend, existing role, company registry or transaction-engine changes. Repository remains public; no model training or gradient descent.

Final checks for the registration revision and merge remain pending until actual CI results are recorded.

## Terminal registration recovery
Both attempts of workflow 47614207395 (jobs 145970518593 and 145971131490) failed before migration execution at Docker host port 55432 (`address already in use`). The other 19 registration workflows passed, including historical replay 47614207389. The opt-in Inventory replay now uses its own project identifier and dedicated service ports; historical replay defaults remain unchanged. The Inventory wrapper verifies the actual database container port binding and project identity before continuing. The workflow serializes Inventory disposable runs across refs; it never stops another project's stack. The certified SQL, source manifest, production ledger and historical replay baseline are unchanged. Recertification and merge are pending.
