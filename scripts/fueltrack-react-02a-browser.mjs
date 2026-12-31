#!/usr/bin/env node
/** CP-FT-REACT-02A — seven-section React and responsive browser acceptance. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createServer} from "node:http";
import {resolve} from "node:path";
import {chromium} from "playwright";
import {FUELTRACK_REACT_HOST_MARKUP} from "../frontend/fueltrack-react-host.js";
import {FUELTRACK_V3_ID,fuelTrackV3ApplicationView} from "../frontend/fueltrack-v3-application.js";
const root=process.cwd(),userId="a1208d7e-8d27-4f77-947a-9c6fcd742ed0",workspaceId="11111111-1111-4111-8111-111111111111";
const ids=["55555555-5555-4555-8555-555555555551","55555555-5555-4555-8555-555555555552","55555555-5555-4555-8555-555555555553","55555555-5555-4555-8555-555555555554"];
const peerId="eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const detail={board:{id:FUELTRACK_V3_ID,name:"FuelTrack+ v3",status:"active",workspace_id:workspaceId,description:"[APSYNTRA:MODULE:fueltrack:v1] React browser acceptance."},items:[],columns:[],values:[]};
const rows=[
 {id:ids[0],kind:"vehicle",revision:1,state:"submitted",requested_by:peerId,is_mine:false,requestor_name:"Approval Requestor",created_at:"2026-12-10T09:00:00Z",details:{plate:"G42 80H",purpose:"Site delivery",owner:"Vehicle Owner",origin:"Cebu City",destination:"Mandaue",odometer:12000,distance:18.5}},
 {id:ids[1],kind:"vehicle",revision:2,state:"approved",requested_by:userId,is_mine:true,requestor_name:"Fuel Attendant",created_at:"2026-12-10T09:10:00Z",details:{plate:"G42 80H",purpose:"Site delivery"}},
 {id:ids[2],kind:"container",revision:3,state:"refueling_done",requested_by:userId,is_mine:true,requestor_name:"Container Requestor",created_at:"2026-12-10T09:20:00Z",details:{containerCount:3,responsiblePerson:"Fuel Attendant",purpose:"Container test purpose"}},
 {id:ids[3],kind:"vehicle",revision:4,state:"completed",requested_by:userId,is_mine:true,requestor_name:"Completed Requestor",created_at:"2026-12-10T09:30:00Z",completed_at:"2026-12-10T10:00:00Z",details:{plate:"G42 80H"}}
];
const snapshot={status:"VERIFIED_READ",boardId:FUELTRACK_V3_ID,workspaceId,role:"Admin",rows,summary:{total:4,submitted:1,approved:1,rejected:0,refuelingDone:1,completed:1,totalAmount:1200,totalLiters:25,approvedToday:2,rejectedToday:0,decisionsToday:2,pendingCount:1,activeQueue:2,completedToday:1,overdueCount:0}};
const userOwnRows=rows.slice(1).map(row=>({...row,summary_only:false,is_mine:true}));
const peerCompleted={...rows[0],id:"77777777-7777-4777-8777-777777777777",state:"completed",revision:5,
 requested_by:peerId,is_mine:false,summary_only:true,completed_at:"2026-12-10T11:00:00Z",details:{}};
const peerActive={...rows[0],state:"approved",summary_only:true,is_mine:false,details:{}};
const userSnapshot={...snapshot,role:"User",rows:[peerActive,...userOwnRows,peerCompleted],myRows:userOwnRows,
 summary:{...snapshot.summary,total:5,submitted:0,approved:2,refuelingDone:1,completed:2,pendingCount:0,activeQueue:3,completedToday:2,overdueCount:0},
 personalSummary:{...snapshot.summary,total:3,submitted:0,approved:1,refuelingDone:1,completed:1,pendingCount:0,activeQueue:2,completedToday:1,overdueCount:0},
 sharedSummaryStatus:"VERIFIED_SHARED_SUMMARY_READ"};
const analytics={status:"VERIFIED_READ",boardId:FUELTRACK_V3_ID,workspaceId,days:365,daily:[{day:"2026-12-10",transactions:1,amount:1200,liters:25}]};
const activity={snapshot:{status:"VERIFIED_READ",boardId:FUELTRACK_V3_ID,workspaceId,events:[{event_id:"event-02a-1",event_type:"request_approved",occurred_at:"2026-12-10T10:00:00Z",actor_name:"Fuel Manager",title:"Request approved",message:"Vehicle G42 80H",request_id:ids[1]}]},boardId:FUELTRACK_V3_ID,workspaceId,filters:{query:"",type:"all",expandedId:null},busy:false,error:""};
function makeScreen(section,withDialog=false,busy=false,selectedIds=[],deleteConfirm=null,role="Admin",dialogId=ids[2]){return fuelTrackV3ApplicationView({detail,section,actorName:"React browser acceptance",backend:{snapshot:role==="User"?userSnapshot:snapshot,analytics,busy,deleteSelectedIds:selectedIds,deleteConfirm,refuelingDialog:section==="lightfuels"&&withDialog?{id:dialogId,stage:dialogId===ids[0]?"confirm":"details"}:null},activity});}
const generated=resolve(root,"frontend/apps/FuelTrack/ui/generated");
const bundle=readFileSync(resolve(generated,"fueltrack-react-host.js")),reactCss=readFileSync(resolve(generated,"fueltrack-react-host.css")),adapter=readFileSync(resolve(root,"frontend/fueltrack-react-host.js"),"utf8"),appCss=readFileSync(resolve(root,"frontend/apsyntra-styles.bundle.css"));
const html="<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><link rel=\"icon\" href=\"data:,\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"><link rel=\"stylesheet\" href=\"/application.css\"></head><body><main id=\"app\">"+FUELTRACK_REACT_HOST_MARKUP+"</main><script type=\"module\" src=\"/bootstrap.js\"></script></body></html>";
// The host loads the real shared stylesheet and its relative font URLs in production.
const referenceFontAssets = {
  "/fund-tracker-fonts.css": [readFileSync(resolve(root, "frontend/fund-tracker-fonts.css")), "text/css; charset=utf-8"],
  "/assets/fonts/PlusJakartaSans-Latin-Variable.woff2": [readFileSync(resolve(root, "frontend/assets/fonts/PlusJakartaSans-Latin-Variable.woff2")), "font/woff2"],
  "/assets/fonts/PlusJakartaSans-LatinExt-Variable.woff2": [readFileSync(resolve(root, "frontend/assets/fonts/PlusJakartaSans-LatinExt-Variable.woff2")), "font/woff2"],
};
const server=createServer((req,res)=>{const path=new URL(req.url||"/","http://127.0.0.1").pathname;if(path==="/"){res.writeHead(200,{"content-type":"text/html; charset=utf-8"});res.end(html);return;}if(path==="/bootstrap.js"){res.writeHead(200,{"content-type":"text/javascript; charset=utf-8"});res.end('import {syncFuelTrackReact} from "/fueltrack-react-adapter.js";window.syncFuelTrackReact=syncFuelTrackReact;');return;}const assets={...referenceFontAssets,"/fueltrack-react-adapter.js":[adapter,"text/javascript; charset=utf-8"],"/board/presentation/loading.js": [readFileSync(resolve(root, "frontend/board/presentation/loading.js")), "text/javascript; charset=utf-8"],"/apps/FuelTrack/ui/generated/fueltrack-react-host.js":[bundle,"text/javascript; charset=utf-8"],"/apps/FuelTrack/ui/generated/fueltrack-react-host.css":[reactCss,"text/css; charset=utf-8"],"/application.css":[appCss,"text/css; charset=utf-8"]};const asset=assets[path];if(!asset){res.writeHead(404);res.end("Not found");return;}res.writeHead(200,{"content-type":asset[1]});res.end(asset[0]);});
await new Promise(resolveListen=>server.listen(0,"127.0.0.1",resolveListen));
const address=server.address();assert.ok(address&&typeof address==="object");const origin="http://127.0.0.1:"+address.port,browserInstance=await chromium.launch({headless:true,...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{})}),pageErrors=[],consoleErrors=[];let checks=0,page;
async function mount(section,withDialog=false,busy=false,selectedIds=[],deleteConfirm=null,role="Admin",dialogId=ids[2]){const screen=makeScreen(section,withDialog,busy,selectedIds,deleteConfirm,role,dialogId);const ready=await page.evaluate(async({nextScreen,nextUserId,nextWorkspaceId})=>{const container=document.querySelector("[data-fueltrack-react-mount]"),auth={isSignedIn:true,userId:nextUserId};if(!window.__ft02aActions){window.__ft02aActions=[];document.querySelector("#app")?.addEventListener("click",event=>{const target=event.target?.closest?.("[data-action]");if(target)window.__ft02aActions.push(target.getAttribute("data-action"));});}if(!window.__ft02aSelectionEvents)window.__ft02aSelectionEvents=[];nextScreen.onDeleteSelectionChange=(requestId,checked)=>window.__ft02aSelectionEvents.push({requestId,checked});return window.syncFuelTrackReact({container,auth,userId:nextUserId,workspaceId:nextWorkspaceId,html:"<section>FuelTrack fallback</section>",screen:nextScreen});},{nextScreen:screen,nextUserId:userId,nextWorkspaceId:workspaceId});assert.equal(ready,true,section+" React root must mount");assert.equal(await page.locator('[data-fueltrack-renderer="react"]').count(),1,section+" must render natively");assert.equal(await page.locator(".ft3-app-tab").count(),7,"all seven navigation entries remain available");assert.equal(await page.locator(".ft3-app-tab svg.ft3-lucide").count(),7,"all navigation icons render as Lucide SVG");checks+=4;}
async function responsive(section){for(const width of [1440,768,390,360]){await page.setViewportSize({width,height:900});const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth);assert.equal(overflow,false,section+" overflows at "+width+"px");checks++;}}
try{
 page=await browserInstance.newPage({viewport:{width:1440,height:900}});page.on("pageerror",e=>pageErrors.push(e.message));page.on("console",m=>{if(m.type()==="error")consoleErrors.push(m.text());});
 await page.goto(origin);await page.waitForFunction(()=>typeof window.syncFuelTrackReact==="function");
 for(const section of ["dashboard","analytics","requests","new-request","approvals","lightfuels","activity"]){
  await mount(section);
  if(section==="dashboard"){
   await page.waitForFunction(() => document.querySelector("link[data-ft-reference-fonts]")?.dataset.ftReferenceFonts === "ready");
   assert.ok(await page.evaluate(async () => {
     const faces = await document.fonts.load('400 12px "Plus Jakarta Sans"', "FuelTrack");
     return faces.length > 0 && faces.every(face => face.status === "loaded");
   }), "The shared Plus Jakarta Sans font must load from the fixture server");
   checks++;
  }
  if(section==="new-request"){
   const steps=page.locator(".ftx-progress li");
   assert.equal(await steps.count(),3);
   for(const {width,sidebar} of [
    {width:834,sidebar:280},
    {width:834,sidebar:360},
    {width:390,sidebar:0},
    {width:320,sidebar:0}
   ]){
    await page.setViewportSize({width,height:900});
    await page.waitForFunction(w=>innerWidth===w,width);
    const shell=sidebar ? await page.addStyleTag({
     content:`#app{margin-inline-start:${sidebar}px;width:calc(100% - ${sidebar}px)}`
    }) : null;
    try{
     for(const theme of ["light","dark"]){
      await page.evaluate(theme=>document.documentElement.dataset.apsMondayTheme=theme,theme);
      for(const largerText of [false,true]){
       const sizeOverride=largerText
        ? await page.addStyleTag({content:"#app .ftx-progress li{font-size:12px!important}"})
        : null;
       try{
        const layout=await steps.evaluateAll(items=>items.map(item=>{
         const text=[...item.childNodes].find(node=>node.nodeType===Node.TEXT_NODE&&node.textContent.trim());
         const range=document.createRange();
         range.selectNodeContents(text);
         const lines=[...range.getClientRects()].filter(rect=>rect.width>0);
         const bounds=item.getBoundingClientRect();
         return {label:text.textContent.trim(),fits:lines.length===1&&lines[0].left>=bounds.left-1&&lines[0].right<=bounds.right+1};
        }));
        assert.ok(layout.every(step=>step.fits),`request step labels at ${width}px with ${sidebar}px sidebar in ${theme}: ${JSON.stringify(layout)}`);
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
        checks+=2;
       }finally{
        await sizeOverride?.evaluate(style=>style.remove());
       }
      }
     }
    }finally{
     await shell?.evaluate(style=>style.remove());
    }
   }
   await page.evaluate(()=>delete document.documentElement.dataset.apsMondayTheme);
  }
  const iconSelector={dashboard:".ftx-kpi-icon",analytics:".ftx-viewtabs",requests:".ftx-stat-icon","new-request":".ftx-mode-icon",approvals:".ftx-stat-icon",lightfuels:".ftx-lf-grid",activity:".ftx-pulse-cell"}[section];
  assert.ok(await page.locator(iconSelector+" svg.ft3-lucide").count()>0,section+" renders native Lucide icons");checks++;
  assert.ok(await page.locator(iconSelector+" svg.ft3-lucide[data-app-icon]").count()>0,section+" uses shared AppIcon");
  assert.equal(await page.locator(".ft3-app-tab svg.ft3-lucide[data-app-icon]").count(),7);
  assert.equal(await page.locator('[data-action="ft3-signed-preflight"][data-slot="button"]').count(),1);
  assert.ok(await page.locator('[data-fueltrack-renderer="react"] [data-slot="button"]').count()>0,section+" uses shared Button");checks+=4;
  if(section==="approvals"){
   await mount("approvals",false,true);
   assert.equal(await page.locator('[data-action="ft3-approve"]').count(),0);
   assert.equal(await page.locator('[data-action="ft3-reject"]').count(),0);
   assert.match(await page.locator(".ftx-approvals").innerText(),/Saving decision/);
   checks+=3;
   await mount("approvals");
   assert.equal(await page.locator('[data-action="ft3-approve"]').count(),1);
   assert.equal(await page.locator('[data-action="ft3-reject"]').count(),1);
   await page.locator('[data-action="ft3-approve"]').first().click();
   assert.ok(await page.evaluate(()=>window.__ft02aActions.includes("ft3-approve")));
   checks+=3;
  }
  if(section==="lightfuels"){
   const historyRows=page.locator(".ftx-page-lightfuels .ftx-table tbody tr");
   const loadHistory=page.getByRole("button",{name:"Load History",exact:true});
   const hideHistory=page.getByRole("button",{name:"Hide History",exact:true});
   const ensureHistoryOpen=async()=>{if(await loadHistory.count())await loadHistory.click();await hideHistory.waitFor();};
   assert.equal(await historyRows.count(),0,"Completed history initially stays collapsed");
   assert.equal(await loadHistory.getAttribute("aria-expanded"),"false");
   await ensureHistoryOpen();
   assert.equal(await hideHistory.getAttribute("aria-expanded"),"true");
   assert.equal(await historyRows.count(),1,"Admin can load the verified completed row");
   await hideHistory.click();
   await loadHistory.waitFor();
   assert.equal(await historyRows.count(),0,"Hide history collapses the completed rows");
   await ensureHistoryOpen();
   checks+=5;
   // CP-FT3-LIGHTFUELS-APPROVE-42: Admins approve submitted requests from LightFuels.
   assert.match(await page.locator(".ftx-approval-list").innerText(),/Approval Requestor[\s\S]*Pending approval/);
   await page.locator(".ftx-approval-toggle").click();
   assert.equal(await page.locator('.ftx-approval-list [data-action="ft3-approve"][data-id="'+ids[0]+'"]').count(),1);
   assert.equal(await page.locator('.ftx-approval-list [data-action="ft3-reject"][data-id="'+ids[0]+'"]').count(),1);
   assert.equal(await page.locator('.ftx-approval-list #ft3-reason-'+ids[0]).count(),1);
   if(process.env.FT02A_SHOT)await page.screenshot({path:process.env.FT02A_SHOT,fullPage:true});
   checks+=4;
   assert.equal(await page.locator('[data-action="ft3-mark-refueled"]').count(),1);
   assert.equal(await page.locator('[data-action="ft3-open-receipt"]').count(),1);
   assert.equal(await page.locator(".ftx-lf-note").count(),0,"Admin can process every full queue row");
   assert.equal(await page.locator(".ftx-page-lightfuels .ftx-table tbody").getByText("Owner or Admin only",{exact:true}).count(),0,"Admin can access every full receipt row");
   assert.equal(await page.locator('[data-action="ft3-attach-receipt"]').count(),1);
   assert.equal(await page.locator(".ftx-lf-card").count(),2);
   await page.locator("#ft3-light-search").fill("Site delivery");
   assert.equal(await page.locator(".ftx-lf-card").count(),1);
   await page.locator("#ft3-light-search").clear();
   assert.equal(await page.locator(".ftx-lf-card").count(),2);checks+=2;
   await page.locator('[data-action="ft3-mark-refueled"]').first().click();
   assert.ok(await page.evaluate(()=>window.__ft02aActions.includes("ft3-mark-refueled")));
   checks+=3;
   await mount("lightfuels",true);
   assert.equal(await page.locator("#ft3-refuel-details-form").count(),1);
   for(const width of [320,390,768,1440]) {
    await page.setViewportSize({width,height:900});
    for(const theme of ["light","dark"]) {
     await page.evaluate(theme=>document.documentElement.dataset.apsMondayTheme=theme,theme);
     for(const [selector,count,min] of [
       [".ftx-dialog-foot button",2,44],
       ["[data-action=ft3-refuel-amount]",6,width<=520?44:36],
       ["[data-action=ft3-refuel-liters]",6,width<=520?44:36],
     ]) {
      const sizes=await page.locator(selector).evaluateAll(items=>items.map(item=>{
       const {width,height,right}=item.getBoundingClientRect();return {width,height,right};
      }));
      assert.equal(sizes.length,count);
      assert.ok(sizes.every(item=>Math.abs(item.width-sizes[0].width)<=1&&item.height>=min&&item.right<=width+1),JSON.stringify({width,theme,selector,sizes}));
     }
    }
   }
   await page.evaluate(()=>delete document.documentElement.dataset.apsMondayTheme);

   assert.match(await page.locator(".ft3-refuel-dialog .ftx-purpose").innerText(),/Container test purpose/);checks++;
   assert.equal(await page.locator('[data-ft3-receipt="'+ids[2]+'"]').count(),1);
   assert.equal(await page.locator("#ft3-refuel-amount").count(),1);
   assert.equal(await page.locator("#ft3-refuel-liters").count(),1);
   assert.equal(await page.locator("#ft3-refuel-photo").count(),1);
   await page.locator("#ft3-refuel-amount").fill("500");
   await page.locator("#ft3-refuel-liters").fill("10");
   const photo=page.locator("#ft3-refuel-photo");
   assert.equal(await photo.evaluate(input=>input.required),true,"nonbootstrap requires receipt image");
   assert.equal(await page.locator("#ft3-refuel-details-form").evaluate(form=>form.checkValidity()),false,"numeric values and no receipt cannot submit");
   await photo.setInputFiles({name:"receipt.png",mimeType:"image/png",buffer:Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIW2O8e/D/PwAH9wP8e/0iAwAAAABJRU5ErkJggg==","base64")});
   assert.equal(await page.locator("#ft3-refuel-details-form").evaluate(form=>form.checkValidity()),true,"valid selected file unlocks native submission validation");

   checks+=5;
   // CP-FT-DELETE-01A.6: disposable UI-only confirmation coverage; no backend is connected.
   let deleteConfirm={ids:[ids[1]]};
   await mount("lightfuels",false,false,[],deleteConfirm);
   assert.equal(await page.locator('[role="alertdialog"]').count(),1);
   assert.match(await page.locator('[role="alertdialog"]').innerText(),/Permanently delete this request/);
   await page.locator('[data-action="ft3-delete-cancel"]').click();
   assert.ok(await page.evaluate(()=>window.__ft02aActions.includes("ft3-delete-cancel")));
   deleteConfirm=null;await mount("lightfuels",false,false,[],deleteConfirm);
   assert.equal(await page.locator('[role="alertdialog"]').count(),0);
   deleteConfirm={ids:[ids[1],ids[3]]};await mount("lightfuels",false,false,[],deleteConfirm);
   assert.match(await page.locator('[role="alertdialog"]').innerText(),/Permanently delete 2 requests/);
   await page.locator('[data-action="ft3-delete-cancel"]').click();
   assert.ok(await page.evaluate(()=>window.__ft02aActions.filter(name=>name==="ft3-delete-cancel").length>=2));
   deleteConfirm=null;await mount("lightfuels",false,false,[],deleteConfirm);
   assert.equal(await page.locator('[role="alertdialog"]').count(),0);
   checks+=8;
   let selectedIds=[];
   const takeSelectionEvents=()=>page.evaluate(()=>window.__ft02aSelectionEvents.splice(0));
   await mount("lightfuels",false,false,selectedIds);
   await page.getByRole("button",{name:"Select",exact:true}).click();
   const queueSelection=page.locator('input[data-ft3-delete-select][data-id="'+ids[1]+'"]');
   await queueSelection.click();
   assert.deepEqual(await takeSelectionEvents(),[{requestId:ids[1],checked:true}]);
   selectedIds=[ids[1]];
   await mount("lightfuels",false,false,selectedIds);
   assert.equal(await queueSelection.isChecked(),true);
   assert.match(await page.locator('[data-action="ft3-delete-selected"]').innerText(),/Delete \(1\)/);
   await ensureHistoryOpen();
   const completedSelection=page.locator('input[data-ft3-delete-select][data-id="'+ids[3]+'"]');
   await completedSelection.click();
   assert.deepEqual(await takeSelectionEvents(),[{requestId:ids[3],checked:true}]);
   selectedIds=[ids[1],ids[3]];
   await mount("lightfuels",false,false,selectedIds);
   assert.equal(await completedSelection.isChecked(),true);
   assert.match(await page.locator('[data-action="ft3-delete-selected"]').innerText(),/Delete \(2\)/);
   await queueSelection.click();
   assert.deepEqual(await takeSelectionEvents(),[{requestId:ids[1],checked:false}]);
   selectedIds=[ids[3]];
   await mount("lightfuels",false,false,selectedIds);
   assert.equal(await queueSelection.isChecked(),false);
   assert.match(await page.locator('[data-action="ft3-delete-selected"]').innerText(),/Delete \(1\)/);
   checks+=12;
   // Request-owner acceptance: actions are visible only on personal rows; Admin deletion controls stay absent.
   await mount("lightfuels",false,false,[],null,"User");
   assert.equal(await page.getByRole("list",{name:"Refueling queue"}).count(),1);
   assert.equal(await page.locator(".ftx-lf-card").count(),3,"owner retains shared active rows");
   await ensureHistoryOpen();
   assert.equal(await page.locator(".ftx-page-lightfuels .ftx-table tbody tr").count(),2,"owner retains shared completed rows");
   assert.equal(await page.locator('[data-action="ft3-mark-refueled"]').count(),1);
   assert.equal(await page.locator('[data-action="ft3-open-receipt"]').count(),1);
   assert.equal(await page.locator(".ftx-lf-note").count(),1,"peer request remains visible but cannot be processed");
   assert.equal(await page.locator(".ftx-page-lightfuels .ftx-table tbody").getByText("Owner or Admin only",{exact:true}).count(),1,"peer receipt remains visible but cannot be accessed");
   const peerReceiptRow=page.locator(".ftx-page-lightfuels .ftx-table tbody tr").filter({hasText:"Approval Requestor"});
   assert.equal(await peerReceiptRow.count(),1);
   assert.equal(await peerReceiptRow.locator("[data-action],a").count(),0,"peer receipt cannot be opened, attached, verified or deleted");
   assert.equal(await page.locator('[data-action="ft3-attach-receipt"]').count(),1,"owner receipt actions remain available");
   assert.equal(await page.locator('[data-action="ft3-approve"],[data-action="ft3-reject"]').count(),0);
   assert.equal(await page.locator('[data-action="ft3-delete-one"],[data-action="ft3-delete-selected"],[data-ft3-delete-select]').count(),0);
   await page.locator('[data-action="ft3-mark-refueled"]').click();
   assert.ok(await page.evaluate(()=>window.__ft02aActions.includes("ft3-mark-refueled")));
   await mount("lightfuels",true,false,[],null,"User");
   assert.equal(await page.locator("#ft3-refuel-details-form").count(),1,"owner can enter own refueling and receipt details");
   await mount("lightfuels",true,false,[],null,"User",ids[0]);
   assert.equal(await page.locator("[data-ft3-refuel-overlay]").count(),0,"peer request cannot open the refueling dialog");
   await mount("lightfuels",true,false,[],null,"User",ids[2]);
   assert.equal(await page.locator('[data-ft3-receipt="'+ids[2]+'"]').count(),1);
   assert.equal(await page.locator('[data-action="ft3-delete-one"],[data-action="ft3-delete-selected"]').count(),0);
   await mount("new-request",false,false,[],null,"User");
   assert.equal(await page.locator(".ftx-receipt-link:visible").count(),1,"owner sees receipt workflow link in active request form");
   await mount("lightfuels",false,false,[],null,"User");
   await ensureHistoryOpen();
   await responsive("lightfuels-user");
   checks+=19;
  }
  if(section==="activity"){assert.equal(await page.locator("#ft3-activity-search").count(),1);assert.equal(await page.locator('[data-action="ft3-activity-filter"]').count(),5);assert.equal(await page.locator('[data-action="ft3-activity-expand"]').count(),1);assert.equal(await page.locator('[data-action="ft3-activity-export"]').count(),1);await page.locator('[data-action="ft3-activity-filter"][data-type="approved"]').click();assert.ok(await page.evaluate(()=>window.__ft02aActions.includes("ft3-activity-filter")));checks+=5;}
  if(section==="analytics"){
   // Reproduce the real CRM reference shell, including its existing decorative overrides.
   await page.setViewportSize({width:855,height:900});
   for(const padding of ["0 15px","0"]){
    const fit=await page.evaluate(padding=>{
     const app=document.querySelector("#app"),host=document.querySelector("#fueltrack-react-host");
     const previous=app.getAttribute("style"),hostClass=host.getAttribute("class");
     try{
      host.classList.add("aps-app-reference");
      Object.assign(app.style,{marginLeft:"280px",width:"calc(100% - 280px)",padding,boxSizing:"border-box"});
      const analytics=document.querySelector(".ftx-page-analytics"),hero=analytics.querySelector(".ftx-head"),toolbar=analytics.querySelector(".ftx-head-actions");
      const bounds=hero.getBoundingClientRect();
      const controls=[...hero.querySelectorAll("button")].map(button=>{
       const rect=button.getBoundingClientRect();
       return rect.width>0&&rect.left>=bounds.left&&rect.right<=bounds.right&&button.scrollWidth<=button.clientWidth+1;
      });
      return {viewport:innerWidth,document:document.documentElement.scrollWidth,content:analytics.clientWidth,track:analytics.getBoundingClientRect().width,hero:[hero.clientWidth,hero.scrollWidth],toolbar:[toolbar.clientWidth,toolbar.scrollWidth],decoration:getComputedStyle(hero,"::after").content,controls};
     }finally{
      if(previous===null)app.removeAttribute("style");else app.setAttribute("style",previous);
      if(hostClass===null)host.removeAttribute("class");else host.setAttribute("class",hostClass);
     }
    },padding);
    assert.ok(fit.content>=450&&fit.content<=575,JSON.stringify(fit));
    assert.ok(["none","normal"].includes(fit.decoration),JSON.stringify(fit));
    assert.ok(fit.track<=fit.content+1,JSON.stringify(fit));
    assert.equal(fit.document,fit.viewport,JSON.stringify(fit));
    assert.equal(fit.hero[1],fit.hero[0],JSON.stringify(fit));
    assert.equal(fit.toolbar[1],fit.toolbar[0],JSON.stringify(fit));
    assert.deepEqual(fit.controls,[true,true],JSON.stringify(fit));
    checks+=7;
   }
  }
  await responsive(section);
 }
 assert.deepEqual(pageErrors,[],"no browser page errors");assert.deepEqual(consoleErrors,[],"no browser console errors");checks+=2;
 console.log(JSON.stringify({acceptance:"CP-FT-REACT-02A",result:"PASS",checks,sections:7,responsivePresentations:36,constrainedShellPresentations:2,viewportWidths:[1440,768,390,360],productionRecordsCreated:0,pageErrors,consoleErrors}));
}finally{await browserInstance.close();await new Promise((resolveClose,rejectClose)=>server.close(error=>error?rejectClose(error):resolveClose()));}
