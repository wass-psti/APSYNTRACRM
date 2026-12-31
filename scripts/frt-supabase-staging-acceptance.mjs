/** Real disposable Supabase Auth, PostgREST and Storage; all endpoints must be loopback. */
import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname, resolve, sep } from 'node:path';
import { chromium } from 'playwright';
import { unzipSync, strFromU8 } from 'fflate';
import { seed } from './fixtures/frt-supabase-staging-seed.mjs';
import { parseFundTrackerApplicationRoute } from '../frontend/apps/FundTracker/fund-tracker-application.js';

function loopback(value) {
  const url = new URL(value);
  assert.ok(['localhost','127.0.0.1'].includes(url.hostname), 'Staging endpoint must be loopback');
  return url;
}
const status = JSON.parse(await readFile(process.argv[2], 'utf8'));
const api = loopback(status.API_URL).origin;
const dbUrl = loopback(status.DB_URL);
const anon = status.ANON_KEY;
const serviceRole = status.SERVICE_ROLE_KEY;
assert.ok(anon && serviceRole, 'Local Auth client keys are unavailable');
const toolsPath = resolve(process.env.FRT_TEST_TOOLS);
const { Client } = createRequire(resolve(toolsPath,'package.json'))('pg');
const selectSource = await readFile(resolve('frontend/select-experience.js'),'utf8');
const floatingAssets = new Map();
for (const module of ['core','dom']) {
  const artifact = 'floating-ui.'+module+'.umd.min.js';
  const url = 'https://unpkg.com/@floating-ui/'+module+'@1.8.0/dist/'+artifact;
  assert.ok(selectSource.includes("'"+url+"'"),'Acceptance asset must match the exact production URL');
  floatingAssets.set(url,await readFile(resolve(toolsPath,artifact)));
}
const localOnly = route => [origin,api].includes(new URL(route.request().url()).origin)?route.continue():route.abort();
const stagingRoute = route => {
  const bytes = floatingAssets.get(route.request().url());
  if (bytes && route.request().method()==='GET') return route.fulfill({status:200,contentType:'text/javascript',body:bytes});
  return localOnly(route);
};
const db = new Client({connectionString:dbUrl.toString()});
const sourceRoot = resolve('.');
const representation = {'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.css':'text/css','.svg':'image/svg+xml','.json':'application/json'};
const digest = value => createHash('sha256').update(value).digest('hex');
let origin, browser;
const server = createServer(async (req,res) => {
  const path = new URL(req.url,origin).pathname;
  try {
    if (path === '/frontend/config.js') {
      const config = 'export const SUPABASE_URL='+JSON.stringify(api)+';export const SUPABASE_PUBLISHABLE_KEY='+JSON.stringify(anon)+';export const APP_NAME="APSYNTRA CRM";';
      return res.writeHead(200,{'Content-Type':'text/javascript'}).end(config);
    }
    if (path === '/' || path === '/index.html') {
      const html = await readFile(resolve(sourceRoot,'index.html'),'utf8');
      // Mirror staging's CSP configuration without changing the qualified production HTML.
      const stagedHtml = html.replace(/connect-src ([^;]+);/, (_match, sources) => {
        const nonProduction = sources.replace(/(?:https|wss):\/\/[^\s;]+\.supabase\.co\s*/g,'');
        return 'connect-src ' + nonProduction + ' ' + api + ' ' + api.replace(/^http/, 'ws') + ';';
      });
      assert.notEqual(stagedHtml,html,'Staging HTML must allow the disposable Supabase endpoint');
      return res.writeHead(200,{'Content-Type':'text/html'}).end(stagedHtml);
    }
    const file = resolve(sourceRoot, '.' + (path==='/'?'/index.html':path));
    if (!file.startsWith(sourceRoot+sep) || !(await stat(file)).isFile()) return res.writeHead(404).end();
    res.writeHead(200,{'Content-Type':representation[extname(file)]||'application/octet-stream'});
    createReadStream(file).pipe(res);
  } catch { if(!res.headersSent)res.writeHead(404).end(); }
});

