import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFile, writeFile, unlink } from 'node:fs/promises';
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';

const SCRIPTS = {
  chatroom: 'cp-chatroom-01e-media-browser.mjs',
  fundTracker: 'cp-crm-fe-mod-03a-worker-browser.mjs',
};

function insertBefore(source, anchor, added) {
  assert.equal(source.split(anchor).length, 2, 'Expected one profiling anchor: ' + anchor.trim());
  return source.replace(anchor, () => added + anchor);
}

function markBefore(source, anchor, statement) {
  return insertBefore(source, anchor, statement + '\n');
}

export function instrumentChatroom(source) {
  source = insertBefore(source, 'const browser = await chromium.launch({', [
    'let profileLast = performance.now();',
    'function profileMedia(phase, width = null, theme = null, detail = null) {',
    '  const now = performance.now();',
    '  console.log("PROFILE_MEDIA " + JSON.stringify({ phase, width, theme, detail, ms: now - profileLast }));',
    '  profileLast = now;',
    '}',
    '',
  ].join('\n'));
  const marks = [
    ['// Minimal valid stored ZIP fixtures', 'profileMedia("chromium-launch");'],
    ['let passed = 0;', 'profileMedia("shared-fixture-setup");'],
    ['    assert.equal(\n      await root\n        .getByRole("button", { name: "Attach file", exact: true })', '    profileMedia("fixture-and-chat-mount", width, theme);'],
    ['    const record = root.getByRole("button", {', '    profileMedia("text-and-image-controls", width, theme);'],
    ['    // Native PDF controls depend', '    profileMedia("recording-and-playback", width, theme);'],
    ['    for (const item of documents) {', '    profileMedia("document-fixture-setup", width, theme);'],
    ['      console.log("CP_CHATROOM_01F_DOCUMENT_PASS", item.name, width, theme);', '      profileMedia("document", width, theme, item.name);'],
    ['    for (const item of portableImages) {', '    profileMedia("svg-and-portable-fixture-setup", width, theme);'],
    ['      console.log("CP_CHATROOM_01F2_IMAGE_PASS", item.name, width, theme);', '      profileMedia("portable-image", width, theme, item.name);'],
    ['    console.log("CP_CHATROOM_01F_PREVIEW_BROWSER_PASS", width, theme);', '    profileMedia("reload-and-readback", width, theme);'],
    ['  assert.equal(passed, 2);', '  profileMedia("page-close");'],
  ];
  for (const [anchor, statement] of marks) source = markBefore(source, anchor, statement);
  const end = '  await browser.close();\n}';
  assert.equal(source.split(end).length, 2);
  return source.replace(end, end.replace('\n}', '\n  profileMedia("browser-close");\n}'));
}

export function instrumentFundTracker(source) {
  source = markBefore(source, 'const browser = await chromium.launch({', 'const profileLaunch = performance.now();');
  source = markBefore(source, '      const page = await browser.newPage({', '      const profilePage = performance.now();');
  source = markBefore(source, '      const output = await page.evaluate(', '      const profileEvaluate = performance.now();');
  source = insertBefore(source, '          document.documentElement.dataset.theme = theme;', [
    '          const profile = {};',
    '          const renderProfile = { count: 0, native: 0, baselineSignature: 0, solidMount: 0, parityAndLayout: 0, disposal: 0 };',
    '          let previousMark = performance.now();',
    '          function profileFund(phase) {',
    '            const now = performance.now();',
    '            profile[phase] = now - previousMark;',
    '            previousMark = now;',
    '          }',
    '',
  ].join('\n'));
  const marks = [
    ['          const clean = (text) =>', '          profileFund("bundle-and-css");'],
    ['          let roleFixtures = 0;', '          profileFund("registry-layouts");'],
    ['          const full = report("WASS", "GENERAL_MANAGER");', '          profileFund("role-company-matrix");'],
    ['          const details = {', '          profileFund("filters-and-delegated-controls");'],
    ['          const voucherUI = await import("./frontend/frt-voucher-document.js");', '          profileFund("detail-and-approval-disposal");'],
    ['          const samples = [];', '          profileFund("voucher-panel");'],
    ['          const wizard = await import("./frontend/frt-request-wizard.js");', '          profileFund("mount-samples-and-fallback");'],
    ['          {\n            const liquidation =\n', '          profileFund("wizard-and-edit");'],
    ['          if (theme === "light") {\n            render(full, {', '          profileFund("liquidation-and-action-review");'],
    ['          return {\n            presentation,', '          profileFund("stable-refresh");'],
    ['            presentation,\n            roleFixtures,', '            profile, renderProfile,'],
    ['      assert.deepEqual(errors, [], width + " " + theme + " browser errors");', '      console.log("PROFILE_FUND " + JSON.stringify({ width, height, theme, setupMs: profileEvaluate - profilePage, evaluateMs: performance.now() - profileEvaluate, ...output.profile, renderProfile: output.renderProfile }));'],
  ];
  for (const [anchor, statement] of marks) source = markBefore(source, anchor, statement);
  source = markBefore(source,
    '            adapter.disposeFundTrackerRegistrySolid();\n            let bridge;',
    '            const profileRenderStart = performance.now();');
  source = markBefore(source,
    '            const expected = signature(host);',
    '            renderProfile.count++;\n            renderProfile.disposal += start - profileRenderStart;\n            renderProfile.native += nativeMs;\n            const profileSignature = performance.now();');
  source = markBefore(source, '            const mountStart = performance.now();',
    '            renderProfile.baselineSignature += performance.now() - profileSignature;');
  source = markBefore(source,
    '            if (solid) {\n              same(',
    '            renderProfile.solidMount += mountMs;\n            const profileParity = performance.now();');
  source = markBefore(source,
    '            return {\n              host,\n              bridge,\n              nativeMs,',
    '            renderProfile.parityAndLayout += performance.now() - profileParity;');
  return markBefore(source, 'try {\n  for (const [width, height]', 'console.log("PROFILE_FUND_LAUNCH " + Math.round(performance.now() - profileLaunch));');
}

