import { runR142SignedBrowser, localizeR142Policy, verifyUpdateIdentityContract, verifyReadbackContract, verifyDenialContract } from './r143d1b-signed-browser.mjs';

import { appendFileSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { describeDumpDifference } from './project-leads-replay-diagnostics.mjs';
import { isCatalogFixtureOrderValid } from './m45-replay-catalog-order.mjs';
import {legacyInventoryPorts,validateReplayPorts,allocateReplayPorts} from './disposable-replay-ports.mjs';

const cliVersion = '2.121.0';
const baselineVersion = '20260916100000';
const defaultPrivilegesFixtureVersion = '20260916095959';
const preconditionFixtureVersion = '20261010020914';
const fixtureVersion = '20261010020915';
const frtFixtureVersion = '20261030085702';
const frtAclFixtureVersion = '20261031123240';
const boardConfigFixtureVersion = '20261103024033';
const ot01FixtureVersion = '20261103040950';
const gps03FixtureVersion = '20261103040951';
const live01FixtureVersion = '20261103040952';
const boardFixtureVersion = '20261103040911';
const historicalAuthFixtureVersion = '20261108031746';
const boardTimestampFixtureVersion = '20261108065353';
const mrhBoardFixtureVersion = '20261110062756';
const dbCpu12FixtureVersion = '20261114151933';
const nativeBoardFixtureVersion = '20261119024302';
const tl03SharedHelperResetVersion = '20261126092959';
const toolTraceabilityPersonnelPre03aVersion = '20261130040757';
const frtMembershipCatalogDeltaVersion = '20261203100001';
const productionRoutineCatalogFixtureVersion = '20261203100002';
// Inventory uses an explicitly separate disposable stack. Historical callers
// retain the original project ID and configuration.
const inventoryReplay = process.env.CP_INV_CRM_02A1_REPLAY === '1';
const inventoryPorts=inventoryReplay?validateReplayPorts(process.env.CP_INV_CRM_REPLAY_PORTS?JSON.parse(process.env.CP_INV_CRM_REPLAY_PORTS):legacyInventoryPorts):null;
const projectLeadsReplay=process.env.CP_PL_PDE_NATIVE_REPLAY==='1';
const scopedPorts=inventoryReplay?inventoryPorts:projectLeadsReplay?await allocateReplayPorts():null;
const projectId = inventoryReplay ? 'cp-inv-crm-02a1-replay' : 'cp-tt-crm-02a8-replay';
const root = process.cwd();
const migrationsDir = join(root, 'supabase', 'migrations');
const baselinePath = join(root, 'supabase', 'baselines', 'stage-g-m45-pre-m46-bootstrap.sql');
const defaultPrivilegesFixturePath = join(root, 'supabase', 'tests', 'm45-replay', 'fixtures', defaultPrivilegesFixtureVersion + '_cp_tt_replay_public_default_acl_alignment.sql');
const baselineManifestPath = join(root, 'supabase', 'baselines', 'stage-g-m45-pre-m46-manifest.json');
// This opt-in mode certifies the exact applied baseline before the cumulative
// candidate. The historical replay mode remains unchanged.
const cumulativeReplay = process.env.CP_TT_OT_CUMULATIVE_REPLAY === '1';
const cumulativeContextPath = join(root, 'supabase', 'baselines', 'cp-tt-ot-01d4-production-baseline-20261205.json');
const ledgerPath = cumulativeReplay ? cumulativeContextPath : join(root, 'supabase', 'baselines', 'production-migration-ledger-20261202.json');
const migrationSourceManifestPath = join(root, 'supabase', 'migration-source-manifest.json');
const fingerprintPath = cumulativeReplay ? cumulativeContextPath : join(root, 'supabase', 'baselines', 'production-schema-fingerprint-20261202.json');
const objectIdentityPath = cumulativeReplay ? cumulativeContextPath : join(root, 'supabase', 'baselines', 'production-schema-object-identities-20261202.json');
const fingerprintSqlPath = join(root, 'supabase', 'tests', 'm45-replay', 'schema-fingerprint.sql');
const objectIdentitySqlPath = join(root, 'supabase', 'tests', 'm45-replay', 'schema-object-identities.sql');
const objectInventorySqlPath = join(root, 'supabase', 'tests', 'm45-replay', 'schema-object-inventory.sql');
const preconditionFixturePath = join(root, 'supabase', 'tests', 'm45-replay', 'fixtures', preconditionFixtureVersion + '_cp_tt_replay_m45_precondition_alignment.sql');
const fixturePath = join(root, 'supabase', 'tests', 'm45-replay', 'fixtures', fixtureVersion + '_cp_tt_replay_named_bootstrap_accounts.sql');
const frtFixturePath = join(root, 'supabase', 'tests', 'm45-replay', 'fixtures', frtFixtureVersion + '_cp_tt_replay_frt_qa_cleanup_fixture.sql');
const frtAclFixturePath = join(root, 'supabase', 'tests', 'm45-replay', 'fixtures', frtAclFixtureVersion + '_cp_tt_replay_frt_acl_precondition.sql');
const boardConfigFixturePath = join(root, 'supabase', 'tests', 'm45-replay', 'fixtures', boardConfigFixtureVersion + '_cp_tt_replay_board_config_legacy_functions.sql');
const ot01FixturePath = join(root, 'supabase', 'tests', 'm45-replay', 'fixtures', ot01FixtureVersion + '_cp_tt_replay_ot01_bootstrap.sql');
const gps03FixturePath = join(root, 'supabase', 'tests', 'm45-replay', 'fixtures', gps03FixtureVersion + '_cp_tt_replay_gps03_read_path_redaction.sql');
const live01FixturePath = join(root, 'supabase', 'tests', 'm45-replay', 'fixtures', live01FixtureVersion + '_cp_tt_replay_live01_atomic_attendance.sql');
const boardFixturePath = join(root, 'supabase', 'tests', 'm45-replay', 'fixtures', boardFixtureVersion + '_cp_tt_replay_canonical_tradelink_board.sql');
const historicalAuthFixturePath = join(root, 'supabase', 'tests', 'm45-replay', 'fixtures', historicalAuthFixtureVersion + '_cp_tt_replay_ws02b_historical_auth_baseline.sql');
const boardTimestampFixturePath = join(root, 'supabase', 'tests', 'm45-replay', 'fixtures', boardTimestampFixtureVersion + '_cp_tt_replay_tl03_board_timestamp_baseline.sql');
const mrhBoardFixturePath = join(root, 'supabase', 'tests', 'm45-replay', 'fixtures', mrhBoardFixtureVersion + '_cp_tt_replay_mrh_original_board_shell.sql');
const dbCpu12FixturePath = join(root, 'supabase', 'tests', 'm45-replay', 'fixtures', dbCpu12FixtureVersion + '_cp_tt_replay_db_cpu_12_policy_baseline.sql');
const nativeBoardFixturePath = join(root, 'supabase', 'tests', 'm45-replay', 'fixtures', nativeBoardFixtureVersion + '_cp_tt_replay_native_application_board_shells.sql');
const tl03SharedHelperResetPath = join(root, 'supabase', 'tests', 'm45-replay', 'fixtures', tl03SharedHelperResetVersion + '_cp_tt_replay_tl03_shared_helper_reset.sql');
const toolTraceabilityPersonnelPre03aPath = join(root, 'supabase', 'tests', 'm45-replay', 'fixtures', toolTraceabilityPersonnelPre03aVersion + '_cp_tt_replay_tool_traceability_personnel_pre03a.sql');
const frtMembershipCatalogDeltaPath = join(root, 'supabase', 'tests', 'm45-replay', 'fixtures', frtMembershipCatalogDeltaVersion + '_cp_tt_replay_frt_membership_catalog_delta.sql');
const productionRoutineCatalogFixturePath = join(root, 'supabase', 'tests', 'm45-replay', 'fixtures', productionRoutineCatalogFixtureVersion + '_cp_tt_replay_production_routine_catalog_delta.sql');
const lrmLifecycleFixturePath = join(root, 'supabase', 'tests', 'm45-replay', 'fixtures', 'cp_tt_lrm_lifecycle_disposable_acceptance.sql');
const lrmLifecycleAcceptance = process.env.CP_TT_LRM_LIFECYCLE_ACCEPTANCE === '1';
const lrmBootstrapMigrationPath = join(migrationsDir, '20261211105626_cp_bootstrap_admin_protection_and_hr_lrm_control.sql');
const lrmHrFilingMigrationPath = join(migrationsDir, '20261211111644_cp_tt_lrm_hr_only_filing_on_behalf.sql');
const lrmAdminReadMigrationPath = join(migrationsDir, '20261211112609_cp_tt_lrm_admin_read_visibility.sql');
const lrmHrRpcMigrationPath = join(migrationsDir, '20261211114230_cp_tt_lrm_hr_only_rpc.sql');
const artifactPath = join(root, 'artifacts', 'cp-tt-crm-02a8-replay-result.json');
const keepStack = process.env.CP_TT_CRM_02A8_KEEP_STACK === '1';

function fail(message) {
  throw new Error(message);
}

function run(command, args, label, options = {}) {
  console.log('\n================ ' + label + ' ================');
  // Windows .cmd launchers cannot be invoked reliably with shell:false.
  // Invoke npm's JavaScript npx entry point using the current Node runtime instead.
  let executable = command;
  let executableArgs = args;
  if (process.platform === 'win32' && command === 'npx') {
    const npxCli = process.env.R142_NPX_CLI_JS;
    if (!npxCli || !existsSync(npxCli)) fail('Set R142_NPX_CLI_JS to the existing npm/bin/npx-cli.js file.');
    executable = process.execPath;
    executableArgs = [npxCli, ...args];
  }
  const result = spawnSync(executable, executableArgs, {
    cwd: options.cwd || root,
    encoding: 'utf8',
    shell: false,
    stdio: options.stdio || 'inherit',
    input: options.input,
    maxBuffer: options.maxBuffer || 64 * 1024 * 1024,
  });
  if (result.error) {
    if (result.error.code === 'ENOENT') fail(command + ' is required for CP-TT-CRM-02A.8.');
    throw result.error;
  }
  if (result.status !== 0) {
    const detail = [result.stdout, result.stderr].filter(Boolean).join('\n');
    fail(label + ' failed with exit code ' + (result.status ?? 'unknown') + '\n' + detail);
  }
  return result;
}

function cli(workdir, args, label) {
  return run('npx', ['--yes', 'supabase@' + cliVersion, '--workdir', workdir, ...args], label);
}

function stableJson(value) {
  if (Array.isArray(value)) return value.map(stableJson);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, stableJson(value[key])]));
  }
  return value;
}

function sha256(value) {
  return createHash('sha256').update(value).digest('hex');
}

