# CP-CRM-TEAMS-02A — Final responsive release certification

**Superseded for functional acceptance by CP-CRM-TEAMS-03.** The original measurements remain historical evidence of the rejected employee-directory substitution; they do not establish acceptance of the independent Teams feature. The user clarified that TimeTracker Employees is a reference, not the Teams view or replacement data source.

Date: 2026-12-04 (Philippine time)

## Release evidence

- Validated runtime revision: `ebbc80ce180871f2881a1cfa9daa45217f983385`.
- GitHub Actions: [47306337787](https://github.com/wass-psti/APSYNTRACRM/actions/runs/47306337787); eight of eight jobs succeeded.
- Cloudflare automatic production deployment and hosted verification succeeded. Worker: `apsyntracrm`; version `ce91a3c4-055a-4d24-b554-fc5ae88f661b`; deployed 2026-12-04 17:28:13 PHT. Two assets uploaded; 618 reused. No rollback required.
- Independently fetched the corrected hosted assets with cache bypass and compared their Git blob SHA-1 fingerprints with the released revision:

| Path | Matching Git blob SHA-1 |
| --- | --- |
| frontend/teams/teams.css | 447f980aada33b403d7a91e0eee421cb5d3b51a9 |
| frontend/teams/teams-controller.js | 6456f7b3bee966d49f84179680a0c908608c64ab |

## Authenticated production browser acceptance

Existing authenticated Chromium session; production application reloaded before testing; no temporary Teams CSS injected. Actual CSS viewport dimensions:

| Viewport | Dark | Light |
| --- | --- | --- |
| Desktop 1440 × 899 | PASS | PASS |
| Tablet landscape 1024 × 768 | PASS | PASS |
| Tablet portrait 834 × 1114 | PASS | PASS |
| Mobile 390 × 844 | PASS | PASS |

All eight stabilized configurations retained 42 employee rows, had no document or measured container horizontal overflow, fit the directory dialog, search and close controls within the viewport, and allowed scrolling to the last employee and department. Temporary Teams stylesheet count was zero. The directory temporarily remounted during viewport transitions; tablet measurements were repeated after it settled. This is desktop Chromium viewport acceptance, not a physical touchscreen-device test.

## Roster reconciliation

The actual TimeTracker Employees panel and Teams directory each rendered 42 distinct employee records. The complete sorted employee-name/department pairs matched after normalizing casing, whitespace, and the equivalent Not assigned/Unassigned labels. No employee names, identifiers, or raw roster data are included in this record.

| Aggregate | TimeTracker | Teams |
| --- | ---: | ---: |
| Employees | 42 | 42 |
| Assigned employees | 40 | 40 |
| Unassigned employees | 2 | 2 |
| Assigned department categories | 8 | 8 |

Additional live checks: All teams 42; Unassigned 2; return to All teams 42; nonmatching search 0; clear search 42; refresh restored 42. Existing browser window bounds, active tab, and original overview route were restored after testing.

## Scope and disposition

All six release-certification operations are satisfied upon successful recording of this evidence on public main. The evidence commit is documentation-only: no new runtime feature, migration, dependency, permission or authorization change, repository visibility change, or model-training functionality. No production personnel data was edited. No local repository setup was used. No additional Teams development checkpoint is required by the measured acceptance criteria.
