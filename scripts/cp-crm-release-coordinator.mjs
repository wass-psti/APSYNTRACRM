import { execFileSync } from 'node:child_process';
import { selectRegressionWorkflows } from './cp-crm-release-regression-plan.mjs';
import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const shaPattern = /^[0-9a-f]{40}$/;
const failures = new Set(['failure', 'cancelled', 'timed_out', 'action_required', 'startup_failure', 'stale']);

// Evidence only: never authorize a merge or modify GitHub or production.
export function assess(snapshot) {
  const { mainSha, headSha, finalMainSha, finalHeadSha, open, finalOpen, baseRef, finalBaseRef, comparison, checks } = snapshot;
  const reasons = [];
  if (![mainSha, headSha, finalMainSha, finalHeadSha].every(value => typeof value === 'string' && shaPattern.test(value))) reasons.push('invalid-revision');
  if (mainSha !== finalMainSha || headSha !== finalHeadSha || open !== finalOpen || baseRef !== finalBaseRef) reasons.push('snapshot-changed');
  if (!open || baseRef !== 'main') reasons.push('not-open-main-candidate');
  if (!Number.isInteger(comparison?.behind_by) || comparison.behind_by < 0) reasons.push('comparison-unavailable');
  else if (comparison.behind_by > 0) reasons.push('candidate-behind-main');
  const counts = { total: 0, success: 0, skipped: 0, failed: 0, pending: 0, unknown: 0 };
  for (const check of checks) {
    counts.total += 1;
    if (check.head_sha !== headSha) counts.unknown += 1;
    else if (check.status !== 'completed') counts.pending += 1;
    else if (check.conclusion === 'success') counts.success += 1;
    else if (['skipped', 'neutral'].includes(check.conclusion)) counts.skipped += 1;
    else if (failures.has(check.conclusion)) counts.failed += 1;
    else counts.unknown += 1;
  }
  if (!counts.success) reasons.push('no-successful-checks');
  if (counts.failed) reasons.push('failed-checks');
  if (counts.pending) reasons.push('pending-checks');
  if (counts.unknown) reasons.push('unknown-checks');
  return { observation: reasons.length ? 'ATTENTION' : 'OBSERVED_CHECKS_PASS', reasons, counts, mergeAuthorized: false };
}

export function inspect(repository, number, api) {
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository) || !Number.isSafeInteger(number) || number <= 0) {
    throw new Error('Expected owner/repository and a positive PR number');
  }
  const root = 'repos/' + repository;
  const prPath = root + '/pulls/' + number;
  const mainPath = root + '/git/ref/heads/main';
  const pr = api(prPath);
  const mainSha = api(mainPath).object.sha;
  const headSha = pr.head.sha;
  if (![mainSha, headSha].every(value => typeof value === 'string' && shaPattern.test(value))) throw new Error('Invalid GitHub revision');
  const comparison = api(root + '/compare/' + mainSha + '...' + headSha);
  const checks = api(root + '/commits/' + headSha + '/check-runs?filter=latest&per_page=100', true).flatMap(page => page.check_runs);
  const finalPr = api(prPath);
  const finalMainSha = api(mainPath).object.sha;
  return {
    repository, number, mainSha, headSha, finalMainSha, finalHeadSha: finalPr.head.sha,
    comparison: { ahead_by: comparison.ahead_by, behind_by: comparison.behind_by, status: comparison.status },
    regressionPlan: selectRegressionWorkflows(comparison),
    ...assess({ mainSha, headSha, finalMainSha, finalHeadSha: finalPr.head.sha, open: pr.state === 'open', finalOpen: finalPr.state === 'open', baseRef: pr.base.ref, finalBaseRef: finalPr.base.ref, comparison, checks }),
    attentionChecks: checks.filter(check => check.head_sha !== headSha || check.status !== 'completed' || !['success', 'skipped', 'neutral'].includes(check.conclusion)).map(check => ({ name: check.name, status: check.status, conclusion: check.conclusion, url: check.html_url })),
    limitation: 'Observed GitHub check runs only; not a complete required-check, review, integration, or production certificate.'
  };
}

function githubApi(endpoint, paginate = false) {
  const args = ['api', endpoint];
  if (paginate) args.push('--paginate', '--slurp');
  return JSON.parse(execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, timeout: 60000 }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  try {
    console.log(JSON.stringify(inspect(process.argv[2] || '', Number(process.argv[3]), githubApi), null, 2));
  } catch (error) {
    console.error('Unable to inspect candidate:', error.message);
    process.exitCode = 1;
  }
}
