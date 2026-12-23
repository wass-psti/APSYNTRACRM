import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {fundTrackerRouteMigrations,replayRouteLoadingMigrations} from './crm-route-loading-replay.mjs';

test('route replay uses only existing, ordered app migration sources',async()=>{
  assert.ok(fundTrackerRouteMigrations.includes('20261216234255_cp_native_fund_tracker_context_01b.sql'));
  assert.equal(new Set(fundTrackerRouteMigrations).size,fundTrackerRouteMigrations.length);
  assert.deepEqual([...fundTrackerRouteMigrations].sort(),fundTrackerRouteMigrations);
  for(const file of fundTrackerRouteMigrations){
    assert.match(file,/^202612\d{8}_cp_(?:frt_|native_fund_tracker_context_)/);
    assert.ok((await readFile(new URL('../../supabase/migrations/'+file,import.meta.url),'utf8')).length>0);
  }
});

test('route replay refuses non-disposable targets before querying',async()=>{
  const old=process.env.GITHUB_ACTIONS;
  let queries=0;
  const db={query:async()=>{queries++;throw Error('unexpected query');}};
  try{
    delete process.env.GITHUB_ACTIONS;
    await assert.rejects(replayRouteLoadingMigrations(db,'postgres://localhost:5432/postgres'),/Disposable GitHub runner/);
    process.env.GITHUB_ACTIONS='true';
    await assert.rejects(replayRouteLoadingMigrations(db,'postgres://example.invalid/postgres'),/Loopback database/);
    assert.equal(queries,0);
  }finally{if(old===undefined)delete process.env.GITHUB_ACTIONS;else process.env.GITHUB_ACTIONS=old;}
});
