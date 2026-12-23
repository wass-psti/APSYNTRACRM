/**
 * CP-CRM-CF-04H — isolated simulation of the production Worker rollback branch.
 * Mock Wrangler and curl executables are used. No Cloudflare or production Worker is contacted.
 */
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, readFile, writeFile, chmod, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';

const workflow = await readFile('.github/workflows/apsyntra-frontend.yml', 'utf8');
assert.match(workflow, /wrangler@4[.]166[.]0 deployments status --name apsyntracrm --json/);
assert.match(workflow, /node scripts\/cloudflare-active-rollback-version[.]mjs/);
const activeVersionId = '829e5dc4-2321-41a6-b229-503f62aec15d';
const olderVersionId = 'b506793f-c924-4372-a210-297251a49148';
const activeVersions = [{ version_id: activeVersionId, percentage: 100 }];
const select = input => spawnSync(process.execPath, ['scripts/cloudflare-active-rollback-version.mjs'], {
  input: JSON.stringify(input), encoding: 'utf8'
});
const selected = select({ id: olderVersionId, versions: activeVersions });
assert.equal(selected.status, 0, selected.stderr);
assert.equal(selected.stdout, activeVersionId);
for (const input of [
  [{ id: olderVersionId }, { id: activeVersionId }],
  { versions: [] },
  { versions: [{ version_id: activeVersionId, percentage: 95 }, { version_id: olderVersionId, percentage: 5 }] },
  { versions: [{ version_id: 'not-a-uuid', percentage: 100 }] },
  { versions: [{ version_id: activeVersionId, percentage: 33 }] }
]) {
  const rejected = select(input);
  assert.notEqual(rejected.status, 0);
  assert.equal(rejected.stdout, '');
}
const rollbackStart = workflow.indexOf('- name: Roll back the Worker if post-deployment acceptance fails');
const verifyStart = workflow.indexOf('- name: Verify production availability after rollback', rollbackStart);
const nextJob = workflow.indexOf('\n  disposable-postgres:', verifyStart);
assert.notEqual(rollbackStart, -1, 'Production rollback step must exist');
assert.notEqual(verifyStart, -1, 'Post-rollback verification step must exist');
assert.notEqual(nextJob, -1, 'Workflow job boundary must exist');

const rollbackBlock = workflow.slice(rollbackStart, verifyStart);
const verifyBlock = workflow.slice(verifyStart, nextJob);
assert.match(rollbackBlock, /if: failure\(\) && steps\.cloudflare_deploy\.outcome == 'success' && steps\.cloudflare_rollback_preflight\.outcome == 'success' && github\.ref == 'refs\/heads\/main'/);
assert.match(verifyBlock, /if: failure\(\) && steps\.cloudflare_rollback\.outcome == 'success' && github\.ref == 'refs\/heads\/main'/);

const rollbackMatch = rollbackBlock.match(/^\s+run:\s+(.+)$/m);
assert.ok(rollbackMatch, 'Rollback command must be a single executable command');
const rollbackCommand = rollbackMatch[1]
  .replaceAll('${{ steps.cloudflare_rollback_preflight.outputs.version_id }}', '"$ROLLBACK_TARGET"')
  .replaceAll('${GITHUB_SHA}', '"$GITHUB_SHA"');

const verifyRunMarker = '        run: |\n';
const verifyRunStart = verifyBlock.indexOf(verifyRunMarker);
assert.notEqual(verifyRunStart, -1, 'Post-rollback verification shell block must exist');
const verifyLines = verifyBlock.slice(verifyRunStart + verifyRunMarker.length).split('\n');
const verifyEnd = verifyLines.findIndex(line => /^      - name:|^  [A-Za-z0-9_-]+:/.test(line));
const verifyScript = verifyLines.slice(0, verifyEnd === -1 ? verifyLines.length : verifyEnd)
  .map(line => line.startsWith('          ') ? line.slice(10) : line)
  .join('\n')
  .trimEnd();
assert.match(verifyScript, /EXPECTED_ROOT_SHA256/);
assert.match(verifyScript, /EXPECTED_APP_SHA256/);

