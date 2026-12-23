/** Signed browser acceptance against the isolated Supabase stack. */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { createRequire } from 'node:module';
import { extname, resolve, sep } from 'node:path';
import { chromium } from 'playwright';
import { seed } from './fixtures/frt-supabase-staging-seed.mjs';

assert.equal(process.env.GITHUB_ACTIONS,'true','Use a disposable GitHub runner');
const status=JSON.parse(await readFile(process.argv[2],'utf8'));
function localUrl(value) {
  const url=new URL(value);
  assert.ok(['127.0.0.1','localhost'].includes(url.hostname),'Acceptance must use loopback services');
  return url;
}
const api=localUrl(status.API_URL).origin;
const dbUrl=localUrl(status.DB_URL).toString();
const anon=status.ANON_KEY;
const service=status.SERVICE_ROLE_KEY;
assert.ok(anon&&service,'Disposable stack keys are required');
const {Client}=createRequire(resolve(process.env.FRT_WIZARD_TEST_DEPS,'package.json'))('pg');
const db=new Client({connectionString:dbUrl});
const root=resolve('.cloudflare-build','APSYNTRACRM');
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml'};
let origin,browser,rejectReact=false;
const server=createServer(async(req,res)=>{
  try{
    const path=new URL(req.url,origin).pathname;
    if(path==='/frontend/config.js'){
      return res.writeHead(200,{'content-type':'text/javascript'}).end(
        'export const SUPABASE_URL='+JSON.stringify(api)+';export const SUPABASE_PUBLISHABLE_KEY='+JSON.stringify(anon)+';export const APP_NAME="APSYNTRA CRM";');
    }
    if(path==='/'||path==='/index.html'){
      const html=(await readFile(resolve(root,'index.html'),'utf8')).replace(/connect-src ([^;]+);/,(_,sources)=>
        'connect-src '+sources.replace(/(?:https|wss):\/\/[^\s;]+\.supabase\.co\s*/g,'')+' '+api+' '+api.replace(/^http/,'ws')+';');
      return res.writeHead(200,{'content-type':'text/html'}).end(html);
    }
    const file=resolve(root,'.'+path);
    if(!file.startsWith(root+sep)||!(await stat(file)).isFile())return res.writeHead(404).end();
    if(rejectReact&&path.endsWith('/fund-tracker-react-wizard.js'))return res.writeHead(503).end();
    res.writeHead(200,{'content-type':mime[extname(file)]||'application/octet-stream'});
    createReadStream(file).pipe(res);
  }catch{ if(!res.headersSent)res.writeHead(404).end(); }
});

async function signIn(user) {
  const context=await browser.newContext({serviceWorkers:'block'});
  await context.route('**/*',route=>[origin,api].includes(new URL(route.request().url()).origin)?route.continue():route.abort());
  const page=await context.newPage();
  page.setDefaultTimeout(25000);
  await page.goto(origin+'/#/login');
  await page.locator('#login-form input[type=email]').fill(user.email);
  await page.locator('#login-form input[type=password]').fill(user.password);
  const [response]=await Promise.all([
    page.waitForResponse(res=>new URL(res.url()).pathname==='/auth/v1/token'),
    page.locator('#login-form button[type=submit]').click(),
  ]);
  assert.equal(response.status(),200,'Real GoTrue sign-in failed');
  const session=await response.json();
  assert.equal(session.user.id,user.actor);
  const headers={apikey:anon,authorization:'Bearer '+session.access_token};
  const verified=await context.request.get(api+'/auth/v1/user',{headers});
  assert.equal(verified.status(),200);
  assert.equal((await verified.json()).id,user.actor);
  await page.getByText('Secure session',{exact:true}).waitFor();
  const signed={context,page,headers};
  return signed;
}

async function rpc(session, name, data, expected=200) {
  const reply=await session.context.request.post(api+'/rest/v1/rpc/'+name,{headers:session.headers,data});
  const result=await reply.json();
  const diagnosis=reply.status()===expected?'':(' ('+String(result?.code||'')+' '+String(result?.message||'').slice(0,220)+')');
  assert.equal(reply.status(),expected,name+' returned '+reply.status()+diagnosis);
  return result;
}



const category='Christmas Party Expenses';
async function openWizard(page, mode) {
  await page.getByRole('button',{name:/New Fund Request/i}).first().click();
  const modal=page.locator('#modal-form');
  await modal.locator('[data-frt-wizard-form-'+mode+']').waitFor();
  await modal.locator('[data-frt-step="1"]').waitFor();
  return modal;
}

try{
  await db.connect();
  const requester=await seed(db,api,service);
  const countRows=async()=>Number((await db.query("select count(*) from public.frt_requests")).rows[0].count);
  const before=await countRows();
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  origin='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({headless:true});
  for(const mode of ['react','fallback']){
    console.log('SIGNED_WIZARD_MODE '+mode);
    rejectReact=mode==='fallback';
    const signed=await signIn(requester);
    const context=await rpc(signed,'native_fund_tracker_context',{});
    assert.equal(context.userId,requester.actor);
    assert.equal(context.role,'FINANCE_MANAGER');
    const {page}=signed;
    await page.goto(origin+'/#/fund-tracker');
    try{
      const wizard=await openWizard(page,mode==='react'?'react':'solid');
      const company=wizard.locator('[name=companyCode]');
      for(const code of ['WAO','WASS','PSTI']){
        await company.selectOption(code);
        assert.equal(await company.inputValue(),code);
      }
      await wizard.locator('[name=dateNeeded]').fill(new Date(Date.now()+86400000).toISOString().slice(0,10));
      await wizard.locator('[name=fundSource]').selectOption('CASH ON HAND');
      await wizard.locator('[name=expenseCategory]').first().selectOption(category);
      await wizard.locator('[name=expenseAmount]').first().fill('125.50');
      await wizard.locator('.frt-wizard-next').click();
      await wizard.locator('[data-frt-step="2"]').waitFor();
      await wizard.getByRole('button',{name:'Back',exact:true}).click();
      await wizard.locator('[data-frt-step="1"]').waitFor();
      assert.equal(await wizard.locator('[name=expenseAmount]').first().inputValue(),'125.50');
      assert.equal(await wizard.locator('[name=companyCode]').inputValue(),'PSTI');
      if(mode==='react'){
        await page.locator('.modal-close').first().click();
        await wizard.waitFor({state:'detached'});
        await page.reload();
        const restored=await openWizard(page,'react');
        assert.equal(await restored.locator('[name=expenseAmount]').first().inputValue(),'125.50');
        assert.equal(await restored.locator('[name=companyCode]').inputValue(),'PSTI');
      }
    }catch(error){
      console.log(await page.evaluate(()=>({
        hash:location.hash, visibleAlerts:[...document.querySelectorAll('[role="alert"]')].map(x=>x.textContent.trim()).slice(-3),
        activeWizard:!!document.querySelector('#modal-form [data-frt-wizard-host]')
      })));
      throw error;
    }finally{await signed.context.close();}
    console.log('SIGNED_WIZARD_PASS '+mode+': real signed company options and wizard lifecycle');
  }
  assert.equal(await countRows(),before,'Do not submit a financial record during host rehearsal');
  console.log('SIGNED_WIZARD_ACCEPTANCE_PASS: React draft reload, Solid fallback and zero new financial records');
}finally{
  await browser?.close();
  if(server.listening)await new Promise(resolve=>server.close(resolve));
  await db.end();
}