function buildLrmLifecycleOverlay() {
  const bootstrapBytes = readFileSync(lrmBootstrapMigrationPath);
  const bootstrapSql = bootstrapBytes.toString('utf8');
  const startMarker = 'CREATE OR REPLACE FUNCTION private.tt_lrm_is_hr(p_workspace uuid, p_user uuid)';
  const endMarker = 'REVOKE ALL ON FUNCTION private.apsyntra_bootstrap_profile_guard()';
  const start = bootstrapSql.indexOf(startMarker);
  const end = bootstrapSql.indexOf(endMarker);

  if (start < 0 || end <= start || bootstrapSql.indexOf(startMarker, start + startMarker.length) >= 0)
    fail('Could not isolate the LRM-only helper and trigger section from the production Bootstrap migration.');

  const lrmFunctions = bootstrapSql.slice(start, end).trimEnd();
  const lrmRevokes = bootstrapSql.split(/\r?\n/)
    .filter((line) => line.startsWith('REVOKE ALL ON FUNCTION private.tt_lrm_'));

  if (lrmRevokes.length !== 4)
    fail('Expected exactly four existing private Leave Manager helper revokes.');

  for (const marker of [
    'CREATE OR REPLACE FUNCTION private.tt_lrm_is_hr',
    'CREATE OR REPLACE FUNCTION private.tt_lrm_request_hr_guard',
    'CREATE OR REPLACE FUNCTION private.tt_lrm_balance_hr_guard',
    'CREATE OR REPLACE FUNCTION private.tt_lrm_ledger_hr_insert_guard',
    'CREATE OR REPLACE FUNCTION private.tt_lrm_notify_reviewers',
    'CREATE OR REPLACE FUNCTION public.timetracker_lrm_snapshot',
  ]) {
    if (!lrmFunctions.includes(marker))
      fail('The production Bootstrap migration no longer contains the expected LRM contract: ' + marker);
  }

  const migrationSources = [
    { version: '20261211111644', path: lrmHrFilingMigrationPath },
    { version: '20261211112609', path: lrmAdminReadMigrationPath },
    { version: '20261211114230', path: lrmHrRpcMigrationPath },
  ];
  const chunks = [
    Buffer.from('-- LRM-only section extracted from production migration 20261211105626; unrelated Bootstrap Admin guards are intentionally excluded from this disposable replay.\n', 'utf8'),
    Buffer.from(lrmFunctions + '\n' + lrmRevokes.join('\n') + '\n', 'utf8'),
  ];
  const sourceMigrations = [{
    version: '20261211105626',
    file: 'supabase/migrations/20261211105626_cp_bootstrap_admin_protection_and_hr_lrm_control.sql',
    sha256: sha256(bootstrapBytes),
    bytes: bootstrapBytes.length,
    applied_scope: 'LRM helper, trigger, reviewer-notification and initial snapshot definitions only',
  }];

  for (const migration of migrationSources) {
    const bytes = readFileSync(migration.path);
    chunks.push(Buffer.from('\n-- Exact production migration ' + migration.version + ', applied only to the disposable M45 replay.\n', 'utf8'));
    chunks.push(bytes);
    chunks.push(Buffer.from('\n', 'utf8'));
    sourceMigrations.push({
      version: migration.version,
      file: migration.path.replace(root + '/', ''),
      sha256: sha256(bytes),
      bytes: bytes.length,
      applied_scope: 'full migration, disposable replay only',
    });
  }

  const sql = Buffer.concat(chunks);
  return {
    sql,
    sha256: sha256(sql),
    source_migrations: sourceMigrations,
  };
}

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function validateSource() {
  const required = [baselinePath, baselineManifestPath, ledgerPath, migrationSourceManifestPath, fingerprintPath, objectIdentityPath, fingerprintSqlPath, objectIdentitySqlPath, defaultPrivilegesFixturePath, preconditionFixturePath, fixturePath, frtFixturePath, frtAclFixturePath, boardConfigFixturePath, ot01FixturePath, gps03FixturePath, live01FixturePath, boardFixturePath, historicalAuthFixturePath, boardTimestampFixturePath, mrhBoardFixturePath, dbCpu12FixturePath, nativeBoardFixturePath, tl03SharedHelperResetPath, toolTraceabilityPersonnelPre03aPath, frtMembershipCatalogDeltaPath, productionRoutineCatalogFixturePath, ...(lrmLifecycleAcceptance ? [lrmLifecycleFixturePath, lrmBootstrapMigrationPath, lrmHrFilingMigrationPath, lrmAdminReadMigrationPath, lrmHrRpcMigrationPath] : [])];
  for (const path of required) if (!existsSync(path)) fail('Missing replay input: ' + path);

  const baseline = readFileSync(baselinePath);
  const baselineHash = sha256(baseline);
  const baselineManifest = readJson(baselineManifestPath);
  const ledger = readJson(ledgerPath);
  const migrationSourceManifest = readJson(migrationSourceManifestPath);
  const production = readJson(fingerprintPath);
  const productionObjectInventory = readJson(objectIdentityPath);
  const allMigrationFiles = readdirSync(migrationsDir).filter((name) => name.endsWith('.sql')).sort();
  const appliedVersions = new Set(ledger.migrations.map(entry => entry.version));
  const migrationFiles = cumulativeReplay
    ? allMigrationFiles.filter(file => appliedVersions.has(file.split('_')[0]))
    : allMigrationFiles;
  const sourceMigrationEntries = [...(migrationSourceManifest.files || []), ...(migrationSourceManifest.forward_migrations || [])];
  const sourceMigrationByVersion = new Map();
  for (const entry of sourceMigrationEntries) {
    if (sourceMigrationByVersion.has(entry.version)) fail('Duplicate replayable migration in source manifest: ' + entry.version);
    sourceMigrationByVersion.set(entry.version, entry);
  }

  if (sourceMigrationEntries.length !== allMigrationFiles.length) fail('Migration source manifest file count differs from repository migration files.');
  const ledgerOnlyVersions = cumulativeReplay ? (ledger.ledger_only_versions || []).map(entry => entry.version).sort() : [];
  if (cumulativeReplay) {
    if (JSON.stringify(ledgerOnlyVersions) !== JSON.stringify(['20261205093000','20261205110000']))
      fail('Observed ledger-only versions require explicit reconciliation.');
    for (const observed of ledger.ledger_only_versions) {
      const registered = sourceMigrationByVersion.get(observed.version);
      if (!appliedVersions.has(observed.version) || observed.observed_statements !== 'NULL'
        || !registered || registered.name !== observed.name || registered.sha256 !== observed.source_sha256)
        fail('Ledger-only source evidence mismatch: ' + observed.version);
    }
    const fixture = ledger.observed_catalog_fixture;
    if (!fixture || fixture.file !== 'supabase/tests/m45-replay/fixtures/cp-tt-ot-01d4-observed-catalog-reconciliation.sql')
      fail('Observed catalog fixture missing.');
    const bytes = readFileSync(join(root, fixture.file));
    if (bytes.length !== fixture.bytes || sha256(bytes) !== fixture.sha256)
      fail('Observed catalog fixture checksum mismatch.');
    // A repository-only migration is not silently substituted for an applied
    // production version. Each excluded file must still match its manifest.
    if (!Array.isArray(ledger.unapplied_repository_versions)
      || !ledger.candidate || ledger.candidate.version <= ledger.latest_version
      || appliedVersions.has(ledger.candidate.version)) fail('Invalid cumulative replay context.');
    const excluded = allMigrationFiles.filter(file => !appliedVersions.has(file.split('_')[0]));
    const postBaselineAppliedOnlyVersions = (migrationSourceManifest.applied_only || [])
      .filter(entry => !appliedVersions.has(entry.version))
      .map(entry => entry.version);
    const expectedExcluded = [
      ...ledger.unapplied_repository_versions,
      ledger.candidate.version,
      ...postBaselineAppliedOnlyVersions,
    ].sort();
    if (new Set(expectedExcluded).size !== expectedExcluded.length
      || JSON.stringify(excluded.map(file => file.split('_')[0]).sort()) !== JSON.stringify(expectedExcluded))
      fail('Explicit repository-only migration set changed; refresh the production baseline.');
    for (const file of excluded) {
      const entry = sourceMigrationByVersion.get(file.split('_')[0]);
      const bytes = readFileSync(join(migrationsDir, file));
      if (!entry || entry.file !== file || entry.bytes !== bytes.length || entry.sha256 !== sha256(bytes))
        fail('Excluded migration source checksum mismatch: ' + file);
    }
    const candidateEntry = sourceMigrationByVersion.get(ledger.candidate.version);
    if (!candidateEntry || candidateEntry.file !== ledger.candidate.file
      || candidateEntry.bytes !== ledger.candidate.bytes || candidateEntry.sha256 !== ledger.candidate.sha256)
      fail('Cumulative candidate differs from the captured source manifest.');
  }
  if (baselineHash !== baselineManifest.publication.artifact_sha256) fail('M45 baseline checksum mismatch.');
  if (baseline.includes(Buffer.from('lmsenagan@watchdogautomation.com.ph'))) fail('M45 privacy redaction missing.');
  if (ledger.version_set_parity !== 'verified_exact') fail('Production ledger is not certified exact.');
  if (ledger.migrations.length !== ledger.production_migration_count) fail('Ledger version list count mismatch.');

  const actualVersions = [];
  const sourceHash = createHash('sha256');
  for (const fileName of migrationFiles) {
    const parts = fileName.split('_');
    const version = parts[0];
    const migrationName = parts.slice(1).join('_').replace(/\.sql$/, '');
    if (version.length !== 14 || !/^[0-9]+$/.test(version)) fail('Invalid migration filename: ' + fileName);
    const contents = readFileSync(join(migrationsDir, fileName));
    if (contents.length === 0) fail('Empty migration: ' + fileName);
    const sourceEntry = sourceMigrationByVersion.get(version);
    if (!sourceEntry || sourceEntry.file !== fileName || sourceEntry.name !== migrationName) fail('Migration source manifest mismatch: ' + fileName);
    if (sourceEntry.bytes !== contents.length || sourceEntry.sha256 !== sha256(contents)) fail('Migration source manifest checksum mismatch: ' + fileName);
    actualVersions.push(version);
    sourceHash.update(version + ':' + sha256(contents) + '\n');
    const registered = ledger.migrations.find((entry) => entry.version === version);
    if (!registered || registered.name !== migrationName) fail('Production ledger mismatch: ' + fileName);
  }

  for (let index = 1; index < actualVersions.length; index += 1) {
    if (actualVersions[index] === actualVersions[index - 1]) fail('Duplicate migration version: ' + actualVersions[index]);
  }

  const appliedOnlyEntries = migrationSourceManifest.applied_only || [];
  const compatibilityPairs = migrationSourceManifest.compatibility_pairs || [];
  if (compatibilityPairs.length !== appliedOnlyEntries.length) fail('Every applied-only migration archive must have one explicit replay compatibility mapping.');
  const excludedAppliedOnlyVersions = [];
  for (const appliedOnly of appliedOnlyEntries) {
    const archivePath = join(root, 'supabase', 'applied-only', appliedOnly.file);
    if (!existsSync(archivePath)) fail('Missing applied-only migration archive: ' + appliedOnly.file);
    const archiveContents = readFileSync(archivePath);
    const archiveHash = sha256(archiveContents);
    if (archiveContents.length !== appliedOnly.bytes || archiveHash !== appliedOnly.sha256) fail('Applied-only migration archive checksum mismatch: ' + appliedOnly.version);

    const pair = compatibilityPairs.find((entry) => entry.version === appliedOnly.version);
    if (!pair || pair.name !== appliedOnly.name || pair.applied_only_file !== appliedOnly.file
        || pair.applied_only_sha256 !== appliedOnly.sha256) {
      fail('Applied-only migration compatibility mapping mismatch: ' + appliedOnly.version);
    }
    if (!pair.replayable_file || pair.replayable_file.includes('/')) fail('Invalid replayable migration path in compatibility mapping: ' + appliedOnly.version);
    const replayableVersion = pair.replayable_file.split('_')[0];
    const replayablePath = join(migrationsDir, pair.replayable_file);
    if (!existsSync(replayablePath)) fail('Missing canonical replayable migration for applied-only archive: ' + appliedOnly.version);
    const replayableContents = readFileSync(replayablePath);
    const replayableHash = sha256(replayableContents);
    const replayableEntry = sourceMigrationByVersion.get(replayableVersion);
    if (!replayableEntry || replayableEntry.file !== pair.replayable_file
        || replayableEntry.sha256 !== pair.replayable_sha256 || replayableHash !== pair.replayable_sha256) {
      fail('Canonical replayable migration checksum mismatch: ' + pair.replayable_file);
    }

    const ledgerEntry = ledger.migrations.find((entry) => entry.version === appliedOnly.version);
    if (!appliedVersions.has(appliedOnly.version)) {
      if (!cumulativeReplay
          || appliedOnly.version <= ledger.latest_version
          || replayableVersion !== appliedOnly.version
          || actualVersions.includes(appliedOnly.version)) {
        fail('Post-baseline applied-only migration must be explicitly excluded from historical replay: ' + appliedOnly.version);
      }
      continue;
    }
    if (!ledgerEntry || ledgerEntry.name !== appliedOnly.name || !actualVersions.includes(replayableVersion)) {
      fail('Applied-only migration is not represented in the production ledger and replay source: ' + appliedOnly.version);
    }
    if (actualVersions.includes(appliedOnly.version)) {
      if (replayableVersion !== appliedOnly.version) fail('Applied-only version collides with a different replayable migration: ' + appliedOnly.version);
    } else {
      if (replayableVersion === appliedOnly.version || archiveHash !== replayableHash) {
        fail('Unreplayed applied-only version is not an exact duplicate of its canonical migration: ' + appliedOnly.version);
      }
      excludedAppliedOnlyVersions.push(appliedOnly.version);
    }
  }

  const expectedVersions = ledger.migrations.map((entry) => entry.version).sort();
  if (new Set(expectedVersions).size !== expectedVersions.length) fail('Production migration ledger contains duplicate versions.');
  const replayExpectedVersions = expectedVersions.filter((version) => !excludedAppliedOnlyVersions.includes(version));
  if (migrationFiles.length + excludedAppliedOnlyVersions.length !== ledger.production_migration_count) {
    fail('Replayable migration count plus verified applied-only duplicates differs from the production ledger.');
  }
  if (JSON.stringify(actualVersions) !== JSON.stringify(replayExpectedVersions)) {
    fail('Production and repository migration version sets differ after applied-only reconciliation.');
  }
  if (actualVersions.includes(preconditionFixtureVersion)
      || actualVersions.includes(fixtureVersion)
      || actualVersions.includes(frtFixtureVersion)
      || actualVersions.includes(frtAclFixtureVersion)
      || actualVersions.includes(boardConfigFixtureVersion)
      || actualVersions.includes(ot01FixtureVersion)
      || actualVersions.includes(gps03FixtureVersion)
      || actualVersions.includes(live01FixtureVersion)
      || actualVersions.includes(boardFixtureVersion)
      || actualVersions.includes(historicalAuthFixtureVersion)
      || actualVersions.includes(boardTimestampFixtureVersion)
      || actualVersions.includes(defaultPrivilegesFixtureVersion)
      || actualVersions.includes(mrhBoardFixtureVersion)
      || actualVersions.includes(dbCpu12FixtureVersion)
      || actualVersions.includes(nativeBoardFixtureVersion)
      || actualVersions.includes(tl03SharedHelperResetVersion)
      || actualVersions.includes(toolTraceabilityPersonnelPre03aVersion)
      || actualVersions.includes(frtMembershipCatalogDeltaVersion)
      || actualVersions.includes(productionRoutineCatalogFixtureVersion)) {
    fail('Replay fixture version collides with a registered production migration.');
  }
  if (actualVersions[0] <= baselineVersion
      || defaultPrivilegesFixtureVersion >= baselineVersion
      || defaultPrivilegesFixtureVersion >= actualVersions[0]
      || preconditionFixtureVersion <= defaultPrivilegesFixtureVersion
      || preconditionFixtureVersion <= baselineVersion
      || fixtureVersion <= preconditionFixtureVersion
      || fixtureVersion >= '20261010020916'
      || frtFixtureVersion <= fixtureVersion
      || frtFixtureVersion >= '20261030085703'
      || frtAclFixtureVersion <= frtFixtureVersion
      || frtAclFixtureVersion >= '20261031123241'
      || boardConfigFixtureVersion <= frtAclFixtureVersion
      || boardConfigFixtureVersion >= '20261103024034'
      || ot01FixtureVersion <= boardConfigFixtureVersion
      || ot01FixtureVersion >= '20261103040951'
      || gps03FixtureVersion <= ot01FixtureVersion
      || gps03FixtureVersion >= '20261103040953'
      || live01FixtureVersion <= gps03FixtureVersion
      || live01FixtureVersion >= '20261103040953'
      || boardFixtureVersion <= boardConfigFixtureVersion
      || boardFixtureVersion >= '20261103040912'
      || ot01FixtureVersion <= boardFixtureVersion
      || historicalAuthFixtureVersion <= boardFixtureVersion
      || historicalAuthFixtureVersion >= '20261108031747'
      || boardTimestampFixtureVersion <= historicalAuthFixtureVersion
      || boardTimestampFixtureVersion >= '20261108065354'
      || mrhBoardFixtureVersion <= boardTimestampFixtureVersion
      || mrhBoardFixtureVersion >= '20261110062757'
      || dbCpu12FixtureVersion <= mrhBoardFixtureVersion
      || dbCpu12FixtureVersion >= '20261114151934'
      || nativeBoardFixtureVersion <= dbCpu12FixtureVersion
      || nativeBoardFixtureVersion >= '20261119024303'
      || tl03SharedHelperResetVersion <= '20261126082753'
      || tl03SharedHelperResetVersion >= '20261126093000'
      || toolTraceabilityPersonnelPre03aVersion <= tl03SharedHelperResetVersion
      || toolTraceabilityPersonnelPre03aVersion >= '20261130040758'
      || !isCatalogFixtureOrderValid(actualVersions, frtMembershipCatalogDeltaVersion, productionRoutineCatalogFixtureVersion)) {
    fail('Synthetic baseline/fixture versions are not correctly ordered around the dependent production migrations.');
  }
  if (production.migration_ledger.count !== ledger.production_migration_count
      || production.migration_ledger.latest !== ledger.latest_version) fail('Production fingerprint and ledger are from different states.');
  if (JSON.stringify(productionObjectInventory.schemas) !== JSON.stringify(production.fingerprint.schemas))
    fail('Production object-identity baseline uses a different application-schema scope.');
  if (cumulativeReplay) {
    if (!Number.isSafeInteger(productionObjectInventory.object_count) || productionObjectInventory.object_count < 1
      || !/^[0-9a-f]{64}$/.test(productionObjectInventory.object_sha256))
      fail('Production compact object-identity baseline is incomplete.');
  } else {
    if (!Array.isArray(productionObjectInventory.objects)
      || productionObjectInventory.object_count !== productionObjectInventory.objects.length)
      fail('Production object-identity baseline is incomplete.');
    const expectedIdentityKeys = productionObjectInventory.objects.map((item) => item.category + '/' + item.schema + '/' + item.object_name);
    if (new Set(expectedIdentityKeys).size !== expectedIdentityKeys.length)
      fail('Production object-identity baseline contains duplicate identities.');
  }

  const productionRoutineCatalogFixtureBytes = readFileSync(productionRoutineCatalogFixturePath);
  const productionRoutineCatalogFixtureRoutineCount = (productionRoutineCatalogFixtureBytes.toString('utf8').match(/CREATE OR REPLACE FUNCTION /g) || []).length;
  if (productionRoutineCatalogFixtureRoutineCount !== 27) fail('Production routine catalog fixture must contain exactly 27 routines.');

  return {
    baselineHash,
    baselineBytes: baseline.length,
    baselineLines: baseline.toString('utf8').split('\n').length,
    migrationCount: migrationFiles.length - ledgerOnlyVersions.length,
    ledgerOnlyVersions,
    observedCatalogFixture: cumulativeReplay ? ledger.observed_catalog_fixture : null,
    productionMigrationCount: ledger.production_migration_count,
    appliedOnlyArchiveCount: appliedOnlyEntries.length,
    excludedAppliedOnlyVersions,
    migrationSourceManifestHash: sha256(readFileSync(migrationSourceManifestPath)),
    migrationVersions: actualVersions,
    preconditionFixtureVersion,
    preconditionFixtureHash: sha256(readFileSync(preconditionFixturePath)),
    fixtureVersion,
    fixtureHash: sha256(readFileSync(fixturePath)),
    frtFixtureVersion,
    frtFixtureHash: sha256(readFileSync(frtFixturePath)),
    frtAclFixtureVersion,
    frtAclFixtureHash: sha256(readFileSync(frtAclFixturePath)),
    boardConfigFixtureVersion,
    boardConfigFixtureHash: sha256(readFileSync(boardConfigFixturePath)),
    ot01FixtureVersion,
    ot01FixtureHash: sha256(readFileSync(ot01FixturePath)),
    gps03FixtureVersion,
    gps03FixtureHash: sha256(readFileSync(gps03FixturePath)),
    live01FixtureVersion,
    live01FixtureHash: sha256(readFileSync(live01FixturePath)),
    boardFixtureVersion,
    boardFixtureHash: sha256(readFileSync(boardFixturePath)),
    historicalAuthFixtureVersion,
    historicalAuthFixtureHash: sha256(readFileSync(historicalAuthFixturePath)),
    historicalAuthFunctionMd5: {
      handle_new_user: '89efd34397c75bb0a823d19c2dbeed75',
      ensure_default_workspace_membership: 'a8b4fff0e5bd27acbb16e3aab3768a25',
      sync_profile_email_verification: '51a5b28aa039e72a1485726071d465fe',
    },
    defaultPrivilegesFixtureVersion,
    defaultPrivilegesFixtureHash: sha256(readFileSync(defaultPrivilegesFixturePath)),
    boardTimestampFixtureVersion,
    boardTimestampFixtureHash: sha256(readFileSync(boardTimestampFixturePath)),
    boardTimestampFunctionMd5Before: '661e491750fbc9eeb0f619d701496306',
    boardTimestampFunctionMd5After: '5cea3b91eeb7711f4247daa8f93f6ab2',
    mrhBoardFixtureVersion,
    mrhBoardFixtureHash: sha256(readFileSync(mrhBoardFixturePath)),
    dbCpu12FixtureVersion,
    dbCpu12FixtureHash: sha256(readFileSync(dbCpu12FixturePath)),
    nativeBoardFixtureVersion,
    nativeBoardFixtureHash: sha256(readFileSync(nativeBoardFixturePath)),
    tl03SharedHelperResetVersion,
    tl03SharedHelperResetHash: sha256(readFileSync(tl03SharedHelperResetPath)),
    toolTraceabilityPersonnelPre03aVersion,
    toolTraceabilityPersonnelPre03aHash: sha256(readFileSync(toolTraceabilityPersonnelPre03aPath)),
    frtMembershipCatalogDeltaVersion,
    frtMembershipCatalogDeltaHash: sha256(readFileSync(frtMembershipCatalogDeltaPath)),
    productionRoutineCatalogFixtureVersion,
    productionRoutineCatalogFixtureHash: sha256(productionRoutineCatalogFixtureBytes),
    productionRoutineCatalogFixtureRoutineCount,
    firstVersion: actualVersions[0],
    latestVersion: actualVersions[actualVersions.length - 1],
    migrationSetSha256: sourceHash.digest('hex'),
    productionFingerprint: production.fingerprint,
    productionFingerprintSha256: sha256(JSON.stringify(stableJson(production.fingerprint))),
    productionObjectInventory,
    cumulativeCandidate: cumulativeReplay ? ledger.candidate : null,
    unappliedRepositoryVersions: cumulativeReplay ? ledger.unapplied_repository_versions : [],
    objectIdentityHash: sha256(readFileSync(objectIdentityPath)),
    objectIdentitySqlHash: sha256(readFileSync(objectIdentitySqlPath)),
    objectIdentityCount: productionObjectInventory.object_count,
  };
}

function createWorkdir(source) {
  const workdir = mkdtempSync(join(tmpdir(), 'cp-tt-crm-02a8-'));
  const supabaseDir = join(workdir, 'supabase');
  const migrationDir = join(supabaseDir, 'migrations');
  mkdirSync(migrationDir, { recursive: true });
  writeFileSync(join(supabaseDir, 'config.toml'), [
    'project_id = "' + projectId + '"',
    '',
    '[db]',
    'major_version = 17',
    'port = ' + (scopedPorts ? scopedPorts.db : 55432),
    ...(scopedPorts ? ['shadow_port = '+scopedPorts.shadow] : []),
    '',
    '[db.migrations]',
    'enabled = true',
    'schema_paths = []',
    '',
    '[db.seed]',
    'enabled = false',
    'sql_paths = []',
    '',
    ...(scopedPorts ? [
      '[api]', 'port = '+scopedPorts.api, '',
      '[studio]', 'port = '+scopedPorts.studio, '',
      '[inbucket]', 'port = '+scopedPorts.inbucket, '',
      '[db.pooler]', 'port = '+scopedPorts.pooler, '',
      '[analytics]', 'port = '+scopedPorts.analytics, 'vector_port = '+scopedPorts.vector, '',
      '[edge_runtime]', 'inspector_port = '+scopedPorts.inspector, '',
    ] : []),
  ].join('\n'), 'utf8');

  copyFileSync(baselinePath, join(migrationDir, baselineVersion + '_stage_g_m45_pre_m46_bootstrap.sql'));
  copyFileSync(defaultPrivilegesFixturePath, join(migrationDir, defaultPrivilegesFixtureVersion + '_cp_tt_replay_public_default_acl_alignment.sql'));
  copyFileSync(preconditionFixturePath, join(migrationDir, preconditionFixtureVersion + '_cp_tt_replay_m45_precondition_alignment.sql'));
  copyFileSync(fixturePath, join(migrationDir, fixtureVersion + '_cp_tt_replay_named_bootstrap_accounts.sql'));
  copyFileSync(frtFixturePath, join(migrationDir, frtFixtureVersion + '_cp_tt_replay_frt_qa_cleanup_fixture.sql'));
  copyFileSync(frtAclFixturePath, join(migrationDir, frtAclFixtureVersion + '_cp_tt_replay_frt_acl_precondition.sql'));
  copyFileSync(boardConfigFixturePath, join(migrationDir, boardConfigFixtureVersion + '_cp_tt_replay_board_config_legacy_functions.sql'));
  copyFileSync(ot01FixturePath, join(migrationDir, ot01FixtureVersion + '_cp_tt_replay_ot01_bootstrap.sql'));
  copyFileSync(gps03FixturePath, join(migrationDir, gps03FixtureVersion + '_cp_tt_replay_gps03_read_path_redaction.sql'));
  copyFileSync(live01FixturePath, join(migrationDir, live01FixtureVersion + '_cp_tt_replay_live01_atomic_attendance.sql'));
  copyFileSync(boardFixturePath, join(migrationDir, boardFixtureVersion + '_cp_tt_replay_canonical_tradelink_board.sql'));
  copyFileSync(historicalAuthFixturePath, join(migrationDir, historicalAuthFixtureVersion + '_cp_tt_replay_ws02b_historical_auth_baseline.sql'));
  copyFileSync(boardTimestampFixturePath, join(migrationDir, boardTimestampFixtureVersion + '_cp_tt_replay_tl03_board_timestamp_baseline.sql'));
  copyFileSync(mrhBoardFixturePath, join(migrationDir, mrhBoardFixtureVersion + '_cp_tt_replay_mrh_original_board_shell.sql'));
  copyFileSync(dbCpu12FixturePath, join(migrationDir, dbCpu12FixtureVersion + '_cp_tt_replay_db_cpu_12_policy_baseline.sql'));
  copyFileSync(nativeBoardFixturePath, join(migrationDir, nativeBoardFixtureVersion + '_cp_tt_replay_native_application_board_shells.sql'));
  copyFileSync(tl03SharedHelperResetPath, join(migrationDir, tl03SharedHelperResetVersion + '_cp_tt_replay_tl03_shared_helper_reset.sql'));
  copyFileSync(toolTraceabilityPersonnelPre03aPath, join(migrationDir, toolTraceabilityPersonnelPre03aVersion + '_cp_tt_replay_tool_traceability_personnel_pre03a.sql'));
  copyFileSync(frtMembershipCatalogDeltaPath, join(migrationDir, frtMembershipCatalogDeltaVersion + '_cp_tt_replay_frt_membership_catalog_delta.sql'));
  copyFileSync(productionRoutineCatalogFixturePath, join(migrationDir, productionRoutineCatalogFixtureVersion + '_cp_tt_replay_production_routine_catalog_delta.sql'));
  const selectedVersions = new Set(source.migrationVersions.filter(version => !source.ledgerOnlyVersions.includes(version)));
  for (const fileName of readdirSync(migrationsDir).filter(name => name.endsWith('.sql') && selectedVersions.has(name.split('_')[0])).sort()) {
    copyFileSync(join(migrationsDir, fileName), join(migrationDir, fileName));
  }
  return workdir;
}

function readPsql(container, query, label) {
  const result = run('docker', [
    'exec', container, 'psql', '-X', '-U', 'postgres', '-d', 'postgres',
    '-v', 'ON_ERROR_STOP=1', '-Atqc', query,
  ], label, { stdio: 'pipe' });
  return result.stdout.trim();
}

function readObjectInventory(container) {
  // Hash definitions in PostgreSQL and transfer stable object identities only.
  const sql = readFileSync(objectIdentitySqlPath, 'utf8');
  const result = run('docker', [
    'exec', '-i', container, 'psql', '-X', '-U', 'postgres', '-d', 'postgres',
    '-v', 'ON_ERROR_STOP=1', '-At',
  ], 'Capture replay schema object inventory', { stdio: 'pipe', input: sql });
  return JSON.parse(result.stdout.trim()).objects;
}

function readFingerprint(container) {
  const sql = readFileSync(fingerprintSqlPath, 'utf8');
  const result = run('docker', [
    'exec', '-i', container, 'psql', '-X', '-U', 'postgres', '-d', 'postgres',
    '-v', 'ON_ERROR_STOP=1', '-At',
  ], 'Calculate replay schema fingerprint', { stdio: 'pipe', input: sql });
  return JSON.parse(result.stdout.trim());
}

function compareObjectInventories(expected, actual) {
  const expectedMap = new Map();
  const actualMap = new Map();
  const expectedDuplicates = [];
  const actualDuplicates = [];

  for (const item of expected.objects) {
    const key = item.category + '/' + item.schema + '/' + item.object_name;
    if (expectedMap.has(key)) expectedDuplicates.push(key);
    expectedMap.set(key, item.definition_md5);
  }
  for (const item of actual) {
    const key = item.category + '/' + item.schema + '/' + item.object_name;
    if (actualMap.has(key)) actualDuplicates.push(key);
    actualMap.set(key, item.definition_md5 || createHash('md5').update(item.definition).digest('hex'));
  }

  const missing = [...expectedMap.keys()].filter((key) => !actualMap.has(key)).sort();
  const extra = [...actualMap.keys()].filter((key) => !expectedMap.has(key)).sort();
  const changed = [...expectedMap.keys()]
    .filter((key) => actualMap.has(key) && expectedMap.get(key) !== actualMap.get(key))
    .sort()
    .map((key) => ({ key, production_md5: expectedMap.get(key), replay_md5: actualMap.get(key) }));

  return {
    passed: missing.length === 0 && extra.length === 0 && changed.length === 0
      && expectedDuplicates.length === 0 && actualDuplicates.length === 0
      && expected.object_count === actual.length,
    expected_count: expected.object_count,
    actual_count: actual.length,
    missing,
    extra,
    changed,
    duplicate_expected: expectedDuplicates,
    duplicate_replay: actualDuplicates,
  };
}

