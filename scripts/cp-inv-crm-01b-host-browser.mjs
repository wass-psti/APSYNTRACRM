import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {chromium} from 'playwright';
const root=resolve('.cloudflare-build');
const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.txt':'text/plain','.svg':'image/svg+xml'};
const server=createServer(async(req,res)=>{
  try {
    const pathname=new URL(req.url,'http://localhost').pathname;
    if(pathname==='/harness'){const html=await readFile(resolve(root,'APSYNTRACRM/index.html'),'utf8');const csp=html.match(/<meta http-equiv="Content-Security-Policy" content="[^"]+"\/>/)[0];res.writeHead(200,{'Content-Type':'text/html'}).end('<!doctype html><html lang="en"><head>'+csp+'</head><body><div id="host"></div></body></html>');return;}
    let path=resolve(root,'.'+decodeURIComponent(pathname));
    if(!path.startsWith(root+sep)){res.writeHead(404).end();return;}
    if((await stat(path)).isDirectory())path=resolve(path,'index.html');
    res.writeHead(200,{'Content-Type':mime[extname(path)]??'application/octet-stream'}).end(await readFile(path));
  }catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try {
  browser=await chromium.launch({headless:true});
  const page=await browser.newPage({viewport:{width:1200,height:900}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'&&/Content Security Policy|violat/i.test(m.text()))errors.push(m.text());});
  await page.goto('http://127.0.0.1:'+server.address().port+'/harness');
  const results=await page.evaluate(async()=>{
    const {syncInventory}=await import('/APSYNTRACRM/frontend/inventory-host.js');
    const {WORK_MANAGEMENT_WORKSPACE_ID}=await import('/APSYNTRACRM/frontend/workspace-identity.js');
    const auth={isSignedIn:true,userId:'fixture-user'};
    const container=document.querySelector('#host');
    const scope={container,auth,userId:auth.userId,workspaceId:WORK_MANAGEMENT_WORKSPACE_ID};
    window.inventoryHarness={syncInventory,scope,auth};
    const foreign=await syncInventory({...scope,workspaceId:'foreign'});
    const unsigned=await syncInventory({...scope,auth:{isSignedIn:false,userId:auth.userId}});
    const mounted=await syncInventory(scope);
    return {foreign,unsigned,mounted};
  });
  assert.deepEqual(results,{foreign:false,unsigned:false,mounted:true});
  await page.getByRole('heading',{name:'Dashboard',exact:true}).waitFor();
  await page.evaluate(()=>document.documentElement.setAttribute('data-aps-monday-theme','dark'));
  await page.locator('[data-theme="dark"]').waitFor();
  await page.getByRole('button',{name:'Inventory',exact:true}).click();
  await page.getByRole('textbox',{name:'Search stock'}).fill('LAB-0231');
  assert.equal(await page.getByRole('row').count(),3);
  await page.evaluate(async()=>{const {syncInventory,scope}=window.inventoryHarness;await syncInventory(scope);});
  assert.equal(await page.getByRole('textbox',{name:'Search stock'}).inputValue(),'LAB-0231');
  await page.evaluate(()=>document.documentElement.setAttribute('data-aps-monday-theme','light'));
  await page.locator('[data-theme="light"]').waitFor();
  assert.equal(await page.getByRole('textbox',{name:'Search stock'}).inputValue(),'LAB-0231');
  await page.evaluate(async()=>{const {syncInventory,auth,scope}=window.inventoryHarness;auth.isSignedIn=false;await syncInventory(scope);});
  assert.equal(await page.locator('#host').evaluate(x=>x.shadowRoot.childNodes.length),0);
  await page.evaluate(async()=>{const {syncInventory,auth,scope}=window.inventoryHarness;auth.isSignedIn=true;await syncInventory(scope);});
  await page.getByRole('heading',{name:'Dashboard',exact:true}).waitFor();
  // Model actual CRM content widths, not only the full browser viewport.
  for (const [width, hostWidth, direction] of [[1440,1068,'row'],[820,513,'column'],[390,366,'column']]) {
    await page.setViewportSize({width,height:900});
    await page.locator('#host').evaluate((node,w)=>{node.style.width=w+'px';},hostWidth);
    const layout=await page.locator('.inventory-root').evaluate(node=>({width:node.clientWidth,scroll:node.scrollWidth,direction:getComputedStyle(node.firstElementChild).flexDirection}));
    assert.equal(layout.width,hostWidth);
    assert.equal(layout.direction,direction);
    assert.ok(layout.scroll<=layout.width,'Dashboard overflow at host width '+hostWidth);
    await page.getByRole('button',{name:'Inventory',exact:true}).click();
    assert.equal(await page.locator('[data-mobile-stock]:visible').count(),direction==='column'?7:0);
    assert.equal(await page.locator('.inventory-root').evaluate(node=>node.scrollWidth<=node.clientWidth),true);
    await page.getByRole('button',{name:'Dashboard',exact:true}).click();
  }
  await page.setViewportSize({width:1440,height:900});
  await page.locator('#host').evaluate(node=>{node.style.width='1068px';});
  // Capture browser-level request methods for native synthetic operations.
  const requests=[];
  const observe=request=>requests.push({method:request.method(),path:new URL(request.url()).pathname});
  page.on('request',observe);
  const go=name=>page.getByRole('button',{name,exact:true}).click();
  const fill=(label,value)=>page.getByLabel(label,{exact:true}).fill(value);
  await go('Locations');
  for (const [label,value] of Object.entries({Warehouse:'QA warehouse',Storeroom:'Stores',Area:'Electrical',Bin:'QA-01'})) await fill(label,value);
  await go('Add location');
  await go('Inventory');await go('New item');
  await page.getByLabel('Warehouse / location').selectOption({label:'WASS · QA warehouse / Stores / Electrical / QA-01'});
  for (const [label,value] of Object.entries({SKU:'QA-EVIDENCE-001','Item name':'QA relay',Category:'Electrical',Unit:'pcs','Minimum stock':'2','Demo unit cost (PHP)':'100'})) await fill(label,value);
  await go('Save item');await page.getByText('QA relay',{exact:true}).first().waitFor();
  await page.getByRole('row').filter({hasText:'QA-EVIDENCE-001'}).getByRole('button',{name:'View'}).click();
  await go('Edit item');await fill('Item name','QA relay updated');await go('Save item');
  await go('Stock Movements');await page.getByLabel('Stock record').selectOption({label:'WASS · QA-EVIDENCE-001 · QA relay updated'});
  for (const [kind,qty,balance] of [['Stock in','10','0 → 10'],['Stock out','3','10 → 7'],['Positive adjustment','2','7 → 9'],['Negative adjustment','1','9 → 8']]) {
    await page.getByLabel('Movement type').selectOption(kind);await fill('Quantity',qty);await fill('Reason','QA evidence');await go('Record movement');await page.getByText(balance,{exact:true}).waitFor();
  }
  await go('Transfers');await page.getByLabel('Source / item').selectOption('7');await page.getByLabel('Destination warehouse').selectOption('psti-lab');await fill('Quantity','30');await go('Submit demo request');await go('Approve demo');await go('Dispatch');
  for(const qty of ['10','20']){await fill('Receive quantity',qty);await go('Receive');}
  await page.getByText('Received',{exact:true}).waitFor();
  await go('Requisitions');await page.getByLabel('Stock record').selectOption('1');await fill('Quantity','4');await fill('Department','IT QA');await fill('Purpose','Evidence');await go('Submit requisition');await go('Approve request');await fill('Issue quantity','4');await go('Issue');await fill('Return quantity','4');await go('Return');await page.getByText('Returned',{exact:true}).waitFor();
  await go('Purchasing');await page.getByRole('tab',{name:'Receiving'}).click();await fill('Receive purchase quantity','25');await go('Receive purchase');await page.getByText('Partially received',{exact:true}).waitFor();
  await go('Reports');await page.getByRole('tab',{name:'Valuation'}).click();
  const download=page.waitForEvent('download');await go('Export report CSV');assert.equal((await download).suggestedFilename(),'inventory-valuation-demo.csv');
  page.off('request',observe);
  assert.deepEqual(requests,[],'Synthetic native operations must not perform network requests');
  console.log('PASS: constrained CRM host layout and method-level synthetic transaction trace '+JSON.stringify(requests));
  assert.deepEqual(errors,[]);
  console.log('PASS: actual packaged native renderer, CSP, workspace and signed-state fixture, shell remount and disposal');
}finally{await browser?.close();await new Promise(r=>server.close(r));}
