/** Package the committed public runtime and its self-contained application host bundles. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, rmSync, lstatSync, writeFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ENTRY_PAGES, stampAssetVersions } from './cloudflare-asset-versions.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const output = resolve(root, '.cloudflare-build');
const prefix = 'APSYNTRACRM';
const maxFiles = 20_000;
const maxBytes = 25 * 1024 * 1024;
const inventoryRoot = resolve(root, 'packages/wass-psti-inventory');
const inventoryAssets = new Map();
const generatedPaths = [
  "frontend/board/inline/ui/generated/board-inline-react-host.js",
  "frontend/board/collaboration/ui/generated/board-update-rich-host.js",
  "frontend/board/collaboration/ui/generated/board-update-rich-host.css",
  "frontend/board/collaboration/docx/generated/board-docx-host.js",
  "frontend/apps/Intracom/ui/generated/intracom-react-host.js",
  "frontend/apps/Intracom/ui/generated/intracom-react-host.css",
  "frontend/apps/TimeTracker/ui/generated/timetracker-react-host.js",
  "frontend/apps/TimeTracker/ui/generated/timetracker-react-host.css",
  "frontend/apps/Chatroom/ui/generated/chatroom-react-host.js",
  "frontend/apps/Chatroom/ui/generated/chatroom-react-host.css",
  "frontend/apps/Chatroom/ui/generated/chatroom-utif-decoder.js",
  "frontend/apps/Chatroom/ui/generated/chatroom-pako-inflate.js",
  "frontend/apps/Chatroom/ui/generated/chatroom-heif-decoder.js",
  "frontend/apps/Chatroom/ui/generated/chatroom-image-decoder-notices.txt",
  "frontend/apps/Chatroom/ui/generated/chatroom-legacy-office-content.js",
  "frontend/apps/Chatroom/ui/generated/chatroom-legacy-office-notices.txt",
  "frontend/apps/MaterialSourcing/ui/generated/material-registry-react-host.js",
  "frontend/apps/FundTracker/ui/generated/fund-tracker-solid-host.js",
  "frontend/apps/FundTracker/ui/generated/fund-tracker-solid-host.css",
  "frontend/apps/FundTracker/react-ui/generated/fund-tracker-react-wizard.js",
  "frontend/apps/FundTracker/react-ui/generated/fund-tracker-react-dashboard.js",
  "frontend/apps/FundTracker/react-ui/generated/fund-tracker-react-wizard.css",
  "frontend/apps/OrderIntake/ui/generated/order-intake-react-host.js",
  "frontend/apps/ProjectLeads/generated/project-leads-react-host.js",
  "frontend/apps/FuelTrack/ui/generated/fueltrack-react-host.js",
  "frontend/apps/FuelTrack/ui/generated/fueltrack-react-host.css",
  "frontend/apps/TradeLink/ui/generated/tradelink-react-host.js",
  "frontend/apps/TradeLink/ui/generated/tradelink-react-host.css",
  "frontend/apps/CrmShell/ui/generated/global-search-react-host.js",
  "frontend/apps/CrmShell/ui/generated/global-search-react-host.css",
  "frontend/apps/CrmShell/ui/overview-scene/generated/overview-three-host.js",
  "frontend/apps/CrmShell/ui/overview-scene/generated/three-license.txt",
];
const rootFiles = new Set(['index.html', '404.html']);
const extensions = /\.(js|mjs|css|html|webp|png|jpe?g|svg|woff2?|ttf|ico|json|txt)$/i;

function isRuntime(path) {
  if (path.startsWith('frontend/apps/GrandRaffle/')) return path.startsWith('frontend/apps/GrandRaffle/build/') && extensions.test(path);
  if (rootFiles.has(path)) return true;
  if (!/^(frontend|paseo)\//.test(path)) return false;
  if (/(^|\/)(tests|fixtures)(\/|$)/.test(path)) return false;
  // Retired app modules remain in source for recovery and historical tests only.
  if (/^frontend\/(?:fm1\/|talkbox-[^/]+\.(?:js|css)$)/.test(path)) return false;
  if (path.startsWith('frontend/apps/Paseo/source/')) return false;
  if (/\.(test|spec)\.[^/]+$/.test(path)) return false;
  return extensions.test(path);
}

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

execFileSync(
  process.execPath,
  [join(root, "scripts/build-intracom-react-host.mjs")],
  { cwd: root, stdio: "inherit" },
);
execFileSync(
  process.execPath,
  [join(root, "scripts/build-timetracker-react-host.mjs")],
  { cwd: root, stdio: "inherit" },
);
execFileSync(
  process.execPath,
  [join(root, "scripts/build-chatroom-react-host.mjs")],
  { cwd: root, stdio: "inherit" },
);

execFileSync(process.execPath,[join(root,'scripts/build-material-registry-react-host.mjs')],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[join(root,'scripts/build-fund-tracker-solid-host.mjs')],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[join(root,'scripts/build-fund-tracker-react-wizard.mjs')],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[join(root,'scripts/build-fund-tracker-react-dashboard.mjs')],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[join(root,'scripts/build-order-intake-react-host.mjs')],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[join(root,'scripts/build-project-leads-react-host.mjs')],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[join(root,'scripts/build-fueltrack-react-host.mjs')],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[join(root,'scripts/build-tradelink-react-host.mjs')],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[join(root,'scripts/build-global-search-react-host.mjs')],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[join(root,'scripts/build-overview-three-host.mjs')],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[join(root,'scripts/build-board-inline-react-host.mjs')],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[join(root,'scripts/build-board-update-rich-host.mjs')],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[join(root,'scripts/build-board-docx-host.mjs')],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[join(root,'scripts/build-tradelink-use-time-now.mjs'),'--check'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[join(root,'scripts/build-inventory-host.mjs')],{cwd:root,stdio:'inherit'});
// Include only the PDF assets produced by the pinned Chatroom build.
const pdfDirectory = 'frontend/apps/Chatroom/ui/generated/pdfjs';
for (const name of ['pdf.mjs', 'pdf.worker.mjs', 'LICENSE'])
  generatedPaths.push(pdfDirectory + '/' + name);
for (const directory of ['cmaps', 'standard_fonts', 'iccs']) {
  for (const entry of readdirSync(join(root, pdfDirectory, directory), { withFileTypes: true }).sort((a,b) => a.name.localeCompare(b.name))) {
    assert.ok(entry.isFile() && !entry.isSymbolicLink(), 'Unexpected PDF asset');
    generatedPaths.push(pdfDirectory + '/' + directory + '/' + entry.name);
  }
}

function collectInventory(source, destination) {
  for (const entry of readdirSync(source, {withFileTypes:true})) {
    const from=join(source,entry.name),to=destination+'/'+entry.name;
    assert.ok(!entry.isSymbolicLink(),'Unexpected inventory export symlink: '+from);
    if(entry.isDirectory())collectInventory(from,to);
    else {assert.ok(entry.isFile(),'Unexpected inventory export resource: '+from);inventoryAssets.set(to,from);}
  }
}
collectInventory(join(inventoryRoot,'out'),'inventory-preview');
for(const name of ['inventory-host.js','inventory-host.css']) inventoryAssets.set('frontend/inventory-generated/'+name,join(inventoryRoot,'.native-build',name));
const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' })
  .split('\0').filter(Boolean);
const paths = [...new Set(tracked.filter(isRuntime))].sort();
const required = [
  'index.html', '404.html', 'frontend/app.js',
  'frontend/startup-guard.js', 'frontend/apsyntra-styles.bundle.css',
  'frontend/vendor/supabase-auth.js', 'frontend/vendor/frt-pdf-engine.js',
  'paseo/index.html', 'paseo/404.html', 'paseo/pages-redirect.js', 'paseo/pages-restore.js',
];
for (const path of required) assert.ok(paths.includes(path), 'Missing runtime asset: ' + path);
assert.ok(!paths.includes('service-worker.js'), 'Legacy service worker must not ship to Cloudflare');
assert.ok(paths.length + generatedPaths.length + inventoryAssets.size + 1 <= maxFiles, 'Cloudflare free-plan asset count exceeded');

// Verify the two shipped HTML entry points reference assets in the package.
for (const entry of ['index.html', 'paseo/index.html', '404.html', 'paseo/404.html']) {
  const html = readFileSync(join(root, entry), 'utf8');
  for (const match of html.matchAll(/(?:src|href)=["']([^"']+)["']/g)) {
    const ref = match[1];
    if (!ref.startsWith('./') && !ref.startsWith('/' + prefix + '/')) continue;
    const url = new URL(ref, 'https://example.invalid/' + prefix + '/' + entry);
    const path = decodeURIComponent(url.pathname.slice(prefix.length + 2));
    if (!path || path.endsWith('/')) continue;
    assert.ok(paths.includes(path), entry + ': missing local reference ' + ref);
  }
}

// Only the fixed generated directory is replaced; never copy repository-wide files.
rmSync(output, { recursive: true, force: true });
mkdirSync(output, { recursive: true });
let total = 0;
let largest = 0;
for (const path of paths) {
  const source = join(root, path);
  const destination = join(output, prefix, path);
  const stat = lstatSync(source);
  assert.ok(stat.isFile() && !stat.isSymbolicLink(), 'Expected regular file: ' + path);
  assert.ok(stat.size <= maxBytes, 'Cloudflare file limit exceeded: ' + path);
  mkdirSync(dirname(destination), { recursive: true });
  copyFileSync(source, destination);
  assert.equal(sha256(readFileSync(destination)), sha256(readFileSync(source)), 'Copy mismatch: ' + path);
  total += stat.size;
  largest = Math.max(largest, stat.size);
}

for (const path of generatedPaths) {
  const source = join(root, path);
  const destination = join(output, prefix, path);
  const stat = lstatSync(source);
  assert.ok(stat.isFile() && !stat.isSymbolicLink(), 'Expected generated regular file: ' + path);
  assert.ok(stat.size <= maxBytes, 'Cloudflare generated file limit exceeded: ' + path);
  mkdirSync(dirname(destination), { recursive: true });
  copyFileSync(source, destination);
  assert.equal(sha256(readFileSync(destination)), sha256(readFileSync(source)), 'Generated copy mismatch: ' + path);
  total += stat.size;
  largest = Math.max(largest, stat.size);
}
for(const [path,source] of inventoryAssets) {
  assert.ok(!paths.includes(path)&&!generatedPaths.includes(path),'Inventory asset collision: '+path);
  const destination=join(output,prefix,path),stat=lstatSync(source);
  assert.ok(stat.isFile()&&!stat.isSymbolicLink()&&stat.size<=maxBytes,'Invalid inventory asset: '+path);
  mkdirSync(dirname(destination),{recursive:true});
  copyFileSync(source,destination);
  assert.equal(sha256(readFileSync(destination)),sha256(readFileSync(source)),'Inventory copy mismatch: '+path);
  total+=stat.size;largest=Math.max(largest,stat.size);
}
// CP-CRM-CF-ASSET-VERSION-01: version each stylesheet and script reference in the entry
// pages by the packaged file's content, so a merged change reaches browsers on deploy.
const packagedBytes = path => {
  try { return readFileSync(join(output, prefix, path)); } catch { return null; }
};
for (const entry of ENTRY_PAGES) {
  const destination = join(output, prefix, entry);
  const stamped = stampAssetVersions(readFileSync(destination, 'utf8'), entry, packagedBytes, prefix);
  writeFileSync(destination, stamped);
  total += Buffer.byteLength(stamped) - lstatSync(join(root, entry)).size;
}
writeFileSync(join(output, '_redirects'), '/ /APSYNTRACRM/ 302\n');
console.log(JSON.stringify({ files: paths.length + generatedPaths.length + inventoryAssets.size, inventory: inventoryAssets.size, generated: generatedPaths, bytes: total, largest, output: '.cloudflare-build' }));
