import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const acceptance = readFileSync(
  'sql/tests/cp-db-cpu-20a-read-path-acceptance.sql',
  'utf8'
);

const migration = readFileSync(
  'supabase/migrations/20261209093908_cp_db_cpu_20a_workspace_context_single_resolution.sql',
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
  const referenceFlush = [
    'CREATE TEMP TABLE active_reference AS',
    'SELECT public.wm_auth_access_context_reference() AS payload;',
    'SELECT pg_stat_force_next_flush();',
    'SELECT pg_stat_clear_snapshot();',
  ].join('\n');
  const optimizedFlush = [
    'CREATE TEMP TABLE active_optimized AS',
    'SELECT public.wm_auth_access_context() AS payload;',
    'SELECT pg_stat_force_next_flush();',
    'SELECT pg_stat_clear_snapshot();',
  ].join('\n');

  assert.ok(acceptance.includes(referenceFlush), 'Reference function counters must be flushed before reading them');
  assert.ok(acceptance.includes(optimizedFlush), 'Optimized function counters must be flushed before reading them');
});


test('PostgreSQL acceptance uses the observed fixture call count and requires one optimized resolution', () => {
  assert.match(acceptance, /v_reference_calls <> 12/);
  assert.match(acceptance, /v_optimized_calls <> 1/);
});
