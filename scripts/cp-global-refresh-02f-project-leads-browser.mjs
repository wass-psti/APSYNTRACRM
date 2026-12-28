import assert from "node:assert/strict";
import {createServer} from "vite";
import {chromium} from "playwright";
import {fileURLToPath} from "node:url";

const server=await createServer({configFile:fileURLToPath(new URL("../vite.config.js",import.meta.url)),logLevel:"error",server:{host:"127.0.0.1",port:0,strictPort:false}});
let browser;
try{
 await server.listen();
 const url="http://127.0.0.1:"+server.httpServer.address().port+"/__project_leads_quiet.html";
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined,args:["--no-sandbox","--disable-dev-shm-usage"]});
 for(const width of [390,1440])for(const theme of ["light","dark"]){
  const page=await browser.newPage({viewport:{width,height:900},isMobile:width===390,hasTouch:width===390,colorScheme:theme});
  const errors=[];page.on("pageerror",error=>errors.push(error.message));
  await page.route(url,route=>route.fulfill({contentType:"text/html",body:'<!doctype html><html data-aps-monday-theme="'+theme+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="app"><div class="shell"><main class="main"><div id="project-leads-native-host"></div></main></div></div></body></html>'}));
  await page.route("**/favicon.ico",route=>route.fulfill({status:204,body:""}));
  await page.goto(url);
  await page.evaluate(async()=>{
   const {createProjectLeadsHostSync}=await import("/frontend/project-leads-host.js");
   const {WORK_MANAGEMENT_WORKSPACE_ID:workspaceId}=await import("/frontend/workspace-identity.js");
   const userId="11111111-1111-4111-8111-111111111111",actor={id:"22222222-2222-4222-8222-222222222222",role:"viewer",commercial:false};
   const rows=Array.from({length:75},(_,i)=>({id:"33333333-3333-4333-8333-"+String(i+1).padStart(12,"0"),leadNo:"PL-"+(i+1),name:"Fixture lead "+(i+1),client:{name:"Fixture client"},assignees:[],stage:{label:"Engineering",key:"engineering"},priority:"Normal",updatedAt:"2026-12-01",dueDate:"2026-12-31"}));
   const calls=[];let fail=null;
   const api={rpc:async(name,args)=>{
    calls.push({name,args});
    if(name==="project_leads_team_v1")throw Object.assign(Error("Fixture unavailable"),{code:"PGRST202"});
    if(!["project_leads_registry_v1","project_leads_registry_filtered_v1"].includes(name))throw Error("Unexpected RPC "+name);
    if(fail)throw fail;
    const start=args.p_cursor_id?rows.findIndex(row=>row.id===args.p_cursor_id)+1:0;
    const items=rows.slice(start,start+args.p_limit).map(row=>structuredClone(row));
    const last=items.at(-1);
    return {contract:"project-leads-registry-v1",workspaceId,crmUserId:userId,actor,items,nextCursor:start+items.length<rows.length?{id:last.id,updatedAt:last.updatedAt}:null};
   }};
   const sync=createProjectLeadsHostSync({lifecycleEnabled:false});
   if(!await sync({container:document.querySelector("#project-leads-native-host"),auth:{isSignedIn:true,userId},api,workspaceId}))throw Error("Host not ready");
   window.fixture={rows,calls,refresh:()=>sync.refreshQuiet({userId,workspaceId}),setFail:value=>fail=value};
  });
  await page.getByText("Fixture lead 1",{exact:true}).waitFor();
  await page.getByRole("button",{name:"Next page"}).click();
  await page.getByText("Fixture lead 26",{exact:true}).waitFor();
  await page.getByRole("textbox",{name:"Search"}).fill("Unapplied query");
  const result=await page.evaluate(async()=>{
   const fixture=window.fixture,root=document.querySelector("[data-pl-react-root]"),scroll=root.querySelector(".pl-table-scroll"),input=root.querySelector(".pl-controls input"),row=scroll.querySelector("tbody tr");
   const frames=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
   const beforeFocus=fixture.calls.length;
   if(await fixture.refresh()!==false||fixture.calls.length!==beforeFocus)throw Error("Active search was not deferred");
   scroll.focus({preventScroll:true});await document.fonts.ready;await frames();
   scroll.scrollLeft=Math.min(100,scroll.scrollWidth-scroll.clientWidth);await frames();
   const snapshot=()=>({input:input.value,focus:document.activeElement===scroll,scroll:scroll.scrollLeft,sameRow:row===scroll.querySelector("tbody tr"),sameInput:input===root.querySelector(".pl-controls input"),text:row.textContent});
   const initial=snapshot();let mutations=0;
   const observer=new MutationObserver(records=>{mutations+=records.length});
   observer.observe(root,{subtree:true,childList:true,attributes:true,characterData:true});
   const callsBefore=fixture.calls.length;
   for(let i=0;i<20;i++)if(await fixture.refresh()!==false)throw Error("Unchanged refresh applied");
   await frames();const unchanged=snapshot(),quietMutations=mutations;
   fixture.rows[25].name="Fixture lead 26 updated";
   if(!await fixture.refresh())throw Error("Changed refresh did not apply");
   await frames();const changed=snapshot(),reads=fixture.calls.slice(callsBefore);
   observer.disconnect();
   fixture.setFail(Object.assign(Error("Busy"),{status:503}));
   let transient=false;try{await fixture.refresh()}catch{transient=true;}
   const retained=row.textContent.includes("updated");
   fixture.setFail(Object.assign(Error("Denied"),{code:"42501"}));await fixture.refresh();await frames();
   return {initial,unchanged,changed,quietMutations,reads,transient,retained,denied:!root.querySelector("tbody tr")&&root.querySelector("[role=alert]")?.textContent.includes("unavailable")};
  });
  assert.deepEqual(result.unchanged,result.initial);
  assert.equal(result.quietMutations,0);
  assert.equal(result.initial.input,"Unapplied query");assert.equal(result.initial.focus,true);
  assert.equal(result.changed.text,result.initial.text.replace("Fixture lead 26","Fixture lead 26 updated"));
  assert.deepEqual({...result.changed,text:result.initial.text},result.initial);
  assert.equal(result.reads.length,21);
  assert.ok(result.reads.every(({name,args})=>name==="project_leads_registry_v1"&&args.p_limit===25&&args.p_query===""&&args.p_cursor_id.endsWith("000000000025")));
  assert.equal(result.transient,true);assert.equal(result.retained,true);assert.equal(result.denied,true);
  assert.deepEqual(errors,[]);
  console.log("PROJECT_LEADS_QUIET_REFRESH_BROWSER_PASS "+JSON.stringify({width,theme,unchanged:20,changed:1,reads:21,quietMutations:0,scrollFocusDraftAndPagePreserved:true,transientRetained:true,denialCleared:true}));
  await page.close();
 }
}finally{await browser?.close();await server.close();}