// Hash the same ordered JSONB identity catalog in both environments. This
// captures names and definition hashes without exporting another large list
// of production catalog objects into the public repository.
function readCompactObjectDigest(container) {
  const sql = readFileSync(objectIdentitySqlPath, 'utf8').trim().replace(/;$/, '');
  return readPsql(container,
    "select encode(sha256(convert_to(object_identities::text,'UTF8')),'hex') from (" + sql + ") as catalog",
    'Verify complete ordered schema identity SHA-256');
}
function compareCompactObjectInventory(expected, actual, digest) {
  const keys = actual.map(item => item.category + '/' + item.schema + '/' + item.object_name);
  return {
    passed: expected.object_count === actual.length && expected.object_sha256 === digest
      && new Set(keys).size === keys.length,
    expected_count: expected.object_count,
    actual_count: actual.length,
    expected_sha256: expected.object_sha256,
    actual_sha256: digest,
    comparison_method: 'ordered JSONB object identity SHA-256',
  };
}

// Only the approved OT routines, the policy constraint and attendance lookup
// index may change. All other application schema identities must stay exact.
function applyCumulativeCandidate(workdir, container, source, baselineObjects, expectedLedger) {
  const candidate = source.cumulativeCandidate;
  const candidatePath = join(migrationsDir, candidate.file);
  const data = readFileSync(candidatePath);
  if (data.length !== candidate.bytes || sha256(data) !== candidate.sha256)
    fail('Cumulative candidate checksum changed before replay.');
  const stateHashQuery = `SELECT jsonb_build_object(
    'requests',(SELECT md5(coalesce(string_agg(to_jsonb(t)::text,E'\\n' ORDER BY to_jsonb(t)::text),'')) FROM public.timetracker_ot_requests t),
    'audit',(SELECT md5(coalesce(string_agg(to_jsonb(t)::text,E'\\n' ORDER BY to_jsonb(t)::text),'')) FROM public.timetracker_ot_audit t),
    'attendance',(SELECT md5(coalesce(string_agg(to_jsonb(t)::text,E'\\n' ORDER BY to_jsonb(t)::text),'')) FROM public.module_state_entries t WHERE module_id='time-tracker')
  )::text`;
  const beforeState = readPsql(container, stateHashQuery, 'Hash disposable attendance and OT fixture state before candidate');
  copyFileSync(candidatePath, join(workdir, 'supabase', 'migrations', candidate.file));
  cli(workdir, ['migration', 'up', '--help'], 'Verify migration-up command contract');
  cli(workdir, ['migration', 'up', '--local'], 'Replay only the registered cumulative OT migration');
  const candidateLedger = readPsql(container,
    "select string_agg(version, ',' order by version) from supabase_migrations.schema_migrations where version ~ '^[0-9]{14}$'",
    'Verify exact baseline plus candidate migration ledger');
  if (candidateLedger !== expectedLedger + ',' + candidate.version) fail('Cumulative forward replay ledger differs from baseline plus one version.');
  const afterState = readPsql(container, stateHashQuery, 'Hash disposable attendance and OT fixture state after candidate');
  if (beforeState !== afterState) fail('Forward migration changed existing attendance or overtime records.');
  const afterObjects = readObjectInventory(container);
  const delta = compareObjectInventories({objects: baselineObjects, object_count: baselineObjects.length}, afterObjects);
  const identityName = key => key.split('(')[0];
  const allowedChanged = new Set([
    'routine/public/timetracker_ot_submit_interval',
    'routine/public/timetracker_ot_submit_manual_interval',
    'routine/public/timetracker_ot_submit_duration',
    'routine/public/timetracker_ot_submit_manual_duration',
    'routine/public/timetracker_ot_edit_request',
    'routine/public/timetracker_ot_decide_duration',
    'routine/public/timetracker_ot_decide_manual_duration',
    'routine/private/tt_duration_ot_cutoff',
    'routine/private/tt_duration_ot_worker_minutes',
    'routine/private/tt_ot_attendance_adjust',
    'routine/private/tt_process_auto_clockouts',
    'routine/public/timetracker_auto_clockout_complete',
    'routine/public/timetracker_ot_snapshot',
    'constraint/public/timetracker_ot_requests.tt_ot_policy_shape',
    'index/public/tt_ot_duration_record',
  ]);
  const expectedNew = [
    'routine/private/tt_ot_auto_record_ledger',
    'routine/private/tt_ot_bound_entitlements',
    'routine/private/tt_ot_reconcile_completed_record',
    'routine/private/tt_ot_request_completed_credit',
    'routine/public/timetracker_ot_place_request',
  ].sort();
  const changed = delta.changed.map(item => identityName(item.key));
  if (delta.missing.length || delta.duplicate_expected.length || delta.duplicate_replay.length
    || changed.some(name => !allowedChanged.has(name))
    || JSON.stringify(delta.extra.map(identityName).sort()) !== JSON.stringify(expectedNew))
    fail('Unexpected cumulative schema delta: ' + JSON.stringify(delta));
  const privileges = JSON.parse(readPsql(container, `SELECT jsonb_build_object(
    'placement_authenticated',has_function_privilege('authenticated','public.timetracker_ot_place_request(uuid,uuid,text,integer,time)','EXECUTE'),
    'placement_anon',has_function_privilege('anon','public.timetracker_ot_place_request(uuid,uuid,text,integer,time)','EXECUTE'),
    'placement_service',has_function_privilege('service_role','public.timetracker_ot_place_request(uuid,uuid,text,integer,time)','EXECUTE'),
    'private_helpers_exposed',(SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
      WHERE n.nspname='private' AND p.proname IN ('tt_ot_auto_record_ledger','tt_ot_bound_entitlements','tt_ot_reconcile_completed_record','tt_ot_request_completed_credit')
      AND (has_function_privilege('anon',p.oid,'EXECUTE') OR has_function_privilege('authenticated',p.oid,'EXECUTE') OR has_function_privilege('service_role',p.oid,'EXECUTE'))),
    'binding_unique',(SELECT indisunique FROM pg_index WHERE indexrelid='public.tt_ot_duration_record'::regclass),
    'exact_contract',strpos(pg_get_functiondef('public.timetracker_ot_snapshot(uuid)'::regprocedure),'tt-ot-exact-placement-1')>0
  )::text`, 'Verify cumulative migration RPC and attendance-binding catalog'));
  if (!privileges.placement_authenticated || privileges.placement_anon || privileges.placement_service
    || privileges.private_helpers_exposed !== 0 || privileges.binding_unique !== false || !privileges.exact_contract)
    fail('Cumulative migration catalog mismatch: ' + JSON.stringify(privileges));
  return {
    status: 'PASS',
    version: candidate.version,
    sha256: candidate.sha256,
    state_unchanged: true,
    unapplied_repository_versions: source.unappliedRepositoryVersions,
    catalog_delta: {added: delta.extra, changed: delta.changed, removed: delta.missing},
    catalog_contract: privileges,
    expected_post_migration_fingerprint: readFingerprint(container),
    expected_post_migration_identity_sha256: readCompactObjectDigest(container),
    expected_post_migration_object_count: afterObjects.length,
  };
}

function compareFingerprints(expected, actual) {
  const before = new Map(expected.fingerprints.map((row) => [row.category + '/' + row.schema, row]));
  const after = new Map(actual.fingerprints.map((row) => [row.category + '/' + row.schema, row]));
  const keys = [...new Set([...before.keys(), ...after.keys()])].sort();
  const differences = [];
  for (const key of keys) {
    const left = before.get(key);
    const right = after.get(key);
    if (!left || !right || left.count !== right.count || left.md5 !== right.md5) {
      differences.push({ key, production: left || null, replay: right || null });
    }
  }
  const schemaScopeMatch = JSON.stringify(expected.schemas) === JSON.stringify(actual.schemas);
  const totalsMatch = JSON.stringify(stableJson(expected.totals)) === JSON.stringify(stableJson(actual.totals));
  const excludedExtensionsMatch = JSON.stringify(expected.environment_extensions_excluded || []) === JSON.stringify(actual.environment_extensions_excluded || []);
  const noApplicationDependencies = expected.environment_extension_application_dependency_count === 0
    && actual.environment_extension_application_dependency_count === 0;
  return {
    passed: schemaScopeMatch && differences.length === 0 && totalsMatch && excludedExtensionsMatch && noApplicationDependencies,
    schemaScopeMatch,
    totalsMatch,
    excludedExtensionsMatch,
    noApplicationDependencies,
    differences,
  };
}


