/**
 * Content-hash-cached, parallel micro-host builder (MED-02).
 * Avoids running 15 sequential Vite/Rolldown builds when host sources are unchanged.
 * Usage:
 *   node scripts/build-hosts-if-changed.mjs [--force] [--dry-run] [--concurrency=4]
 */
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const root = fileURLToPath(new URL('..', import.meta.url));
const cachePath = resolve(root, '.cache/host-build-manifest.json');

export const HOST_BUILD_TARGETS = [
  {
    id: 'intracom-react',
    script: 'scripts/build-intracom-react-host.mjs',
    inputs: ['frontend/apps/Intracom/ui', 'frontend/react'],
    outputs: ['frontend/apps/Intracom/ui/generated/intracom-react-host.js', 'frontend/apps/Intracom/ui/generated/intracom-react-host.css'],
  },
  {
    id: 'timetracker-react',
    script: 'scripts/build-timetracker-react-host.mjs',
    inputs: ['frontend/apps/TimeTracker/ui', 'frontend/react'],
    outputs: ['frontend/apps/TimeTracker/ui/generated/timetracker-react-host.js', 'frontend/apps/TimeTracker/ui/generated/timetracker-react-host.css'],
  },
  {
    id: 'chatroom-react',
    script: 'scripts/build-chatroom-react-host.mjs',
    inputs: ['frontend/apps/Chatroom/ui', 'frontend/react'],
    outputs: ['frontend/apps/Chatroom/ui/generated/chatroom-react-host.js', 'frontend/apps/Chatroom/ui/generated/chatroom-react-host.css'],
  },
  {
    id: 'material-registry-react',
    script: 'scripts/build-material-registry-react-host.mjs',
    inputs: ['frontend/apps/MaterialSourcing/ui', 'frontend/react'],
    outputs: ['frontend/apps/MaterialSourcing/ui/generated/material-registry-react-host.js'],
  },
  {
    id: 'fund-tracker-solid',
    script: 'scripts/build-fund-tracker-solid-host.mjs',
    inputs: ['frontend/apps/FundTracker/ui', 'tsconfig.fundtracker-solid.json'],
    outputs: ['frontend/apps/FundTracker/ui/generated/fund-tracker-solid-host.js', 'frontend/apps/FundTracker/ui/generated/fund-tracker-solid-host.css'],
  },
  {
    id: 'fund-tracker-react-wizard',
    script: 'scripts/build-fund-tracker-react-wizard.mjs',
    inputs: ['frontend/apps/FundTracker/react-ui', 'frontend/react'],
    outputs: ['frontend/apps/FundTracker/react-ui/generated/fund-tracker-react-wizard.js', 'frontend/apps/FundTracker/react-ui/generated/fund-tracker-react-wizard.css'],
  },
  {
    id: 'fund-tracker-react-dashboard',
    script: 'scripts/build-fund-tracker-react-dashboard.mjs',
    inputs: ['frontend/apps/FundTracker/react-ui', 'frontend/react'],
    outputs: ['frontend/apps/FundTracker/react-ui/generated/fund-tracker-react-dashboard.js'],
  },
  {
    id: 'order-intake-react',
    script: 'scripts/build-order-intake-react-host.mjs',
    inputs: ['frontend/apps/OrderIntake/ui', 'frontend/react'],
    outputs: ['frontend/apps/OrderIntake/ui/generated/order-intake-react-host.js'],
  },
  {
    id: 'project-leads-react',
    script: 'scripts/build-project-leads-react-host.mjs',
    inputs: ['frontend/apps/ProjectLeads', 'frontend/react'],
    outputs: ['frontend/apps/ProjectLeads/generated/project-leads-react-host.js'],
  },
  {
    id: 'fueltrack-react',
    script: 'scripts/build-fueltrack-react-host.mjs',
    inputs: ['frontend/apps/FuelTrack/ui', 'frontend/react'],
    outputs: ['frontend/apps/FuelTrack/ui/generated/fueltrack-react-host.js', 'frontend/apps/FuelTrack/ui/generated/fueltrack-react-host.css'],
  },
  {
    id: 'tradelink-react',
    script: 'scripts/build-tradelink-react-host.mjs',
    inputs: ['frontend/apps/TradeLink/ui', 'frontend/react'],
    outputs: ['frontend/apps/TradeLink/ui/generated/tradelink-react-host.js', 'frontend/apps/TradeLink/ui/generated/tradelink-react-host.css'],
  },
  {
    id: 'global-search-react',
    script: 'scripts/build-global-search-react-host.mjs',
    inputs: ['frontend/apps/CrmShell/ui', 'frontend/react'],
    outputs: ['frontend/apps/CrmShell/ui/generated/global-search-react-host.js', 'frontend/apps/CrmShell/ui/generated/global-search-react-host.css'],
  },
  {
    id: 'overview-three',
    script: 'scripts/build-overview-three-host.mjs',
    inputs: ['frontend/apps/CrmShell/ui/overview-scene'],
    outputs: ['frontend/apps/CrmShell/ui/overview-scene/generated/overview-three-host.js'],
  },
  {
    id: 'board-inline-react',
    script: 'scripts/build-board-inline-react-host.mjs',
    inputs: ['frontend/board/inline/ui', 'frontend/react'],
    outputs: ['frontend/board/inline/ui/generated/board-inline-react-host.js'],
  },
  {
    id: 'board-update-rich',
    script: 'scripts/build-board-update-rich-host.mjs',
    inputs: ['frontend/board/collaboration/ui', 'frontend/react'],
    outputs: ['frontend/board/collaboration/ui/generated/board-update-rich-host.js', 'frontend/board/collaboration/ui/generated/board-update-rich-host.css'],
  },
];

