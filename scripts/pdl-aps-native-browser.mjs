/** Isolated static-host acceptance. Does not authenticate, charge, or create bookings. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync,existsSync,statSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';

const prefix='/APSYNTRACRM/';
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.png':'image/png'};
const server=createServer((request,response)=>{
 const pathname=new URL(request.url,'http://127.0.0.1').pathname;
 if(!pathname.startsWith(prefix)){response.writeHead(404);response.end();return;}
 const suffix=pathname.slice(prefix.length);
 if(suffix.includes('..')){response.writeHead(400);response.end();return;}
 const path=resolve(suffix.endsWith('/')||!suffix?suffix+'index.html':suffix);
 const resolved=existsSync(path)&&statSync(path).isFile()?path:resolve('404.html');
 const data=readFileSync(resolved);
 response.writeHead(resolved.endsWith('/404.html')?404:200,{'content-type':mime[extname(resolved)]||'application/octet-stream','cache-control':'no-store'});
 response.end(data);
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const port=server.address().port;
const base=`http://127.0.0.1:${port}${prefix}`;
let browser;
try{
 browser=await chromium.launch({headless:true,...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{})});
 for(const width of [390,768,1440]){
  const page=await browser.newPage({viewport:{width,height:900}});
  const errors=[],crmBundles=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('request',request=>{if(request.url().includes('/frontend/app.js'))crmBundles.push(request.url())});
  await page.route('**/functions/v1/pdl-guest-api/v1/availability?**',async route=>{
    const request=new URL(route.request().url());
    await route.fulfill({status:200,headers:{'access-control-allow-origin':'*'},json:{
      source:'server',courtId:request.searchParams.get('courtId'),date:request.searchParams.get('date'),
      durationMinutes:Number(request.searchParams.get('durationMinutes')),
      slots:[{startMinute:480,status:'available'},{startMinute:510,status:'unavailable'},{startMinute:1380,status:'available'}],
    }});
  });
  await page.goto(base+'paseo/book?court=court-1');
  const dateParts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
  const dateValues=Object.fromEntries(dateParts.map(part=>[part.type,part.value]));
  const tomorrow=new Date(Date.UTC(Number(dateValues.year),Number(dateValues.month)-1,Number(dateValues.day)+1)).toISOString().slice(0,10);
  const tomorrowLabel=new Intl.DateTimeFormat('en-US',{timeZone:'UTC',weekday:'short',month:'short',day:'numeric'}).format(new Date(tomorrow+'T00:00:00Z'));
  await page.getByRole('button',{name:tomorrowLabel}).click();
  await page.getByRole('button',{name:'8:00 AM, available'}).waitFor({timeout:15000});
  await page.getByRole('button',{name:'11:00 PM, available'}).waitFor({timeout:15000});
  assert.equal(new URL(page.url()).pathname,prefix+'paseo/book');
  assert.equal(await page.locator('.slot-button').count(),3);
  await page.reload();
  await page.getByRole('button',{name:tomorrowLabel}).click();
  await page.getByRole('button',{name:'8:00 AM, available'}).waitFor();
  await page.getByRole('button',{name:'11:00 PM, available'}).click();
  assert.match(await page.locator('.immersive-booking-summary').innerText(),/11:00 PM – 12:00 AM/);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth),true);
  assert.deepEqual(errors,[]);
  assert.deepEqual(crmBundles,[]);
  console.log(`PASS public guest direct link, refresh, server slots, CRM isolation at ${width}px`);
  await page.close();
 }
 const admin=await browser.newPage();
 await admin.route('**/functions/v1/pdl-guest-api/v1/admin/session',async route=>
   route.fulfill({status:401,json:{error:'missing_session'}}));
 await admin.goto(base+'paseo/admin');
 await admin.getByRole('heading',{name:/Administrator sign-in/i}).waitFor({timeout:15000});
 assert.deepEqual(await admin.locator('.admin-metrics').count(),0);
 console.log('PASS public admin route redirects to existing backend sign-in');
 await admin.close();
 const receipt=await browser.newPage();
 const fakeId='a1b2c3d4e5f6';
 const fakeAccess='TEST_ONLY_FAKE_RECEIPT_ACCESS_TOKEN_123456789';
 let capturedToken='';
 await receipt.route('**/v1/guest-reservations/'+fakeId+'/receipt',async route=>{
  capturedToken=route.request().headers().authorization||'';
  await route.fulfill({status:401,json:{error:'invalid_token'}});
 });
 await receipt.goto(base+'paseo/reservation/receipt/'+fakeId+'#access='+fakeAccess);
 await receipt.getByText('The reservation receipt could not be retrieved.').waitFor({timeout:15000});
 assert.equal(new URL(receipt.url()).pathname,prefix+'paseo/reservation/receipt/'+fakeId);
 assert.equal(new URL(receipt.url()).hash,'#access='+fakeAccess);
 assert.equal(capturedToken,'Bearer '+fakeAccess);
 await receipt.close();
 console.log('PASS private receipt fragment preserved through Pages deep link without CRM session');
 // Test-only signed admin HTTP fixtures. Never forward a synthetic cancellation
 // to the live backend, change real rates, or claim a refund was issued.
 const lifecycle=await browser.newPage({viewport:{width:390,height:900}});
 const adminErrors=[]; const calls=[];
 lifecycle.on('pageerror',error=>adminErrors.push(error.message));
 await lifecycle.addInitScript(()=>sessionStorage.setItem('pdl-booking-admin-access-token','SYNTHETIC_TEST_ONLY'));
 const idA='11111111-1111-4111-8111-111111111111';
 const idB='22222222-2222-4222-8222-222222222222';
 let cancelled=false;
 const booking=(id,name,version=1)=>({
   id,court_code:'court-1',reservation_date:'2026-11-23',start_minute:480,duration_minutes:60,
   amount_minor:50000,full_name:name,email:'synthetic@example.test',phone:'09171234567',
   payment_method:'gcash',booking_status:cancelled&&id===idA?'cancelled':'pending_verification',
   payment_status:'submitted',version:cancelled&&id===idA?2:version,created_at:'2026-11-21T12:00:00Z',
 });
 await lifecycle.route('**/functions/v1/pdl-guest-api/v1/admin/**',async route=>{
   const req=route.request();const url=new URL(req.url());const path=url.pathname;
   calls.push({method:req.method(),path});
   const send=(value,status=200)=>route.fulfill({status,json:value});
   if(path.endsWith('/v1/admin/session'))return send({authenticated:true});
   if(path.endsWith('/v1/admin/courts'))return send({courts:[
    {courtId:'court-1',name:'Court 1',enabled:false,openMinute:480,closeMinute:1320,rates:[]},
   ]});
   if(path.endsWith('/v1/admin/reservations/page')){
    if(url.searchParams.has('beforeId'))return send({reservations:[booking(idB,'Synthetic Second')],nextCursor:null});
    return send({reservations:[booking(idA,'Synthetic First')],nextCursor:
      {beforeCreatedAt:'2026-11-21T12:00:00Z',beforeId:idA}});
   }
   if(path.endsWith(`/v1/admin/reservations/${idA}/cancel`)){
    cancelled=true;return send({updated:true,bookingStatus:'cancelled',paymentStatus:'submitted',version:2,refundStatus:'not_processed'});
   }
   return send({error:'fixture_missing_route'},404);
 });
 await lifecycle.route('**/functions/v1/pdl-guest-api/v1/payment-methods',async route=>
   route.fulfill({status:200,json:{methods:[]}}));
 lifecycle.on('dialog',dialog=>{void dialog.accept()});
 await lifecycle.goto(base+'paseo/admin/live-reservations');
 await lifecycle.getByText('Synthetic First').first().waitFor({timeout:15000});
 await lifecycle.getByRole('button',{name:'Load more reservations'}).click();
 await lifecycle.getByText('Synthetic Second').first().waitFor({timeout:15000});
 assert.equal(await lifecycle.locator('.staging-reservation-card').count(),2);
 await lifecycle.getByRole('button',{name:'Cancel booking (no automatic refund)'}).first().click();
 await lifecycle.getByText(/Booking cancelled\. Payment status is unchanged/).waitFor({timeout:15000});
 assert.equal(cancelled,true);
 assert.ok(calls.some(item=>item.method==='POST'&&item.path.endsWith('/cancel')));
 assert.deepEqual(adminErrors,[]);
 console.log('PASS isolated admin cursor pages, cancellation confirmation, unchanged payment status and recovery');
 await lifecycle.close();
 // Large-queue and uncertain-write recovery use only synthetic HTTP fixtures.
 const stress=await browser.newPage({viewport:{width:768,height:900}});
 const stressErrors=[];
 stress.on('pageerror',error=>stressErrors.push(error.message));
 await stress.addInitScript(()=>sessionStorage.setItem('pdl-booking-admin-access-token','SYNTHETIC_TEST_ONLY'));
 const rows=Array.from({length:125},(_,i)=>({
   id:`${String(i+1).padStart(8,'0')}-1111-4111-8111-111111111111`,
   court_code:'court-1',reservation_date:'2026-11-23',start_minute:480,duration_minutes:60,
   amount_minor:50000,full_name:`Queue Synthetic ${String(i).padStart(3,'0')}`,
   email:'synthetic@example.test',phone:'09171234567',payment_method:'gcash',
   booking_status:'pending_verification',payment_status:'submitted',version:1,
   created_at:new Date(Date.UTC(2026,10,21,12,0,0)-i*1000).toISOString(),
 }));
 let uncertain=false;
 let failReadback=false;
 await stress.route('**/functions/v1/pdl-guest-api/v1/admin/**',async route=>{
   const request=route.request();const url=new URL(request.url());const path=url.pathname;
   const send=(json,status=200)=>route.fulfill({status,json});
   if(path.endsWith('/v1/admin/session'))return send({authenticated:true});
   if(path.endsWith('/v1/admin/courts'))return send({courts:[]});
   if(path.endsWith('/v1/admin/reservations/page')){
     if(failReadback)return send({error:'synthetic_unavailable'},503);
     const before=url.searchParams.get('beforeId');
     const index=before?rows.findIndex(item=>item.id===before)+1:0;
     const page=rows.slice(index,index+25);
     const last=page.at(-1);
     // A concurrent page boundary may overlap with the already-rendered card.
     if(index>0)page.unshift(rows[index-1]);
     return send({reservations:page,nextCursor:index+25<rows.length?
       {beforeCreatedAt:last.created_at,beforeId:last.id}:null});
   }
   if(path.endsWith(`/v1/admin/reservations/${rows[0].id}/cancel`)){
     uncertain=true;
     failReadback=true;
     return send({error:'synthetic_gateway_timeout'},504);
   }
   return send({error:'synthetic_missing_route'},404);
 });
 await stress.route('**/functions/v1/pdl-guest-api/v1/payment-methods',async route=>
   route.fulfill({status:200,json:{methods:[]}}));
 stress.on('dialog',dialog=>{void dialog.accept()});
 await stress.goto(base+'paseo/admin/live-reservations');
 await stress.getByText('Queue Synthetic 000').first().waitFor({timeout:15000});
 for(let i=1;i<5;i++){
   await stress.getByRole('button',{name:'Load more reservations'}).click();
   await stress.locator('.staging-reservation-card').nth(i*25).waitFor({timeout:15000});
 }
 assert.equal(await stress.locator('.staging-reservation-card').count(),125);
 assert.equal(await stress.getByRole('button',{name:'Load more reservations'}).count(),0);
 console.log('PASS five cursor pages show 125 distinct reservations without truncated results');
 await stress.getByRole('button',{name:'Cancel booking (no automatic refund)'}).first().click();
 await stress.getByText(/booking status could not be checked\. Refresh before trying again/).waitFor({timeout:15000});
 assert.equal(uncertain,true);
 assert.equal(await stress.locator('.staging-reservation-card').count(),125);
 failReadback=false;
 await stress.getByRole('button',{name:'Refresh',exact:true}).click();
 // Row zero already exists in the stale queue. Wait for the new first page.
 await stress.getByRole('button',{name:'Load more reservations'}).waitFor({timeout:15000});
 await stress.getByText('Queue Synthetic 000').first().waitFor({timeout:15000});
 assert.equal(await stress.locator('.staging-reservation-card').count(),25);
 assert.deepEqual(stressErrors,[]);
 console.log('PASS failed cancellation and failed readback warn against blind retries; refresh recovers');
 await stress.close();
 // All seven administration routes must mount their real modules, not redirect.
 const modules=await browser.newPage({viewport:{width:900,height:950}});
 const moduleErrors=[];
 modules.on('pageerror',error=>moduleErrors.push(error.message));
 await modules.addInitScript(()=>sessionStorage.setItem('pdl-booking-admin-access-token','SYNTHETIC_TEST_ONLY'));
 const makeRates=()=>[60,90,120].map(durationMinutes=>({durationMinutes,amountMinor:durationMinutes===60?15000:durationMinutes===90?22500:30000,enabled:true}));
 const courtState={courtId:'court-1',name:'Court 1',enabled:true,openMinute:480,closeMinute:1320,rates:makeRates()};
 const courtStates=[courtState,
   {courtId:'court-2',name:'Court 2',enabled:true,openMinute:480,closeMinute:1440,rates:makeRates()},
   {courtId:'court-3',name:'Court 3',enabled:true,openMinute:480,closeMinute:1440,rates:makeRates()},
 ];
 const policyState={reservationLeadHours:0,arrivalGraceMinutes:15,publicNotice:''};
 const calendarState={weekdays:[
   {courtId:'court-1',weekday:0,enabled:true,openMinute:480,closeMinute:1320},
   {courtId:'court-2',weekday:2,enabled:false,openMinute:600,closeMinute:1200},
 ],blocks:[]};
 const bookingState={
   id:'33333333-3333-4333-8333-333333333333',court_code:'court-1',
   reservation_date:'2026-11-23',start_minute:480,duration_minutes:60,
   amount_minor:50000,full_name:'Acceptance Customer',email:'acceptance@example.test',
   phone:'09171234567',payment_method:'gcash',booking_status:'pending_verification',
   payment_status:'submitted',version:1,created_at:'2026-11-21T12:00:00Z',
 };
 const methods=[{method:'gcash',recipient:'Test Recipient',imageUrl:null},
   {method:'maya',recipient:'Other Recipient',imageUrl:null},
   {method:'bpi',recipient:'Third Recipient',imageUrl:null}];
 const writeCalls=[];
 const rateWrites=[];
 let persistWrites=true;
 let qrImageAvailable=false;
 const tinyQrPng=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9YseMZkAAAAASUVORK5CYII=','base64');
 await modules.route('**/functions/v1/pdl-guest-api/v1/payment-methods/*/image**',route=>
   route.fulfill(qrImageAvailable ? {status:200,contentType:'image/png',body:tinyQrPng}
     : {status:404,json:{error:'qr_unavailable'}}));
 await modules.route('**/functions/v1/pdl-guest-api/v1/admin/**',async route=>{
   const request=route.request();
   const path=new URL(request.url()).pathname;
   const send=(json,status=200)=>route.fulfill({status,json});
   if(path.endsWith('/v1/admin/session'))return send({authenticated:true});
   if(request.method()!=='GET')writeCalls.push(path);
   if(path.endsWith('/v1/admin/courts'))return send({courts:courtStates});
   if(path.endsWith('/v1/admin/courts/court-1')&&request.method()==='PUT'){
     if(persistWrites)Object.assign(courtState,request.postDataJSON());
     return send({updated:true});
   }
   if(path.endsWith('/v1/admin/rates/court-1/60')&&request.method()==='PUT'){
     const rate=request.postDataJSON();
     rateWrites.push(rate);
     if(persistWrites){const current=courtState.rates.find(item=>item.durationMinutes===60);if(current)Object.assign(current,rate);else courtState.rates.push({durationMinutes:60,...rate});}
     return send({updated:true});
   }
   if(path.endsWith('/v1/admin/reservations/page'))return send({reservations:[bookingState],nextCursor:null});
   if(path.endsWith('/v1/admin/reservations/'+bookingState.id+'/verification')){
     const body=request.postDataJSON();
     if(body.expectedVersion!==bookingState.version)return send({error:'verification_conflict'},409);
     bookingState.payment_status=body.decision;
     bookingState.booking_status=body.decision==='verified'?'confirmed':'rejected';
     bookingState.version++;return send({updated:true});
   }
   if(path.endsWith('/v1/admin/calendar')&&request.method()==='GET')return send(calendarState);
   if(path.includes('/v1/admin/calendar/')&&path.includes('/weekdays/')&&request.method()==='PUT'){
     const data=request.postDataJSON();
     const match=path.match(/calendar\/(court-[1-9][0-9]*)\/weekdays\/([0-6])$/);
     assert.ok(match,'weekday update must identify its court and weekday');
     if(persistWrites){
       const existing=calendarState.weekdays.find(item=>item.courtId===match[1]&&item.weekday===Number(match[2]));
       if(existing)Object.assign(existing,data);
       else calendarState.weekdays.push({courtId:match[1],weekday:Number(match[2]),...data});
     }
     return send({updated:true});
   }
   if(path.endsWith('/v1/admin/calendar/maintenance')&&request.method()==='POST'){
     if(persistWrites)calendarState.blocks=[{id:'44444444-4444-4444-8444-444444444444',...request.postDataJSON()}];
     return send({created:true,id:'44444444-4444-4444-8444-444444444444'});
   }
   if(path.endsWith('/v1/admin/calendar/maintenance/44444444-4444-4444-8444-444444444444')&&request.method()==='DELETE'){
     if(persistWrites)calendarState.blocks=[];
     return send({removed:true});
   }
   if(path.endsWith('/v1/admin/policies')){
     if(request.method()==='PUT'){
       if(persistWrites)Object.assign(policyState,request.postDataJSON());
       return send({updated:true});
     }
     return send(policyState);
   }
   if(path.endsWith('/v1/admin/payment-methods/gcash')&&request.method()==='PUT'){
     const form=request.postData();
     assert.ok(form?.includes('Acceptance Recipient') || form?.includes('Different Recipient'));
     if(persistWrites)methods[0]={...methods[0],recipient:'Acceptance Recipient',
       imageUrl:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9YseMZkAAAAASUVORK5CYII='};
     return send({updated:true});
   }
   return send({error:'missing_fixture'},404);
 });
 await modules.route('**/functions/v1/pdl-guest-api/v1/payment-methods',async route=>
   route.fulfill({status:200,json:{methods}}));
 const routes=[
   ['courts','Court schedule'],['calendar','Weekly operating hours · Court 1'],
   ['bookings','Booking queue'],['pricing','Booking rate'],
   ['payments','Admin-managed QR payment settings'],['customers','Customer directory.'],
   ['settings','Save operational policies'],
 ];
 for(const [route,label] of routes){
   await modules.goto(base+'paseo/admin/'+route);
   await modules.getByText(label,{exact:true}).first().waitFor({timeout:15000});
   assert.equal(new URL(modules.url()).pathname,prefix+'paseo/admin/'+route);
   await modules.reload();
   await modules.getByText(label,{exact:true}).first().waitFor({timeout:15000});
   assert.equal(new URL(modules.url()).pathname,prefix+'paseo/admin/'+route);
 }
 await modules.getByRole('link',{name:'Court settings'}).click();
 await modules.getByText('Court schedule',{exact:true}).waitFor();
 await modules.getByRole('link',{name:'Court calendar'}).click();
 await modules.getByText('Weekly operating hours · Court 1',{exact:true}).waitFor();
 await modules.goBack();
 await modules.getByText('Court schedule',{exact:true}).waitFor();
 await modules.goForward();
 await modules.getByText('Weekly operating hours · Court 1',{exact:true}).waitFor();
 // The reservation card shares these actions between the three management queues.
 await modules.goto(base+'paseo/admin/live-reservations');
 const reservationActions=modules.locator('.staging-reservation-card .booking-actions').first();
 await reservationActions.getByRole('button',{name:'Cancel booking (no automatic refund)'}).waitFor();
 for(const width of [1440,768,390,320]){
  await modules.setViewportSize({width,height:950});
  for(const colorScheme of ['light','dark']){
   await modules.emulateMedia({colorScheme,reducedMotion:'reduce'});
   const controls=await reservationActions.getByRole('button').evaluateAll(buttons=>buttons.map(button=>{
    const bounds=button.getBoundingClientRect();
    const text=document.createRange();
    text.selectNodeContents(button);
    return {
     label:button.textContent.trim(),height:bounds.height,width:bounds.width,
     textContained:[...text.getClientRects()].every(rect=>rect.left>=bounds.left && rect.right<=bounds.right
      && rect.top>=bounds.top && rect.bottom<=bounds.bottom),
    };
   }));
   assert.deepEqual(controls.map(control=>control.label),[
    'Preview payment proof','Mark payment verified','Reject payment proof','Cancel booking (no automatic refund)',
   ]);
   assert.ok(controls.every(control=>control.height>=42 && control.textContained),
    `Reservation controls retain full labels at ${width}px with ${colorScheme} preference`);
   assert.ok(controls.every(control=>Math.abs(control.height-controls[0].height)<1),
    `Reservation peers retain equal heights at ${width}px with ${colorScheme} preference`);
   if(width<=680)assert.ok(controls.every(control=>Math.abs(control.width-controls[0].width)<1));
  }
 }
 await reservationActions.getByRole('button',{name:'Reject payment proof'}).focus();
 await modules.keyboard.press('Tab');
 await reservationActions.getByRole('button',{name:'Cancel booking (no automatic refund)'}).evaluate(button=>{
  if(document.activeElement!==button)throw Error('Cancel remains reachable from the preceding reservation action');
 });
 await modules.setViewportSize({width:900,height:950});
 await modules.emulateMedia({colorScheme:'light',reducedMotion:'no-preference'});
 console.log('PASS reservation action sizes, full labels and keyboard order at desktop, tablet and phone widths');
 // Stateful, isolated HTTP fixtures verify genuine UI save -> GET -> reload flows.
 await modules.goto(base+'paseo/admin/courts');
 await modules.getByRole('heading',{name:'Three-court rate readiness'}).waitFor();
 await modules.locator('.pdl-rate-configured').nth(8).waitFor();
 assert.equal(await modules.locator('.pdl-rate-matrix tbody tr').count(),3);
 assert.equal(await modules.locator('.pdl-rate-configured').count(),9);
 assert.equal(await modules.getByText('₱150.00').count(),3);
 assert.equal(await modules.getByText('₱225.00').count(),3);
 assert.equal(await modules.getByText('₱300.00').count(),3);
 assert.equal(await modules.locator('.pdl-rate-court-enabled').count(),3);
 assert.equal(await modules.locator('.pdl-rate-configured small').count(),9);
 await modules.getByRole('button',{name:'Refresh configuration'}).click();
 await modules.getByRole('heading',{name:'Three-court rate readiness'}).waitFor();
 for(const width of [390,768,1440]){
   await modules.setViewportSize({width,height:950});
   assert.equal(await modules.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,`rate matrix page has no horizontal overflow at ${width}px`);
   assert.ok(await modules.locator('.pdl-rate-matrix-scroll').evaluate(el=>el.scrollWidth>=el.clientWidth),`rate matrix scroll container remains measurable at ${width}px`);
 }
 await modules.setViewportSize({width:900,height:950});
 console.log('PASS nine saved court rates, enabled states, refresh readback and responsive matrix at 390/768/1440px');
 await modules.locator('#pdl-open-minute').fill('540');
 await modules.getByRole('button',{name:'Save court configuration'}).click();
 await modules.getByText('Court settings saved.').waitFor();
 await modules.reload();
 await modules.waitForFunction(() => document.querySelector('#pdl-open-minute')?.value==='540');
 assert.equal(courtState.openMinute,540);
 console.log('PASS court configuration write and persisted fixture readback after refresh');

 await modules.goto(base+'paseo/admin/pricing');
 // The form mounts before the first GET hydrates the controlled rate inputs.
 // Wait for the saved fixture value before editing so that readback cannot overwrite the draft.
 await modules.waitForFunction(() => document.querySelector('#pdl-rate-amount')?.value==='150.00');
 assert.equal(await modules.getByRole('checkbox',{name:'Enable this rate'}).isChecked(),true);
 await modules.locator('#pdl-rate-amount').fill('500');
 await modules.getByRole('button',{name:'Save rate'}).click();
 await modules.getByText('Rate saved and confirmed.').waitFor();
 assert.equal(writeCalls.filter(path=>path.endsWith('/v1/admin/rates/court-1/60')).length,1);
 assert.deepEqual(courtState.rates.find(rate=>rate.durationMinutes===60),{durationMinutes:60,amountMinor:50000,enabled:true});
 await modules.reload();
 await modules.waitForFunction(() => document.querySelector('#pdl-rate-amount')?.value==='500.00');
 assert.equal(await modules.getByRole('checkbox',{name:'Enable this rate'}).isChecked(),true);
 console.log('PASS rate configuration write and persisted fixture readback after refresh');

 await modules.goto(base+'paseo/admin/calendar');
 const courtTabs=modules.getByRole('tablist',{name:'Court schedule tabs'});
 await courtTabs.waitFor();
 await courtTabs.getByRole('tab',{name:'Court 1 schedules, 1 saved'}).waitFor();
 assert.equal(await courtTabs.getByRole('tab').count(),3);
 let weeklyList=modules.getByRole('list',{name:'Saved weekly schedules'});
 await weeklyList.getByText('Sunday').waitFor();
 assert.equal(await weeklyList.getByText('Tuesday').count(),0);
 await courtTabs.getByRole('tab',{name:'Court 2 schedules, 1 saved'}).click();
 weeklyList=modules.getByRole('list',{name:'Saved weekly schedules'});
 await weeklyList.getByText('Tuesday').waitFor();
 assert.equal(await weeklyList.getByText('Sunday').count(),0);
 assert.equal(await weeklyList.getByText('Closed').count(),1);
 await courtTabs.getByRole('tab',{name:'Court 3 schedules, 0 saved'}).click();
 await modules.getByText('No weekly operating schedules have been saved for Court 3.').waitFor();
 assert.equal(await modules.getByRole('combobox',{name:'Maintenance court'}).inputValue(),'court-1');
 for(const width of [390,768,1440]){
   await modules.setViewportSize({width,height:950});
   const columns=await modules.locator('.admin-calendar-court-tabs').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length);
   assert.equal(columns,3,`three court tabs remain visible at ${width}px`);
   assert.equal(await modules.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,`no horizontal overflow at ${width}px`);
 }
 await modules.setViewportSize({width:900,height:950});
 await courtTabs.getByRole('tab',{name:'Court 1 schedules, 1 saved'}).click();
 await modules.getByRole('combobox',{name:'Opening time'}).selectOption('540');
 await modules.getByRole('button',{name:'Save weekday schedule'}).click();
 await modules.getByText('Changes saved.').waitFor();
 await modules.reload();
 await modules.waitForFunction(() => document.querySelector('[aria-label=\"Opening time\"]')?.value==='540');
 const savedWeekdays=modules.getByRole('list',{name:'Saved weekly schedules'});
 await savedWeekdays.getByText('Monday').waitFor();
 await savedWeekdays.getByText('9:00 AM – 10:00 PM').waitFor();
 await modules.locator('[aria-label="Opening time"]').selectOption('600');
 await modules.locator('[aria-label="Closing time"]').selectOption('1260');
 await savedWeekdays.getByRole('button',{name:'Edit Court 1 Monday schedule'}).click();
 await modules.waitForFunction(() => document.querySelector('[aria-label=\"Opening time\"]')?.value==='540' && document.querySelector('[aria-label=\"Closing time\"]')?.value==='1320');
 await modules.locator('[aria-label="Opening time"]').selectOption('570');
 await modules.getByRole('button',{name:'Update weekday schedule'}).click();
 await modules.getByText('Changes saved.').waitFor();
 await modules.reload();
 await modules.waitForFunction(() => document.querySelector('[aria-label=\"Opening time\"]')?.value==='570');
 await modules.getByRole('list',{name:'Saved weekly schedules'}).getByText('9:30 AM – 10:00 PM').waitFor();
 console.log('PASS Edit Schedule restores saved values, updates the existing row, and persists after refresh');
 await modules.getByRole('tablist',{name:'Court schedule tabs'}).getByRole('tab',{name:'Court 2 schedules, 1 saved'}).click();
 const courtTwoList=modules.getByRole('list',{name:'Saved weekly schedules'});
 await courtTwoList.getByRole('button',{name:'Edit Court 2 Tuesday schedule'}).click();
 await modules.waitForFunction(() => document.querySelector('[aria-label=\"Opening time\"]')?.value==='600' && document.querySelector('[aria-label=\"Closing time\"]')?.value==='1200');
 await modules.locator('[aria-label=\"Opening time\"]').selectOption('630');
 await modules.getByRole('checkbox',{name:'Open on this weekday'}).check();
 await modules.getByRole('button',{name:'Update weekday schedule'}).click();
 await modules.getByText('Changes saved.').waitFor();
 await modules.reload();
 const refreshedCourtTabs=modules.getByRole('tablist',{name:'Court schedule tabs'});
 await refreshedCourtTabs.getByRole('tab',{name:'Court 2 schedules, 1 saved'}).click();
 await modules.getByRole('list',{name:'Saved weekly schedules'}).getByText('10:30 AM – 8:00 PM').waitFor();
 await refreshedCourtTabs.getByRole('tab',{name:'Court 1 schedules, 2 saved'}).click();
 await modules.getByRole('list',{name:'Saved weekly schedules'}).getByText('9:30 AM – 10:00 PM').waitFor();
 console.log('PASS independent Court 2 update persists without changing Court 1 schedules');
 await modules.getByRole('button',{name:'Add maintenance block'}).click();
 const savedBlocks=modules.getByRole('list',{name:'Saved maintenance blocks'});
 const removeBlock=savedBlocks.getByRole('button',{name:/Remove Court 1 maintenance on/});
 await removeBlock.waitFor();
 await modules.reload();
 const refreshedBlocks=modules.getByRole('list',{name:'Saved maintenance blocks'});
 const refreshedRemove=refreshedBlocks.getByRole('button',{name:/Remove Court 1 maintenance on/});
 await refreshedRemove.waitFor();
 await refreshedRemove.click();
 await modules.getByText('No maintenance blocks have been saved.').waitFor();
 console.log('PASS saved weekly schedule and all-maintenance readback across save, reload, and removal');

 await modules.goto(base+'paseo/admin/settings');
 await modules.locator('.fe08-settings-form input').first().fill('3');
 await modules.getByRole('button',{name:'Save operational policies'}).click();
 await modules.getByText('Booking policies saved.').waitFor();
 await modules.reload();
 await modules.waitForFunction(() => document.querySelector('.fe08-settings-form input')?.value==='3');
 console.log('PASS operational policy write and persisted fixture readback after refresh');

 await modules.goto(base+'paseo/admin/bookings');
 await modules.getByText('Acceptance Customer',{exact:false}).first().waitFor();
 await modules.getByRole('button',{name:'Mark payment verified'}).click();
 await modules.getByText('Booking: confirmed',{exact:false}).waitFor();
 await modules.reload();
 await modules.getByText('Payment: verified',{exact:false}).waitFor();
 await modules.goto(base+'paseo/admin/customers');
 await modules.getByText('acceptance@example.test',{exact:true}).waitFor();
 console.log('PASS booking payment verification and customer projection persist across modules');

 await modules.goto(base+'paseo/admin/payments');
 // Wait for the initial server readback to hydrate the controlled recipient field
 // before editing; a late initial read must not overwrite the test input.
 await modules.waitForFunction(() => document.querySelector('#admin-qr-recipient-gcash')?.value==='Test Recipient');
 await modules.locator('#admin-qr-recipient-gcash').fill('Acceptance Recipient');
 await modules.locator('#admin-qr-image-gcash').setInputFiles({
   name:'test-qr.png',mimeType:'image/png',
   buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9YseMZkAAAAASUVORK5CYII=','base64'),
 });
 await modules.getByRole('button',{name:'Save GCash QR configuration'}).click();
 await modules.getByText('GCash QR image saved for this payment method.').waitFor();
 await modules.reload();
 await modules.waitForFunction(() => document.querySelector('#admin-qr-recipient-gcash')?.value==='Acceptance Recipient');
 assert.ok(writeCalls.some(path=>path.endsWith('/v1/admin/payment-methods/gcash')));
 console.log('PASS synthetic QR payment configuration upload and readback after refresh');
 // Broken saved URLs must never leak the browser's broken-image icon/alt text.
 await modules.locator('.managed-qr-preview').first().waitFor();
 await modules.getByText('QR image unavailable',{exact:true}).first().waitFor({timeout:15000});
 assert.equal(await modules.locator('.managed-qr-preview img').count(),0);
 assert.equal(await modules.locator('.managed-qr-preview .managed-qr-placeholder').count(),3);
 assert.equal(await modules.locator('.managed-qr-method').count(),3);
 for (const [width, columns] of [[1440,3],[768,2],[390,1]]) {
   await modules.setViewportSize({width,height:950});
   const count=await modules.locator('.managed-qr-grid').evaluate(el =>
     getComputedStyle(el).gridTemplateColumns.split(' ').length);
   assert.equal(count,columns,`QR payment cards at ${width}px`);
   assert.equal(await modules.evaluate(()=>document.documentElement.scrollWidth <= innerWidth + 1),true,
     `No horizontal overflow at ${width}px`);
 }
 await modules.setViewportSize({width:900,height:950});
 console.log('PASS QR payment cards responsive at 390, 768 and 1440 without horizontal overflow');
 await modules.locator('#admin-qr-image-gcash').setInputFiles({
   name:'replacement-qr.png',mimeType:'image/png',
   buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9YseMZkAAAAASUVORK5CYII=','base64'),
 });
 await modules.getByText('New image preview',{exact:true}).first().waitFor();
 await modules.getByText('Preview only — save to update the stored image.').first().waitFor();
 console.log('PASS saved QR broken-image fallback and replacement preview without raw alt text');
 // The deployed metadata may contain an internal HTTP address. Read from the
 // configured public HTTPS API path instead, for all three saved methods.
 for(const item of methods) item.imageUrl=`http://internal.example/pdl-guest-api/v1/payment-methods/${item.method}/image`;
 qrImageAvailable=true;
 await modules.reload();
 for(const method of ['gcash','maya','bpi']){
   const picture=modules.getByRole('img',{name:`${method==='gcash'?'GCash':method==='maya'?'Maya':'BPI'} payment QR code`});
   await picture.waitFor({timeout:15000});
   await modules.waitForFunction(name=>{
     const image=document.querySelector(`img[alt="${name} payment QR code"]`);
     return image instanceof HTMLImageElement && image.naturalWidth>0;
   },method==='gcash'?'GCash':method==='maya'?'Maya':'BPI');
   const resolved=await picture.getAttribute('src');
   assert.ok(resolved.startsWith('https://') && new URL(resolved).pathname.endsWith(`/v1/payment-methods/${method}/image`),resolved);
 }
 console.log('PASS malformed HTTP QR metadata resolves to three loaded canonical HTTPS image endpoints');
 qrImageAvailable=false;



 // An HTTP 200 cannot certify a write if a subsequent GET retains old values.
 persistWrites=false;
 await modules.goto(base+'paseo/admin/courts');
 await modules.waitForFunction(() => document.querySelector('#pdl-open-minute')?.value === '540');
 await modules.locator('#pdl-open-minute').fill('570');
 await modules.getByRole('button',{name:'Save court configuration'}).click();
 await modules.getByText(/Court settings could not be confirmed after saving/).waitFor();
 await modules.goto(base+'paseo/admin/pricing');
 // Initial async reads hydrate the controlled rate input. Wait for the
 // persisted value before editing, or the read may overwrite this test draft.
 await modules.waitForFunction(() => document.querySelector('#pdl-rate-amount')?.value==='500.00');
 assert.equal(await modules.getByRole('checkbox',{name:'Enable this rate'}).isChecked(),true);
 const beforeRejectedRateWrites=writeCalls.length;
 const beforeRateBodies=rateWrites.length;
 await modules.locator('#pdl-rate-amount').fill('550');
 await modules.getByRole('button',{name:'Save rate'}).click();
 await modules.getByText(/Rate changes could not be confirmed after saving/).waitFor();
 assert.equal(writeCalls.length,beforeRejectedRateWrites+1);
 assert.ok(writeCalls.at(-1).endsWith('/v1/admin/rates/court-1/60'));
 assert.deepEqual(rateWrites.slice(beforeRateBodies),[{amountMinor:55000,enabled:true}]);
 assert.deepEqual(courtState.rates.find(rate=>rate.durationMinutes===60),{durationMinutes:60,amountMinor:50000,enabled:true});
 await modules.goto(base+'paseo/admin/settings');
 await modules.locator('.fe08-settings-form input').first().fill('4');
 await modules.getByRole('button',{name:'Save operational policies'}).click();
 await modules.getByText(/Policy changes could not be confirmed after saving/).waitFor();
 await modules.goto(base+'paseo/admin/calendar');
 await modules.waitForFunction(() => document.querySelector('[aria-label=\"Opening time\"]')?.value==='570');
 await modules.getByRole('combobox',{name:'Opening time'}).selectOption('600');
 await modules.getByRole('button',{name:'Save weekday schedule'}).click();
 await modules.getByText(/The schedule change could not be confirmed/).waitFor();
 await modules.getByRole('button',{name:'Add maintenance block'}).click();
 await modules.getByText(/The maintenance period could not be confirmed/).waitFor();
 await modules.goto(base+'paseo/admin/payments');
 // Wait for the initial server readback to hydrate the controlled recipient field
 // before editing; a late initial read must not overwrite the test input.
 await modules.waitForFunction(() => document.querySelector('#admin-qr-recipient-gcash')?.value==='Acceptance Recipient');
 await modules.locator('#admin-qr-recipient-gcash').fill('Different Recipient');
 await modules.locator('#admin-qr-image-gcash').setInputFiles({
   name:'second-qr.png',mimeType:'image/png',
   buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9YseMZkAAAAASUVORK5CYII=','base64'),
 });
 await modules.getByRole('button',{name:'Save GCash QR configuration'}).click();
 await modules.getByText(/GCash QR image save could not be confirmed/).waitFor();
 persistWrites=true;
 console.log('PASS six false-positive write acknowledgements rejected when persisted readback disagrees');

 const beforeReadbackWrites=writeCalls.length;
 await modules.goto(base+'paseo/admin/acceptance');
 await modules.getByText('7 of 7 sections available.').waitFor({timeout:15000});
 await modules.getByRole('button',{name:'Check again'}).click();
 await modules.getByText('7 of 7 sections available.').waitFor({timeout:15000});
 assert.equal(writeCalls.length,beforeReadbackWrites,'readback must not change persisted data');
 await modules.getByRole('link',{name:'Back to overview'}).click();
 await modules.getByRole('link',{name:'Check workspace status'}).waitFor();
 console.log('PASS seven-module same-tab server readback, manual retry and zero write requests');
 assert.deepEqual(moduleErrors,[]);
 console.log('PASS seven admin module routes: direct link, refresh, tab switching, back/forward without runtime errors');
 await modules.close();
 // Session checks must not leave a blank or text-only screen while pending.
 for (const width of [390, 1440]) {
   const pending=await browser.newPage({viewport:{width,height:900}});
   const pendingErrors=[];
   pending.on('pageerror',error=>pendingErrors.push(error.message));
   await pending.addInitScript(()=>sessionStorage.setItem('pdl-booking-admin-access-token','SYNTHETIC_TEST_ONLY'));
   let resolveCheck;
   await pending.route('**/functions/v1/pdl-guest-api/v1/admin/**',async route=>{
     const path=new URL(route.request().url()).pathname;
     if(path.endsWith('/v1/admin/session')) {
       await new Promise(resolve=>{resolveCheck=resolve;});
       return route.fulfill({status:200,json:{authenticated:true}});
     }
     if(path.endsWith('/v1/admin/policies'))return route.fulfill({status:200,json:{
       reservationLeadHours:0,arrivalGraceMinutes:15,publicNotice:'',
     }});
     return route.fulfill({status:404,json:{error:'missing_fixture'}});
   });
   await pending.goto(base+'paseo/admin/settings',{waitUntil:'domcontentloaded'});
   const shell=pending.getByRole('status',{name:'Preparing administrator workspace'});
   await shell.waitFor({timeout:15000});
   assert.equal(await shell.getAttribute('aria-busy'),'true');
   assert.equal(await pending.locator('.pdl-session-hero h1').textContent(),'Operational settings.');
   assert.equal(await pending.locator('.pdl-session-nav-item').count(),9);
   assert.equal(await pending.locator('.pdl-session-card').count(),0);
   assert.equal(await pending.locator('.pdl-session-panel').count(),1);
   assert.equal(await pending.getByText('Checking administrator session…').count(),0);
   assert.equal(await pending.getByRole('button',{name:'Save operational policies'}).count(),0);
   assert.equal(await pending.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
   const topBefore=await pending.locator('.immersive-admin-heading').boundingBox();
   assert.ok(topBefore?.height>120);
   assert.equal(typeof resolveCheck,'function');
   resolveCheck();
   await pending.getByRole('button',{name:'Save operational policies'}).waitFor({timeout:15000});
   assert.equal(await shell.count(),0);
   assert.equal(await pending.getByRole('heading',{name:'Operational settings.'}).count(),1);
   const topAfter=await pending.locator('.immersive-admin-heading').boundingBox();
   assert.ok(Math.abs(topBefore.y-topAfter.y)<16,`admin heading retains top position: before=${topBefore.y}, after=${topAfter.y}`);
   assert.deepEqual(pendingErrors,[]);
   await pending.close();
   console.log(`PASS ${width}px session skeleton preserves admin hero/navigation/forms and transitions after verification`);
 }
 // An unauthenticated request receives the same visual scaffold but never any controls.
 const deniedSkeleton=await browser.newPage({viewport:{width:768,height:900}});
 let finishDenied;
 await deniedSkeleton.route('**/functions/v1/pdl-guest-api/v1/admin/session',async route=>{
   await new Promise(resolve=>{finishDenied=resolve;});
   await route.fulfill({status:401,json:{error:'missing_session'}});
 });
 await deniedSkeleton.goto(base+'paseo/admin/payments',{waitUntil:'domcontentloaded'});
 await deniedSkeleton.getByRole('status',{name:'Preparing administrator workspace'}).waitFor();
 assert.equal(await deniedSkeleton.locator('.pdl-session-payment-card').count(),3);
 assert.equal(await deniedSkeleton.getByRole('button',{name:'Save GCash QR configuration'}).count(),0);
 assert.equal(await deniedSkeleton.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
 assert.equal(typeof finishDenied,'function');
 finishDenied();
 await deniedSkeleton.getByRole('heading',{name:/Administrator sign-in/i}).waitFor();
 assert.equal(await deniedSkeleton.locator('.pdl-session-skeleton').count(),0);
 console.log('PASS 768px payment skeleton shows three cards, denied session keeps existing sign-in behavior');
 await deniedSkeleton.close();
 // A gateway outage is not evidence that a signed administrator lost access.
 const recovery=await browser.newPage();
 const recoveryErrors=[];
 recovery.on('pageerror',error=>recoveryErrors.push(error.message));
 await recovery.addInitScript(()=>sessionStorage.setItem('pdl-booking-admin-access-token','SYNTHETIC_TEST_ONLY'));
 let sessionChecks=0;
 await recovery.route('**/functions/v1/pdl-guest-api/v1/admin/**',async route=>{
   const path=new URL(route.request().url()).pathname;
   if(path.endsWith('/v1/admin/session')){
     sessionChecks++;
     return route.fulfill({status:sessionChecks===1?503:200,json:sessionChecks===1?
       {error:'synthetic_service_unavailable'}:{authenticated:true}});
   }
   if(path.endsWith('/v1/admin/policies'))return route.fulfill({status:200,json:{
     reservationLeadHours:0,arrivalGraceMinutes:15,publicNotice:'',
   }});
   return route.fulfill({status:404,json:{error:'missing_fixture'}});
 });
 await recovery.goto(base+'paseo/admin/settings');
 await recovery.getByRole('button',{name:'Retry session check'}).waitFor({timeout:15000});
 assert.equal(new URL(recovery.url()).pathname,prefix+'paseo/admin/settings');
 await recovery.getByRole('button',{name:'Retry session check'}).click();
 await recovery.getByRole('button',{name:'Save operational policies'}).waitFor({timeout:15000});
 assert.equal(sessionChecks,2);
 assert.deepEqual(recoveryErrors,[]);
 console.log('PASS transient administrator session outage preserves route and recovers on retry');
 await recovery.close();
 const crm=await browser.newPage();
 await crm.goto(base+'#/paseo');
 await crm.locator('.aps-auth-v2').waitFor({timeout:16000});
 assert.equal(await crm.getByRole('heading',{name:'Paseo de Lomboy'}).count(),0);
 console.log('PASS unsigned CRM hash route remains on CRM login');
 await crm.close();
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve))}
