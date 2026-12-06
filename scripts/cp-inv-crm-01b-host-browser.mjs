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
  assert.deepEqual(errors,[]);
  console.log('PASS: actual packaged native renderer, CSP, workspace and signed-state fixture, shell remount and disposal');
}finally{await browser?.close();await new Promise(r=>server.close(r));}
