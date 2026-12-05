# CP-EE-CRM-04B.5B — Operational identity and supervisor acceptance

Status: PARTIAL. Identity maintenance and data preservation verified; genuine supervisor/employee-account acceptance remains open.

## Production configuration
- Prior signed enrollment and supervisor configuration: 35 active linked employee records, 3 administrators, 7 supervisors, 25 employees; 24 approved reporting relationships and 24 signed reporting-change audit records.
- All seven designated supervisor roles match enabled workspace-scoped assignments and effective application access. All three administrators retain access. One ordinary employee of 25 currently has application access; no additional access was granted in this checkpoint.
- Canonical departments: 35/35 mapped. Zero evaluation records. Period remains Not configured / Closed, settings revision 1, opening and closing dates null.

## Explicitly authorized one-time identity maintenance
The existing linked-account editor rejects code changes. CP-EE-CRM-01B.1 documents an established administrative maintenance precedent and the canonical CRM personnel UUID fallback for absent company codes. The user explicitly approved operational reconciliation of the legacy bootstrap fixture while retaining administrator authority.

One transaction verified the exact legacy identifier, revision 5, active linked administrator, matching canonical DDA and CRM identity, verified Auth/CRM/domain email agreement, active shared workspace membership, IT department, absent official employee code, no code/email/identity conflicts, zero related evaluations, existing entitlement and platform administrator authority, closed period and unchanged reporting structure. Bounded lock and statement timeouts were used. Only directory identifier (canonical existing CRM personnel UUID), revision (5 to 6), and updated timestamp changed. The row ID, auth link, role, department, active status, and reporting links were preserved. No function, grant, trigger, policy, credential, or other authorization change was introduced.

Commit marker: CP_EE_CRM_04B5B_CANONICAL_IDENTITY_COMMITTED. Independent production readback confirmed canonical identifier, revision 6, retained administrator access, one direct report, and one administrative maintenance audit. The audit has a null actor to identify privileged maintenance instead of simulating an employee's signed session. No personal identifiers are included in this public evidence record.

## Hosted acceptance and remaining gate
Authenticated Chromium management view refreshed and displayed the corrected identifier; the obsolete fixture code and position label are absent. All seven supervisor overview cards and their View team pages were individually compared with the expected roster. Exact count and membership checks passed for all seven (2, 1, 4, 9, 1, 0, 6); the administrator's additional one direct report is verified in the database. Directory displays 35 matching employees. No production evaluation was created.

Available Chromium and Brave sessions were management views, not genuine supervisor/ordinary employee sessions. The in-app browser connector returned an originating-context error. No impersonation, credential reset, token extraction, or additional access grant was performed. Genuine supervisor acceptance is 0/7 and ordinary employee acceptance is pending. These require actual authorized signed-in accounts. Do not infer role-specific runtime acceptance from the administrator overview or from database access checks.

M1 verified; M2 blocked on genuine supervisor sessions; M3 partial (administrator verified, supervisor/employee pending); M4 verified; M5 pending. Preserve public main, OJT exclusion, closed period, existing authority, and deterministic scoring. No runtime source changes, deployment or training-related changes were needed. General Administration Staff criteria and evaluation period/dates remain separate business dependencies.

## CP-EE-CRM-04B.5C — Genuine-account acceptance prerequisite and protocol

Read-only checkpoint on 2026-12-05 PHT: independent production readback matches all 24 approved reporting relationships (including each exact subordinate), 35 active enrollments, 7/7 supervisor domain/scoped role matches and entitlements, 3 administrators, 25 ordinary employees, 35/35 department mappings, 24 signed reporting audits, zero legacy fixture identifiers and zero evaluations. Period configuration unchanged at revision 1, Not configured / Closed, opening and closing dates null.

Desktop Commander inspection found existing Chromium and Brave Employee Evaluation tabs showing Management view and 35 matching employees. No genuine supervisor or ordinary employee session was observed. Originating browser connector again reported a browser-context connection error. The one currently entitled ordinary employee has an active employee domain/scoped role; no access grant is required for that representative test.

Current deployed management snapshot definition fingerprint 7041061690c68d1d448d6057fbb55017; personal snapshot 46f63a8ccda1f64873ceb42c58bb7a63. Source inspection confirms supervisor management projection includes the actor and active direct reports; personal snapshot filters evaluations by own employee identity. The frontend checks scoped response integrity and renders separate Supervisor view and Personal view, with management-only actions excluded. This is contract evidence, not actual-account runtime acceptance.

For each of the seven actual supervisor sessions, the account holder signs in through normal authentication, opens Work Management > Employee Evaluation, and verifies Supervisor view, exact direct-report roster (expected counts 6, 9, 1, 0, 2, 4, 1 in approved order), separate personal history, no unrelated employee cards or administrator-only management actions, closed evaluation period and no creation action. Refresh and repeat roster/scope verification. For the currently entitled ordinary employee, verify Personal view, own identity/history only, no management or team controls, then refresh. Do not change credentials, create evaluations, grant roles, impersonate accounts, or treat source inspection as a genuine-session pass. Capture only minimal nonsecret evidence, without tokens or private identities in public documentation.

M1 blocked: 0/7 genuine supervisor sessions observed. M2 blocked: runtime team scope pending. M3 blocked: ordinary employee signed session pending. M4 verified: all approved configuration preserved. M5 pending. Keep this acceptance-only checkpoint open; no new implementation or deployment cycle is justified solely by missing sessions.
