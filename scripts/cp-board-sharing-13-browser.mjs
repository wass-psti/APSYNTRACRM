/** CP-BOARD-SHARING-13 in the real app: file previews, who has seen an update and on what,
 * the Edited note, the modal, steady chat icons, one set of widths for everyone, editors
 * who are not owners, and the crowns in Invite. Fixture replies only.
 * Run: CHROME_BIN=/usr/bin/google-chrome node scripts/cp-board-sharing-13-browser.mjs */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir} from 'node:fs/promises';
import PDFDocument from 'pdfkit';
import {strToU8,zipSync} from 'fflate';
import {launchFixtureBrowser,openBoardApp} from './fixtures/board-app-fixture.mjs';
import {boardViewsServer} from './fixtures/board-views-server.mjs';
const shots=process.env.BOARD_PARITY_SCREENSHOT_DIR;if(shots)await mkdir(shots,{recursive:true});
const until=async(check,message,ms=12000)=>{const end=Date.now()+ms;for(;;){try{const value=await check();if(value)return value;}catch(error){if(Date.now()>end)throw error;}if(Date.now()>end)assert.fail(message);await new Promise(r=>setTimeout(r,50));}};
const browser=await launchFixtureBrowser();

/* Files, made here so their contents are known. */
const drawing=await browser.newPage({viewport:{width:900,height:520}});
await drawing.setContent('<body style="margin:0;background:linear-gradient(120deg,#0073ea,#00c875);font:700 64px sans-serif;color:#fff;display:grid;place-items:center;height:100vh">Site photo</body>');
const png=await drawing.screenshot();await drawing.close();
const pdf=await new Promise(done=>{const doc=new PDFDocument({size:'A4'}),parts=[];doc.on('data',x=>parts.push(x)).on('end',()=>done(Buffer.concat(parts)));doc.fontSize(26).text('Purchase order 1042');doc.moveDown().fontSize(12).text('Two pages, shown inside the update.');doc.addPage().fontSize(26).text('Second page');doc.end();});
const W='xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"',X='xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"',R='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const zip=files=>Buffer.from(zipSync(Object.fromEntries(Object.entries(files).map(([name,text])=>[name,strToU8('<?xml version="1.0" encoding="UTF-8"?>'+text)]))));
const types=(part,type)=>'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="'+part+'" ContentType="'+type+'"/></Types>';
const DOCX='application/vnd.openxmlformats-officedocument.wordprocessingml.document',XLSX='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const docx=zip({'[Content_Types].xml':types('/word/document.xml',DOCX+'.main+xml'),'word/document.xml':'<w:document '+W+'><w:body>'+['Meeting notes','Deliver the panels on Friday.','Check the wiring first.'].map(t=>'<w:p><w:r><w:t>'+t+'</w:t></w:r></w:p>').join('')+'</w:body></w:document>'});
const sheet=rows=>'<worksheet '+X+'><sheetData>'+rows.map((row,r)=>'<row r="'+(r+1)+'">'+row.map((v,c)=>'<c r="'+'ABCDEF'[c]+(r+1)+'" t="inlineStr"><is><t>'+v+'</t></is></c>').join('')+'</row>').join('')+'</sheetData></worksheet>';
const xlsx=zip({'[Content_Types].xml':types('/xl/workbook.xml',XLSX+'.main+xml'),
 'xl/workbook.xml':'<workbook '+X+' xmlns:r="'+R+'"><sheets><sheet name="Costs" sheetId="1" r:id="rId1"/><sheet name="Suppliers" sheetId="2" r:id="rId2"/></sheets></workbook>',
 'xl/_rels/workbook.xml.rels':'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="'+R+'/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="'+R+'/worksheet" Target="worksheets/sheet2.xml"/></Relationships>',
 'xl/worksheets/sheet1.xml':sheet([['Item','Qty','Cost'],['Panel','4','12,000'],['Inverter','1','38,500']]),'xl/worksheets/sheet2.xml':sheet([['Supplier'],['Fixture Solar']])});

