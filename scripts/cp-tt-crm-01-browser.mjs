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
  assert.equal(await page.locator('dialog').isVisible(),true);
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
} finally { await browser.close(); }
