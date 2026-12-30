# CP-WS-DIRECTORY-SOURCE-07: every app reads employees from Teams

**Manage workspace → Teams** is the one place to keep each person's name, job title and department, and the list of departments.

| App | What it kept before | Now |
|---|---|---|
| TimeTracker (Team view) | A fixed department list and an "Edit department" dialog | Shows the Teams department, with a link to **Change in Teams** |
| Fund Tracker | A fixed Department list in New request and bulk import; its own name, email and department per member | The request Department list is the Teams list (internship excluded); member name, email and department follow Teams |
| Employee Evaluation | Its own name, position and department per employee, plus "Assign department" | For employees with an account, these follow Teams and can't be edited in the app (`EMPLOYEE_EVAL_TEAMS_MANAGED`). Records without an account work as before |
| WorkTracer | Its own department names, and each person's department and position | Department names follow Teams; each person's department, name and position follow Teams |

## How (migration `20261230140000`)
- `private.apsyntra_directory_department_links` links each Teams department to the WorkTracer/Evaluation department id. Both Engineering teams link to the existing **Engineering** group, so the evaluation criteria, which are keyed by id, don't change. Departments that map one to one take the Teams name. A department added later in Teams gets its own WorkTracer department.
- Triggers on the Teams sources (department assignment, job title, profile name/email, catalog rename, Evaluation account link) update the person's rows in Evaluation, WorkTracer and Fund Tracker in the same transaction.
  - Evaluation rows get a new revision and an activity entry, "Updated from Manage workspace -> Teams".
  - A failure in an app copy is written to `private.apsyntra_directory_sync_issues` and never blocks the Teams change.
- One-time: a job title or department that existed only in Evaluation (1 of each in production) is copied into Teams first, then everyone is synced once.
- Filed records are not rewritten: evaluations and their department snapshot, WorkTracer activities, attendance, leave, OT and fund requests.

## Not changed
- Evaluation's *criteria by department*: Engineering, Finance, HR, Materials & Logistics, Sales, IT, and General Administration excluded from Staff Evaluation.
- Project Leads and FuelTrans keep their own *project* and *support* role lists. Those aren't employee details, and their roles are set in Teams → App roles (#1951).
