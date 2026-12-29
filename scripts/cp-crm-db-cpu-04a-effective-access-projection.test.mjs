import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const migrationPath = 'supabase/migrations/20261229100000_cp_crm_db_cpu_04a_effective_access_projection_reuse.sql';
const migration = readFileSync(migrationPath, 'utf8');

assert.match(migration, /b55785edc5f262496a1f5e4787c5cd9e/);
assert.match(migration, /access_projection AS MATERIALIZED/);
assert.match(migration, /public\.has_module_access\(resolved\.id,v_actor\)/);
assert.match(migration, /public\.module_role_for\(resolved\.id,v_actor\)/);
assert.match(migration, /FROM access_projection;/);
assert.match(migration, /CP-CRM-DB-CPU-04A: evaluate access and role once per special module/);
assert.doesNotMatch(migration, /CREATE\s+(?:INDEX|TABLE|POLICY)\b/i);
assert.doesNotMatch(migration, /GRANT\s|REVOKE\s/i);

console.log('CP_CRM_DB_CPU_04A_SOURCE_GUARD_PASS');
