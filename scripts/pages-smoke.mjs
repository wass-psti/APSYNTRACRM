/** Independent post-deployment smoke test against the LIVE GitHub Pages CDN.
 * No access tokens, cookies, database writes or server-side secrets are used.
 * Compares served assets with the exact checked-out source SHA.
 */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {setTimeout as sleep} from 'node:timers/promises';
import {classifyPagesSmokeHead} from './pages-smoke-supersession.mjs';
const origin='https://wass-psti.github.io/APSYNTRACRM/';
const sha=process.env.EXPECTED_DEPLOY_SHA || process.env.GITHUB_SHA || 'main';
const inMainCI=process.env.GITHUB_ACTIONS==='true' &&
 process.env.GITHUB_REF==='refs/heads/main';
const repository=process.env.GITHUB_REPOSITORY;
if(inMainCI && (repository!=='wass-psti/APSYNTRACRM'||sha!==process.env.GITHUB_SHA))
 throw Error('Pages smoke CI repository or commit mismatch');
const githubHeaders={
 'Accept':'application/vnd.github+json',
 ...(process.env.GH_TOKEN?{Authorization:'Bearer '+process.env.GH_TOKEN}:{})
};
async function githubJSON(path){
 const response=await fetch('https://api.github.com/repos/wass-psti/APSYNTRACRM/'+path,{
  headers:githubHeaders,redirect:'error',cache:'no-store',
  signal:AbortSignal.timeout(15000)
 });
 assert.equal(response.status,200,'GitHub Pages source ancestry HTTP '+response.status);
 return response.json();
}
async function sourceIsSuperseded(){
 if(!inMainCI)return false;
 const head=(await githubJSON('git/ref/heads/main'))?.object?.sha;
 if(head===sha)return false;
 // Never waive live verification for an unrelated or rewritten branch.
 const comparison=await githubJSON('compare/'+sha+'...'+head);
 return classifyPagesSmokeHead(sha,head,comparison)==='SUPERSEDED';
}
function reportSuperseded(){
 console.log('LIVE PAGES SMOKE: SUPERSEDED — a newer verified descendant is main.');
 console.log('This source commit was NOT deployment-verified. Latest main remains responsible for live verification.');
}
const paths=['index.html','frontend/apsyntra-styles.bundle.css','frontend/app.js','frontend/application-role-tabs.js','frontend/application-role-tabs.css','frontend/worktracer-route.js','frontend/apps/MaterialSourcing/native-screen.js','frontend/apps/MaterialSourcing/presentation.js','frontend/apps/MaterialSourcing/native-screen.css','frontend/apps/MaterialSourcing/request-lifecycle-ui.js','frontend/apps/MaterialSourcing/request-lifecycle.css','frontend/apps/MaterialSourcing/reconcile.js','frontend/apps/MaterialSourcing/pricing-panel.js','frontend/apps/MaterialSourcing/pricing-projection.js','frontend/apps/MaterialSourcing/lifecycle.js','frontend/apps/MaterialSourcing/bulk-import.js','frontend/apps/MaterialSourcing/bulk-import-ui.js','frontend/apps/MaterialSourcing/batch-operations.js','frontend/apps/MaterialSourcing/batch-operations-ui.js','frontend/apps/MaterialSourcing/procurement-reference.js','frontend/apps/MaterialSourcing/procurement-reference-ui.js','frontend/apps/MaterialSourcing/procurement-contract.js','frontend/apps/MaterialSourcing/procurement-workflow-ui.js','frontend/order-intake-operational-client.js','frontend/material-sourcing-atomic-create.js','frontend/material-sourcing-public-edit.js','frontend/material-sourcing-add-material.js','frontend/material-sourcing-application.js','frontend/fueltrans-lazy.js','frontend/board/import/import-ui.js','frontend/board/import/import-readiness.js','frontend/board/import/import-choice-setup.js','frontend/board/import/import-core.js','frontend/board/inline/inline-context.js','frontend/board/columns/column-recovery.js','frontend/board/bulk/bulk02-client.js','frontend/board/inline/typed-cmp02.js','frontend/board/columns/column-catalog.js','frontend/board/import/import-parse.js','frontend/excel-date-normalization.js','frontend/board-import.css','frontend/config.js','frontend/session.js','frontend/auth/account-flows.js','frontend/auth/password-policy.js','frontend/auth/markup.js',
 'frontend/data.js','frontend/platform-sync.js','frontend/dropdown-manager.js','frontend/dropdown-experience.js','frontend/foreground-overlay.js','frontend/select-experience.js','frontend/action-menu-experience.js','frontend/lucide-icons.js','frontend/order-intake-icons.js','frontend/search-experience.js','frontend/global-search.js','frontend/input-experience.js','frontend/metrics-experience.js','frontend/acceptance.js','frontend/pages-persistence.js',
 'frontend/pages-acceptance-ui.js','frontend/native-client.js','frontend/native-qa.js',
 'frontend/board/services/manifest.js','frontend/board/foundation/foundation.js','frontend/board/presentation/foundation-ui.js',
 'frontend/board/presentation/grid.js','frontend/tradelink-board-items.js','frontend/tradelink-application-route.js','frontend/tradelink-native.js','frontend/tradelink-ui.js','frontend/tradelink-domain-client.js','frontend/tradelink-application.js','frontend/tradelink-draft-workspace.js','frontend/tradelink-draft-state.js','frontend/global-search-native-loader.js','frontend/tradelink-revision-confirmation.js','frontend/tradelink/revision-display.js','frontend/tradelink-workflow-reference.js','frontend/tradelink-stage-a-signed-acceptance.js','frontend/tradelink-activity.js','frontend/tradelink-finance.js','frontend/board/scroll-state.js','frontend/board/presentation/loading.js','frontend/time-tracker-application.js','frontend/time-tracker-ui.js','frontend/time-tracker-reference-pages.js','frontend/fund-tracker-application.js','frontend/fund-tracker-native.js','frontend/fund-tracker-ui.js','frontend/fund-tracker-presentation.js','frontend/managed-time-tracker-groups.js','frontend/time-tracker-main-group.js','frontend/time-tracker-my-hours.js','frontend/time-tracker-team.js','frontend/time-tracker-monitor.js','frontend/time-tracker-gps.js','frontend/time-tracker-pixi-scene.js','frontend/board/services/tab-order.js','frontend/board/foundation/public-copy.js','frontend/board/acceptance/operational-qa.js',
 'frontend/board/acceptance/security-targets.js','frontend/board/acceptance/negative-acceptance.js','frontend/board/acceptance/security-ui.js','frontend/board/acceptance/negative-write.js',
 'frontend/role-configuration-ui.js','frontend/role-configuration-client.js','frontend/user-role-management.js',
 'frontend/frt-finance-readonly.js','frontend/frt-finance-ui.js','frontend/frt-finance-workflow.js','frontend/fund-tracker-application.css',
 'frontend/fueltrack-v3-ui.js','frontend/fueltrack-v3-application.js','frontend/fueltrack-v3-signed-views.js','frontend/fueltrack-v3-all-requests-redesign.css','frontend/fueltrack-v3-new-request.js','frontend/fueltrack-v3-new-request-redesign.css',
 'frontend/tradelink-application.css','frontend/styles.css','frontend/soft-minimalist.css','frontend/foreground-overlay.css','frontend/select-experience.css','frontend/action-menu-experience.css','frontend/search-experience.css','frontend/global-search.css','frontend/input-experience.css','frontend/metrics-experience.css','frontend/platform-sync.css','frontend/board-visual-refresh.css','frontend/board-overhaul-experience.css','frontend/board-loading.css','frontend/time-tracker-main-group.css','frontend/time-tracker-pixi-experience.css','frontend/time-tracker-clock-command.css','frontend/time-tracker-overview-command.css','frontend/time-tracker-log-command.css','frontend/time-tracker-log-admin.css','frontend/time-tracker-reports-command.css','frontend/time-tracker-calendar-command.css','frontend/time-tracker-overtime-command.css','frontend/time-tracker-ot-reference.css','frontend/time-tracker-my-hours-command.css','frontend/time-tracker-team-command.css','frontend/time-tracker-monitor-command.css','frontend/time-tracker-gps-command.css','frontend/time-tracker-application.css','frontend/sidebar-experience.css','frontend/sidebar-visuals.js','frontend/workspace-ui.css','frontend/workspace-ui.js','frontend/workspace-invitation-client.js','frontend/workspace-invitation-acceptance.js','frontend/workspace-lifecycle-client.js','frontend/workspace-b2-signed-acceptance.js','frontend/workspace-b3-signed-read-preflight.js','frontend/workspace-b3-deployed-https-acceptance.js','frontend/workspace-b3-foreign-rls-denial.js','frontend/workspace-b3-revoked-session-denial.js',
 'frontend/overview-experience.css','frontend/overview-visuals.js','frontend/mobile-home.css','frontend/apps/TimeTracker/time-tracker-add-department-modal.css','frontend/apps/TimeTracker/time-tracker-ojt.css',
 'frontend/board-catalog-experience.css','frontend/board/presentation/catalog-visuals.js',
 'frontend/foundation-experience.css','frontend/foundation-visuals.js',
 'frontend/security-experience.css','frontend/security-experience.js',
 'frontend/role-configuration-experience.css','frontend/role-configuration-visuals.js',
 'frontend/user-role-experience.css','frontend/user-role-visuals.js',
 'frontend/settings-experience.css','frontend/settings-visuals.js',
 'frontend/pages-acceptance-experience.css','frontend/pages-acceptance-visuals.js',
 'frontend/apsyntra-logo.webp','frontend/time-tracker-map.js',
 'frontend/time-tracker-log.js','frontend/time-tracker-gps.js',
 'frontend/time-tracker-gps.css','frontend/initialization-core.js',
 'frontend/initialization-core.css',
 'paseo/index.html','paseo/pages-redirect.js','paseo/pages-restore.js',
 'paseo/assets/index-B7JvIaHa.js','paseo/assets/index-BnBeAX06.css'];
