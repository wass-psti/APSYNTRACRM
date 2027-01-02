import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createServer as createVite} from 'vite';
import {chromium} from 'playwright';

// Real editor modules and signed disposable API, isolated from the CRM host.
export async function verifyOrderEditorBrowser({auth,api,workspace,sql}) {
 const html=`<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/frontend/apsyntra-styles.bundle.css"><body><div id="app"><main id="host"></main></div><script type="module">
import {OrderIntakeRegistryClient} from '/frontend/order-intake-registry-client.js';
import {orderEditorDraft,orderEditorMarkup,updateOrderEditorPreview,createOrderEditorSave} from '/frontend/order-intake-editor.js';
const auth={isSignedIn:true,userId:'browser-fixture',authorized:async(path,options)=>{const r=await fetch(path,options);const data=await r.json();if(!r.ok)throw Object.assign(Error(data.message),{status:r.status});return data;}};
const api={rpc:(name,body)=>auth.authorized('/rest/v1/rpc/'+name,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})};
const client=new OrderIntakeRegistryClient({auth,api,workspaceId:${JSON.stringify(workspace)}});
const host=document.querySelector('#host');
function open(row=null){
 const save=createOrderEditorSave({client,row});
 host.innerHTML='<section class="oi-editor-modal"><h1>'+ (row?'Edit purchase order':'New purchase order')+'</h1><form>'+orderEditorMarkup(orderEditorDraft(row))+'<button type="submit">Save</button></form></section>';
 const form=host.querySelector('form');updateOrderEditorPreview(form);
 form.addEventListener('input',()=>updateOrderEditorPreview(form));
 form.addEventListener('submit',async e=>{
  e.preventDefault();const button=form.querySelector('button');button.disabled=true;
  try{const result=await save(Object.fromEntries(new FormData(form)));host.innerHTML='<p role="status">Saved revision '+result.revision+'</p><button type="button">Edit</button>';host.querySelector('button').onclick=()=>open(result);}
  catch(error){form.querySelector('[data-oi-editor-error]').textContent=error.message;button.disabled=false;}
 });
}
open();
</script></body></html>`;
 const vite=await createVite({configFile:false,server:{middlewareMode:true,hmr:false},appType:'custom'});
 const server=createServer((req,res)=>{
  if(req.url==='/__editor'){res.writeHead(200,{'content-type':'text/html','cache-control':'no-store'});res.end(html);return;}
  vite.middlewares(req,res,()=>{res.writeHead(404);res.end();});
 });
 let browser;
 try{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  browser=await chromium.launch({headless:true});
  const page=await browser.newPage({viewport:{width:390,height:844}});
  page.setDefaultTimeout(10000);
  let writes=0,createdId;const errors=[],createAttempts=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/rest/v1/**',async route=>{
   const url=new URL(route.request().url());
   try{
    const name=url.pathname.split('/').at(-1);
    const result=url.pathname.includes('/rpc/')?await api.rpc(name,route.request().postDataJSON()):await auth.authorized(url.pathname+url.search);
    if(url.pathname.includes('/rpc/')){
     writes++;
     if(writes<=2){
      createAttempts.push({name,body:route.request().postDataJSON(),id:result.id});
      // The actual disposable signed write completed; deliberately lose only its response.
      if(writes===1){createdId=result.id;await route.abort('failed');return;}
     }
    }
    await route.fulfill({json:result});
   }catch(error){await route.fulfill({status:error.status||500,json:{message:error.message}});}
  });
  await page.goto('http://127.0.0.1:'+server.address().port+'/__editor');
  const poNumber='CP03-BROWSER-'+Date.now();
  const poCount=()=>sql("select count(*) from order_intake_registry where po_number='"+poNumber+"'");
  assert.equal(poCount(),'0');
  const form=page.locator('#host form');
  await form.waitFor({state:'visible'}).catch(error=>{throw Error('Editor form did not mount: '+JSON.stringify({pageErrors:errors,message:error.message}));});
  assert.deepEqual(errors,[]);
  const field=name=>form.locator('[name="'+name+'"]');
  await field('poNumber').fill(poNumber);
  for(const [name,value] of [['clientName','Browser client'],['company','Fixture'],['industry','Water'],['poDate','2026-11-24'],['dateReceived','2026-11-24'],['deliveryDate','2026-12-01'],['poAmount','112.00'],['procurementExpenses','5.00']])await field(name).fill(value);
  await field('currency').selectOption('PHP');
  const vat=page.locator('[name="vatRate"]');
  assert.equal(await vat.inputValue(),'');
  assert.equal(await page.locator('#oi-vat-rates option').count(),2);
  await vat.fill('12');
  const grossProfit=()=>form.locator('.oi-financial-preview-line').filter({has:page.getByText('Gross Profit',{exact:true})}).locator('strong');
  await grossProfit().filter({hasText:/^PHP 95\.00$/}).waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));
  await page.getByRole('button',{name:'Save',exact:true}).click();
  await page.waitForFunction(()=>Boolean(document.querySelector('[data-oi-editor-error]')?.textContent));
  assert.ok(createdId);
  assert.equal(poCount(),'1');
  await page.getByRole('button',{name:'Save',exact:true}).click();
  await page.getByText('Saved revision 1').waitFor();
  assert.equal(createAttempts.length,2);
  assert.deepEqual(createAttempts[1],createAttempts[0]);
  assert.equal(poCount(),'1');
  assert.equal(sql("select count(*) from order_intake_activity where order_id='"+createdId+"'"),'1');
  await page.getByRole('button',{name:'Edit',exact:true}).click();
  await field('poAmount').fill('224.00');
  await grossProfit().filter({hasText:/^PHP 195\.00$/}).waitFor();
  await page.getByRole('button',{name:'Save',exact:true}).click();
  await page.getByText('Saved revision 2').waitFor();
  assert.equal(writes,3);assert.ok(createdId);assert.equal(poCount(),'1');assert.equal(sql("select count(*) from order_intake_activity where order_id='"+createdId+"'"),'2');assert.deepEqual(errors,[]);
  console.log('PASS: signed Chromium editor create and edit, live VAT preview, mobile containment, two create attempts with identical key/body/ID after a lost response, exactly one created order and two activity rows after edit, zero page errors');
 }finally{await browser?.close();await vite.close();await new Promise(resolve=>server.close(resolve));}
}
