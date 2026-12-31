/** CP-FRT-PARITY-02A: actual batch form, no backend or production writes. */
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { chromium } from "playwright";

const root=resolve(".");
const server=createServer(async (request,response)=>{
  const path=new URL(request.url,"http://localhost").pathname;
  if(path==="/")return response.writeHead(200,{"Content-Type":"text/html"}).end('<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><main id="batch"></main></body></html>');
  try{
    const file=resolve(root,"."+path);
    if(!file.startsWith(root+sep)||!path.startsWith("/frontend/"))return response.writeHead(404).end();
    response.writeHead(200,{"Content-Type":"text/javascript"}).end(await readFile(file));
  }catch{if(!response.headersSent)response.writeHead(404).end();}
});
let browser;
try{
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  const origin="http://127.0.0.1:"+server.address().port;
  browser=await chromium.launch({headless:true,...(process.env.BROWSER?{executablePath:process.env.BROWSER}:{})});
  for(const viewport of [{width:1280,height:900},{width:390,height:844}]){
    for(const colorScheme of ["light","dark"]){
      const page=await browser.newPage({viewport,colorScheme});
      await page.goto(origin);
      await page.evaluate(async()=>{
        const api=await import("/frontend/frt-liquidation-batch-ui.js");
        const batch=document.querySelector("#batch");
        const candidates=[0,1].map(i=>({
          request:{requestId:"33333333-3333-4333-8333-33333333333"+i,title:"Fixture "+i},
          snapshot:{requestedAmount:"100.00",spentAmount:"0.00",remainingAmount:"100.00",
            reconciliationState:"NOT_SUBMITTED",submissionCount:0,items:[],detailVersion:1,attachments:[]}
        }));
        batch.innerHTML=api.renderFRTBatchLiquidationForm(candidates);
        api.enhanceFRTBatchLiquidationForm(batch);
        window.collectDraft=async()=>Promise.all(api.collectFRTBatchLiquidationForm(batch).map(async item=>({
          requestId:item.requestId,files:await Promise.all(item.files.map(async file=>({
            name:file.name,text:await file.text()
          })))
        })));
        window.setBusy=busy=>api.setFRTBatchLiquidationBusy(batch,busy);
      });
      const cards=page.locator("[data-frt-batch-request-card]");
      const common=page.locator("[data-frt-batch-shared-input]");
      const status=page.locator("[data-frt-batch-shared-status]");
      const shared={name:"shared.pdf",mimeType:"application/pdf",buffer:Buffer.from("shared original bytes")};
      const own={name:"own.pdf",mimeType:"application/pdf",buffer:Buffer.from("own original bytes")};
      await common.setInputFiles(shared);
      await cards.first().locator("[data-frt-liquidation-files]").setInputFiles(own);
      assert.match(await status.innerText(),/2 included request/);
      await cards.last().locator("[data-frt-batch-include]").uncheck();
      assert.match(await status.innerText(),/1 included request/);
      let result=await page.evaluate(()=>window.collectDraft());
      assert.deepEqual(result.map(x=>x.files),[[{name:"own.pdf",text:"own original bytes"},{name:"shared.pdf",text:"shared original bytes"}]]);
      await cards.last().locator("[data-frt-batch-include]").check();
      result=await page.evaluate(()=>window.collectDraft());
      assert.deepEqual(result.map(x=>x.files),[
        [{name:"own.pdf",text:"own original bytes"},{name:"shared.pdf",text:"shared original bytes"}],
        [{name:"shared.pdf",text:"shared original bytes"}]
      ]);
      await common.setInputFiles({name:"unknown.txt",mimeType:"text/plain",buffer:Buffer.from("invalid")});
      assert.match(await status.innerText(),/Choose images or PDFs/);
      assert.deepEqual(await page.evaluate(()=>window.collectDraft()),result,"Invalid selection must retain the draft");
      await page.evaluate(()=>window.setBusy(true));
      assert.equal(await common.isEnabled(),false);
      assert.equal(await page.getByRole("button",{name:"Remove shared document shared.pdf"}).isEnabled(),false);
      await page.evaluate(()=>window.setBusy(false));
      await page.getByRole("button",{name:"Remove shared document shared.pdf"}).click();
      assert.deepEqual((await page.evaluate(()=>window.collectDraft())).map(x=>x.files),[[{name:"own.pdf",text:"own original bytes"}],[]]);
      await page.close();
      console.log("PASS",viewport.width,colorScheme,"shared input, per-request bytes, exclusion, validation, busy and removal");
    }
  }
}finally{await browser?.close();server.close();}