// R142 extension: only after the certified historical checkpoint and OT candidate.
const currentArtifactPath = join(root, 'artifacts', 'r142-current-baseline-replay-result.json');
function currentPlan(source) {
  if (source.migrationSourceManifestHash !== 'efdf211f907ac4bd27022f1ab9555edd914c8bb49e24b3895294ef17cdcb298b') fail('R142 extension requires the exact verified 486-migration manifest from the Revision 142 archive.');
  const manifest = readJson(migrationSourceManifestPath);
  const entries = [...manifest.files, ...manifest.forward_migrations].sort((a,b)=>a.version.localeCompare(b.version));
  const versions = entries.map(e=>e.version);
  if (versions.length!==486 || new Set(versions).size!==486 || versions.at(-1)!=='20261212190000') fail('Unexpected current migration set.');
  const executed = new Set([...source.migrationVersions.filter(v=>!source.ledgerOnlyVersions.includes(v)), source.cumulativeCandidate.version]);
  const pending = entries.filter(e=>!executed.has(e.version));
  if (executed.size!==401 || pending.length!==85 || pending.filter(e=>e.version<source.cumulativeCandidate.version).length!==4) fail('Unexpected extension plan.');
  for (const e of entries) {
    if (!/^\d{14}_[^/\\]+\.sql$/.test(e.file) || e.file.slice(0,14)!==e.version) fail('Unsafe manifest path: '+e.file);
    const bytes=readFileSync(join(migrationsDir,e.file));
    if(bytes.length!==e.bytes||sha256(bytes)!==e.sha256) fail('Current migration checksum mismatch: '+e.file);
  }
  return {entries, versions, pending};
}
function extendCurrentBaseline(workdir, container, source, expectedLedger) {
  const plan = currentPlan(source);
  const readLedger = ()=>readPsql(container,"select string_agg(version, ',' order by version) from supabase_migrations.schema_migrations",'Read disposable migration ledger');
  const previous = expectedLedger.split(',').concat(source.cumulativeCandidate.version).sort();
  if (readLedger()!==previous.join(',')) fail('Unexpected disposable ledger before extension.');
  const expected = [...previous,...plan.pending.map(e=>e.version)].sort();
  if (expected.length!==506 || new Set(expected).size!==506) fail('Unexpected combined migration ledger size.');
  const evidence={status:'RUNNING',historical_checkpoint_verified:true,cumulative_ot_verified:true,expected_active_versions:486,expected_synthetic_versions:20,pending_count:plan.pending.length,older_pending_versions:plan.pending.filter(e=>e.version<source.cumulativeCandidate.version).map(e=>e.version),pending_versions:plan.pending.map(e=>e.version),full_current_production_schema_parity_verified:false,production_credentials_used:false,revision142_candidates_applied:false};
  const save=()=>writeFileSync(currentArtifactPath,JSON.stringify(evidence,null,2)+'\n','utf8');
  save();
  try {
    // Split at the real migration's operational-data prerequisite. No registered
    // SQL changes, no fabricated migration history, no production connection.
    const boundary='20261211105626';
    const before=plan.pending.filter(e=>e.version<boundary);
    const after=plan.pending.filter(e=>e.version>=boundary);
    if(before.length!==76 || after.length!==9 || after[0].version!==boundary) fail('Unexpected Project Leads fixture boundary.');
    const stageFiles=(entries)=>{
      for(const e of entries){
        const bytes=readFileSync(join(migrationsDir,e.file));
        if(bytes.length!==e.bytes||sha256(bytes)!==e.sha256) fail('Migration changed before replay: '+e.file);
        writeFileSync(join(workdir,'supabase','migrations',e.file),bytes);
      }
    };
    stageFiles(before);
    cli(workdir,['migration','up','--local','--include-all'],'Replay 76 SQL files before Project Leads prerequisite');
    const expectedBefore=[...previous,...before.map(e=>e.version)].sort().join(',');
    if(readLedger()!==expectedBefore || container!=='supabase_db_cp-tt-crm-02a8-replay') fail('Unexpected disposable identity or ledger before Project Leads fixture.');
    const fixtureSql=`
BEGIN;
DO $fixture$
DECLARE
  w constant uuid := '00000000-0000-4000-8000-000000000001';
  viewer_role uuid;
  target_count integer;
  mapping_count integer;
  inserted_count integer := 0;
  new_id uuid;
  target record;
BEGIN
  SELECT count(*) INTO target_count FROM public.profiles p
    JOIN public.apsyntra_role_bootstrap_identities b ON b.user_id=p.id
    JOIN public.workspace_members wm ON wm.user_id=p.id AND wm.workspace_id=w AND wm.active IS TRUE
    WHERE lower(p.email) IN ('asenagan@watchdogautomation.com.ph','lmsenagan@watchdogautomation.com.ph')
      AND p.status='active' AND p.platform_role='admin_general_manager';
  IF target_count<>2 THEN RAISE EXCEPTION 'Replay fixture requires exactly two active bootstrap profiles'; END IF;
  IF (SELECT count(*) FROM project_leads.roles WHERE key='viewer' AND "isActive" AND "archivedAt" IS NULL)<>1 THEN
    RAISE EXCEPTION 'Replay fixture requires exactly one active viewer role'; END IF;
  SELECT id INTO viewer_role FROM project_leads.roles WHERE key='viewer' AND "isActive" AND "archivedAt" IS NULL;
  FOR target IN SELECT p.id FROM public.profiles p
    JOIN public.apsyntra_role_bootstrap_identities b ON b.user_id=p.id
    WHERE lower(p.email) IN ('asenagan@watchdogautomation.com.ph','lmsenagan@watchdogautomation.com.ph') ORDER BY p.id
  LOOP
    IF NOT EXISTS (SELECT 1 FROM project_leads.crm_membership m WHERE m.workspace_id=w AND m.crm_user_id=target.id) THEN
      new_id:=gen_random_uuid();
      INSERT INTO project_leads.users(id,email,name,"roleId",status,"updatedAt")
        VALUES(new_id,'r142-replay-'||new_id::text||'@example.invalid','Disposable bootstrap fixture',viewer_role,'ACTIVE',clock_timestamp());
      INSERT INTO project_leads.crm_membership(workspace_id,crm_user_id,project_user_id,enabled)
        VALUES(w,target.id,new_id,false);
      inserted_count:=inserted_count+1;
    END IF;
  END LOOP;
  SELECT count(*) INTO mapping_count FROM project_leads.crm_membership m
    JOIN public.profiles p ON p.id=m.crm_user_id
    JOIN public.apsyntra_role_bootstrap_identities b ON b.user_id=p.id
    JOIN project_leads.users u ON u.id=m.project_user_id
    WHERE m.workspace_id=w AND lower(p.email) IN ('asenagan@watchdogautomation.com.ph','lmsenagan@watchdogautomation.com.ph');
  IF mapping_count<>2 THEN RAISE EXCEPTION 'Disposable Project Leads mapping fixture did not verify'; END IF;
  RAISE NOTICE 'Disposable Project Leads fixture: inserted %, verified % mappings',inserted_count,mapping_count;
END;
$fixture$;
COMMIT;
`;
    evidence.project_leads_fixture_sha256=sha256(fixtureSql);
    // stdin avoids Windows command-line quoting/length issues. ON_ERROR_STOP
    // ensures a failed fixture aborts before the real protected migration.
    run('docker',['exec','-i',container,'psql','-X','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1'],
      'Create missing synthetic Project Leads mappings in disposable database only',{input:fixtureSql,stdio:'pipe'});
    evidence.project_leads_fixture_applied=true;
    if(readLedger()!==expectedBefore) fail('Fixture unexpectedly changed migration history.');
    save();
    // The production migration's final self-test requires a named, active HR
    // identity in Work Management. Establish only disposable operational data.
    // Reuse normal Auth provisioning; never copy a production UUID or password.
    if (container !== 'supabase_db_cp-tt-crm-02a8-replay' || readLedger() !== expectedBefore)
      fail('Unexpected disposable identity or ledger before HR fixture.');
    const hrFixtureSql = `
BEGIN;
SET LOCAL statement_timeout = '60s';
DO $hrfixture$
DECLARE
  w constant uuid := '00000000-0000-4000-8000-000000000001';
  hr_email constant text := 'melimbaga@watchdogautomation.com.ph';
  hr_id uuid;
BEGIN
  IF (SELECT signup_enabled FROM private.ws02_activation_flags WHERE id) IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'Replay HR fixture requires closed account admission';
  END IF;
  IF (SELECT count(*) FROM auth.users WHERE lower(email)=hr_email)>1
     OR (SELECT count(*) FROM public.profiles WHERE lower(email)=hr_email)>1 THEN
    RAISE EXCEPTION 'Ambiguous HR fixture identity';
  END IF;
  SELECT id INTO hr_id FROM auth.users WHERE lower(email)=hr_email;
  IF hr_id IS NULL THEN
    IF EXISTS (SELECT 1 FROM public.profiles WHERE lower(email)=hr_email) THEN
      RAISE EXCEPTION 'HR fixture profile exists without matching Auth identity';
    END IF;
    hr_id:=gen_random_uuid();
    INSERT INTO auth.users(id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,
      raw_app_meta_data,raw_user_meta_data,created_at,updated_at,is_super_admin,is_sso_user,is_anonymous)
    VALUES(hr_id,NULL,'authenticated','authenticated',hr_email,'',clock_timestamp(),
      jsonb_build_object('provider','email','providers',jsonb_build_array('email')),
      jsonb_build_object('display_name','Disposable HR replay fixture'),clock_timestamp(),clock_timestamp(),false,false,false);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id=hr_id AND lower(email)=hr_email
      AND coalesce(encrypted_password,'')='' AND email_confirmed_at IS NOT NULL AND is_anonymous IS FALSE) THEN
    RAISE EXCEPTION 'HR fixture must be a verified synthetic Auth identity without a password hash';
  END IF;
  IF EXISTS (SELECT 1 FROM public.apsyntra_role_bootstrap_identities WHERE user_id=hr_id)
     OR EXISTS (SELECT 1 FROM private.tt_ojt_shared_accounts WHERE workspace_id=w AND shared_user_id=hr_id) THEN
    RAISE EXCEPTION 'HR fixture must not be a bootstrap administrator or shared OJT account';
  END IF;
  UPDATE public.profiles SET platform_role='hr'
    WHERE id=hr_id AND lower(email)=hr_email AND status='active';
  IF NOT FOUND THEN RAISE EXCEPTION 'Active Auth-provisioned HR profile missing'; END IF;
  INSERT INTO public.workspace_members(workspace_id,user_id,active) VALUES(w,hr_id,true)
    ON CONFLICT(workspace_id,user_id) DO UPDATE SET active=true;
  INSERT INTO public.apsyntra_workspace_module_roles(workspace_id,user_id,module_id,role,enabled,assigned_by)
    VALUES(w,hr_id,'time-tracker','HR',true,hr_id)
    ON CONFLICT(workspace_id,user_id,module_id) DO UPDATE SET role='HR',enabled=true,assigned_by=hr_id,updated_at=clock_timestamp();
  IF private.tt_lrm_is_employee(w,hr_id) IS DISTINCT FROM true
     OR private.tt_role_in_workspace(hr_id,w) IS DISTINCT FROM 'HR'
     OR public.is_platform_admin(hr_id) IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'Disposable HR fixture did not resolve to an individual non-admin HR identity';
  END IF;
END;
$hrfixture$;
COMMIT;
`;
    evidence.hr_fixture_sha256=sha256(hrFixtureSql);
    run('docker',['exec','-i',container,'psql','-X','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1'],
      'Establish named HR fixture with real TimeTracker workspace authorization in disposable database only',{input:hrFixtureSql,stdio:'pipe'});
    if(readLedger()!==expectedBefore) fail('HR fixture unexpectedly changed migration history.');
    evidence.hr_fixture_applied=true;
    save();
    // Statement 47 tests row-level guards by updating existing module rows.
    // Supply missing operational rows for BOTH named disposable bootstrap identities.
    // Do not change trigger definitions, constraints, migration SQL or ledger.
    if (container !== 'supabase_db_cp-tt-crm-02a8-replay' || readLedger() !== expectedBefore)
      fail('Unexpected disposable identity or ledger before module membership fixture.');
    const membershipCountSql = `WITH targets AS (
      SELECT p.id FROM public.profiles p
      JOIN public.apsyntra_role_bootstrap_identities b ON b.user_id=p.id
      JOIN public.workspace_members wm ON wm.user_id=p.id AND wm.active IS TRUE
        AND wm.workspace_id='00000000-0000-4000-8000-000000000001'::uuid
      WHERE lower(p.email) IN ('asenagan@watchdogautomation.com.ph','lmsenagan@watchdogautomation.com.ph')
        AND p.status='active' AND p.platform_role='admin_general_manager'
    ) SELECT jsonb_build_object(
      'targets',(SELECT count(*) FROM targets),
      'mrh',(SELECT count(*) FROM public.material_request_hub_memberships m JOIN targets t ON t.id=m.user_id WHERE m.workspace_id='00000000-0000-4000-8000-000000000001' AND m.role='ADMIN' AND m.enabled IS TRUE AND m.status='active'),
      'material_tracker',(SELECT count(*) FROM public.material_tracker_memberships m JOIN targets t ON t.id=m.user_id WHERE m.workspace_id='00000000-0000-4000-8000-000000000001' AND m.role='ADMIN' AND m.enabled IS TRUE AND m.status='active'),
      'toolbox',(SELECT count(*) FROM public.toolbox_issues_memberships m JOIN targets t ON t.id=m.user_id WHERE m.workspace_id='00000000-0000-4000-8000-000000000001' AND m.role='admin' AND m.enabled IS TRUE),
      'fueltrans',(SELECT count(*) FROM public.fueltrans_memberships m JOIN targets t ON t.id=m.user_id WHERE m.workspace_id='00000000-0000-4000-8000-000000000001' AND m.role='admin' AND m.enabled IS TRUE AND m.status='active' AND m.client_code IS NULL)
    )::text`;
    const readMembershipCounts = (label)=>JSON.parse(readPsql(container,membershipCountSql,label));
    const assertMembershipCounts = (counts)=>{
      if (['targets','mrh','material_tracker','toolbox','fueltrans'].some(k=>counts[k]!==2))
        fail('Disposable bootstrap module membership prerequisites did not verify: '+JSON.stringify(counts));
    };
    evidence.bootstrap_module_memberships_before=readMembershipCounts('Inspect bootstrap module membership prerequisites');
    save();
    if(evidence.bootstrap_module_memberships_before.targets!==2) fail('Expected exactly two active named bootstrap targets.');
    const membershipFixtureSql = `
BEGIN;
SET LOCAL statement_timeout = '60s';
DO $fixture$
DECLARE
  w constant uuid := '00000000-0000-4000-8000-000000000001';
  target record;
  n integer := 0;
BEGIN
  FOR target IN SELECT p.id,p.display_name,p.email FROM public.profiles p
    JOIN public.apsyntra_role_bootstrap_identities b ON b.user_id=p.id
    JOIN public.workspace_members wm ON wm.user_id=p.id AND wm.workspace_id=w AND wm.active IS TRUE
    WHERE lower(p.email) IN ('asenagan@watchdogautomation.com.ph','lmsenagan@watchdogautomation.com.ph')
      AND p.status='active' AND p.platform_role='admin_general_manager' ORDER BY p.id
  LOOP
    n:=n+1;
    INSERT INTO public.material_request_hub_memberships(workspace_id,user_id,role,enabled,status,assigned_by)
      VALUES(w,target.id,'ADMIN',true,'active',target.id) ON CONFLICT(workspace_id,user_id) DO NOTHING;
    INSERT INTO public.material_tracker_memberships(workspace_id,user_id,role,enabled,status,assigned_by)
      VALUES(w,target.id,'ADMIN',true,'active',target.id) ON CONFLICT(workspace_id,user_id) DO NOTHING;
    INSERT INTO public.toolbox_issues_memberships(workspace_id,user_id,role,enabled,assigned_by)
      VALUES(w,target.id,'admin',true,target.id) ON CONFLICT(workspace_id,user_id) DO NOTHING;
    INSERT INTO public.fueltrans_memberships(workspace_id,user_id,role,enabled,status,client_code,assigned_by,display_name,email)
      VALUES(w,target.id,'admin',true,'active',NULL,target.id,target.display_name,target.email)
      ON CONFLICT(workspace_id,user_id) DO NOTHING;
    IF NOT EXISTS(SELECT 1 FROM public.material_request_hub_memberships WHERE workspace_id=w AND user_id=target.id AND role='ADMIN' AND enabled IS TRUE AND status='active')
      OR NOT EXISTS(SELECT 1 FROM public.material_tracker_memberships WHERE workspace_id=w AND user_id=target.id AND role='ADMIN' AND enabled IS TRUE AND status='active')
      OR NOT EXISTS(SELECT 1 FROM public.toolbox_issues_memberships WHERE workspace_id=w AND user_id=target.id AND role='admin' AND enabled IS TRUE)
      OR NOT EXISTS(SELECT 1 FROM public.fueltrans_memberships WHERE workspace_id=w AND user_id=target.id AND role='admin' AND enabled IS TRUE AND status='active' AND client_code IS NULL) THEN
      RAISE EXCEPTION 'Existing or inserted module membership does not satisfy bootstrap fixture contract: %',target.id;
    END IF;
  END LOOP;
  IF n<>2 THEN RAISE EXCEPTION 'Expected two bootstrap fixture targets, got %',n; END IF;
END;
$fixture$;
COMMIT;
`;
    evidence.bootstrap_module_fixture_sha256=sha256(membershipFixtureSql);
    run('docker',['exec','-i',container,'psql','-X','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1'],
      'Establish all four bootstrap application memberships in disposable database only',{input:membershipFixtureSql,stdio:'pipe'});
    if(readLedger()!==expectedBefore) fail('Module membership fixture unexpectedly changed migration history.');
    evidence.bootstrap_module_memberships_after_fixture=readMembershipCounts('Verify all eight required bootstrap application membership rows');
    assertMembershipCounts(evidence.bootstrap_module_memberships_after_fixture);
    console.log(JSON.stringify(evidence.bootstrap_module_memberships_after_fixture,null,2));
    save();
    stageFiles(after.slice(0,1));
    cli(workdir,['migration','up','--local','--include-all'],'Execute original Bootstrap Administrator protection migration');
    const mappingCheck=Number(readPsql(container,`SELECT count(DISTINCT m.crm_user_id) FROM project_leads.crm_membership m
      JOIN public.profiles p ON p.id=m.crm_user_id JOIN public.apsyntra_role_bootstrap_identities b ON b.user_id=p.id
      JOIN project_leads.users u ON u.id=m.project_user_id JOIN project_leads.roles r ON r.id=u."roleId"
      WHERE m.workspace_id='00000000-0000-4000-8000-000000000001' AND m.enabled AND u.status::text='ACTIVE'
      AND u."archivedAt" IS NULL AND r.key='admin' AND r."isActive" AND r."archivedAt" IS NULL
      AND lower(p.email) IN ('asenagan@watchdogautomation.com.ph','lmsenagan@watchdogautomation.com.ph')`, 'Verify both disposable Bootstrap Administrator mappings reconciled by original migration'));
    const hrCheck=JSON.parse(readPsql(container,`SELECT jsonb_build_object(
      'hr_authorized_count',(SELECT count(*) FROM public.profiles p WHERE lower(p.email)='melimbaga@watchdogautomation.com.ph'
        AND p.status='active' AND private.tt_lrm_is_hr('00000000-0000-4000-8000-000000000001',p.id) IS TRUE),
      'bootstrap_count',(SELECT count(*) FROM public.apsyntra_role_bootstrap_identities),
      'bootstrap_denied_hr_count',(SELECT count(*) FROM public.apsyntra_role_bootstrap_identities b
        WHERE private.tt_lrm_is_hr('00000000-0000-4000-8000-000000000001',b.user_id) IS FALSE))::text`,
      'Verify original HR-only leave authority and bootstrap administrator exclusion'));
    evidence.bootstrap_module_memberships_after_migration=readMembershipCounts('Verify all eight protected application memberships remain intact');
    assertMembershipCounts(evidence.bootstrap_module_memberships_after_migration);
    console.log(JSON.stringify(evidence.bootstrap_module_memberships_after_migration,null,2));
    evidence.hr_authority_checks=hrCheck;
    if(hrCheck.hr_authorized_count!==1 || hrCheck.bootstrap_count!==2 || hrCheck.bootstrap_denied_hr_count!==2)
      fail('Original HR-only authorization checks did not verify.');
    evidence.project_leads_bootstrap_admin_mappings_verified=mappingCheck;
    if(mappingCheck!==2) fail('Bootstrap Administrator reconciliation count mismatch.');
    save();
    // IntraCom uses a view over DDA departments and the TimeTracker GA catalog.
    // Reproduce two canonical departments from the AGT activation contract in
    // the disposable DDA source, without changing the view or any migration.
    const intracomBoundary='20261211120003';
    const beforeIntracom=after.slice(1).filter(e=>e.version<intracomBoundary);
    const fromIntracom=after.slice(1).filter(e=>e.version>=intracomBoundary);
    if(beforeIntracom.length!==4 || fromIntracom.length!==4 || fromIntracom[0].version!==intracomBoundary)
      fail('Unexpected IntraCom fixture boundary.');
    stageFiles(beforeIntracom);
    cli(workdir,['migration','up','--local','--include-all'],'Replay four registered migrations before IntraCom prerequisite');
    const expectedBeforeIntracom=[...previous,...before.map(e=>e.version),after[0].version,...beforeIntracom.map(e=>e.version)].sort().join(',');
    if(container!=='supabase_db_cp-tt-crm-02a8-replay' || readLedger()!==expectedBeforeIntracom)
      fail('Unexpected disposable identity or ledger before IntraCom fixture.');
    const directoryQuery=`SELECT jsonb_build_object(
      'eligible_departments',count(*) FILTER (WHERE id<>'OJT_PENDING'),
      'hr_present',count(*) FILTER (WHERE id='HR'),
      'engineering_present',count(*) FILTER (WHERE id='ENG'),
      'department_ids',coalesce(jsonb_agg(id ORDER BY id),'[]'::jsonb)
      )::text FROM intracom.directory_departments
      WHERE workspace_id='00000000-0000-4000-8000-000000000001'::uuid`;
    const readDirectory=(label)=>JSON.parse(readPsql(container,directoryQuery,label));
    const assertDirectory=(counts)=>{
      if(counts.eligible_departments<2 || counts.hr_present!==1 || counts.engineering_present!==1)
        fail('IntraCom fixture directory prerequisite failed: '+JSON.stringify(counts));
    };
    evidence.intracom_directory_before=readDirectory('Inspect IntraCom source directory');
    save();
    const intracomFixtureSql=`
BEGIN;
SET LOCAL statement_timeout = '60s';
DO $fixture$
DECLARE
  w constant uuid := '00000000-0000-4000-8000-000000000001';
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.workspaces WHERE id=w) THEN
    RAISE EXCEPTION 'Disposable CRM workspace missing';
  END IF;
  INSERT INTO agt.workspace(id) VALUES(w) ON CONFLICT(id) DO NOTHING;
  INSERT INTO dda.department(workspace_id,id,name,parent_id)
    VALUES(w,'HR','HR and Administration',NULL),(w,'ENG','Engineering',NULL)
    ON CONFLICT(workspace_id,id) DO NOTHING;
  IF (SELECT count(*) FROM intracom.directory_departments WHERE workspace_id=w AND id IN ('HR','ENG'))<>2 THEN
    RAISE EXCEPTION 'Canonical HR and Engineering department fixture did not project into IntraCom';
  END IF;
END;
$fixture$;
COMMIT;
`;
    evidence.intracom_fixture_sha256=sha256(intracomFixtureSql);
    run('docker',['exec','-i',container,'psql','-X','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1'],
      'Establish canonical HR and Engineering department rows in disposable database only',{input:intracomFixtureSql,stdio:'pipe'});
    if(readLedger()!==expectedBeforeIntracom) fail('IntraCom fixture unexpectedly changed migration history.');
    evidence.intracom_directory_after_fixture=readDirectory('Verify IntraCom department prerequisites');
    assertDirectory(evidence.intracom_directory_after_fixture);
    console.log(JSON.stringify(evidence.intracom_directory_after_fixture,null,2));
    save();
    stageFiles(fromIntracom.slice(0,1));
    cli(workdir,['migration','up','--local','--include-all'],'Execute original IntraCom Bootstrap full control migration');
    const expectedAfterIntracom=expectedBeforeIntracom.split(',').concat(intracomBoundary).sort().join(',');
    if(readLedger()!==expectedAfterIntracom) fail('IntraCom migration ledger mismatch.');
    evidence.intracom_directory_after_migration=readDirectory('Verify IntraCom department directory after original migration');
    assertDirectory(evidence.intracom_directory_after_migration);
    evidence.intracom_original_assertions_passed=true;
    save();
    stageFiles(fromIntracom.slice(1));
    cli(workdir,['migration','up','--local','--include-all'],'Replay final three registered migrations');
    const actual=readLedger().split(',');
    evidence.actual_total_ledger_versions=actual.length;
    evidence.actual_active_versions=actual.filter(v=>plan.versions.includes(v)).length;
    if(actual.join(',')!==expected.join(',')) fail('Current disposable migration ledger mismatch.');
    const checks=JSON.parse(readPsql(container,"WITH expected(signature, expected_md5, allow_authenticated) AS (\n    VALUES\n        ('private.wm_group_ops_board_v1(uuid,text)', 'f0c994647569c103a417c0cc99cc6ae5', false),\n        ('private.wm_group_ops_compatible_v1(uuid,uuid)', '24d89fbc4daefa11a519923a0b22b1dd', false),\n        ('private.wm_group_ops_dependencies_v1(uuid,boolean)', '6328f83a2bf59d48822bacca9f815355', false),\n        ('public.wm_group_destinations_v1(uuid,uuid)', '29599282a9357b658294a4825242df1e', true),\n        ('public.wm_group_operation_v1(uuid,uuid,timestamptz,text,uuid)', '1c1221b9f5955887a3f3762e42ff9576', true)\n), checks AS (\n    SELECT e.signature,\n           COALESCE(md5(replace(p.prosrc, E'\\r\\n', E'\\n')) = e.expected_md5, false) AS body_matches_r141,\n           COALESCE(p.prosecdef AND EXISTS (\n               SELECT 1 FROM unnest(p.proconfig) cfg(setting)\n               WHERE cfg.setting IN ('search_path=\"\"', 'search_path=')\n           ), false) AS security_config_correct,\n           COALESCE(has_function_privilege('authenticated', p.oid, 'EXECUTE') = e.allow_authenticated\n             AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')\n             AND NOT EXISTS (SELECT 1 FROM aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a\n                             WHERE a.grantee = 0 AND a.privilege_type = 'EXECUTE'), false) AS grants_correct\n    FROM expected e LEFT JOIN pg_proc p ON p.oid = to_regprocedure(e.signature)\n)\nSELECT jsonb_build_object('matching_r141_functions', count(*) FILTER (WHERE body_matches_r141 AND security_config_correct AND grants_correct), 'function_checks', jsonb_agg(to_jsonb(checks) ORDER BY signature), 'optional_subitems_installed', to_regclass('private.wm_board_subitems_v1') IS NOT NULL, 'r142_update_post_installed', to_regprocedure('public.wm_r142_item_update_post_v1(uuid,uuid,text)') IS NOT NULL, 'r142_appearance_installed', to_regprocedure('public.wm_r142_group_appearance_v1(uuid,uuid,timestamptz,text,text)') IS NOT NULL)::text FROM checks;",'Verify deployed R141 group-operation fingerprints and access controls'));
    evidence.r141_checks=checks;
    evidence.current_fingerprint=readFingerprint(container);
    const objects=readObjectInventory(container);
    const objectPath=join(root,'artifacts','r142-current-baseline-objects.json');
    writeFileSync(objectPath,JSON.stringify(objects,null,2)+'\n','utf8');
    evidence.current_object_count=objects.length;
    evidence.current_ordered_identity_sha256=readCompactObjectDigest(container);
    evidence.current_object_inventory_sha256=sha256(readFileSync(objectPath));
    if(checks.matching_r141_functions!==5 || checks.optional_subitems_installed || checks.r142_update_post_installed || checks.r142_appearance_installed) fail('Current R141 function/security checks or candidate isolation failed.');
    evidence.status='PASS'; save();
    console.log('R142_CURRENT_BASELINE_REPLAY_PASS');
    console.log('486/486 active migration versions plus 20 synthetic versions verified; 5/5 R141 functions match. Full current production schema parity still requires comparison.');
  } catch(error) {
    evidence.status='FAILED'; evidence.error=String(error.message||error);
    try {const actual=readLedger().split(','); evidence.actual_total_ledger_versions=actual.length; evidence.actual_active_versions=actual.filter(v=>plan.versions.includes(v)).length; evidence.remaining_versions=plan.versions.filter(v=>!actual.includes(v));} catch(ledgerError) {evidence.ledger_read_error=String(ledgerError.message||ledgerError);}
    save(); throw error;
  }
}

// V6: retain the exact V5 checkpoint, then reconcile the observed production
// state in the disposable DB and exercise candidate A only. Nothing is pushed.
const reconciliationDir = () => join(root,'supabase','tests','r142-reconciliation');
const reconciliationFiles = {
 migration:'20261213101123_cp_crm_unified_visibility_vis01_fueltrack_shared_summary.sql',
 guard:'bootstrap-profile-guard-observed.sql',
 compare:'compare-observed-production.sql',
 smoke:'r142-a-smoke.sql'
};
const reconciliationHashes={migration:'537e09185e48e8343f804892aa0a1bf617741840c43add265e4f3b1c44c940a5',guard:'6f54ed0aa4fe1f2fc782049215f5ba940f3fdcdf0729ca30c74561412b5ee69d',compare:'ddf5e3dd6bf6378c231eced5f2c9e3de152f7cd601f1088b44ac7e5bb2172470',smoke:'509145bb7e8b092d3f0381fc51a754eec8ddb500f23bc964c9f0546db886d340'};
function reconciliationInputs() {
 const result={};
 for(const [key,name] of Object.entries(reconciliationFiles)) {
   const bytes=readFileSync(join(reconciliationDir(),name));
   if(sha256(bytes)!==reconciliationHashes[key]) fail('V6 reconciliation file checksum mismatch: '+name);
   result[key]=bytes.toString('utf8');
 }
 if(sha256(JSON.stringify([result.migration]))!=='cc0cfa4f4d9b80d87e36d26ccbb03187bf7d6469ed9453b8991cecf8854a13bb') fail('Recovered migration stored-statement checksum mismatch.');
 const candidate=readFileSync(join(root,'supabase','migration-candidates','20261213010000_cp_board_r142_appearance_updates.sql'));
 if(sha256(candidate)!=='f1311c6ccd90be61ace1d726334febf733f1e31061507a9db4cf521d774ab60a') fail('R142-A source differs from reviewed candidate.');
 result.candidate=candidate.toString('utf8');
 return result;
}
function reconcileAndTestA(workdir,container,source) {
 const inputs=reconciliationInputs();
 const expected=[...currentPlan(source).versions,'20261213101123'].sort();
 if(expected.length!==487 || sha256(expected.join(','))!=='96840d361bf3fbcd0656df8588e340e15baa7dbfdaa722c1e531453de66b4b8e') fail('487-version reference ledger mismatch');
 if(container!=='supabase_db_cp-tt-crm-02a8-replay') fail('Unexpected disposable container identity');
 const output=join(root,'artifacts','r142-reconciled-a-result.json');
 const evidence={status:'RUNNING',production_credentials_used:false,full_database_parity_verified:false,expected_active_versions:487,expected_synthetic_versions:20,baseline_486_verified:true,backup_tables_excluded:true,source_checksums:reconciliationHashes,candidate_a_sha256:'f1311c6ccd90be61ace1d726334febf733f1e31061507a9db4cf521d774ab60a',candidate_a_applied:false,candidate_a_smoke_passed:false,candidate_s_applied:false,candidate_b_applied:false};
 const save=()=>writeFileSync(output,JSON.stringify(evidence,null,2)+'\n','utf8');
 const ledger=()=>readPsql(container,"select string_agg(version, ',' order by version) from supabase_migrations.schema_migrations",'Verify disposable ledger').split(',');
 const psql=(input,label)=>run('docker',['exec','-i',container,'psql','-X','-qAt','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1'],label,{input,stdio:'pipe'}).stdout.trim();
 const before=ledger();
 save();
 try {
  if(before.length!==506||before.includes('20261213101123')||expected.slice(0,-1).some(v=>!before.includes(v))) fail('Reconciliation requires exact V5 checkpoint');
  writeFileSync(join(workdir,'supabase','migrations',reconciliationFiles.migration),inputs.migration,'utf8');
  cli(workdir,['migration','up','--local','--include-all'],'Replay exact recovered production migration 487 into disposable database');
  const after=ledger();
  if(after.join(',')!==[...before,'20261213101123'].sort().join(',')) fail('487 replay ledger mismatch');
  evidence.actual_active_versions=after.filter(v=>expected.includes(v)).length;
  evidence.actual_total_ledger_versions=after.length;
  evidence.active_ledger_sha256=sha256(after.filter(v=>expected.includes(v)).join(','));
  evidence.recovered_migration_applied=true;
  save();
  psql('BEGIN;\n'+inputs.guard+'\nCOMMIT;','Reconcile observed Bootstrap profile guard in disposable database only');
  evidence.guard_reconciled=true;
  if(ledger().join(',')!==after.join(',')) fail('Observed guard fixture unexpectedly changed migration ledger');
  evidence.targeted_comparison=JSON.parse(psql(inputs.compare,'Compare normalized production definitions, security metadata and six index definitions'));
  save();
  console.log(JSON.stringify(evidence.targeted_comparison,null,2));
  if(evidence.targeted_comparison.routine_count!==42 || evidence.targeted_comparison.routine_matches!==42 || evidence.targeted_comparison.index_count!==6 || evidence.targeted_comparison.index_matches!==6) fail('Targeted parity differs; inspect reconciliation artifact before testing candidate A');
  psql(inputs.candidate,'Install exact Revision 142-A candidate into disposable database only');
  evidence.candidate_a_applied=true;
  save();
  const result=psql(inputs.smoke,'Run rollback-only Revision 142-A and Bootstrap protection smoke tests');
  if(!result.split(/\r?\n/).includes('R142_A_SMOKE_PASS')) fail('Revision 142-A smoke pass marker absent: '+result);
  evidence.candidate_a_smoke_passed=true;
  if(ledger().join(',')!==after.join(',')) fail('Candidate test unexpectedly changed migration ledger');
  evidence.status='PASS';save();
  console.log('R142_RECONCILED_487_BASELINE_PASS');
  console.log('R142_A_SMOKE_PASS');
 } catch(error) {evidence.status='FAILED';evidence.error=String(error.message||error);save();throw error;}
}


