#!/usr/bin/env node
/** CP-FT-NATIVE-01C — deterministic native UI browser acceptance; no production writes. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {FUELTRACK_V3_ID,renderFuelTrackV3Application,fuelTrackHref,fuelTrackV3ApplicationView} from '../frontend/fueltrack-v3-application.js';
import {modelFuelTrackSignedRequests} from '../frontend/fueltrack-v3-signed-views.js';
const workspaceId='11111111-1111-4111-8111-111111111111';
const requestId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const detail={board:{id:FUELTRACK_V3_ID,workspace_id:workspaceId,name:'FuelTrack+ v3',status:'active',description:'[APSYNTRA:MODULE:fueltrack:v1] Native'},items:[],columns:[],values:[]};
const row={id:requestId,kind:'vehicle',revision:4,state:'completed',requestor_name:'Browser Acceptance',details:{plate:'GAN 8289',purpose:'Controlled regression fixture'},created_at:'2026-11-10T04:00:00Z',completed_at:'2026-11-10T07:00:00Z',actual_amount:500,fuel_liters:10};
const snapshot={status:'VERIFIED_READ',boardId:FUELTRACK_V3_ID,workspaceId,role:'Admin',rows:[row],summary:{total:1,submitted:0,approved:0,rejected:0,refuelingDone:0,completed:1,totalAmount:500,totalLiters:10,approvedToday:0,rejectedToday:0,decisionsToday:0,pendingCount:0,activeQueue:0,completedToday:0,overdueCount:0}};
const approvalRow={...row,state:'submitted',completed_at:null,created_at:'2026-11-26T08:00:00Z',
 details:{plate:'GAN 8289',owner:'Fleet Owner',origin:'Mandaue',destination:'Cebu City',
 purpose:'Controlled regression fixture',odometer:12000,distance:18.5}};
const containerApprovalRow={...approvalRow,id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
 kind:'container',requestor_name:'Container Requester',
 details:{containerCount:4,responsiblePerson:'Fleet Supervisor',purpose:'Emergency generator reserve'}};
const approvalSnapshot={...snapshot,rows:[approvalRow,containerApprovalRow],
 summary:{...snapshot.summary,total:2,submitted:2,approved:0,rejected:0,refuelingDone:0,completed:0,pendingCount:2}};
const analytics={status:'VERIFIED_READ',boardId:FUELTRACK_V3_ID,workspaceId,daily:[{day:'2026-11-10',transactions:1,amount:500,liters:10}]};
const styles=readFileSync('frontend/apsyntra-styles.bundle.css','utf8');
const browser=await chromium.launch({headless:true});
let checks=0;
try {
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 for(const [section,pattern] of [['dashboard',/Request pipeline/],['analytics',/Consumption Trend/],['requests',/Request Log/],['new-request',/Select Refuel Type/],['approvals',/Approvals/],['lightfuels',/LightFuels/],['activity',/Activity/]]) {
  // Every section starts at desktop width; preceding responsive checks mutate the viewport.
  await page.setViewportSize({width:1440,height:900});
  const html=renderFuelTrackV3Application({detail,section,actorName:'Browser Acceptance',backend:{snapshot:section==='approvals'?approvalSnapshot:snapshot,analytics}});
  await page.setContent('<!doctype html><html><head><meta charset="utf-8"></head><body><main id="app">'+html+'</main></body></html>');
  await page.addStyleTag({content:styles});
  assert.match(await page.locator('.ft3-app-body').innerText(),pattern,section);
  assert.equal(await page.locator('.ft3-app-tabs a').count(),7,section);
  assert.equal(await page.locator('.ft3-app-tabs a[aria-current="page"]').count(),1,section);
  assert.equal(await page.locator('.ft3-app-tabs a[aria-current="page"]').getAttribute('href'),fuelTrackHref(section),section);
  if(section==='dashboard'){
   assert.match(await page.locator('.ft3-app-body').innerText(),/500|₱500/);
   assert.equal(await page.locator('.ft3-dashboard-financial-card').count(),2);
   assert.equal(await page.locator('.ft3-dashboard-stage').count(),5);
   assert.equal(await page.locator('.ft3-dashboard-progress').count(),1);
   assert.equal(await page.locator('.ft3-dashboard-recent tbody tr').count(),1);
   assert.equal(await page.locator('.ft3-dashboard-stage-grid').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),5);
   await page.locator('html').evaluate(el=>el.setAttribute('data-aps-monday-theme','dark'));
   const darkTheme=await page.locator('html').evaluate(el=>{
    const style=getComputedStyle(el),probe=document.createElement('div');document.body.appendChild(probe);
    probe.style.backgroundColor=style.getPropertyValue('--crm-native-elevated').trim();
    const surface=getComputedStyle(probe).backgroundColor;
    probe.style.color=style.getPropertyValue('--crm-native-muted').trim();
    const muted=getComputedStyle(probe).color;probe.remove();return {surface,muted};
   });
   assert.equal(await page.locator('.ft3-dashboard-stage').first().evaluate(el=>getComputedStyle(el).backgroundColor),darkTheme.surface);
   assert.equal(await page.locator('.ft3-dashboard-stage-label').first().evaluate(el=>getComputedStyle(el).color),darkTheme.muted);
   await page.locator('html').evaluate(el=>el.removeAttribute('data-aps-monday-theme'));
  }
  if(section==='requests'){
   assert.equal(await page.locator('.ft3-request-stat').count(),6);
   assert.equal(await page.locator('.ft3-request-filter').count(),6);
   assert.equal(await page.locator('.ft3-request-table tbody tr.ft3-request-row').count(),1);
   assert.equal(await page.locator('.ft3-request-view').count(),1);
   assert.match(await page.locator('.ft3-request-table').innerText(),/GAN 8289/);
   const expanded=renderFuelTrackV3Application({
    detail,section:'requests',actorName:'Browser Acceptance',
    backend:{snapshot,analytics},requestsFilters:{expandedId:requestId}
   });
   await page.setContent('<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><main id="app">'+expanded+'</main></body></html>');
   await page.addStyleTag({content:styles});
   assert.match(await page.locator('.ft3-request-detail').innerText(),/Controlled regression fixture/);
   await page.setViewportSize({width:390,height:844});
   assert.equal(await page.locator('.ft3-request-table tr.ft3-request-row').evaluate(el=>getComputedStyle(el).display),'grid');
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'No All Requests page-level overflow at 390px');
   await page.locator('html').evaluate(el=>el.setAttribute('data-aps-monday-theme','dark'));
   const darkSurface=await page.locator('.ft3-request-workspace').evaluate(el=>getComputedStyle(el).backgroundColor);
   assert.notEqual(darkSurface,'rgb(255, 255, 255)','All Requests workspace uses its dark surface');
   await page.locator('html').evaluate(el=>el.removeAttribute('data-aps-monday-theme'));
   checks+=6;
  }

  if(section==='approvals'){
   assert.equal(await page.locator('.ft3-approval-metric').count(),4);
   assert.equal(await page.locator('.ft3-approval-card').count(),2);
   assert.equal(await page.locator('[data-action="ft3-approve"]').count(),2);
   assert.equal(await page.locator('[data-action="ft3-reject"]').count(),2);
   assert.equal(await page.locator('.ft3-approval-reason input').first().getAttribute('maxlength'),'1000');
   assert.equal(await page.locator('.ft3-approval-decision').first().evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),2);
   assert.match(await page.locator('.ft3-approval-card').first().innerText(),/GAN 8289/);
   assert.match(await page.locator('.ft3-approval-card').first().innerText(),/Mandaue → Cebu City/);
   assert.match(await page.locator('.ft3-approval-card').first().innerText(),/Controlled regression fixture/);
   assert.match(await page.locator('.ft3-approval-card').nth(1).innerText(),/4 containers/);
   assert.match(await page.locator('.ft3-approval-card').nth(1).innerText(),/Fleet Supervisor/);
   assert.equal(await page.locator('.ft3-approvals-sort button').count(),0);
   assert.match(await page.locator('.ft3-approvals-sort').innerText(),/Newest submissions first/);
   await page.locator('html').evaluate(el=>el.setAttribute('data-aps-monday-theme','dark'));
   const darkMetric=await page.locator('.ft3-approval-metric').first().evaluate(el=>getComputedStyle(el).backgroundColor);
   assert.notEqual(darkMetric,'rgb(255, 255, 255)','Approval metrics use a dark theme surface');
   await page.locator('html').evaluate(el=>el.removeAttribute('data-aps-monday-theme'));
   await page.setViewportSize({width:390,height:844});
   assert.equal(await page.locator('.ft3-approval-decision').first().evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),1);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'No approvals page overflow at 390px');
   await page.setViewportSize({width:360,height:844});
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'No approvals page overflow at 360px');
   checks+=18;
  }
  if(section==='new-request'){
   assert.equal(await page.locator('#ft3-new-request-form').count(),1);
   assert.equal(await page.locator('.ft3-new-progress li').count(),3);
   assert.equal(await page.locator('.ft3-new-next-steps li').count(),3);
   assert.equal(await page.locator('#ft3-mode-vehicle').isChecked(),true);
   assert.equal(await page.locator('.ft3-new-vehicle').isVisible(),true);
   assert.equal(await page.locator('.ft3-new-container').isVisible(),false);
   assert.equal(await page.locator('.ft3-new-option-body').count(),2);
   const desktopColumns=await page.locator('.ft3-new-composer').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length);
   assert.equal(desktopColumns,2,'Desktop composer uses a details column and a next-steps column');
   await page.locator('#ft3-mode-container').check();
   assert.equal(await page.locator('#ft3-mode-container').isChecked(),true);
   assert.equal(await page.locator('.ft3-new-container').isVisible(),true);
   assert.equal(await page.locator('.ft3-new-vehicle').isVisible(),false);
   await page.locator('#ft3-quantity').selectOption('custom');
   assert.equal(await page.locator('.ft3-new-custom-count').isVisible(),true);
   await page.locator('#ft3-custom-count').fill('12');
   await page.locator('#ft3-responsible').selectOption({index:1});
   await page.locator('#ft3-container-purpose').fill('Workshop equipment fuel reserve');
   await page.locator('html').evaluate(el=>el.setAttribute('data-aps-monday-theme','dark'));
   const darkForm=await page.locator('.ft3-new-panel').first().evaluate(el=>getComputedStyle(el).backgroundColor);
   assert.notEqual(darkForm,'rgb(255, 255, 255)','New request panels use dark theme surfaces');
   await page.locator('html').evaluate(el=>el.removeAttribute('data-aps-monday-theme'));
   await page.setViewportSize({width:390,height:844});
   const mobileColumns=await page.locator('.ft3-new-composer').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length);
   assert.equal(mobileColumns,1,'Mobile composer stacks to one column');
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'No New Fuel Request page overflow at 390px');
   checks+=15;
  }
  checks++;
 }
 const dashboardHtml=renderFuelTrackV3Application({detail,section:'dashboard',backend:{snapshot,analytics}});
 await page.setViewportSize({width:1440,height:900});
 await page.setContent('<!doctype html><html><head><meta charset="utf-8"></head><body><main id="app">'+dashboardHtml+'</main></body></html>');
 await page.addStyleTag({content:styles});
 assert.equal(await page.locator('.ft3-dashboard-stage-grid').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),5);
 await page.setViewportSize({width:768,height:900});
 assert.equal(await page.locator('.ft3-dashboard-stage-grid').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),3);
 await page.setViewportSize({width:390,height:844});
 assert.equal(await page.locator('.ft3-dashboard-stage-grid').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),2);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'No page-level overflow at 390px');
 await page.setViewportSize({width:360,height:844});
 assert.equal(await page.locator('.ft3-dashboard-stage-grid').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),1);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'No page-level overflow at 360px');
 checks+=4;
 const analyticsHtml=renderFuelTrackV3Application({detail,section:'analytics',backend:{snapshot,analytics}});
 await page.setViewportSize({width:1440,height:900});
 await page.setContent('<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><main id="app">'+analyticsHtml+'</main></body></html>');
 await page.addStyleTag({content:styles});
 assert.equal(await page.locator('.ft3-analytics-kpi').count(),4);
 assert.equal(await page.locator('.ft3-analytics-section-tab').count(),5);
 assert.equal(await page.locator('.ft3-analytics-series').count(),2);
 assert.equal(await page.locator('.ft3-analytics-series[data-metric="amount"]').count(),1);
 assert.equal(await page.locator('.ft3-analytics-series[data-metric="liters"]').count(),1);
 assert.equal(await page.locator('.ft3-analytics-range a').count(),4);
 assert.equal(await page.locator('.ft3-analytics-metric-filter a').count(),3);
 assert.equal(await page.locator('.ft3-analytics-export').count(),1);
 assert.equal(await page.locator('.ft3-analytics-export').isEnabled(),true);
 assert.match(await page.locator('.ft3-analytics-range a').last().getAttribute('href'),/analytics\/fuel-price\/week\/both/);
 assert.match(await page.locator('.ft3-analytics-hero').innerText(),/Verified signed data/);
 await page.locator('html').evaluate(el=>el.setAttribute('data-aps-monday-theme','dark'));
 const darkKpi=await page.locator('.ft3-analytics-kpi').first().evaluate(el=>getComputedStyle(el).backgroundColor);
 const darkColors=await page.locator('html').evaluate(el=>{
  const probe=document.createElement('div');document.body.appendChild(probe);
  probe.style.backgroundColor='var(--crm-native-panel)';const panel=getComputedStyle(probe).backgroundColor;
  probe.style.color='var(--crm-native-ink)';const ink=getComputedStyle(probe).color;probe.remove();return {panel,ink};
 });
 assert.equal(darkKpi,darkColors.panel,'Analytics KPI cards use the native dark panel');
 assert.equal(await page.locator('.ft3-analytics-kpi>strong').first().evaluate(el=>getComputedStyle(el).color),darkColors.ink,'Analytics KPI values use native dark text');
 await page.locator('html').evaluate(el=>el.removeAttribute('data-aps-monday-theme'));
 await page.setViewportSize({width:768,height:900});
 assert.equal(await page.locator('.ft3-analytics-trend-grid').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),1);
 await page.setViewportSize({width:390,height:844});
 assert.equal(await page.locator('.ft3-analytics-summary').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),2);
 assert.equal(await page.locator('.ft3-analytics-trend-grid').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),1);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'No analytics page-level overflow at 390px');
 await page.setViewportSize({width:360,height:844});
 assert.equal(await page.locator('.ft3-analytics-summary').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),1);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'No analytics page-level overflow at 360px');
 checks+=14;
 await page.setViewportSize({width:390,height:844});
 const mobile=renderFuelTrackV3Application({detail,section:'new-request',backend:{snapshot,analytics}});
 await page.setContent('<main id="app">'+mobile+'</main>');await page.addStyleTag({content:styles});
 assert.equal(await page.locator('.ft3-new-options').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),1);
 assert.deepEqual(errors,[]);
 checks++;
 // Mount the production React host bundle and update one root through all seven sections.
 const reactBundle=readFileSync('frontend/apps/FuelTrack/ui/generated/fueltrack-react-host.js','utf8');
 const reactStyles=readFileSync('frontend/apps/FuelTrack/ui/generated/fueltrack-react-host.css','utf8');
 const bundleDataUrl='data:text/javascript;base64,'+Buffer.from(reactBundle).toString('base64');
 await page.setContent('<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><main id="app"><div id="fueltrack-react-host"></div></main></body></html>');
 await page.addStyleTag({content:styles});
 await page.addStyleTag({content:reactStyles});
 await page.addScriptTag({
  type:'module',
  content:'import {mountFuelTrackReactHost} from '+JSON.stringify(bundleDataUrl)+';window.mountFuelTrackReactHost=mountFuelTrackReactHost;'
 });
 await page.waitForFunction(()=>typeof window.mountFuelTrackReactHost==='function');
 const reactUserId='fueltrack-react-browser-acceptance';
 const initialReactScreen=fuelTrackV3ApplicationView({
  detail,section:'dashboard',actorName:'Browser Acceptance',backend:{snapshot,analytics}
 });
 await page.evaluate(async ({screen,userId,workspaceId})=>{
  const mounted=window.mountFuelTrackReactHost(
   document.querySelector('#fueltrack-react-host'),
   {auth:{isSignedIn:true,userId},api:{},userId,workspaceId,screen}
  );
  await mounted.ready;
  window.__fuelTrackReactMount=mounted;
 },{screen:initialReactScreen,userId:reactUserId,workspaceId});
 assert.equal(await page.locator('[data-fueltrack-react-root]').count(),1);
 for(const [section,pattern] of [
  ['dashboard',/Request pipeline/],
  ['analytics',/Consumption Trend/],
  ['requests',/Request Log/],
  ['new-request',/Select Refuel Type/],
  ['approvals',/Approvals/],
  ['lightfuels',/LightFuels/],
  ['activity',/Activity/]
 ]){
  const reactScreenBase=fuelTrackV3ApplicationView({
   detail,section,actorName:'Browser Acceptance',
   backend:{snapshot:section==='approvals'?approvalSnapshot:snapshot,analytics}
  });
  let reactScreen=reactScreenBase;
  if(section==='requests'){
   reactScreen={
    ...reactScreenBase,
    signedRequestsModel:modelFuelTrackSignedRequests(reactScreenBase.signedSnapshot,{})
   };
   assert.ok(reactScreen.signedRequestsModel,'Requests React screen includes the verified signed request projection');
  }else if(section==='new-request'){
   reactScreen={
    ...reactScreenBase,
    newRequestModel:{
     enabled:!!reactScreenBase.signedSnapshot,
     busy:false,
     message:'',
     receiptHref:reactScreenBase.signedSnapshot?.role==='Admin'?fuelTrackHref('lightfuels'):null
    }
   };
   assert.equal(reactScreen.newRequestModel.enabled,true,'New Request React screen uses the verified signed snapshot');
  }
  await page.evaluate(screen=>window.__fuelTrackReactMount.update({screen}),reactScreen);
  await page.waitForFunction(href=>
   document.querySelector('.ft3-app-tab[aria-current="page"]')?.getAttribute('href')===href,
   fuelTrackHref(section)
  );
  assert.equal(await page.locator('.ft3-app-tabs a').count(),7,section+' React tabs');
  assert.equal(await page.locator('.ft3-app-tabs a[aria-current="page"]').count(),1,section+' React active tab');
  assert.match(await page.locator('.ft3-app-body').innerText(),pattern,section+' React content');
  checks++;
 }
 await page.setViewportSize({width:390,height:844});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'React FuelTrack shell has no page-level overflow at 390px');
 await page.evaluate(()=>window.__fuelTrackReactMount.dispose());
 assert.deepEqual(errors,[]);
 checks++;
 console.log('CP-FT-NATIVE-01C native Chromium fixture acceptance PASS: '+checks+' checks including React host (not signed production runtime)');
} finally {await browser.close();}
