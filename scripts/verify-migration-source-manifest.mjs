import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const migrationDir = resolve(root, 'supabase/migrations');
const archiveDir = resolve(root, 'supabase/applied-only');
const manifest = JSON.parse(readFileSync(resolve(root, 'supabase/migration-source-manifest.json'), 'utf8'));

assert.equal(manifest.schema_version, 1);
assert.equal(manifest.project_ref, 'jtlusodorfnyzgyuewkz');
assert.equal(manifest.remote_ledger.migration_count, 222);
assert.equal(manifest.remote_ledger.distinct_versions, 222);
assert.equal(manifest.remote_ledger.sql_statement_count, 290);
assert.equal(manifest.remote_ledger.empty_statement_sets, 0);
assert.equal(manifest.files.length, 222);

const forwardMigrations = manifest.forward_migrations || [];
const appliedOnly = manifest.applied_only || [];
const compatibilityPairs = manifest.compatibility_pairs || [];
const replayable = [
  ...manifest.files.map(entry => ({ entry, kind: 'baseline', directory: migrationDir })),
  ...forwardMigrations.map(entry => ({ entry, kind: 'forward', directory: migrationDir }))
];
const archived = appliedOnly.map(entry => ({ entry, kind: 'applied-only', directory: archiveDir }));
const records = [...replayable, ...archived];

assert.deepEqual(
  readdirSync(migrationDir).filter(name => name.endsWith('.sql')).sort(),
  replayable.map(record => record.entry.file).sort(),
  'Migration directory must match recovered baseline plus registered forward migrations'
);
assert.deepEqual(
  readdirSync(archiveDir).filter(name => name.endsWith('.sql')).sort(),
  appliedOnly.map(entry => entry.file).sort(),
  'Applied-only archive directory must match its manifest'
);

for (const entry of [...forwardMigrations, ...appliedOnly]) {
  assert.ok(entry.version > manifest.remote_ledger.last_version, 'Forward or applied-only version must follow recovered production baseline');
}

const pairByVersion = new Map();
for (const pair of compatibilityPairs) {
  assert.match(pair.version, /^\d{14}$/);
  assert.equal(pairByVersion.has(pair.version), false, 'Duplicate compatibility-pair metadata: ' + pair.version);
  pairByVersion.set(pair.version, pair);
}

const versionGroups = new Map();
for (const record of records) {
  const { entry, directory } = record;
  assert.match(entry.version, /^\d{14}$/);
  assert.equal(entry.file, entry.version + '_' + entry.name + '.sql');
  const group = versionGroups.get(entry.version) || [];
  group.push(record);
  versionGroups.set(entry.version, group);

  const path = resolve(directory, entry.file);
  assert.equal(path.startsWith(directory + sep), true, 'Migration path must remain inside its registered directory');
  const raw = readFileSync(path);
  const matchesManifest = data =>
    data.length === entry.bytes &&
    createHash('sha256').update(data).digest('hex') === entry.sha256;
  const normalized = Buffer.from(raw.toString('utf8').replace(/\r\n/g, '\n'), 'utf8');
  assert.ok(matchesManifest(raw) || matchesManifest(normalized), 'Byte length or SHA-256 mismatch: ' + entry.file);
}

let pairedVersions = 0;
for (const [version, group] of versionGroups) {
  const pair = pairByVersion.get(version);
  if (group.length === 2) {
    assert.equal(pair?.version, version, 'Duplicate migration version requires explicit compatibility metadata: ' + version);
    assert.ok(group.some(record => record.kind === 'forward'), 'Paired version must include a replayable forward source: ' + version);
    assert.ok(group.some(record => record.kind === 'applied-only'), 'Paired version must include its applied-only archive: ' + version);
    continue;
  }
  assert.equal(group.length, 1, 'Unexpected migration version collision: ' + version);
  if (group[0].kind === 'applied-only') {
    assert.ok(pair, 'Applied-only archive requires explicit compatibility metadata: ' + version);
  } else {
    assert.equal(pair, undefined, 'Compatibility metadata must not point to a replayable source version without an applied-only archive: ' + version);
  }
}

for (const [version, pair] of pairByVersion) {
  const appliedOnlyEntry = appliedOnly.find(entry => entry.version === version);
  const replayableEntry = replayable.find(record => record.entry.file === pair.replayable_file)?.entry;
  assert.ok(appliedOnlyEntry, 'Compatibility pair must reference a registered applied-only archive: ' + version);
  assert.ok(replayableEntry, 'Compatibility pair must reference a registered replayable source: ' + version);
  assert.equal(pair.name, appliedOnlyEntry.name);
  assert.equal(pair.name, replayableEntry.name);
  assert.equal(pair.applied_only_file, appliedOnlyEntry.file);
  assert.equal(pair.applied_only_sha256, appliedOnlyEntry.sha256);
  assert.equal(pair.replayable_sha256, replayableEntry.sha256);
  if (replayableEntry.version === version) {
    const group = versionGroups.get(version) || [];
    assert.equal(group.length, 2, 'Same-version compatibility pair must preserve both sources: ' + version);
  } else {
    assert.notEqual(replayableEntry.version, version, 'Cross-version archive mapping must use a distinct canonical replay version.');
    assert.equal(appliedOnlyEntry.sha256, replayableEntry.sha256, 'Cross-version applied-only SQL must exactly match its canonical replay source: ' + version);
    assert.equal((versionGroups.get(version) || []).length, 1, 'Cross-version applied-only archive must not be replayed: ' + version);
  }
  pairedVersions++;
}
assert.equal(pairByVersion.size, appliedOnly.length, 'Every applied-only archive must have exactly one explicit compatibility mapping');
const replayVersions = replayable.map(record => record.entry.version);
assert.equal(new Set(replayVersions).size, replayVersions.length, 'Replayable migration versions must remain unique');
assert.equal(manifest.files[0].version, '20260917142647');
assert.equal(manifest.files.at(-1).version, '20261115132051');

console.log('PASS: ' + manifest.files.length + ' recovered baseline and ' + forwardMigrations.length + ' forward migration files match their SHA-256 manifests.');
console.log('PASS: ' + appliedOnly.length + ' applied-only archive files match their SHA-256 manifests and remain outside replay directory.');
console.log('PASS: ' + pairedVersions + ' explicit compatibility pair(s); ' + versionGroups.size + ' unique migration versions.');