// V7 extension: preserve V6 and its evidence, then test S and B locally.
const integratedPaths = {"candidate_s": "supabase/migration-candidates/20261213015000_cp_board_r142_subitems.sql", "candidate_b": "supabase/migration-candidates/20261213020000_cp_board_r142_group_operations_expansion.sql", "smoke_s": "supabase/tests/r142-reconciliation/r142-s-smoke.sql", "smoke_b": "supabase/tests/r142-reconciliation/r142-b-smoke.sql"};
const integratedHashes = {"candidate_s": "da72e2a93bc91687834c9949dfc0bfeb25721b54535c38e71ad812cc9d409059", "candidate_b": "855f85f8041dd23fb375fbc8dd8282b8b0194545a3bda79998e68d25f0a8d7cd", "smoke_s": "35c28b5e5587e561ceccb053850931e3e7e10f3d5d1f45afd811d2db55e2ac83", "smoke_b": "cc0ee53e47568f6060e68acf613678d317c5417b10ab2d7ce44729cfe158ea3e"};
function integratedInputs() {
 const result={};
 for (const [key,path] of Object.entries(integratedPaths)) {
  const bytes=readFileSync(join(root,...path.split('/')));
  if(sha256(bytes)!==integratedHashes[key]) fail('V7 input checksum mismatch: '+path);
  result[key]=bytes.toString('utf8');
 }
 return result;
}
function testIntegratedSB(container) {
 if(container!=='supabase_db_cp-tt-crm-02a8-replay') fail('Unexpected disposable container identity');
 const inputs=integratedInputs();
 const phaseA=JSON.parse(readFileSync(join(root,'artifacts','r142-reconciled-a-result.json'),'utf8'));
 const output=join(root,'artifacts','r142-integrated-abc-v7-result.json');
 const evidence={status:'RUNNING',production_credentials_used:false,full_database_parity_verified:false,phase_a:phaseA,source_checksums:integratedHashes,candidate_s_applied:false,candidate_s_smoke_passed:false,candidate_b_applied:false,candidate_b_smoke_passed:false,ledger_unchanged:false,concurrency_verified:false,browser_acceptance_verified:false,production_deployment_authorized:false};
 const save=()=>writeFileSync(output,JSON.stringify(evidence,null,2)+'\n','utf8');
 const ledger=()=>readPsql(container,"select string_agg(version, ',' order by version) from supabase_migrations.schema_migrations",'Verify disposable integrated ledger');
 const psql=(input,label)=>run('docker',['exec','-i',container,'psql','-X','-qAt','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1'],label,{input,stdio:'pipe'});
 const smoke=(input,label,marker)=>{const result=psql(input,label); if(result.stderr.trim()) console.log(result.stderr.trim()); if(!result.stdout.trim().split(/\r?\n/).includes(marker)) fail('Missing smoke marker: '+marker); console.log(marker);return result.stdout.trim();};
 save();
 try {
  if(phaseA.status!=='PASS'||phaseA.actual_active_versions!==487||phaseA.actual_total_ledger_versions!==507||phaseA.active_ledger_sha256!=='96840d361bf3fbcd0656df8588e340e15baa7dbfdaa722c1e531453de66b4b8e'||!phaseA.candidate_a_smoke_passed||phaseA.candidate_s_applied||phaseA.candidate_b_applied) fail('V7 requires successful V6 baseline and A smoke');
  const before=ledger();
  if(before.split(',').length!==507) fail('Unexpected integrated starting ledger');
  psql(inputs.candidate_s,'Install exact R142-S candidate in disposable database'); evidence.candidate_s_applied=true;save();
  evidence.s_smoke_output=smoke(inputs.smoke_s,'Run rollback-only R142-S lifecycle and authorization tests','R142_S_SMOKE_PASS'); evidence.candidate_s_smoke_passed=true;save();
  psql(inputs.candidate_b,'Install exact R142-B candidate in disposable database'); evidence.candidate_b_applied=true;save();
  evidence.b_smoke_output=smoke(inputs.smoke_b,'Run integrated A/S/B rollback-only group operations and capacity tests','R142_B_SMOKE_PASS'); evidence.candidate_b_smoke_passed=true;save();
  evidence.post_b_a_smoke_output=smoke(reconciliationInputs().smoke,'Retest original V6 A and bootstrap assertions after S/B','R142_A_SMOKE_PASS');
  if(ledger()!==before) fail('Candidate tests unexpectedly changed migration ledger');
  evidence.ledger_unchanged=true; evidence.status='PASS';save();
  console.log('R142_INTEGRATED_ASB_SMOKE_PASS');
 } catch(error) {evidence.status='FAILED';evidence.error=String(error.message||error);save();throw error;}
}

// V13B: qualify the two missing historical metadata candidates together, in the disposable replay only.
const v13Paths={
 r117:'supabase/migration-candidates/20261202033600_cp_board_column_description_v1.sql',
 r118:'supabase/migration-candidates/20261202054500_cp_board_column_description_read_v1.sql',
 smoke:'supabase/tests/r142-reconciliation/r142-v13-column-description-smoke.sql',
 catalog:'supabase/tests/r142-reconciliation/r142-v13-column-description-catalog.sql'
};
const v13Hashes={"r117": "91d53fb179b678428ae07521d7190a16552e9fb5ba4495777b4fb59de411c660", "r118": "08fd6ca8941755ef958676418d1f81cd42a2ce03637e08b86d8c8600eabdfff6", "smoke": "07aaf1e7fd107b45893dfe421c310608837014b0084ca68646203253002e8222", "catalog": "9d099a52d366c55fbc314153d6dd885c8c536f93efcc90349f3be61ed455028b"};
const observedPrereqs={
 'private.wm_board_config_session_active()':'a56f98bfe3c2ac0e74f76eb3f504323f',
 'private.wm_board_is_protected(uuid)':'bc4f112cc3dc2afc398743c48bdd315e',
 'public.work_board_access(uuid,text)':'79aa1b9eb09cbb6809e051319be859e4'
};
function v13Inputs(){
 const data={};
 for(const [key,path] of Object.entries(v13Paths)){
  const bytes=readFileSync(join(root,...path.split('/')));
  if(sha256(bytes)!==v13Hashes[key])fail('V13B source checksum mismatch: '+path);
  data[key]=bytes.toString('utf8');
 }
 const strip=sql=>{
  if((sql.match(/^BEGIN;\s*$/gm)||[]).length!==1||(sql.match(/^COMMIT;\s*$/gm)||[]).length!==1||!/^COMMIT;\s*$/.test(sql.slice(sql.lastIndexOf('COMMIT;'))))fail('Unexpected candidate transaction wrapper');
  return sql.replace(/^BEGIN;\s*$/m,'').replace(/^COMMIT;\s*$/m,'');
 };
 data.atomicBody=strip(data.r117)+'\n'+strip(data.r118);
 return data;
}
function testV13ColumnDescriptions(container){
 if(container!=='supabase_db_cp-tt-crm-02a8-replay')fail('V13B requires exact disposable container');
 const data=v13Inputs();
 const prior=readJson(join(root,'artifacts','r142-integrated-abc-v7-result.json'));
 if(prior.status!=='PASS'||prior.ledger_unchanged!==true||prior.phase_a.actual_total_ledger_versions!==507)fail('V13B requires accepted integrated A/S/B replay in this run');
 const path=join(root,'artifacts','r143d1b-column-description-regression-result.json');
 const ev={status:'RUNNING',production_credentials_used:false,production_deployment_authorized:false,full_database_parity_verified:false,real_browser_tested:false,source_checksums:v13Hashes,stage:'preflight',ledger_unchanged:null,atomic_rollback_verified:false,atomic_install_verified:false,signed_sql_smoke_passed:false};
 const save=()=>writeFileSync(path,JSON.stringify(ev,null,2)+'\n','utf8');
 const stage=x=>{ev.stage=x;save();console.log('R142_V13B_STAGE '+x);};
 const sql=(input,label)=>run('docker',['exec','-i',container,'psql','-X','-qAt','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1'],label,{input,stdio:'pipe'});
 const catalog=()=>JSON.parse(sql(data.catalog,'Read disposable metadata catalog').stdout.trim());
 const ledger=()=>readPsql(container,"select string_agg(version, ',' order by version) from supabase_migrations.schema_migrations",'Verify V13B disposable ledger');
 let before;
 function absent(c){if(c.ledger_count!==507||c.matching_migrations.length||c.public_overloads.length||c.column_description_table.present!==false)fail('Unexpected pre-existing column-description objects or registration');}
 function installed(c){
  if(c.ledger_count!==507||c.matching_migrations.length||c.public_overloads.length!==2)fail('Unexpected metadata registration/overloads');
  const t=c.column_description_table;
  if(!t.present||t.kind!=='r'||!t.rls_enabled||t.anon_any_table_privilege!==false||t.authenticated_any_table_privilege!==false||t.columns.length!==2||!t.columns.some(x=>x.name==='column_id'&&x.type==='uuid'&&x.not_null)||!t.columns.some(x=>x.name==='description'&&x.type==='text'&&x.not_null)||!t.constraints.some(x=>/ON DELETE CASCADE/i.test(x)))fail('Metadata table contract mismatch');
  const funcs=c.routines.filter(x=>x.expected_md5!==null);
  if(funcs.length!==2||funcs.some(x=>!x.present||!x.body_matches_candidate||!x.security_definer||x.result_type!=='jsonb'||x.authenticated_execute!==true||x.anon_execute!==false||x.public_execute!==false||!x.config?.includes('search_path=""')))fail('Metadata RPC contract mismatch');
 }
 try{
  save();before=ledger();if(before.split(',').length!==507)fail('Unexpected V13B ledger count');
  ev.before_catalog=catalog();absent(ev.before_catalog);
  for(const [sig,hash] of Object.entries(observedPrereqs)){
   const r=ev.before_catalog.routines.find(x=>x.signature===sig);
   if(!r?.present||r.body_lf_md5!==hash||!r.security_definer||r.anon_execute!==false||r.public_execute!==false)fail('Observed production prerequisite differs: '+sig);
  }
  if(readPsql(container,"select to_regprocedure('public.work_board_log(uuid,text,text,text,text,jsonb)') is not null",'Verify logging prerequisite')!=='t')fail('Missing board audit logger');
  ev.observed_prerequisites_verified=true;
  stage('atomic rollback rehearsal');
  const inside=`DO $v13$ BEGIN IF to_regclass('private.wm_column_descriptions') IS NULL OR to_regprocedure('public.wm_board_column_description(uuid,uuid,timestamptz,text,text)') IS NULL OR to_regprocedure('public.wm_board_column_descriptions_read(uuid,timestamptz)') IS NULL THEN RAISE EXCEPTION 'Atomic pair missing inside transaction'; END IF; END $v13$;`;
  sql('BEGIN;\nSET LOCAL lock_timeout=\'3s\';\n'+data.atomicBody+'\n'+inside+'\nROLLBACK;','Rehearse both exact candidate bodies in one rolled-back transaction');
  absent(catalog());if(ledger()!==before)fail('Rollback changed ledger');ev.atomic_rollback_verified=true;
  stage('atomic disposable install');
  sql('BEGIN;\nSET LOCAL lock_timeout=\'3s\';\n'+data.atomicBody+'\n'+inside+'\nCOMMIT;','Install both candidate bodies in one disposable transaction');
  ev.after_catalog=catalog();installed(ev.after_catalog);ev.atomic_install_verified=true;
  stage('signed SQL smoke');
  const smoke=sql(data.smoke,'Qualify metadata lifecycle and access using rollback-only synthetic SQL sessions');
  if(smoke.stderr.trim())console.log(smoke.stderr.trim());
  if(!smoke.stdout.trim().split(/\r?\n/).includes('R142_V13_COLUMN_DESCRIPTION_SMOKE_PASS'))fail('Missing metadata smoke pass marker');
  if(readPsql(container,'select count(*) from private.wm_column_descriptions','Verify rollback of all synthetic metadata')!=='0')fail('Synthetic metadata persisted');
  ev.signed_sql_smoke_passed=true;
  stage('ledger and post-install regression');
  const a=sql(reconciliationInputs().smoke,'Retest A appearance and update assertions after metadata install');
  if(!a.stdout.trim().split(/\r?\n/).includes('R142_A_SMOKE_PASS'))fail('Post-install A regression marker absent');
  ev.post_install_a_smoke_passed=true;
  ev.ledger_unchanged=ledger()===before;if(!ev.ledger_unchanged)fail('V13B migration ledger changed');
  ev.status='PASS';stage('completed');console.log('R142_V13B_COLUMN_DESCRIPTION_PASS');
 }catch(error){ev.status='FAIL';ev.error=String(error.message||error);try{if(before)ev.ledger_unchanged=ledger()===before;}catch{}save();throw error;}
}

function testR143BRecovery(container){
 if(container!=='supabase_db_cp-tt-crm-02a8-replay')fail('R143B requires exact disposable replay container');
 const out=join(root,'artifacts','r143d1b-prerequisite-r143b-backend-result.json');
 const ev={status:'RUNNING',stage:'preflight',production_credentials_used:false,production_deployment_authorized:false,ledger_unchanged:false,atomic_rollback_verified:false,sql_smoke_passed:false};
 const save=()=>writeFileSync(out,JSON.stringify(ev,null,2)+'\n');
 const sql=(input,label)=>run('docker',['exec','-i',container,'psql','-X','-qAt','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1'],label,{input,stdio:'pipe'}).stdout.trim();
 const ledger=()=>sql("select string_agg(version, ',' order by version) from supabase_migrations.schema_migrations;",'Read disposable ledger');
 let before;const stage=x=>{ev.stage=x;save();};
 try{
  stage('preflight');before=ledger();if(before.split(',').length!==507)fail('Unexpected disposable ledger');
  const source=readFileSync(join(root,'release','r143b','r143b-local-recovery.sql'),'utf8');
  const smoke=readFileSync(join(root,'release','r143b','r143b-smoke.sql'),'utf8');
  const end="COMMIT;\nSELECT 'R143B_LOCAL_RECOVERY_CONTRACT_INSTALLED' AS status;";
  if(source.split(end).length!==2)fail('Unexpected R143B transaction end');
  stage('atomic rollback rehearsal');
  sql(source.replace(end,"ROLLBACK;\nSELECT 'R143B_ROLLBACK_REHEARSED';"),'Rehearse recovery contract atomically');
  if(sql("select to_regclass('private.wm_r143_empty_group_recovery') is null;",'Verify R143B rollback')!=='t'||ledger()!==before)fail('R143B rollback verification failed');
  ev.atomic_rollback_verified=true;
  stage('atomic disposable install');
  if(!sql(source,'Install local R143B recovery contract').split(/\r?\n/).includes('R143B_LOCAL_RECOVERY_CONTRACT_INSTALLED'))fail('R143B install marker missing');
  stage('signed SQL smoke');
  if(!sql(smoke,'Test R143B lifecycle in rollback-only fixture').split(/\r?\n/).includes('R143B_SQL_SMOKE_PASS'))fail('R143B smoke marker missing');
  if(sql('select count(*) from private.wm_r143_empty_group_recovery;','Verify fixture rolled back')!=='0')fail('R143B fixture persisted');
  ev.sql_smoke_passed=true;
  ev.ledger_unchanged=ledger()===before;if(!ev.ledger_unchanged)fail('R143B altered ledger');
  ev.status='PASS';stage('completed');
 }catch(e){ev.status='FAIL';ev.error=String(e.message||e);save();throw e;}
}


function testR143CRecovery(container){
 if(container!=='supabase_db_cp-tt-crm-02a8-replay')fail('R143C requires exact disposable replay container');
 const out=join(root,'artifacts','r143d1b-prerequisite-r143c-backend-result.json');
 const ev={revision:'R143C',status:'RUNNING',stage:'initialization',production_credentials_used:false,production_deployment_authorized:false,atomic_rollback_verified:false,sql_smoke_passed:false,ledger_unchanged:false};
 const save=()=>writeFileSync(out,JSON.stringify(ev,null,2)+'\n');
 const sql=(input,label)=>run('docker',['exec','-i',container,'psql','-X','-qAt','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1'],label,{input,stdio:'pipe'}).stdout.trim();
 const ledger=()=>sql("select string_agg(version, ',' order by version) from supabase_migrations.schema_migrations;",'Read disposable ledger');
 const stage=x=>{ev.stage=x;save();};
 try{
  stage('preflight');const before=ledger();if(before.split(',').length!==507)fail('Unexpected disposable ledger');
  const source=readFileSync(join(root,'release','r143c','r143c-local-group.sql'),'utf8');
  const smoke=readFileSync(join(root,'release','r143c','r143c-smoke.sql'),'utf8');
  const end="COMMIT;\nSELECT 'R143C_LOCAL_GROUP_CONTRACT_INSTALLED';";if(source.split(end).length!==2)fail('Unexpected R143C transaction end');
  stage('atomic rollback rehearsal');sql(source.replace(end,"ROLLBACK;\nSELECT 'R143C_ROLLBACK_REHEARSED';"),'Rehearse R143C atomically');
  const rollback=sql("SELECT to_regclass('private.wm_r143_group_recovery_v2') IS NULL AND to_regprocedure('public.wm_r143_group_lifecycle_v2(uuid,uuid,uuid,timestamptz,text,bigint)') IS NULL AND md5(replace((SELECT prosrc FROM pg_proc WHERE oid=to_regprocedure('public.wm_get_board_shell(uuid)')),E'\\r\\n',E'\\n'))='515901304de54ad6408aa4f86074cbc2' AND has_function_privilege('authenticated','public.wm_r143_empty_group_lifecycle_v1(uuid,uuid,uuid,timestamptz,text)','EXECUTE');",'Check rollback restored B1 contracts');
  if(rollback!=='t'||ledger()!==before)fail('R143C rollback verification failed');ev.atomic_rollback_verified=true;
  stage('atomic disposable install');if(!sql(source,'Install R143C on disposable database only').split(/\r?\n/).includes('R143C_LOCAL_GROUP_CONTRACT_INSTALLED'))fail('R143C install marker missing');
  stage('signed SQL populated lifecycle');if(!sql(smoke,'Run R143C rollback-only populated lifecycle assertions').split(/\r?\n/).includes('R143C_SQL_SMOKE_PASS'))fail('R143C SQL smoke marker missing');
  if(sql('SELECT count(*) FROM private.wm_r143_group_recovery_v2;','Verify fixtures rolled back')!=='0')fail('R143C fixture persisted');
  ev.sql_smoke_passed=true;ev.ledger_unchanged=ledger()===before;if(!ev.ledger_unchanged)fail('R143C altered ledger');
  ev.status='PASS';stage('completed');
 }catch(e){ev.status='FAIL';ev.error=String(e.message||e);save();throw e;}
}