try {
  await db.connect();
  const fixture = await seed(db,api,serviceRole);
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  origin = 'http://127.0.0.1:'+server.address().port;
  browser = await chromium.launch({headless:true});
  const context = await browser.newContext({acceptDownloads:true,serviceWorkers:'block'});
  await context.route('**/*',stagingRoute);
  const page = await context.newPage();
  page.setDefaultTimeout(25000);
  const legacy = [], nativeResponses = [], downloads = [], errors = [];
  let observing = false, observedAt = null;
  let nativePhase = null;
  const legacyTrace=[], legacyInitiators=[];
  // Diagnostic only: retain exact initiating function and route without any
  // credentials, request bodies, query strings, or response contents.
  const cdp=await context.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Debugger.enable');
  await cdp.send('Debugger.setAsyncCallStackDepth',{maxDepth:12});
  cdp.on('Network.requestWillBeSent',event=>{
    const url=new URL(event.request.url);
    if(!observing||url.origin!==api||!url.pathname.endsWith('/wm_list_boards')||event.request.method!=='POST')return;
    const frames=[];
    for(let stack=event.initiator?.stack;stack&&frames.length<50;stack=stack.parent){
      for(const frame of stack.callFrames||[]){
        let pathname='';
        try{pathname=frame.url?new URL(frame.url).pathname:'';}catch{}
        frames.push({fn:frame.functionName,path:pathname,line:frame.lineNumber});
        if(frames.length>=50)break;
      }
    }
    legacyInitiators.push({elapsed:Math.round(performance.now()-observedAt),frames});
  });
  const nativeRequestPhases = new Map(), nativeExposures = [];
  const nativePost = request => {
    const url = new URL(request.url());
    return url.origin === api && url.pathname === '/rest/v1/rpc/native_fund_tracker_context' && request.method() === 'POST';
  };
  const phaseMatchesRoute = (phase, url) => {
    const route = parseFundTrackerApplicationRoute(new URL(url).hash);
    return route?.companyCode === phase.company &&
      (phase.record ? route.record?.requestId === phase.record : !route.record);
  };
  page.on('pageerror',e=>errors.push(e.message));
  page.on('requestfailed', request => {
    const url=new URL(request.url());
    if(url.origin===api)console.error('Staging request failed:',url.pathname,request.failure()?.errorText);
  });
  page.on('request',request => {
    if (!observing) return;
    if (nativePost(request) && nativePhase && phaseMatchesRoute(nativePhase,request.frame().url()))
      nativeRequestPhases.set(request,nativePhase);
    const path = new URL(request.url()).pathname;
    const rpc = path.split('/').pop();
    if (/^(native_application_board_context|work_board_access|wm_(?:list_boards|get_board.*|board_access))$/.test(rpc)) {
      if (!(rpc==='native_application_board_context' && request.postDataJSON()?.p_module_id==='time-tracker')) {
        legacy.push(rpc);
        const route=parseFundTrackerApplicationRoute(new URL(request.frame().url()).hash);
        legacyTrace.push({rpc,elapsed:Math.round(performance.now()-observedAt),phase:nativePhase?.name??'background',
          view:route?.view??'not-frt',record:!!route?.record,company:route?.companyCode??null});
      }
    }
  });
  page.on('response',response => {
    const path = new URL(response.url()).pathname;
    if (nativePost(response.request())) nativeResponses.push({
      company:nativeRequestPhases.get(response.request())?.company ?? null,
      phase:nativeRequestPhases.get(response.request())?.name ?? 'background',
      status:response.status()
    });
    if (path.startsWith('/storage/v1/object/authenticated/frt-attachments/')) downloads.push(response.status());
  });
  await page.goto(origin+'/#/login',{waitUntil:'domcontentloaded'});
  await page.locator('#login-form input[type=email]').fill(fixture.email);
  await page.locator('#login-form input[type=password]').fill(fixture.password);
  const [auth] = await Promise.all([
    page.waitForResponse(res=>new URL(res.url()).pathname==='/auth/v1/token'),
    page.locator('#login-form button[type=submit]').click(),
  ]);
  assert.equal(auth.status(),200,'GoTrue password sign-in failed');
  assert.equal((await auth.json()).user?.id,fixture.actor,'GoTrue did not authenticate Finance');
  await page.getByText('Secure session',{exact:true}).waitFor();
  observedAt=performance.now();
  observing = true;
  // Bind each required route to its signed native POST initiated during this
  // exact phase, rather than counting all responses (including background
  // refreshes or preflights). Complete visible readiness before navigating.
  const exposeNativeRoute = async (company,name,record,navigate,ready) => {
    assert.equal(nativePhase,null,'Previous native route phase is still active');
    const phase={company,name,record};
    nativePhase=phase;
    try {
      const [response]=await Promise.all([
        page.waitForResponse(response=>nativeRequestPhases.get(response.request())===phase),
        navigate()
      ]);
      assert.equal(response.status(),200,company+' '+name+' signed native context failed');
      const signed=await response.json();
      assert.equal(signed.contract,'native-app-context-v1');
      assert.equal(signed.moduleId,'fund-released-tracker');
      assert.equal(signed.userId,fixture.actor,'Finance route resolved a different user');
      assert.equal(signed.workspaceId,'00000000-0000-4000-8000-000000000001');
      assert.equal(signed.role,'FINANCE_MANAGER','Finance route resolved a different role');
      await ready();
      assert.ok(phaseMatchesRoute(phase,page.url()),company+' '+name+' incorrect route');
      nativeExposures.push({company,phase:name});
      console.log('PASS signed native route',company,name);
    } catch(error) {
      console.error('STAGING NATIVE ROUTE DIAGNOSTIC',JSON.stringify({
        company,phase:name,statuses:nativeResponses,routeMatches:phaseMatchesRoute(phase,page.url())
      }));
      throw error;
    } finally {
      nativePhase=null;
    }
  };
  // Do not create additional register reads solely for assertions: inspect
  // the real authenticated registry POST and its actual rendered row.
  const expectOutstandingRegister = page => page.waitForResponse(response => {
    const request=response.request();
    return new URL(response.url()).origin===api &&
      ['/rest/v1/rpc/frt_register_page','/rest/v1/rpc/frt_register_page_v2'].includes(new URL(response.url()).pathname) &&
      request.method()==='POST' && request.postDataJSON()?.p_company==='WASS' &&
      request.postDataJSON()?.p_search==='';
  });
  const verifyOutstandingRegistry = async (page,response,role) => {
    assert.equal(response.status(),200,role+' signed register projection failed');
    const payload=await response.json();
    for (const entry of fixture.outstandingCases) {
      const rows=payload.rows.filter(row=>row.id===entry.id);
      assert.equal(rows.length,1);
      assert.equal(rows[0].liquidation_status,'APPROVED');
      assert.equal(rows[0].liquidation_outstanding,entry.expected);
      assert.ok(Date.parse(rows[0].deadline_at)<Date.now());
      assert.equal(rows[0].is_own,role==='REQUESTOR');
      const row=page.locator('tr').filter({has:page.locator('[data-action="frt-finance-detail"][data-request-id="'+entry.id+'"]')});
      await row.waitFor({state:'visible'});
      assert.equal(await row.count(),1);
      assert.equal(await row.evaluate(node=>node.classList.contains('is-overdue')),entry.expected);
      assert.equal(await row.locator('.frt-ref-overdue').count(),entry.expected?1:0);
    }
    console.log('STAGING PASS:',role,'signed overdue approved partial; fully settled approved row has no overdue marker.');
  };
  for (const company of fixture.companies) {
    const request = fixture.requests[company];
    const nativeRoute = origin+'/#/fund-tracker/record/'+company+'/'+request;
    const registryRow = page.locator('[data-action="frt-finance-detail"][data-request-id="'+request+'"]')
      .filter({hasText:company+' Staging Request'}).first();
    const header = page.locator('[data-frt-detail-root] .frt-reference-detail-subtitle').filter({hasText:company+' Staging Request'});
    const registryReady=async()=>{
      await page.locator('[data-frt-detail-root]').waitFor({state:'detached'});
      await registryRow.waitFor({state:'visible'});
    };
    const outstandingResponse=company==='WASS'?expectOutstandingRegister(page):null;
    await exposeNativeRoute(company,'registry',null,
      ()=>page.goto(origin+'/#/fund-tracker?company='+company,{waitUntil:'domcontentloaded'}),registryReady);
    if(outstandingResponse) await verifyOutstandingRegistry(page,await outstandingResponse,'FINANCE_MANAGER');
    await exposeNativeRoute(company,'detail',request,
      ()=>page.goto(nativeRoute,{waitUntil:'domcontentloaded'}),()=>header.waitFor({state:'visible'}));
    const timeline=page.locator('[data-frt-detail-audit]');
    await timeline.getByText('Actor: Disposable Requestor',{exact:true}).waitFor();
    await timeline.getByText('Actor: Disposable Finance',{exact:true}).waitFor();
    const auditText=await timeline.innerText();
    assert.ok(!auditText.includes(fixture.actor.slice(0,8))&&!auditText.includes(fixture.peer.slice(0,8)),'Timeline exposed actor ID');
    const attach = page.locator('[data-frt-detail-root] [data-frt-section=attachment-upload]');
    await attach.click();
    const fileName = company+'-staging.bin';
    const original = Buffer.concat([Buffer.from(company+'\r\n'),randomBytes(1321)]);
    await page.locator('#frt-attachment-file').setInputFiles({name:fileName,mimeType:'application/octet-stream',buffer:original});
    await page.getByRole('button',{name:'Upload attachment',exact:true}).click();
    await page.locator('[data-frt-attachments-status]').filter({hasText:'File registered and original bytes verified.'}).waitFor();
    await exposeNativeRoute(company,'reload',request,
      ()=>page.reload({waitUntil:'domcontentloaded'}),()=>header.waitFor({state:'visible'}));
    await attach.click();
    const row=page.locator('[data-frt-attachments] li').filter({hasText:fileName});
    await row.waitFor();
    const [download]=await Promise.all([page.waitForEvent('download'),row.getByRole('button',{name:'Download',exact:true}).click()]);
    assert.equal(download.suggestedFilename(),fileName);
    assert.deepEqual(await readFile(await download.path()),original,company+' attachment bytes changed');
    const result=await db.query(`select a.object_path,a.file_size,a.uploaded_by,c.code,o.metadata,
      (select count(*) from public.frt_audit_logs l where l.fund_request_id=a.fund_request_id and l.action='ATTACHMENT_UPLOADED')::int audit
      from public.frt_attachments a join public.frt_requests r on r.id=a.fund_request_id
      join public.frt_companies c on c.id=r.company_id join storage.objects o on o.bucket_id='frt-attachments' and o.name=a.object_path
      where a.fund_request_id=$1`,[request]);
    assert.equal(result.rowCount,1);
    const receipt=result.rows[0];
    assert.equal(receipt.code,company);
    assert.equal(receipt.uploaded_by,fixture.actor);
    assert.equal(receipt.audit,1);
    assert.equal(Number(receipt.file_size),original.length);
    assert.equal(Number(receipt.metadata.size),original.length);
    const anonymous=await fetch(api+'/storage/v1/object/authenticated/frt-attachments/'+receipt.object_path,{headers:{apikey:anon}});
    assert.ok(!anonymous.ok,'An anonymous request served private bytes');
    console.log('PASS',company,original.length,'bytes',digest(original),'signed Storage upload, reload and download; one registration and audit event');
    await page.getByRole('button',{name:'Close dialog',exact:true}).click();
    await page.locator('[data-frt-attachment-upload]').waitFor({state:'detached'});
    await header.waitFor({state:'visible'});
  }
  // Separate genuine signed ordinary Requestor on a mobile viewport. Verify
  // peer name resolution without altering any approval or financial state.
  const mobileContext=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,acceptDownloads:true,serviceWorkers:'block'});
  await mobileContext.route('**/*',stagingRoute);
  const mobilePage=await mobileContext.newPage();mobilePage.setDefaultTimeout(25000);
  await mobilePage.goto(origin+'/#/login',{waitUntil:'domcontentloaded'});
  await mobilePage.locator('#login-form input[type=email]').fill(fixture.peerEmail);
  await mobilePage.locator('#login-form input[type=password]').fill(fixture.peerPassword);
  const [peerAuth,peerContextResponse]=await Promise.all([
    mobilePage.waitForResponse(res=>new URL(res.url()).pathname==='/auth/v1/token'),
    mobilePage.waitForResponse(response=>{
      const url=new URL(response.url());
      return url.origin===api&&url.pathname==='/rest/v1/rpc/wm_auth_access_context'&&response.request().method()==='POST';
    }),
    mobilePage.locator('#login-form button[type=submit]').click()
  ]);
  assert.equal(peerAuth.status(),200,'Ordinary Requestor sign-in failed');
  assert.equal((await peerAuth.json()).user?.id,fixture.peer,'GoTrue did not authenticate the ordinary Requestor');
  // Both the informational session pill and desktop account control can be
  // hidden on phones. Require the real signed profile response and visible
  // application shell instead of hidden markup or a token alone.
  assert.equal(peerContextResponse.status(),200,'Ordinary Requestor workspace context failed');
  const peerContext=await peerContextResponse.json();
  assert.equal(peerContext.user_id,fixture.peer);
  assert.equal(peerContext.workspace_id,'00000000-0000-4000-8000-000000000001');
  assert.equal(peerContext.profile?.id,fixture.peer);
  assert.equal(peerContext.profile?.display_name,'Disposable Requestor');
  assert.equal(peerContext.profile?.email,fixture.peerEmail);
  assert.equal(peerContext.profile?.status,'active');
  await mobilePage.locator('#app .shell > .apsm-home').waitFor({state:'visible'});
  const [peerNativeResponse]=await Promise.all([
    mobilePage.waitForResponse(response=>{
      const url=new URL(response.url());
      return url.origin===api&&url.pathname==='/rest/v1/rpc/native_fund_tracker_context'&&response.request().method()==='POST';
    }),
    mobilePage.goto(origin+'/#/fund-tracker/record/WASS/'+fixture.requests.WASS,{waitUntil:'domcontentloaded'})
  ]);
  assert.equal(peerNativeResponse.status(),200,'Ordinary Requestor native access failed');
  const peerNative=await peerNativeResponse.json();
  assert.equal(peerNative.contract,'native-app-context-v1');
  assert.equal(peerNative.moduleId,'fund-released-tracker');
  assert.equal(peerNative.userId,fixture.peer,'Native access resolved a different user');
  assert.equal(peerNative.workspaceId,'00000000-0000-4000-8000-000000000001','Native access resolved a different workspace');
  assert.equal(peerNative.role,'REQUESTOR','Mobile acceptance must use an ordinary Requestor');
  const peerTimeline=mobilePage.locator('[data-frt-detail-audit]');
  const peerEvents=peerTimeline.locator('[data-frt-activity-event]');
  // The two seeded audit actions and the already verified desktop attachment
  // upload are distinct events. Finance legitimately appears twice; verify
  // each exact action/actor pair without collapsing or ignoring duplicates.
  for(const [action,actor] of [
    ['REQUEST_CREATED','Disposable Requestor'],
    ['COMMENT_ADDED','Disposable Finance'],
    ['ATTACHMENT_UPLOADED','Disposable Finance']
  ]){
    const event=peerEvents.filter({has:mobilePage.getByText(action,{exact:true})});
    await event.getByText('Actor: '+actor,{exact:true}).waitFor({state:'visible'});
    assert.equal(await event.count(),1,'Unexpected number of '+action+' events');
  }
  assert.equal(await peerEvents.count(),3,'Unexpected persisted WASS timeline event count');
  const peerAuditText=await peerTimeline.innerText();
  assert.ok(!peerAuditText.includes(fixture.actor.slice(0,8))&&!peerAuditText.includes(fixture.peer.slice(0,8)),'Mobile timeline exposed actor ID');
  let liquidationWrites=0;
  const mobileTrace=[];
  mobilePage.on('request',request=>{if(new URL(request.url()).pathname.endsWith('/rpc/frt_submit_liquidation_v2'))liquidationWrites++;});
  mobilePage.on('response',response=>{
    const {origin:responseOrigin,pathname}=new URL(response.url());
    if(responseOrigin===origin&&pathname.endsWith('/fund-tracker-react-dashboard.js'))
      mobileTrace.push({operation:'react-dashboard-asset',status:response.status()});
    if(responseOrigin===api&&/\/rpc\/(frt_bootstrap|frt_liquidation_snapshot|frt_submit_liquidation_v2|frt_restricted_request_detail)$/.test(pathname)){
      const entry={operation:pathname.split('/').pop(),status:response.status()};
      mobileTrace.push(entry);
      if(response.status()>=400)void response.json().then(body=>{
        if(typeof body?.code==='string'&&/^(?:[A-Z0-9]{5}|PGRST[0-9]{3})$/.test(body.code))entry.code=body.code;
      }).catch(()=>{});
    }
    if(responseOrigin===api&&pathname.startsWith('/storage/v1/object/')&&pathname.includes('/frt-attachments/'))
      mobileTrace.push({operation:response.request().method()==='GET'?'receipt-storage-read':'receipt-storage-write',status:response.status()});
  });
  const detail=mobilePage.locator('[data-frt-detail-root]');
  await detail.locator('.frt-reference-detail-subtitle').filter({hasText:/^WASS Staging Request$/}).waitFor();
  await detail.getByText('Liquidation Overdue',{exact:true}).waitFor();
  const openLiquidation=detail.getByRole('button',{name:'Submit Liquidation',exact:true});
  const editor=detail.locator('[data-frt-inline-liquidation-form]');
  try{
    const [snapshotResponse]=await Promise.all([
      mobilePage.waitForResponse(response=>{
        const url=new URL(response.url());
        return url.origin===api&&url.pathname==='/rest/v1/rpc/frt_liquidation_snapshot'&&
          response.request().method()==='POST'&&response.request().postDataJSON()?.p_request_id===fixture.requests.WASS;
      }),
      openLiquidation.click()
    ]);
    assert.equal(snapshotResponse.status(),200,'Signed Requestor liquidation snapshot failed');
    const snapshot=await snapshotResponse.json();
    // Never log a financial payload or credentials: only the relevant schema
    // and known expected flags from this disposable record.
    mobileTrace.push({operation:'eligible-snapshot',detailVersion:snapshot.detailVersion,eligible:snapshot.eligible,
      requestMatches:snapshot.requestId===fixture.requests.WASS,workspaceMatches:snapshot.workspaceId===peerNative.workspaceId,
      emptyHistory:snapshot.submissionCount===0,expectedBalance:snapshot.remainingAmount==='150.00'});
    assert.equal(snapshot.requestId,fixture.requests.WASS);
    assert.equal(snapshot.workspaceId,peerNative.workspaceId);
    assert.equal(snapshot.detailVersion,1);
    assert.equal(snapshot.eligible,true,'The genuine Requestor must be eligible for the seeded released request');
    assert.equal(snapshot.remainingAmount,'150.00');
    await editor.waitFor();
  }catch(error){
    const diagnostic=await mobilePage.evaluate(()=>{
      const host=document.querySelector('[data-frt-inline-liquidation-host]');
      const opener=document.querySelector('[data-action="frt-liquidation-open"]');
      const visibleText=[...document.querySelectorAll('.toast-container [role],.toast-container,[data-frt-inline-liquidation-host] [role], [data-frt-inline-liquidation-host]')].map(x=>x.innerText||'').join(' ');
      return {fundTrackerRecord:location.hash.startsWith('#/fund-tracker/record/'),hostPresent:!!host,hostHidden:host?.hidden,
        openerPresent:!!opener,openerHidden:opener?.hidden,formPresent:!!host?.querySelector('[data-frt-inline-liquidation-form]'),
        mountFailed:visibleText.includes('Liquidation editor unavailable'),notEligible:visibleText.includes('not eligible for liquidation'),
        contractInvalid:visibleText.includes('readback contract is invalid'),scopeDenied:visibleText.includes('Signed financial session is unavailable')||visibleText.includes('membership is not active')};
    });
    console.error('STAGING INLINE OPEN DIAGNOSTIC',JSON.stringify({trace:mobileTrace,diagnostic}));
    throw error;
  }
  assert.equal(await mobilePage.locator('.modal-backdrop').count(),0,'Liquidation opened a second modal');
  const submit=editor.getByRole('button',{name:'Submit Liquidation',exact:true});
  assert.equal(await submit.isEnabled(),false,'Blank receipt incorrectly eligible');
  const fill=async(index,amount)=>{
    for(const [key,value] of Object.entries({description:'Disposable receipt '+index,receiptDate:'2026-12-30',requestedAmount:'75.00',amount,vendor:'Fixture supplier',orInvoiceNo:'OR-'+index,vendorAddress:'Fixture address',vendorTin:'TIN-'+index}))
      await editor.locator('[name="receipt_'+index+'_'+key+'"]').fill(value);
  };
  await fill(0,'30.25');
  await editor.getByRole('button',{name:'Add Another Expense'}).click();
  await fill(1,'19.75');
  const original=Buffer.from('%PDF-1.4\n% Disposable signed receipt bytes\n%%EOF\n');
  await editor.locator('[data-frt-liquidation-files]').setInputFiles({name:'inline-receipt.pdf',mimeType:'application/pdf',buffer:original});
  await editor.locator('[name="frtLiquidationNotes"]').fill('Disposable partial submission');
  assert.equal(await submit.isEnabled(),true);
  // The inline form closes before the signed detail refresh completes. Wait
  // for its persisted new audit event, not a momentarily restored old opener.
  const submittedEvent=peerEvents.filter({has:mobilePage.getByText('LIQUIDATION_SUBMITTED',{exact:true})});
  try{
    await submit.click();
    await editor.waitFor({state:'detached'});
    await submittedEvent.getByText('Actor: Disposable Requestor',{exact:true}).waitFor({state:'visible'});
    assert.equal(await submittedEvent.count(),1,'Duplicate liquidation timeline event');
  }catch(error){
    const diagnostic=await mobilePage.evaluate(()=>{
      const form=document.querySelector('[data-frt-inline-liquidation-form]');
      const alert=form?.querySelector('[role=alert]');
      const text=alert?.innerText||'';
      return {formPresent:!!form,alertPresent:!!alert,receiptVerificationFailed:text.includes('Receipt upload could not be verified')||text.includes('Stored receipt bytes differ'),
        readbackMismatch:text.includes('readback differs')||text.includes('history differs')||text.includes('supporting documents differ'),
        scopeChanged:text.includes('Signed workspace changed')||text.includes('Signed financial session'),retryOffered:text.includes('Retry this exact draft')};
    });
    console.error('STAGING INLINE SUBMIT DIAGNOSTIC',JSON.stringify({trace:mobileTrace,liquidationWrites,diagnostic}));
    throw error;
  }
  await detail.getByRole('button',{name:'Submit Liquidation',exact:true}).waitFor();
  assert.equal(liquidationWrites,1,'Unexpected signed liquidation write count');
  const history=await db.query(`select s.submitted_by,s.total_spent::text,s.cumulative_spent::text,s.remaining_amount::text,s.items,s.notes,s.attachments,
      (select count(*) from public.frt_audit_logs a where a.fund_request_id=s.fund_request_id and a.action='LIQUIDATION_SUBMITTED')::int audit
      from public.frt_liquidation_submissions s where s.fund_request_id=$1`,[fixture.requests.WASS]);
  assert.equal(history.rowCount,1);
  const receipt=history.rows[0];
  assert.equal(receipt.submitted_by,fixture.peer,'Liquidation persisted under a different signed actor');
  assert.equal(receipt.total_spent,'50.00');assert.equal(receipt.cumulative_spent,'50.00');assert.equal(receipt.remaining_amount,'100.00');assert.equal(receipt.audit,1);
  assert.deepEqual(receipt.items.map(item=>item.amount).sort(),['19.75','30.25']);
  assert.equal(receipt.attachments.length,1);
  await detail.getByRole('button',{name:'Submit Liquidation',exact:true}).click();
  await editor.waitFor();
  const savedReceipt=editor.locator('.frt-inline-files li').filter({has:mobilePage.getByText('inline-receipt.pdf',{exact:true})});
  await savedReceipt.waitFor({state:'visible'});
  const [savedFile]=await Promise.all([mobilePage.waitForEvent('download'),savedReceipt.getByRole('button',{name:'Download',exact:true}).click()]);
  assert.deepEqual(await readFile(await savedFile.path()),original,'Original supporting receipt bytes changed');
  await editor.getByRole('button',{name:'Cancel',exact:true}).click();
  await editor.waitFor({state:'detached'});
  assert.equal(liquidationWrites,1);
  const [mobileRegister]=await Promise.all([
    expectOutstandingRegister(mobilePage),
    mobilePage.goto(origin+'/#/fund-tracker?company=WASS',{waitUntil:'domcontentloaded'})
  ]);
  await mobilePage.locator('[data-frt-detail-root]').waitFor({state:'detached'});
  await verifyOutstandingRegistry(mobilePage,mobileRegister,'REQUESTOR');
  // The reference shares supporting files across selected batch requests.
  // Verify the actual browser entry point and private signed storage with two
  // independent disposable request pairs; do not reuse the inline fixture.
  const verifySharedBatch = async (page,lane) => {
    const cases=fixture.batchCases[lane],requestIds=cases.map(entry=>entry.id);
    const shared=Buffer.from('%PDF-1.4\n% Shared disposable batch receipt '+lane+'\n%%EOF\n');
    const individual=Buffer.from('%PDF-1.4\n% Individual receipt '+lane+'\n%%EOF\n');
    const writes=[];
    const recordWrite=request=>{
      if(new URL(request.url()).origin===api&&new URL(request.url()).pathname==='/rest/v1/rpc/frt_submit_liquidation_v2')
        writes.push(request.postDataJSON()?.p_request_id);
    };
    page.on('request',recordWrite);
    try {
      await page.goto(origin+'/#/fund-tracker?company=WASS',{waitUntil:'domcontentloaded'});
      for(const entry of cases)
        await page.locator('[data-frt-select][data-request-id="'+entry.id+'"]').check();
      await page.locator('[data-action="frt-batch-liquidate"]').click();
      const selection=page.getByRole('dialog',{name:'Select requests for batch liquidation'});
      await selection.waitFor();
      for(const entry of cases)
        await selection.locator('input[name="requestIds"][value="'+entry.id+'"]').check();
      await selection.getByRole('button',{name:'Continue',exact:true}).click();
      const dialog=page.getByRole('dialog',{name:'Batch Liquidate · WASS'});
      await dialog.waitFor();
      const cards=dialog.locator('[data-frt-batch-request-card]');
      assert.equal(await cards.count(),2);
      const first=dialog.locator('[data-frt-batch-request-card][data-request-id="'+cases[0].id+'"]');
      const second=dialog.locator('[data-frt-batch-request-card][data-request-id="'+cases[1].id+'"]');
      for(const card of [first,second]){
        await card.locator('[data-frt-receipt="description"]').fill('Disposable batch expense');
        await card.locator('[data-frt-receipt="receiptDate"]').fill('2026-12-30');
        await card.locator('[data-frt-receipt="amount"]').fill('25.00');
        await card.locator('[data-frt-receipt="vendor"]').fill('Fixture vendor');
      }
      const commonFile={name:'shared-batch.pdf',mimeType:'application/pdf',buffer:shared};
      await dialog.locator('[data-frt-batch-shared-input]').setInputFiles(commonFile);
      await first.locator('[data-frt-liquidation-files]').setInputFiles({name:'individual.pdf',mimeType:'application/pdf',buffer:individual});
      const summary=dialog.locator('[data-frt-batch-shared-status]');
      await summary.filter({hasText:'1 shared document(s) will be attached to 2 included request(s).'}).waitFor();
      await second.locator('[data-frt-batch-include]').uncheck();
      await summary.filter({hasText:'1 shared document(s) will be attached to 1 included request(s).'}).waitFor();
      await second.locator('[data-frt-batch-include]').check();
      await summary.filter({hasText:'1 shared document(s) will be attached to 2 included request(s).'}).waitFor();
      // A duplicate discovered in the second request must not partially save
      // the first. Remove it and retain both staged receipt drafts.
      await second.locator('[data-frt-liquidation-files]').setInputFiles(commonFile);
      const submit=dialog.getByRole('button',{name:'Submit All (2)',exact:true});
      await submit.click();
      await page.getByText('Remove the duplicate supporting document from the shared or individual selection.',{exact:false}).first().waitFor();
      assert.deepEqual(writes,[]);
      await second.getByRole('button',{name:'Remove shared-batch.pdf',exact:true}).click();
      await submit.click();
      await dialog.waitFor({state:'detached'});
      assert.deepEqual([...writes].sort(),[...requestIds].sort(),'Expected one signed liquidation write per request');
      const history=await db.query(`SELECT fund_request_id,submitted_by,total_spent::text,cumulative_spent::text,
        remaining_amount::text,attachments,(SELECT count(*) FROM public.frt_audit_logs a
          WHERE a.fund_request_id=s.fund_request_id AND a.action='LIQUIDATION_SUBMITTED')::int audit
        FROM public.frt_liquidation_submissions s WHERE fund_request_id=ANY($1::uuid[])`,[requestIds]);
      assert.equal(history.rowCount,2);
      const paths=new Set();
      for(const [index,entry] of cases.entries()){
        const row=history.rows.find(item=>item.fund_request_id===entry.id);
        assert.ok(row);assert.equal(row.submitted_by,entry.owner);assert.equal(row.audit,1);
        assert.equal(row.total_spent,'25.00');assert.equal(row.cumulative_spent,'25.00');assert.equal(row.remaining_amount,'125.00');
        assert.deepEqual(row.attachments.map(file=>file.name).sort(),index===0?['individual.pdf','shared-batch.pdf']:['shared-batch.pdf']);
        for(const file of row.attachments){assert.ok(!paths.has(file.path));paths.add(file.path);}
        await page.goto(origin+'/#/fund-tracker/record/WASS/'+entry.id,{waitUntil:'domcontentloaded'});
        const detail=page.locator('[data-frt-detail-root]');
        await detail.locator('.frt-reference-detail-subtitle').filter({hasText:entry.title}).waitFor();
        await detail.getByRole('button',{name:'Submit Liquidation',exact:true}).click();
        const editor=detail.locator('[data-frt-inline-liquidation-form]');
        await editor.waitFor();
        for(const name of index===0?['individual.pdf','shared-batch.pdf']:['shared-batch.pdf']){
          // Phone acceptance uses genuine touchscreen input. Keep a mobile
          // mouse activation on the other receipt to detect mixed-input shifts.
          const inputKind=lane==='mobile'&&!(index===0&&name==='shared-batch.pdf')?'tap':'click';
          const receipt=editor.locator('.frt-inline-files li').filter({has:page.getByText(name,{exact:true})});
          const readTrace=[];
          const attachment=row.attachments.find(file=>file.name===name);
          const expectedPath='/storage/v1/object/authenticated/frt-attachments/'+attachment.path.split('/').map(encodeURIComponent).join('/');
          const describeRequest=request=>{
            const url=new URL(request.url());
            if(url.origin!==api)return null;
            if(url.pathname.startsWith('/storage/v1/object/authenticated/frt-attachments/'))
              return {operation:'receipt-storage-read',method:request.method(),expectedFile:url.pathname===expectedPath};
            if(!/\/rpc\/(frt_liquidation_snapshot|wm_auth_access_context|native_fund_tracker_context)$/.test(url.pathname))return null;
            const operation=url.pathname.split('/').pop();
            return {operation,method:request.method(),...(operation==='frt_liquidation_snapshot'
              ?{expectedRequest:request.postDataJSON()?.p_request_id===entry.id}:{})};
          };
          const trace=(phase,request,status)=>{
            const event=describeRequest(request);
            if(event&&readTrace.length<100)readTrace.push({phase,...event,...(status===undefined?{}:{status})});
          };
          const onReceiptRequest=request=>trace('request',request);
          const onReceiptFailed=request=>trace('failed',request);
          const onReceiptResponse=response=>trace('response',response.request(),response.status());
          page.on('request',onReceiptRequest);
          page.on('requestfailed',onReceiptFailed);
          page.on('response',onReceiptResponse);
          try{
            await receipt.waitFor({state:'visible'});
            const button=receipt.getByRole('button',{name:'Download',exact:true});
            await button.evaluate(original=>{
              const events=[];
              const round=n=>Number.isFinite(n)?Math.round(n*10)/10:null;
              const rect=node=>{
                if(!node)return null;
                const r=node.getBoundingClientRect();
                return {x:round(r.x),y:round(r.y),w:round(r.width),h:round(r.height)};
              };
              const detail=original.closest('[data-frt-detail-root]');
              const body=detail?.querySelector('.frt-reference-detail-body');
              const host=original.closest('[data-frt-inline-liquidation-host]');
              const editor=original.closest('[data-frt-inline-liquidation-form]');
              const identify=node=>{
                if(!(node instanceof Element))return null;
                const button=node.closest('button');
                return {tag:node.tagName,sameButton:button===original,
                  inEditor:!!node.closest('[data-frt-inline-liquidation-form]'),
                  inDetail:!!node.closest('[data-frt-detail-root]'),
                  isExpenseInput:node.matches('[data-frt-receipt]'),
                  disabled:button?.disabled??null};
              };
              const layout=()=>({
                originalConnected:original.isConnected,
                originalDisabled:original.disabled,
                button:rect(original),editor:rect(editor),host:rect(host),detail:rect(detail),
                detailBodyScroll:round(body?.scrollTop),windowScroll:round(window.scrollY),
                viewport:{width:round(window.visualViewport?.width),height:round(window.visualViewport?.height),
                  offsetTop:round(window.visualViewport?.offsetTop),pageTop:round(window.visualViewport?.pageTop),
                  scale:round(window.visualViewport?.scale)},
                focused:identify(document.activeElement)
              });
              const started=performance.now();
              const add=(entry)=>{if(events.length<80)events.push({elapsed:round(performance.now()-started),...entry});};
              const observer=new MutationObserver(records=>{
                for(const record of records)add({type:'disabled-change',wasDisabled:record.oldValue!==null,layout:layout()});
              });
              observer.observe(original,{attributes:true,attributeFilter:['disabled'],attributeOldValue:true});
              const record=event=>{
                const touch=event.changedTouches?.[0];
                const x=event.clientX??touch?.clientX,y=event.clientY??touch?.clientY;
                const hit=Number.isFinite(x)&&Number.isFinite(y)?document.elementFromPoint(x,y):null;
                add({type:event.type,trusted:event.isTrusted,pointerType:event.pointerType||null,
                  x:round(x),y:round(y),target:identify(event.target),hit:identify(hit),layout:layout()});
              };
              const types=['pointerdown','pointerup','pointercancel','click','touchstart','touchend','focusout','focusin','scroll'];
              for(const type of types)document.addEventListener(type,record,{capture:true,passive:true});
              window.visualViewport?.addEventListener('resize',record,{passive:true});
              window.visualViewport?.addEventListener('scroll',record,{passive:true});
              add({type:'probe-ready',layout:layout()});
              window.__frtBatchReceiptProbe={
                events,state:layout,
                stop:()=>{
                  observer.disconnect();
                  for(const type of types)document.removeEventListener(type,record,true);
                  window.visualViewport?.removeEventListener('resize',record);
                  window.visualViewport?.removeEventListener('scroll',record);
                }
              };
            });
            const [file,storageResponse]=await Promise.all([
              page.waitForEvent('download'),
              page.waitForResponse(response=>{
                const match=describeRequest(response.request());
                return match?.operation==='receipt-storage-read'&&match.method==='GET'&&match.expectedFile;
              }),
              inputKind==='tap'?button.tap():button.click()
            ]);
            assert.equal(storageResponse.status(),200,'Saved receipt Storage read failed');
            assert.equal(file.suggestedFilename(),name,'Saved receipt filename changed');
            assert.deepEqual(await readFile(await file.path()),name==='individual.pdf'?individual:shared);
            const clickTrace=await page.evaluate(()=>window.__frtBatchReceiptProbe?.events||[]);
            assert.equal(clickTrace.some(event=>event.type==='click'&&event.trusted&&event.target?.sameButton),true,'Receipt was not activated by a trusted click on the selected control');
            if(lane==='mobile')console.log('STAGING MOBILE RECEIPT INPUT',JSON.stringify({index,inputKind,
              geometry:clickTrace.filter(event=>['probe-ready','pointerdown','pointerup','click'].includes(event.type))}));
            console.log('STAGING PASS:',lane,'request',index+1,name,'exact bytes');
          }catch(error){
            const state=await page.evaluate(()=>{
              const node=document.querySelector('[data-frt-inline-liquidation-form]');
              const alert=node?.querySelector('[role=alert]');
              const probe=window.__frtBatchReceiptProbe;
              return {mounted:!!node?.isConnected,alertPresent:!!alert,
                pendingDownloads:[...(node?.querySelectorAll('button')||[])].filter(b=>b.disabled&&/Download/i.test(b.textContent||'')).length,
                detailCount:document.querySelectorAll('[data-frt-detail-root]').length,
                recordRoute:location.hash.startsWith('#/fund-tracker/record/'),
                clickTrace:probe?.events||[],originalButton:probe?.state()||null};
            }).catch(()=>({mounted:false}));
            console.error('STAGING BATCH DOWNLOAD DIAGNOSTIC',JSON.stringify({lane,index,name,inputKind,readTrace,state}));
            throw error;
          }finally{
            page.off('request',onReceiptRequest);
            page.off('requestfailed',onReceiptFailed);
            page.off('response',onReceiptResponse);
            await page.evaluate(()=>{window.__frtBatchReceiptProbe?.stop();delete window.__frtBatchReceiptProbe;}).catch(()=>{});
          }
        }
        await editor.getByRole('button',{name:'Cancel',exact:true}).click();
        await editor.waitFor({state:'detached'});
      }
      assert.equal(paths.size,3);assert.equal(writes.length,2);
      console.log('STAGING PASS:',lane,'two batch requests, three exact private supporting files, duplicate blocked before writes and one signed write per request.');
    }finally{page.off('request',recordWrite);}
  };
  await verifySharedBatch(page,'desktop');
  await verifySharedBatch(mobilePage,'mobile');
  // Isolated signed filter fixtures are inserted after all original
  // attachment/liquidation acceptance. The older Requestor is deliberately
  // absent from the default 100-row WASS page, but must still be selectable.
  const facetTitle='Facet staging';
  const w='00000000-0000-4000-8000-000000000001';
  const facetRows=[];
  for(let i=0;i<105;i++)facetRows.push([fixture.actor,'WASS','WASS - CASH IN BANK','same '+i,0]);
  facetRows.push([fixture.peer,'WASS','PSTI PNB','borrow own one',3],
    [fixture.peer,'WASS','CASH IN BANK – PSTI – BPI','borrow own two',4],
    [fixture.actor,'WASS','WAO - CASH IN BANK','borrow peer',5],
    [fixture.actor,'PSTI','WASS - CASH IN BANK','lend peer',6],
    [fixture.peer,'PSTI','CASH IN BANK – WASS – BPI','lend own',7]);
  const facetIds=[];
  for(const [owner,company,source,label,days] of facetRows){
    const id=randomUUID();
    const result=await db.query(`INSERT INTO public.frt_requests(id,workspace_id,company_id,requestor_id,voucher_no,title,
      department,fund_source,date_needed,description,total_amount,created_at)
      SELECT $1,workspace_id,id,$2,$3,$4,'IT',$5,current_date,'Disposable filter proof',100,now()-($6::int*interval '1 day')
      FROM public.frt_companies WHERE workspace_id=$7 AND code=$8`,[id,owner,'DV-'+id,facetTitle+' '+label,source,days,w,company]);
    assert.equal(result.rowCount,1);facetIds.push(id);
  }
  const fingerprint=async()=> (await db.query(`SELECT md5(coalesce(jsonb_agg(to_jsonb(r) ORDER BY id)::text,'')) AS value
    FROM public.frt_requests r WHERE id=ANY($1::uuid[])`,[facetIds])).rows[0].value;
  const beforeFacets=await fingerprint();
  const verifyFacets=async(browserPage,lane)=>{
    const touch=lane==='mobile';
    const activate=button=>touch?button.tap():button.click();
    const ensureFiltersOpen=async()=>{
      const form=browserPage.locator('[data-frt-search-form]');
      if(!(await form.isVisible())) await activate(browserPage.locator('[data-frt-filters-toggle]'));
      await form.waitFor({state:'visible'});
    };
    const choose=async(id,title,value,optionLabel)=>{
      await ensureFiltersOpen();
      const native=browserPage.locator('#'+id);
      await native.waitFor({state:'attached'});
      // The enhanced native source is clipped to 1px and may be reported
      // "visible" by an automation engine. Exercise the actual visible
      // combobox and option, never direct native value manipulation.
      const combo=native.locator('xpath=..').locator('.aps-select-trigger[role="combobox"]');
      try{
        await combo.waitFor({state:'visible'});
        assert.equal(await native.evaluate(node=>node.classList.contains('aps-select-source')&&node.parentElement?.classList.contains('aps-select-anchor')),true);
        await activate(combo);
        assert.equal(await combo.getAttribute('aria-expanded'),'true');
        const popupId=await combo.getAttribute('aria-controls');
        assert.match(popupId||'',/^aps-select-\d+/);
        const option=browserPage.locator('[id="'+popupId+'"]').getByRole('option',{name:optionLabel});
        await option.waitFor({state:'visible'});
        await activate(option);
        assert.equal(await native.inputValue(),value);
        assert.equal(await combo.getAttribute('aria-expanded'),'false');
      }catch(error){
        const diagnostic=await native.evaluate(node=>({
          enhanced:node.classList.contains('aps-select-source'),
          parentAnchor:node.parentElement?.classList.contains('aps-select-anchor'),
          triggerPresent:!!node.parentElement?.querySelector('[role="combobox"]'),
          triggerExpanded:node.parentElement?.querySelector('[role="combobox"]')?.getAttribute('aria-expanded'),
          disabled:node.disabled,optionCount:node.options.length
        })).catch(()=>({unavailable:true}));
        console.error('STAGING FACET CONTROL DIAGNOSTIC',JSON.stringify({lane,title,diagnostic}));
        throw error;
      }
    };
    const run=async({requestor=null,perspective='global',counts,action})=>{
      const argsMatch=request=>{
        const url=new URL(request.url());
        if(url.origin!==api||url.pathname!=='/rest/v1/rpc/frt_register_page_v2'||request.method()!=='POST')return false;
        const args=request.postDataJSON();
        return args.p_search===facetTitle&&args.p_requestor_id===requestor&&args.p_perspective===perspective&&(args.p_perspective_company==='WASS'||perspective==='global'&&args.p_perspective_company===null);
      };
      const reads=[],trace=[];
      const describe=request=>{
        const url=new URL(request.url());
        if(url.origin!==api||!['/rest/v1/rpc/frt_register_page','/rest/v1/rpc/frt_register_page_v2'].includes(url.pathname))return null;
        const args=request.postDataJSON();
        return {rpc:url.pathname.split('/').pop(),company:args?.p_company,perspective:args?.p_perspective||null,
          searchMatches:args?.p_search===facetTitle,requestorMatches:args?.p_requestor_id===requestor,limit:args?.p_limit};
      };
      const record=request=>{const item=describe(request);if(item&&trace.length<30)trace.push({phase:'request',...item});if(argsMatch(request))reads.push(request.postDataJSON().p_company);};
      const responseRecord=response=>{const item=describe(response.request());if(item&&trace.length<30)trace.push({phase:'response',status:response.status(),...item});};
      browserPage.on('request',record);browserPage.on('response',responseRecord);
      try{
        const responses=fixture.companies.map(company=>browserPage.waitForResponse(response=>
          argsMatch(response.request())&&response.request().postDataJSON().p_company===company));
        const received=await Promise.all([...responses,action()]);
        const total=Object.values(counts).reduce((sum,n)=>sum+n,0);
        await browserPage.locator('[data-frt-filtered-total]').filter({hasText:new RegExp('^'+total+'$')}).waitFor({state:'visible'});
        assert.deepEqual([...reads].sort(),[...fixture.companies].sort(),'Expected exactly one signed register page per company');
        const payloads={};
        for(const [i,company] of fixture.companies.entries()){
          assert.equal(received[i].status(),200);
          const result=await received[i].json();
          assert.equal(result.matching,counts[company]);
          assert.equal(result.rows.length,Math.min(100,counts[company]));
          for(const row of result.rows){
            assert.equal(row.company_code,company);
            if(requestor)assert.equal(row.requestor_id,requestor);
            if(touch&&perspective!=='global')assert.equal(row.requestor_id,fixture.peer);
            assert.equal(Object.hasOwn(row,'fund_source'),false);
          }
          if(touch&&perspective!=='global')assert.ok(result.requestors.every(person=>person.id===fixture.peer));
          payloads[company]=result;
        }
        return payloads;
      }catch(error){
        const state=await browserPage.evaluate(()=>({
          exactTotalPresent:!!document.querySelector('[data-frt-filtered-total]'),
          requestorPresent:!!document.querySelector('#frt-requestor-filter'),
          perspectivePresent:!!document.querySelector('#frt-perspective-filter'),
          searchRoute:!!new URLSearchParams(location.hash.split('?')[1]||'').get('search'),
          recordRoute:location.hash.startsWith('#/fund-tracker/record/')
        })).catch(()=>({unavailable:true}));
        console.error('STAGING FACETS DIAGNOSTIC',JSON.stringify({lane,perspective,trace,state}));
        throw error;
      }finally{browserPage.off('request',record);browserPage.off('response',responseRecord);}
    };
    const apply=()=>activate(browserPage.locator('[data-frt-search-form]').getByRole('button',{name:'Apply filters'}));
    const initial=await run({counts:{WASS:108,PSTI:2,WAO:0},action:()=>browserPage.goto(origin+'/#/fund-tracker?company=WASS&search='+encodeURIComponent(facetTitle),{waitUntil:'domcontentloaded'})});
    assert.ok(initial.WASS.rows.every(row=>row.requestor_id===fixture.actor),'Older Requestor unexpectedly in first page');
    assert.equal(initial.WASS.requestors.find(person=>person.id===fixture.peer)?.count,2);
    assert.equal(initial.PSTI.requestors.find(person=>person.id===fixture.peer)?.count,1);
    await choose('frt-requestor-filter','Requestor',fixture.peer,/Disposable Requestor/);
    await run({requestor:fixture.peer,counts:{WASS:2,PSTI:1,WAO:0},action:apply});
    assert.ok((await browserPage.locator('tr').filter({hasText:facetTitle}).all()).length>=3);
    // The matching older record was beyond the default unfiltered first page.
    // Open its real detail and return through the existing route, retaining
    // the exact requestor facet and cross-company register.
    const older=browserPage.locator('[data-action="frt-finance-detail"][data-request-id="'+facetIds[105]+'"]').first();
    await activate(older);
    const detail=browserPage.locator('[data-frt-detail-root]');
    await detail.locator('.frt-reference-detail-subtitle').filter({hasText:'Facet staging borrow own one'}).waitFor({state:'visible'});
    await run({requestor:fixture.peer,counts:{WASS:2,PSTI:1,WAO:0},action:()=>activate(detail.locator('[data-action="frt-finance-detail-close"]').first())});
    await detail.waitFor({state:'detached'});
    await choose('frt-requestor-filter','Requestor',fixture.actor,/Disposable Finance/);
    await run({requestor:fixture.actor,counts:{WASS:106,PSTI:1,WAO:0},action:apply});
    await choose('frt-requestor-filter','Requestor','',/All requestors/i);
    await run({counts:{WASS:108,PSTI:2,WAO:0},action:apply});
    await choose('frt-perspective-filter','Intercompany Perspective','lending',/Lending/);
    await run({perspective:'lending',counts:{WASS:0,PSTI:touch?1:2,WAO:0},action:apply});
    await choose('frt-perspective-filter','Intercompany Perspective','borrowing',/Borrowing/);
    await run({perspective:'borrowing',counts:{WASS:touch?2:3,PSTI:0,WAO:0},action:apply});
    await choose('frt-perspective-filter','Intercompany Perspective','global',/Global/);
    await run({counts:{WASS:108,PSTI:2,WAO:0},action:apply});
    console.log('STAGING PASS:',lane,'exact signed 110-row register, older requestor facets, single-select replacement/reset, truthful scoped perspectives, one read per company');
  };
  await verifyFacets(page,'desktop');
  await verifyFacets(mobilePage,'mobile');
  // The shared loader intentionally leaves a visible native select usable
  // when the exact scripts are unavailable. Exercise that separate path
  // without permitting additional external origins or weakening primary SLAs.
  const fallbackContext=await browser.newContext({serviceWorkers:'block'});
  await fallbackContext.route('**/*',localOnly);
  const fallbackPage=await fallbackContext.newPage();
  fallbackPage.setDefaultTimeout(25000);
  try{
    await fallbackPage.goto(origin+'/#/login',{waitUntil:'domcontentloaded'});
    await fallbackPage.locator('#login-form input[type=email]').fill(fixture.email);
    await fallbackPage.locator('#login-form input[type=password]').fill(fixture.password);
    const [fallbackAuth]=await Promise.all([
      fallbackPage.waitForResponse(res=>new URL(res.url()).pathname==='/auth/v1/token'),
      fallbackPage.locator('#login-form button[type=submit]').click()
    ]);
    assert.equal(fallbackAuth.status(),200);
    assert.equal((await fallbackAuth.json()).user?.id,fixture.actor);
    await fallbackPage.getByText('Secure session',{exact:true}).waitFor();
    await fallbackPage.goto(origin+'/#/fund-tracker?company=WASS&search='+encodeURIComponent(facetTitle),{waitUntil:'domcontentloaded'});
    await fallbackPage.locator('[data-frt-filtered-total]').filter({hasText:/^110$/}).waitFor({state:'visible'});
    const form=fallbackPage.locator('[data-frt-search-form]');
    if(!(await form.isVisible()))await fallbackPage.locator('[data-frt-filters-toggle]').click();
    await form.waitFor({state:'visible'});
    const native=fallbackPage.locator('#frt-requestor-filter');
    await native.waitFor({state:'visible'});
    assert.equal(await native.evaluate(node=>!node.classList.contains('aps-select-source')&&node.getBoundingClientRect().width>20),true);
    await native.selectOption(fixture.peer);
    const [filtered]=await Promise.all([
      fallbackPage.waitForResponse(response=>{
        const request=response.request(),url=new URL(request.url());
        if(url.origin!==api||url.pathname!=='/rest/v1/rpc/frt_register_page_v2'||request.method()!=='POST')return false;
        const args=request.postDataJSON();
        return args.p_company==='WASS'&&args.p_search===facetTitle&&args.p_requestor_id===fixture.peer;
      }),
      form.getByRole('button',{name:'Apply filters'}).click()
    ]);
    assert.equal(filtered.status(),200);
    assert.equal((await filtered.json()).matching,2);
    await fallbackPage.locator('[data-frt-filtered-total]').filter({hasText:/^3$/}).waitFor({state:'visible'});
    console.log('STAGING PASS: signed native fallback filter remains usable with the two enhanced assets blocked');
  }finally{await fallbackContext.close();}
  // Consolidated OPEX reports use the exact signed company/date projection.
  // Require trusted mouse/touch downloads, authenticated RPC values and no
  // export-triggered writes or reads (the PDF engine is a static local asset).
  const verifyOpexExport=async(browserPage,lane)=>{
    const touch=lane==='mobile';
    const activate=button=>touch?button.tap():button.click();
    const company=touch?'PSTI':'WASS';
    const dateRange=touch?null:(await db.query(
      "SELECT (current_date-30)::text AS from_day,(current_date+1)::text AS to_day")).rows[0];
    const path='/rest/v1/rpc/frt_opex_analytics';
    const responseMatches=(from,to)=>res=>{
      const req=res.request(),url=new URL(res.url());
      if(url.origin!==api||url.pathname!==path||req.method()!=='POST')return false;
      const args=req.postDataJSON();
      return args.p_company===company&&args.p_from===from&&args.p_to===to;
    };
    // The route's from/to parameters belong to the register; OPEX date
    // scope is held by its own Apply action. Use the actual visible fields.
    const traced=[];
    const trace=res=>{
      const req=res.request(),url=new URL(res.url());
      if(url.origin===api&&url.pathname===path&&req.method()==='POST'){
        const args=req.postDataJSON();
        traced.push({company:args.p_company,from:args.p_from,to:args.p_to,status:res.status()});
      }
    };
    browserPage.on('response',trace);
    let raw;
    try{
      const [initial]=await Promise.all([
        browserPage.waitForResponse(responseMatches(null,null)),
        browserPage.goto(origin+'/#/fund-tracker?view=opex&company='+company,{waitUntil:'domcontentloaded'})
      ]);
      assert.equal(initial.status(),200);
      raw=await initial.json();
      assert.equal(raw.company_code,company);
      assert.equal(touch?raw.departments===null:Array.isArray(raw.departments),true,'Signed department projection must retain role scope');
      if(dateRange){
        const fields=browserPage.locator('.frt-opex-dates');
        await fields.waitFor({state:'visible'});
        await fields.locator('input[type=date]').nth(0).fill(dateRange.from_day);
        await fields.locator('input[type=date]').nth(1).fill(dateRange.to_day);
        const [filtered]=await Promise.all([
          browserPage.waitForResponse(responseMatches(dateRange.from_day,dateRange.to_day)),
          fields.getByRole('button',{name:'Apply',exact:true}).click()
        ]);
        assert.equal(filtered.status(),200);
        raw=await filtered.json();
        assert.equal(raw.company_code,company);
        assert.deepEqual([raw.from,raw.to],[dateRange.from_day,dateRange.to_day]);
        await browserPage.getByText('Loading verified financial requests…',{exact:true}).waitFor({state:'hidden'});
        await browserPage.locator('.frt-opex-dates input[type=date]').nth(0).waitFor({state:'visible'});
      }
    }catch(error){
      console.error('STAGING OPEX SCOPE DIAGNOSTIC',JSON.stringify({lane,traced,reportVisible:await browserPage.locator('summary[aria-label="Export OPEX report"]').isVisible().catch(()=>false)}));
      throw error;
    }finally{browserPage.off('response',trace);}
    const toolbar=browserPage.locator('summary[aria-label="Export OPEX report"]');
    await toolbar.waitFor({state:'visible'});
    const signedReads=[];
    const observe=req=>{
      const url=new URL(req.url());
      if(url.origin===api&&url.pathname.startsWith('/rest/v1/')) signedReads.push(url.pathname);
    };
    browserPage.on('request',observe);
    try{
      const money=value=>{
        const [whole,fraction='']=String(value).split('.');
        return whole+'.'+fraction.padEnd(2,'0');
      };
      for(const format of ['csv','xlsx','pdf']){
        await activate(toolbar);
        const option=browserPage.locator('[data-frt-report-format="'+format+'"]');
        await option.waitFor({state:'visible'});
        const [download]=await Promise.all([browserPage.waitForEvent('download'),activate(option)]);
        assert.match(download.suggestedFilename(),new RegExp('^opex-report-'+company+'-[0-9]{4}-[0-9]{2}-[0-9]{2}[.]'+format+'$'));
        const bytes=await readFile(await download.path());
        assert.ok(bytes.length>100);
        let text;
        if(format==='csv'){
          text=bytes.toString('utf8');
          // Expect a contiguous exact summary row, not a coincidental amount elsewhere.
          assert.ok(text.includes('"Summary","Financial totals","'+raw.request_count+'","'+money(raw.requested_total)+'","'+money(raw.spent_total)+'"'));
          for(const month of raw.monthly_trend)assert.ok(text.includes('"Trend","'+month.month+'","","'+money(month.requested_amount)+'","'+money(month.spent_amount)+'"'));
          if(touch)assert.ok(text.includes('"Department","Displayed departments","Unavailable"'));
          else assert.ok(text.includes(dateRange.from_day+' to '+dateRange.to_day+' (date filed)'));
        }else if(format==='xlsx'){
          const entries=unzipSync(bytes);
          assert.ok(entries['xl/workbook.xml']);
          text=strFromU8(entries['xl/worksheets/sheet1.xml']);
          assert.ok(!/<f(?:\s|>)/.test(text),'No active spreadsheet formulas');
          assert.equal((text.match(/<row r="/g)||[]).length>raw.monthly_trend.length,true);
        }else{
          assert.equal(bytes.subarray(0,5).toString(),'%PDF-');
          text=await browserPage.evaluate(async data=>{
            const pdfjs=await import('/node_modules/pdfjs-dist/build/pdf.mjs');
            const worker=new Worker('/node_modules/pdfjs-dist/build/pdf.worker.mjs',{type:'module'});
            const bridge=pdfjs.PDFWorker.create({port:worker});
            const task=pdfjs.getDocument({data:new Uint8Array(data),worker:bridge,disableFontFace:true,useSystemFonts:false,useWasm:false});
            try{
              const doc=await task.promise,lines=[];
              for(let num=1;num<=doc.numPages;num++){
                const p=await doc.getPage(num),content=await p.getTextContent();
                lines.push(content.items.map(item=>item.str||'').join(' '));
              }
              return lines.join(' ');
            }finally{await task.destroy();bridge.destroy();worker.terminate();}
          },Array.from(bytes));
          assert.ok(text.includes('OPEX Analytics Report'));
        }
        assert.ok(text.includes(company));
        assert.ok(text.includes(money(raw.requested_total)));
        assert.ok(text.includes(money(raw.spent_total)));
        if(!touch)for(const dept of raw.departments)assert.ok(text.includes(dept.department));
        await browserPage.getByText('OPEX report downloaded.',{exact:true}).waitFor();
      }
      // Existing engine may legitimately refresh in background. These report
      // actions must never introduce a write, an analytics re-read, or row fanout.
      assert.deepEqual(signedReads.filter(path=>path.endsWith('/frt_opex_analytics')||/create|submit|update|approve|delete|revise|settle|remind|register_.*write/.test(path)),[]);
      console.log('STAGING PASS:',lane,'genuine signed OPEX CSV/XLSX/PDF, exact scoped totals and role-visible departments; no export-triggered financial reads/writes.');
    }finally{browserPage.off('request',observe);}
  };
  await verifyOpexExport(page,'desktop');
  await verifyOpexExport(mobilePage,'mobile');
  assert.equal(await fingerprint(),beforeFacets,'Read-only register filters and reports modified fixture records');
  console.log('STAGING PASS: Finance desktop and Requestor mobile name parity, signed inline partial expense submission 50.00, exact supporting PDF bytes, 100.00 remaining and one write.');

  console.log('STAGING LEGACY BOARD TRACE',JSON.stringify({durationMs:Math.round(performance.now()-observedAt),requests:legacyTrace,initiators:legacyInitiators}));
  assert.deepEqual(legacy,[],'Board calls occurred during Fund Tracker entry');
  assert.deepEqual(nativeExposures,fixture.companies.flatMap(company=>
    ['registry','detail','reload'].map(phase=>({company,phase}))),
    'Every required signed native navigation must be verified');
  assert.ok(nativeResponses.length>=nativeExposures.length && nativeResponses.every(entry=>entry.status===200),
    'Native resolver failed staging readback: '+JSON.stringify(nativeResponses));
  assert.ok(downloads.length>=6 && downloads.every(s=>s===200),'Signed Storage readback failed');
  assert.deepEqual(errors,[]);
  console.log('STAGING PASS: Auth, PostgREST, and Storage round trips matched on WAO, WASS and PSTI.');
  // The legacy-board entry trace has already passed. Start a separate genuine
  // signed refresh phase: the existing scheduler may independently reconcile the shell.
  observing=false;
  const verifyOpexPause=async(browserPage,lane,cycles)=>{
    const company=lane==='mobile'?'PSTI':'WASS';
    const activate=button=>lane==='mobile'?button.tap():button.click();
    const toggle=browserPage.locator('[data-action="frt-opex-refresh-toggle"]');
    const lastUpdated=browserPage.locator('[data-frt-opex-last-updated]');
    const report=browserPage.locator('summary[aria-label="Export OPEX report"]');
    // Install the clock before constructing the shared scheduler in a fresh
    // document. Existing real timer handles are not migrated by Clock.install.
    await browserPage.bringToFront();
    await browserPage.clock.install();
    await browserPage.reload({waitUntil:'domcontentloaded'});
    await toggle.waitFor({state:'visible'});
    await report.waitFor({state:'visible'});
    assert.equal(await browserPage.evaluate(()=>document.visibilityState),'visible');
    assert.equal(await toggle.getAttribute('aria-pressed'),'false');
    const before=await lastUpdated.textContent();
    assert.notEqual(before,'Last updated: Not yet verified');
    const financialRequests=[];
    const observe=req=>{
      const url=new URL(req.url());
      if(url.origin===api&&url.pathname.startsWith('/rest/v1/rpc/frt_'))financialRequests.push(url.pathname.split('/').at(-1));
    };
    browserPage.on('request',observe);
    try{
      await activate(toggle);
      assert.equal(await toggle.getAttribute('aria-pressed'),'true');
      assert.ok((await toggle.textContent()).includes('Paused'));
      await browserPage.emulateMedia({colorScheme:'dark'});
      assert.equal(await toggle.isVisible(),true);
      await browserPage.emulateMedia({colorScheme:'light'});
      assert.equal(await toggle.isVisible(),true);
      for(let cycle=0;cycle<cycles;cycle++){
        const [bootstrap]=await Promise.all([
          browserPage.waitForResponse(res=>{const url=new URL(res.url());return url.origin===api&&url.pathname==='/rest/v1/rpc/frt_bootstrap'&&res.status()===200;}),
          browserPage.clock.fastForward(90_000)
        ]);
        assert.equal(bootstrap.status(),200);
        // Allow the signed final identity/context checks to settle before
        // advancing the existing timer again, never firing synthetic app events.
        await browserPage.waitForTimeout(400);
        assert.equal(await toggle.getAttribute('aria-pressed'),'true');
        assert.equal(await lastUpdated.textContent(),before);
        assert.equal(await report.isVisible(),true);
        console.log('STAGING OPEX PAUSE CYCLE',lane,cycle+1,'of',cycles,'signed scope requests',financialRequests.length);
      }
      assert.deepEqual(financialRequests.filter(name=>name!=='frt_bootstrap'),[]);
      assert.equal(financialRequests.length,cycles);
      const read=()=>browserPage.waitForResponse(res=>res.url()===api+'/rest/v1/rpc/frt_opex_analytics'&&res.status()===200);
      const waitForCompletedRead=previous=>browserPage.waitForFunction(previous=>{
        const stamp=document.querySelector('[data-frt-opex-last-updated]');
        return stamp&&stamp.textContent!==previous&&!!document.querySelector('summary[aria-label="Export OPEX report"]');
      },previous);
      await Promise.all([read(),activate(browserPage.getByRole('button',{name:'Refresh OPEX financial data'}))]);
      // The analytics RPC is parallel with other reads; the displayed
      // completed timestamp advances only after the entire signed snapshot.
      await waitForCompletedRead(before);
      assert.equal(await toggle.getAttribute('aria-pressed'),'true','Manual refresh must not resume timer');
      assert.notEqual(await lastUpdated.textContent(),before);
      const manualTimestamp=await lastUpdated.textContent();
      await activate(toggle);assert.equal(await toggle.getAttribute('aria-pressed'),'false');
      await Promise.all([read(),browserPage.clock.fastForward(90_000)]);
      await waitForCompletedRead(manualTimestamp);
      await activate(toggle);
      await browserPage.evaluate(company=>{location.hash='#/fund-tracker?view=tracker&company='+company;},company);
      await toggle.waitFor({state:'hidden'});
      await Promise.all([read(),browserPage.evaluate(company=>{location.hash='#/fund-tracker?view=opex&company='+company;},company)]);
      await toggle.waitFor({state:'visible'});
      assert.equal(await toggle.getAttribute('aria-pressed'),'false','Leaving OPEX must reset pause');
      console.log('STAGING PASS:',lane,cycles,'paused signed checks, zero financial reads, preserved timestamp, manual/resume/route reset.');
    }catch(error){
      console.error('STAGING OPEX PAUSE DIAGNOSTIC',JSON.stringify({lane,financialRequests,visibility:await browserPage.evaluate(()=>document.visibilityState).catch(()=>null),paused:await toggle.getAttribute('aria-pressed').catch(()=>null)}));
      throw error;
    }finally{browserPage.off('request',observe);}
  };
  await verifyOpexPause(page,'desktop',20);
  // Only disposable fixture memberships are changed, then restored. The
  // signed native route remains assigned so the paused FRT-specific guard
  // must actually observe the changed financial role.
  const membershipRole=await db.query("UPDATE public.frt_memberships SET role='REQUESTOR' WHERE user_id=$1 AND role='FINANCE_MANAGER' AND enabled=true RETURNING user_id",[fixture.actor]);
  assert.equal(membershipRole.rowCount,1);
  try{
    const toggle=page.locator('[data-action="frt-opex-refresh-toggle"]');
    await toggle.click();
    assert.equal(await toggle.getAttribute('aria-pressed'),'true');
    const [changedRole]=await Promise.all([
      page.waitForResponse(res=>res.url()===api+'/rest/v1/rpc/frt_opex_analytics'&&res.status()===200),
      page.clock.fastForward(90_000)
    ]);
    assert.equal((await changedRole.json()).departments,null,'Changed role must not retain Finance departments');
    await page.waitForFunction(()=>document.querySelector('[data-action="frt-opex-refresh-toggle"]')?.getAttribute('aria-pressed')==='false');
    console.log('STAGING PASS: paused genuine Finance-to-Requestor change cleared privileged report and reloaded under the new signed role.');
  }finally{
    const restored=await db.query("UPDATE public.frt_memberships SET role='FINANCE_MANAGER' WHERE user_id=$1 AND role='REQUESTOR' RETURNING user_id",[fixture.actor]);
    assert.equal(restored.rowCount,1);
  }
  await verifyOpexPause(mobilePage,'mobile',1);
  const mobileToggle=mobilePage.locator('[data-action="frt-opex-refresh-toggle"]');
  await mobileToggle.tap();assert.equal(await mobileToggle.getAttribute('aria-pressed'),'true');
  const disabled=await db.query("UPDATE public.frt_memberships SET enabled=false WHERE user_id=$1 AND enabled=true AND role='REQUESTOR' RETURNING user_id",[fixture.peer]);
  assert.equal(disabled.rowCount,1);
  try{
    const [revoked]=await Promise.all([
      mobilePage.waitForResponse(res=>res.url()===api+'/rest/v1/rpc/frt_bootstrap'),
      mobilePage.clock.fastForward(90_000)
    ]);
    assert.equal(revoked.status(),403,'Revoked signed FRT membership must deny bootstrap');
    await mobileToggle.waitFor({state:'hidden'});
    await mobilePage.locator('summary[aria-label="Export OPEX report"]').waitFor({state:'hidden'});
    await mobilePage.locator('[data-frt-opex-last-updated]').waitFor({state:'hidden'});
    await mobilePage.getByText(/FRT finance data is unavailable/).waitFor({state:'visible'});
    console.log('STAGING PASS: revoked signed mobile Requestor lost OPEX data, freshness and export access while paused.');
  }finally{
    const restored=await db.query("UPDATE public.frt_memberships SET enabled=true WHERE user_id=$1 AND enabled=false AND role='REQUESTOR' RETURNING user_id",[fixture.peer]);
    assert.equal(restored.rowCount,1);
  }
  assert.equal(await fingerprint(),beforeFacets,'OPEX refresh controls modified fixture records');
  await mobileContext.close();
} finally {
  await browser?.close();
  server.close();
  await db.end();
}
