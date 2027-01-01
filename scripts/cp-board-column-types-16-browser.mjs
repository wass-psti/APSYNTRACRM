/** CP-BOARD-COLUMN-TYPES-16 in the real app: every type of the column picker is added and filled in
 * as a person would, and the saved value is checked. Then the Checkbox, Formula, Connect boards and
 * Doc columns in depth, a person who can only look, and the state before the database update.
 * Run: CHROME_BIN=/usr/bin/google-chrome node scripts/cp-board-column-types-16-browser.mjs */
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {launchFixtureBrowser,openBoardApp} from './fixtures/board-app-fixture.mjs';
import {boardViewsServer} from './fixtures/board-views-server.mjs';
const shots=process.env.BOARD_PARITY_SCREENSHOT_DIR;if(shots)await mkdir(shots,{recursive:true});
const until=async(check,message,ms=15000)=>{const end=Date.now()+ms;for(;;){try{const value=await check();if(value)return value;}catch(error){if(Date.now()>end)throw error;}if(Date.now()>end)assert.fail(message);await new Promise(r=>setTimeout(r,60));}};
const browser=await launchFixtureBrowser();
const PNG=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mNk+M9Qz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC','base64');

function typesServer({role='owner',missing=false}={}){
 const views=boardViewsServer({editable:role!=='viewer'}),s={docs:{},bytes:new Map(),partners:{},links:[],saves:[],config:[],removed:[],delay:0,conflict:null};
 let app,n=600;const id=x=>app.id(x);
 const setup=value=>{app=value;app.members[0].role=role;app.board.member_role=role;if(role!=='owner')app.members[1].role='owner';
  s.boards=[{id:id(61),name:'Suppliers',canConnect:true},{id:id(62),name:'Archive of plans',canConnect:false}];
  s.rows=['Solar One','Panel Depot','Cable House'].map((title,k)=>({id:id(70+k),title,boardId:id(61),group:k<2?'Preferred':'Others'}));};
 const column=(name,type,config={},extra={})=>{const c={...app.columns[0],id:id(++n),name,column_key:'custom:'+id(n),data_type:type,config,system_key:null,required:false,visible:true,position:app.columns.length,updated_at:app.stamp(),...extra};app.columns.push(c);return c;};
 const set=(item,c,v)=>app.values.push({item_id:item.id,column_id:c.id,value:v});
 const cell=(item,c)=>app.values.find(v=>v.item_id===item&&v.column_id===c)?.value??null;
 const connected=()=>({boardId:app.boardId,columns:Object.entries(s.partners).flatMap(([columnId,list])=>list.map(b=>({columnId,boardId:b,boardName:s.boards.find(x=>x.id===b)?.name??null}))),
  links:s.links.map(l=>[l.c,l.i,l.t,l.b,s.rows.find(r=>r.id===l.t)?.title??null])});
 const no={status:404,body:{code:'PGRST202',message:'Could not find the function'}};
 const reply=async call=>{
  const {rpc,args,url,request}=call,p=decodeURIComponent(url.pathname);
  if(p.startsWith('/storage/v1/object/')){
   const path=p.split('work-board-files/')[1],method=request.method();
   if(method==='POST'&&path){s.bytes.set(path,request.postDataBuffer()||Buffer.alloc(0));return {body:{Key:path}};}
   if(method==='DELETE'){s.removed.push(...JSON.parse(request.postData()).prefixes);return {body:[]};}
   const known=s.bytes.get(path);return known?{bytes:known}:{status:404,body:{message:'missing'}};
  }
  if(!rpc)return undefined;
  if(missing&&/^wm_board_(doc|connect)_/.test(rpc))return no;
  if(rpc==='work_board_access')return {body:role==='owner'||args.p_required==='view'||role==='editor'&&args.p_required==='edit'};
  if(rpc==='wm_board_schema_mutate'){
   if(missing&&['doc','connect','formula'].includes(args.p_data_type))return {status:400,body:{code:'P0001',message:'Unsupported column type'}};
   let at=args.p_column_id;s.config.push([args.p_action,args.p_data_type,args.p_config]);
   if(args.p_action==='create')at=column(args.p_name,args.p_data_type,args.p_config).id;else Object.assign(app.columns.find(c=>c.id===at),{name:args.p_name,data_type:args.p_data_type,config:args.p_config,updated_at:app.stamp()});
   app.board.updated_at=app.stamp();return {body:{board_id:app.boardId,column_id:at,action:args.p_action,updated_at:app.board.updated_at}};
  }
  if(rpc==='wm_set_board_cell_if_current'){s.saves.push([args.p_item_id,args.p_column_id,args.p_value]);app.board.updated_at=app.stamp();if(s.delay)await new Promise(done=>setTimeout(done,s.delay));}
  if(rpc==='wm_board_assignable_people')return {body:app.members.map(m=>({user_id:m.user_id,display_name:m.display_name,email:m.email,avatar_path:null,job_title:'',department:''}))};
  if(rpc==='wm_board_doc_read_v1'){const v=cell(args.p_item_id,args.p_column_id);return {body:{boardId:app.boardId,itemId:args.p_item_id,columnId:args.p_column_id,canEdit:role!=='viewer',doc:v?s.docs[v.doc]:null}};}
  if(rpc==='wm_board_doc_save_v1'){
   const known=s.docs[args.p_doc_id];if(s.conflict){s.conflict=null;Object.assign(known,{revision:known.revision+1,title:'Their title',updatedBy:'Ann Cruz',content:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Their words'}]}]}});}
   if((known?.revision??0)!==args.p_revision)return {status:409,body:{code:'PT409',message:'This document was changed by someone else'}};
   s.docs[args.p_doc_id]={id:args.p_doc_id,title:args.p_title,content:args.p_content,images:args.p_images,revision:args.p_revision+1,updatedAt:app.stamp(),updatedBy:'Fixture Owner'};
   const at=app.values.find(v=>v.item_id===args.p_item_id&&v.column_id===args.p_column_id),value={doc:args.p_doc_id,title:args.p_title};if(JSON.stringify(at?.value)!==JSON.stringify(value))app.board.updated_at=app.stamp();if(at)at.value=value;else app.values.push({item_id:args.p_item_id,column_id:args.p_column_id,value});
   return {body:{docId:args.p_doc_id,revision:args.p_revision+1,title:args.p_title,updatedAt:app.stamp()}};
  }
  if(rpc==='wm_board_doc_remove_v1'){const at=app.values.findIndex(v=>v.item_id===args.p_item_id&&v.column_id===args.p_column_id);app.values.splice(at,1);app.board.updated_at=app.stamp();const paths=Object.values(s.docs[args.p_doc_id].images);delete s.docs[args.p_doc_id];return {body:{docId:args.p_doc_id,removed:true,paths}};}
  if(rpc==='wm_board_connect_read_v1')return {body:connected()};
  if(rpc==='wm_board_connect_boards_v1')return {body:{boardId:app.boardId,boards:s.boards}};
  if(rpc==='wm_board_connect_setup_v1'){s.partners[args.p_column_id]=args.p_board_ids;s.links=s.links.filter(l=>args.p_board_ids.includes(l.b));return {body:connected()};}
  if(rpc==='wm_board_connect_items_v1')return {body:{boardId:app.boardId,columnId:args.p_column_id,more:false,items:s.rows.filter(r=>r.title.toLowerCase().includes(args.p_query.toLowerCase()))}};
  if(rpc==='wm_board_connect_set_v1'){s.links=[...s.links.filter(l=>l.i!==args.p_item_id||l.c!==args.p_column_id),...args.p_item_ids.map(t=>({c:args.p_column_id,i:args.p_item_id,t,b:s.rows.find(r=>r.id===t).boardId}))];app.board.updated_at=app.stamp();return {body:connected()};}
  return views.reply(call);
 };
 return {s,setup,reply,column,set,cell:(item,c)=>cell(item,c),id};
}
async function start(options={},open={},prepare=()=>{}){
 const server=typesServer(options),app=await openBoardApp(browser,{width:1600,height:900,setup:value=>{server.setup(value);prepare(server,value);},rpcReply:server.reply,...open}),{page}=app;
 await page.locator('tr[data-bulk-row]').first().waitFor({timeout:30000});
 const trigger=(item,name)=>{const c=app.columns.find(x=>x.name===name);return page.locator('[data-action="inline-cell-start"][data-item-id="'+app.items[item].id+'"][data-column-key="col:'+c.id+'"]');};
 const saved=(item,name)=>server.cell(app.items[item].id,app.columns.find(x=>x.name===name).id);
 return {...server,app,page,trigger,saved,shot:name=>shots?page.screenshot({path:shots+'/types-'+name+'.png'}):null,
  add:async(label,search='')=>{await page.locator('[data-action="board-add-column"]').first().click();const picker=page.locator('.board-quick-column-picker');await picker.waitFor();if(search)await picker.getByRole('searchbox').fill(search);await picker.getByRole('button',{name:label,exact:true}).click();},
  ready:name=>until(()=>page.locator('th[data-column-key]').filter({hasText:name}).count(),name+' column'),
  finish:async()=>{assert.deepEqual(app.errors,[]);await app.close();}};
}
try{
 for(const theme of ['light','dark']){
  const {s,app,page,trigger,saved,add,ready,shot,finish}=await start({},{theme});
  // The picker: the two lists of the reference, and the rest through a search.
  await page.locator('[data-action="board-add-column"]').first().click();const picker=page.locator('.board-quick-column-picker');await picker.waitFor();
  assert.deepEqual(await picker.locator('.board-quick-type-choice:visible').allInnerTexts(),['Status','Dropdown','Text','Date','People','Numbers','Files','Timeline','Doc','Checkbox','Connect boards','Formula']);await shot('picker-'+theme);
  await picker.getByRole('searchbox').fill('email');assert.deepEqual(await picker.locator('.board-quick-type-choice:visible').allInnerTexts(),['Email']);await page.keyboard.press('Escape');
  // Every type is added from the picker and filled in by hand.
  const cellOf=name=>trigger(0,name),popup=page.locator('.mb144-popup');
  const taken=new Set(app.columns.map(c=>c.name)),named=label=>{let name=label,k=1;while(taken.has(name))name=label+' '+k++;taken.add(name);return name;};
  const make=async(label,search)=>{const name=named(label==='Long Text'?'Long text':label);await add(label,search);await ready(name);return name;};
  let name=await make('Status');await cellOf(name).click();await popup.getByRole('option',{name:'Done'}).click();await until(()=>saved(0,name)==='done','status');
  name=await make('Dropdown');await cellOf(name).click();await popup.locator('input').first().fill('Roof');await popup.getByRole('button',{name:'Create as a new label'}).click();await until(()=>Array.isArray(saved(0,name))&&saved(0,name).length===1,'dropdown');await page.keyboard.press('Escape');
  for(const [label,text,search] of [['Text','Hello'],['Numbers','1200'],['Long Text','Two words','long'],['Email','a@b.co','email'],['Link','https://aps.example/x','link']]){name=await make(label,search);await cellOf(name).click();const field=page.locator('[data-inline-cell-form] :is(input,textarea):not([type=hidden])').first();await field.fill(text);await field.press(label==='Long Text'?'Tab':'Enter');await until(()=>String(saved(0,name))===text,label+' saved '+JSON.stringify(saved(0,name)));}
  name=await make('Date');await cellOf(name).click();await popup.getByRole('button',{name:'Today'}).click();await until(()=>/^\d{4}-\d{2}-\d{2}$/.test(saved(0,name)),'date');await page.keyboard.press('Escape');
  name=await make('People');await cellOf(name).click();await popup.getByText('Ann Cruz').first().click();await until(()=>saved(0,name)?.length===1,'people');await page.keyboard.press('Escape');
  name=await make('Timeline');await cellOf(name).click();const days=popup.getByRole('gridcell');await days.nth(10).click();await days.nth(14).click();await until(()=>saved(0,name)?.end>saved(0,name)?.start,'timeline');await page.keyboard.press('Escape');
  name=await make('Files');await cellOf(name).click();const [chooser]=await Promise.all([page.waitForEvent('filechooser'),popup.getByRole('menuitem',{name:'From Computer'}).click()]);await chooser.setFiles({name:'photo.png',mimeType:'image/png',buffer:PNG});await until(()=>saved(0,name)?.[0]?.name==='photo.png','files');await page.keyboard.press('Escape');
  name=await make('Checkbox');await cellOf(name).click();await until(()=>saved(0,name)===true,'checkbox');
  await shot('all-'+theme);await finish();
 }
 for(const theme of ['light','dark']){ // Checkbox: one click, a green check, quick clicks in a row.
  const {s,app,page,trigger,saved,shot,finish}=await start({},{theme},(server,app)=>{server.column('Checkbox','checkbox');});
  s.delay=250;for(const row of [0,1,2])await trigger(row,'Checkbox').click();
  assert.equal(await page.locator('.ct-check.is-checked').count(),3,'shown at once');assert.equal(await trigger(1,'Checkbox').getAttribute('aria-checked'),'true');assert.equal(await page.locator('[data-inline-cell-form]').count(),0);
  const look=await page.locator('.ct-check.is-checked svg').first().evaluate(el=>({color:getComputedStyle(el).color,background:getComputedStyle(el.parentElement).backgroundColor,border:getComputedStyle(el.parentElement).borderTopWidth}));assert.deepEqual(look,{color:'rgb(0, 200, 117)',background:'rgba(0, 0, 0, 0)',border:'0px'});
  await trigger(1,'Checkbox').click();await until(()=>saved(0,'Checkbox')===true&&saved(1,'Checkbox')===false&&saved(2,'Checkbox')===true,'saved in order');await until(async()=>await page.locator('.ct-check.is-checked').count()===2,'two left');
  await trigger(1,'Checkbox').focus();await page.keyboard.press('Space');await until(()=>saved(1,'Checkbox')===true,'with the keyboard');await page.getByText('3 / ').first().waitFor();await shot('checkbox-'+theme);assert.ok(app);await finish();
 }
 { // Formula: written with column names, live, kept by id, in the summary, sort and export.
  const {s,app,page,trigger,saved,add,ready,shot,finish}=await start({},{},(server,app)=>{const price=server.column('Price','number',{unit:{symbol:'₱',position:'left'}}),qty=server.column('Quantity','number');app.items.slice(0,3).forEach((item,k)=>{server.set(item,price,100*(k+1));server.set(item,qty,3-k);});});
  await add('Formula');const dialog=page.locator('.ct-dialog');await dialog.waitFor();const area=dialog.getByRole('textbox',{name:'Formula'});
  await area.fill('{Prices}*2');await dialog.getByText('This board has no column called “Prices”.').waitFor();assert.equal(await dialog.getByRole('button',{name:'Add column'}).isDisabled(),true);await shot('formula-error');
  await area.fill('');await dialog.getByPlaceholder('Search functions').fill('multipl');await dialog.getByRole('button',{name:/^MULTIPLY/}).click();await dialog.getByRole('button',{name:'Price',exact:true}).click();await area.pressSequentially(', ');await dialog.getByRole('button',{name:'Quantity',exact:true}).click();await area.pressSequentially(')');
  assert.equal(await area.inputValue(),'MULTIPLY({Price}, {Quantity})');await dialog.locator('dd').getByText('300',{exact:true}).first().waitFor();await shot('formula-dialog');await dialog.getByRole('button',{name:'Add column'}).click();await dialog.waitFor({state:'detached'});await ready('Formula');
  const price=app.columns.find(c=>c.name==='Price'),made=app.columns.find(c=>c.data_type==='formula');assert.ok(made.config.formula.includes('{'+price.id+'}'));assert.equal(made.config.refs[price.id],'Price');
  const texts=()=>page.locator('.ct-formula').allInnerTexts();await until(async()=>(await texts()).slice(0,3).join()==='300,400,300','results');await page.locator('.mb144-number-summary').getByText('1,000').waitFor();
  s.delay=600;await trigger(0,'Price').click();const field=page.locator('[data-inline-cell-form] input').first();await field.fill('500');await field.press('Enter');await until(async()=>(await texts())[0]==='1,500','the result changes at once',500);await until(()=>saved(0,'Price')===500,'saved');
  // Unit, decimals and summary, for Numbers and Formula: several changes in one go.
  // Settings: several changes in one open panel, for a Numbers and a Formula column.
  for(const name of ['Quantity','Formula']){
   const head=page.locator('th[data-column-key]').filter({hasText:name}).first(),menu=page.locator('#board-header-context-menu'),config=()=>app.columns.find(x=>x.name===name).config,panel=page.locator('.mb141-number-popup');
   await head.hover();await head.locator('[data-action="board-column-context"]').click();await menu.getByText('Settings').first().hover();await page.getByRole('menuitem',{name:'Customize '+(name==='Formula'?'Formula':'Numbers')+' column'}).click();
   await panel.locator('[data-decimals]').selectOption('2');await until(()=>config().decimals==='2',name+' decimals');await panel.locator('[data-function]').selectOption('max');await until(()=>config().function==='max'&&config().decimals==='2',name+' summary');
   await panel.getByText('Saved').waitFor();await shot('settings-'+name.toLowerCase());await page.keyboard.press('Escape');await panel.waitFor({state:'detached'});
  }
  assert.ok(app.columns.find(c=>c.name==='Formula').config.formula.includes(price.id));await until(async()=>(await texts())[0]==='1,500.00','two decimals');
  // The same editor changes it. Text, a condition and an error in one row only.
  await trigger(0,'Formula').click();await dialog.waitFor();assert.equal(await area.inputValue(),'MULTIPLY({Price}, {Quantity})');await area.fill('IF({Price}>=300, "Big", 10/({Price}-200))');await dialog.getByText('A number is divided by zero.').waitFor();await dialog.getByRole('button',{name:'Save'}).click();await dialog.waitFor({state:'detached'});
  await until(async()=>(await texts()).slice(0,3).join()==='Big,Check formula,Big','mixed results');await shot('formula-cells');await finish();
 }
 for(const theme of ['light','dark']){ // Connect boards.
  const {s,app,page,trigger,add,ready,shot,finish}=await start({},{theme});
  await add('Connect boards');const dialog=page.locator('.ct-dialog');await dialog.getByText('Suppliers').waitFor();assert.equal(await dialog.getByRole('checkbox',{name:/Archive/}).isDisabled(),true);await dialog.getByRole('checkbox',{name:'Suppliers'}).check();await shot('connect-boards-'+theme);await dialog.getByRole('button',{name:'Add column'}).click();await dialog.waitFor({state:'detached'});await ready('Connect boards');
  const list=page.locator('.ct-connect');await until(async()=>{if(!await list.count())await trigger(0,'Connect boards').click();return await list.getByRole('checkbox',{name:/Solar One/}).count();},'the rows of the other board');
  await list.getByRole('checkbox',{name:/Solar One/}).click();await list.getByRole('checkbox',{name:/Cable House/}).click();await until(()=>s.links.length===2,'both saved');await shot('connect-list-'+theme);
  await list.getByRole('searchbox').fill('depot');await until(async()=>await list.getByRole('checkbox').count()===1,'search');await list.getByRole('checkbox',{name:/Panel Depot/}).click();await list.getByRole('button',{name:'Remove Solar One'}).click();await until(()=>s.links.map(l=>l.t).join()===[s.rows[2].id,s.rows[1].id].join(),'three changes in order');
  await page.keyboard.press('Escape');await until(async()=>(await trigger(0,'Connect boards').locator('.ct-link').allInnerTexts()).join()==='Cable House,Panel Depot','the cell shows both');await shot('connect-cells-'+theme);
  // Names come back with the board, and a search of the board finds them.
  await page.locator('#search-board-items').fill('cable');await until(async()=>await page.locator('tr[data-bulk-row]:visible').count()===1,'found by a linked name');
  await page.locator('#search-board-items').fill('');await trigger(0,'Connect boards').click();await list.getByRole('button',{name:'Cable House',exact:true}).click();await until(()=>page.evaluate(id=>location.hash.includes(id),s.boards[0].id),'opens the linked row');assert.ok(app);await app.close();
 }
 for(const theme of ['light','dark']){ // Doc.
  const {s,app,page,trigger,saved,shot,finish}=await start({},{theme},server=>server.column('Doc','doc'));
  await trigger(0,'Doc').click();const doc=page.locator('.board-updates-drawer.bd'),text=doc.getByRole('textbox',{name:'Document text'});await text.waitFor();assert.equal(await doc.getByLabel('Document title').inputValue(),app.items[0].title);
  await text.click();await text.pressSequentially('Site survey notes');await until(()=>saved(0,'Doc')?.title===app.items[0].title,'saved by itself');await doc.getByText('Saved').waitFor();
  await doc.getByLabel('Document title').fill('Survey plan');await page.keyboard.press('Enter');await until(()=>text.evaluate(el=>el.contains(document.activeElement)||el===document.activeElement),'Enter goes to the text');await page.keyboard.press('Control+End');await page.keyboard.press('Enter');await doc.getByRole('button',{name:'Checklist'}).click();await page.keyboard.type('Measure the roof');
  await doc.locator('input[type=file]').setInputFiles({name:'roof.png',mimeType:'image/png',buffer:PNG});await until(()=>saved(0,'Doc')?.title==='Survey plan','title');const kept=()=>s.docs[saved(0,'Doc').doc];await until(()=>Object.keys(kept().images).length===1&&JSON.stringify(kept().content).includes('Measure the roof'),'text and image');assert.ok([...s.bytes.keys()][0].includes('/doc-'));await shot('doc-'+theme);
  // Someone else saved meanwhile: nothing is overwritten without asking.
  s.conflict=true;await text.click();await page.keyboard.press('Control+End');await page.keyboard.type(' more');await doc.getByText('Ann Cruz changed this document while you were writing.').waitFor();await shot('doc-conflict-'+theme);await doc.getByRole('button',{name:'Keep mine'}).click();await until(()=>JSON.stringify(kept().content).includes('more'),'mine kept');
  // Closing right after typing still saves.
  await text.click();await page.keyboard.press('Control+End');await page.keyboard.type(' last');await page.keyboard.press('Escape');await doc.waitFor({state:'detached'});await until(()=>JSON.stringify(kept().content).includes('more last'),'saved on closing');await trigger(0,'Doc').getByText('Survey plan').waitFor();await shot('doc-cell-'+theme);
  await trigger(0,'Doc').click();await text.waitFor();await text.locator('p').getByText('Site survey notes').waitFor();await until(()=>doc.locator('.bu-inline-image img').evaluate(img=>img.naturalWidth===10),'the image comes back');
  await doc.getByRole('button',{name:'Document options'}).click();await doc.getByRole('button',{name:'Delete document'}).click();await doc.getByRole('button',{name:'Delete',exact:true}).click();await doc.waitFor({state:'detached'});await until(()=>saved(0,'Doc')===null&&s.removed.length===1,'deleted with its image');await until(async()=>!await trigger(0,'Doc').locator('.ct-doc').count(),'empty cell');await finish();
 }
 { // People who can only look.
  const {s,app,page,finish}=await start({role:'viewer'},{},(server,app)=>{const d=server.column('Doc','doc'),c=server.column('Linked','connect'),x=server.column('Checkbox','checkbox');const did=server.id(90);server.s.docs[did]={id:did,title:'Plan',content:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Read me'}]}]},images:{},revision:3,updatedAt:'2027-01-01T01:00:00Z',updatedBy:'Ann Cruz'};server.set(app.items[0],d,{doc:did,title:'Plan'});server.set(app.items[0],x,true);server.s.partners[c.id]=[server.id(61)];server.s.links=[{c:c.id,i:app.items[0].id,t:server.id(70),b:server.id(61)},{c:c.id,i:app.items[0].id,t:server.id(79),b:server.id(61)}];});
  await page.locator('.ct-link').getByText('Solar One').waitFor();await page.locator('.ct-link.is-locked').getByText('No access').waitFor();await page.locator('.ct-check.is-checked').click();assert.equal(s.saves.length,0);
  await page.locator('.ct-doc').click();const doc=page.locator('.board-updates-drawer.bd');await doc.getByText('Read me').waitFor();assert.equal(await doc.getByRole('toolbar').isVisible().catch(()=>false),false);assert.equal(await doc.locator('[contenteditable=true]').count(),0);assert.equal(await doc.getByRole('button',{name:'Document options'}).count(),0);assert.ok(app);await finish();
 }
 { // Before the database update the picker explains it, and nothing else changes.
  const {app,page,add,finish}=await start({missing:true});
  await add('Doc');await page.getByText(/needs a database update first/).waitFor();assert.equal(app.columns.some(c=>c.data_type==='doc'),false);await add('Connect boards');await page.locator('.ct-dialog').getByText(/needs a database update first/).waitFor();await finish();
 }
 { // Phone.
  const {page,trigger,shot,finish}=await start({},{width:390,height:844},server=>{server.column('Doc','doc');server.column('Checkbox','checkbox');});
  await trigger(0,'Checkbox').click();await page.locator('.ct-check.is-checked').waitFor();await trigger(0,'Doc').click();await page.getByRole('textbox',{name:'Document text'}).waitFor();assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await shot('doc-phone');await finish();
 }
 console.log('CP_BOARD_COLUMN_TYPES_16: PASS');
}finally{await browser.close();}