function testR143D1(container){
 if(container!=='supabase_db_cp-tt-crm-02a8-replay')fail('R143D1 requires exact disposable replay container');
 const out=join(root,'artifacts','r143d1b-recovery-backend-result.json');
 const ev={revision:'R143D1B',status:'RUNNING',stage:'preflight',production_credentials_used:false,production_deployment_authorized:false,ledger_unchanged:false,atomic_rollback_verified:false,sql_smoke_passed:false,search_rank_and_prefix_verified:false,native_guard_neutrality_verified:false,native_policy_positive_api_test_in_browser_report:true,corrected_search_fixture_verified:false,smoke_sha256:'59cce04e018aef6e8a04bef6b2cf4545ebbda026b87b6feed657800e18ace6fc'};
 const save=()=>writeFileSync(out,JSON.stringify(ev,null,2)+'\n');
 const sql=(input,label)=>run('docker',['exec','-i',container,'psql','-X','-qAt','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1'],label,{input,stdio:'pipe'}).stdout.trim();
 const ledger=()=>sql("select string_agg(version, ',' order by version) from supabase_migrations.schema_migrations;",'Read disposable ledger');
 const stage=x=>{ev.stage=x;save();};
 try{
  const before=ledger();if(before.split(',').length!==507)fail('Unexpected disposable ledger');
  const source=readFileSync(join(root,'release','r143d1','r143d1-hardening.sql'),'utf8');
  const smoke=readFileSync(join(root,'release','r143d1','r143d1a-smoke.sql'),'utf8');
  const end="COMMIT;\nSELECT 'R143D1_COMPATIBILITY_INSTALLED';";if(source.split(end).length!==2)fail('Unexpected D1 transaction end');
  stage('atomic rollback rehearsal');sql(source.replace(end,"ROLLBACK;\nSELECT 'R143D1_ROLLBACK_REHEARSED';"),'Rehearse D1 locally');
  if(sql("SELECT md5(replace((SELECT prosrc FROM pg_proc WHERE oid=to_regprocedure('private.wm_search_workspace_content_impl(text,integer)')),E'\\r\\n',E'\\n'))='1eb89378f6208a7b35a6ca7c8fa4f007' AND md5(replace((SELECT prosrc FROM pg_proc WHERE oid=to_regprocedure('public.wm_r143c_storage_writable_v1(text,text)')),E'\\r\\n',E'\\n'))='d0af01a3341ddeda1fedeb9f509c1e8a';",'D1 rollback fingerprints')!=='t'||ledger()!==before)fail('D1 rollback failed');
  ev.atomic_rollback_verified=true;
  stage('install locally');if(!sql(source,'Install D1 locally').split(/\r?\n/).includes('R143D1_COMPATIBILITY_INSTALLED'))fail('D1 install marker missing');
  stage('signed SQL compatibility smoke');
  const smokeResult=run('docker',['exec','-i',container,'psql','-X','-qAt','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1'],'D1A corrected search smoke',{input:smoke,stdio:'pipe'});
  if(smokeResult.stderr.trim())console.log(smokeResult.stderr.trim());
  if(!smokeResult.stdout.trim().split(/\r?\n/).includes('R143D1A_SQL_SMOKE_PASS'))fail('D1A smoke marker missing');
  ev.corrected_search_fixture_verified=true;
  ev.search_modes=['archive','trash'];
  console.log('R143D1A_SQL_SMOKE_PASS');
  ev.sql_smoke_passed=true;ev.search_rank_and_prefix_verified=true;ev.native_guard_neutrality_verified=true;
  ev.ledger_unchanged=ledger()===before;if(!ev.ledger_unchanged)fail('D1 modified disposable ledger');
  ev.status='PASS';stage('completed');
 }catch(e){ev.status='FAIL';ev.error=String(e.message||e);save();throw e;}
}

// R142 historical-checkpoint Windows runner: never opt into unrelated replay modes.
if (!cumulativeReplay || inventoryReplay || projectLeadsReplay || lrmLifecycleAcceptance || keepStack)
  fail('R142 checkpoint runner requires CP_TT_OT_CUMULATIVE_REPLAY=1 and all alternate/keep-stack modes disabled.');

let source;
let workdir;
const container = 'supabase_db_' + projectId;
let stackStarted = false;
let resultArtifact;
let lrmLifecycleEvidence = null;

