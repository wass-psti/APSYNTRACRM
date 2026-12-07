# Role and user management — current architecture and conflicts (2026-12-07)

Read-only review of the repository's SQL migrations and frontend. Production data was not inspected.

## How a role is decided today (layers, top to bottom)

| # | Layer | Storage | Who edits | What it controls |
|---|---|---|---|---|
| 1 | Workspace membership | `workspace_members` (+ `profiles.status`) | workspace invite flow | Whether the person exists in the workspace at all. Every resolver requires active membership. |
| 2 | Platform role (legacy) | `profiles.platform_role` (`admin_general_manager`, `hr`, `supervisor`, `employee`) | provisioning | Seeds default app roles (`sync_module_roles`) and the default CRM tier. `is_platform_admin` ⇒ TimeTracker System Admin automatically. |
| 3 | CRM tier (ceiling) | `apsyntra_crm_platform_roles` (per workspace), else derived from platform role; owner of a personal Main Workspace ⇒ `admin` | CRM admin role editor | Maximum level any app role can reach. `apsyntra_role_is_admin()` (Teams, CRM admin screens) reads this. |
| 4 | App role (per application) | **Two stores**: legacy global `module_role_assignments` (no workspace) and workspace-scoped tables: `apsyntra_workspace_module_roles` (TimeTracker, FuelTrack+, TradeLink, Order Intake, Employee Evaluation, APS AIMS) plus separate tables for Fund Tracker, Charter Navigator, FuelTrans, Tool Traceability, Material Sourcing; Toolbox Issues uses its source membership | User Role Management / each app's "Role Configuration" tab | What the person can do inside the app. Resolver: scoped row if present, otherwise the global row. |
| 5 | Board access | `work_board_members` (viewer/editor/owner) | board sharing, User Role Management | Generic Work Management boards only. Native apps use the app role instead. |
| 6 | Role Configuration catalog / permission matrix | `apsyntra_role_change_requests` (proposals + audit) | bootstrap admins only | **Nothing yet.** Proposals are staged; no RPC applies them. |
| 7 | Teams | `private.apsyntra_org_teams*` | CRM admin (`apsyntra_role_is_admin`) | Organizational grouping only. Grants no access. |
| 8 | Departments | `private.tt_employee_departments` / catalog | Teams "Assign department", TimeTracker | TimeTracker attendance context, OJT eligibility, Employee Evaluation display. |
| 9 | OJT interns | `private.tt_ojt_*` (one shared Auth user, many intern names) | TimeTracker System Admin / IT Administrator | Intern attendance identity. Interns are not users and hold no roles. Teams can now list them (CP-CRM-TEAMS-07). |

## Conflicts to resolve before adding more role features

1. **Two app-role stores.** A user with no workspace-scoped row silently gets the old global role; a disabled scoped row overrides an enabled global one. `sync_module_roles` keeps rewriting the global table from the platform role, so the global value can drift from what the user effectively has. Global writes are refused for people in more than one workspace.
2. **The CRM tier removes access instead of capping it (TimeTracker).** When an explicit CRM tier exists and the TimeTracker role ranks above it (for example TimeTracker `HR` with CRM tier `employee`), `tt_role_in_workspace` returns no role, so the person loses TimeTracker entirely.
3. **Platform admins are always TimeTracker System Admin**, regardless of the role set in Role Configuration.
4. **Role Configuration's catalog, permission matrix, custom roles and workspace restrictions are drafts only.** Editing them changes no permission. Only the per-user app role and board assignments are live.
5. **Three different admin gates.** User Role Management is limited to two bootstrap accounts; Teams and the CRM admin screens accept any CRM `admin`; the OJT roster accepts TimeTracker System Admin / IT Administrator.
6. **"OJT" means four things.** A TimeTracker role (`OJT`), a department (`OJT`, required for the shared login), a Teams team you can name `OJT`, and the intern roster behind the shared login. They are not linked to each other.
7. **Apps with no role vocabulary.** FM1 Ticketing, Paseo de Lomboy, WorkTracer Portal, IntraCom Portal and WASS/PSTI Inventory have no module role in Role Configuration, so roles cannot be assigned there yet.
8. **Inconsistent vocabularies.** Role names differ in casing and meaning across apps (`Admin`, `admin`, `ADMIN`, `Administrator`, `System Admin`, `GENERAL_MANAGER`), so a "universal" role cannot be mapped automatically.
9. **External accounts (future clients) have no home.** Every resolver requires an active `workspace_members` row and an active profile, so a client account would currently need full workspace membership.
10. The Teams persistence migration's header still says "candidate only / do not deploy", although the client uses it in production. The header is stale.

## Suggested direction (decide before building)

- One workspace-scoped app-role table for **all** apps (move the five per-app tables and the scoped-six table into it), backfill once from current effective roles, then stop reading `module_role_assignments` and stop `sync_module_roles` from writing it.
- Make the CRM tier a cap (downgrade to the highest allowed role) rather than a removal, or reject the assignment at write time with a clear message.
- One admin gate for role and team management (for example CRM `admin` in the current workspace, plus the bootstrap accounts as break-glass).
- A small common role ladder (Owner/Admin → Manager → Member → Viewer → External) mapped per app, with app-specific roles kept as named extras.
- External/client access as a separate membership kind (`workspace_members.kind = 'external'`, or a guest table) limited to specific apps and boards, never workspace-wide.
- Teams (now including OJT interns) stays organizational; if teams should ever grant access, do it via an explicit "team → app role" rule rather than implicitly.
