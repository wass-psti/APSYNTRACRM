/** Manual production deployment for the existing Watchdog Worker. Historical filename retained for workflow compatibility. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const target = 'apsyntracrm';
const account = '521910d64f92c18a0e6e3eb1b2e93c71';
const config = JSON.parse(readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8'));
assert.equal(config.name, target, 'Expected Watchdog production Worker');
assert.equal(config.account_id, account, 'Expected Watchdog Cloudflare account');
assert.ok(!process.env.CLOUDFLARE_ACCOUNT_ID || process.env.CLOUDFLARE_ACCOUNT_ID === account, 'Unexpected Cloudflare account override');
const override = process.env.WRANGLER_CI_OVERRIDE_NAME;
assert.ok(!override || override === target, 'Cloudflare build target is not the approved production Worker');
const args = process.argv.slice(2);
assert.ok(args.length === 0 || (args.length === 1 && args[0] === '--dry-run'), 'Only --dry-run is supported');
// Never recreate a missing Worker; fail before uploading if the existing target cannot be read.
if (args.length === 0) {
  const preflight = spawnSync('npx', ['--yes', 'wrangler@4.166.0', 'deployments', 'list', '--name', target], {
    cwd: root,
    env: { ...process.env, CLOUDFLARE_ACCOUNT_ID: account, WRANGLER_SEND_METRICS: 'false' },
    stdio: 'inherit',
  });
  if (preflight.error) throw preflight.error;
  assert.equal(preflight.status, 0, 'Existing production Worker preflight failed');
}
const result = spawnSync('npx', ['--yes', 'wrangler@4.166.0', 'deploy', '--config', 'wrangler.jsonc', ...args], {
  cwd: root,
  env: { ...process.env, CLOUDFLARE_ACCOUNT_ID: account, WRANGLER_SEND_METRICS: 'false' },
  stdio: 'inherit',
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
