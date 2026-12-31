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
assert.match(verifyBlock, /EXPECTED_ROOT_SHA256: \$\{\{ steps\.cloudflare_rollback_preflight\.outputs\.root_sha256 \}\}/);
assert.match(verifyBlock, /EXPECTED_APP_SHA256: \$\{\{ steps\.cloudflare_rollback_preflight\.outputs\.app_sha256 \}\}/);
assert.match(verifyScript, /bash scripts\/cp-crm-verify-rollback-assets[.]sh/);
assert.match(verifyBlock, /ROLLBACK_AVAILABILITY: \$\{\{ steps\.cloudflare_rollback_availability\.outcome \}\}/);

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
    "import {readFileSync,writeFileSync} from 'node:fs';",
    "const args=process.argv.slice(2);",
    "const version=readFileSync(process.env.ACTIVE_VERSION_FILE,'utf8').trim();",
    "const url=new URL(args.at(-1)||'');",
    "if(url.origin!=='https://apsyntracrm.watchdog-521.workers.dev'||!url.searchParams.has('rollback-check'))process.exit(5);",
    "const kind=url.pathname==='/APSYNTRACRM/frontend/app.js'?'app':url.pathname==='/APSYNTRACRM/'?'root':null;",
    "if(!kind||!args.includes('--fail')||!args.includes('Cache-Control: no-cache')||!args.includes('Pragma: no-cache')||args[args.indexOf('--max-time')+1]!=='10'||args[args.indexOf('--connect-timeout')+1]!=='5')process.exit(6);",
    "const counter=process.env.MOCK_COUNTER_PREFIX+'-'+kind;",
    "const attempt=Number(readFileSync(counter,'utf8'))+1;",
    "writeFileSync(counter,String(attempt));",
    "const token=url.searchParams.get('rollback-check');",
    "if(!token.endsWith('-'+attempt))process.exit(7);",
    "const mode=process.env.MOCK_MODE;",
    "const restored=version===process.env.ROLLBACK_TARGET;",
    "let body=restored?'restored-worker-'+kind+'-v1':'new-deployment-'+kind;",
    "if(mode==='stale-then-exact'&&((attempt===1&&kind==='root')||(attempt===2&&kind==='app')))body='new-deployment-'+kind;",
    "if(mode==='alternating-partial'&&((attempt%2===1&&kind==='root')||(attempt%2===0&&kind==='app')))body='new-deployment-'+kind;",
    "if(mode==='corrupt-app'&&kind==='app')body='corrupt-app';",
    "if(mode==='corrupt-root'&&kind==='root')body='corrupt-root';",
    "const status=kind==='app'&&mode==='http-failure'?'503':kind==='app'&&mode==='transport-failure'?'000':'200';",
    "writeFileSync(args[args.indexOf('--output')+1],body);",
    "writeFileSync(args[args.indexOf('--dump-header')+1],'HTTP/2 '+status+'\\r\\ncf-ray: 123abc-'+kind+'\\r\\n\\r\\n');",
    "process.stdout.write(status);",
    "if(status!=='200')process.exit(status==='000'?28:22);"
  ].join('\n');
  const sleepSource = [
    '#!/usr/bin/env node',
    "import {appendFileSync} from 'node:fs';",
    "if(process.argv[2]!=='20')process.exit(8);",
    "appendFileSync(process.env.MOCK_SLEEP_FILE,'20\\n');"
  ].join('\n');
  for (const [name, source] of [['npx', npxSource], ['curl', curlSource], ['sleep', sleepSource]]) {
    const file = join(bin, name);
    await writeFile(file, source);
    await chmod(file, 0o755);
  }

  const counterPrefix=join(temp,'probe-count');
  const sleepFile=join(temp,'sleep-log');
  const env = {
    ...process.env,
    PATH: bin + ':' + process.env.PATH,
    ACTIVE_VERSION_FILE: stateFile,
    ROLLBACK_TARGET: activeVersionId,
    GITHUB_SHA: 'cp-crm-cf-04h-test-commit',
    EXPECTED_ROOT_SHA256: sha256('restored-worker-root-v1'),
    EXPECTED_APP_SHA256: sha256('restored-worker-app-v1'),
    MOCK_COUNTER_PREFIX: counterPrefix,
    MOCK_SLEEP_FILE: sleepFile,
    MOCK_MODE: 'instant'
  };
  const rollback = spawnSync('bash', ['-euo', 'pipefail', '-c', rollbackCommand], {encoding:'utf8', env});
  assert.equal(rollback.status, 0, rollback.stderr || rollback.stdout);
  assert.equal(rollback.stdout.trim(), 'MOCK_WRANGLER_ROLLBACK_PASS ' + activeVersionId);
  assert.equal((await readFile(stateFile, 'utf8')).trim(), activeVersionId);

  async function runVerify(mode,attempts,success,extraEnv={}){
    await Promise.all([
      writeFile(counterPrefix+'-root','0'),
      writeFile(counterPrefix+'-app','0'),
      writeFile(sleepFile,'')
    ]);
    const result=spawnSync('bash', ['-euo', 'pipefail', '-c', verifyScript], {
      encoding:'utf8',env:{...env,MOCK_MODE:mode,...extraEnv},timeout:15000
    });
    assert.equal(result.error,undefined,mode+' must terminate in bounded mock time');
    assert.equal(result.status===0,success,mode+': '+result.stderr+result.stdout);
    assert.equal(Number(await readFile(counterPrefix+'-root','utf8')),attempts,mode+' root attempts');
    assert.equal(Number(await readFile(counterPrefix+'-app','utf8')),attempts,mode+' app attempts');
    assert.equal(await readFile(sleepFile,'utf8'),'20\n'.repeat(Math.max(0,attempts-1)),mode+' bounded polling delays');
    assert.equal((result.stdout.match(/both primary assets match their pre-deployment SHA-256 fingerprints/g)||[]).length,success?1:0);
    return result.stdout;
  }
  const instant=await runVerify('instant',1,true);
  assert.match(instant,/attempt 1\/3 asset=root http=200 sha256=[a-f0-9]{64} cf-ray=123abc-root transport_ok=true/);
  const stale=await runVerify('stale-then-exact',3,true);
  assert.match(stale,/attempt 1\/3 asset=root http=200/);
  assert.match(stale,/attempt 2\/3 asset=app http=200/);
  assert.match(stale,/attempt 3\/3 asset=app http=200/);
  const neverTogether=await runVerify('alternating-partial',3,false);
  assert.match(neverTogether,/Rollback root asset did not match/);
  const corruptApp=await runVerify('corrupt-app',3,false);
  assert.match(corruptApp,/Rollback app\.js did not match/);
  const corruptRoot=await runVerify('corrupt-root',3,false);
  assert.match(corruptRoot,/Rollback root asset did not match/);
  const badStatus=await runVerify('http-failure',3,false);
  assert.match(badStatus,/asset=app http=503 sha256=[a-f0-9]{64} cf-ray=123abc-app transport_ok=false/);
  const transport=await runVerify('transport-failure',3,false);
  assert.match(transport,/asset=app http=000 sha256=[a-f0-9]{64} cf-ray=123abc-app transport_ok=false/);
  await runVerify('instant',0,false,{EXPECTED_ROOT_SHA256:'not-a-fingerprint'});

  console.log('CP_CRM_CF_04H_ROLLBACK_FAILURE_SIMULATION_PASS');
  console.log('Captured rollback target selected; mocked rollback restored the previous version.');
  console.log('Both exact primary fingerprints are required in the same bounded polling attempt; stale HTTP 200 and partial matches were rejected until both recovered.');
  console.log('Permanent root/app mismatch, HTTP failure, transport failure and malformed fingerprint rejected.');
  console.log('No Cloudflare API, production Worker, production traffic, or production data was touched.');
} finally {
  await rm(temp, {recursive:true, force:true});
}
