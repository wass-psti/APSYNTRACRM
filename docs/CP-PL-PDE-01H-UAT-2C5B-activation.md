# CP-PL-PDE-01H-UAT.2C.5B — production activation

2026-12-09. The owner explicitly authorized activation of the exact 20,660-byte Engineering lifecycle candidate once, conditional on successful post-merge qualification and production delivery. Separate synthetic write acceptance is not authorized.

## Release qualification
- PR #1273 qualified head 06c2c032765f9c4e8f9439bfda8560c1db83f38c, 8/8 jobs passed; merged into public main 86feb8307cd96ef64f73ce01b281722c0d3ed996.
- Seven post-merge database/document/registry jobs passed in workflows 48238849291, 48238849322 and 48238849266.
- Initial frontend delivery 48238849332 was cancelled. Successor public main e333e476afcf55be715a3a6c8204814f8e520d7b retained the Engineering implementation, and successor frontend workflow 48239145971 passed 8/8, including final runtime acceptance. Job 148083011331 recorded 5032 passing regression tests, 0 failures, 2 skips, additional 50/50 tests and 971 public asset fingerprints. Worker version 5ca64296-e4f0-4db0-b4c3-b644d239f19e; hosted assets matched the exact main revision. No rollback required.

## Exactly-once activation and integrity
- Actual registered migration: 20261209060152 cp_pl_pde_01h_uat_2c5b_engineering_lifecycle. SQL bytes 20660, SHA-256 9a849255a764dba08dbcfc276f3c375a3fdead7a51f29e5f23c40b74a2f4c9bf; candidate Git blob 357b4c05ed6e06fbcfc14ed5b12aebded3a14e5d. Supabase migration tool returned success once; independent ledger query confirmed one registration, ledger 432 -> 433.
- 17/17 lifecycle function bodies match the exact SQL; 8/8 unchanged Engineering foundation function bodies match the earlier SQL, with the ninth (configuration capability) intentionally updated by the approved lifecycle candidate. Seven new public invoker RPCs have authenticated execution and no anonymous execution grant. Existing signed context definition unchanged.
- Full-record preservation fingerprints matched 8/8: original client v2, LD-2026-0001 v5, LD-2026-0002 v4, prior synthetic register (3 questions), prior synthetic audits (7 events), CRM membership mappings, discipline templates, signed CRM context definition. Existing foundation and projection registrations remain one each. All 156 original operation identities independently matched before activation; trace unchanged.
- Deferred R7 document processing remains inactive (0 deferred functions). No synthetic B acceptance record created; no production business record writes.

## Genuine hosted read/control acceptance
- Actual Desktop Commander MacBook Pro Chromium Admin session: reloaded production and reopened LD-2026-0002 at version 4, requirements 9/9, three existing questions, no alerts. Enabled Add register, three Edit register buttons, Add visit, Add deliverable, Require technical review.
- Opened and cancelled actual Add register item, Add site visit and Add deliverable forms; verified expected fields and submit controls without submitting or editing data. This verifies live capability and editor rendering, not persistence or mutation behavior. Review policy was not toggled.
- B1-B8 verified at their established qualification/release levels. B9 activation and hosted read controls verified; separately authorized synthetic lifecycle writes and final closure remain pending. No BOQ development.

## Source reconciliation
Archive the exact registered SQL blob in supabase/migrations and record its identity in the source manifest. The historical replay baseline's unapplied_repository_versions describes versions outside the pinned historical capture, not present-day production activation status. Include 20261209060152 there because dedicated replay already applies the lifecycle candidate separately; avoid double execution. No historical ledger or fingerprint rewritten. No runtime changes, new infrastructure or model-training mechanisms.