const digest=x=>createHash('sha256').update(x).digest('hex');
function url(path){
 const remote=new URL(path==='index.html'?'./':path,origin);
 remote.searchParams.set('deploy_verify',sha);
 assert.equal(remote.origin,'https://wass-psti.github.io');
 return remote;
}
async function fetchAsset(path){
 const response=await fetch(url(path),{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});
 assert.equal(response.status,200,path+' HTTP '+response.status);
 const type=response.headers.get('content-type')||'';
 const suffix=path.split('.').at(-1);
 assert.ok(suffix==='js'?(/javascript/.test(type)):suffix==='css'?type.includes('text/css'):suffix==='webp'?type.includes('image/webp'):type.includes('text/html'),
  path+' MIME '+type);
 const data=Buffer.from(await response.arrayBuffer());
 assert.ok(data.length>0,path+' empty');
 const local=readFileSync(path);
 assert.equal(digest(data),digest(local),path+' is stale or modified on the CDN');
}
async function check(){
 for(const path of paths){await fetchAsset(path);console.log('PASS: live '+path);}
 if(process.env.VERIFY_PRIVATE_SOURCE_EXCLUSION==='true'){
  const privatePaths=[
   'supabase/functions/apsyntra-native-issues/index.ts',
   'supabase/functions/_shared/ws02d-trusted.ts',
   'scripts/verify-pages-source.mjs',
   'scripts/package-cloudflare-assets.mjs',
   'docs/CP-CRM-CF-01.md',
   'wrangler.jsonc',
   'package.json',
   'frontend/apps/Paseo/source/src/app/router.tsx'
  ];
  for(const path of privatePaths){
   const response=await fetch(url(path),{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});
   assert.equal(response.status,404,'Private source must not be published: '+path+' HTTP '+response.status);
   console.log('PASS: private source excluded '+path);
  }
 }
 const backend=new URL('https://jtlusodorfnyzgyuewkz.supabase.co/auth/v1/health');
 const key=readFileSync('frontend/config.js','utf8').match(/sb_publishable_[A-Za-z0-9_]+/)?.[0];
 assert.ok(key,'Public publishable key missing');
 const response=await fetch(backend,{headers:{apikey:key},redirect:'error',signal:AbortSignal.timeout(15000)});
 assert.equal(response.status,200,'Supabase Auth health HTTP '+response.status);
 console.log('PASS: approved HTTPS Supabase Auth endpoint is reachable');
 const edge=new URL('https://jtlusodorfnyzgyuewkz.supabase.co/functions/v1/apsyntra-native-issues');
 const denied=await fetch(edge,{method:'POST',headers:{apikey:key,'content-type':'application/json'},body:'{}',redirect:'error',signal:AbortSignal.timeout(15000)});
 assert.ok([401,403].includes(denied.status),
  'Hosted native Issue endpoint must reject unsigned requests (HTTP '+denied.status+')');
 console.log('PASS: hosted native Issue endpoint rejects requests without a signed bearer');
}
let last;
for(let attempt=1;attempt<=25;attempt++){
 // CDN contents are inherently mutable. Do not compare a superseded source
 // against newer production assets and then report a false source regression.
 if(await sourceIsSuperseded()){reportSuperseded();process.exit(0);}
 try{
  await check();
  if(await sourceIsSuperseded()){reportSuperseded();process.exit(0);}
  console.log('LIVE PAGES SMOKE: PASS for '+sha);process.exit(0);
 }catch(error){
  last=error;console.error('Deployment propagation attempt '+attempt+': '+error.message);
  if(attempt<25)await sleep(4000);
 }
}
console.error('LIVE PAGES SMOKE: FAIL — '+last?.message);
process.exitCode=1;