try {
  source = validateSource();
  const plan = currentPlan(source);
  reconciliationInputs();
  integratedInputs();
  v13Inputs();
  const d1AppHash=sha256(readFileSync(join(root,'frontend/app.js'),'utf8').replace(/\r\n/g,'\n'));
  const d1MenuHash=sha256(readFileSync(join(root,'frontend/board/presentation/group-menu.js'),'utf8').replace(/\r\n/g,'\n'));
  if(![["e9af6bb9f533f96b9be4d36c1090ece5ef5b96512dde9f166405e912e1b86560","e326f5401eaf65c58c3f0af58f9723f29fc90e19771035c09d34307d895e82e7"],["6831318697a72e62df545ebbbc16912336d994a1aff0d350b701260be5d25059","8a4922cbbff5c7ec93fc0fa5735526845bc305f8b894033e1085854ac18f28f4"]].some(([a,b])=>a===d1AppHash&&b===d1MenuHash))fail('R143D1 expected exact R143C or R143D tooltip source pair');
  for(const [f,h] of [["r143d1-hardening.sql","6a6e44142bf22830102de2f09d1702063a476c6aa60bc8a86f0eeff7bb2a227b"],["r143d1a-smoke.sql","59cce04e018aef6e8a04bef6b2cf4545ebbda026b87b6feed657800e18ace6fc"]])if(sha256(readFileSync(join(root,'release','r143d1',f)))!==h)fail('R143D1 SQL checksum mismatch: '+f);
  if(sha256(readFileSync(join(root,'scripts','r143d1b-signed-browser.mjs')))!=='5f51904a9d950684d7957aea7eec0fc1715eadf00be98b780bcf679e3c994f86')fail('V13F browser helper checksum mismatch');
  for(const [p,h] of Object.entries({"index.html": "a92049acb2128b0c34b72e16017daafbb67839fc9f45640252e80de7af632548", "frontend/app.js": d1AppHash, "frontend/data.js": "686df719757af46aad27a4571c6528e0b064203b3f2bfe94053c1b27394f9749", "frontend/config.js": "5a098a99572758ddb89e94a6054220c380efd68f1776a3a1c9c49a11eb97fe0f", "frontend/board/presentation/group-menu.js": d1MenuHash, "frontend/board/presentation/subitems.js": "cf23ecab7c25979c8d0a91eff184b8bde13d9a00e7db677ea6e21ae3e65549d9", "frontend/board/collaboration/revision142-updates.js": "82c32f1f44562abd7659e6e8685c89e63752563d18de46a794d20a8569c9004a", "frontend/board/presentation/column-description.js": "b32da23911a1408869d6bad8a25b6a6de610e79f66b4e53b9b64fa810bc8f6b3", "frontend/board/presentation/column-header-menu.js": "96f4c19dd377a6be5b1d697e17a4db02ae10eeadd95b5a79863c1e908d358852", "frontend/board/presentation/presentation.js": "c03d694e370bf2b19da4a645f496a479181b4e73b6c9a023c9b9b4c7b7ab5ef5", "frontend/board/collaboration/people.js": "1664fde8431651efd1677a5d330acfe95f23da2d8200e68cdae283c20853d2e2"}))if(sha256(readFileSync(join(root,p),'utf8').replace(/\r\n/g,'\n'))!==h)fail('V13F source mismatch: '+p);
  for(const [p,h] of Object.entries({"frontend/soft-minimalist.css": "b72ae712ecbb83c155ea8b5efd3c8d401012852f1a4d2e9c5e3123297433380c", "frontend/board/presentation/monday-board.css": "8be0d364b5fdc912dbb5b422e0a4a0d93653c77ef102d5f0036a39884dce9c0f", "frontend/action-menu-experience.css": "e50c49c913c0035c8f69db13e840880549a204705dae8bf1bca263418c69f00c"}))if(sha256(readFileSync(join(root,p),'utf8').replace(/\r\n/g,'\n'))!==h)fail('V13F CSS source mismatch: '+p);
  for(const [p,h] of Object.entries({"vite.config.js": "e10aaac7049b421c261c0a56ebd9db46777f3ac152405f7a7cf64be4eff705a1", "supabase/migrations/20261119033532_cp_crm_conn02f_native_context_compatibility.sql": "bc17a920a07724ab1220bc0b2fb4f1be6d49a6f25bb6ff0ed5e9565ae4c30b1c", "supabase/migrations/20261208024100_cp_shell_04_workspace_app_order.sql": "d58a87b4e00b1cf7c3c77e87793d9c5c39b7bf75ca48cc2c3fe4d017e86e9b56", "frontend/select-experience.js": "1438ceeb1a30342731ec16c02fc960cb4e7f85703a5d80169e20b4eae9438046", "frontend/auth/scene.js": "7685f6c806dc0b83a8c3aa50657ff89b6eea29a59ddea8b523bf5228e385a29a", "frontend/metrics-experience.js": "2138d8083ee90eeaefdac81d7056ba0b0ab5e0fdc0aef7ff34d9128773968ba9", "frontend/time-tracker-map.js": "4e1c82ad2334d31f830f9b0289f8fdcf4ce3d659b473327479d75ce89b0af8bb", "frontend/time-tracker-pixi-scene.js": "d3b9c92e04a211d764800854e49d9687f20f561c900eb0e7726719824569657b"}))if(sha256(readFileSync(join(root,p),'utf8').replace(/\r\n/g,'\n'))!==h)fail('V13F build/diagnostic source mismatch: '+p);
  if(sha256(readFileSync(join(root,"frontend/foreground-overlay.css"),'utf8').replace(/\r\n/g,'\n'))!=="3a5265b136f6284a6e55cfe2b31d7c1062a000e95e1f988336dfde4090dcde9a")fail('V13F positioning source mismatch: frontend/foreground-overlay.css');
  if(sha256(readFileSync(join(root,"frontend/foreground-overlay.js"),'utf8').replace(/\r\n/g,'\n'))!=="ca2db8ddb4ff2cefe1b88d03454b1b763d58f6699b76169c97af2f2a7c23e9db")fail('V13F positioning source mismatch: frontend/foreground-overlay.js');
  if(sha256(readFileSync(join(root,"frontend/action-menu-experience.js"),'utf8').replace(/\r\n/g,'\n'))!=="d5c01ab2185d01ce1bcd2bf72ae7dcbe162b5f4d4dbbeaed1a6ca6974ace242a")fail('V13F positioning source mismatch: frontend/action-menu-experience.js');
  verifyDenialContract();
  localizeR142Policy(readFileSync(join(root,'index.html'),'utf8').replace(/\r\n/g,'\n'));verifyUpdateIdentityContract();verifyReadbackContract();
  if (sha256([...plan.versions,'20261213101123'].sort().join(','))!=='96840d361bf3fbcd0656df8588e340e15baa7dbfdaa722c1e531453de66b4b8e') fail('487-version reference ledger mismatch');
  if(sha256(readFileSync(join(root,"frontend/app.js"),'utf8').replace(/\r\n/g,'\n'))!==d1AppHash)fail('R143B source mismatch: '+"frontend/app.js");
  if(sha256(readFileSync(join(root,"frontend/board/presentation/group-menu.js"),'utf8').replace(/\r\n/g,'\n'))!==d1MenuHash)fail('R143B source mismatch: '+"frontend/board/presentation/group-menu.js");
  if(sha256(readFileSync(join(root,"frontend/data.js"),'utf8').replace(/\r\n/g,'\n'))!=="686df719757af46aad27a4571c6528e0b064203b3f2bfe94053c1b27394f9749")fail('R143B source mismatch: '+"frontend/data.js");
  if(sha256(readFileSync(join(root,"frontend/board/services/recovery-history.js"),'utf8').replace(/\r\n/g,'\n'))!=="a547728819bd353d262cd00deacf65bb8d566b096ec5b2aa8d9ab268c127ff19")fail('R143B source mismatch: '+"frontend/board/services/recovery-history.js");
  if(sha256(readFileSync(join(root,"frontend/board/presentation/board-archive-history.js"),'utf8').replace(/\r\n/g,'\n'))!=="d122d2e90e50cb056b19d4ce028f8c2fd652343e715db0cb81f8ef3e223650e8")fail('R143B source mismatch: '+"frontend/board/presentation/board-archive-history.js");
  if(sha256(readFileSync(join(root,"frontend/board/acceptance/group-menu-revision126.test.mjs"),'utf8').replace(/\r\n/g,'\n'))!=="cbb101572919096215acb55177f56bf4937a1b5a7689868bfff5be32ad0f7e13")fail('R143B source mismatch: '+"frontend/board/acceptance/group-menu-revision126.test.mjs");
  if(sha256(readFileSync(join(root,'release','r143b',"r143b-smoke.sql")))!=="23950fd2e024b3ec4a2cb535d1a51d1629b322d07465a861da08172563bda989")fail('R143B SQL checksum mismatch: '+"r143b-smoke.sql");
  if(sha256(readFileSync(join(root,'release','r143b',"r143b-local-recovery.sql")))!=="189dc7c8944a25539d79013dfc474ea1d3670c738c42e32d96aad5fb9f7b95f6")fail('R143B SQL checksum mismatch: '+"r143b-local-recovery.sql");
  if(sha256(readFileSync(join(root,"frontend/app.js"),'utf8').replace(/\r\n/g,'\n'))!==d1AppHash)fail('R143C source mismatch: '+"frontend/app.js");
  if(sha256(readFileSync(join(root,"frontend/data.js"),'utf8').replace(/\r\n/g,'\n'))!=="686df719757af46aad27a4571c6528e0b064203b3f2bfe94053c1b27394f9749")fail('R143C source mismatch: '+"frontend/data.js");
  if(sha256(readFileSync(join(root,"frontend/board/services/recovery-history.js"),'utf8').replace(/\r\n/g,'\n'))!=="a547728819bd353d262cd00deacf65bb8d566b096ec5b2aa8d9ab268c127ff19")fail('R143C source mismatch: '+"frontend/board/services/recovery-history.js");
  if(sha256(readFileSync(join(root,"frontend/board/acceptance/group-menu-revision126.test.mjs"),'utf8').replace(/\r\n/g,'\n'))!=="cbb101572919096215acb55177f56bf4937a1b5a7689868bfff5be32ad0f7e13")fail('R143C source mismatch: '+"frontend/board/acceptance/group-menu-revision126.test.mjs");
  if(sha256(readFileSync(join(root,"frontend/board/acceptance/revision143b.test.mjs"),'utf8').replace(/\r\n/g,'\n'))!=="8db74cd054a6cd7ae7b1589bcfaa502f47abc8476853e6f87eb0135aa4ef7024")fail('R143C source mismatch: '+"frontend/board/acceptance/revision143b.test.mjs");
  if(sha256(readFileSync(join(root,"frontend/board/presentation/group-menu.js"),'utf8').replace(/\r\n/g,'\n'))!==d1MenuHash)fail('R143C source mismatch: '+"frontend/board/presentation/group-menu.js");
  if(sha256(readFileSync(join(root,"frontend/board/presentation/board-archive-history.js"),'utf8').replace(/\r\n/g,'\n'))!=="d122d2e90e50cb056b19d4ce028f8c2fd652343e715db0cb81f8ef3e223650e8")fail('R143C source mismatch: '+"frontend/board/presentation/board-archive-history.js");
  if(sha256(readFileSync(join(root,'release','r143c',"r143c-local-group.sql")))!=="827ce61e23fa1e335309d7b075d2338cbf05dfec7edeb56a88a42ef6c65cd02b")fail('R143C SQL checksum mismatch: '+"r143c-local-group.sql");
  if(sha256(readFileSync(join(root,'release','r143c',"r143c-smoke.sql")))!=="fce1c48953aa2a871e82e644d1e56cba37af6bedd38b781a1933ce07ce66cf7f")fail('R143C SQL checksum mismatch: '+"r143c-smoke.sql");
  if (process.argv.includes('--source-only')) {
    console.log(JSON.stringify({status:'SOURCE_ONLY_PASS',frozen_active_versions:plan.versions.length,reconciled_active_versions:487,pending_sql_files:plan.pending.length,recovered_version:'20261213101123',candidate_a_source_verified:true,candidate_s_source_verified:true,candidate_b_source_verified:true,column_description_candidates_verified:true,metadata_smoke_source_verified:true,browser_helper_verified:true,frontend_source_verified:true,readback_contract_verified:true,column_menu_css_source_verified:true,build_diagnostic_source_verified:true,denial_contract_verified:true,runtime_verified:false},null,2));
    process.exit(0);
  }
  // Fail before replay if the local V11 or Chrome prerequisites are missing.
  if(!process.env.R142_BROWSER_EXE||!existsSync(process.env.R142_BROWSER_EXE))fail('Set R142_BROWSER_EXE to the verified Chrome executable before starting V13F.');
  const v12Lock=JSON.parse(readFileSync(join(root,'package-lock.json'),'utf8'));
  for(const [p,v] of Object.entries({'reamkit':'1.37.1','cross-spawn':'7.1.1','minimatch':'11.0.10','fast-xml-parser':'5.12.1'})){
    if(v12Lock.packages['node_modules/'+p]?.version!==v||JSON.parse(readFileSync(join(root,'node_modules',p,'package.json'),'utf8')).version!==v)fail('V11 dependency version mismatch: '+p);
  }
  if(JSON.parse(readFileSync(join(root,'artifacts','r142-npm-audit-v11.json'),'utf8').replace(/^\uFEFF/,''))?.metadata?.vulnerabilities?.total!==0)fail('V11 clean audit evidence required.');
  if (process.env.DOCKER_HOST || process.env.DOCKER_CONTEXT) fail('Unset DOCKER_HOST and DOCKER_CONTEXT; use the local Docker Desktop context.');
  const context=run('docker',['context','show'],'Verify local Docker Desktop context',{stdio:'pipe'}).stdout.trim();
  if(context!=='desktop-linux') fail('Expected local desktop-linux Docker context, got '+context);
  for (const [args,label] of [[['ps','-a','--format','{{.Names}}'],'Check for existing replay containers'],[['volume','ls','--format','{{.Name}}'],'Check for existing replay volumes']]) {
    const names=run('docker',args,label,{stdio:'pipe'}).stdout.split(/\r?\n/).filter(Boolean);
    if(names.some(n=>n.endsWith('_'+projectId))) fail('Existing disposable replay resources detected; inspect them before starting.');
  }
  workdir = createWorkdir(source);
  run('npx', ['--yes', 'supabase@' + cliVersion, '--version'], 'Verify pinned Supabase CLI', { stdio: 'pipe' });
  run('docker', ['info', '--format', '{{.ServerVersion}}'], 'Verify disposable Docker runtime', { stdio: 'pipe' });
  // Mark the stack as potentially started before invoking the CLI. A migration
  // failure can occur after Docker services are created but before "start"
  // returns successfully; finally must still attempt an explicit stop.
  stackStarted = true;
  // R142 Windows retry: the checkpoint checks use direct PostgreSQL queries.
  // Avoid optional analytics/Edge/Studio service startup on Windows; do not
  // expose the Docker daemon over unauthenticated TCP or bypass health checks.
  cli(workdir, ['start', '--exclude', 'logflare,vector,edge-runtime,studio'], 'Start disposable Supabase PostgreSQL 17 stack (without analytics, Edge Runtime or Studio) and replay historical migrations');

  const localLedger = readPsql(container,
    "select string_agg(version, ',' order by version) from supabase_migrations.schema_migrations where version ~ '^[0-9]{14}$'",
    'Verify complete replay migration ledger');
  const expectedVersions = [baselineVersion, defaultPrivilegesFixtureVersion, preconditionFixtureVersion, fixtureVersion, frtFixtureVersion, frtAclFixtureVersion, boardConfigFixtureVersion, ot01FixtureVersion, gps03FixtureVersion, live01FixtureVersion, boardFixtureVersion, historicalAuthFixtureVersion, boardTimestampFixtureVersion, mrhBoardFixtureVersion, dbCpu12FixtureVersion, nativeBoardFixtureVersion, tl03SharedHelperResetVersion, toolTraceabilityPersonnelPre03aVersion, frtMembershipCatalogDeltaVersion, productionRoutineCatalogFixtureVersion, ...source.migrationVersions.filter(version => !source.ledgerOnlyVersions.includes(version))].sort();
  const expectedLedger = expectedVersions.join(',');
  if (localLedger !== expectedLedger) fail('Complete local migration ledger mismatch. Expected ' + expectedVersions.length + ' ordered versions, got ' + (localLedger ? localLedger.split(',').length : 0) + '.');

  const postgresVersion = readPsql(container, "select current_setting('server_version')", 'Verify PostgreSQL version');
  if (!postgresVersion.startsWith('17.')) fail('Replay runtime is not PostgreSQL 17: ' + postgresVersion);

  if (cumulativeReplay) {
    // These are observed catalog differences, not invented production migration
    // statements. Reconstruct them only on the isolated historical replay.
    const fixture = readFileSync(join(root, source.observedCatalogFixture.file));
    run('docker', ['exec', '-i', container, 'psql', '-X', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1'],
      'Reconcile observed live catalog definitions in disposable replay', { stdio: 'pipe', input: fixture });
  }
  const actualFingerprint = readFingerprint(container);
  const actualObjects = readObjectInventory(container);
  const objectInventoryPath = join(root, 'artifacts', 'cp-tt-crm-02a8-replay-objects.json');
  mkdirSync(join(root, 'artifacts'), { recursive: true });
  writeFileSync(objectInventoryPath, JSON.stringify(actualObjects, null, 2) + '\n', 'utf8');
  const objectInventoryHash = sha256(readFileSync(objectInventoryPath));
  const comparison = compareFingerprints(source.productionFingerprint, actualFingerprint);
  const objectInventoryComparison = cumulativeReplay
    ? compareCompactObjectInventory(source.productionObjectInventory, actualObjects, readCompactObjectDigest(container))
    : compareObjectInventories(source.productionObjectInventory, actualObjects);
  let candidateEvidence = null;
  if (cumulativeReplay) {
    if (!comparison.passed || !objectInventoryComparison.passed) {
      candidateEvidence = {status: 'BLOCKED', reason: 'Pre-candidate production baseline parity failed.'};
    } else {
      try {
        candidateEvidence = applyCumulativeCandidate(workdir, container, source, actualObjects, expectedLedger);
      } catch (error) {
        candidateEvidence = {status: 'FAIL', error: String(error && (error.stack || error))};
      }
    }
  }
  resultArtifact = {
    checkpoint: 'CP-TT-CRM-02A.8',
    status: comparison.passed && objectInventoryComparison.passed && (!cumulativeReplay || candidateEvidence.status === 'PASS') ? 'PASS' : 'FAIL',
    generated_at: new Date().toISOString(),
    runtime: { supabase_cli: cliVersion, postgres: postgresVersion, project_id: projectId, migration_ledger: localLedger },
    source: {
      m45_baseline_sha256: source.baselineHash,
      m45_baseline_bytes: source.baselineBytes,
      m45_baseline_lines: source.baselineLines,
      synthetic_baseline_version: baselineVersion,
      synthetic_precondition_fixture_version: preconditionFixtureVersion,
      synthetic_precondition_fixture_sha256: source.preconditionFixtureHash,
      synthetic_identity_fixture_version: fixtureVersion,
      synthetic_identity_fixture_sha256: source.fixtureHash,
      synthetic_frt_cleanup_fixture_version: frtFixtureVersion,
      synthetic_frt_cleanup_fixture_sha256: source.frtFixtureHash,
      synthetic_frt_acl_fixture_version: frtAclFixtureVersion,
      synthetic_frt_acl_fixture_sha256: source.frtAclFixtureHash,
      synthetic_board_config_fixture_version: boardConfigFixtureVersion,
      synthetic_board_config_fixture_sha256: source.boardConfigFixtureHash,
      synthetic_ot01_fixture_version: ot01FixtureVersion,
      synthetic_ot01_fixture_sha256: source.ot01FixtureHash,
      synthetic_gps03_fixture_version: gps03FixtureVersion,
      synthetic_gps03_fixture_sha256: source.gps03FixtureHash,
      synthetic_live01_fixture_version: live01FixtureVersion,
      synthetic_live01_fixture_sha256: source.live01FixtureHash,
      synthetic_canonical_tradelink_board_fixture_version: boardFixtureVersion,
      synthetic_canonical_tradelink_board_fixture_sha256: source.boardFixtureHash,
      synthetic_historical_auth_fixture_version: source.historicalAuthFixtureVersion,
      synthetic_historical_auth_fixture_sha256: source.historicalAuthFixtureHash,
      historical_auth_function_md5: source.historicalAuthFunctionMd5,
      synthetic_default_privileges_fixture_version: source.defaultPrivilegesFixtureVersion,
      synthetic_default_privileges_fixture_sha256: source.defaultPrivilegesFixtureHash,
      synthetic_board_timestamp_fixture_version: source.boardTimestampFixtureVersion,
      synthetic_board_timestamp_fixture_sha256: source.boardTimestampFixtureHash,
      board_timestamp_function_md5_before: source.boardTimestampFunctionMd5Before,
      board_timestamp_function_md5_after: source.boardTimestampFunctionMd5After,
      synthetic_mrh_board_fixture_version: source.mrhBoardFixtureVersion,
      synthetic_mrh_board_fixture_sha256: source.mrhBoardFixtureHash,
      synthetic_db_cpu_12_fixture_version: source.dbCpu12FixtureVersion,
      synthetic_db_cpu_12_fixture_sha256: source.dbCpu12FixtureHash,
      synthetic_native_board_fixture_version: source.nativeBoardFixtureVersion,
      synthetic_native_board_fixture_sha256: source.nativeBoardFixtureHash,
      synthetic_tl03_shared_helper_reset_version: source.tl03SharedHelperResetVersion,
      synthetic_tl03_shared_helper_reset_sha256: source.tl03SharedHelperResetHash,
      synthetic_tool_traceability_personnel_pre03a_version: source.toolTraceabilityPersonnelPre03aVersion,
      synthetic_tool_traceability_personnel_pre03a_sha256: source.toolTraceabilityPersonnelPre03aHash,
      synthetic_frt_membership_catalog_delta_fixture_version: source.frtMembershipCatalogDeltaVersion,
      synthetic_frt_membership_catalog_delta_fixture_sha256: source.frtMembershipCatalogDeltaHash,
      synthetic_production_routine_catalog_fixture_version: source.productionRoutineCatalogFixtureVersion,
      synthetic_production_routine_catalog_fixture_sha256: source.productionRoutineCatalogFixtureHash,
      synthetic_production_routine_catalog_fixture_routine_count: source.productionRoutineCatalogFixtureRoutineCount,
      replayed_version_count: source.migrationCount + 20,
      production_migration_count: source.productionMigrationCount,
      replayable_production_migration_count: source.migrationCount,
      production_applied_only_archive_count: source.appliedOnlyArchiveCount,
      production_applied_only_versions_not_replayed: source.excludedAppliedOnlyVersions,
      production_ledger_only_versions_not_replayed: source.ledgerOnlyVersions,
      observed_catalog_fixture: source.observedCatalogFixture,
      migration_source_manifest_sha256: source.migrationSourceManifestHash,
      first_production_migration: source.firstVersion,
      latest_production_migration: source.latestVersion,
      migration_set_sha256: source.migrationSetSha256,
      production_object_identity_count: source.objectIdentityCount,
      production_object_identity_sha256: source.objectIdentityHash,
      object_identity_sql_sha256: source.objectIdentitySqlHash,
    },
    production_fingerprint_sha256: source.productionFingerprintSha256,
    replay_fingerprint: actualFingerprint,
    replay_object_inventory: {
      path: 'artifacts/cp-tt-crm-02a8-replay-objects.json',
      object_count: actualObjects.length,
      sha256: objectInventoryHash,
    },
    fingerprint_comparison: comparison,
    object_inventory_comparison: objectInventoryComparison,
    ...(cumulativeReplay ? { cumulative_candidate: candidateEvidence } : {}),
    safety: {
      production_database_modified: false,
      production_rows_exported: false,
      production_credentials_used: false,
      secrets_exported: false,
      existing_local_worktree_modified: false,
      model_training_or_gradient_descent_introduced: false,
    },
  };

  mkdirSync(join(root, 'artifacts'), { recursive: true });
  writeFileSync(artifactPath, JSON.stringify(resultArtifact, null, 2) + '\n', 'utf8');

  if (process.env.GITHUB_STEP_SUMMARY) {
    const rows = Object.entries(source.productionFingerprint.totals).sort()
      .map(([name, count]) => '| ' + name + ' | ' + count + ' |');
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, [
      '## CP-TT-CRM-02A.8 replay result',
      '',
      '- **Status:** ' + resultArtifact.status,
      '- **PostgreSQL:** ' + postgresVersion,
      '- **M45 baseline SHA-256:** ' + source.baselineHash,
      '- **Production migrations replayed:** ' + source.migrationCount + ' replayable SQL files (' + source.productionMigrationCount + ' production ledger versions)',
      '- **Applied-only reconciliation:** ' + source.appliedOnlyArchiveCount + ' archives verified; unreplayed duplicate versions: ' + (source.excludedAppliedOnlyVersions.join(', ') || 'none'),
      '- **Recorded ledger-only versions (no executable SQL evidence):** ' + (source.ledgerOnlyVersions.join(', ') || 'none'),
      '- **Local migration ledger:** ' + expectedVersions.length + ' exact ordered versions verified (M45 + 19 disposable fixtures + replayable production migrations)',
      '- **Production schema fingerprint parity:** ' + (comparison.passed ? 'PASS' : 'FAIL'),
      '- **Production/replay object identity parity:** ' + (objectInventoryComparison.passed ? 'PASS' : 'FAIL'),
      '- **Object identities:** ' + objectInventoryComparison.actual_count + ' replayed / ' + objectInventoryComparison.expected_count + ' production; ' +
        (cumulativeReplay ? 'ordered identity SHA-256 ' + (objectInventoryComparison.passed ? 'matches' : 'differs')
          : 'missing ' + objectInventoryComparison.missing.length + ', extra ' + objectInventoryComparison.extra.length + ', changed definitions ' + objectInventoryComparison.changed.length),
      ...(cumulativeReplay ? [
        '- **Cumulative candidate:** ' + candidateEvidence.status,
        '- **Unapplied repository migrations excluded:** ' + source.unappliedRepositoryVersions.join(', ')
      ] : []),
      '- **Production database modified:** No',
      '',
      '| Schema object | Count |',
      '|---|---:|',
      ...rows,
      '',
      comparison.differences.length === 0
        ? 'No fingerprint differences.'
        : comparison.differences.map((item) => '- ' + item.key + ' differs').join('\n'),
      '',
    ].join('\n') + '\n');
  }

  if (!comparison.passed || !objectInventoryComparison.passed) fail('Production/replay schema parity mismatch. Fingerprints: ' + JSON.stringify(comparison.differences) + '; object identities: ' + JSON.stringify(objectInventoryComparison));
  if (cumulativeReplay && candidateEvidence.status !== 'PASS') fail('Cumulative forward migration not certified: ' + JSON.stringify(candidateEvidence));
  extendCurrentBaseline(workdir, container, source, expectedLedger);
  reconcileAndTestA(workdir,container,source);
  testIntegratedSB(container);
  testV13ColumnDescriptions(container);
  testR143BRecovery(container);
  testR143CRecovery(container);
  testR143D1(container);
  await runR142SignedBrowser({root,workdir,container});
  if (lrmLifecycleAcceptance) {
    if (!cumulativeReplay || inventoryReplay || container !== 'supabase_db_cp-tt-crm-02a8-replay')
      fail('CP-TT-LRM lifecycle acceptance requires the isolated cumulative TimeTracker M45 replay.');

    // The Dec 5 M45 baseline intentionally predates the Dec 11 Leave Manager
    // role migrations. Apply the exact LRM production contract only after
    // M45/production schema parity has already been measured and passed.
    const overlay = buildLrmLifecycleOverlay();
    run(
      'docker',
      ['exec', '-i', container, 'psql', '-X', '-q', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1'],
      'Apply current Leave Manager production contract to disposable replay only',
      { stdio: 'pipe', input: overlay.sql }
    );

    const fixture = readFileSync(lrmLifecycleFixturePath);
    const fixtureResult = run(
      'docker',
      ['exec', '-i', container, 'psql', '-X', '-qAt', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1'],
      'Run synthetic Leave Manager filing, approval, rejection and balance acceptance (disposable replay only)',
      { stdio: 'pipe', input: fixture }
    );
    const fixtureOutput = (fixtureResult.stdout || '').trim();
    if (!fixtureOutput.includes('CP_TT_LRM_LIFECYCLE_PASS'))
      fail('CP-TT-LRM lifecycle fixture did not emit its pass marker. Output: ' + fixtureOutput);

    lrmLifecycleEvidence = {
      status: 'PASS',
      fixture_path: 'supabase/tests/m45-replay/fixtures/cp_tt_lrm_lifecycle_disposable_acceptance.sql',
      fixture_sha256: sha256(fixture),
      production_overlay_sha256: overlay.sha256,
      production_overlay_migrations: overlay.source_migrations,
      synthetic_only: true,
      synthetic_accounts_created: 2,
      transaction_rollback_verified: true,
      production_database_modified: false,
      production_credentials_used: false,
      session_tokens_used: false,
      scenarios: [
        'Employee self-filing and retry idempotency',
        'HR delegated filing and retry idempotency',
        'HR balance allocation and retry idempotency',
        'HR paid approval and exactly one credit deduction',
        'HR rejection with required feedback and no additional deduction',
        'Decision idempotency, history, ledger and employee notifications',
        'Employee and HR snapshot contracts',
        'Post-rollback fixture residue check'
      ],
      model_training_or_gradient_descent_introduced: false
    };
    resultArtifact.lrm_lifecycle_acceptance = lrmLifecycleEvidence;
    writeFileSync(artifactPath, JSON.stringify(resultArtifact, null, 2) + '\n', 'utf8');
    if (process.env.GITHUB_STEP_SUMMARY) {
      appendFileSync(process.env.GITHUB_STEP_SUMMARY, [
        '## CP-TT-LRM-ACCEPTANCE-01A.3 synthetic lifecycle result',
        '',
        '- **Status:** PASS',
        '- **Runtime:** disposable PostgreSQL 17 M45 replay only',
        '- **Production LRM contract overlay:** exact LRM helper/trigger section from 20261211105626 plus full 20261211111644, 20261211112609 and 20261211114230 migrations',
        '- **Overlay timing:** after the historical M45 production schema parity comparison',
        '- **Scenarios:** employee self-filing, HR delegated filing, paid approval, rejection feedback, balance accounting, idempotency, notifications and snapshots',
        '- **Rollback:** verified; synthetic users/workspace/requests/balances/history/ledger/notifications did not persist',
        '- **Production database modified:** No',
        '- **Production credentials or session tokens used:** No',
        ''
      ].join('\n') + '\n');
    }
    console.log(fixtureOutput);
  }

  if (process.env.CP_PL_PDE_NATIVE_REPLAY === '1') {
    if (process.env.CI !== 'true' || process.env.GITHUB_ACTIONS !== 'true') fail('Native replay requires disposable GitHub CI.');
    const sql = readFileSync(join(root, 'supabase/migration-candidates/project-leads-foundation.sql'));
    if (sha256(sql) !== '238f77d146b8a4dcee7fd6d9bda38654cf41a3c837db40682bd0be4ffd69309b') fail('Project Leads foundation digest mismatch.');
    // Background cron launches advance cron.runid_seq independently of the
    // candidates. Quiesce only the disposable CI stack, preserving all records,
    // schedules and sequence values in the strict before/after comparison.
    if (inventoryReplay || keepStack || container !== 'supabase_db_cp-tt-crm-02a8-replay')
      fail('Project Leads replay requires an isolated, automatically removed stack.');
    const cronAdmin = ['exec', container, 'psql', '-X', '-U', 'supabase_admin', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-Atqc'];
    run('docker', [...cronAdmin, "ALTER SYSTEM SET cron.launch_active_jobs = 'off'"], 'Pause disposable cron job launches', { stdio: 'pipe' });
    run('docker', [...cronAdmin, 'SELECT pg_reload_conf()'], 'Reload disposable cron configuration', { stdio: 'pipe' });
    let cronStable = false;
    const cronState = "SELECT current_setting('cron.launch_active_jobs') || ':' || last_value::text || ':' || is_called::text FROM cron.runid_seq";
    const cronRuns = "SELECT count(*) FROM cron.job_run_details WHERE status IN ('starting','connecting','sending','running')";
    for (let attempt = 0; attempt < 10; attempt++) {
      const first = readPsql(container, cronState, 'Read disposable cron state');
      readPsql(container, 'SELECT pg_sleep(2)', 'Allow disposable cron launcher and running jobs to settle');
      const second = readPsql(container, cronState, 'Confirm disposable cron state');
      const running = readPsql(container, cronRuns, 'Verify no active disposable cron runs');
      if (first.startsWith('off:') && first === second && running === '0') {
        cronStable = true;
        break;
      }
    }
    if (!cronStable) fail('Disposable cron jobs did not quiesce before strict CRM comparison.');
    console.log('PROJECT_LEADS_DISPOSABLE_CRON_QUIESCENT');
    const args = ['exec', container, 'pg_dump', '-U', 'postgres', '-d', 'postgres', '--exclude-schema=project_leads'];
    const before = run('docker', args, 'Capture disposable CRM schema and records', { stdio: 'pipe' }).stdout.replace(/^\\(?:un)?restrict .*$/gm,'');
    run('docker', ['exec','-i',container,'psql','-X','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1'], 'Apply qualified private foundation on replay only', { stdio:'pipe', input:sql });
    const after = run('docker', args, 'Verify unchanged disposable CRM schema and records', { stdio:'pipe' }).stdout.replace(/^\\(?:un)?restrict .*$/gm,'');
    if (before !== after) fail('Project Leads candidate altered existing CRM schema or records.');
    const tables=readPsql(container,"select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='project_leads' and c.relkind='r' and c.relrowsecurity",'Verify private Project Leads tables');
    if(tables!=='55') fail('Project Leads private table count mismatch.');
    // Install both signed candidates against real retained CRM helper definitions.
    for (const file of ['project-leads-signed-registry.sql','project-leads-access-management.sql']) {
      run('docker',['exec','-i',container,'psql','-X','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1'],'Apply '+file+' in disposable replay',{stdio:'pipe',input:readFileSync(join(root,'supabase/migration-candidates',file))});
    }
    const functions=readPsql(container,"select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'project_leads_%_v1'",'Verify fifteen new signed RPCs');
    if(functions!=='15') fail('Expected fifteen Project Leads RPCs.');
    // Certified launch configuration: run twice to prove idempotence, then assert exact source values.
    for (const file of ['supabase/migration-candidates/project-leads-launch-configuration.sql','supabase/migration-candidates/project-leads-launch-configuration.sql','supabase/tests/project-leads/launch-configuration-acceptance.sql']) {
      run('docker',['exec','-i',container,'psql','-X','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1'],'Qualify '+file+' in disposable replay',{stdio:'pipe',input:readFileSync(join(root,file))});
    }
    run('docker',['exec','-i',container,'psql','-X','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1'],'Qualify native intake candidate in disposable replay',{stdio:'pipe',input:readFileSync(join(root,'supabase/migration-candidates/project-leads-native-intake.sql'))});
    const intakeFunctions=readPsql(container,"select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'project_leads_%_v1'",'Verify eighteen candidate RPCs');
    if(intakeFunctions!=='18') fail('Expected eighteen Project Leads RPCs after inactive intake candidate.');
    run('docker',['exec','-i',container,'psql','-X','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1'],'Qualify native lifecycle candidate in disposable replay',{stdio:'pipe',input:readFileSync(join(root,'supabase/migration-candidates/project-leads-native-lifecycle.sql'))});
    const lifecycleFunctions=readPsql(container,"select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'project_leads_%_v1'",'Verify twenty-one candidate RPCs');
    if(lifecycleFunctions!=='21') fail('Expected twenty-one Project Leads RPCs after inactive lifecycle candidate.');
    run('docker',['exec','-i',container,'psql','-X','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1'],'Qualify client detail projection candidate in disposable replay',{stdio:'pipe',input:readFileSync(join(root,'supabase/migration-candidates/project-leads-client-detail-projection.sql'))});
    run('docker',['exec','-i',container,'psql','-X','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1'],'Qualify engineering foundation candidate in disposable replay',{stdio:'pipe',input:readFileSync(join(root,'supabase/migration-candidates/project-leads-engineering-foundation.sql'))});
    const engineeringFunctions=readPsql(container,"select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'project_leads_%_v1'",'Verify twenty-four candidate RPCs');
    if(engineeringFunctions!=='24') fail('Expected twenty-four Project Leads RPCs after inactive engineering candidate.');
    console.log('PROJECT_LEADS_ENGINEERING_REPLAY_INSTALLED');
    run('docker',['exec','-i',container,'psql','-X','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1'],'Qualify engineering lifecycle candidate in disposable replay',{stdio:'pipe',input:readFileSync(join(root,'supabase/migration-candidates/project-leads-engineering-lifecycle.sql'))});
    const engineeringLifecycleFunctions=readPsql(container,"select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'project_leads_%_v1'",'Verify thirty-one candidate RPCs');
    if(engineeringLifecycleFunctions!=='31') fail('Expected thirty-one Project Leads RPCs after inactive engineering lifecycle candidate.');
    console.log('PROJECT_LEADS_ENGINEERING_LIFECYCLE_REPLAY_INSTALLED');
    run('docker',['exec','-i',container,'psql','-X','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1'],'Qualify BOQ read candidate in disposable replay',{stdio:'pipe',input:readFileSync(join(root,'supabase/migration-candidates/project-leads-boq-read.sql'))});
    const boqFunctions=readPsql(container,"select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'project_leads_%_v1'",'Verify thirty-three candidate RPCs');
    if(boqFunctions!=='33') fail('Expected thirty-three Project Leads RPCs after inactive BOQ read candidate.');
    console.log('PROJECT_LEADS_BOQ_READ_REPLAY_INSTALLED');
    run('docker',['exec','-i',container,'psql','-X','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1'],'Qualify BOQ lifecycle candidate in disposable replay',{stdio:'pipe',input:readFileSync(join(root,'supabase/migration-candidates/project-leads-boq-line-lifecycle.sql'))});
    const boqWriteFunctions=readPsql(container,"select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'project_leads_%_v1'",'Verify thirty-four candidate RPCs');
    if(boqWriteFunctions!=='34') fail('Expected thirty-four Project Leads RPCs after inactive BOQ lifecycle candidate.');
    console.log('PROJECT_LEADS_BOQ_WRITE_REPLAY_INSTALLED');
    run('docker',['exec','-i',container,'psql','-X','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1'],'Qualify BOQ commercial candidate in disposable replay',{stdio:'pipe',input:readFileSync(join(root,'supabase/migration-candidates/project-leads-boq-commercial.sql'))});
    const boqCommercialFunctions=readPsql(container,"select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'project_leads_%_v1'",'Verify thirty-five candidate RPCs');
    if(boqCommercialFunctions!=='35') fail('Expected thirty-five Project Leads RPCs after inactive BOQ commercial candidate.');
    console.log('PROJECT_LEADS_BOQ_COMMERCIAL_REPLAY_INSTALLED');
    run('docker',['exec','-i',container,'psql','-X','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1'],'Qualify BOQ bulk candidate in disposable replay',{stdio:'pipe',input:readFileSync(join(root,'supabase/migration-candidates/project-leads-boq-bulk.sql'))});
    const boqBulkFunctions=readPsql(container,"select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'project_leads_%_v1'",'Verify thirty-seven candidate RPCs');
    if(boqBulkFunctions!=='37') fail('Expected thirty-seven Project Leads RPCs after inactive BOQ bulk candidate.');
    console.log('PROJECT_LEADS_BOQ_BULK_REPLAY_INSTALLED');
    run('docker',['exec','-i',container,'psql','-X','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1'],'Qualify catalog candidate in disposable replay',{stdio:'pipe',input:readFileSync(join(root,'supabase/migration-candidates/project-leads-catalog.sql'))});
    const catalogFunctions=readPsql(container,"select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'project_leads_%_v1'",'Verify forty-one candidate RPCs');
    if(catalogFunctions!=='41') fail('Expected forty-one Project Leads RPCs after inactive catalog candidate.');
    console.log('PROJECT_LEADS_CATALOG_REPLAY_INSTALLED');
    run('docker',['exec','-i',container,'psql','-X','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1'],'Qualify RFQ M2 candidate in disposable replay',{stdio:'pipe',input:readFileSync(join(root,'supabase/migration-candidates/project-leads-rfq.sql'))});
    const rfqFunctions=readPsql(container,"select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'project_leads_%_v1'",'Verify forty-three candidate RPCs');
    if(rfqFunctions!=='43') fail('Expected forty-three Project Leads RPCs after inactive RFQ candidate.');
    console.log('PROJECT_LEADS_RFQ_M2_REPLAY_INSTALLED');
    const priorRfqFingerprintQuery="select md5(string_agg(p.oid::regprocedure::text||pg_get_functiondef(p.oid)||coalesce(p.proacl::text,''),'' order by p.oid::regprocedure::text)) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'project_leads_%_v1' and p.proname<>'project_leads_rfq_reply_v1'";
    const priorRfqFingerprint=readPsql(container,priorRfqFingerprintQuery,'Fingerprint previous 43 candidate RPC definitions and grants');
    run('docker',['exec','-i',container,'psql','-X','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1'],'Qualify RFQ M4 reply candidate in disposable replay',{stdio:'pipe',input:readFileSync(join(root,'supabase/migration-candidates/project-leads-rfq-reply.sql'))});
    const replyFunctions=readPsql(container,"select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'project_leads_%_v1'",'Verify forty-four candidate RPCs');
    if(replyFunctions!=='44'||readPsql(container,priorRfqFingerprintQuery,'Verify previous 43 candidate RPC definitions and grants')!==priorRfqFingerprint)fail('RFQ reply candidate changed existing public RPCs.');
    console.log('PROJECT_LEADS_RFQ_M4_REPLY_REPLAY_INSTALLED');
    const documentRpcFingerprintQuery="select md5(string_agg(p.oid::regprocedure::text||pg_get_functiondef(p.oid)||coalesce(p.proacl::text,''),'' order by p.oid::regprocedure::text)) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'project_leads_%_v1'";
    const documentRpcFingerprint=readPsql(container,documentRpcFingerprintQuery,'Fingerprint all 44 public RPCs before private RFQ documents');
    run('docker',['exec','-i',container,'psql','-X','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1'],'Qualify private RFQ document candidate',{stdio:'pipe',input:readFileSync(join(root,'supabase/migration-candidates/project-leads-rfq-documents.sql'))});
    if(readPsql(container,documentRpcFingerprintQuery,'Verify all 44 public RPC definitions and grants')!==documentRpcFingerprint)fail('Private RFQ documents altered existing RPCs.');
    console.log('PROJECT_LEADS_RFQ_M4_DOCUMENT_REPLAY_INSTALLED');
    run('docker',['exec','-i',container,'psql','-X','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1'],'Qualify RFQ finalization candidate',{stdio:'pipe',input:readFileSync(join(root,'supabase/migration-candidates/project-leads-rfq-finalize.sql'))});
    const finalizationCount=readPsql(container,"select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'project_leads_%_v1'",'Verify forty-five candidate RPCs');
    if(finalizationCount!=='45'||readPsql(container,documentRpcFingerprintQuery.replace("like 'project_leads_%_v1'","like 'project_leads_%_v1' and p.proname<>'project_leads_rfq_finalize_v1'"),'Verify previous 44 RPC definitions and grants')!==documentRpcFingerprint)fail('RFQ finalization altered existing RPCs.');
    console.log('PROJECT_LEADS_RFQ_M4_FINALIZATION_REPLAY_INSTALLED');
    const comparePrior=readPsql(container,documentRpcFingerprintQuery,'Fingerprint previous 45 RPC definitions and grants');
    run('docker',['exec','-i',container,'psql','-X','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1'],'Qualify RFQ comparison candidate',{stdio:'pipe',input:readFileSync(join(root,'supabase/migration-candidates/project-leads-rfq-compare.sql'))});
    const compareCount=readPsql(container,"select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'project_leads_%_v1'",'Verify forty-six candidate RPCs');
    if(compareCount!=='46'||readPsql(container,documentRpcFingerprintQuery.replace("like 'project_leads_%_v1'","like 'project_leads_%_v1' and p.proname<>'project_leads_rfq_compare_v1'"),'Verify previous 45 RPC definitions and grants')!==comparePrior)fail('RFQ comparison altered existing RPCs.');
    console.log('PROJECT_LEADS_RFQ_M5_COMPARISON_REPLAY_INSTALLED');
    const teamPrior=readPsql(container,documentRpcFingerprintQuery,'Fingerprint preceding 46 RPC definitions and grants');
    run('docker',['exec','-i',container,'psql','-X','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1'],'Qualify native team candidate',{stdio:'pipe',input:readFileSync(join(root,'supabase/migration-candidates/project-leads-team.sql'))});
    const teamCount=readPsql(container,"select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'project_leads_%_v1'",'Verify forty-seven candidate RPCs');
    if(teamCount!=='47'||readPsql(container,documentRpcFingerprintQuery.replace("like 'project_leads_%_v1'","like 'project_leads_%_v1' and p.proname<>'project_leads_team_v1'"),'Verify previous 46 RPC definitions and grants')!==teamPrior)fail('Team candidate altered existing RPCs.');
    console.log('PROJECT_LEADS_TEAM_REPLAY_INSTALLED');
    const applyPrior=readPsql(container,documentRpcFingerprintQuery,'Fingerprint preceding 47 RPC definitions and grants');
    run('docker',['exec','-i',container,'psql','-X','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1'],'Qualify inactive atomic RFQ application',{stdio:'pipe',input:readFileSync(join(root,'supabase/migration-candidates/project-leads-rfq-apply.sql'))});
    const applyCount=readPsql(container,"select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'project_leads_%_v1'",'Verify forty-eight candidate RPCs');
    if(applyCount!=='48'||readPsql(container,documentRpcFingerprintQuery.replace("like 'project_leads_%_v1'","like 'project_leads_%_v1' and p.proname<>'project_leads_rfq_apply_v1'"),'Verify previous 47 RPC definitions and grants')!==applyPrior)fail('RFQ application altered existing RPCs.');
    console.log('PROJECT_LEADS_RFQ_M6_APPLICATION_REPLAY_INSTALLED');
    const progressPrior=readPsql(container,documentRpcFingerprintQuery,'Fingerprint preceding 48 RPC definitions and grants');
    run('docker',['exec','-i',container,'psql','-X','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1'],'Qualify inactive ACT-01 progress candidate',{stdio:'pipe',input:readFileSync(join(root,'supabase/migration-candidates/project-leads-act-01.sql'))});
    const progressCount=readPsql(container,"select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'project_leads_%_v1'",'Verify fifty candidate RPCs');
    if(progressCount!=='50'||readPsql(container,documentRpcFingerprintQuery.replace("like 'project_leads_%_v1'","like 'project_leads_%_v1' and p.proname not in ('project_leads_progress_v1','project_leads_checklist_update_v1')"),'Verify previous 48 RPC definitions and grants')!==progressPrior)fail('ACT-01 changed existing RPCs.');
    console.log('PROJECT_LEADS_ACT_01_REPLAY_INSTALLED');
    const collaborationPrior=readPsql(container,documentRpcFingerprintQuery,'Fingerprint preceding 50 RPC definitions and grants');
    run('docker',['exec','-i',container,'psql','-X','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1'],'Qualify inactive ACT-02 collaboration candidate',{stdio:'pipe',input:readFileSync(join(root,'supabase/migration-candidates/project-leads-act-02.sql'))});
    const collaborationCount=readPsql(container,"select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'project_leads_%_v1'",'Verify fifty-two candidate RPCs');
    if(collaborationCount!=='52'||readPsql(container,documentRpcFingerprintQuery.replace("like 'project_leads_%_v1'","like 'project_leads_%_v1' and p.proname not in ('project_leads_collaboration_v1','project_leads_collaboration_write_v1')"),'Verify previous 50 RPC definitions and grants')!==collaborationPrior)fail('ACT-02 changed existing RPCs.');
    console.log('PROJECT_LEADS_ACT_02_REPLAY_INSTALLED');
    const quotesPrior=readPsql(container,documentRpcFingerprintQuery,'Fingerprint preceding 52 RPC definitions and grants');
    run('docker',['exec','-i',container,'psql','-X','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1'],'Qualify inactive ACT-03 quotation candidate',{stdio:'pipe',input:readFileSync(join(root,'supabase/migration-candidates/project-leads-act-03.sql'))});
    const quotesCount=readPsql(container,"select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'project_leads_%_v1'",'Verify fifty-nine candidate RPCs');
    if(quotesCount!=='59'||readPsql(container,documentRpcFingerprintQuery.replace("like 'project_leads_%_v1'","like 'project_leads_%_v1' and p.proname not in ('project_leads_quotes_v1','project_leads_quote_preview_v1','project_leads_quote_write_v1','project_leads_quote_config_v1','project_leads_quote_draft_document_v1','project_leads_tenders_v1','project_leads_tender_write_v1')"),'Verify previous 52 RPC definitions and grants')!==quotesPrior)fail('ACT-03 changed existing RPCs.');
    console.log('PROJECT_LEADS_ACT_03_REPLAY_INSTALLED');


    // Compare the existing database after removing only the fifty-nine candidate-created
    // public wrappers in this disposable stack. The private schema is excluded.
    const remove="DROP FUNCTION "+"public.project_leads_context_v1(uuid), public.project_leads_registry_v1(uuid,integer,timestamptz,uuid,text,text), public.project_leads_clients_v1(uuid,integer,uuid,text,text), public.project_leads_configuration_v1(uuid), public.project_leads_access_snapshot_v1(uuid), public.project_leads_set_access_v1(uuid,uuid,boolean,integer), public.project_leads_role_snapshot_v1(uuid), public.project_leads_set_role_v1(uuid,uuid,text,integer), public.project_leads_registry_filtered_v1(uuid,integer,timestamptz,uuid,text,text,jsonb), public.project_leads_client_detail_v1(uuid,uuid), public.project_leads_client_records_v1(uuid,uuid,text,integer,uuid), public.project_leads_client_duplicates_v1(uuid,text,uuid), public.project_leads_write_client_v1(uuid,text,uuid,integer,jsonb), public.project_leads_write_client_child_v1(uuid,uuid,text,text,uuid,integer,jsonb), public.project_leads_merge_clients_v1(uuid,uuid,uuid,integer,integer), public.project_leads_lead_overview_v1(uuid,uuid), public.project_leads_lead_duplicates_v1(uuid,uuid,text,uuid), public.project_leads_create_lead_v1(uuid,jsonb), public.project_leads_update_lead_v1(uuid,uuid,integer,jsonb), public.project_leads_replace_assignees_v1(uuid,uuid,integer,jsonb,text), public.project_leads_change_stage_v1(uuid,uuid,integer,jsonb), public.project_leads_engineering_v1(uuid,uuid,integer,integer), public.project_leads_save_engineering_brief_v1(uuid,uuid,integer,jsonb), public.project_leads_apply_engineering_template_v1(uuid,uuid,integer,uuid), public.project_leads_create_engineering_register_v1(uuid,uuid,jsonb), public.project_leads_update_engineering_register_v1(uuid,uuid,uuid,integer,jsonb), public.project_leads_create_engineering_visit_v1(uuid,uuid,jsonb), public.project_leads_update_engineering_visit_v1(uuid,uuid,uuid,integer,jsonb), public.project_leads_create_engineering_deliverable_v1(uuid,uuid,jsonb), public.project_leads_update_engineering_deliverable_v1(uuid,uuid,uuid,integer,jsonb), public.project_leads_save_engineering_review_policy_v1(uuid,uuid,integer,boolean), public.project_leads_boq_v1(uuid,uuid,integer,integer), public.project_leads_boq_history_v1(uuid,uuid,integer,integer,uuid), public.project_leads_write_boq_v1(uuid,uuid,integer,text,uuid,integer,jsonb,uuid[]), public.project_leads_write_boq_commercial_v1(uuid,uuid,text,jsonb,integer), public.project_leads_boq_import_preview_v1(uuid,uuid,text,jsonb,boolean), public.project_leads_write_boq_bulk_v1(uuid,uuid,integer,text,text,jsonb,boolean,uuid,boolean), public.project_leads_catalog_v1(uuid,text,uuid,uuid,text,integer,integer), public.project_leads_catalog_write_v1(uuid,text,uuid,integer,jsonb), public.project_leads_catalog_import_v1(uuid,text,jsonb,boolean,boolean), public.project_leads_boq_catalog_v1(uuid,uuid,integer,uuid,boolean), public.project_leads_rfq_v1(uuid,uuid,uuid,integer,integer), public.project_leads_rfq_write_v1(uuid,text,uuid,integer,uuid,integer,uuid[],uuid[],date,text,text,uuid), public.project_leads_rfq_reply_v1(uuid,uuid,uuid,integer,jsonb), public.project_leads_rfq_finalize_v1(uuid,uuid,uuid,integer), public.project_leads_rfq_compare_v1(uuid,uuid,uuid[],uuid[]), public.project_leads_team_v1(uuid,integer,integer,text,text), public.project_leads_rfq_apply_v1(uuid,uuid,integer,text,jsonb,text), public.project_leads_progress_v1(uuid,uuid,text,integer,integer), public.project_leads_checklist_update_v1(uuid,uuid,uuid,integer,text), public.project_leads_collaboration_v1(uuid,uuid,text,text), public.project_leads_collaboration_write_v1(uuid,uuid,text,uuid,integer,jsonb), public.project_leads_quotes_v1(uuid,uuid,uuid,integer,integer,text), public.project_leads_quote_preview_v1(uuid,uuid,integer,jsonb), public.project_leads_quote_write_v1(uuid,uuid,integer,text,uuid,integer,jsonb), public.project_leads_quote_config_v1(uuid,uuid,text,jsonb), public.project_leads_quote_draft_document_v1(uuid,uuid,uuid,integer), public.project_leads_tenders_v1(uuid,uuid), public.project_leads_tender_write_v1(uuid,uuid,uuid,integer,jsonb)";;
    readPsql(container,remove,'Remove only candidate wrappers for existing-object comparison');
    const afterSigned=run('docker',args,'Compare existing CRM after signed candidates',{stdio:'pipe'}).stdout.replace(/^\\(?:un)?restrict .*$/gm,'');
    const signedComparison = describeDumpDifference(before, afterSigned);
    writeFileSync(join(root, 'artifacts', 'project-leads-signed-replay-comparison.json'),
      JSON.stringify(signedComparison, null, 2) + '\n', 'utf8');
    if(before!==afterSigned) fail('Signed candidates altered existing CRM schema or records.');
    resultArtifact.project_leads_signed_replay = { status: 'PASS', comparison: signedComparison };
    writeFileSync(artifactPath, JSON.stringify(resultArtifact, null, 2) + '\n', 'utf8');
    console.log('PROJECT_LEADS_FULL_SIGNED_REPLAY_PASS');
    console.log('PROJECT_LEADS_FULL_CRM_REPLAY_PASS');
  }
  console.log('\nCP_TT_CRM_02A_8_REPLAY_PASS');
  console.log('M45 baseline, 19 disposable fixtures, and ' + source.migrationCount + ' replayable production migrations (' + source.productionMigrationCount + ' production ledger versions) replayed.');
  console.log('Production and replay application-schema fingerprints and object identities match.');
} catch (error) {
  if (resultArtifact && lrmLifecycleAcceptance) {
    resultArtifact.status = 'FAILED';
    resultArtifact.lrm_lifecycle_acceptance = {
      status: 'FAILED',
      fixture_path: 'supabase/tests/m45-replay/fixtures/cp_tt_lrm_lifecycle_disposable_acceptance.sql',
      error: String(error && (error.stack || error)),
      production_database_modified: false,
      production_credentials_used: false,
    };
    writeFileSync(artifactPath, JSON.stringify(resultArtifact, null, 2) + '\n', 'utf8');
  }
  if (resultArtifact && process.env.CP_PL_PDE_NATIVE_REPLAY === '1') {
    resultArtifact.project_leads_signed_replay = { status: 'FAILED', error: String(error.message || error) };
    resultArtifact.status = 'FAILED';
    writeFileSync(artifactPath, JSON.stringify(resultArtifact, null, 2) + '\n', 'utf8');
  }
  if (!resultArtifact) {
    resultArtifact = {
      checkpoint: 'CP-TT-CRM-02A.8',
      status: 'FAILED',
      generated_at: new Date().toISOString(),
      error: String(error && (error.stack || error)),
      source: source ? {
        m45_baseline_sha256: source.baselineHash,
        production_migration_count: source.productionMigrationCount,
        replayable_production_migration_count: source.migrationCount,
        production_applied_only_archive_count: source.appliedOnlyArchiveCount,
        production_applied_only_versions_not_replayed: source.excludedAppliedOnlyVersions,
      } : { validation: 'Source preflight did not complete.' },
      safety: {
        production_database_modified: false,
        production_rows_exported: false,
        production_credentials_used: false,
        secrets_exported: false,
        existing_local_worktree_modified: false,
        model_training_or_gradient_descent_introduced: false,
      },
    };
    mkdirSync(join(root, 'artifacts'), { recursive: true });
    writeFileSync(artifactPath, JSON.stringify(resultArtifact, null, 2) + '\n', 'utf8');
  }
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, [
      '## CP-TT-CRM-02A.8 replay result',
      '',
      '- **Status:** FAILED',
      '- **Failure:** ' + String(error && error.message || error),
      '- **Production database modified:** No',
      '',
    ].join('\n') + '\n');
  }
  throw error;
} finally {
  if (workdir && stackStarted && !keepStack) {
    try {
      cli(workdir, ['stop', '--project-id', projectId, '--no-backup'], 'Remove disposable Supabase stack');
    } catch (cleanupError) {
      console.error('Disposable stack cleanup warning:', cleanupError);
    }
  }
  if (workdir && !keepStack) rmSync(workdir, { recursive: true, force: true });
}
