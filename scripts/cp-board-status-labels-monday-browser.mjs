/** Status labels: no "Default Label" row, and every change saves without Apply. Real app, fixture replies.
 * Run: CHROME_BIN=/usr/bin/google-chrome node scripts/cp-board-status-labels-monday-browser.mjs */
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {launchFixtureBrowser,openBoardApp} from './fixtures/board-app-fixture.mjs';
const shots=process.env.BOARD_SCREENSHOTS;if(shots)await mkdir(shots,{recursive:true});
const browser=await launchFixtureBrowser();
try{
 for(const [width,theme] of [[1440,'light'],[1440,'dark'],[390,'light']]){
  let refuse=null;
  const app=await openBoardApp(browser,{width,theme,rpcReply:({rpc,args,app:api})=>{
   if(rpc==='wm_board_schema_mutate'){
    assert.equal(args.p_expected_updated_at,api.board.updated_at,'each save uses the latest board revision');
    if(refuse){const message=refuse;refuse=null;return {status:400,body:{code:'55000',message}};}
    const column=api.columns.find(c=>c.id===args.p_column_id);
    column.config={...structuredClone(args.p_config)};column.name=args.p_name;column.updated_at=api.stamp();api.board.updated_at=api.stamp();
    return {board_id:api.boardId,column_id:column.id,action:args.p_action,updated_at:api.board.updated_at};
   }
   if(rpc==='wm_set_board_cell_if_current'){
    const row=api.values.find(v=>v.item_id===args.p_item_id&&v.column_id===args.p_column_id);
    if(row)row.value=args.p_value;else api.values.push({item_id:args.p_item_id,column_id:args.p_column_id,value:args.p_value});
    api.board.updated_at=api.stamp();return args.p_value;
   }
  }});
  const {page,items,id}=app,key='col:'+id(10),shot=name=>shots?page.screenshot({path:shots+'/labels-'+name+'-'+width+'-'+theme+'.png'}):null;
  try{
   const cell=n=>page.locator('[data-action="inline-cell-start"][data-item-id="'+items[n].id+'"][data-column-key="'+key+'"]');
   const popup=page.locator('.mb144-status-popup'),field=n=>popup.locator('[data-name="'+n+'"]');
   const names=()=>app.columns[0].config.labels.map(l=>l.name),saves=()=>app.calls.filter(([rpc])=>rpc==='wm_board_schema_mutate').length;
   const saved=async list=>{const end=Date.now()+8000;while(JSON.stringify(names())!==JSON.stringify(list)){assert.ok(Date.now()<end,'saved labels '+JSON.stringify(names()));await page.waitForTimeout(40);}await page.waitForFunction(()=>!/Saving/.test(document.querySelector('[data-label-status]')?.textContent||''));};
   await cell(2).waitFor({timeout:30000});
   // An empty cell offers only real labels.
   await cell(2).click();await popup.waitFor();
   assert.deepEqual(await popup.locator('[data-choice]').allTextContents(),['Done','Working on it']);
   await shot('choices');
   await popup.getByRole('button',{name:'Edit Labels'}).click();
   assert.deepEqual(await popup.locator('[data-name]').evaluateAll(list=>list.map(x=>x.value)),['Done','Working on it']);
   assert.equal(await page.getByText('Default Label').count(),0);
   // Leaving the field saves a new label. No Apply.
   await popup.getByRole('button',{name:'New label'}).click();await field(2).pressSequentially('In review');
   assert.equal(saves(),0,'nothing is saved while typing');await shot('new-label');
   await popup.getByRole('button',{name:'New label'}).click();
   await saved(['Done','Working on it','In review','Default Label']);
   assert.equal(await popup.isVisible(),true,'the editor stays open');
   // Enter saves too; an unnamed new label is never sent.
   await field(3).pressSequentially('Blocked');await field(3).press('Enter');
   await saved(['Done','Working on it','In review','Blocked','Default Label']);
   const colors=app.columns[0].config.labels.map(l=>l.color);assert.equal(new Set(colors).size,colors.length,'new labels get their own colour');
   // Colour, description, deactivate and rename.
   await popup.locator('[data-color="3"]').click();await popup.locator('[data-pick-color="#bb3354"]').click();
   await page.waitForFunction(()=>!document.querySelector('.mb144-palette'));await saved(names());
   assert.equal(app.columns[0].config.labels[3].color,'#bb3354');
   await field(2).fill('Reviewing');await popup.locator('[data-more="0"]').click();await popup.locator('[data-more="0"]').click();
   await saved(['Done','Working on it','Reviewing','Blocked','Default Label']);
   // A refused delete puts the label back and says why.
   refuse='Status labels are still used by item cells';
   await popup.locator('[data-more="1"]').click();await popup.locator('[data-delete="1"]').click();
   await popup.getByRole('alert').getByText(/still used/).waitFor();assert.equal(await field(1).inputValue(),'Working on it');
   await popup.locator('[data-more="3"]').click();await popup.locator('[data-delete="3"]').click();
   await saved(['Done','Working on it','Reviewing','Default Label']);
   // A duplicate name is explained and not saved.
   const before=saves();await field(2).fill('Done');await field(2).press('Enter');await popup.getByRole('alert').getByText(/unique label names/).waitFor();assert.equal(saves(),before);
   await field(2).fill('Reviewing');
   // Closing by clicking away keeps a name that was still being typed.
   await popup.getByRole('button',{name:'New label'}).click();await field(3).pressSequentially('Later');
   await page.mouse.click(5,Math.round((await page.evaluate(()=>innerHeight))-5));await popup.waitFor({state:'detached'});
   const end=Date.now()+8000;while(!names().includes('Later')){assert.ok(Date.now()<end,'a label typed before closing is saved');await page.waitForTimeout(40);}
   await page.waitForTimeout(400);
   // The new label can be chosen, and a labelled cell can be cleared.
   await cell(2).click();await popup.locator('[data-choice]').getByText('Later',{exact:true}).click();
   await cell(2).getByText('Later',{exact:true}).waitFor();await page.waitForTimeout(400);
   await cell(2).click();await popup.getByRole('option',{name:'Clear status'}).waitFor();await shot('labelled');
   await popup.getByRole('button',{name:'Edit Labels'}).click();await popup.getByRole('button',{name:'Apply'}).click();
   await popup.getByRole('option',{name:'Clear status'}).click();await popup.waitFor({state:'detached'});
   assert.deepEqual(app.errors,[]);
   console.log('BOARD_STATUS_LABELS_PASS '+JSON.stringify({width,theme,saves:saves()}));
  }catch(error){await page.screenshot({path:(shots||'/tmp')+'/labels-failure.png'}).catch(()=>{});console.error(app.errors,app.calls.slice(-5).map(([rpc,a])=>rpc));throw error;}
  await app.close();
 }
}finally{await browser.close();}
