# CP-EE-CRM-05A.1 — General Administration Staff Evaluation exclusion

Decision approved: 2026-12-05 (Philippine time).

## Approved policy

- General Administration is explicitly excluded from Staff Evaluation.
- Quick Evaluation remains available under the existing evaluation eligibility rules.
- Leadership Evaluation remains available under the existing evaluation eligibility rules.
- No General Administration Staff criteria are created or substituted from another department.
- Existing evaluation and personnel records remain unchanged.
- The official evaluation period remains Not configured / Closed.

## Production baseline

Read-only production checks before implementation confirmed:

- The canonical General Administration DDA department is distinct from the supported Staff catalog departments.
- The existing server catalog returns no Staff criteria for General Administration.
- The existing server catalog returns seven Quick criteria and fifteen Leadership criteria.
- The evaluation period remains Not configured / Closed, settings revision 1, with no opening or closing dates.
- No production evaluation records currently exist.

## Implementation

The approved department policy is made explicit in the Employee Evaluation frontend:

- Staff eligibility distinguishes a policy exclusion from a missing or unsupported catalog.
- Evaluation creation and draft-resumption projections exclude Staff for General Administration.
- Quick and Leadership remain independently eligible under the existing catalog and target rules.
- Employee cards, evaluation editor and configuration readiness explain the exclusion.
- The departmental Staff catalog selector does not present General Administration as a supported Staff catalog.

The existing server-side catalog and save contract remain authoritative. The production server already rejects a missing Staff catalog for General Administration; Quick and Leadership use their existing global catalogs. No database migration, production data write, scoring change, role change, permission change or authority expansion is part of this implementation.

## Acceptance coverage

- Frontend unit tests cover the explicit policy, active and legacy catalog handling, and preservation of pre-existing Staff draft rows.
- Isolated Chromium acceptance verifies no Staff creation action is offered for General Administration and that Quick (7 criteria) and Leadership (15 criteria) editors remain available.
- Disposable PostgreSQL acceptance verifies the server rejects General Administration Staff writes while accepting Quick and Leadership writes, without changing original historical fixture rows.
- Production verification is read-only and confirms the official evaluation period remains closed.
