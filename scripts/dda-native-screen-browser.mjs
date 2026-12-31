import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const root = new URL('../frontend/apps/DailyDepartmentActivity/',import.meta.url);
const shellFiles = new Set(['dda-native-host.js','board/presentation/loading.js','organization/department-directory.js','worktracer-route.js','dda-release.js','workspace-identity.js']);
const files = new Set(['activity-screen.js','activity-screen.css','activity-model.js','activity-drafts.js','activity-controller.js','activity-repository.js','activity-runtime.js',...shellFiles]);
const server = createServer(async (req,res)=>{
  try {
    if(req.url==='/'){res.setHeader('Content-Type','text/html');res.end('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>DDA test fixture</title><link rel="stylesheet" href="/activity-screen.css?v=cp-dda-ui-08-20261204"><div id="host"></div></html>');return;}
    const file=new URL(req.url,'http://127.0.0.1').pathname.slice(1);
    if(!files.has(file)){res.writeHead(404).end();return;}
    res.setHeader('Content-Type',file.endsWith('.css')?'text/css':'text/javascript');
    const source=shellFiles.has(file)?
      new URL('../frontend/'+file,import.meta.url):new URL(file,root);
    res.end(await readFile(source));
  } catch {res.writeHead(500).end();}
});
await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
let browser;
try {
  browser=await chromium.launch({headless:true,chromiumSandbox:true,executablePath:process.env.CHROME_BIN||chromium.executablePath()});
  const page=await browser.newPage({viewport:{width:1280,height:900}});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('dialog',dialog=>dialog.accept());
  await page.goto('http://127.0.0.1:'+server.address().port);
  await page.evaluate(async()=>{
    const {createDdaHostSync}=await import('/dda-native-host.js');
    let snapshot={workspaceId:'fixture',revision:0,directory:{departments:[{id:'d',name:'Operations'}],people:[{id:'p',name:'Synthetic person',departmentId:'d'}],unassigned:[{id:'p2',name:'Unassigned fixture'}]},categories:[],records:[]};
    const receipts=new Map();
    const auth={isSignedIn:true,userId:'fixture-user'};
    const api={async rpc(name,args){
      if(name==='dda_snapshot_v1'){window.ddaSnapshotReads=(window.ddaSnapshotReads||0)+1;return structuredClone(snapshot);}
      if(name!=='dda_submit_v1')throw Error('Unknown RPC');
      let receipt=receipts.get(args.p_request_id);
      if(receipt)return structuredClone({...snapshot,...receipt,replayed:true});
      if(args.p_expected_revision!==snapshot.revision){
        receipt={rejectedRequestId:args.p_request_id,rejectionReason:'Revision conflict'};
      }else{
        // Mirror the network serialization boundary: server projections must not mutate the caller's command.
        const action=args.p_action,record=structuredClone(args.p_record);
        if(action==='save-activity'){
          const previous=snapshot.records.find(row=>row.id===record.id);
          if(snapshot.taskManagementEnabled){
            record.ownerId=record.ownerId??null;record.dueDate=record.dueDate??null;
            if(snapshot.multiTaskOwnersEnabled){record.ownerIds=record.ownerIds??(previous?.ownerIds??[]);record.ownerId=record.ownerIds[0]??null;}
            record.assignmentHistory=[...(previous?.assignmentHistory||[])];
            if(previous&&(previous.ownerId||previous.personId)!==(record.ownerId||record.personId))record.assignmentHistory.push({fromOwnerId:previous.ownerId||previous.personId,toOwnerId:record.ownerId||record.personId,recordedAt:'2026-12-10T00:00:00Z'});
          }
          snapshot.records=[...snapshot.records.filter(row=>row.id!==record.id),record];
        }
        else if(action==='delete-activity')snapshot.records=snapshot.records.filter(row=>row.id!==record.id);
        else if(action==='save-category')snapshot.categories=[...snapshot.categories.filter(row=>row.id!==record.id),record];
        else if(action==='save-department')snapshot.directory.departments=[...snapshot.directory.departments.filter(row=>row.id!==record.id),record];
        else if(action==='save-person'){snapshot.directory.people=[...snapshot.directory.people.filter(row=>row.id!==record.id).map(row=>record.isHead&&row.departmentId===record.departmentId?{...row,isHead:false}:row),record];snapshot.directory.unassigned=snapshot.directory.unassigned.filter(row=>row.id!==record.id);}
        else throw Error('Unknown command');
        snapshot.revision++;
        receipt={acknowledgedRequestId:args.p_request_id,acknowledgedRevision:snapshot.revision};
      }
      receipts.set(args.p_request_id,receipt);
      if(window.interruptNextSave){window.interruptNextSave=false;throw Error('Connection interrupted');}
      return structuredClone({...snapshot,...receipt});
    }};
    const sync=createDdaHostSync({load:()=>import('/activity-runtime.js')});
    window.syncFixture=()=>sync({container:document.querySelector('#host'),auth,api,workspaceId:'fixture',userId:'fixture-user',storage:localStorage});
    window.fixture={dispose:()=>sync()};
    window.enableTaskMetadataFixture=()=>{snapshot.taskManagementEnabled=true;};
    window.enableMultiOwnerFixture=()=>{snapshot.multiTaskOwnersEnabled=true;snapshot.records.forEach(row=>{row.ownerIds=row.ownerId?[row.ownerId]:[];});};
    window.mountFixture=async()=>{await sync();await window.syncFixture();};
    await window.mountFixture();
    if(!document.querySelector('.dda-app'))throw Error(document.getElementById('host').textContent||'WorkTracer fixture did not mount');
  });
  const form=name=>page.locator('form[data-dda-form="'+name+'"]');
  const view=async(name)=>{
    await page.locator('[data-dda-action="view"][data-view="'+name+'"]').click();
    assert.equal(await page.locator('[data-dda-action="view"][aria-pressed="true"]').getAttribute('data-view'),name);
  };
  const org=async(name)=>{
    await page.locator('[data-dda-action="organization-view"][data-org-view="'+name+'"]').click();
    assert.equal(await page.locator('[data-dda-action="organization-view"][aria-pressed="true"]').getAttribute('data-org-view'),name);
    for(const id of ['personnel','departments','categories'])assert.equal(await page.locator('[data-dda-org-panel="'+id+'"]').isVisible(),id===name);
  };
  const notice=async text=>{
    try { await page.waitForFunction(value=>document.querySelector('[data-dda-notice]')?.textContent===value,text); }
    catch (error) {
      const state=await page.evaluate(()=>({notice:document.querySelector('[data-dda-notice]')?.textContent,error:document.querySelector('[data-dda-error]')?.textContent,modalError:document.querySelector('.dda-modal-alert')?.textContent}));
      throw new Error('Expected notice '+JSON.stringify(text)+'; actual '+JSON.stringify(state),{cause:error});
    }
  };
  assert.equal(await page.locator('.dda-metric').count(),4);
  assert.equal(await page.locator('.dda-records .dda-empty').isVisible(),true);
  assert.equal(await page.locator('.dda-quick-record').isVisible(),true);
  // Search is the first control on the page and filters while typing (no apply step).
  const searchBox=page.getByLabel('Search tasks');
  const dateBox=page.locator('.dda-date-nav [name="date"]');
  const department=id=>page.locator('[data-dda-action="department"][data-id="'+id+'"]');
  const search=async text=>{await searchBox.fill(text);await searchBox.press('Enter');};
  assert.equal(await page.locator('.dda-body input,.dda-body select').first().getAttribute('name'),'query');
  const startDate=await dateBox.inputValue();
  await searchBox.pressSequentially('no matches');
  await page.waitForSelector('[data-dda-action="clear-filters"]');
  assert.equal(await page.evaluate(()=>document.activeElement?.name),'query');
  await department('d').click();
  assert.match(await page.locator('.dda-scope h2').innerText(),/Operations/);
  assert.equal(await department('d').getAttribute('aria-pressed'),'true');
  await page.getByRole('button',{name:'Clear filters'}).click();
  assert.equal(await searchBox.inputValue(),'');
  assert.equal(await department('').getAttribute('aria-pressed'),'true');
  assert.equal(await dateBox.inputValue(),startDate);
  await dateBox.fill('2026-01-15');
  assert.match(await page.locator('.dda-scope .dda-eyebrow').innerText(),/JAN 15, 2026/i);
  await page.getByRole('button',{name:'Next day'}).click();
  assert.equal(await dateBox.inputValue(),'2026-01-16');
  await page.getByRole('button',{name:'Today',exact:true}).click();
  assert.equal(await dateBox.inputValue(),startDate);
  assert.equal(await page.getByRole('button',{name:'Apply filters'}).count(),0);
  const surfaces=await page.locator('.dda-panel').first().evaluate(el=>{
    const light=getComputedStyle(el).backgroundColor;
    document.documentElement.dataset.apsMondayTheme='dark';
    const dark=getComputedStyle(el).backgroundColor;
    document.documentElement.removeAttribute('data-aps-monday-theme');
    return {light,dark};
  });
  assert.notEqual(surfaces.light,surfaces.dark);
  await page.setViewportSize({width:800,height:900});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await page.setViewportSize({width:1280,height:900});
  assert.equal(await page.locator('.dda-management').isVisible(),false);
  assert.equal(await page.locator('.dda-reporting').isVisible(),false);
  const navReads=await page.evaluate(()=>window.ddaSnapshotReads);
  await view('organization');
  assert.equal(await page.locator('.dda-layout').isVisible(),false);
  assert.equal(await page.locator('.dda-toolbar').isVisible(),false);
  assert.equal(await page.locator('.dda-side:not(.dda-setup-side)').isVisible(),false);
  assert.equal(await page.locator('.dda-setup-side').isVisible(),true);
  assert.equal(await page.locator('.dda-management').isVisible(),true);
  assert.equal(await page.locator('.dda-org-tab').count(),3);
  assert.equal(await page.locator('[data-dda-org-panel="personnel"]').isVisible(),true);
  await org('categories');
  await view('insights');
  assert.equal(await page.locator('.dda-management').isVisible(),false);
  assert.equal(await page.locator('.dda-reporting').isVisible(),true);
  assert.equal(await page.locator('.dda-toolbar').isVisible(),true);
  assert.equal(await page.locator('.dda-insight-metric').count(),4);
  assert.equal(await page.locator('.dda-insight-department').count(),1);
  assert.equal(await page.locator('.dda-insight-person').count(),1);
  assert.match(await page.locator('.dda-insight-summary').innerText(),/No matching tasks/);
  await page.getByRole('button',{name:'View team'}).click();
  assert.equal(await department('d').getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('.dda-insight-department.is-selected').count(),1);
  assert.equal(await page.locator('.dda-reporting').isVisible(),true);
  await department('').click();
  await view('organization');
  await org('categories');
  // Every Employee Setup create/edit uses the shared pop-up; Esc closes it.
  const dialog=page.locator('dialog[data-dda-modal]');
  await page.getByRole('button',{name:'New category'}).click();
  assert.equal(await dialog.evaluate(el=>el.open&&el.matches(':modal')),true);
  await form('category').getByLabel('Category name').fill('Discarded');
  const categoryDialogBox=await dialog.boundingBox();
  assert.ok(categoryDialogBox.x>3,'fixture must expose the backdrop');
  await page.mouse.click(2,2);
  assert.equal(await dialog.evaluate(el=>el.open),true);
  assert.equal(await form('category').getByLabel('Category name').inputValue(),'Discarded');
  await page.keyboard.press('Escape');
  assert.equal(await dialog.count(),0);
  await page.getByRole('button',{name:'New category'}).click();
  assert.equal(await form('category').getByLabel('Category name').inputValue(),'');
  await form('category').getByLabel('Category name').fill('Reporting');
  assert.equal(await page.evaluate(()=>window.ddaSnapshotReads),navReads);
  await form('category').getByRole('button',{name:'Save category'}).click();
  await notice('Category saved.');
  assert.equal(await dialog.count(),0);
  assert.match(await page.locator('[data-dda-org-panel="categories"]').innerText(),/Reporting/);
  assert.equal(await page.locator('.dda-management').isVisible(),true);
  await view('activities');
  await form('new').getByRole('button',{name:'New task'}).click();
  assert.equal(await page.locator('.dda-editor-open').isVisible(),true);
  await form('activity').getByLabel('Task title').fill('Daily <img src=x> report');
  await form('activity').getByLabel('Details').fill('Draft notes');
  await form('activity').getByLabel('Category').selectOption({label:'Reporting'});
  await form('activity').getByLabel('Status').selectOption('Completed');
  // The composer is a modal pop-up: the page behind it is inert until it closes.
  assert.equal(await page.locator('dialog[data-dda-modal]').evaluate(el=>el.open&&el.matches(':modal')),true);
  assert.equal(await page.locator('[data-dda-action="view"][data-view="insights"]').evaluate(el=>{const r=el.getBoundingClientRect();return document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)!==el;}),true);
  assert.equal(await form('activity').getByLabel('Task title').inputValue(),'Daily <img src=x> report');
  assert.equal(await form('activity').getByLabel('Details').inputValue(),'Draft notes');
  const initialReads=await page.evaluate(()=>window.ddaSnapshotReads);
  await page.evaluate(()=>window.syncFixture());
  assert.equal(await page.evaluate(()=>window.ddaSnapshotReads),initialReads);
  assert.equal(await form('activity').getByLabel('Task title').inputValue(),'Daily <img src=x> report');
  await form('activity').getByRole('button',{name:'Close (keep draft)'}).click();
  await page.evaluate(()=>window.mountFixture());
  await form('new').getByRole('button',{name:'New task'}).click();
  await notice('Unsaved draft restored.');
  assert.equal(await form('activity').getByLabel('Task title').inputValue(),'Daily <img src=x> report');
  assert.equal(await form('activity').getByLabel('Details').inputValue(),'Draft notes');
  await page.evaluate(()=>{window.interruptNextSave=true;});
  await form('activity').getByRole('button',{name:'Save task'}).click();
  await page.waitForFunction(()=>document.querySelector('[data-dda-error]')?.textContent==='Connection interrupted');
  assert.match(await page.locator('.dda-modal-alert').innerText(),/Connection interrupted/);
  await page.getByRole('button',{name:'Reload latest data'}).click();
  await notice('Previous request confirmed without a duplicate save.');
  assert.equal(await page.locator('dialog[data-dda-modal]').count(),0);
  assert.equal(await page.locator('.dda-entry').count(),1);
  assert.equal(await form('activity').count(),0);
  await form('new').getByRole('button',{name:'New task'}).click();
  assert.equal(await form('activity').getByLabel('Task title').inputValue(),'');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('dialog[data-dda-modal]').count(),0);
  assert.equal(await page.locator('.dda-entry img').count(),0);
  assert.equal(await page.locator('.dda-register-list .dda-entry').count(),1);
  await page.locator('.dda-entry').getByRole('button',{name:'Edit'}).click();
  await form('activity').getByLabel('Task title').fill('Revised report');
  await form('activity').getByRole('button',{name:'Save task'}).click();
  await notice('Task saved.');
  await search('missing');
  assert.equal(await page.locator('.dda-entry').count(),0);
  await search('Revised');
  assert.equal(await page.locator('.dda-entry').count(),1);
  await view('insights');
  assert.match(await page.locator('.dda-insight-summary').innerText(),/100%/);
  assert.equal(await page.locator('.dda-insight-person td').first().innerText(),'1');
  await view('organization');
  await org('departments');
  await page.getByRole('button',{name:'New department'}).click();
  await form('department').getByLabel('Department name').fill('Field operations');
  await form('department').getByLabel('Abbreviation').fill('FO');
  await form('department').getByRole('button',{name:'Save department'}).click();
  await notice('Department saved.');
  assert.equal(await page.locator('[data-dda-org-panel="departments"]').isVisible(),true);
  await org('personnel');
  assert.match(await page.locator('.dda-setup-callout').innerText(),/1\s*person is waiting/);
  const editPerson=id=>page.locator('[data-dda-action="setup-edit"][data-kind="person"][data-id="'+id+'"]').click();
  const supervisor=()=>form('person').getByLabel('Supervisor of this department or unit');
  await editPerson('p2');
  assert.equal(await form('person').getByLabel('Display name').inputValue(),'Unassigned fixture');
  assert.equal(await form('person').getByLabel('Display name').getAttribute('readonly'),'');
  await form('person').locator('select[name="departmentId"]').selectOption({label:'Field operations'});
  await form('person').getByLabel('Employee ID').fill('E-101');
  await form('person').getByLabel('Position').fill('Engineer');
  await form('person').getByLabel('Company').selectOption('PSTI');
  await supervisor().check();
  await form('person').getByRole('button',{name:'Save employee'}).click();
  await notice('Personnel saved.');
  assert.equal(await page.locator('.dda-setup-callout').count(),0);
  // Setup search filters while typing and keeps focus.
  const setupSearch=page.getByLabel('Search setup');
  await setupSearch.pressSequentially('E-101');
  await page.waitForFunction(()=>/1 matching personnel/.test(document.querySelector('.dda-org-result-count')?.textContent||''));
  assert.equal(await page.evaluate(()=>document.activeElement?.name),'query');
  assert.equal(await page.locator('[data-dda-org-panel="personnel"] .dda-setup-row').count(),1);
  await editPerson('p2');
  assert.equal(await form('person').getByLabel('Position').inputValue(),'Engineer');
  assert.equal(await supervisor().isChecked(),true);
  await page.keyboard.press('Escape');
  await setupSearch.fill('');await setupSearch.press('Enter');
  await editPerson('p');
  await form('person').locator('select[name="departmentId"]').selectOption({label:'Field operations'});
  await supervisor().check();
  await form('person').getByRole('button',{name:'Save employee'}).click();
  await notice('Personnel saved.');
  await editPerson('p2');
  assert.equal(await supervisor().isChecked(),false);
  await page.getByRole('button',{name:'Cancel'}).click();
  assert.equal(await dialog.count(),0);
  await view('activities');
  assert.equal(await searchBox.inputValue(),'Revised');
  assert.match(await page.locator('.dda-entry').innerText(),/Operations/);
  await page.setViewportSize({width:390,height:844});
  await view('organization');
  for(const name of ['departments','categories','personnel']){
    await org(name);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  }
  for(const name of ['organization','insights','activities']){
    await view(name);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  }
  assert.equal(await page.evaluate(()=>[...document.querySelectorAll('#host input,#host select,#host textarea')].every(el=>el.labels.length>0)),true);
  // Activate the additive snapshot capability only after legacy workflow acceptance.
  await page.evaluate(()=>window.enableTaskMetadataFixture());
  await page.getByRole('button',{name:'Refresh',exact:true}).click();
  await notice('Tasks refreshed.');
  await page.locator('.dda-entry').getByRole('button',{name:'Edit'}).click();
  await form('activity').getByLabel('Task owner').selectOption('p2');
  await form('activity').getByLabel('Due date (optional)').fill('2020-01-01');
  await form('activity').getByLabel('Status',{exact:true}).selectOption('Pending');
  await form('activity').getByRole('button',{name:'Save task'}).click();
  await notice('Task saved.');
  assert.match(await page.locator('.dda-entry').innerText(),/Owner: Unassigned fixture/);
  assert.match(await page.locator('.dda-entry').innerText(),/Overdue/);
  await page.getByLabel('Deadline',{exact:true}).selectOption('overdue');
  assert.equal(await page.locator('.dda-entry').count(),1);
  await page.locator('.dda-entry').getByText('Assignment history',{exact:true}).click();
  assert.match(await page.locator('.dda-entry').innerText(),/Synthetic person → Unassigned fixture/);
  await page.locator('.dda-entry').getByRole('button',{name:'Edit'}).click();
  assert.equal(await form('activity').getByLabel('Task owner').inputValue(),'p2');
  assert.equal(await form('activity').getByLabel('Due date (optional)').inputValue(),'2020-01-01');
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await page.evaluate(()=>window.enableMultiOwnerFixture());
  await page.getByRole('button',{name:'Refresh',exact:true}).click();
  await notice('Tasks refreshed.');
  await page.locator('.dda-entry').getByRole('button',{name:'Edit'}).click();
  await form('activity').locator('.dda-owner-picker summary').click();
  await form('activity').getByRole('checkbox',{name:'Synthetic person'}).check();
  assert.equal(await form('activity').getByRole('checkbox',{name:'Unassigned fixture'}).isChecked(),true);
  await page.keyboard.press('Escape');
  await page.locator('.dda-entry').getByRole('button',{name:'Edit'}).click();
  await form('activity').locator('.dda-owner-picker summary').click();
  assert.equal(await form('activity').getByRole('checkbox',{name:'Synthetic person'}).isChecked(),true);
  await form('activity').getByRole('button',{name:'Save task'}).click();
  await notice('Task saved.');
  assert.match(await page.locator('.dda-entry').innerText(),/Owner: Synthetic person, Unassigned fixture/);
  await page.getByLabel('Task owner',{exact:true}).selectOption('p2');
  assert.equal(await page.locator('.dda-entry').count(),1);
  await page.getByLabel('Task owner',{exact:true}).selectOption('p');
  assert.equal(await page.locator('.dda-entry').count(),1);
  await page.locator('.dda-entry').getByRole('button',{name:'Delete'}).click();
  await notice('Task deleted.');
  assert.equal(await page.locator('.dda-entry').count(),0);
  await page.locator('[data-dda-action="clear-filters"]').click();
  await form('new').getByRole('button',{name:'New task'}).click();
  await form('activity').locator('[name="title"]').fill('Multiple owner browser fixture');
  await form('activity').locator('.dda-owner-picker summary').click();
  await form('activity').getByRole('checkbox',{name:'Synthetic person'}).check();
  await form('activity').getByRole('checkbox',{name:'Unassigned fixture'}).check();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await form('activity').getByRole('button',{name:'Save task'}).click();
  await notice('Task saved.');
  assert.match(await page.locator('.dda-entry').innerText(),/Owner: Synthetic person, Unassigned fixture/);
  await page.evaluate(()=>window.mountFixture());
  assert.match(await page.locator('.dda-entry').innerText(),/Owner: Synthetic person, Unassigned fixture/);
  await page.locator('.dda-entry').getByRole('button',{name:'Delete'}).click();
  await notice('Task deleted.');
  await page.evaluate(()=>window.fixture.dispose());
  assert.equal(await page.locator('#host').evaluate(el=>el.children.length),0);
  assert.deepEqual(errors,[]);
  console.log('PASS: directory management and historical transfer, native lazy host mounting, same-scope editor preservation, category, draft remount, lost-response receipt recovery, create, edit, filter, delete, escaped text, mobile layout, labeled controls and disposal');
} finally {
  try {await browser?.close();} finally {await new Promise(resolve=>server.close(resolve));}
}