function sharingServer({role='owner',admin=false,creatorIsMate=false,oldServer=false,clock=Date.now()}={}){
 const views=boardViewsServer({editable:role!=='viewer'}),files=new Map();
 const s={widths:{},owners:[],invited:[],removed:[],link:{enabled:true,role:'viewer',token:'a'.repeat(64)},linkCalls:[],countDelay:0,countFails:0,seen:[],schema:[]};
 const setup=app=>{
  const {id,actor,mate,boardId,items,updates,members,columns,board}=app;
  members[0].role=role;if(role!=='owner')members[1].role='owner';board.member_role=role;
  members.push({user_id:id(6),role:'editor',display_name:'Ben Admin',email:'ben@example.invalid'});
  if(creatorIsMate||role!=='owner')board.created_by=mate;
  const file=(n,name,type,bytes)=>{const storagePath=boardId+'/'+items[2].id+'/update-'+id(700)+'-'+id(700+n);files.set(storagePath,bytes);return {id:id(700+n),storagePath,fileName:name,mimeType:type,sizeBytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')};};
  // The Edited note uses Asia/Manila, not the runner's timezone. Use a
  // timestamp relative to the fixture clock so the UI and data agree.
  const editedAt=new Date(clock-25*60*1000).toISOString();
  updates[items[2].id]=[
   {id:'31',body:'Photo and papers',richContent:null,authorId:mate,createdAt:new Date(clock-864e5).toISOString(),edited:{at:editedAt,by:actor,name:'Fixture Owner'},attachments:[file(1,'site-photo.png','image/png',png),file(2,'order-1042.pdf','application/pdf',pdf),file(3,'notes.docx',DOCX,docx),file(4,'costs.xlsx',XLSX,xlsx),file(5,'readme.txt','text/plain',Buffer.from('Plain text line one\nLine two')),file(6,'plans.zip','application/zip',Buffer.from('PK not a preview'))]},
   {id:'30',body:'Never edited',richContent:null,authorId:mate,createdAt:new Date(clock-2*864e5).toISOString(),edited:null}];
 };
 const reply=async call=>{
  const {rpc,args,app,url,decorate,updates}=call,{id,actor,mate,boardId,columns}=app;
  if(url.pathname.startsWith('/storage/v1/object/')){const bytes=[...files].find(([path])=>decodeURIComponent(url.pathname).endsWith(path))?.[1];return bytes?{bytes}:{status:404,body:{message:'missing'}};}
  const missing={status:404,body:{code:'PGRST202',message:'Could not find the function'}};
  if(oldServer&&/sharing|widths|_v2$|people_v1|seen_by/.test(rpc||'')&&/widths|board_people|seen_batch_v2|seen_by|indicators_v2/.test(rpc))return missing;
  if(rpc==='work_board_access')return {body:role==='owner'||args.p_required==='view'||role==='editor'&&args.p_required==='edit'};
  if(rpc==='apsyntra_workspace_people_v1')return {body:{contract:'apsyntra-workspace-people-v1',workspaceId:app.workspaceId,people:[{id:actor,name:'Fixture Owner',jobTitle:'Operations Manager',department:'Operations'},{id:mate,name:'Ann Cruz',jobTitle:'Accountant',department:'Finance'},{id:id(6),name:'Ben Admin',department:'Engineering',admin:true},{id:id(7),name:'Cara New',jobTitle:'Technician',department:'Engineering'}]}};
  if(rpc==='wm_board_people_v1')return {body:{boardId,creatorId:app.board.created_by,admin,adminIds:[id(6),...(admin?[actor]:[])]}};
  if(rpc==='wm_board_invitable_users')return {body:[...app.members.map(m=>({user_id:m.user_id,display_name:m.display_name,email:m.email,board_role:m.role})),...(app.members.some(m=>m.user_id===id(7))?[]:[{user_id:id(7),display_name:'Cara New',email:'cara@example.invalid',board_role:null}])]};
  if(rpc==='wm_board_member_set_v1'){(args.p_member?s.invited:s.removed).push(args.p_user_id);if(args.p_member)app.members.push({user_id:id(7),role:'editor',display_name:'Cara New',email:'cara@example.invalid'});else app.members.splice(app.members.findIndex(m=>m.user_id===args.p_user_id),1);return {body:{boardId,userId:args.p_user_id,role:args.p_member?'editor':null}};}
  if(rpc==='wm_set_board_member_owner'){const m=app.members.find(m=>m.user_id===args.p_user_id);
   if(!args.p_owner&&!admin&&m.user_id===app.board.created_by)return {status:400,body:{code:'42501',message:'Only an Admin can remove the person who created this board from its owners'}};
   m.role=args.p_owner?'owner':'editor';s.owners.push([args.p_user_id,args.p_owner]);return {body:{ok:true}};}
  if(rpc==='wm_board_widths_read_v1')return {body:{boardId,canSet:role!=='viewer',widths:s.widths}};
  if(rpc==='wm_board_widths_set_v1'){s.widths={...s.widths,...args.p_widths};return {body:{boardId,canSet:true,widths:s.widths}};}
  if(rpc==='wm_board_join_link_read')return {body:{contract:'wm-board-join-link-v1',boardId,...s.link}};
  if(rpc==='wm_board_join_link_set'){s.linkCalls.push([args.p_action,args.p_role]);if(args.p_action==='disable')s.link.enabled=false;else{s.link.enabled=true;if(args.p_role)s.link.role=args.p_role;if(args.p_action==='reset')s.link.token='b'.repeat(64);}return {body:{contract:'wm-board-join-link-v1',boardId,...s.link}};}
  if(rpc==='wm_board_column_access_indicators_v2')return {body:{board_id:boardId,updated_at:app.board.updated_at,column_access_version:1,rows:columns.filter(c=>c.data_type!=='status').map(c=>({column_id:c.id,required:false,editing_restricted:c.id===id(12),view_restricted:false,editing_allowed:c.id!==id(12)||role==='owner',access_supported:true,duplicate_supported:role==='owner'}))}};
  if(rpc==='wm_board_item_update_counts_v1'){await new Promise(done=>setTimeout(done,s.countDelay));if(s.countFails>0){s.countFails--;return {status:503,body:{message:'busy'}};}return undefined;}
  if(rpc==='wm_board_update_seen_batch_v2')s.seen.push(args.p_device);
  if(rpc==='wm_board_update_seen_by_v1')return {body:{boardId,itemId:args.p_item_id,updateId:String(args.p_update_id),total:3,people:[{id:actor,name:'Fixture Owner',avatarPath:null,device:'desktop',seenAt:app.stamp()},{id:mate,name:'Ann Cruz',avatarPath:null,device:'mobile',seenAt:app.stamp()},{id:id(6),name:'Ben Admin',avatarPath:null,device:null,seenAt:app.stamp()}]}};
  if(rpc==='wm_board_item_updates_page_v6'&&args.p_item_id===app.items[2].id)return {body:{boardId,itemId:args.p_item_id,richEnabled:true,attachmentsEnabled:true,socialEnabled:true,mentionsEnabled:true,managementEnabled:true,itemSubscription:true,savedOnly:false,canPost:true,hasMore:false,totalCount:'2',pinnedUpdate:null,updates:updates.map(row=>({...decorate(row),social:{replyCount:0,reactions:{like:1},myReaction:null,seenCount:3,seenByMe:true}}))}};
  return views.reply(call);
 };
 return {s,setup,reply};
}
async function start(options={},open={}){
 const server=sharingServer(options),app=await openBoardApp(browser,{width:1600,setup:server.setup,rpcReply:server.reply,...open}),{page}=app;
 await page.locator('tr[data-bulk-row]').first().waitFor({timeout:30000});
 const icon=n=>page.locator('.board-item-open[data-id="'+app.items[n].id+'"]').first();
 const shown=n=>icon(n).evaluate(el=>[...el.querySelectorAll('svg,[data-board-update-count]')].filter(node=>{const css=getComputedStyle(node);return css.display!=='none'&&css.visibility!=='hidden'&&node.getBoundingClientRect().width>0;}).map(node=>node.classList[0]==='bu-row-empty'?'+':node.classList[0]==='bu-row-filled'?'bubble':node.textContent.trim()).filter(Boolean).join(' '));
 return {...server,app,page,icon,shown,shot:name=>shots?page.screenshot({path:shots+'/sharing-'+name+'.png'}):null,
  drawer:page.locator('.board-updates-drawer'),widthOf:key=>page.locator('.board-table-custom thead th[data-column-key="'+key+'"]').first().evaluate(el=>Math.round(el.getBoundingClientRect().width)),
  finish:async()=>{assert.deepEqual(app.errors,[]);await app.close();}};
}
try{
 for(const theme of ['light','dark']){
  // New Year's Eve in UTC is already January 1 in Manila. Keep the
  // browser clock fixed for this assertion, without freezing its timers.
  const clock=Date.parse('2026-12-31T16:30:00Z');
  const {s,app,page,icon,drawer,shot,finish}=await start({clock},{theme});
  await page.clock.setFixedTime(new Date(clock));
  await icon(2).click();const card=drawer.locator('.bu-card').first();await card.waitFor();
  // Files show what is inside them; an archive keeps its file row.
  const media=name=>card.getByRole('button',{name:'Preview '+name,exact:true});
  await media('site-photo.png').locator('img').waitFor();
  await until(()=>media('site-photo.png').locator('img').evaluate(img=>img.naturalWidth===900),'the picture itself');
  await shot('drawer-'+theme);
  await card.getByRole('button',{name:/See more/}).click();
  await media('order-1042.pdf').scrollIntoViewIfNeeded();await until(()=>media('order-1042.pdf').locator('canvas').evaluate(c=>c.width>200&&new Uint8Array(c.getContext('2d').getImageData(0,0,c.width,c.height).data.buffer).some((v,i)=>i%4===0&&v<120)),'the first PDF page is drawn');
  await shot('pdf-'+theme);
  await media('notes.docx').scrollIntoViewIfNeeded();await media('notes.docx').getByText('Deliver the panels on Friday.').waitFor();
  await media('costs.xlsx').scrollIntoViewIfNeeded();await media('costs.xlsx').getByText('38,500').waitFor();await shot('office-'+theme);
  await media('readme.txt').scrollIntoViewIfNeeded();await media('readme.txt').getByText(/Line two/).waitFor();
  assert.equal(await media('plans.zip').count(),0);await card.getByRole('button',{name:'Download plans.zip'}).waitFor();
  // Full size, with sheets and steps.
  await media('costs.xlsx').click();const viewer=page.locator('.bu-viewer');await viewer.getByRole('button',{name:'Suppliers'}).click();await viewer.getByText('Fixture Solar').waitFor();await shot('viewer-'+theme);
  await page.keyboard.press('ArrowLeft');await viewer.getByText('Meeting notes').waitFor();
  const saved=page.waitForEvent('download');await viewer.getByRole('button',{name:'Download notes.docx'}).click();assert.equal((await saved).suggestedFilename(),'notes.docx');
  await page.keyboard.press('Escape');await viewer.waitFor({state:'detached'});assert.equal(await drawer.isVisible(),true,'closing the file keeps the updates open');
  // A chosen picture shows before the update is posted.
  await drawer.locator('#board-update-body').click();await drawer.locator('.bu-composer .tiptap').waitFor();await drawer.getByLabel('Choose update attachments').first().setInputFiles({name:'before-post.png',mimeType:'image/png',buffer:png});
  await until(()=>drawer.locator('.bu-attached-picture').evaluate(img=>img.naturalWidth===900),'the chosen picture');await shot('composer-'+theme);
  // Who has seen it, on what.
  const seen=card.locator('.bu-seen');await seen.scrollIntoViewIfNeeded();await seen.hover();const note=page.locator('.bu-note');await note.getByText('Ann Cruz').waitFor();
  assert.deepEqual(await note.locator('li').evaluateAll(rows=>rows.map(row=>[row.children[1].textContent,row.querySelector('svg')?.getAttribute('aria-label')||row.querySelector('[role=img]')?.getAttribute('aria-label')||row.querySelector('.bu-sr')?.textContent||''])).then(rows=>rows.map(row=>row[0])),['Fixture Owner','Ann Cruz','Ben Admin']);
  await shot('seen-'+theme);await page.mouse.move(5,5);await note.waitFor({state:'detached'});
  const edited=card.locator('.bu-edited');assert.match(await edited.textContent(),/Edited/);await edited.hover();await note.waitFor();assert.equal(await note.textContent(),'Today at 12:05 AM by Fixture Owner');await shot('edited-'+theme);await page.mouse.move(5,5);await note.waitFor({state:'detached'});
  assert.equal(await drawer.locator('.bu-card').nth(1).locator('.bu-edited').count(),0,'an update that was never edited is not marked');
  // Almost the whole window, and back.
  await drawer.getByRole('button',{name:'Open as modal'}).click();const modal=page.locator('.board-updates-backdrop.bu-expanded>.board-updates-drawer');await modal.waitFor();
  const box=await until(async()=>{const b=await modal.boundingBox();return b.width>1400&&b;},'nearly the full width');assert.ok(box.height>740&&box.x>0,JSON.stringify(box));await drawer.locator('.bu-scroll').evaluate(el=>el.scrollTo(0,0));await shot('modal-'+theme);
  await drawer.getByRole('button',{name:'Open as side panel'}).click();await until(async()=>(await drawer.boundingBox()).width<900,'the side panel again');
  await drawer.getByRole('button',{name:'Close item updates'}).click();await drawer.waitFor({state:'hidden'});
  // A column resized by an editor is the same for everyone.
  const key='col:'+app.id(12),handle=page.locator('.board-column-resize[data-column-key="'+key+'"]').first();
  {const at=await handle.boundingBox();await page.mouse.move(at.x+at.width/2,at.y+at.height/2);await page.mouse.down();await page.mouse.move(at.x+92,at.y+5,{steps:6});await page.mouse.up();await until(()=>s.widths[key]>150,'the width was saved for the board');}
  await finish();
 }

 // Chat icons: hidden until first known, then kept through a reload and a failed read.
 {
  const {s,app,page,shown,finish}=await start();
  await until(async()=>/^bubble 2$/.test(await shown(2)),'a filled bubble with its number');assert.equal(await shown(0),'+');assert.equal(await shown(1),'bubble 1');
  s.countDelay=4000;s.countFails=1;
  await page.reload({waitUntil:'domcontentloaded'});await page.locator('tr[data-bulk-row]').first().waitFor({timeout:30000});
  await until(async()=>await shown(2)==='bubble 2','the number is there before the server answers',3000);assert.equal(await shown(0),'+');
  s.countDelay=0;app.updates[app.items[0].id]=[{id:'40',body:'New',authorId:app.mate,createdAt:app.stamp()}];
  await until(async()=>await shown(0)==='bubble 1','a failed count is asked again',20000);
  await finish();
 }

 // An invited editor sees the same table and can add and rename columns, but not a locked one.
 const looks={};
 for(const role of ['owner','editor','viewer']){
  const run=await start({role});Object.assign(run.s.widths,{record:420,['col:'+run.app.id(10)]:210,['col:'+run.app.id(11)]:130});
  await run.page.reload({waitUntil:'domcontentloaded'});await run.page.locator('tr[data-bulk-row]').first().waitFor({timeout:30000});
  await until(async()=>await run.widthOf('record')===420,role+' has the board width');
  looks[role]=await run.page.evaluate(()=>({heads:[...document.querySelectorAll('.board-table-custom')][0]?[...document.querySelectorAll('.board-table-custom')[0].querySelectorAll('thead th')].map(th=>Math.round(th.getBoundingClientRect().width)):[],rows:[...document.querySelectorAll('tr[data-bulk-row]')].map(tr=>Math.round(tr.getBoundingClientRect().height))}));
  await run.shot('as-'+role);
  if(role==='editor'){
   const {page,app}=run,head=id=>page.locator('.board-table-custom thead th[data-column-key="col:'+app.id(id)+'"]').first();
   assert.ok(await page.locator('[data-action="board-add-column"]').count()>0,'editors can add a column');
   await head(11).hover();await head(11).locator('[data-action="board-column-context"]').first().click();
   const menu=page.locator('#board-header-context-menu');await menu.waitFor();await run.shot('editor-menu');
   const text=await menu.innerText();assert.match(text,/Rename/);assert.doesNotMatch(text,/\bDelete\b/);await page.keyboard.press('Escape');
  }
  await run.finish();
 }
 assert.deepEqual(looks.editor,looks.owner,'an editor sees the owner\'s widths and heights');assert.deepEqual(looks.viewer,looks.owner,'so does a viewer');

 // Invite: job titles, blue crowns for owners only, and the creator's crown.
 const invite=async page=>{await page.locator('[data-action="board-share-preview"]:visible').last().click();const dialog=page.locator('.aps-invite-dialog');await dialog.waitFor();return dialog;};
 {
  const {s,app,page,shot,finish}=await start({creatorIsMate:true});app.members[1].role='owner';await page.reload();await page.locator('tr[data-bulk-row]').first().waitFor({timeout:30000});
  const dialog=await invite(page),line=name=>dialog.locator('.aps-invite-person').filter({hasText:name});await shot('invite-owner');
  assert.equal(await line('Ann Cruz').locator('small').textContent(),'Accountant');assert.equal(await line('Ben Admin').locator('small').textContent(),'Engineering');
  assert.doesNotMatch(await dialog.innerText(),/Board owner|Viewer|Editor|join as/);
  assert.equal(await dialog.locator('.aps-invite-crown.is-owner').count(),2);
  assert.equal(await line('Ann Cruz').locator('[data-aps-invite-owner]').count(),0,'an owner cannot take the creator\'s crown');
  assert.equal(await line('Ben Admin').locator('[data-aps-invite-revoke]').count(),0,'an Admin stays on the board');
  await line('Ben Admin').locator('[data-aps-invite-owner]').click();await until(()=>s.owners.length===1,'crowned');await line('Ben Admin').locator('.is-owner').waitFor();
  await dialog.locator('#aps-invite-search').fill('Cara');await page.locator('[data-aps-invite-assign]').click();await until(()=>s.invited.length===1,'invited');await line('Cara New').waitFor();
  await line('Cara New').hover();await line('Cara New').locator('[data-aps-invite-revoke]').click();await until(()=>s.removed.length===1,'removed');await line('Cara New').waitFor({state:'detached'});
  await dialog.getByRole('button',{name:'Close invitation dialog'}).click();
  // The link lets people edit; reset and turn off are in the board menu.
  await page.locator('[data-action="board-copy-link"]').first().click();await until(()=>s.link.role==='editor','the link is for editors');
  const link=async name=>{await page.locator('.mb-board-options-trigger').click();await page.locator('[data-mb-option-branch="link"]').click();await shot('board-menu');await page.getByRole('button',{name}).click();};
  await link('Reset board link');await page.getByRole('button',{name:'Reset link',exact:true}).click();await until(()=>s.link.token[0]==='b','reset');
  await link('Turn off board link');await page.getByRole('button',{name:'Turn off',exact:true}).click();await until(()=>!s.link.enabled,'turned off');
  await finish();
 }
 {
  const {s,app,page,shot,finish}=await start({creatorIsMate:true,admin:true},{theme:'dark'});app.members[1].role='owner';await page.reload();await page.locator('tr[data-bulk-row]').first().waitFor({timeout:30000});
  const dialog=await invite(page);await shot('invite-admin-dark');await dialog.locator('[data-aps-invite-owner="'+app.mate+'"]').click();await until(()=>s.owners.some(([who,owner])=>who===app.mate&&!owner),'an Admin takes the creator\'s crown');await finish();
 }
 // Before the database update is installed, the board still works.
 {const {icon,drawer,finish,app}=await start({oldServer:true});await icon(2).click();await drawer.locator('.bu-card').first().waitFor();assert.ok(app.calls.length);await finish();}
 // Phone.
 {const {icon,drawer,shot,finish}=await start({},{width:390});await icon(2).click();await drawer.locator('.bu-preview.is-image img').waitFor();await shot('phone');await drawer.locator('.bu-seen').first().scrollIntoViewIfNeeded();await drawer.locator('.bu-seen').first().click();await drawer.page().locator('.bu-note').waitFor();await shot('phone-seen');await finish();}
 console.log('CP_BOARD_SHARING_13_BROWSER_PASS');
}finally{await browser.close();}
