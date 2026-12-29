import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { DomainApi } from '../data.js';
import {
  clearNonFatalErrors,
  getNonFatalErrors,
  reportNonFatalError,
} from '../diagnostics/error-reporter.js';
import { createLifecycleScope } from '../diagnostics/lifecycle-listeners.js';
import { HOST_BUILD_TARGETS, computeTargetFingerprint } from '../../scripts/build-hosts-if-changed.mjs';
import { minifyCss } from '../../scripts/minify-css.mjs';

test('CRIT-01: index.html startup SVG circle has a valid numeric radius', () => {
  const html = readFileSync('index.html', 'utf8');
  assert.match(html, /<circle cx="60" cy="60" r="56"\s*\/>/);
  assert.doesNotMatch(html, /r="56-cp-/);
});

test('LOW-02: .tmp transient artifacts are removed and gitignored', () => {
  const gitignore = readFileSync('.gitignore', 'utf8');
  assert.match(gitignore, /^\.tmp\/$/m);
  assert.match(gitignore, /^\.cache\/$/m);
  assert.equal(existsSync('.tmp'), false);
});

test('CRIT-03: newly categorized board & app read RPCs do not flush context or cache', async () => {
  let calls = 0;
  const auth = {
    isSignedIn: true,
    userId: '11111111-1111-4111-8111-111111111111',
    accessToken: 'token-abc',
    async authorized(path, options) {
      calls++;
      assert.equal(options.requestKind, 'read');
      assert.equal(options.preflightCacheEligible, true);
      assert.equal(options.retryableRead, true);
      return [];
    },
  };
  const api = new DomainApi(auth);
  const initialGen = api.contextReadGeneration;
  const initialBoardGen = api.boardReadGeneration;

  await api.rpc('wm_board_views_read', { p_board_id: '22222222-2222-4222-8222-222222222222' });
  await api.rpc('apsyntra_content_tree_read', {});
  await api.rpc('wm_board_group_view_read', {});
  await api.rpc('timetracker_holidays_snapshot', {});

  assert.equal(calls, 4);
  assert.equal(api.contextReadGeneration, initialGen);
  assert.equal(api.boardReadGeneration, initialBoardGen);
  assert.equal(api.contextInvalidationReason, 'none');
});

test('CRIT-03: board mutation RPCs invalidate only after commit and report broadcast errors safely', async () => {
  clearNonFatalErrors();
  const auth = {
    isSignedIn: true,
    userId: '11111111-1111-4111-8111-111111111111',
    accessToken: 'token-abc',
    async authorized(_path, options) {
      assert.equal(options.requestKind, 'mutation');
      return { ok: true };
    },
  };
  const api = new DomainApi(auth);
  api.onBoardMutation = () => {
    throw new Error('Broadcast failed for user@example.com with Bearer secret_tok_123');
  };
  const before = api.boardReadGeneration;
  await api.rpc('wm_board_view_save', { p_board_id: '22222222-2222-4222-8222-222222222222' });
  assert.equal(api.boardReadGeneration, before + 1);
  const logged = getNonFatalErrors();
  assert.equal(logged.length, 1);
  assert.equal(logged[0].scope, 'data.board-mutation-broadcast');
  assert.doesNotMatch(logged[0].message, /secret_tok_123|user@example\.com/);
  assert.match(logged[0].message, /\[REDACTED\]/);
  assert.match(logged[0].message, /\[EMAIL_REDACTED\]/);
});

test('MED-03: error-reporter redacts JWTs, rate-limits duplicates, and bounds ring buffer', () => {
  clearNonFatalErrors();
  const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.signature_part_xyz';
  const r1 = reportNonFatalError('test.scope', new Error('token ' + jwt), { now: 1000 });
  assert.ok(r1);
  assert.doesNotMatch(r1.message, /signature_part_xyz/);
  assert.match(r1.message, /\[JWT_REDACTED\]/);

  // Rate-limited within 5s window
  const r2 = reportNonFatalError('test.scope', new Error('token ' + jwt), { now: 2000 });
  assert.equal(r2, null);

  // Bounded to 100 entries
  for (let i = 0; i < 120; i++) {
    reportNonFatalError('ring.' + i, new Error('err-' + i), { now: 10000 + i * 10 });
  }
  assert.equal(getNonFatalErrors().length, 100);
});

test('HIGH-03 / MED-03: createLifecycleScope disposes listeners and intervals cleanly', async () => {
  const scope = createLifecycleScope();
  const target = new EventTarget();
  let eventCount = 0;
  let tickCount = 0;

  scope.listen(target, 'ping', () => {
    eventCount++;
  });
  scope.setInterval(() => {
    tickCount++;
  }, 15);

  target.dispatchEvent(new Event('ping'));
  assert.equal(eventCount, 1);

  scope.dispose();
  assert.equal(scope.disposed, true);
  target.dispatchEvent(new Event('ping'));
  assert.equal(eventCount, 1);

  const ticksAfterDispose = tickCount;
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(tickCount, ticksAfterDispose);
});

test('HIGH-03: app.js gates top-level polling intervals behind signedSessionLifecycle', () => {
  const app = readFileSync('frontend/app.js', 'utf8');
  assert.match(app, /const signedSessionLifecycle=createLifecycleScope\(\);/);
  assert.match(app, /function startSignedSessionTimers\(\)/);
  assert.match(app, /function stopSignedSessionTimers\(\)/);
  assert.doesNotMatch(app, /^setInterval\(/m);
});

test('MED-02: cached host builder covers all 15 host targets with valid scripts and fingerprints', () => {
  assert.equal(HOST_BUILD_TARGETS.length, 15);
  for (const target of HOST_BUILD_TARGETS) {
    assert.equal(existsSync(target.script), true, 'Missing build script: ' + target.script);
    const fp = computeTargetFingerprint(target);
    assert.match(fp, /^[0-9a-f]{64}$/);
  }
});

test('CRIT-02: minifyCss strips comments/whitespace while preserving strings and calc()', () => {
  const sample = '/* header */\n.box > .item {\n  width: calc(100% - 16px);\n  content: "a /* not comment */ b";\n}\n';
  const min = minifyCss(sample);
  assert.equal(min, '.box>.item{width: calc(100% - 16px);content:"a /* not comment */ b"}\n');
});

test('HIGH-01: shared React 19 vendor runtime bundle exists with zero bare specifiers', () => {
  assert.equal(existsSync('frontend/vendor/react-runtime.js'), true);
  const runtime = readFileSync('frontend/vendor/react-runtime.js', 'utf8');
  assert.match(runtime, /createRoot/);
  assert.match(runtime, /mountReactHost/);
  assert.doesNotMatch(runtime, /\b(?:from|import)\s*["'](?:react|react-dom|scheduler)(?:\/[^"']*)?["']/);
});

test('HIGH-04: FundTracker react-ui components contain zero explicit any annotations', () => {
  for (const file of [
    'frontend/apps/FundTracker/react-ui/types.ts',
    'frontend/apps/FundTracker/react-ui/Registry.tsx',
    'frontend/apps/FundTracker/react-ui/Detail.tsx',
    'frontend/apps/FundTracker/react-ui/OpexAnalytics.tsx',
    'frontend/apps/FundTracker/react-ui/Overview.tsx',
    'frontend/apps/FundTracker/react-ui/RegistryFilters.tsx',
  ]) {
    const src = readFileSync(file, 'utf8');
    assert.doesNotMatch(src, /:\s*any\b|\bas\s+any\b/, 'Unexpected any in ' + file);
  }
});
