import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 const origin='https://employee-evaluation-fixture.test', frontend=resolve('frontend');
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(url.origin!==origin||!url.pathname.startsWith('/frontend/'))return route.abort();
  const path=resolve('.'+url.pathname);
  if(!path.startsWith(frontend+'/'))return route.abort();
  try{await route.fulfill({body:await readFile(path),contentType:({'.html':'text/html','.js':'text/javascript','.css':'text/css'})[extname(path)]||'text/plain'});}
  catch{await route.fulfill({status:404,body:'Not found'});}
 });
 await page.goto(origin+'/frontend/tests/fixtures/employee-evaluation-preview.html');
 await page.locator('.ee-card').first().waitFor();
 assert.equal(await page.locator('.ee-card').count(),2);
 assert.match(await page.locator('[data-ee-grid]').textContent(),/Directory identifier: aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/);
 assert.match(await page.locator('[data-ee-grid]').textContent(),/Directory identifier: SYN-001/);
 assert.match(await page.locator('[data-ee-period]').textContent(),/Internal UUIDs are not company-issued employee codes/);
 await page.getByRole('searchbox').fill('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
 assert.equal(await page.locator('.ee-card').count(),1);
 await page.getByRole('searchbox').fill('');
 assert.match(await page.locator('[data-ee-period]').textContent(),/No evaluation period configured/);
 await page.getByRole('searchbox').fill('Finance');assert.equal(await page.locator('.ee-card').count(),1);
 await page.getByRole('searchbox').fill('');await page.locator('[data-ee-department]').selectOption('department:engineering');
 assert.equal(await page.locator('.ee-card').count(),1);
 await page.setViewportSize({width:375,height:800});
 await page.evaluate(()=>document.documentElement.dataset.theme='dark');
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
 assert.equal(await page.locator('.ee-app').evaluate(node=>getComputedStyle(node).colorScheme),'dark');
 await page.evaluate(()=>window.fixtureFailure=true);
 await page.getByRole('button',{name:'Refresh'}).click();
 await page.getByRole('status').filter({hasText:'could not load'}).waitFor();
 assert.equal(await page.locator('.ee-card').count(),0);
 await page.evaluate(()=>window.fixtureFailure=false);
 await page.getByRole('button',{name:'Refresh'}).click();
 await page.locator('.ee-card').first().waitFor();
 await page.locator('[data-ee-department]').selectOption('');
 await page.evaluate(()=>window.fixtureSupervisor=true);
 await page.getByRole('button',{name:'Refresh'}).click();
 await page.locator('[data-ee-own] .ee-card').waitFor();
 assert.equal(await page.locator('[data-ee-grid] .ee-card').count(),1);
 assert.match(await page.locator('[data-ee-own]').textContent(),/Fixture Admin/);
 assert.equal(await page.locator('.ee-metric strong').first().textContent(),'1');
 await page.evaluate(()=>window.fixtureNonstandard=true);
 await page.getByRole('button',{name:'Refresh'}).click();
 await page.locator('[data-ee-departments]').filter({hasText:'QA ONLY: 1'}).waitFor();
 await page.locator('[data-ee-department]').selectOption('department:QA ONLY');
 assert.equal(await page.locator('[data-ee-grid] .ee-card').count(),1);
 assert.match(await page.locator('[data-ee-grid]').textContent(),/QA ONLY/);
 assert.deepEqual(errors,[]);
 console.log('PASS: isolated signed-adapter simulation, search, filter, missing settings, mobile, dark theme, retry and stale-data removal');
}finally{await browser.close();}
