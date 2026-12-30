# CP-WS-TEAMS-PAGES-08: Teams split into separate pages

**Manage workspace → Teams** used to stack every tool on one long page. It is now a page bar (the TimeTracker style) with one page at a time. Each page has its own address, so Back, refresh and links work.

| Page | Address | Shown to |
|---|---|---|
| Departments & Job Titles | `#/workspace/teams/departments` (default) | Everyone; editing for Teams managers |
| Role Configuration | `#/workspace/teams/roles` | Everyone; editing for role managers |
| App Role Configuration | `#/workspace/teams/app-roles` | System Admins |
| OJT Interns | `#/workspace/teams/ojt` | Teams managers the OJT functions accept |
| Employee Accounts | `#/workspace/teams/accounts` | System Admins, once migration `20261230130000` is applied |

- **OJT Interns** holds the intern list and every OJT account: the shared login, everyone in the OJT department, and any account with an intern's name. These accounts no longer repeat under Departments & Job Titles.
  - The database has no link between an intern and a personal account, so they are paired by name, ignoring case, accents and punctuation. A spelling up to two letters apart is reported as "Not matched" and never paired.
  - Email addresses come from the signed role snapshot, so only System Admins see them.
  - The shared login's department is fixed on this page, because the OJT clock-in depends on it.
- **App Role Configuration** picks the app from a dropdown. The editor, planners, writers and verification are unchanged. The all-apps table is under "Compare roles across all apps".
- Moving away with an unsaved app role asks first. A background refresh keeps focus and unsaved department or job title edits.
- Where migration `20261230110000` is not applied, the pages say which actions are waiting for it.

There is no migration and no server change.

Browser check: `CHROME_BIN=/usr/bin/google-chrome node scripts/cp-ws-teams-pages-08-browser.mjs`
