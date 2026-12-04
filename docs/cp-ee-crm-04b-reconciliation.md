# CP-EE-CRM-04B — Source recovery, reconciliation and framework compatibility

Baseline main 4120099610514b9d610549b3f88522d6a7488dd5; public repository. Prior hosted release and scoped organization RPCs remain in place.

## Exact department reconciliation

Production read-only comparison found two exact matches across the enrolled employee record, active registered workspace identity, shared organizational department, and canonical DDA catalog: ENG and IT. Existing signed Chromium admin Personnel > Assign department action executed once for each exact match; both success messages and separate refresh readbacks passed. Production database confirms both revisions 1 to 2 and two corresponding canonical department audit records. Remaining two labels conflict (HR and Administration vs General Administration, QA ONLY vs Information Technology). Do not assign without business confirmation. Five active records, now two missing recorded department IDs, one source-supported ENG, two unsupported IT; zero supervisor role records, assignments or evaluations, closed placeholder period; 36 team memberships unchanged. No names or account IDs in this public evidence.

## Source and persistence

Original reference describes seven Quick criteria across Technical and Professional but exact IDs/descriptions and IT/OJT mapping or leadership performance descriptions were not recovered. No invented criteria. Existing live unique constraint UNIQUE(workspace_id, employee_id, period); existing V3 save RPC accepts staff-v3 and leadership-v3 only, legacy RPC writes NULL marker, review uses exact record ID/revision. Proposed candidate uses NULLS NOT DISTINCT with framework_key to permit separate frameworks while preserving one legacy record per period; no score, historical snapshot or authorization changes. Candidate is review-only and NOT activated: the client still assumes one record per period and Quick remains unavailable. Before release, reconcile all framework-specific create/resume, roster, duplicate/concurrency and reporting paths and approve legacy coexistence semantics. Rollback refuses if multiple frameworks coexist; never remove production history to make rollback possible. Disposable tests exercise real candidate SQL on original pg_temp fixture, separate Staff/Leadership lifecycle, rejection of unsupported Quick and duplicates, preserved legacy and original history, and rollback after removing only synthetic test additions.

## Reporting

Filtered historical PDF export uses exact loaded employee and existing stored completed records, matching the existing history filters and sort. Each selected completed evaluation now includes stored criterion ratings, remarks, review comment, identity and lifecycle dates; unavailable historical context is labeled rather than inferred. Current organizational context stays separate. No new dependencies or roles. Verification is tracked by the focused browser and unit suite.
