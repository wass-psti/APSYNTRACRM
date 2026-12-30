# CP-WS-APP-ROLES-05: app roles for every app, set in Teams

Each person's role in each app is set in one place: **Manage workspace → Teams → App roles**. The section is shown to System Admins only.

- **Overview.** A table with one row per person and one column per app in the workspace. Each cell shows the person's role, `—` for no access, or a struck-out role when access is revoked. The person's **App role badge** (System Admin / HR / Supervisor / Employee) is their active TimeTracker role. Selecting a cell opens that app's editor with the person preselected.
- **Editor.** This is the same signed role and access editor that used to sit behind each app's *Role Configuration* tab (`syncNativeRoleConfigurationPage`, now called with a `teams` scope). It uses the same snapshot, planners, writers and fresh-snapshot verification, so the server rules are unchanged. Tool Traceability assignments use the central `apsyntra_role_tooltrace_workspace_set`, which writes the same `tool_traceability_memberships` table as its domain editor.
- **Removed from the apps:**
  - The *Application / Role Configuration* switch on TimeTracker, Fund Tracker, FuelTrack+, TradeLink, FuelTrans, Order Intake, Employee Evaluation, Charter, AIMS, Material Sourcing and the access-only apps.
  - FuelTrans *Users & Roles*. The page now points to Teams.
- **Still in the app:**
  - **Tool Traceability → Role permissions**, which sets what each role may do, not who has it.
  - **Project Leads → Role Configuration**, which sets project roles with revisions (the React editor). Project Leads *access* is set in Teams.

There is no migration.
