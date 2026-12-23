import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync,readdirSync} from 'node:fs';
import {join,resolve} from 'node:path';

const root=process.cwd();
const migrationDirectory=resolve(root,'supabase/migrations');
const manifest=JSON.parse(readFileSync(resolve(root,'supabase/migration-source-manifest.json'),'utf8'));
const baseline=JSON.parse(readFileSync(resolve(root,'supabase/baselines/cp-tt-ot-01d4-production-baseline-20261205.json'),'utf8'));
const mappings=[
 {version:'20261209085646',previousVersion:'20261209040000',name:'cp_db_cpu_19a_attendance_revision_conflict_prelock'},
 {version:'20261209093908',previousVersion:'20261209063527',name:'cp_db_cpu_20a_workspace_context_single_resolution'}
];
const migrationFiles=new Set(readdirSync(migrationDirectory).filter(file=>file.endsWith('.sql')));
const historicalUnapplied=new Set(baseline.unapplied_repository_versions||[]);

for(const expected of mappings){
 const entries=manifest.forward_migrations.filter(entry=>entry.name===expected.name);
 assert.equal(entries.length,1,'Expected one manifest record for '+expected.name);
 const entry=entries[0];
 assert.equal(entry.version,expected.version,'Production migration version mismatch for '+expected.name);
 assert.equal(entry.file,expected.version+'_'+expected.name+'.sql');
 assert.ok(migrationFiles.has(entry.file),'Canonical migration source is missing: '+entry.file);
 assert.equal(migrationFiles.has(expected.previousVersion+'_'+expected.name+'.sql'),false,
  'Obsolete migration filename remains: '+expected.previousVersion);
 const bytes=readFileSync(join(migrationDirectory,entry.file));
 assert.equal(bytes.length,entry.bytes,'Migration byte length changed: '+entry.file);
 assert.equal(createHash('sha256').update(bytes).digest('hex'),entry.sha256,
  'Migration SQL checksum changed: '+entry.file);
 assert.ok(historicalUnapplied.has(expected.version),
  'Historical 2026-12-05 baseline must exclude this later migration: '+expected.version);
 assert.equal(historicalUnapplied.has(expected.previousVersion),false,
  'Historical baseline must not retain the obsolete source version: '+expected.previousVersion);
 assert.ok(baseline.latest_version<expected.version,
  'Migration must remain later than the captured historical baseline: '+expected.version);
 assert.equal(baseline.migrations.some(item=>item.version===expected.version),false,
  'Historical baseline must not claim the later migration was already applied: '+expected.version);
}
assert.deepEqual(baseline.unapplied_repository_versions,[...baseline.unapplied_repository_versions].sort(),
 'Historical repository-only migration versions must remain sorted.');
console.log('PASS: CP-DB-CPU-19A and 20A source files match their exact production migration identities.');
console.log('PASS: original SQL byte lengths and SHA-256 checksums are unchanged.');
console.log('PASS: the 2026-12-05 historical replay excludes both migrations using canonical versions.');