function collectFiles(targetPath, acc) {
  const full = resolve(root, targetPath);
  if (!existsSync(full)) return;
  const entries = readdirSync(full, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    if (entry.name === 'generated' || entry.name === 'node_modules' || entry.name === 'tests') continue;
    const rel = join(targetPath, entry.name);
    if (entry.isDirectory()) collectFiles(rel, acc);
    else if (entry.isFile()) acc.push(rel);
  }
}

export function computeTargetFingerprint(target) {
  const hash = createHash('sha256');
  const files = ['package-lock.json', target.script];
  for (const input of target.inputs) {
    const full = resolve(root, input);
    if (!existsSync(full)) continue;
    try {
      collectFiles(input, files);
    } catch {
      files.push(input);
    }
  }
  for (const rel of [...new Set(files)].sort()) {
    const full = resolve(root, rel);
    if (!existsSync(full)) continue;
    hash.update(rel + '\0');
    hash.update(readFileSync(full));
    hash.update('\0');
  }
  return hash.digest('hex');
}

function readManifest() {
  try {
    return JSON.parse(readFileSync(cachePath, 'utf8'));
  } catch {
    return {};
  }
}

export async function runCachedHostBuilds({ force = false, dryRun = false, concurrency } = {}) {
  const manifest = readManifest();
  const pending = [];
  const skipped = [];

  for (const target of HOST_BUILD_TARGETS) {
    const fingerprint = computeTargetFingerprint(target);
    const outputsPresent = target.outputs.every((out) => existsSync(resolve(root, out)));
    if (!force && outputsPresent && manifest[target.id] === fingerprint) {
      skipped.push(target.id);
    } else {
      pending.push({ target, fingerprint });
    }
  }

  if (dryRun) {
    return { skipped, built: pending.map((p) => p.target.id), dryRun: true };
  }

  const limit = Math.max(1, Math.min(concurrency || Math.min(4, availableParallelism()), pending.length || 1));
  const queue = [...pending];
  const built = [];

  const workers = Array.from({ length: limit }, async () => {
    while (queue.length > 0) {
      const item = queue.shift();
      if (!item) break;
      await execFileAsync(process.execPath, [resolve(root, item.target.script)], { cwd: root });
      manifest[item.target.id] = item.fingerprint;
      built.push(item.target.id);
    }
  });

  await Promise.all(workers);
  mkdirSync(dirname(cachePath), { recursive: true });
  writeFileSync(cachePath, JSON.stringify(manifest, null, 2) + '\n');
  return { skipped, built, dryRun: false };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const force = process.argv.includes('--force');
  const dryRun = process.argv.includes('--dry-run');
  const concArg = process.argv.find((arg) => arg.startsWith('--concurrency='));
  const concurrency = concArg ? Number(concArg.split('=')[1]) : undefined;
  const result = await runCachedHostBuilds({ force, dryRun, concurrency });
  console.log(JSON.stringify(result));
}