const sha256 = value => createHash('sha256').update(value).digest('hex');

const temp = await mkdtemp(join(tmpdir(), 'cp-crm-cf-04h-'));
const bin = join(temp, 'bin');
const stateFile = join(temp, 'active-version.txt');
try {
  await mkdir(bin);
  await writeFile(stateFile, 'new-deployment\n');
  const npxSource = [
    '#!/usr/bin/env node',
    "import {writeFileSync} from 'node:fs';",
    'const args=process.argv.slice(2);',
    "if(args[0]!=='--yes'||args[1]!=='wrangler@4.166.0'||args[2]!=='rollback'||args[3]!==process.env.ROLLBACK_TARGET)process.exit(3);",
    "if(args[4]!=='--name'||args[5]!=='apsyntracrm'||args[6]!=='--message')process.exit(4);",
    "writeFileSync(process.env.ACTIVE_VERSION_FILE,args[3]+'\\n');",
    "process.stdout.write('MOCK_WRANGLER_ROLLBACK_PASS '+args[3]+'\\n');"
  ].join('\n');
  const curlSource = [
    '#!/usr/bin/env node',
    "import {readFileSync} from 'node:fs';",
    "const version=readFileSync(process.env.ACTIVE_VERSION_FILE,'utf8').trim();",
    "const url=process.argv.at(-1)||'';",
    "if(url.endsWith('/frontend/app.js'))process.stdout.write(version===process.env.ROLLBACK_TARGET?(process.env.MOCK_CORRUPT_APP==='1'?'corrupt-app':'restored-worker-app-v1'):'new-deployment-app');",
    "else if(url.endsWith('/APSYNTRACRM/'))process.stdout.write(version===process.env.ROLLBACK_TARGET?'restored-worker-root-v1':'new-deployment-root');",
    "else process.exit(5);"
  ].join('\n');
  for (const [name, source] of [['npx', npxSource], ['curl', curlSource]]) {
    const file = join(bin, name);
    await writeFile(file, source);
    await chmod(file, 0o755);
  }

  const env = {
    ...process.env,
    PATH: bin + ':' + process.env.PATH,
    ACTIVE_VERSION_FILE: stateFile,
    ROLLBACK_TARGET: activeVersionId,
    GITHUB_SHA: 'cp-crm-cf-04h-test-commit',
    EXPECTED_ROOT_SHA256: sha256('restored-worker-root-v1'),
    EXPECTED_APP_SHA256: sha256('restored-worker-app-v1'),
    MOCK_CORRUPT_APP: '0'
  };
  const rollback = spawnSync('bash', ['-euo', 'pipefail', '-c', rollbackCommand], {encoding:'utf8', env});
  assert.equal(rollback.status, 0, rollback.stderr || rollback.stdout);
  assert.equal(rollback.stdout.trim(), 'MOCK_WRANGLER_ROLLBACK_PASS ' + activeVersionId);
  assert.equal((await readFile(stateFile, 'utf8')).trim(), activeVersionId);

  const verify = spawnSync('bash', ['-euo', 'pipefail', '-c', verifyScript], {encoding:'utf8', env});
  assert.equal(verify.status, 0, verify.stderr || verify.stdout);
  assert.match(verify.stdout, /both primary assets match their pre-deployment SHA-256 fingerprints/);

  const negative = spawnSync('bash', ['-euo', 'pipefail', '-c', verifyScript], {
    encoding:'utf8', env:{...env, MOCK_CORRUPT_APP:'1'}
  });
  assert.notEqual(negative.status, 0, 'Mismatched post-rollback app.js must be rejected');
  assert.match(negative.stdout, /Rollback app\.js did not match/);

  console.log('CP_CRM_CF_04H_ROLLBACK_FAILURE_SIMULATION_PASS');
  console.log('Captured rollback target selected; mocked rollback restored the previous version.');
  console.log('Root and app.js SHA-256 fingerprints matched; corrupted app.js was rejected.');
  console.log('No Cloudflare API, production Worker, production traffic, or production data was touched.');
} finally {
  await rm(temp, {recursive:true, force:true});
}
