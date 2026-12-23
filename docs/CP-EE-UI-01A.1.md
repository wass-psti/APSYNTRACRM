# CP-EE-UI-01A.1 — scoped dashboard acceptance

## Release evidence
- Responsive correction: 9c76f7ad2006ea284ba018320feb7b186023a0e8; workflows 47298716233 and 47298716266 succeeded. Prior hosted document overflow at tablet widths eliminated.
- Dashboard/filter/theme revision: 4be50da83d33daef5a41c64ae92b4c0cd696b2cb.
- Workflow 47299521877 succeeded; production workflow 47299522106 succeeded (8 jobs). Automatic Worker deploy, exact hosted asset validation and post-deployment INTRACOM acceptance succeeded; rollback skipped.
- Independent source-to-Worker SHA-256 matches:
  - pages/dashboard.js: 4955db1db41232dbad67167d1a512337d556a2320a837ce397c752df3f37e3db
  - domain/reference-views.js: d1df2231705bec823a16bcc523f0287aa8a09a86e4749ca7ad35b604bce3c37b
  - styles/dashboard.css: 35b5a6b1d428a7e5c34c4cc963cc403fc7ce8adee57fbf04cba2cf6e10acc8f8
  - frontend/employee-evaluation-application.js: 54f792c8ba7912e24a9e3e6ab7555a47f53035b8fdf94e916bddbca585cf3a44

## Signed production acceptance
- Dedicated Chromium tab on authorized MacBook Pro, Employee Evaluation route, management snapshot, stylesheet cp-ee-ui-01a1.
- Five active employees, six KPI cards, closed/not configured period; eight department chips, historical analytics collapsed, responsive flex toolbar, four desktop card columns at 1600 px. Search no-match 0, cleared 5. GM and Supervisor navigation opened.
- Real CRM appearance toggle: light background #F8F9FB, card #FFFFFF, text #18212B; dark #080B0D, #101518, #E3E7EB. Restored light. No injected stylesheet.
- Directory, GM, Supervisor, Configuration at 375, 768, 813, 1024, 1280, 1600 px: 24/24 document and application-root horizontal overflow checks passed. Configuration retained 10 Staff and 15 Leadership criteria and save control.

## Isolated browser fixtures
- Normally hosted renderer imported into detached container with in-memory repository, not production RPCs.
- GM 2 supervisors, 1 evaluated, 1 pending, average 4.50, Leadership V3 entry.
- Supervisor selection 2 cards; selected team 3 members, 1 evaluated, 2 pending, average 4.50. All/Pending/Evaluated counts 3/2/1. Evaluated + pending search 0; All + pending search 1; clear search 3. Staff V3 entry.
- Supervisor-account directory All/Pending/Evaluated/restored All counts 3/2/1/3. Fixture writes 0.
- Previous candidate temporary dynamic import failure superseded by normal hosted import.

## Scope and limitations
Dashboard structural parity, navigation, filters, responsive layout and actual CRM theme integration are accepted. Preserve separate V3/legacy metrics; no pixel-identical claim, no copying reference identities or scores. Actual signed snapshot previously contained no active supervisors: populated interactions are isolated fixtures, not actual-account supervisor acceptance. Narrow desktop browser windows are not physical phones. No genuine evaluation/settings mutations, personnel imports, role changes, migrations, training or dependency changes. Reports, star editor, settings/department dialogs and manual remain separate reference implementation slices. Repository public; no local clone or manual deployment. This evidence certifies runtime revision 4be50da, not subsequent documentation CI.
