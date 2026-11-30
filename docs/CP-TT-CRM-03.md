# CP-TT-CRM-03 — management and reference parity

Native Add Personnel, Edit Personnel, Add Catalog and role assignment UI reuse existing deployed signed RPCs. No SQL or production membership mutation is part of this source change. Employee maps to USER, the existing default; legacy VIEWER assignments remain untouched. The role matrix is explicitly read-only: production predicates are currently role-coded and must not be misrepresented by cosmetic toggles. Existing team is required by personnel_manage_v2, so the UI collects it without guessing a team. Catalog supports the two types and five reference categories, with optional category.

## Screenshot parity backlog

| Feature | Disposition |
|---|---|
| Add Personnel, edit roster name/role/team | implemented |
| Add Catalog name/type/category | implemented |
| Role assignment and current capability readback | implemented |
| Personnel removal | existing versioned deactivation RPC; UI pending |
| My Requests | existing scoped ledger; dedicated page, counts, search/date/sort pending |
| Detail view | existing dialog; dedicated detail route, share link, per-tool assignments and activity timeline pending |
| Request card actions | existing detail actions approve/reject/full return/resubmit; inline return/extend/edit/force add/archive, More menu pending |
| Extensions, partial returns | existing RPCs; UI pending; verify durable extension reason/date contract |
| Edit / force add | inspect atomic update/custody and roster contracts before UI; preserve status/stock/history |
| Inspection | existing release and bulk release; broken/repair workflow pending (existing defect RPCs) |
| Activity Log, filtering/sort, print/export CSV, saved presets | backend activity/export/state functions exist; UI parity pending |
| Customize, Manual, notifications, presence | pending; verify exact reference behavior, no speculative semantics |

Reference sample data, counts and identities are not imported. Production reset remains authoritative.

## Next scoped checkpoint — configurable per-role access

Design a workspace-scoped durable, versioned capability and section configuration with Admin, Logistics and Employee (USER) defaults matching current production behavior. Separate presentation preferences from permissions; catalog/personnel/team selection must remain usable by default for Employee. Inventory inspection, role management, audit, lifecycle and other actual RPCs must consume the same effective policy as the UI. Audit all entry points, including compatibility RPCs and ownership checks. Do not broaden CRM-wide permissions, auto-assign users, remove legacy Viewer, disable bootstrap protection, or alter unrelated application access. Stage exact additive SQL candidates and disposable authorization/behavior tests before requesting production activation approval. Verify default parity, allow/deny transitions, persistence across sessions, workspace isolation, stale version conflicts, protected administrative recovery and existing reservation concurrency. No production role/capability change has been applied by this checkpoint.
