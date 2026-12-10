import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const read=(path)=>readFileSync(new URL(path,import.meta.url),'utf8');

test('TradeLink repository uses workspace-wide visibility messaging and Philippine date presets',()=>{
 const app=read('../app.js');
 assert.match(app,/message:documents\?'Showing all TradeLink documents in this workspace\.'/);
 assert.doesNotMatch(app,/Showing documents available to the signed-in account/);
 assert.match(app,/tradeLinkDateRangePreset\(button\.dataset\.range\)/);
 assert.doesNotMatch(app,/const utcToday=/);
});

test('TradeLink React revision history is mounted with a usable native fallback',()=>{
 const app=read('../app.js');
 const draft=read('../tradelink-draft-workspace.js');
 assert.match(app,/syncTradeLinkReactHost/);
 assert.match(app,/tradeLinkPreview\.revisions/);
 assert.match(draft,/data-tradelink-react-approval-host/);
 assert.match(draft,/tradeLinkDateInManila\(\)/);
 assert.match(draft,/data-tradelink-react-root hidden/);
 assert.match(draft,/data-tradelink-react-fallback/);
 assert.match(draft,/tradelink-document-revision-open/);
});

test('TradeLink React bundle is built for development, tests and production packaging',()=>{
 const packageJson=JSON.parse(read('../../package.json'));
 assert.equal(packageJson.scripts['build:tradelink-react'],'node scripts/build-tradelink-react-host.mjs');
 for(const name of ['prebuild','predev','pretest']){
  assert.match(packageJson.scripts[name],/npm run build:tradelink-react/);
 }
 assert.match(packageJson.scripts['build:cloudflare:production'],/npm run build:tradelink-react/);
 assert.match(packageJson.scripts.check,/node --check scripts\/build-tradelink-react-host\.mjs/);
 assert.match(read('../../.gitignore'),/frontend\/apps\/TradeLink\/ui\/generated\//);
});

test('CP-TL-USE-TIME-01 preserves existing read gates and does not change database grants',()=>{
 const migration=read('../../supabase/migrations/20261210041500_cp_tl_use_time_01_shared_visibility_timezone.sql');
 assert.match(migration,/private\.tl03_can_view_documents\(p_board_id\)/);
 assert.match(migration,/d\.workspace_id=v_workspace/);
 assert.match(migration,/d\.deleted_at IS NULL/);
 assert.match(migration,/AND \(v_can_manage OR d\.hidden_at IS NULL\)/);
 assert.match(migration,/AT TIME ZONE ''Asia\/Manila''/);
 assert.match(migration,/has_function_privilege/);
 assert.doesNotMatch(migration,/\bGRANT\s+EXECUTE\b|\bREVOKE\s+ALL\b/i);
 assert.doesNotMatch(migration,/gradient descent|backpropagation|fine.?tun|training loop/i);
});

test('CP-TL-USE-TIME-01 runs database and frontend acceptance on pull requests',()=>{
 const workflow=read('../../.github/workflows/cp-tl-opt-01-repository-acceptance.yml');
 assert.match(workflow,/pull_request:/);
 assert.match(workflow,/frontend\/tests\/tradelink-\*\.test\.mjs/);
 assert.match(workflow,/frontend-regression:/);
 assert.match(workflow,/run: npm run test:tradelink-react/);
});
