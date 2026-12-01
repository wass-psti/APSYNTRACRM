# CP-EE-CRM-01B.4 — Production role compatibility activation

Approved exact SQL blob: 3b08941744b892897da6e20f2fcc6b4308128bf0
SHA-256: ee110de9f890aa3633e3745b275c8af5eadf9ef5aefdba507d511af5760c86f0
Migration: 20261201032022_cp_ee_crm_01b4_scoped_role_sync.sql
Applied production ledger contains exactly one 2882-byte statement set matching the approved blob.
Approved candidate 125f8693dcc9616594e1ec9072cc019b00a40494: 47/47 triggered workflow runs concluded success (including Material Request Hub controlled rerun); foundation 46567270380 and board cache 46567270432 passed. Actual PG17 role compatibility job 142369276840 verified platform-admin override and role parity.

Production writer definition MD5 changed from 33fb8baede3ef04db981ef758ebeb016 to 3a1f139aaef4482070a2637a2c1d6ab9. Owner postgres, existing execute ACL, SECURITY DEFINER and empty search path unchanged. Before/after fingerprints identical for employee rows, evaluation activity, scoped roles, legacy assignments, and workspace memberships. Four linked employee records and all four effective role matches remain; three prior audit records remain; zero evaluations and period settings. No other migration or employee provisioning performed.

This source-only registration records the already applied migration. It does not activate or merge the native route. PR #1016 remains subject to genuine signed acceptance and release verification.
