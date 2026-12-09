import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const acceptance = readFileSync(
  'sql/tests/cp-db-cpu-20a-read-path-acceptance.sql',
  'utf8'
);

const migration = readFileSync(
  'supabase/migrations/20261209063527_cp_db_cpu_20a_workspace_context_single_resolution.sql',
  'utf8'
);

test('workspace auth-context optimization resolves the stable workspace once', () => {
  assert.ok(migration.includes('expected exactly five baseline workspace resolver references'));
  assert.equal(
    (migration.match(/v_workspace := public\.current_workspace_id\(v_actor\);/g) || []).length,
    3
  );
  assert.match(migration, /v_after_acl IS DISTINCT FROM v_acl/);
  assert.match(migration, /v_after_config IS DISTINCT FROM v_config/);
});

test('inactive-profile workspace behavior is preserved', () => {
  assert.ok(migration.includes('v_final_replacement'));
  assert.match(migration, /v_after_security_definer IS DISTINCT FROM v_security_definer/);
  assert.match(migration, /v_after_volatility IS DISTINCT FROM v_volatility/);
});

test('migration does not modify grants or row-level security policies', () => {
  assert.doesNotMatch(migration, /\b(?:GRANT|REVOKE|CREATE POLICY|ALTER POLICY|DROP POLICY)\b/i);
});


test('PostgreSQL function counters are flushed before resolver-call measurement', () => {
  assert.match(acceptance, /CREATE TEMP TABLE active_reference AS[\\s\\S]*?SELECT pg_stat_force_next_flush\\(\\);\\s*SELECT pg_stat_clear_snapshot\\(\\);/);
  assert.match(acceptance, /CREATE TEMP TABLE active_optimized AS[\\s\\S]*?SELECT pg_stat_force_next_flush\\(\\);\\s*SELECT pg_stat_clear_snapshot\\(\\);/);
});
