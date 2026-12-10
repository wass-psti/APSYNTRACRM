import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';

const verification=spawnSync(process.execPath,['scripts/verify-cp-db-cpu-20b-migration-ledger.mjs'],{encoding:'utf8'});

test('CP-DB-CPU-20B migration ledger and checksum verifier passes',()=>{
 assert.equal(verification.status,0,(verification.stdout||'')+(verification.stderr||''));
 assert.match(verification.stdout,/PASS: CP-DB-CPU-19A and 20A source files match their exact production migration identities/);
});

test('all dependent acceptance files and workflows use canonical migration filenames',()=>{
 const references=[
  ['frontend/tests/time-tracker-admin-migration.test.mjs','20261209085646_cp_db_cpu_19a_attendance_revision_conflict_prelock.sql','20261209040000_cp_db_cpu_19a_attendance_revision_conflict_prelock.sql'],
  ['frontend/tests/cp-db-cpu-20a-migration.test.mjs','20261209093908_cp_db_cpu_20a_workspace_context_single_resolution.sql','20261209063527_cp_db_cpu_20a_workspace_context_single_resolution.sql'],
  ['sql/tests/cp-db-cpu-20a-read-path-acceptance.sql','20261209093908_cp_db_cpu_20a_workspace_context_single_resolution.sql','20261209063527_cp_db_cpu_20a_workspace_context_single_resolution.sql'],
  ['.github/workflows/apsyntra-tt-gps01.yml','20261209085646_cp_db_cpu_19a_attendance_revision_conflict_prelock.sql','20261209040000_cp_db_cpu_19a_attendance_revision_conflict_prelock.sql'],
  ['.github/workflows/cp-db-cpu-20a.yml','20261209093908_cp_db_cpu_20a_workspace_context_single_resolution.sql','20261209063527_cp_db_cpu_20a_workspace_context_single_resolution.sql'],
  ['.github/workflows/cp-tt-crm-02a8-m45-replay.yml','20261209085646_cp_db_cpu_19a_attendance_revision_conflict_prelock.sql','20261209040000_cp_db_cpu_19a_attendance_revision_conflict_prelock.sql'],
  ['.github/workflows/cp-tt-crm-02a8-m45-replay.yml','20261209093908_cp_db_cpu_20a_workspace_context_single_resolution.sql','20261209063527_cp_db_cpu_20a_workspace_context_single_resolution.sql']
 ];
 for(const [path,canonical,obsolete] of references){
  const content=readFileSync(path,'utf8');
  assert.ok(content.includes(canonical),path+' must include '+canonical);
  assert.equal(content.includes(obsolete),false,path+' must not include '+obsolete);
 }
});
