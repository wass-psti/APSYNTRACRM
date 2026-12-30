/** CP-BOARD-UPDATES-11: the actual CRM entry against isolated, signed-contract
 * responses. No live credentials, network or production writes. */
import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {extname,resolve,sep} from 'node:path';
import {chromium} from 'playwright';
import {WORK_MANAGEMENT_WORKSPACE_ID as workspaceId} from '../frontend/workspace-identity.js';
const origin='http://localhost',root=process.cwd(),id=n=>'12345678-0000-4000-8000-'+String(n).padStart(12,'0');
const actor=id(1),mate=id(5),boardId=id(2),email='updates-fixture@example.invalid',shots=process.env.BOARD_PARITY_SCREENSHOT_DIR;
const mime={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2'};
if(shots)await mkdir(shots,{recursive:true});
const browser=await chromium.launch({headless:true,...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{})});
try{
for(const [width,theme] of [[1440,'light'],[1440,'dark'],[390,'light']]){
 let clock=Date.parse('2026-12-29T10:00:00Z');const stamp=()=>new Date(clock+=1000).toISOString();
 const labels=[['done','Done','#00c875'],['in_progress','Working on it','#fdab3d'],['mb107_default','Default Label','#c4c4c4']].map(([key,name,color],position)=>({id:key,name,color,position,active:true,description:''}));
 const board={id:boardId,workspace_id:workspaceId,name:'Fixture board',description:'',status:'active',archived_at:null,trashed_at:null,created_by:actor,created_at:stamp(),updated_at:stamp(),item_count:5,member_role:'owner',board_type:'private'};
 const groups=[{id:id(3),board_id:boardId,title:'Group Title',position:0,accent_color:'#579bfc',updated_at:stamp()},{id:id(4),board_id:boardId,title:'Second group',position:1,accent_color:'#a25ddc',updated_at:stamp()}];
 let columns=[['Status','status',{labels,default_label_id:'mb107_default'}],['Date','date',{}],['Budget','number',{}]].map(([name,data_type,config],i)=>({id:id(10+i),board_id:boardId,name,data_type,column_key:'custom:fixture-'+i,position:i,system_key:null,visible:true,required:false,config,updated_at:stamp()}));
 const items=Array.from({length:5},(_,i)=>({id:id(100+i),board_id:boardId,group_id:groups[i<3?0:1].id,title:'Item '+(i+1),position:i<3?i:i-3,archived_at:null,created_by:actor,created_at:stamp(),updated_at:stamp(),status:'not_started'}));
 const values=[{item_id:items[0].id,column_id:id(10),value:'in_progress'},{item_id:items[1].id,column_id:id(10),value:'done'},{item_id:items[3].id,column_id:id(12),value:'40'}];
 let deleted=null;const members=[{user_id:actor,role:'owner',display_name:'Fixture Owner',email},{user_id:mate,role:'editor',display_name:'Ann Cruz',email:'ann@example.invalid'}];
 const task=(text,checked)=>({type:'taskItem',attrs:{checked},content:[{type:'paragraph',content:[{type:'text',text}]}]});
 const updates={[items[1].id]:[{id:'7',body:'@Ann Cruz ready\nFirst\nSecond',authorId:mate,createdAt:stamp(),richContent:{version:1,document:{type:'doc',content:[{type:'paragraph',content:[{type:'mention',attrs:{id:mate,label:'Ann Cruz'}},{type:'text',text:' ready'}]},{type:'taskList',content:[task('First',true),task('Second',false)]}]}}}]};
 const social={replyCount:0,reactions:{},myReaction:null,seenCount:0,seenByMe:false};
 const context=await browser.newContext({viewport:{width,height:820},isMobile:width===390,hasTouch:width===390,serviceWorkers:'block'});
 await context.addInitScript(({actor,email,theme})=>{
  localStorage.setItem('apsyntra.crm.auth.v1',JSON.stringify({access_token:'disposable-signed-access',refresh_token:'disposable-signed-refresh',expires_at:Math.floor(Date.now()/1e3)+3600,user:{id:actor,email}}));
  localStorage.setItem('apsyntra.monday-ui-theme',theme);
 },{actor,email,theme});
 const calls=[],errors=[],posts=[{id:'40',body:'Welcome to the board',richContent:null,authorId:mate,createdAt:stamp(),replies:[]}];
 await context.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url());
  if(u.origin===origin){
   const path=resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!path.startsWith(root+sep))return route.abort();
   try{return await route.fulfill({status:200,contentType:mime[extname(path)]||'application/octet-stream',body:await readFile(path)});}
   catch{return route.fulfill({status:404,body:'missing'});}
  }
  if(!u.hostname.endsWith('.supabase.co'))return route.abort();
  const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET,POST,PUT,DELETE,OPTIONS','Access-Control-Allow-Headers':'apikey,authorization,content-type,x-client-info'};
  if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
  const rpc=u.pathname.match(/^\/rest\/v1\/rpc\/(.+)$/)?.[1];let args={};try{args=req.postDataJSON()||{}}catch{}
  if(rpc)calls.push([rpc,args]);
  const reply=(value,status=200)=>route.fulfill({status,headers,contentType:'application/json',body:JSON.stringify(value)});
  if(u.pathname==='/auth/v1/user')return reply({id:actor,email});
  const live=items.filter(item=>!item.archived_at).sort((a,b)=>a.position-b.position||a.id.localeCompare(b.id)),list=updates[args.p_item_id]||[];
  const decorate=row=>({attachments:[],mentions:[],updatedAt:row.createdAt,...row,boardId,itemId:args.p_item_id,social,management:{pinned:false,bookmarked:false,canEdit:row.authorId===actor,canDelete:true,canPin:true}});
  if(rpc==='wm_board_discussion_read_v1'||rpc==='wm_board_discussion_mark_v1'||rpc==='wm_board_discussion_post_v1'||rpc==='wm_board_discussion_thread_v1'){
   const full=row=>({...decorate(row),itemId:boardId,social:{...social,replyCount:row.replies.length,seenByMe:!!row.seen,seenCount:row.seen?1:0},management:{pinned:false,bookmarked:false,canEdit:row.authorId===actor,canDelete:true,canPin:true}});
   const said=row=>({attachments:[],teams:[],mentions:[],...row}),post=posts.find(row=>row.id===String(args.p_post_id));
   if(rpc.endsWith('mark_v1')){for(const row of posts)row.seen=true;return reply({boardId,itemId:boardId,updates:args.p_post_ids.map(postId=>({id:postId,social:full(posts.find(row=>row.id===postId)).social}))});}
   if(rpc.endsWith('thread_v1'))return reply({boardId,itemId:boardId,updateId:post.id,replies:post.replies.map(said),hasMore:false,social:full(post).social});
   if(rpc.endsWith('post_v1')){
    const row={body:args.p_body,richContent:args.p_rich_content,authorId:actor,createdAt:new Date().toISOString(),mentions:[]};
    if(post){post.replies.push({id:id(700+post.replies.length),...row});return reply({boardId,itemId:boardId,updateId:post.id,reply:said(post.replies.at(-1)),social:full(post).social});}
    posts.unshift({...row,id:String(50+posts.length),replies:[]});return reply(full(posts[0]));
   }
   if(args.p_post_id)return reply(full(post));
   return reply({boardId,itemId:boardId,richEnabled:true,attachmentsEnabled:true,socialEnabled:true,mentionsEnabled:true,managementEnabled:true,savedOnly:false,canPost:true,hasMore:false,totalCount:String(posts.length),updates:posts.map(full),pinnedUpdate:null,
    directory:{canEdit:true,itemMembers:[],people:[{id:mate,label:'Ann Cruz',title:'Accountant',avatarPath:null,self:false},{id:actor,label:'Fixture Owner',title:'',avatarPath:null,self:true}]}});
  }
  if(rpc==='wm_board_type_set_v1'){board.board_type=args.p_type;board.updated_at=stamp();return reply({boardId,type:args.p_type,changed:true,memberCount:2});}
  if(rpc==='wm_list_recoverable_board_columns')return reply([]);
  if(rpc==='wm_delete_board_column_recoverable'){
   const column=columns.find(row=>row.id===args.p_column_id),kept=values.filter(row=>row.column_id===column.id);
   assert.equal(args.p_expected_updated_at,board.updated_at);assert.equal(args.p_confirmation,'DELETE '+column.name);assert.equal(args.p_expected_value_count,kept.length);
   deleted={column,kept,deletionId:id(900)};columns=columns.filter(row=>row!==column);for(const row of kept)values.splice(values.indexOf(row),1);board.updated_at=stamp();
   return reply({board_id:boardId,column_id:column.id,deletion_id:deleted.deletionId,action:'delete-recoverable',value_rows:kept.length,updated_at:board.updated_at});
  }
  if(rpc==='wm_restore_board_column_recoverable'){
   assert.equal(args.p_deletion_id,deleted.deletionId);columns=[...columns,deleted.column].sort((a,b)=>a.position-b.position);values.push(...deleted.kept);board.updated_at=stamp();
   return reply({board_id:boardId,column_id:deleted.column.id,deletion_id:deleted.deletionId,action:'restore-recoverable',value_rows:deleted.kept.length,updated_at:board.updated_at});
  }
  if(rpc==='wm_board_update_post_mentions_v1'){
   assert.deepEqual(args.p_recipients,[mate]);
   const row={id:String(20+calls.length),body:args.p_body,authorId:actor,createdAt:new Date().toISOString(),richContent:args.p_rich_content,mentions:[{id:mate,label:'Ann Cruz'}]};
   updates[args.p_item_id]=[row,...list];return reply(decorate(row));
  }
  const mapped={
   wm_auth_access_context:{user_id:actor,workspace_id:workspaceId,profile:{id:actor,status:'active',platform_role:'member',email,display_name:'Fixture Owner',avatar_path:null,updated_at:'2026-12-29T10:00:00Z'}},
   wm_list_boards:args.p_status==='active'?[board]:[],
   wm_get_board_shell:{board,groups,columns,members},
   wm_get_board_items_page:{items:live,values,has_more:false,next_cursor:null,counts:{total_count:live.length,active_count:live.length,archived_count:0,groups:groups.map(g=>{const n=live.filter(i=>i.group_id===g.id).length;return {group_id:g.id,total_count:n,active_count:n,archived_count:0};})}},
   work_board_access:true,
   wm_board_ui_read:{board_id:boardId,revision:1,primary_label:'Item',column_labels:{},tabs:[{key:'items',label:'Board items',visible:true,schema_mode:'item_only_v1',column_order:columns.map(c=>c.id)}]},
   wm_board_group_view_read:{board_id:boardId,groups:groups.map(g=>({group_id:g.id,collapsed:false,revision:1}))},
   wm_board_item_update_counts_v1:{boardId,counts:(args.p_item_ids||[]).map(itemId=>{const rows=updates[itemId]||[];let done=0,total=0;const walk=n=>{if(n?.type==='taskItem'){total++;if(n.attrs.checked)done++;}n?.content?.forEach(walk);};rows.forEach(r=>walk(r.richContent?.document));return {itemId,count:String(rows.length),latestCreatedAt:rows[0]?.createdAt??null,checklist:{done,total}};})},
   wm_board_item_updates_page_v6:{boardId,itemId:args.p_item_id,richEnabled:true,attachmentsEnabled:true,socialEnabled:true,mentionsEnabled:true,managementEnabled:true,itemSubscription:true,savedOnly:!!args.p_saved_only,canPost:true,hasMore:false,totalCount:String(list.length),updates:list.map(decorate),pinnedUpdate:null},
   wm_board_mention_directory_v2:{boardId,itemId:args.p_item_id,canEdit:true,itemMembers:[actor],people:[{id:mate,label:'Ann Cruz',title:'Accountant',avatarPath:null,self:false},{id:actor,label:'Fixture Owner',title:'',avatarPath:null,self:true}]},
   wm_board_update_seen_batch_v1:{boardId,itemId:args.p_item_id,updates:(args.p_update_ids||[]).map(updateId=>({id:updateId,social:{...social,seenCount:1,seenByMe:true}}))}
  };
  return reply(mapped[rpc]??false);
 });
 const page=await context.newPage();page.setDefaultTimeout(15000);page.on('pageerror',e=>errors.push(e.message));
 const shot=name=>shots?page.screenshot({path:shots+'/m11-'+name+'-'+width+'-'+theme+'.png'}):null;
 try{
  await page.goto(origin+'/#/boards/'+boardId+'/items',{waitUntil:'domcontentloaded'});
  const icon=n=>page.locator('[data-action="board-item-detail"][data-id="'+items[n].id+'"]').first();
  const name=n=>page.locator('[data-board-name="open"][data-item-id="'+items[n].id+'"]');
  await name(0).waitFor({timeout:30000});
  await page.waitForFunction(id=>document.querySelector('[data-board-update-count="'+id+'"]')?.textContent==='1',items[1].id);
  // Icon: an empty bubble with a plus, or a filled bubble with the count.
  const shown=n=>icon(n).evaluate(el=>[...el.querySelectorAll('svg')].filter(svg=>getComputedStyle(svg).display!=='none').map(svg=>svg.classList[0]));
  assert.deepEqual(await shown(0),['bu-row-empty']);assert.deepEqual(await shown(1),['bu-row-filled']);
  assert.equal(await icon(0).getAttribute('data-aps-board-tip'),'Write a new update');
  const ring=page.locator('[data-board-checklist="'+items[1].id+'"]');
  assert.equal(await ring.getAttribute('data-aps-board-tip'),'Checklist 1/2');assert.equal(await ring.isVisible(),true);
  await shot('board');
  const drawer=page.locator('.board-updates-drawer');
  // One click on the name opens the panel and highlights the row.
  await name(0).click();await drawer.getByText('No updates yet',{exact:true}).waitFor();
  assert.equal(await page.locator('tr.bu-row-open').count(),1);
  await drawer.locator('#board-update-body').click();const editor=drawer.locator('.bu-composer .tiptap');await editor.waitFor();
  await editor.pressSequentially('Hi @ann');await page.locator('.bu-mention-list [role=option]').filter({hasText:'Ann Cruz'}).waitFor();await editor.press('Enter');await editor.pressSequentially('please check');
  await drawer.getByRole('button',{name:'Update',exact:true}).click();
  await drawer.locator('.bu-card .bu-mention').getByText('@Ann Cruz').waitFor();await shot('panel');
  await page.waitForFunction(id=>document.querySelector('[data-board-update-count="'+id+'"]')?.textContent==='1',items[0].id);
  assert.deepEqual(await shown(0),['bu-row-filled']);
  if(width>700){
   await drawer.getByRole('button',{name:'Expand updates'}).click();
   await drawer.getByRole('button',{name:'Next item',exact:true}).click();
   await page.locator('.bu-expanded #board-updates-title').getByText('Item 2',{exact:true}).waitFor();
   assert.equal(await drawer.getByRole('button',{name:'Previous item',exact:true}).isEnabled(),true);
   await drawer.getByText('First',{exact:true}).waitFor();await shot('expanded');
  }
  await drawer.getByRole('button',{name:'Close item updates'}).click();await drawer.waitFor({state:'hidden'});
  assert.equal(await page.locator('tr.bu-row-open').count(),0);
  // Double-click renames without opening the panel; so does the pencil.
  const input=page.locator('[data-inline-cell-form][data-column-key="record"] input[name=value]');
  await name(2).dblclick();await input.waitFor();await page.waitForTimeout(300);
  assert.equal(await drawer.count(),0);assert.equal(await input.inputValue(),'Item 3');await input.press('Escape');await name(2).waitFor();
  if(width>700){await name(2).hover();await page.locator('[data-action="board-item-rename"][data-id="'+items[2].id+'"]').click();await input.waitFor();await input.press('Escape');await name(2).waitFor();}
  // A link to one item opens its panel.
  await page.evaluate(hash=>{location.hash=hash;},'#/boards/'+boardId+'/items?item='+items[1].id);
  await drawer.getByText('First',{exact:true}).waitFor();
  await drawer.getByRole('button',{name:'Close item updates'}).click();
  // Columns are one shared set: deleting removes it from every group, Undo returns it.
  const heads=()=>page.locator('.board-table-custom').evaluateAll(tables=>tables.map(table=>[...table.querySelectorAll('thead th')].map(th=>th.dataset.columnKey||'').filter(key=>key.startsWith('col:')).join()));
  if(width>700){
   const before=await heads();assert.equal(before.length,2);assert.equal(before[0],before[1]);assert.equal(before[0].split(',').length,3);
   const header=page.locator('.board-table-custom').nth(1).locator('thead th[data-column-key="col:'+id(12)+'"]');
   await header.hover();await header.locator('[data-action="board-column-context"],[data-column-menu],summary,button[aria-haspopup]').last().click();
   await page.getByRole('menuitem',{name:'Delete',exact:true}).or(page.locator('[data-action="board-column-delete-custom"]')).first().click();
   await page.getByText('Delete Budget column?').waitFor();
   await page.getByText(/keep this column in your trash for 30 days/).waitFor();await shot('column-delete');
   await page.locator('.modal-backdrop').getByRole('button',{name:'Delete',exact:true}).click();
   await page.getByText('Column Budget deleted.').waitFor();
   const after=await heads();assert.equal(after[0],after[1]);assert.equal(after[0].split(',').length,2);await shot('column-undo');
   await page.getByRole('button',{name:'Undo',exact:true}).click();await page.getByText('Column Budget restored.').waitFor();
   assert.deepEqual(await heads(),before);
  }
  // Board Discussion: saved posts with formatting, mentions and replies.
  await page.locator('[data-aps-board-local="discussion"]').click();
  await drawer.getByText('Welcome to the board',{exact:true}).waitFor();
  assert.equal(await drawer.locator('.bu-tabs,.bu-members,.bu-item-menu').count(),0);
  await drawer.locator('#board-update-body').click();await editor.waitFor();
  await editor.pressSequentially('@ann');await page.locator('.bu-mention-list [role=option]').filter({hasText:'Ann Cruz'}).waitFor();
  assert.equal(await page.getByText('Everyone on this item').count(),0);
  await editor.press('Enter');await editor.press('Control+b');await editor.pressSequentially('kickoff');
  // In dark mode the theme adapter once fought the editor over these and froze the page.
  await editor.press('Enter');await drawer.getByRole('button',{name:'Checklist',exact:true}).click({timeout:8000});await editor.pressSequentially('agenda');await shot('discussion-writing');
  assert.equal(await drawer.locator('.bu-composer input[type=file]').count(),0);
  await drawer.getByRole('button',{name:'Update',exact:true}).click();
  const post=drawer.locator('.bu-card').first();await post.locator('strong').getByText('kickoff').waitFor();await post.locator('.bu-mention').getByText('@Ann Cruz').waitFor();
  await post.getByRole('button',{name:'Reply',exact:true}).click();await post.locator('.tiptap').pressSequentially('On it');
  assert.equal(await post.locator('input[type=file]').count(),0);
  await post.locator('.bu-reply-composer button[type=submit]').click();await post.locator('.bu-reply-bubble').getByText('On it').waitFor();await shot('discussion');
  await post.getByRole('button',{name:'Update actions'}).click();assert.equal(await post.getByText(/Bookmark/).count(),0);await page.keyboard.press('Escape');
  await drawer.getByRole('button',{name:'Close discussion'}).click();await drawer.waitFor({state:'hidden'});
  await page.evaluate(hash=>{location.hash=hash;},'#/boards/'+boardId+'/items?updateItem='+boardId+'&update=40');
  await drawer.getByText('Welcome to the board',{exact:true}).waitFor();await drawer.getByRole('button',{name:'See all updates'}).waitFor();
  await drawer.getByRole('button',{name:'Close discussion'}).click();
  // Board type.
  if(width>700){
   await page.locator('.mb-title-trigger').click();await page.getByRole('button',{name:'Board type: Private'}).click();await shot('type');
   await page.locator('[data-action="board-type-change"]').click();
   await page.getByRole('button',{name:'Change to Main',exact:true}).click();await page.getByText('This is now a Main board').waitFor();
   assert.deepEqual(calls.filter(([rpc])=>rpc==='wm_board_type_set_v1').map(([,args])=>args),[{p_board_id:boardId,p_type:'main'}]);
   await page.locator('.mb-title-trigger').click();await page.getByRole('button',{name:'Board type: Main'}).waitFor();await page.keyboard.press('Escape');
  }
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.deepEqual(errors,[]);
  console.log('BOARD_UPDATES_MONDAY_APP_PASS '+JSON.stringify({width,theme,nameOpens:true,rename:true,mention:true,columnUndo:width>700,boardType:width>700}));
 }catch(error){await page.screenshot({path:(shots||'/tmp')+'/m11-failure.png'}).catch(()=>{});console.error('Page errors',errors,'calls',calls.slice(-6).map(([rpc])=>rpc));throw error;}
 await context.close();
}
}finally{await browser.close();}
