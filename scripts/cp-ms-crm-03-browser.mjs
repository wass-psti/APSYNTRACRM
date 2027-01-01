// Repository-hosted static asset + Chromium fixture; no real credentials or production traffic.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,extname,sep} from 'node:path';
import {chromium} from 'playwright';
import {fixture,workspaceId,userId,boardId,id} from './fixtures/cp-ms-crm-03-fixture.mjs';
import {procurementFixture} from './fixtures/cp-ms-crm-05d-procurement-fixture.mjs';
const cwd=process.cwd();
const html='<!doctype html><html lang="en" data-aps-monday-theme="light"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/frontend/apsyntra-styles.bundle.css"></head><body><div id="app"><div class="shell"><aside class="aps-sidebar"><nav><a href="#/overview">Overview</a></nav></aside><main class="main aps-board-shell"><header class="topbar"><div class="breadcrumb"><strong>Material Request Hub</strong></div></header><div class="main-content"></div></main></div></div></body></html>';
const mime={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.html':'text/html','.webp':'image/webp','.svg':'image/svg+xml'};
const server=createServer(async(req,res)=>{
 try{
  const path=decodeURIComponent(new URL(req.url,'http://fixture.invalid').pathname);
  if(path==='/'){res.writeHead(200,{'content-type':'text/html','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; style-src-attr 'none'; img-src 'self' data:; connect-src 'self'; object-src 'none'"});res.end(html);return;}
  const file=resolve(cwd,'.'+path);
  if(!file.startsWith(cwd+sep)||!mime[extname(file)])throw Error('invalid path');
  res.writeHead(200,{'content-type':mime[extname(file)]});res.end(await readFile(file));
 }catch{if(!res.headersSent)res.writeHead(404);res.end();}
});
let browser;
const results=[];
const visualDir=process.env.MS_VISUAL_DIR;
if(visualDir)await mkdir(visualDir,{recursive:true});
const check=(condition,name)=>{assert.ok(condition,name);results.push(name);console.log('PASS '+name);};
function buttonTextContrast(button){
 const style=getComputedStyle(button);
 const luminance=color=>color.match(/\d+(?:\.\d+)?/g).slice(0,3).map(x=>Number(x)/255)
  .map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4)
  .reduce((total,x,i)=>total+x*[.2126,.7152,.0722][i],0);
 const fg=luminance(style.color),bg=luminance(style.backgroundColor);
 return (Math.max(fg,bg)+.05)/(Math.min(fg,bg)+.05);
}

try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 const errors=[],foreign=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!r.url().startsWith(origin+'/')&&!r.url().startsWith('data:'))foreign.push(r.url());});
 await page.goto(origin+'/#/boards/'+boardId+'/sourcing');
 await page.evaluate(async({detail,workspaceId,userId,boardId,procurement,clientId})=>{
  const native=await import('/frontend/apps/MaterialSourcing/native-screen.js');
  const pricing=await import('/frontend/apps/MaterialSourcing/pricing-projection.js');
  const lifecycle=await import('/frontend/apps/MaterialSourcing/lifecycle.js');
  const bulkImport=await import('/frontend/apps/MaterialSourcing/bulk-import-ui.js');
  const batch=await import('/frontend/apps/MaterialSourcing/batch-operations-ui.js');
  const references=await import('/frontend/apps/MaterialSourcing/procurement-reference-ui.js');
  const workflow=await import('/frontend/apps/MaterialSourcing/procurement-workflow-ui.js');
  const {workflowFixture}=await import('/scripts/fixtures/cp-ms-crm-05d-workflow-fixture.mjs');
  const procurementState=workflowFixture(clientId,workspaceId);
  const {calculatePricingPreview}=await import('/frontend/apps/MaterialSourcing/pricing-panel.js');
  const quotePricingReceipts=[];
  let quotePricingWrites=0,quotePricingBusy=false,quotePricingFinished=false;
  const fxPair={boardId:'3419881a-a980-4df4-89de-28a467955148',workspaceId,provider:'CRM FOREX board',
   usd:{itemId:'72b2262e-15a3-4e40-996a-d3be9fc56c8c',date:'2026-10-19',rate:'64.25000000'},
   eur:{itemId:'331dd991-2a85-4ad1-a7c9-499cf6b21ebd',date:'2026-11-29',rate:'71.49000000'}};
  const quotePricing={source:()=>'Import',canApply:()=>!quotePricingBusy,begin:()=>{if(quotePricingBusy)return false;quotePricingBusy=true;return true;},
   finish:async({confirmed})=>{quotePricingBusy=false;quotePricingFinished=confirmed;return confirmed;}};
  function reviewedFixture(args){
   const row=procurementState.read({p_item:args.p_item,p_rfq:args.p_rfq,p_limit:1,p_offset:0}).rows[0];
   if(row?.revision!==args.p_revision||!row.snapshot.selection)throw Error('synthetic stale selection');
   const selected=row.snapshot.selection,quote=row.snapshot.quotes.find(q=>q.id===selected.quote_id&&q.revision===selected.quote_revision);
   if(quote.quantity!=='5'||quote.shipping_total!=='10'||quote.currency!=='PHP'||quote.shipping_currency!=='PHP')throw Error('Unexpected fixture terms');
   const draft={quantity:quote.quantity,source:args.p_source,buyingPrice:quote.unit_price,currency:quote.currency,shipping:'2',shipCurrency:quote.shipping_currency};
   return {workspaceId,itemId:args.p_item,rfqId:row.rfq_id,rfqRevision:row.revision,quoteId:quote.id,quoteRevision:quote.revision,quote,draft,forex:fxPair,
    state:{workspaceId,itemId:args.p_item,fxSnapshotId:null,public:{quantity:{valueJson:'5'}},private:{}},
    calculation:calculatePricingPreview({...draft,usd:fxPair.usd.rate,eur:fxPair.eur.rate}),
    freight:{quotedTotal:'10',currency:'PHP',perUnit:'2',quotedPhp:'10.00',allocatedPhp:'10.00',differencePhp:'0.00'}};
  }
  const host=document.querySelector('.main-content');
  const initial=document.querySelectorAll('link[rel="stylesheet"]').length;
  const styles=native.ensureNativeMaterialSourcingStyles(document);
  if(initial!==1||styles!==native.ensureNativeMaterialSourcingStyles(document))throw Error('Native style delivery is not isolated');
  if(!styles.sheet)await new Promise((resolve,reject)=>{styles.addEventListener('load',resolve,{once:true});styles.addEventListener('error',reject,{once:true});});
  let active=true,deny=false,delay=null,reads=0,empty=false,filters={},projectionReads=0,projectionDenied=false,lifecycleWrites=0;
  const auth={isSignedIn:true,userId,getVerifiedUser:async()=>({id:auth.userId}),authorized:async path=>procurementState.clientLookup(path)};
  const api={context:async()=>({user_id:userId,workspace_id:workspaceId,profile:{status:'active'}}),
   board:async(id)=>structuredClone(id===procurement.board.id?procurement:detail),invalidateBoardCache:()=>{},allowed:async()=>!deny,rpc:async(name,args)=>{
    if(name==='mrh_procurement_read')return procurementState.read(args);
    if(name==='mrh_procurement_apply')return procurementState.apply(args);
    if(name==='mrh_read_forex_board_rates')return structuredClone(fxPair);
    if(name==='mrh_review_selected_quote_pricing')return reviewedFixture(args);
    if(name==='mrh_save_selected_quote_pricing'){
     quotePricingWrites++;const review=args.p_review;
     const receipt={operationId:args.p_operation,review,recordedAt:'2026-11-29T00:00:00Z',
      pricing:{workspaceId,itemId:args.p_item,pricingVersionId:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa71',fxSnapshotId:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa72',
       formulaVersion:'mrh-pricing-v1',calculation:review.calculation,pricingInputs:{...review.draft,usd:fxPair.usd.rate,eur:fxPair.eur.rate}}};
     quotePricingReceipts.push(structuredClone(receipt));return receipt;
    }
    if(name==='mrh_read_quote_pricing_links')return {workspaceId,itemId:args.p_item,rows:quotePricingReceipts.filter(r=>!args.p_operation||r.operationId===args.p_operation)};
    if(name==='material_request_hub_bootstrap')return {workspaceId,role:'ADMIN'};
    if(name==='wm_set_board_item_archived'){
     const row=detail.items.find(i=>i.id===args.p_item_id);if(!row)throw Error('wrong lifecycle target');
     lifecycleWrites++;row.archived_at=args.p_archived?'2026-11-28T12:00:00Z':null;return null;
    }
    if(name==='mrh_pricing_board_projection'&&args.p_board_id===boardId){
     projectionReads++;
     if(projectionDenied)throw Error('synthetic projection unavailable');
     return {boardId,workspaceId,coverage:{total:3,current:1,missing:1,stale:1,partial:0,incomplete:0,unavailable:0},
      totals:{buying:'25.00',shipping:'5.00',landed:'30.00',sellingVatIn:'56.78'},
      rows:[{itemId:detail.items[0].id,state:'stale',pricingVersionId:'older',costs:null},
       {itemId:detail.items[1].id,state:'current',pricingVersionId:'version',fxSnapshotId:'snapshot',formulaVersion:'mrh-pricing-v1',
        costs:{php:'10.00',shipPhp:'2.00',landed:'12.00',totalLanded:'30.00',selling:'20.28',vatIn:'56.78'}},
       {itemId:detail.items[2].id,state:'missing',costs:null}],
      latestFx:{snapshotId:'snapshot',provider:'Synthetic provider',provenance:'provider_reported',observationRef:'synthetic-observation',
       observedAt:'2026-11-26T00:00:00Z',retrievedAt:'2026-11-27T00:00:00Z',usd:'64.45000000',eur:'71.00000000'}};
    }
    if(name!=='mrh_sourcing_board_viewer_read'||args.p_board_id!==boardId)throw Error('wrong signed read');
    reads++;if(delay)await delay.promise;
    if(empty)return {};
    return {'Buying Price':{value:123.45,revision:1},'Currency':{value:'USD',revision:1},'Vendor Details':{value:'<synthetic vendor>',revision:1},'Selling Price (VAT-EX)':{value:190,revision:2}};
   }};
  const render=(nextFilters=filters,options={})=>{
   filters=nextFilters;
   const previous=host.querySelector('.ms-native-sourcing');
   const previousView=previous?.classList.contains('ms-native-sourcing--add')?'add':'list';
   const overviewOpen=previousView===(options.view||'list')&&previous?.querySelector('.ms-native-metrics-panel')?.open===true;
   host.innerHTML=native.renderNativeMaterialSourcing(detail,filters,new Date('2026-11-27T12:00:00Z'),{workspaceId,canCreate:true,overviewOpen,...options});
  };
  host.addEventListener('click',e=>{
   const button=e.target.closest('button[data-action]');if(!button)return;
   if(button.dataset.action==='mrh-native-source'){
    render({...filters,source:filters.source===button.dataset.source?'all':button.dataset.source});
   }
   if(button.dataset.action==='mrh-native-sort')native.sortNativeMaterials(button);
   if(button.dataset.action==='mrh-native-import')void bulkImport.openMaterialImport({api,auth,workspaceId,isCurrent:()=>active,onComplete:async()=>render()});
   if(button.dataset.action==='mrh-native-procurement')void workflow.openProcurementWorkflow(button,{api,auth,workspaceId,canEdit:true,quotePricing,isCurrent:()=>active&&button.isConnected&&auth.isSignedIn&&auth.userId===userId});
   if(button.dataset.action==='mrh-native-procurement-references')void references.toggleProcurementReferences(button,{api,auth,workspaceId,isCurrent:()=>active&&auth.isSignedIn&&auth.userId===userId});
   if(button.dataset.action==='mrh-native-batch')void batch.openMaterialBatch({api,auth,workspaceId,isCurrent:()=>active,onComplete:async()=>render()});
   if(['mrh-native-archive','mrh-native-restore'].includes(button.dataset.action)){
    button.disabled=true;
    void lifecycle.setMaterialArchived({api,auth,workspaceId,itemId:button.dataset.id,archived:button.dataset.action==='mrh-native-archive',isCurrent:()=>active})
     .then(()=>{if(active)render();}).catch(error=>{window.msLifecycleError=error.message;});
   }
   if(button.dataset.action==='mrh-native-pricing')void pricing.loadBoardPricing(button,{api,boardId,workspaceId,isCurrent:()=>active&&auth.isSignedIn&&auth.userId===userId});
   if(button.dataset.action==='mrh-native-commercial')void native.loadNativeCommercialRow(button,{api,auth,workspaceId,boardId,isCurrent:()=>active&&auth.isSignedIn&&auth.userId===userId});
   if(button.dataset.action==='mrh-add-view')render({}, {view:'add'});
   if(button.dataset.action==='mrh-show-items')render();
  });
  host.addEventListener('change',e=>{if(e.target.id==='mrh-tracker-source')render({...filters,source:e.target.value});});
  window.msFixture={render,quotePricingCounts:()=>({writes:quotePricingWrites,finished:quotePricingFinished}),procurementCalls:procurementState.calls,loseProcurementReceipt:procurementState.loseNext,lifecycleWrites:()=>lifecycleWrites,projectionReads:()=>projectionReads,denyProjection:()=>{projectionDenied=true;},empty:()=>{empty=true;},deny:()=>{deny=true;},allow:()=>{deny=false;},reads:()=>reads,
   delay:()=>{let resolve;const promise=new Promise(r=>resolve=r);delay={promise,resolve};},release:()=>{delay.resolve();delay=null;},
   leave:()=>{active=false;host.innerHTML='<h1>Overview</h1>';},return:()=>{active=true;render();}};
  render();
 },{detail:fixture(),workspaceId,userId,boardId,procurement:procurementFixture(),clientId:id(800)});
 const rows=page.locator('tr[data-ms-item]');
 check(await page.locator('link[rel="stylesheet"]').count()===2,'single startup bundle plus one route-scoped stylesheet');
 check(await rows.count()===3,'native projection displays all three synthetic UUID records');
 check(await page.locator('thead th[data-ms-col]').count()===24,'24 reference columns');
 check(await page.locator('.ms-native-list-panel').count()===1,'redesigned All items workspace is mounted');
 const firstOverview=page.locator('.ms-native-metrics-panel').first();
 const registerTop=()=>page.locator('.ms-native-list-toolbar').evaluate(el=>el.getBoundingClientRect().top+scrollY);
 check(await firstOverview.locator('.ms-native-metrics').first().isHidden(),'initial register de-emphasizes expanded metrics');
 const startingTop=await registerTop();
 if(visualDir)await page.screenshot({path:resolve(visualDir,'02a-register-first-desktop.png'),fullPage:true});
 await firstOverview.locator('summary').focus();
 await page.keyboard.press('Space');
 check(await firstOverview.locator('.ms-native-metrics').first().isVisible(),'keyboard expands the sourcing overview');
 check((await registerTop())-startingTop>=140,'collapsed overview saves at least 140px above the register');
 await page.keyboard.press('Space');
 check(await firstOverview.locator('.ms-native-metrics').first().isHidden(),'keyboard collapses the overview without navigating');
 await firstOverview.locator('summary').click();

 check(await page.locator('.ms-native-list-toolbar').count()===1,'redesigned toolbar retains the existing search and filter controls');
 const desktopLayout=await page.evaluate(()=>{
  const region=document.querySelector('.ms-native-table-scroll'),table=region?.querySelector('table');
  const first=table?.querySelector('thead th[data-ms-col="name"]'),second=table?.querySelector('thead th[data-ms-col="created"]');
  if(!region||!table||!first||!second)return null;
  region.scrollLeft=600;
  const rr=region.getBoundingClientRect(),a=first.getBoundingClientRect(),b=second.getBoundingClientRect();
  return {scrollable:region.scrollWidth>region.clientWidth,firstSticky:getComputedStyle(first).position==='sticky',
   secondSticky:getComputedStyle(second).position==='sticky',firstAligned:Math.abs(a.left-rr.left)<2,secondAligned:Math.abs(b.left-a.right)<3};
 });
 check(!!desktopLayout&&desktopLayout.scrollable&&desktopLayout.firstSticky&&desktopLayout.secondSticky&&desktopLayout.firstAligned&&desktopLayout.secondAligned,
  'desktop table keeps Part number and Created columns sticky during horizontal scroll');
 await page.setViewportSize({width:390,height:844});
 const mobileMode=page.getByRole('checkbox',{name:'Show all columns'});
 const compactMobile=await page.evaluate(()=>{
  const region=document.querySelector('.ms-native-table-scroll');
  const visible=[...region.querySelectorAll('thead th[data-ms-col]')].filter(th=>th.getClientRects().length).map(th=>th.dataset.msCol);
  return {visible,contained:region.clientWidth>0&&region.scrollWidth<=region.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1};
 });
 check(compactMobile.contained&&compactMobile.visible.join(',')==='name,source,quantity',
  'default mobile register contains the three priority columns without horizontal overflow');
 await mobileMode.check();
 const mobileLayout=await page.evaluate(()=>{
  const root=document.querySelector('.ms-native-sourcing'),region=root?.querySelector('.ms-native-table-scroll'),table=region?.querySelector('table');
  const first=table?.querySelector('thead th[data-ms-col="name"]'),second=table?.querySelector('thead th[data-ms-col="created"]');
  return {rootFits:!!root&&root.getBoundingClientRect().width<=innerWidth+1,
   scrollable:!!region&&region.clientWidth>0&&region.scrollWidth>region.clientWidth,
   firstSticky:!!first&&getComputedStyle(first).position==='sticky',
   secondUnpinned:!!second&&getComputedStyle(second).left==='auto'};
 });
 check(mobileLayout.rootFits&&mobileLayout.scrollable&&mobileLayout.firstSticky&&mobileLayout.secondUnpinned,
  'mobile full-table mode remains contained with a scrollable table and only the material name pinned');
 await mobileMode.uncheck();
 await page.setViewportSize({width:1440,height:900});

 check(await page.evaluate(()=>window.msFixture.reads())===0,'no commercial calls on initial render');
 const referencesButton=page.getByRole('button',{name:'Supplier & PO references',exact:true});
 const referencesPanel=page.getByRole('region',{name:'Procurement references',exact:true});
 await referencesButton.click();
 await referencesPanel.getByText('3 active source records · 1 distinct normalized supplier names · 1 records without supplier names.',{exact:true}).waitFor();
 check(await referencesPanel.getByText('PO-TEST-001',{exact:true}).count()===1,'existing procurement reference is displayed');
 check(await referencesPanel.getByText('PO-ARCHIVED',{exact:true}).count()===0,'archived procurement source excluded');
 check(await referencesPanel.getByText('<unverified legacy reference>',{exact:true}).count()===1,'legacy reference remains literal text, not an asserted link');
 await referencesPanel.getByLabel('Search procurement references').fill('CLIENT-123');
 check(await referencesPanel.locator('tbody tr').count()===1,'procurement reference search filters client PO');
 await referencesPanel.getByLabel('Search procurement references').fill('');
 await referencesPanel.getByLabel('Supplier',{exact:true}).selectOption('Synthetic Supplier');
 check(await referencesPanel.locator('tbody tr').count()===2,'historical supplier name filter groups exact normalized names');
 await referencesButton.click();
 check(await referencesPanel.count()===0,'closing reference panel clears route-owned records');
 await page.evaluate(()=>window.msFixture.deny());
 await referencesButton.click();
 await referencesPanel.getByText('Sourcing board permission denied.',{exact:true}).waitFor();
 check(await referencesPanel.locator('tbody tr').count()===0,'existing board denial prevents reference disclosure');
 await referencesButton.click();
 await page.evaluate(()=>window.msFixture.allow());
 const workflowButton=page.getByRole('button',{name:'Open procurement for SYNTHETIC-A',exact:true});
 const workflowPanel=page.getByRole('region',{name:'RFQ and procurement workflow',exact:true});
 const button=name=>workflowPanel.getByRole('button',{name,exact:true});
 const label=name=>workflowPanel.getByLabel(name,{exact:true});
 const saved=revision=>workflowPanel.getByText('Verified revision '+revision+'.',{exact:true}).waitFor();
 await workflowButton.click();
 await workflowPanel.getByText('Signed procurement workflow ready.',{exact:true}).waitFor();
 await button('Create RFQ').click();
 await label('RFQ reference').fill('RFQ-QA');
 await label('Issued on').fill('2026-11-28');
 await label('Due on').fill('2026-12-31');
 await page.evaluate(()=>window.msFixture.loseProcurementReceipt());
 await button('Save reviewed rfq').click();
 await button('Retry same operation').click();
 await saved(1);
 const initialCalls=await page.evaluate(()=>window.msFixture.procurementCalls());
 check(initialCalls.length===2&&initialCalls[0].p_operation===initialCalls[1].p_operation,'lost procurement receipt retries identical operation identity');
 const addQuote=async(reference,price)=>{
  await button('Add received quotation').click();
  await label('Supplier name').fill('Synthetic Supplier');
  await label('Quotation reference').fill(reference);
  await label('Issued on').fill('2026-11-28');
  await label('Valid until').fill('2026-12-31');
  await label('Quantity').fill('5');
  await label('Unit price').fill(price);
  await label('Shipping total').fill('10');
  await label('Tax basis').selectOption('tax_exclusive');
  await button('Save reviewed received quotation').click();
 };
 await addQuote('QUOTE-A','100');await saved(2);
 await addQuote('QUOTE-B','90');await saved(3);
 await label('Compare on date').fill('2026-11-28');
 check(await workflowPanel.getByText('460.00000000',{exact:true}).count()===1&&await workflowPanel.getByText('510.00000000',{exact:true}).count()===1,'native same-basis quotation comparison displays exact quoted totals');
 const quoteB=workflowPanel.getByRole('row').filter({hasText:'QUOTE-B'});
 await quoteB.getByRole('button',{name:'Amend',exact:true}).click();
 await label('Unit price').fill('95');
 await button('Save reviewed quotation amendment').click();await saved(4);
 await quoteB.getByRole('button',{name:'Select',exact:true}).click();
 await label('Selection reason').fill('Controlled QA selection');
 await button('Save reviewed quotation selection').click();await saved(5);
 check(await workflowPanel.getByText('Selected quotation: Synthetic Supplier — QUOTE-B (rev 2) · Reason: Controlled QA selection',{exact:true}).count()===1,'selection retains amended quotation revision');
 // Saving a quotation rebuilds the comparison control with today's date.
 // Check the synthetic quotes at their explicit, historically valid fixture date.
 await label('Compare on date').fill('2026-11-28');
 await button('Compare in PHP').click();
 await workflowPanel.getByText('Latest FOREX board:',{exact:false}).waitFor();
 check(await workflowPanel.getByText('485.00',{exact:true}).count()===1,'PHP quotation total includes freight once');
 await button('Apply selected quotation to pricing').click();
 await button('Review quotation pricing').click();
 await workflowPanel.getByText('Freight rounding difference (PHP)',{exact:true}).waitFor();
 check((await page.evaluate(()=>window.msFixture.quotePricingCounts())).writes===0,'review does not write pricing');
 check(await workflowPanel.getByText('2 PHP',{exact:true}).count()===1,'total shipping allocated once per unit');
 await button('Save reviewed quotation pricing').click();
 await workflowPanel.getByText('Quotation pricing saved and verified.',{exact:false}).waitFor();
 check((await page.evaluate(()=>window.msFixture.quotePricingCounts())).writes===1,'explicit quotation pricing saved exactly once');
 await button('Quotation pricing history').click();
 await workflowPanel.getByRole('heading',{name:'Quotation pricing history',exact:true}).waitFor();
 await workflowPanel.locator('details > summary').filter({hasText:'Synthetic Supplier · QUOTE-B · quotation revision 2'}).waitFor();
 check(await workflowPanel.locator('details > summary').filter({hasText:'Synthetic Supplier · QUOTE-B · quotation revision 2'}).count()===1,'linked pricing history retains quote revision');
 console.log('CP_MS_CRM_07_QUOTE_PRICING_BROWSER_PASS');
 await button('Link verified PO references').click();
 await button('Load matching supplier PO records').click();
 await workflowPanel.getByText('2 matching signed supplier PO records.',{exact:true}).waitFor();
 await label('Supplier PO source').selectOption(id(650));
 await label('Client PO number or UUID (optional lookup)').fill('CLIENT-QA');
 await button('Find client PO').click();
 await workflowPanel.getByText('1 matching signed client PO records.',{exact:true}).waitFor();
 await button('Save reviewed verified po references').click();await saved(6);
 check(await workflowPanel.getByText('RFQ-QA · po_linked · revision 6',{exact:true}).count()===1,'verified supplier and client PO linkage readback');
 check((await page.evaluate(()=>window.msFixture.procurementCalls())).at(-1).p_payload.client_po_kind==='legacy','historical client PO retains exact legacy kind');
 await button('View RFQ history').click();
 await workflowPanel.getByText('Immutable RFQ history',{exact:true}).waitFor();
 check(await workflowPanel.locator('details').count()===6,'immutable history includes six accepted revisions');
 await button('Close procurement').click();await workflowButton.click();
 await button('Open RFQ-QA').click();
 check(await workflowPanel.getByText('RFQ-QA · po_linked · revision 6',{exact:true}).count()===1,'RFQ reopens from signed persistence');
 await button('Reopen RFQ').click();await button('Save reviewed rfq reopening').click();await saved(7);
 await button('Cancel RFQ').click();await button('Save reviewed rfq cancellation').click();await saved(8);
 check(await workflowPanel.getByText('RFQ-QA · cancelled · revision 8',{exact:true}).count()===1,'reopen and cancel preserve immutable history');
 await button('Close procurement').click();
 await page.evaluate(()=>window.msFixture.deny());await workflowButton.click();
 await workflowPanel.getByText('Sourcing board permission denied.',{exact:true}).waitFor();
 check(await workflowPanel.locator('tbody tr').count()===0,'signed procurement denial exposes no RFQ records');
 await button('Close procurement').click();await page.evaluate(()=>window.msFixture.allow());
 const projectionButton=page.getByRole('button',{name:'Refresh pricing'});
 await projectionButton.click();
 await page.getByText('Authoritative pricing loaded.',{exact:false}).waitFor();
 check(await page.evaluate(()=>window.msFixture.projectionReads())===1,'one board-wide pricing call');
 check(await page.locator('[data-ms-financial-value="landed"]').textContent()==='₱30.00','authoritative total landed displayed');
 check(await page.locator('[data-ms-financial-value="buying"]').textContent()==='₱25.00','exact buying total displayed');
 check(await page.locator('[data-ms-fx-summary]').textContent().then(v=>v.includes('synthetic-observation')),'provider provenance displayed');
 const pricedRow=rows.filter({hasText:'SYNTHETIC-A'});
 check(await pricedRow.locator('[data-ms-derived="totalLanded"]').textContent()==='₱30.00','authoritative derived cell displayed');
 check(await pricedRow.locator('[data-ms-derived="selling"]').textContent()==='₱20.28','calculated selling separate from legacy');
 check(await rows.filter({hasText:'SYNTHETIC-B'}).locator('[data-ms-pricing-state]').textContent()==='Stale pricing — save again','stale row classified');
 check(await rows.filter({hasText:'SYNTHETIC-C'}).locator('[data-ms-pricing-state]').textContent()==='No saved pricing','unpriced row classified');
 await page.evaluate(()=>window.msFixture.denyProjection());
 await projectionButton.click();
 await page.getByText('Authoritative pricing unavailable.',{exact:false}).waitFor();
 check(await page.locator('[data-ms-financial-value="landed"]').textContent()==='—','failed projection clears previous totals');
 check(await pricedRow.locator('[data-ms-derived="totalLanded"]').textContent()==='—','failed projection clears previous row values');
 const softLines=await page.locator('.ms-native-table tbody tr[data-ms-item]').first().locator('td').first().evaluate(cell=>{
  const style=getComputedStyle(cell),next=cell.parentElement.nextElementSibling?.querySelector('td');
  return {vertical:style.borderRightWidth,horizontal:style.borderBottomWidth,
   firstBackground:style.backgroundColor,nextBackground:next?getComputedStyle(next).backgroundColor:null};
 });
 check(softLines.vertical==='0px'&&softLines.horizontal==='1px'&&softLines.nextBackground===softLines.firstBackground,
  'material register uses soft horizontal row dividers without vertical gridlines or zebra striping');
  if(visualDir)await page.screenshot({path:resolve(visualDir,'native-desktop-light.png'),fullPage:true});
 await page.locator('[data-action="mrh-native-source"][data-source="Local"]').click();
 check(await rows.count()===1&&(await rows.first().innerText()).includes('SYNTHETIC-B'),'reference Local card filters the list');
 check(await firstOverview.locator('.ms-native-metrics').first().isVisible(),'overview stays expanded after filtering');
 await page.locator('[data-action="mrh-native-source"][data-source="Local"]').click();
 check(await rows.count()===3,'same card clears source filter');
 await page.locator('#mrh-tracker-source').selectOption('Unknown');
 check(await rows.count()===1&&(await rows.first().innerText()).includes('SYNTHETIC-C'),'unspecified filter matches loaded record');
 await page.locator('#mrh-tracker-source').selectOption('all');
 await page.getByRole('button',{name:'Sort by Part number',exact:true}).click();
 check((await rows.first().innerText()).includes('SYNTHETIC-A'),'public sorting works');
 const first=rows.first(),load=first.getByRole('button',{name:/Load commercial values/});
 await load.click();await first.getByText('Stored values loaded').waitFor();
 check(await first.locator('[data-ms-commercial="buyingPrice"]').textContent()==='123.45','existing signed reader populates selected row');
 check(await first.locator('[data-ms-commercial="vendor"]').textContent()==='<synthetic vendor>','commercial text is inert');
 check(await rows.nth(1).locator('[data-ms-commercial="buyingPrice"]').textContent()==='—','other row remains unloaded');
 check(await first.locator('[data-ms-col="totalLanded"]').textContent()==='—','derived values never fabricated');
 await page.evaluate(()=>window.msFixture.deny());await load.click();await first.getByText('Commercial values unavailable. Retry.').waitFor();
 check(await first.locator('[data-ms-commercial="buyingPrice"]').textContent()==='—','failed reload clears previously displayed value');
 await page.evaluate(()=>{window.msFixture.allow();window.msFixture.delay();});
 await load.click();await page.waitForFunction(()=>window.msFixture.reads()===2);
 await page.evaluate(()=>{window.msFixture.leave();window.msFixture.release();});
 await page.getByRole('heading',{name:'Overview'}).waitFor();
 check(await page.locator('.ms-native-sourcing').count()===0,'navigation discards delayed read and row');
 await page.evaluate(()=>window.msFixture.return());
 check(await rows.first().locator('[data-ms-commercial="buyingPrice"]').textContent()==='—','return does not cache commercial data');
 await page.evaluate(()=>window.msFixture.empty());
 await rows.first().getByRole('button',{name:/Load commercial values/}).click();
 await rows.first().getByText('Signed read verified; no stored commercial values.').waitFor();
 check(await rows.first().locator('[data-ms-commercial="buyingPrice"]').textContent()==='—','successful empty signed response is not an unavailable read');
 await page.getByRole('button',{name:/Add Material/}).click();
 check(await page.locator('#mrh-add-material-form').isVisible(),'existing add form reachable');
 check(!await page.locator('.ms-native-metrics').isVisible(),'Add Material puts the form before optional metrics');
 await page.locator('.ms-native-metrics-panel summary').click();
 check(await page.locator('.ms-native-metrics').isVisible(),'reference dashboard remains accessible in Add Material');
 await page.locator('.ms-native-metrics-panel summary').click();
 check(await page.locator('.ms-native-header [data-action="refresh-board"]').count()===0,'Add Material does not expose a refresh action that could discard an unsaved form');
 if(visualDir)await page.screenshot({path:resolve(visualDir,'native-add-light.png'),fullPage:true});
 await page.getByRole('button',{name:/All items/i}).click();
 check(await rows.count()===3,'existing return to list');
 await page.getByRole('button',{name:'Archive material SYNTHETIC-B'}).click();
 await page.getByText('Archived materials (1)',{exact:true}).waitFor();
 check(await rows.count()===2,'archive removes only the selected material from active projection');
 await page.getByText('Archived materials (1)',{exact:true}).click();
 await page.getByRole('button',{name:'Restore material SYNTHETIC-B'}).click();
 await page.getByText('Archived materials (0)',{exact:true}).waitFor();
 check(await rows.count()===3,'restore returns original material to active list');
 check(await page.evaluate(()=>window.msFixture.lifecycleWrites())===2,'one lifecycle RPC per operation');
 check(await page.evaluate(()=>!window.msLifecycleError),'lifecycle readbacks succeed');
 await page.getByRole('button',{name:'Bulk Import',exact:true}).click();
 const importDialog=page.getByRole('dialog',{name:'Bulk material import'});
 await importDialog.waitFor();
 await importDialog.locator('input[type=file]').setInputFiles({name:'synthetic.csv',mimeType:'text/csv',buffer:Buffer.from('Part number,Source type,Brand,Material description,Quantity,Buying price,Currency\nBATCH-NEW,Local,Test,Description,2,100.50,PHP\nSYNTHETIC-A,Local,Test,Description,2,100,PHP\nBATCH-BAD,Local,Test,Description,-1,100,PHP')});
 await importDialog.getByRole('button',{name:'Preview import'}).click();
 await importDialog.getByText('ready: 1 · skipped: 1 · rejected: 1',{exact:true}).waitFor();
 check(await importDialog.getByText('BATCH-NEW',{exact:true}).count()===1,'file preview shows new material');
 check(await importDialog.getByText('skipped — Part number already exists (active or archived)',{exact:true}).count()===1,'file preview shows existing duplicate');
 check(await importDialog.getByRole('button',{name:'Import reviewed new materials'}).isEnabled(),'review enables explicit import confirmation');
 await importDialog.getByRole('button',{name:'Close',exact:true}).click();
 await page.getByRole('button',{name:'Batch operations',exact:true}).click();
 const batchDialog=page.getByRole('dialog',{name:'Material batch operations'});
 await batchDialog.waitFor();
 await batchDialog.locator('[data-action-choice]').selectOption('archive');
 await batchDialog.getByLabel('SYNTHETIC-B',{exact:true}).check();
 await batchDialog.getByLabel('SYNTHETIC-A',{exact:true}).check();
 await batchDialog.getByRole('button',{name:'Review selected materials'}).click();
 await batchDialog.getByText('Review 2 selected materials before applying.',{exact:true}).waitFor();
 check(await batchDialog.getByText('SYNTHETIC-B · archive',{exact:true}).count()===1,'batch preview names selected materials');
 page.once('dialog',dialog=>dialog.accept());
 await batchDialog.getByRole('button',{name:'Apply reviewed batch'}).click();
 await batchDialog.getByText('Batch complete. Review the verified results.',{exact:true}).waitFor();
 check(await batchDialog.getByText('SYNTHETIC-B · verified',{exact:true}).count()===1,'batch archive verified per-item result');
 await batchDialog.getByRole('button',{name:'Close',exact:true}).click();
 check(await rows.count()===1,'batch archive removes two selected rows');
 await page.getByRole('button',{name:'Batch operations',exact:true}).click();
 await batchDialog.waitFor();
 await batchDialog.locator('[data-action-choice]').selectOption('restore');
 await batchDialog.getByLabel('SYNTHETIC-B',{exact:true}).check();
 await batchDialog.getByLabel('SYNTHETIC-A',{exact:true}).check();
 await batchDialog.getByRole('button',{name:'Review selected materials'}).click();
 await batchDialog.getByText('Review 2 selected materials before applying.',{exact:true}).waitFor();
 page.once('dialog',dialog=>dialog.accept());
 await batchDialog.getByRole('button',{name:'Apply reviewed batch'}).click();
 await batchDialog.getByText('Batch complete. Review the verified results.',{exact:true}).waitFor();
 await batchDialog.getByRole('button',{name:'Close',exact:true}).click();
 check(await rows.count()===3,'batch restore returns original rows');
 check(await page.evaluate(()=>window.msFixture.lifecycleWrites())===6,'one existing lifecycle RPC per selected item');
 for(const width of [1440,768,390,320]){
  await page.setViewportSize({width,height:900});
  const readLayout=()=>page.evaluate(()=>{const host=document.querySelector('.ms-native-sourcing'),scroller=host.querySelector('.ms-native-table-scroll');return {host:host.getBoundingClientRect().width,scroll:scroller.scrollWidth,client:scroller.clientWidth,document:document.documentElement.scrollWidth,viewport:innerWidth};});
  if(width<=640){
   const compact=await readLayout();
   check(compact.host<=width&&compact.scroll<=compact.client+1&&compact.document<=width+1,'contained compact register at '+width+'px');
   await mobileMode.check();
  }
  const layout=await readLayout();
  check(layout.host<=width&&layout.scroll>layout.client&&layout.document<=width+1,'contained horizontal scroll at '+width+'px');
  if(width<=640)await mobileMode.uncheck();
 }
 if(await firstOverview.locator('.ms-native-metrics').first().isHidden())await firstOverview.locator('summary').click();
 const metricStrip=await page.locator('.ms-native-metrics').first().evaluate(n=>{
  const style=getComputedStyle(n),item=n.querySelector('.ms-native-metric'),itemStyle=item&&getComputedStyle(item);
  return {display:style.display,wrap:style.flexWrap,overflow:style.overflowX,scrollable:n.scrollWidth>n.clientWidth,
   itemBorder:itemStyle?.borderWidth,background:itemStyle?.backgroundColor,lineTop:style.borderTopWidth,lineBottom:style.borderBottomWidth};
 });
 check(metricStrip.display==='grid'&&!metricStrip.scrollable,'narrow CRM content wraps all metric tiles without horizontal scrolling');
 if(visualDir)await page.screenshot({path:resolve(visualDir,'native-mobile-320-light.png'),fullPage:true});
 await page.setViewportSize({width:390,height:844});
 if(visualDir)await page.screenshot({path:resolve(visualDir,'native-mobile-light.png'),fullPage:true});
 const before=await page.locator('.ms-native-metric').first().evaluate(n=>getComputedStyle(n).color);
 await page.evaluate(()=>document.documentElement.dataset.apsMondayTheme='dark');
 const after=await page.locator('.ms-native-metric').first().evaluate(n=>getComputedStyle(n).color);
 check(before!==after,'CRM dark theme updates the soft-line metrics strip');
 check(await page.evaluate(()=>document.documentElement.dataset.apsMondayTheme)==='dark','screen does not replace CRM theme');
 const contrast=await page.locator('.ms-native-tabs [data-action="mrh-add-view"]').evaluate(buttonTextContrast);
 check(contrast>=4.5,'dark Add Material action contrast '+contrast.toFixed(2)+':1');
 const exportColor=await page.locator('.mrh-export-csv').evaluate(n=>getComputedStyle(n).backgroundColor);
 check(exportColor==='rgb(28, 36, 50)','dark CSV control uses native surface');

 if(visualDir)await page.screenshot({path:resolve(visualDir,'native-mobile-dark.png'),fullPage:true});
 await page.setViewportSize({width:1440,height:900});
 if(visualDir)await page.screenshot({path:resolve(visualDir,'native-desktop-dark.png'),fullPage:true});
 await page.getByRole('button',{name:/Add Material/}).click();
 const formColors=await page.locator('#mrh-add-material-form').evaluate(n=>({background:getComputedStyle(n).backgroundColor,color:getComputedStyle(n).color}));
 check(formColors.background==='rgb(28, 36, 50)'&&formColors.color==='rgb(229, 237, 249)','existing Add Material form follows CRM dark theme');
 if(visualDir)await page.screenshot({path:resolve(visualDir,'native-add-dark.png'),fullPage:true});
 // A Requestor without board EDIT still uses the live form's actual public field contracts.
 const requestorPage=await browser.newPage({viewport:{width:390,height:844}});
 await requestorPage.goto(origin);
 await requestorPage.evaluate(async({detail,workspaceId})=>{
  const native=await import('/frontend/apps/MaterialSourcing/native-screen.js');
  const {projectMaterialSourcingFeatures}=await import('/frontend/apps/MaterialSourcing/feature-capabilities.js');
  const {parseMaterialAddForm}=await import('/frontend/material-sourcing-add-material.js');
  const link=native.ensureNativeMaterialSourcingStyles(document);
  if(!link.sheet)await new Promise((resolve,reject)=>{link.addEventListener('load',resolve,{once:true});link.addEventListener('error',reject,{once:true});});
  const featureCapabilities=projectMaterialSourcingFeatures({
   role:'REQUESTOR',capabilities:['view','create'],requestorRegisterCreate:true,boardView:false,boardEdit:false
  });
  const host=document.querySelector('.main-content');
  host.innerHTML=native.renderNativeMaterialSourcing(detail,{},new Date(),{workspaceId,view:'add',ordinaryOnly:true,featureCapabilities});
  host.addEventListener('submit',event=>{
   event.preventDefault();
   window.requestorDraft=parseMaterialAddForm(detail,new FormData(event.target));
  });
 },{detail:fixture(),workspaceId});
 for(const width of [1440,834,390,320])for(const theme of ['light','dark']){
  await requestorPage.setViewportSize({width,height:844});
  await requestorPage.evaluate(theme=>{document.documentElement.dataset.apsMondayTheme=theme},theme);
  const form=requestorPage.locator('#mrh-add-material-form');
  check(await form.isVisible()&&await requestorPage.locator('[data-mrh-add-submit]').isEnabled(),'Requestor create form available '+width+' '+theme);
  check(await form.locator('[name="buying"],[name="currency"],[name="shipping"],[name="shippingCurrency"],[name="vendor"]').count()===0,
   'Requestor form omits protected controls '+width+' '+theme);
  const bounds=await form.evaluate(n=>({width:n.getBoundingClientRect().width,scroll:document.documentElement.scrollWidth,viewport:innerWidth,
   clipped:[...n.querySelectorAll('input,select,textarea,button')].some(c=>c.getBoundingClientRect().right>innerWidth+1)}));
  check(bounds.width<=bounds.viewport&&bounds.scroll<=bounds.viewport+1&&!bounds.clipped,'Requestor form fits without clipped controls '+width+' '+theme);
  const ratio=await form.locator('[data-mrh-add-submit]').evaluate(buttonTextContrast);
  check(ratio>=4.5,'Requestor submit contrast '+ratio.toFixed(2)+':1 at '+width+' '+theme);

 }
 await requestorPage.getByLabel('Item name').fill('SYNTHETIC-NEW');
 await requestorPage.getByLabel('Source type').selectOption('Local');
 await requestorPage.getByLabel('Quantity').fill('2');
 await requestorPage.locator('[data-mrh-add-submit]').click();
 const draft=await requestorPage.evaluate(()=>window.requestorDraft);
 check(draft?.partNumber==='SYNTHETIC-NEW'&&draft.protectedValues.length===0&&draft.ordinary.some(v=>v.name==='Quantity'&&v.value===2),
  'Requestor form passes ordinary values through the existing parser without a write');
 if(visualDir)await requestorPage.screenshot({path:resolve(visualDir,'native-requestor-add-320-dark.png'),fullPage:true});
 await requestorPage.close();
 // Exercise B.5 with real DOM events and synthetic signed RPC receipts.
 await page.evaluate(async({workspaceId,userId,boardId,itemId})=>{
  const {mountNativePricingPanel,FX_PROVIDER}=await import('/frontend/apps/MaterialSourcing/pricing-panel.js');
  const host=document.createElement('div');host.id='fx-pricing-fixture';
  document.querySelector('.main-content').replaceChildren(host);
  const snapshotId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa55';
  const snapshot={snapshotId,workspaceId,itemId,provider:FX_PROVIDER,provenance:'provider_reported',
   usd:'64.45000000',eur:'71.12345678',observationRef:'frankfurter-v2:ECB:2026-11-27:USD/PHP+EUR/PHP',
   observedAt:'2026-11-27T00:00:00+00:00',retrievedAt:'2026-11-27T12:00:00+00:00'};
  const inputs={quantity:'4',source:'Import',buyingPrice:'120.36',currency:'USD',shipping:'20',shipCurrency:'USD'};
  let captured=false,fail=false,attempts=0;
  const auth={isSignedIn:true,userId,getVerifiedUser:async()=>({id:userId})};
  const api={context:async()=>({user_id:userId,workspace_id:workspaceId,profile:{status:'active'}}),
   allowed:async()=>true,rpc:async(name,args)=>{
    if(name==='material_request_hub_bootstrap')return {workspaceId,role:'ADMIN'};
    if(args.p_item!==itemId)throw Error('wrong item');
    if(name==='mrh_pricing_context')return {workspaceId,itemId,state:{workspaceId,itemId,fxSnapshotId:args.p_fx},
     inputs,snapshots:captured?[snapshot]:[],history:[]};
    if(name==='mrh_capture_latest_fx'){
     if(Object.keys(args).length!==1)throw Error('browser-supplied rates');
     attempts++;if(fail)throw Error('provider unavailable');captured=true;return snapshot;
    }
    throw Error('unexpected RPC '+name);
   }};
  mountNativePricingPanel(host,{input:{api,auth,workspaceId,boardId,itemId},row:{quantity:'4',source:'Import'},cells:{},
   canEdit:true,isCurrent:()=>host.isConnected,canSave:()=>true,onBusy:()=>{},onSaved:async()=>{throw Error('capture must not save pricing');}});
  window.mrhFxFixture={fail:()=>{fail=true;},attempts:()=>attempts,snapshotId};
 },{workspaceId,userId,boardId,itemId:fixture().items[0].id});
 const fxHost=page.locator('#fx-pricing-fixture'),capture=fxHost.locator('[data-pricing-fetch]');
 check(!(await capture.isVisible()),'FX capture hidden until signed pricing context loads');
 await fxHost.locator('[data-pricing-load]').click();
 await capture.waitFor({state:'visible'});
 await fxHost.locator('[data-pricing-field="quantity"]').fill('7.000001');
 await capture.click();
 await fxHost.getByText('FX snapshot captured and verified.',{exact:false}).waitFor();
 check(await fxHost.locator('[data-pricing-fx]').inputValue()===await page.evaluate(()=>window.mrhFxFixture.snapshotId),'captured immutable FX is selected after readback');
 check(await fxHost.locator('[data-pricing-field="quantity"]').inputValue()==='7.000001','FX capture preserves edited decimal draft');
 check(await fxHost.locator('[data-pricing-field="usd"]').inputValue()==='64.45000000'&&await fxHost.locator('[data-pricing-field="eur"]').inputValue()==='71.12345678','exact provider rate strings reach pricing preview');
 check(await fxHost.locator('[data-pricing-field="usd"]').isDisabled(),'selected immutable FX cannot be edited as manual rates');
 check((await fxHost.locator('[data-pricing-fx-note]').textContent()).includes('observation date 2026-11-27'),'date-only observation clearly labeled');
 await page.evaluate(()=>window.mrhFxFixture.fail());
 await capture.click();
 await fxHost.getByText('FX capture not confirmed.',{exact:false}).waitFor();
 check(await fxHost.locator('[data-pricing-fx]').inputValue()===await page.evaluate(()=>window.mrhFxFixture.snapshotId)&&await fxHost.locator('[data-pricing-field="quantity"]').inputValue()==='7.000001','provider failure preserves previous snapshot and draft');
 check(await page.evaluate(()=>window.mrhFxFixture.attempts())===2,'explicit capture only, no hidden retries or auto-save');
 console.log('CP_MS_CRM_04B5_BROWSER_CAPTURE_SELECTION_PASS');
 // Production automated entry: no manual load controls or writes on open.
 await page.evaluate(async({detail,workspaceId,userId,boardId})=>{
  const native=await import('/frontend/apps/MaterialSourcing/native-screen.js');
  const pricing=await import('/frontend/apps/MaterialSourcing/pricing-projection.js');
  const {mountOperationalPricingPanel}=await import('/frontend/apps/MaterialSourcing/operational-pricing-panel.js');
  const {calculatePricingPreview}=await import('/frontend/apps/MaterialSourcing/pricing-panel.js');
  const {forexObservationRef}=await import('/frontend/apps/MaterialSourcing/forex-board.js');
  const root=document.querySelector('.main-content');
  detail.items[0].created_by=userId;
  detail.items[0].updated_by='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa99';
  detail.members=[{user_id:userId,display_name:'Original Creator'},{user_id:detail.items[0].updated_by,display_name:'Latest Editor'}];
  root.innerHTML=native.renderNativeMaterialSourcing(detail,{},new Date(),{workspaceId,canCreate:true,automatic:true});
  const list=root.querySelector('.ms-native-sourcing'),itemId=detail.items[0].id;
  const pair={boardId:'3419881a-a980-4df4-89de-28a467955148',workspaceId,provider:'CRM FOREX board',
   usd:{itemId:'72b2262e-15a3-4e40-996a-d3be9fc56c8c',date:'2026-10-19',rate:'64.25000000'},
   eur:{itemId:'331dd991-2a85-4ad1-a7c9-499cf6b21ebd',date:'2026-11-29',rate:'71.49000000'}};
  const snapshotId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa55',versionId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa56';
  let snapshot=null,saved=null,writes=0,captures=0,reads=0,commercialReads=0,singleCommercialReads=0,changed=false;
  let inputs={quantity:'4',source:'Import',buyingPrice:'120.36',currency:'USD',shipping:'20',shipCurrency:'USD'};
  const auth={isSignedIn:true,userId,getVerifiedUser:async()=>({id:userId})};
  const state=fx=>({workspaceId,itemId,fxSnapshotId:fx,public:{quantity:{valueJson:'4'}},private:{buyingPrice:{revision:'1'}}});
  const api={context:async()=>({user_id:userId,workspace_id:workspaceId,profile:{status:'active'}}),allowed:async()=>true,
   rpc:async(name,args,options)=>{
    if(name==='material_request_hub_bootstrap')return {workspaceId,role:'ADMIN'};
    if(name==='mrh_read_forex_board_rates'){reads++;return structuredClone(pair);}
    if(name==='mrh_pricing_board_projection')return {boardId,workspaceId,rows:[{itemId,state:'missing',costs:null}],
     coverage:{total:1,current:0,missing:1,stale:0,partial:0,incomplete:0,unavailable:0},totals:{buying:null,shipping:null,landed:null,sellingVatIn:null},latestFx:null};
    if(name==='mrh_sourcing_board_viewer_batch_read_v1'){
     commercialReads++;
     const ids=[...list.querySelectorAll('[data-ms-auto-commercial]')].map(button=>button.dataset.id);
     if(args.p_board_id!==boardId||options?.freshRead!==true||ids.length<1||ids.length>200||JSON.stringify(args.p_item_ids)!==JSON.stringify(ids))throw Error('wrong signed commercial batch');
     return {boardId,workspaceId,rows:ids.map(itemId=>({itemId,allowed:true,cells:{'Buying Price':{value:120.36,revision:1}}}))};
    }
    if(name==='mrh_sourcing_board_viewer_read'){singleCommercialReads++;return {'Buying Price':{value:120.36,revision:1}};}
    if(args.p_item!==itemId)throw Error('wrong item');
    if(name==='mrh_pricing_context')return {workspaceId,itemId,state:state(args.p_fx),inputs,snapshots:snapshot?[snapshot]:[],history:saved?[saved]:[],receipt:args.p_version?saved:null};
    if(name==='mrh_capture_forex_board_fx'){
     captures++;if(changed){pair.usd.rate='65.25000000';changed=false;}
     snapshot={snapshotId,workspaceId,itemId,provider:pair.provider,provenance:'board_reported',usd:pair.usd.rate,eur:pair.eur.rate,
      observationRef:forexObservationRef(pair),observedAt:'2026-11-28T16:00:00Z',retrievedAt:'2026-11-29T00:00:00Z'};
     return snapshot;
    }
    if(name==='mrh_save_pricing_atomic'){
     writes++;inputs=args.p_draft;
     saved={pricingVersionId:versionId,itemId,workspaceId,fxSnapshotId:snapshotId,formulaVersion:'mrh-pricing-v1',
      recordedAt:'2026-11-29T00:00:00Z',calculation:calculatePricingPreview({...inputs,usd:snapshot.usd,eur:snapshot.eur})};
     return saved;
    }
    throw Error('Unexpected RPC '+name);
   }};
  const scope={api,auth,boardId,workspaceId,isCurrent:()=>list.isConnected};
  await Promise.all([pricing.loadOperationalBoardPricing(list,scope),native.loadOperationalCommercial(list,scope)]);
  const host=document.createElement('div');host.id='operational-pricing-fixture';root.append(host);
  mountOperationalPricingPanel(host,{input:{api,auth,workspaceId,boardId,itemId},row:{},cells:{},canEdit:true,
   isCurrent:()=>host.isConnected,canSave:()=>true,onBusy:()=>{},onSaved:async()=>{}});
  window.mrhOperationalFixture={counts:()=>({reads,writes,captures,commercialReads,singleCommercialReads}),change:()=>{changed=true;}};
 },{detail:fixture(),workspaceId,userId,boardId});
 const operational=page.locator('#operational-pricing-fixture'),opSave=operational.locator('[data-pricing-save]');
 await page.waitForFunction(()=>document.querySelector('#operational-pricing-fixture [data-pricing-field="usd"]')?.value==='64.25000000');
 check(await page.locator('.ms-native-sourcing [data-action="mrh-native-pricing"],.ms-native-sourcing [data-action="mrh-native-commercial"]').count()===0,'operational list removes manual pricing and commercial controls');
 check(await page.locator('.ms-native-sourcing [data-action="mrh-native-procurement"]').count()>0,'operational list retains the existing RFQ and procurement action');
 check(await page.locator('.ms-native-sourcing [aria-label="Authoritative financial totals"],.ms-native-sourcing [data-ms-coverage],.ms-native-sourcing [data-ms-financial-value="shipping"],.ms-native-sourcing [data-ms-financial-value="landed"],.ms-native-sourcing [data-ms-financial-value="sellingVatIn"]').count()===0,'operational list omits redundant pricing summary');
 check(await page.locator('.ms-native-sourcing th[data-ms-col="selling"],.ms-native-sourcing th[data-ms-col="vatIn"]').count()===2,'operational calculated selling columns');
 check(await page.locator('.ms-native-sourcing [data-ms-col="legacySelling"]').count()===0,'operational table does not confuse legacy manual price with calculated price');
 check(await page.locator('[data-ms-financial-value="usd"]').textContent()==='64.25000000','automatic board rate is independent of saved pricing');
 check(await page.locator('.ms-native-sourcing thead th[data-ms-col]').nth(2).getAttribute('data-ms-col')==='selling','selling immediately follows Created');
 check(await page.locator('.ms-native-sourcing th[data-ms-col="requestor"]').textContent()==='Requestor Account Name','requestor account name heading');
 check(await page.locator('.ms-native-sourcing tr[data-ms-item]').first().locator('[data-ms-col="requestor"]').textContent()==='Original Creator','original creator account name, not latest editor or UUID');
 for(const [key,rate] of [['usd','64.25000000'],['eur','71.49000000']]){
  const values=await page.locator('[data-ms-reference-rate="'+key+'"]').allTextContents();
  check(values.length>0&&values.every(v=>v===rate),'every '+key+' cell matches current Key Metrics');
 }
 check(await operational.locator('[data-pricing-load],[data-pricing-fetch],[data-pricing-fx]').count()===0,'operational detail removes manual load/capture/selector');
 check(await operational.locator('[data-pricing-field="usd"]').getAttribute('readonly')!==null,'board FX is read-only');
 let counts=await page.evaluate(()=>window.mrhOperationalFixture.counts());
 check(counts.captures===0&&counts.writes===0&&counts.reads===2&&counts.commercialReads===1&&counts.singleCommercialReads===0,'automatic open performs only signed reads, one bounded commercial batch');
 const commercialBuying=await page.locator('.ms-native-sourcing [data-ms-commercial="buyingPrice"]').allTextContents();
 check(commercialBuying.length>0&&commercialBuying.every(value=>value==='120.36'),'automatic commercial batch displays every signed buying value');
 await operational.locator('[data-pricing-field="quantity"]').fill('5');
 await page.evaluate(()=>window.mrhOperationalFixture.change());
 await opSave.click();
 await operational.getByText('Rates changed or could not be verified.',{exact:false}).waitFor();
 check(await operational.locator('[data-pricing-field="quantity"]').inputValue()==='5'&&await operational.locator('[data-pricing-field="usd"]').inputValue()==='65.25000000','changed rate refresh preserves draft before save');
 check((await page.evaluate(()=>window.mrhOperationalFixture.counts())).writes===0,'changed FX cannot silently save');
 await opSave.click();
 await operational.getByText('Pricing saved.',{exact:true}).waitFor();
 counts=await page.evaluate(()=>window.mrhOperationalFixture.counts());
 check(counts.captures===2&&counts.writes===1,'explicit save persists one verified price');
 check((await operational.locator('[data-pricing-history]').textContent()).includes('USD 2026-10-19')&&(await operational.locator('[data-pricing-history]').textContent()).includes('EUR 2026-11-29'),'independent historical dates displayed');
 console.log('CP_MS_CRM_06A1_OPERATIONAL_BROWSER_PASS');

 assert.deepEqual(errors,[]);assert.deepEqual(foreign,[]);
 // Real browser storage and Web Locks; only the server/auth transport is synthetic.
 const profile=await mkdtemp(resolve(tmpdir(),'mrh-recovery-'));
 let recoveryContext,releaseWrite,enterWrite;
 const entered=new Promise(resolve=>{enterWrite=resolve;});
 const release=new Promise(resolve=>{releaseWrite=resolve;});
 const req='77777777-7777-4777-8777-777777777777';
 const other='88888888-8888-4888-8888-888888888888';
 const recoveryDetail=fixture(),target=recoveryDetail.items[0];
 const key='apsyntra.mrh.create.v1:'+userId+':'+workspaceId;
 let writes=0,committed=false;
 const launch=async()=>{
  const context=await chromium.launchPersistentContext(profile,{executablePath:process.env.CHROME_BIN||undefined,
   headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  await context.exposeBinding('mrhRecoveryRpc',async(_source,name,args)=>{
   if(name==='mrh_create_material_atomic'){
    assert.equal(args.p_request_id,req);writes++;committed=true;enterWrite();
    await release;throw Error('synthetic lost response');
   }
   if(name==='mrh_material_create_receipt'){
    assert.equal(args.p_request_id,req);
    return committed?{request_id:req,status:'committed',item_id:target.id}:{request_id:req,status:'unresolved'};
   }
   throw Error('Unexpected recovery RPC '+name);
  });
  return context;
 };
 const install=async tab=>{
  await tab.goto(origin+'/');
  await tab.evaluate(async({detail,workspaceId,userId,title})=>{
   const m=await import('/frontend/material-sourcing-atomic-create.js');
   const auth={isSignedIn:true,userId,getVerifiedUser:async()=>({id:userId})};
   const api={context:async()=>({user_id:userId,workspace_id:workspaceId,profile:{status:'active'}}),
    allowed:async()=>true,board:async()=>detail,rpc:async(name,args)=>
     name==='material_request_hub_bootstrap'?{workspaceId,role:'ADMIN'}:window.mrhRecoveryRpc(name,args)};
   const options={api,auth,workspaceId};
   window.mrhRecoveryFixture={
    submit:async newRequestId=>{try{
     return await m.createMaterialWithRecovery({...options,form:{},formRequestId:null,newRequestId,
      plan:{partNumber:title,ordinary:[],protectedValues:[{name:'Buying Price',value:987.65}]}});
    }catch(error){return {error:error.message};}},
    recover:()=>m.recoverMaterialCreation(options)
   };
  },{detail:recoveryDetail,workspaceId,userId,title:target.title});
 };
 try{
  recoveryContext=await launch();
  const one=recoveryContext.pages()[0]||await recoveryContext.newPage();
  const two=await recoveryContext.newPage();
  await install(one);await install(two);
  check(await one.evaluate(()=>!!navigator.locks?.request),'real browser supports scoped Web Locks');
  const first=one.evaluate(id=>window.mrhRecoveryFixture.submit(id),req);
  await Promise.race([entered,first.then(result=>{throw Error('create never reached backend: '+JSON.stringify(result));})]);
  const competing=two.evaluate(id=>window.mrhRecoveryFixture.submit(id),other);
  await two.waitForFunction(async key=>(await navigator.locks.query()).pending.some(lock=>lock.name===key),key);
  releaseWrite();
  check(/lost response/.test((await first).error),'lost creation response retained in real browser');
  check(/Recover previous save/.test((await competing).error)&&writes===1,'second tab waits then does not duplicate unresolved create');
  check(await two.evaluate(key=>localStorage.getItem(key),key)===req,'shared storage contains only opaque request UUID');
  await one.reload();
  check(await one.evaluate(key=>localStorage.getItem(key),key)===req,'reload preserves opaque operation identifier');
  await recoveryContext.close();recoveryContext=null;
  recoveryContext=await launch();
  const reopened=recoveryContext.pages()[0]||await recoveryContext.newPage();
  await install(reopened);
  check(await reopened.evaluate(key=>localStorage.getItem(key),key)===req,'persistent browser restart preserves operation identifier');
  const recovered=await reopened.evaluate(()=>window.mrhRecoveryFixture.recover());
  check(recovered.status==='committed'&&recovered.itemId===target.id&&writes===1,'restarted browser resolves prior commit with zero duplicate writes');
  check(await reopened.evaluate(key=>localStorage.getItem(key),key)===null,'confirmed receipt clears only its recovery marker');
  console.log('CP_MS_CRM_04A3_BROWSER_RECOVERY_PASS');
 }finally{
  releaseWrite();await recoveryContext?.close();await rm(profile,{recursive:true,force:true});
 }
 console.log('CP_MS_CRM_03_BROWSER_PASS '+results.length+' checks; no uncaught errors or external traffic');
}finally{await browser?.close();await new Promise(r=>server.close(r));}