function execute(path, origin) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path, origin], { stdio: ['ignore', 'pipe', 'inherit'] });
    const events = [];
    createInterface({ input: child.stdout }).on('line', line => {
      console.log(line);
      for (const prefix of ['PROFILE_MEDIA ', 'PROFILE_FUND ']) {
        if (line.startsWith(prefix)) events.push(JSON.parse(line.slice(prefix.length)));
      }
    });
    child.once('error', reject);
    child.once('close', code => {
      if (code === 0) resolve(events);
      else reject(Error(path + ' failed with exit code ' + code));
    });
  });
}

export function summarize(name, events) {
  if (name === 'fundTracker') {
    assert.equal(events.length, 8, 'Fund Tracker must finish all four widths in both themes');
    const stages = {}, registry = {};
    for (const event of events) {
      for (const [key, value] of Object.entries(event)) {
        if (typeof value === 'number' && !['width', 'height'].includes(key)) stages[key] = (stages[key] || 0) + value;
      }
      for (const [key, value] of Object.entries(event.renderProfile)) registry[key] = (registry[key] || 0) + value;
    }
    return { stages, registry };
  }
  const stages = {};
  const docs = {};
  assert.equal(events.filter(event => event.phase === 'reload-and-readback').length, 2, 'Chatroom must finish desktop/light and mobile/dark');
  for (const event of events) {
    stages[event.phase] = (stages[event.phase] || 0) + event.ms;
    if (event.phase === 'document') docs[event.detail] = (docs[event.detail] || 0) + event.ms;
  }
  return { stages, docs };
}

async function main(origin = 'http://127.0.0.1:8791') {
  assert.equal(origin, 'http://127.0.0.1:8791', 'Use the disposable loopback Worker only');
  assert.ok(process.env.CHROME_BIN, 'CHROME_BIN is required');
  const outputs = [];
  for (const [name, file] of Object.entries(SCRIPTS)) {
    const original = 'scripts/' + file;
    const source = await readFile(original, 'utf8');
    const path = 'scripts/.profile-' + process.pid + '-' + file;
    const instrument = name === 'chatroom' ? instrumentChatroom : instrumentFundTracker;
    await writeFile(path, instrument(source), { flag: 'wx' });
    try {
      for (let sample = 1; sample <= 3; sample++) {
        const start = performance.now();
        const events = await execute(path, origin);
        const record = { name, sample, elapsedMs: performance.now() - start, ...summarize(name, events), events };
        outputs.push(record);
        const { events: ignored, ...summary } = record;
        console.log('BROWSER_PROFILE_SAMPLE ' + JSON.stringify(summary));
      }
    } finally {
      await unlink(path);
    }
    assert.equal(await readFile(original, 'utf8'), source);
  }
  await writeFile('crm-browser-phase-profile.json', JSON.stringify({ revision: process.env.PROFILE_REVISION, outputs }, null, 2) + '\n');
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv[2]);
