import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, writeFileSync, copyFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const source = fileURLToPath(new URL('../../scripts/verify-migration-source-manifest.mjs', import.meta.url));

function fixture(change = () => {}) {
  const root = mkdtempSync(join(tmpdir(), 'migration-source-'));
  try {
    for (const dir of ['scripts', 'supabase/migrations', 'supabase/applied-only']) mkdirSync(join(root, dir), { recursive: true });
    copyFileSync(source, join(root, 'scripts/verify-migration-source-manifest.mjs'));
    function entry(version, name, sql, archive = false) {
      const file = version + '_' + name + '.sql';
      writeFileSync(join(root, archive ? 'supabase/applied-only' : 'supabase/migrations', file), sql);
      return { version, name, file, bytes: Buffer.byteLength(sql), sha256: createHash('sha256').update(sql).digest('hex') };
    }
    const files = Array.from({ length: 222 }, (_, i) => entry(i === 0 ? '20260917142647' : i === 221 ? '20261115132051' : String(20261001000000 + i), 'fixture', 'select 1;'));
    const canonical = entry('20261203091000', 'duplicate', 'select 2;');
    const archive = entry('20261203031632', 'duplicate', 'select 2;', true);
    const manifest = { schema_version: 1, project_ref: 'jtlusodorfnyzgyuewkz', remote_ledger: { migration_count: 222, distinct_versions: 222, sql_statement_count: 290, empty_statement_sets: 0, last_version: '20261115132051' }, files, forward_migrations: [canonical], applied_only: [archive], compatibility_pairs: [{ version: archive.version, name: archive.name, replayable_file: canonical.file, replayable_sha256: canonical.sha256, applied_only_file: archive.file, applied_only_sha256: archive.sha256 }] };
    change(manifest, root);
    writeFileSync(join(root, 'supabase/migration-source-manifest.json'), JSON.stringify(manifest));
    return spawnSync(process.execPath, [join(root, 'scripts/verify-migration-source-manifest.mjs')], { encoding: 'utf8' });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test('cross-version identical archive is accepted', () => {
  const result = fixture();
  assert.equal(result.status, 0, result.stderr);
});
test('cross-version mapping rejects missing canonical source and altered hashes', () => {
  for (const [field, value] of [['replayable_file', 'missing.sql'], ['replayable_sha256', '0'.repeat(64)], ['applied_only_sha256', '0'.repeat(64)], ['name', 'unrelated']]) {
    assert.notEqual(fixture(m => { m.compatibility_pairs[0][field] = value; }).status, 0, field);
  }
});
test('cross-version mapping rejects different registered SQL even with correct hashes', () => {
  const result = fixture((m, root) => {
    const archive = m.applied_only[0];
    const sql = 'select 3;';
    writeFileSync(join(root, 'supabase/applied-only', archive.file), sql);
    archive.sha256 = createHash('sha256').update(sql).digest('hex');
    m.compatibility_pairs[0].applied_only_sha256 = archive.sha256;
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /byte-identical/);
});
