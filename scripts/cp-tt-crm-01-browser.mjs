import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { chromium } from 'playwright';

const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN || undefined});
try {
  const page=await browser.newPage({viewport:{width:1440,height:1000}});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const origin='https://tooltrace-fixture.test';
  const frontend=resolve('frontend');
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.origin!==origin || !url.pathname.startsWith('/frontend/')) return route.abort();
    const path=resolve('.'+url.pathname);
    if(!path.startsWith(frontend+'/')) return route.abort();
    const types={'.html':'text/html','.js':'text/javascript','.css':'text/css'};
    try{await route.fulfill({body:await readFile(path),contentType:types[extname(path)]||'text/plain'});}
    catch{await route.fulfill({status:404,body:'Not found'});}
  });
  await page.goto(origin+'/frontend/tests/fixtures/tool-traceability-preview.html');
  await page.locator('[data-metric="total"] strong').waitFor();
  assert.equal(await page.locator('[data-metric="total"] strong').textContent(),'6');
  await page.locator('[data-input="search"]').fill('wrench');
  assert.equal(await page.locator('[data-slot="catalog"] button').count(),2);
  await page.locator('[data-item-id="t1"]').click();
  await page.locator('[data-item-id="t2"]').dragTo(page.locator('[data-drop="tools"]'));
  assert.equal(await page.locator('[data-slot="selected-tools"] button').count(),2);
  await page.locator('[data-item-id="p1"]').dragTo(page.locator('[data-drop="leader"]'));
  await page.locator('[data-item-id="p2"]').click();
  await page.locator('[data-input="end"]').fill('2026-11-28');
  assert.equal(await page.locator('[data-ttr-action="review"]').isDisabled(),true);
  await page.locator('[data-input="end"]').fill('2026-11-30');
  await page.locator('[data-input="purpose"]').fill('Fixture repair');
  await page.locator('[data-ttr-action="review"]').click();
  assert.equal(await page.locator('dialog:not(.ttr-detail)').isVisible(),true);
  assert.match(await page.locator('[data-slot="summary"]').textContent(),/Fixture repair/);
  await page.locator('[data-ttr-action="submit"]').click();
  await page.locator('[data-slot="notice"]').filter({hasText:'Preview request submitted'}).waitFor();
  assert.equal(await page.locator('[data-metric="available"] strong').textContent(),'1');
  await page.locator('[data-ttr-action="my"]').click();
  assert.equal(await page.locator('[data-slot="requests"] article').count(),1);
  await page.setViewportSize({width:375,height:800});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
  assert.deepEqual(errors,[]);
  console.log('PASS: desktop dashboard, duplicate-name selection, drag/drop, roster, date validation, review, fixture submit, My Requests, mobile overflow');
  await page.setViewportSize({width:1440,height:1000});
  await page.locator('[data-ttr-action="my"]').click();
  for (const reference of ['TRC-DEMO-0001','TRC-DEMO-0002','TRC-DEMO-0003']) {
    await page.getByRole('button',{name:'View details for '+reference}).click();
    await page.locator('.ttr-detail').waitFor();
    assert.match(await page.locator('[data-slot="detail-content"]').textContent(),new RegExp(reference));
    await page.locator('[data-ttr-action="close-detail"]').click();
  }
  // Exercise the real signed repository and native dashboard against an isolated
  // RPC simulator, not an authenticated production account or real inventory.
  async function mountSigned() {
    await page.evaluate(async()=>{
      const {createToolTraceabilityRepository}=await import('/frontend/apps/ToolTraceability/repository.js');
      const {mountToolTraceability}=await import('/frontend/apps/ToolTraceability/dashboard.js');
      const {createFixtureRepository}=await import('/frontend/tests/fixtures/tool-traceability-preview.js');
      const data=JSON.parse(localStorage.getItem('signed-fixture-data')||'null')||await createFixtureRepository().load();
      const auth={isSignedIn:true,userId:'fixture-signed'};
      const save=()=>localStorage.setItem('signed-fixture-data',JSON.stringify(data));
      window.ttCalls=0;window.ttBehavior='ok';
      const api={async rpc(name,args){
        if(name.endsWith('create_request_with_team_v2')){
          window.ttCalls++;
          const fields=args.p_fields;
          if(window.ttBehavior==='conflict'){
            data.tools.find(t=>t.id===fields.tools.linkedItems[0].id).availability='Pending Approval';
            save();
            throw Object.assign(new Error('Tool unavailable'),{status:409,code:'40001'});
          }
          const tools=fields.tools.linkedItems.map(item=>data.tools.find(t=>t.id===item.id));
          if(tools.some(t=>t.availability!=='Available'))throw Object.assign(new Error('Tool unavailable'),{status:409,code:'40001'});
          for(const t of tools){t.availability='Pending Approval';t.borrowedQuantity=1;}
          const row={...fields,id:'signed-'+(data.requests.length+1),reference:'TRC-SIGNED-'+(data.requests.length+1),requestStatus:'Pending Approval',loggedBy:[{id:auth.userId}],tools:{linkedItems:tools.map(t=>({id:t.id,name:t.name}))}};
          data.requests.unshift(row);save();
          if(window.ttBehavior==='lost')throw Object.assign(new Error('Network interrupted'),{mayHaveCommitted:true});
          return row;
        }
        const rows=name.endsWith('list_tools')?data.tools:name.endsWith('personnel_list_v2')?data.personnel:name.endsWith('list_my_requests_v1')?data.requests.filter(r=>r.loggedBy?.[0]?.id===auth.userId):data.requests;
        return {items:structuredClone(rows),total:rows.length,cursor:null};
      }};
      const repo=createToolTraceabilityRepository({auth,api,workspaceId:'fixture-workspace'});
      await mountToolTraceability(document.querySelector('#app'),repo,{today:'2026-11-29'}).ready;
    });
  }
  await page.setViewportSize({width:1440,height:1000});
  await page.reload();
  await mountSigned();
  const choose=async(id,purpose)=>{
    await page.locator('[data-item-id="'+id+'"]').click();
    await page.locator('[data-item-id="p1"]').click();
    await page.locator('[data-input="end"]').fill('2026-11-30');
    await page.locator('[data-input="purpose"]').fill(purpose);
    await page.locator('[data-ttr-action="review"]').click();
  };
  await choose('t1','Signed request');
  assert.equal(await page.locator('[data-ttr-action="submit"]').textContent(),'Submit Request');
  await page.locator('[data-ttr-action="submit"]').evaluate(button=>{button.click();button.click();});
  await page.locator('[data-slot="notice"]').filter({hasText:'Request TRC-SIGNED-4 submitted.'}).waitFor();
  assert.equal(await page.evaluate(()=>window.ttCalls),1);
  assert.equal(await page.locator('[data-item-id="t1"]').isDisabled(),true);
  assert.equal(await page.locator('[data-slot="ledger-title"]').textContent(),'My Requests');
  assert.equal(await page.locator('[data-slot="requests"] article').count(),1);
  await page.reload();
  await mountSigned();
  await page.locator('[data-ttr-action="my"]').click();
  assert.equal(await page.locator('[data-slot="requests"] article').count(),1);
  assert.equal(await page.locator('[data-item-id="t1"]').isDisabled(),true);
  await page.evaluate(()=>window.ttBehavior='conflict');
  await choose('t2','Preserve after conflict');
  await page.locator('[data-ttr-action="submit"]').click();
  await page.locator('[data-slot="notice"]').filter({hasText:'Tool unavailable'}).waitFor();
  assert.equal(await page.locator('[data-input="purpose"]').inputValue(),'Preserve after conflict');
  assert.equal(await page.locator('[data-ttr-action="review"]').isDisabled(),true);
  await page.locator('[data-slot="selected-tools"] button').click();
  await page.setViewportSize({width:375,height:800});
  await page.evaluate(()=>window.ttBehavior='lost');
  await choose('t5','Recover lost receipt');
  await page.locator('[data-ttr-action="submit"]').click();
  await page.locator('[data-slot="notice"]').filter({hasText:'Recovered saved request TRC-SIGNED-5'}).waitFor();
  assert.equal(await page.locator('[data-slot="requests"] article').count(),2);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
  assert.deepEqual(errors,[]);
  console.log('PASS: isolated signed RPC simulator — native submission, rapid double-click, server conflict draft recovery, receipt recovery, reload persistence, My Requests and mobile layout');
} finally { await browser.close(); }
