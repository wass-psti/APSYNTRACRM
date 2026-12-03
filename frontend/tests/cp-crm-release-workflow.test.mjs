import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const workflow = readFileSync(new URL('../../.github/workflows/apsyntra-frontend.yml', import.meta.url), 'utf8');
const intent = fileURLToPath(new URL('../../scripts/cp-crm-release-intent.sh', import.meta.url));
const main = 'a'.repeat(40);
const newer = 'b'.repeat(40);

function runIntent({ checkedOut = main, remote = main, ref = 'refs/heads/main', exitCode = 0, validated = main } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'crm-release-intent-'));
  try {
    const fakeGit = join(dir, 'git');
    const output = join(dir, 'output');
    const summary = join(dir, 'summary');
    writeFileSync(output, '');
    writeFileSync(summary, '');
    writeFileSync(fakeGit, '#!/usr/bin/env bash\ncase "$1" in\nrev-parse) printf "%s\\n" "$MOCK_HEAD";;\nls-remote) printf "%s\\t%s\\n" "$MOCK_REMOTE" "$MOCK_REF"; exit "$MOCK_EXIT";;\n*) exit 2;;\nesac\n', { mode: 0o755 });
    const result = spawnSync('bash', [intent], {
      encoding: 'utf8',
      env: { ...process.env, PATH: dir + ':' + process.env.PATH, GITHUB_SHA: validated, GITHUB_OUTPUT: output, GITHUB_STEP_SUMMARY: summary, MOCK_HEAD: checkedOut, MOCK_REMOTE: remote, MOCK_REF: ref, MOCK_EXIT: String(exitCode) }
    });
    return { status: result.status, output: readFileSync(output, 'utf8'), summary: readFileSync(summary, 'utf8'), stderr: result.stderr };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('main pushes and manual runs share one stable production concurrency group', () => {
  assert.match(workflow, /group: \$\{\{ github\.ref == 'refs\/heads\/main' && 'apsyntracrm-production-delivery'/);
  assert.match(workflow, /\$\{\{ github\.ref != 'refs\/heads\/main' && github\.event_name == 'workflow_dispatch'/);
  assert.match(workflow, /cancel-in-progress: \$\{\{ github\.ref != 'refs\/heads\/main' \}\}/);
});
test('validation evidence precedes release intent, credentials, preflight and deployment', () => {
  const markers = [
    'Validate the exact production Worker deployment without uploading',
    'Exercise isolated Cloudflare rollback failure path',
    'Record exact revision validation evidence',
    'Reconcile exact release intent before production preflight',
    'Confirm the scoped Cloudflare deployment credential is configured',
    'Capture and dry-run the current Worker rollback target',
    'Deploy the validated package to the existing Cloudflare Worker',
    'Verify hosted production assets against this exact main commit',
    'Roll back the Worker if post-deployment acceptance fails',
    'Record production delivery disposition'
  ];
  let previous = -1;
  for (const marker of markers) {
    const next = workflow.indexOf('- name: ' + marker);
    assert.ok(next > previous, marker + ' must appear in sequence');
    previous = next;
  }
});
test('production side effects remain main-only and require current release intent', () => {
  for (const marker of [
    'Confirm the scoped Cloudflare deployment credential is configured',
    'Capture and dry-run the current Worker rollback target',
    'Deploy the validated package to the existing Cloudflare Worker',
    'Verify hosted production assets against this exact main commit'
  ]) {
    const start = workflow.indexOf('- name: ' + marker);
    assert.notEqual(start, -1);
    const end = workflow.indexOf('\n      - name:', start + 1);
    const block = workflow.slice(start, end === -1 ? undefined : end);
    assert.match(block, /if: github\.ref == 'refs\/heads\/main' && steps\.release_intent\.outputs\.deploy == 'true'/);
  }
});
test('validated current main permits release', () => {
  const result = runIntent();
  assert.equal(result.status, 0);
  assert.equal(result.output, 'deploy=true\n');
});
test('superseded revision records no upload without failing validation', () => {
  const result = runIntent({ remote: newer });
  assert.equal(result.status, 0);
  assert.equal(result.output, 'deploy=false\n');
  assert.match(result.summary, /No upload was attempted/);
});
test('checkout mismatch or unreadable main never permits release', () => {
  for (const fixture of [{ checkedOut: newer }, { exitCode: 2 }, { remote: 'invalid' }, { ref: 'refs/heads/other' }, { validated: 'invalid' }]) {
    const result = runIntent(fixture);
    assert.notEqual(result.status, 0, JSON.stringify({ fixture, result }));
    assert.equal(result.output, '');
    assert.match(result.stderr, /::error::/);
  }
});
