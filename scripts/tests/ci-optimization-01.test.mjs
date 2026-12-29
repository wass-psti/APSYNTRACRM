import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {posix} from 'node:path';

const workflow = name => readFileSync(new URL('../../.github/workflows/' + name, import.meta.url), 'utf8');
const pullRequest = source => {
  const start = source.indexOf('\n  pull_request:');
  if (start < 0) return '';
  const rest = source.slice(start + 1);
  const end = rest.search(/\n(?= {0,2}\S)/);
  return end < 0 ? rest : rest.slice(0, end);
};
const filters = source => pullRequest(source).split('\n').filter(line => /^ {6}- /.test(line))
  .map(line => line.trim().slice(2).replace(/^['"]|['"]$/g, ''));
const matches = (glob, filename) => posix.matchesGlob(filename, glob);
const topTabsChange = [
  "frontend/app-page-tabs.css",
  "frontend/app.js",
  "frontend/apsyntra-styles.bundle.css",
  "frontend/tests/app-page-tabs-top.test.mjs",
  "index.html",
  "scripts/priority5-style-manifest.mjs"
];
const scoped = {
  "cp-tb-independent-native-01.yml": {
    "retained": [
      "frontend/talkbox-*",
      "frontend/data.js",
      "frontend/tests/talkbox-native-*.test.mjs",
      "frontend/tests/board-cache-channel.test.mjs",
      ".github/workflows/cp-tb-independent-native-01.yml"
    ],
    "extra": [],
    "schedule": null
  },
  "cp-tb-independent-native-02.yml": {
    "retained": [
      "frontend/talkbox-*",
      "frontend/data.js",
      "frontend/tests/talkbox-native-02*.test.mjs",
      "frontend/tests/board-cache-channel.test.mjs",
      "supabase/migration-candidates/cp_tb_independent_native_02_thread_and_media.sql",
      ".github/workflows/cp-tb-independent-native-02.yml"
    ],
    "extra": [],
    "schedule": null
  },
  "cp-db-perf05-effective-access.yml": {
    "retained": [
      "frontend/data.js",
      "frontend/tests/frontend.test.mjs",
      ".github/workflows/cp-db-perf05-effective-access.yml"
    ],
    "extra": [
      "frontend/tests/signed-effective-access.test.mjs"
    ],
    "schedule": null
  },
  "time-tracker-clock.yml": {
    "retained": [
      "frontend/time-tracker-*.js",
      "frontend/apps/TimeTracker/**",
      "frontend/tests/time-tracker-*.test.mjs",
      ".github/workflows/time-tracker-clock.yml"
    ],
    "extra": [],
    "schedule": null
  },
  "cp-crm-notifications-01a-ui.yml": {
    "retained": [
      "frontend/notification-inbox-ui.js",
      "frontend/tests/notification-inbox-ui.test.mjs",
      "frontend/monday-inspired-ui.js",
      ".github/workflows/cp-crm-notifications-01a-ui.yml"
    ],
    "extra": [],
    "schedule": null
  },
  "cp-crm-global-search-03a.yml": {
    "retained": [
      "frontend/global-search-auxiliary-*.js",
      "frontend/tests/global-search-auxiliary-*.test.mjs",
      "frontend/tests/global-search-native-apps.test.mjs",
      "frontend/tests/global-search.test.mjs",
      "frontend/global-search-native-apps.js",
      "frontend/apps/Paseo/native-admin.js",
      ".github/workflows/cp-crm-global-search-03a.yml"
    ],
    "extra": [],
    "schedule": null
  },
  "apsyntra-tt-gps01.yml": {
    "retained": [
      "sql/cp-tt-gps01-*.sql",
      "sql/tests/cp-tt-gps01-*.sql",
      "scripts/cp-tt-attendance-concurrency.sh",
      "supabase/migrations/20261116084228_cp_tt_attendance_admin_record_management_01.sql",
      "supabase/migrations/20261120120000_cp_tt_employee_departments_and_time_corrections.sql",
      "supabase/migrations/20261120183000_cp_tt_optional_attendance_correction_note.sql",
      "supabase/migrations/20261209085646_cp_db_cpu_19a_attendance_revision_conflict_prelock.sql",
      "scripts/cp-tt-attendance-stale-prelock.sh",
      "frontend/time-tracker-native.js",
      "frontend/data.js",
      "frontend/tests/board-cache-channel.test.mjs",
      "frontend/tests/board-session-cache.test.mjs",
      "frontend/tests/time-tracker-admin-client.test.mjs",
      "frontend/tests/time-tracker-admin-migration.test.mjs",
      "sql/tests/cp-tt-admin-record-management-disposable-setup.sql",
      "sql/tests/cp-tt-admin-record-management-disposable-acceptance.sql",
      ".github/workflows/apsyntra-tt-gps01.yml"
    ],
    "extra": [
      "sql/tests/cp-board-collab01-disposable-setup.sql",
      "scripts/verify-migration-source-manifest.mjs",
      "supabase/migration-source-manifest.json"
    ],
    "schedule": null
  },
  "cp-tt-allowlisted-foreground-gps.yml": {
    "retained": [
      "supabase/migrations/20261228011800_cp_tt_allowlisted_foreground_gps_clockout.sql",
      "supabase/tests/cp-tt-allowlisted-foreground-gps-acceptance.sql",
      "supabase/tests/cp-tt-allowlisted-foreground-gps-assertions.sql",
      "scripts/test-cp-tt-allowlisted-foreground-gps.mjs",
      "frontend/time-tracker-ui.js",
      "frontend/apps/TimeTracker/time-tracker-auto-clockout.js",
      "frontend/apps/TimeTracker/time-tracker-auto-clockout-execution.js",
      "frontend/tests/time-tracker-clockout-confirm.test.mjs",
      "frontend/tests/time-tracker-deferred-auto-clockout.test.mjs",
      ".github/workflows/cp-tt-allowlisted-foreground-gps.yml"
    ],
    "extra": [],
    "schedule": null
  },
  "cp-tt-log-location-01a.yml": {
    "retained": [
      "frontend/time-tracker-native.js",
      "frontend/tests/time-tracker-gps.test.mjs",
      "sql/tests/cp-tt-gps04-disposable-acceptance.sql",
      "supabase/migrations/20261127170000_cp_tt_log_location_01a_hr_admin_gps_read.sql",
      "docs/CP-TT-LOG-LOCATION-01A.md",
      ".github/workflows/cp-tt-log-location-01a.yml"
    ],
    "extra": [
      "sql/tests/cp-board-collab01-disposable-setup.sql",
      "sql/tests/cp-tt-gps01-disposable-setup.sql",
      "sql/cp-tt-gps04-fix-privileged-snapshot-cte.sql"
    ],
    "schedule": null
  },
  "cp-urm-scoped02c-charter.yml": {
    "retained": [
      "frontend/user-role-management.js",
      "frontend/user-role-batch.js",
      "frontend/tests/user-role-charter-scoped.test.mjs",
      "supabase/migrations/20261118063000_cp_urm_scoped02c_charter_timetracker.sql",
      "sql/tests/cp-urm-scoped02c-*.sql",
      ".github/workflows/cp-urm-scoped02c-charter.yml"
    ],
    "extra": [
      "sql/tests/cp-urm-scoped02b-*.sql",
      "supabase/migrations/20261118062000_cp_urm_scoped02b_six_modules.sql",
      "supabase/migration-source-manifest.json",
      "scripts/verify-migration-source-manifest.mjs"
    ],
    "schedule": "17 1 * * 0"
  },
  "cp-urm-scoped02-frt.yml": {
    "retained": [
      "frontend/user-role-management.js",
      "frontend/user-role-batch.js",
      "frontend/tests/user-role-frt-scoped.test.mjs",
      "supabase/migrations/20261118052000_cp_urm_scoped02a_frt_roles.sql",
      "sql/tests/cp-urm-scoped02-frt-*.sql",
      ".github/workflows/cp-urm-scoped02-frt.yml"
    ],
    "extra": [
      "supabase/migration-source-manifest.json",
      "scripts/verify-migration-source-manifest.mjs"
    ],
    "schedule": "37 1 * * 0"
  },
  "cp-urm-scoped02b-six.yml": {
    "retained": [
      "frontend/user-role-management.js",
      "frontend/user-role-batch.js",
      "frontend/tests/user-role-scoped-six.test.mjs",
      "supabase/migrations/20261118062000_cp_urm_scoped02b_six_modules.sql",
      "sql/tests/cp-urm-scoped02b-*.sql",
      ".github/workflows/cp-urm-scoped02b-six.yml"
    ],
    "extra": [
      "supabase/migration-source-manifest.json",
      "scripts/verify-migration-source-manifest.mjs"
    ],
    "schedule": "57 1 * * 0"
  },
  "cp-urm-effective01a-disposable.yml": {
    "retained": [
      "frontend/user-role-batch.js",
      "frontend/tests/user-role-batch.test.mjs",
      "frontend/tests/role-effective-source-parity.test.mjs",
      "supabase/migrations/20261118020130_cp_urm_effective_access_source_parity_20261118.sql",
      "scripts/cp-urm-effective01a-disposable.sh",
      "sql/tests/cp-urm-effective01a-disposable-*.sql",
      ".github/workflows/cp-urm-effective01a-disposable.yml"
    ],
    "extra": [
      "supabase/migration-source-manifest.json",
      "scripts/verify-migration-source-manifest.mjs",
      "supabase/migrations/20261118032000_cp_urm_tooltrace_workspace_role_sync.sql",
      "sql/tests/cp-urm-tooltrace-disposable-acceptance.sql"
    ],
    "schedule": "17 2 * * 0"
  },
  "cp-ms-register-requestor-create.yml": {
    "retained": [
      "frontend/material-sourcing-*.js",
      "frontend/apps/MaterialSourcing/**",
      "frontend/tests/material-sourcing-*.test.mjs",
      "sql/tests/cp-ms-register-requestor-*.sql",
      "supabase/migration-candidates/material-register-requestor-create.sql",
      "supabase/migrations/*_cp_ms_register_requestor_create.sql",
      ".github/workflows/cp-ms-register-requestor-create.yml"
    ],
    "extra": [],
    "schedule": "37 2 * * 0"
  },
  "cp-tl-rh08-approved-supersession.yml": {
    "retained": [
      ".github/workflows/cp-tl-rh08-approved-supersession.yml",
      "supabase/migrations/*tradelink_approved_revision_flow.sql",
      "sql/tests/cp-tl-rh08-*.sql",
      "frontend/tradelink-domain-client.js",
      "frontend/tradelink-draft-workspace.js",
      "frontend/tests/tradelink-approved-supersession.test.mjs"
    ],
    "extra": [
      "frontend/tests/tradelink-revision-history.test.mjs",
      "sql/tests/cp-tl03-disposable-setup.sql",
      "sql/cp-tl03-staged-domain.sql",
      "sql/tests/cp-tl-revision-history-fixture.sql",
      "supabase/migrations/*tradelink*"
    ],
    "schedule": "57 2 * * 0"
  },
  "cp-ms-crm-04a.yml": {
    "retained": [
      "supabase/migrations/20261127113859_cp_ms_crm_04a4_atomic_crud_recovery.sql",
      "sql/mrh-atomic-material-edit-CANDIDATE-NOT-APPLIED.sql",
      "sql/mrh-material-create-receipt-CANDIDATE-NOT-APPLIED.sql",
      "sql/mrh-atomic-crud-ROLLBACK-CANDIDATE.sql",
      "sql/tests/mrh-material-create-receipt-disposable.sql",
      "scripts/cp-ms-crm-04a3-receipt-concurrency.sh",
      "frontend/tests/material-sourcing-add-discoverability.test.mjs",
      "sql/tests/mrh-atomic-edit-disposable.sql",
      "sql/tests/mrh-atomic-edit-representative.sql",
      "sql/tests/mrh-atomic-edit-live-dependencies.sql",
      "scripts/cp-ms-crm-04a2-concurrency.sh",
      "frontend/material-sourcing-public-edit.js",
      "frontend/material-sourcing-atomic-create.js",
      "frontend/tests/material-sourcing-public-edit.test.mjs",
      "frontend/tests/material-sourcing-atomic-create.test.mjs",
      "frontend/material-sourcing-add-material.js",
      "frontend/tests/material-sourcing-add-material.test.mjs",
      ".github/workflows/cp-ms-crm-04a.yml"
    ],
    "extra": [
      "sql/mrh-atomic-material-create-PRODUCTION-ACTIVATED-20261111.sql",
      "supabase/migration-source-manifest.json",
      "scripts/verify-migration-source-manifest.mjs"
    ],
    "schedule": null
  },
  "cp-tb-independent-native-02b.yml": {
    "retained": [
      "supabase/migration-candidates/cp_tb_independent_native_02_thread_and_media.sql",
      "scripts/tests/talkbox-native-02b-pg.test.mjs",
      "frontend/talkbox-*",
      "frontend/tests/talkbox-native-02-backend.test.mjs",
      "frontend/tests/board-cache-channel.test.mjs",
      "frontend/data.js",
      ".github/workflows/cp-tb-independent-native-02b.yml"
    ],
    "extra": [
      "frontend/tests/talkbox-native-02.test.mjs",
      "supabase/migrations/*_toolbox_issues_*.sql"
    ],
    "schedule": null
  },
  "cp-tb-independent-native-02c.yml": {
    "retained": [
      "supabase/migration-candidates/cp_tb_independent_native_02c_server_timer.sql",
      "scripts/tests/talkbox-native-02c-pg.test.mjs",
      "frontend/talkbox-native.js",
      "frontend/data.js",
      "frontend/tests/talkbox-native-02c.test.mjs",
      "frontend/tests/talkbox-native-02-backend.test.mjs",
      "frontend/tests/board-cache-channel.test.mjs",
      ".github/workflows/cp-tb-independent-native-02c.yml"
    ],
    "extra": [
      "supabase/migration-candidates/cp_tb_independent_native_02_thread_and_media.sql",
      "scripts/tests/talkbox-native-02b-pg.test.mjs",
      "frontend/tests/talkbox-native-02.test.mjs",
      "supabase/migrations/*_toolbox_issues_*.sql"
    ],
    "schedule": null
  },
  "cp-ms-crm-11a2.yml": {
    "retained": [
      "frontend/apps/MaterialSourcing/**",
      "frontend/material-sourcing-add-material.js",
      "frontend/tests/material-sourcing-*.test.mjs",
      "scripts/cp-ms-crm-03-browser.mjs",
      ".github/workflows/cp-ms-crm-11a2.yml"
    ],
    "extra": [
      "frontend/tests/mrh-approved-board-viewer-commercial-read.test.mjs"
    ],
    "schedule": null
  },
  "cp-ms-crm-11a3.yml": {
    "retained": [
      "frontend/data.js",
      "frontend/apps/MaterialSourcing/**",
      "frontend/tests/material-sourcing-*.test.mjs",
      "frontend/tests/board-cache-channel.test.mjs",
      "sql/tests/cp-ms-crm-11a3-*.sql",
      "supabase/migrations/20261005003141_material_request_hub_workspace_integration.sql",
      "supabase/migrations/20261005004113_material_request_hub_list_pagination_fix.sql",
      "supabase/migrations/20261005004728_material_request_hub_capability_alignment_fix.sql",
      ".github/workflows/cp-ms-crm-11a3.yml"
    ],
    "extra": [],
    "schedule": null
  },
  "cp-ms-crm-10b.yml": {
    "retained": [
      "frontend/apps/MaterialSourcing/pricing-panel.js",
      "frontend/apps/MaterialSourcing/operational-pricing-panel.js",
      "frontend/apps/MaterialSourcing/pricing-projection.js",
      "frontend/tests/material-sourcing-pricing-panel.test.mjs",
      "frontend/tests/material-sourcing-board-pricing.test.mjs",
      "sql/mrh-pricing-v1-CANDIDATE-NOT-APPLIED.sql",
      "sql/mrh-pricing-persistence-CANDIDATE-NOT-APPLIED.sql",
      "sql/tests/mrh-pricing-v1-disposable.sql",
      "sql/tests/mrh-pricing-persistence-disposable.sql",
      "sql/tests/mrh-fx-snapshots-disposable.sql",
      "sql/tests/mrh-pricing-interface-disposable.sql",
      "sql/tests/mrh-pricing-board-projection-disposable.sql",
      "sql/tests/mrh-pricing-live-preview-disposable.sql",
      "sql/mrh-forex-board-CANDIDATE-NOT-APPLIED.sql",
      "sql/tests/mrh-forex-board-pricing-disposable.sql",
      "sql/tests/mrh-quote-pricing-disposable.sql",
      "supabase/migrations/20261129110000_cp_ms_crm_10b_legacy_formula_parity.sql",
      "supabase/migrations/20261129131650_cp_ms_crm_10c_live_pricing_projection.sql",
      ".github/workflows/cp-ms-crm-10c.yml",
      "docs/CP-MS-CRM-10C-LIVE-PRICING-PROJECTION.md",
      "docs/CP-MS-CRM-10B-LEGACY-FORMULA-PARITY.md",
      ".github/workflows/cp-ms-crm-10b.yml"
    ],
    "extra": [
      "sql/mrh-fx-snapshots-CANDIDATE-NOT-APPLIED.sql",
      "sql/mrh-pricing-interface-CANDIDATE-NOT-APPLIED.sql",
      "sql/mrh-pricing-board-projection-CANDIDATE-NOT-APPLIED.sql",
      "sql/mrh-atomic-material-edit-CANDIDATE-NOT-APPLIED.sql",
      "supabase/migration-source-manifest.json",
      "scripts/verify-migration-source-manifest.mjs"
    ],
    "schedule": null
  },
  "cp-ms-crm-10c.yml": {
    "retained": [
      "frontend/apps/MaterialSourcing/pricing-projection.js",
      "frontend/tests/material-sourcing-board-pricing.test.mjs",
      "sql/mrh-atomic-material-edit-CANDIDATE-NOT-APPLIED.sql",
      "sql/mrh-pricing-v1-CANDIDATE-NOT-APPLIED.sql",
      "sql/mrh-fx-snapshots-CANDIDATE-NOT-APPLIED.sql",
      "sql/mrh-pricing-persistence-CANDIDATE-NOT-APPLIED.sql",
      "sql/mrh-pricing-interface-CANDIDATE-NOT-APPLIED.sql",
      "sql/mrh-pricing-board-projection-CANDIDATE-NOT-APPLIED.sql",
      "sql/mrh-forex-board-CANDIDATE-NOT-APPLIED.sql",
      "sql/tests/mrh-fx-snapshots-disposable.sql",
      "sql/tests/mrh-pricing-persistence-disposable.sql",
      "sql/tests/mrh-pricing-interface-disposable.sql",
      "sql/tests/mrh-pricing-board-projection-disposable.sql",
      "sql/tests/mrh-pricing-live-preview-disposable.sql",
      "supabase/migrations/20261129131650_cp_ms_crm_10c_live_pricing_projection.sql",
      "supabase/migration-source-manifest.json",
      "scripts/verify-migration-source-manifest.mjs",
      "docs/CP-MS-CRM-10C-LIVE-PRICING-PROJECTION.md",
      ".github/workflows/cp-ms-crm-10c.yml"
    ],
    "extra": [
      "supabase/migrations/20261129110000_cp_ms_crm_10b_legacy_formula_parity.sql"
    ],
    "schedule": null
  }
};
const retainedSharedChecks = [
  "apsyntra-frontend.yml",
  "cp-crm-app-access-03b.yml",
  "cp-urm04-crm-admin-parity.yml",
  "cp-role-native-app-access-02.yml",
  "cp-ws02d-b3-local-gotrue.yml",
  "cp-ms-native-signed-cutover.yml",
  "mrh-atomic-create-security.yml",
  "cp-tt-admin-manual-attendance-hybrid.yml",
  "priority5f-module-entry.yml",
  "board-cache-two-tab-browser.yml",
  "fueltrack-dashboard-ui.yml",
  "cp-frt-native-01.yml",
  "cp-oi-ui-01.yml",
  "cp-tt-fm1-app-02.yml",
  "cp-tl03d-reference-ui.yml"
];

test('shared validation always runs on PRs and its gate fails closed', () => {
  const source = workflow('shared-frontend-validation.yml');
  const pr = pullRequest(source);
  assert.equal(pr.trim(), 'pull_request:');
  assert.match(source, /run: npm run check/);
  assert.match(source, /run: node scripts\/build-priority5-styles\.mjs --check/);
  assert.match(source, /run: npm test/);
  assert.match(source, /run: npm run build/);
  const gate = source.slice(source.indexOf('  core-merge-gate:'));
  assert.match(gate, /if: \$\{\{ always\(\) \}\}/);
  assert.match(gate, /needs: \[shared-syntax, frontend-regression, production-build\]/);
  for (const result of ['SYNTAX', 'REGRESSION', 'BUILD']) {
    assert.match(gate, new RegExp('test "\\$' + result + '" = success'));
  }
});

test('scoped PR workflows exclude the shared-only top tabs fixture but retain their original domain triggers', () => {
  for (const [name, policy] of Object.entries(scoped)) {
    const source = workflow(name);
    const paths = filters(source);
    assert.ok(paths.length, name + ': PR filter missing');
    for (const file of topTabsChange) {
      assert.ok(!paths.some(glob => matches(glob, file)), name + ': unexpected trigger: ' + file);
    }
    for (const required of [...policy.retained, ...policy.extra]) {
      assert.ok(paths.includes(required), name + ': lost trigger: ' + required);
    }
    assert.ok(paths.includes('.github/workflows/' + name), name + ': must test workflow edits');
    if (policy.schedule) {
      assert.ok(source.includes("cron: '" + policy.schedule + "'"), name + ': missing periodic replay');
      assert.match(source, /^  workflow_dispatch:/m, name);
    }
  }
});

test('critical shared app, signed-session, real browser and combined migration checks still match top-tabs edits', () => {
  for (const name of retainedSharedChecks) {
    const source = workflow(name);
    assert.ok(pullRequest(source), name + ': no pull request trigger');
    const paths = filters(source);
    assert.ok(!paths.length || topTabsChange.some(file => paths.some(glob => matches(glob, file))), name);
  }
  assert.match(workflow('cp-tt-admin-manual-attendance-hybrid.yml'), /git merge --no-commit --no-ff/);
  assert.match(workflow('cp-tt-admin-manual-attendance-hybrid.yml'), /npm test/);
});

test('only duplicate complete suites delegate to the core PR regression; non-PR runs remain intact', () => {
  const exact = {
  "cp-ms-crm-11a2.yml": "Run full frontend regression",
  "cp-ws02d-b3-negative-signed-acceptance.yml": "Full frontend regression after additive Security view integration",
  "cp-ms-crm-03-native.yml": "Full existing CRM frontend regression",
  "cp-ws02d-b3-genuine-signed-https-ui.yml": "Run complete frontend regression after preserving signed logout contracts",
  "fueltrack-dashboard-ui.yml": "Run signed dashboard renderer and workflow regressions",
  "cp-frt-wf05a-archive.yml": "Run complete frontend regression suite",
  "cp-frt-native-01.yml": "Run complete frontend regression suite",
  "cp-tt-fm1-app-02.yml": "Run complete frontend regression suite",
  "cp-ws01c-b3-controlled-create-ui.yml": "Full regression suite",
  "cp-tb-independent-native-01.yml": "All frontend regression tests"
};
  for (const [name, step] of Object.entries(exact)) {
    const source = workflow(name);
    const marker = '      - name: ' + step + '\n';
    const start = source.indexOf(marker);
    assert.ok(start >= 0, name);
    assert.match(source.slice(start, source.indexOf('\n      - ', start + marker.length) < 0 ? undefined : source.indexOf('\n      - ', start + marker.length)), /if: github\.event_name != 'pull_request'/);
  }
  for (const name of [
  "cp-tb-independent-native-02.yml",
  "cp-tb-independent-native-02b.yml",
  "cp-tb-independent-native-02c.yml",
  "cp-ms-crm-11a3.yml",
  "pdl-aps-native-01.yml"
]) {
    const source = workflow(name);
    assert.ok(source.includes('if [ "$GITHUB_EVENT_NAME" != "pull_request" ]; then\n            npm test\n          fi'), name);
    assert.match(source, /npm run build/);
  }
  const tradeLink = workflow('cp-tl03d-reference-ui.yml');
  assert.ok(tradeLink.includes('if [ "$GITHUB_EVENT_NAME" = "pull_request" ]; then\n            npm run pretest\n          else\n            npm test\n          fi'));
});
