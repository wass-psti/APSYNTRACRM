import test, { before } from 'node:test';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = process.cwd();
const packageJson = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
const wrangler = JSON.parse(readFileSync(resolve(root, 'wrangler.jsonc'), 'utf8'));
const output = resolve(root, '.cloudflare-build/APSYNTRACRM');

const hasVite = existsSync(resolve(root, 'node_modules/vite'));
const hasCloudflareBuild = existsSync(resolve(root, '.cloudflare-build'));
const canVerifyCloudflareBuild = hasVite || hasCloudflareBuild;
const packageTestOptions = { skip: !canVerifyCloudflareBuild };

// Broad frontend CI runs on a clean checkout without the dedicated packaging step.
// Build only when the generated directory is absent; an existing incomplete or stale
// package must still fail the original byte-for-byte and exclusion assertions.
before(() => {
  if (!hasCloudflareBuild && hasVite) {
    execFileSync(process.execPath, ['scripts/package-cloudflare-assets.mjs'], {
      cwd: root,
      stdio: 'inherit',
    });
  }
});

function sourceAndPackagedBytes(relativePath) {
  const source = readFileSync(resolve(root, relativePath));
  const packaged = readFileSync(resolve(output, relativePath));
  assert.deepEqual(packaged, source, relativePath + ' must be copied without modification');
}

test('production Worker identity and static asset configuration remain canonical', packageTestOptions, () => {
  assert.equal(wrangler.name, 'apsyntracrm');
  assert.equal(wrangler.account_id, '521910d64f92c18a0e6e3eb1b2e93c71');
  assert.equal(wrangler.assets.directory, './.cloudflare-build');
  assert.equal(packageJson.packageManager, 'npm@10.9.9');
  assert.match(packageJson.engines.node, /22/);
});

test('curated production package contains the required application and vendor entry points', packageTestOptions, () => {
  const required = [
    'index.html',
    '404.html',
    'frontend/app.js',
    'frontend/startup-guard.js',
    'frontend/apsyntra-styles.bundle.css',
    'frontend/vendor/supabase-auth.js',
    'frontend/vendor/frt-pdf-engine.js',
    'paseo/index.html',
    'paseo/404.html',
    'paseo/pages-redirect.js',
    'paseo/pages-restore.js',
  ];

  for (const relativePath of required) {
    assert.ok(
      existsSync(resolve(output, relativePath)),
      'Missing production runtime asset: ' + relativePath,
    );
    sourceAndPackagedBytes(relativePath);
  }

  const tradeLinkHost = 'frontend/apps/TradeLink/ui/generated/tradelink-react-host.js';
  assert.ok(existsSync(resolve(root, tradeLinkHost)), 'TradeLink React host was not built');
  assert.ok(existsSync(resolve(output, tradeLinkHost)), 'TradeLink React host was not packaged');
  sourceAndPackagedBytes(tradeLinkHost);
});

test('new application-specific role-tab assets are included when present in the source revision', packageTestOptions, () => {
  const optional = [
    'frontend/application-role-tabs.js',
    'frontend/application-role-tabs.css',
  ];

  for (const relativePath of optional) {
    if (!existsSync(resolve(root, relativePath))) continue;
    assert.ok(
      existsSync(resolve(output, relativePath)),
      'Role-tab runtime asset was not packaged: ' + relativePath,
    );
    sourceAndPackagedBytes(relativePath);
  }
});

test('private, test-only and retired Pages resources are excluded from the package', packageTestOptions, () => {
  for (const relativePath of [
    'service-worker.js',
    'supabase',
    'scripts',
    'docs',
    'frontend/tests',
    'frontend/fixtures',
  ]) {
    assert.equal(
      existsSync(resolve(output, relativePath)),
      false,
      'Unexpected non-runtime resource in Cloudflare package: ' + relativePath,
    );
  }

  assert.equal(
    readFileSync(resolve(root, '.cloudflare-build/_redirects'), 'utf8'),
    '/ /APSYNTRACRM/ 302\n',
  );
});

test('Cloudflare build and deployment scripts remain available and guarded', packageTestOptions, () => {
  assert.equal(typeof packageJson.scripts['build:cloudflare:production'], 'string');
  assert.equal(typeof packageJson.scripts['test:cloudflare:production'], 'string');
  assert.equal(typeof packageJson.scripts['deploy:cloudflare:production'], 'string');

  const deployScript = readFileSync(
    resolve(root, 'scripts/deploy-cloudflare-preview.mjs'),
    'utf8',
  );
  assert.match(deployScript, /const target = 'apsyntracrm'/);
  assert.match(deployScript, /const account = '521910d64f92c18a0e6e3eb1b2e93c71'/);
  assert.match(deployScript, /wrangler@4\.166\.0/);
  assert.match(deployScript, /deployments', 'list', '--name', target/);
});

test('inventory native bundle and static export are packaged without source files',packageTestOptions,()=>{for(const path of ['frontend/inventory-generated/inventory-host.js','frontend/inventory-generated/inventory-host.css','inventory-preview/index.html'])assert.ok(existsSync(resolve(output,path)),path);assert.match(readFileSync(resolve(output,'inventory-preview/index.html'),'utf8'),/\/APSYNTRACRM\/inventory-preview\/_next\//);assert.equal(existsSync(resolve(output,'packages')),false);});
