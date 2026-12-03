
import { appendFileSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { isCatalogFixtureOrderValid } from './m45-replay-catalog-order.mjs';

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
const projectId = 'cp-tt-crm-02a8-replay';
const root = process.cwd();
const migrationsDir = join(root, 'supabase', 'migrations');
const baselinePath = join(root, 'supabase', 'baselines', 'stage-g-m45-pre-m46-bootstrap.sql');
const defaultPrivilegesFixturePath = join(root, 'supabase', 'tests', 'm45-replay', 'fixtures', defaultPrivilegesFixtureVersion + '_cp_tt_replay_public_default_acl_alignment.sql');
const baselineManifestPath = join(root, 'supabase', 'baselines', 'stage-g-m45-pre-m46-manifest.json');
const ledgerPath = join(root, 'supabase', 'baselines', 'production-migration-ledger-20261202.json');
const migrationSourceManifestPath = join(root, 'supabase', 'migration-source-manifest.json');
const fingerprintPath = join(root, 'supabase', 'baselines', 'production-schema-fingerprint-20261202.json');
const objectIdentityPath = join(root, 'supabase', 'baselines', 'production-schema-object-identities-20261202.json');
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
const artifactPath = join(root, 'artifacts', 'cp-tt-crm-02a8-replay-result.json');
const keepStack = process.env.CP_TT_CRM_02A8_KEEP_STACK === '1';

function fail(message) {
  throw new Error(message);
}

function run(command, args, label, options = {}) {
  console.log('\n================ ' + label + ' ================');
  const result = spawnSync(command, args, {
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

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function validateSource() {
  const required = [baselinePath, baselineManifestPath, ledgerPath, migrationSourceManifestPath, fingerprintPath, objectIdentityPath, fingerprintSqlPath, objectIdentitySqlPath, defaultPrivilegesFixturePath, preconditionFixturePath, fixturePath, frtFixturePath, frtAclFixturePath, boardConfigFixturePath, ot01FixturePath, gps03FixturePath, live01FixturePath, boardFixturePath, historicalAuthFixturePath, boardTimestampFixturePath, mrhBoardFixturePath, dbCpu12FixturePath, nativeBoardFixturePath, tl03SharedHelperResetPath, toolTraceabilityPersonnelPre03aPath, frtMembershipCatalogDeltaPath, productionRoutineCatalogFixturePath];
  for (const path of required) if (!existsSync(path)) fail('Missing replay input: ' + path);

  const baseline = readFileSync(baselinePath);
  const baselineHash = sha256(baseline);
  const baselineManifest = readJson(baselineManifestPath);
  const ledger = readJson(ledgerPath);
  const migrationSourceManifest = readJson(migrationSourceManifestPath);
  const production = readJson(fingerprintPath);
  const productionObjectInventory = readJson(objectIdentityPath);
  const migrationFiles = readdirSync(migrationsDir).filter((name) => name.endsWith('.sql')).sort();
  const sourceMigrationEntries = [...(migrationSourceManifest.files || []), ...(migrationSourceManifest.forward_migrations || [])];
  const sourceMigrationByVersion = new Map();
  for (const entry of sourceMigrationEntries) {
    if (sourceMigrationByVersion.has(entry.version)) fail('Duplicate replayable migration in source manifest: ' + entry.version);
    sourceMigrationByVersion.set(entry.version, entry);
  }

  if (sourceMigrationEntries.length !== migrationFiles.length) fail('Migration source manifest file count differs from repository migration files.');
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
  if (!Array.isArray(productionObjectInventory.objects)
      || productionObjectInventory.object_count !== productionObjectInventory.objects.length
      || JSON.stringify(productionObjectInventory.schemas) !== JSON.stringify(production.fingerprint.schemas)) {
    fail('Production object-identity baseline is incomplete or uses a different application-schema scope.');
  }
  const expectedIdentityKeys = productionObjectInventory.objects.map((item) => item.category + '/' + item.schema + '/' + item.object_name);
  if (new Set(expectedIdentityKeys).size !== expectedIdentityKeys.length) fail('Production object-identity baseline contains duplicate identities.');

  const productionRoutineCatalogFixtureBytes = readFileSync(productionRoutineCatalogFixturePath);
  const productionRoutineCatalogFixtureRoutineCount = (productionRoutineCatalogFixtureBytes.toString('utf8').match(/CREATE OR REPLACE FUNCTION /g) || []).length;
  if (productionRoutineCatalogFixtureRoutineCount !== 27) fail('Production routine catalog fixture must contain exactly 27 routines.');

  return {
    baselineHash,
    baselineBytes: baseline.length,
    baselineLines: baseline.toString('utf8').split('\n').length,
    migrationCount: migrationFiles.length,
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
    objectIdentityHash: sha256(readFileSync(objectIdentityPath)),
    objectIdentitySqlHash: sha256(readFileSync(objectIdentitySqlPath)),
    objectIdentityCount: productionObjectInventory.object_count,
  };
}

function createWorkdir() {
  const workdir = mkdtempSync(join(tmpdir(), 'cp-tt-crm-02a8-'));
  const supabaseDir = join(workdir, 'supabase');
  const migrationDir = join(supabaseDir, 'migrations');
  mkdirSync(migrationDir, { recursive: true });
  writeFileSync(join(supabaseDir, 'config.toml'), [
    'project_id = "' + projectId + '"',
    '',
    '[db]',
    'major_version = 17',
    'port = 55432',
    '',
    '[db.migrations]',
    'enabled = true',
    'schema_paths = []',
    '',
    '[db.seed]',
    'enabled = false',
    'sql_paths = []',
    '',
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
  for (const fileName of readdirSync(migrationsDir).filter((name) => name.endsWith('.sql')).sort()) {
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

let source;
let workdir;
const container = 'supabase_db_' + projectId;
let stackStarted = false;
let resultArtifact;

try {
  source = validateSource();
  workdir = createWorkdir();
  run('npx', ['--yes', 'supabase@' + cliVersion, '--version'], 'Verify pinned Supabase CLI', { stdio: 'pipe' });
  run('docker', ['info', '--format', '{{.ServerVersion}}'], 'Verify disposable Docker runtime', { stdio: 'pipe' });
  // Mark the stack as potentially started before invoking the CLI. A migration
  // failure can occur after Docker services are created but before "start"
  // returns successfully; finally must still attempt an explicit stop.
  stackStarted = true;
  cli(workdir, ['start'], 'Start disposable Supabase PostgreSQL 17 stack and replay M45, historical Auth fixture, other test fixtures, and registered migrations');

  const localLedger = readPsql(container,
    "select string_agg(version, ',' order by version) from supabase_migrations.schema_migrations where version ~ '^[0-9]{14}$'",
    'Verify complete replay migration ledger');
  const expectedVersions = [baselineVersion, defaultPrivilegesFixtureVersion, preconditionFixtureVersion, fixtureVersion, frtFixtureVersion, frtAclFixtureVersion, boardConfigFixtureVersion, ot01FixtureVersion, gps03FixtureVersion, live01FixtureVersion, boardFixtureVersion, historicalAuthFixtureVersion, boardTimestampFixtureVersion, mrhBoardFixtureVersion, dbCpu12FixtureVersion, nativeBoardFixtureVersion, tl03SharedHelperResetVersion, toolTraceabilityPersonnelPre03aVersion, frtMembershipCatalogDeltaVersion, productionRoutineCatalogFixtureVersion, ...source.migrationVersions].sort();
  const expectedLedger = expectedVersions.join(',');
  if (localLedger !== expectedLedger) fail('Complete local migration ledger mismatch. Expected ' + expectedVersions.length + ' ordered versions, got ' + (localLedger ? localLedger.split(',').length : 0) + '.');

  const postgresVersion = readPsql(container, "select current_setting('server_version')", 'Verify PostgreSQL version');
  if (!postgresVersion.startsWith('17.')) fail('Replay runtime is not PostgreSQL 17: ' + postgresVersion);

  const actualFingerprint = readFingerprint(container);
  const actualObjects = readObjectInventory(container);
  const objectInventoryPath = join(root, 'artifacts', 'cp-tt-crm-02a8-replay-objects.json');
  mkdirSync(join(root, 'artifacts'), { recursive: true });
  writeFileSync(objectInventoryPath, JSON.stringify(actualObjects, null, 2) + '\n', 'utf8');
  const objectInventoryHash = sha256(readFileSync(objectInventoryPath));
  const comparison = compareFingerprints(source.productionFingerprint, actualFingerprint);
  const objectInventoryComparison = compareObjectInventories(source.productionObjectInventory, actualObjects);
  resultArtifact = {
    checkpoint: 'CP-TT-CRM-02A.8',
    status: comparison.passed && objectInventoryComparison.passed ? 'PASS' : 'FAIL',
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
      '- **Local migration ledger:** ' + expectedVersions.length + ' exact ordered versions verified (M45 + 19 disposable fixtures + replayable production migrations)',
      '- **Production schema fingerprint parity:** ' + (comparison.passed ? 'PASS' : 'FAIL'),
      '- **Production/replay object identity parity:** ' + (objectInventoryComparison.passed ? 'PASS' : 'FAIL'),
      '- **Object identities:** ' + objectInventoryComparison.actual_count + ' replayed / ' + objectInventoryComparison.expected_count + ' production; missing ' + objectInventoryComparison.missing.length + ', extra ' + objectInventoryComparison.extra.length + ', changed definitions ' + objectInventoryComparison.changed.length,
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

  if (!comparison.passed || !objectInventoryComparison.passed) fail('Production/replay schema parity mismatch. Fingerprints: ' + JSON.stringify(comparison.differences) + '; object identities: ' + JSON.stringify({ missing: objectInventoryComparison.missing, extra: objectInventoryComparison.extra, changed: objectInventoryComparison.changed }));
  console.log('\nCP_TT_CRM_02A_8_REPLAY_PASS');
  console.log('M45 baseline, 19 disposable fixtures, and ' + source.migrationCount + ' replayable production migrations (' + source.productionMigrationCount + ' production ledger versions) replayed.');
  console.log('Production and replay application-schema fingerprints and object identities match.');
  // CP-CRM-RELEASE-COORDINATION-01B.3 disposable activation preflight.
  const activationPath = join(root, 'artifacts', 'cp-ic-native-activation-preflight.json');
  const activation = { status: 'FAILED', checkpoint: 'CP-CRM-RELEASE-COORDINATION-01B.3.2', baseline_objects: actualObjects.length, applied: [], production_database_modified: false };
  try {
    const plan = readJson(join(root, 'supabase', 'migration-candidates', 'intracom-activation-01b1', 'manifest.json'));
    if (readPsql(container, "select to_regnamespace('intracom') is null", 'Verify absent INTRACOM schema') !== 't') fail('INTRACOM schema already exists');
    for (const entry of plan.migrations) {
      const sql = readFileSync(join(root, entry.source));
      if (sql.length !== entry.bytes || sha256(sql) !== entry.sha256) fail('Staged SQL checksum mismatch: ' + entry.source);
      run('docker', ['exec', '-i', container, 'psql', '-X', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1'], 'Apply disposable ' + entry.proposed_version, { stdio: 'pipe', input: sql.toString('utf8') });
      activation.applied.push({version:entry.proposed_version,sha256:entry.sha256});
    }
    const tableNames = readPsql(container, "select string_agg(c.relname, ',' order by c.relname) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='intracom' and c.relkind='r'", 'Verify eight private tables');
    const expectedTables = ['command_receipt','department_grant','group_grant','reply','resolution','thread','thread_event','thread_revision'];
    if (tableNames !== expectedTables.join(',')) fail('Unexpected INTRACOM tables: '+tableNames);
    const rpcNames = ['intracom_detail_v1','intracom_directory_v1','intracom_list_v1','intracom_participation_v1','intracom_submit_v1','intracom_toolbox_v1'];
    const rpcs = JSON.parse(readPsql(container, "select coalesce(jsonb_agg(jsonb_build_object('name',p.proname,'args',pg_get_function_identity_arguments(p.oid),'authenticated',has_function_privilege('authenticated',p.oid,'EXECUTE'),'anon',has_function_privilege('anon',p.oid,'EXECUTE'),'definer',p.prosecdef) order by p.proname),'[]') from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'intracom_%_v1'", 'Verify six RPC signatures and existing signed boundaries'));
    if (rpcs.map(r=>r.name).join(',') !== rpcNames.join(',') || rpcs.some(r=>!r.authenticated||r.anon||r.definer)) fail('Unexpected public RPC boundary');
    const viewNames = readPsql(container, "select string_agg(c.relname, ',' order by c.relname) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='intracom' and c.relkind='v'", 'Verify two private directory views');
    if(viewNames!=='directory_departments,directory_people') fail('Unexpected directory views: '+viewNames);
    const exposed = readPsql(container, "select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='intracom' and c.relkind='v' and (has_table_privilege('authenticated',c.oid,'SELECT') or has_table_privilege('anon',c.oid,'SELECT') or has_table_privilege('service_role',c.oid,'SELECT'))", 'Verify existing private view boundary');
    if(exposed!=='0') fail('Unexpected direct directory access');
    activation.views=viewNames.split(',');
    const counts = JSON.parse(readPsql(container, "select jsonb_build_object('department_grants',(select count(*) from intracom.department_grant),'group_grants',(select count(*) from intracom.group_grant),'threads',(select count(*) from intracom.thread))", 'Verify no roster or discussion seeds'));
    if (Object.values(counts).some(n=>n!==0)) fail('Unexpected roster or discussion seed');
    // Exercise the actual corrected inventory queries, not a rewritten copy.
    const after=readObjectInventory(container);
    const postFingerprint=readFingerprint(container);
    const fullInventoryResult=run('docker',['exec','-i',container,'psql','-X','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1','-At'],'Verify expanded full definition inventory',{stdio:'pipe',input:readFileSync(objectInventorySqlPath,'utf8')});
    const fullInventory=JSON.parse(fullInventoryResult.stdout.trim());
    const identityKeys=after.map(x=>x.category+'/'+x.schema+'/'+x.object_name).sort();
    const fullKeys=fullInventory.map(x=>x.category+'/'+x.schema+'/'+x.object_name).sort();
    if(JSON.stringify(identityKeys)!==JSON.stringify(fullKeys)) fail('Expanded inventory query scope differs from identity query');
    if(!postFingerprint.schemas.includes('intracom')) fail('Fingerprint scope omitted native schema');
    if(!postFingerprint.fingerprints.some(x=>x.schema==='intracom')) fail('Fingerprint omitted native objects');
    activation.schema_scope=postFingerprint.schemas;
    activation.inventory_query_count=fullInventory.length;
    activation.identity_query_count=after.length;
    activation.inventory_scope_match=true;
    const prior=compareObjectInventories({objects:actualObjects,object_count:actualObjects.length},after);
    const allowedExtra=after.filter(x=>x.schema==='intracom'||(x.schema==='public'&&x.category==='routine'&&rpcNames.some(n=>x.object_name.startsWith(n+'('))));
    if(prior.missing.length||prior.changed.length||prior.duplicate_replay.length||prior.extra.length!==allowedExtra.length) fail('Unexpected schema delta: '+JSON.stringify(prior));
    activation.tables=expectedTables;activation.rpcs=rpcs;activation.empty_seed_counts=counts;
    activation.post_activation_objects=after.length;activation.new_intracom_objects=allowedExtra.length;
    activation.missing=prior.missing;activation.changed=prior.changed;activation.extra=prior.extra;
    activation.status='PASS';
    writeFileSync(activationPath,JSON.stringify(activation,null,2)+'\n','utf8');
    console.log('CP_IC_NATIVE_ACTIVATION_PREFLIGHT_PASS',JSON.stringify({tables:expectedTables.length,rpcs:rpcs.length,existing_objects:actualObjects.length,new_objects:allowedExtra.length}));
  } catch (error) {
    activation.error=String(error && (error.stack||error));
    writeFileSync(activationPath,JSON.stringify(activation,null,2)+'\n','utf8');
    throw error;
  }




} catch (error) {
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
