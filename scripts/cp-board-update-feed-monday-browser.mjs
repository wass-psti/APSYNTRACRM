/** The Update feed window in the real app, with a signed-contract fixture feed.
 * Run: CHROME_BIN=/usr/bin/google-chrome node scripts/cp-board-update-feed-monday-browser.mjs */
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {launchFixtureBrowser,openBoardApp} from './fixtures/board-app-fixture.mjs';
const shots=process.env.BOARD_SCREENSHOTS;if(shots)await mkdir(shots,{recursive:true});
const browser=await launchFixtureBrowser();
try{
 for(const [width,theme] of [[1440,'light'],[1440,'dark'],[390,'light']]){
  const feed=[],followed=new Map(),read=new Set(),calls=[],managed=[];let refuse=0;
  const app=await openBoardApp(browser,{width,theme,setup:api=>{
   const boards=[[api.boardId,'Order Intake'],[api.id(201),'Fund Released Tracker'],[api.id(202),'Announcement'],[api.id(203),'Someone else’s board'],[api.id(204),'Quiet board']];
   api.feedBoards=boards;boards.forEach(([board],i)=>followed.set(board,i!==3));
   const body=['Delivery receipt attached for checking.',Array.from({length:18},(_,i)=>'Line '+(i+1)+' of a long liquidation note').join('\n'),'Short announcement.','Not followed, but open to you.','Second order update.'];
   [0,1,2,3,0].forEach((n,i)=>feed.push({id:String(90-i),n,body:body[i],by:i%2?api.actor:api.mate,mentioned:i===1,bookmarked:i===2,at:new Date(Date.now()-[1,13,30,50,400][i]*36e5).toISOString()}));
  },rpcReply:({rpc,args,app:api})=>{
   const boards=api.feedBoards,scope={workspaceId:api.workspaceId,userId:api.actor};
   if(rpc?.startsWith('wm_board_')&&rpc.includes('feed'))calls.push([rpc,args]);
   const has=(row,filter)=>filter==='unread'?!read.has(row.id):filter==='subscribed'?followed.get(boards[row.n][0]):filter==='mentioned'?row.mentioned:filter==='bookmarked'?row.bookmarked:true;
   if(rpc==='wm_board_update_feed_v2'){
    const pool=feed.filter(row=>!args.p_board_id||boards[row.n][0]===args.p_board_id),list=pool.filter(row=>has(row,args.p_filter));
    const count=board=>String(feed.filter(row=>!read.has(row.id)&&boards[row.n][0]===board).length);
    return {...scope,filter:args.p_filter,boardId:args.p_board_id,hasMore:false,unreadCount:String(feed.filter(row=>!read.has(row.id)).length),filterUnreadCount:String(list.filter(row=>!read.has(row.id)).length),
     cutoffAt:new Date().toISOString(),cutoffId:'90',boards:boards.map(([id,name])=>({id,name,subscribed:followed.get(id),unreadCount:count(id)})),
     boardAuthors:Object.fromEntries(boards.map(([id])=>[id,{[api.actor]:'Fixture Owner',[api.mate]:'Ann Cruz'}])),
     items:list.map(row=>({id:row.id,boardId:boards[row.n][0],itemId:row.n?api.id(300+row.n):api.items[1].id,boardName:boards[row.n][1],itemTitle:row.n?'Item of '+boards[row.n][1]:'Item 2',body:row.body,authorId:row.by,authorName:row.by===api.mate?'Ann Cruz':'Fixture Owner',
      createdAt:row.at,updatedAt:row.updated??row.at,read:read.has(row.id),mentioned:row.mentioned,bookmarked:row.bookmarked,canPost:true,itemSubscription:followed.get(boards[row.n][0]),mentions:[],richContent:row.rich??null,attachments:[],
      social:{replyCount:0,reactions:{},myReaction:null,seenCount:4,seenByMe:true}}))};
   }
   if(rpc==='wm_board_update_manage_v1'){
    managed.push(args);if(refuse){refuse--;return {status:409,body:{code:'40001',message:'Update changed'}};}
    const row=feed.find(x=>x.id===args.p_update_id),itemId=row.n?api.id(300+row.n):api.items[1].id;
    assert.equal(args.p_board_id,boards[row.n][0]);assert.equal(args.p_item_id,itemId);
    if(args.p_action==='delete'){assert.equal(row.by,api.actor);assert.equal(args.p_expected_updated_at,row.updated??row.at);feed.splice(feed.indexOf(row),1);return {boardId:args.p_board_id,itemId,id:row.id,deleted:true};}
    if(args.p_action==='bookmark')row.bookmarked=args.p_desired;
    if(args.p_action==='edit'){assert.equal(row.by,api.actor);row.body=args.p_body;row.rich=args.p_rich_content;row.updated=new Date().toISOString();}
    return {body:{boardId:args.p_board_id,itemId,id:row.id,body:row.body,authorId:row.by,createdAt:row.at,updatedAt:row.updated??row.at,edited:null,richContent:row.rich??null,attachments:[],mentions:[],social:{replyCount:0,reactions:{},myReaction:null,seenCount:4,seenByMe:true},
     management:{pinned:false,bookmarked:row.bookmarked,canEdit:row.by===api.actor,canDelete:row.by===api.actor,canPin:true}}};
   }
   if(rpc==='wm_board_update_feed_mark_v1'){read[args.p_read?'add':'delete'](args.p_update_id);return {...scope,id:args.p_update_id,read:args.p_read};}
   if(rpc==='wm_board_feed_mark_all_v1'){const due=feed.filter(row=>!read.has(row.id)&&has(row,args.p_filter)&&(!args.p_board_id||boards[row.n][0]===args.p_board_id));due.forEach(row=>read.add(row.id));return {...scope,filter:args.p_filter,boardId:args.p_board_id,markedCount:String(due.length)};}
   if(rpc==='wm_board_feed_subscription_v1'){followed.set(args.p_board_id,args.p_subscribed);return {...scope,boardId:args.p_board_id,subscribed:args.p_subscribed};}
  }}),{page}=app;
  try{
   await page.locator('tr[data-bulk-row]').first().waitFor({timeout:30000});
   await page.evaluate(()=>document.dispatchEvent(new CustomEvent('apsyntra:boards:feed')));
   const win=page.locator('.bu-feed-overlay'),cards=win.locator('.bu-workspace-feed-card'),shot=async name=>{if(shots){await page.waitForTimeout(250);await page.screenshot({path:shots+'/feed-'+name+'-'+width+'-'+theme+'.png'});}};
   const list=win.getByRole('group',{name:'Filter by Board'}),board=async name=>{if(width<800&&!await list.isVisible())await win.locator('.bu-feed-current').click();return list.getByRole('button',{name:new RegExp('^'+name)});};
   const api=app.app??app,tab0=name=>win.locator('.bu-feed-tabs').getByRole('button',{name});
   const ids=()=>cards.evaluateAll(all=>all.map(x=>x.dataset.feedUpdate));
   await win.getByRole('heading',{name:'Update feed'}).waitFor();await cards.first().waitFor();
   assert.deepEqual(await win.locator('.bu-feed-tabs button').allInnerTexts(),['All updates','I was mentioned','Bookmarked','All account','Scheduled']);
   // Unread updates from followed boards only; the most unread board is first.
   assert.deepEqual(await ids(),['90','89','88','86']);
   await board('All boards in my feed');
   assert.deepEqual((await list.locator('.bu-feed-row-name').allInnerTexts()).map(x=>x.replace(/\s+/g,' ')),['All boards in my feed 4','Order Intake 2','Announcement 1','Fund Released Tracker 1']);
   if(width<800)await win.locator('.bu-feed-current').click();
   await shot('open');
   // Long updates fold.
   const long=cards.nth(1);assert.ok(await long.locator('.bu-feed-body').evaluate(x=>x.offsetHeight)<=300);
   await long.getByRole('button',{name:'… See more'}).click();assert.ok(await long.locator('.bu-feed-body').evaluate(x=>x.offsetHeight)>300);await long.getByRole('button',{name:'See less'}).click();
   // The three dots, as in Monday. Another person's update: edit and delete are greyed out.
   const card=id=>win.locator('[data-feed-update="'+id+'"]'),menu=win.getByRole('menu',{name:'Update options'}),entry=name=>menu.getByRole('menuitem',{name,exact:true}),dots=id=>card(id).getByRole('button',{name:'Update options'}).click();
   await dots('90');assert.deepEqual((await menu.getByRole('menuitem').allInnerTexts()).map(x=>x.trim()),['Edit update','Bookmark to update feed','Copy link to update','Open update','Unfollow item','Delete update']);
   assert.equal(await entry('Edit update').isDisabled(),true);assert.equal(await entry('Delete update').isDisabled(),true);await shot('menu-other');
   await entry('Bookmark to update feed').click();await win.getByText('Update added to inbox bookmarks').waitFor();await dots('90');await entry('Remove bookmark from inbox').click();await win.getByText('Update removed from inbox bookmarks').waitFor();
   // Your own update: edit it in place.
   await dots('89');assert.equal(await entry('Delete update').isDisabled(),false);await shot('menu-own');await entry('Edit update').click();
   const form=card('89').getByRole('form',{name:'Edit update'}),text=form.locator('[contenteditable=true]');await text.click();await page.keyboard.press('ControlOrMeta+A');await page.keyboard.type('Corrected note');await shot('edit');await form.getByRole('button',{name:'Save'}).click();await win.getByText('Update was saved successfully').waitFor();
   await card('89').locator('.bu-rich-content').getByText('Corrected note').waitFor();
   // Delete asks first. Cancel keeps it, a refusal is explained, and then it is gone with its count.
   const ask=win.getByRole('alertdialog',{name:'Delete this update?'}),writes=()=>managed.filter(x=>x.p_action==='delete').length;
   await dots('89');await entry('Delete update').click();await shot('delete');await ask.getByRole('button',{name:'Cancel'}).click();await ask.waitFor({state:'detached'});assert.equal(writes(),0);assert.equal(await card('89').count(),1);
   refuse=1;await dots('89');await entry('Delete update').click();await ask.getByRole('button',{name:'Delete',exact:true}).click();await ask.getByRole('alert').waitFor();assert.equal(await card('89').count(),1);
   await ask.getByRole('button',{name:'Delete',exact:true}).click();await win.getByText('Update was deleted successfully').waitFor();await card('89').waitFor({state:'detached'});assert.equal(writes(),2);
   assert.equal(feed.some(x=>x.id==='89'),false);await board('All boards in my feed');await list.getByRole('button',{name:/^All boards in my feed 3/}).or(list.locator('.bu-feed-row-name').filter({hasText:/^All boards in my feed\s*3$/})).first().waitFor();if(width<800)await win.locator('.bu-feed-current').click();await shot('deleted');
   // The rest of this test uses the full list again.
   feed.splice(1,0,{id:'89',n:1,body:'Liquidation note',by:api.actor,mentioned:true,bookmarked:false,at:new Date(Date.now()-13*36e5).toISOString()});
   await tab0('All account').click();await page.waitForFunction(()=>document.querySelectorAll('.bu-workspace-feed-card').length===5);await tab0('All updates').click();await page.waitForFunction(()=>document.querySelectorAll('.bu-workspace-feed-card').length===4);
   // The check removes a card from the unread list, and Undo puts it back in place.
   await cards.first().getByRole('button',{name:'Mark read',exact:true}).click();
   await page.waitForFunction(()=>document.querySelectorAll('.bu-workspace-feed-card').length===3);
   await win.getByRole('button',{name:'Undo last read'}).click();
   await page.waitForFunction(()=>document.querySelector('.bu-workspace-feed-card')?.dataset.feedUpdate==='90');assert.deepEqual(await ids(),['90','89','88','86']);
   // Show: read and unread.
   await cards.nth(2).getByRole('button',{name:'Mark read',exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll('.bu-workspace-feed-card').length===3);
   await win.locator('.bu-feed-show>button').click();await shot('show');await win.getByRole('menuitemradio',{name:'Read and Unread updates'}).click();
   await page.waitForFunction(()=>document.querySelectorAll('.bu-workspace-feed-card').length===4);
   await cards.nth(2).getByRole('button',{name:'Mark unread',exact:true}).waitFor();
   // One board, then its menu.
   await (await board('Order Intake')).click();await page.waitForFunction(()=>document.querySelectorAll('.bu-workspace-feed-card').length===2);
   const row=list.locator('.bu-feed-row').filter({hasText:'Order Intake'});await board('Order Intake');await row.hover();
   await win.getByRole('button',{name:'Board actions for Order Intake'}).click();await shot('board-menu');
   await win.getByRole('menuitem',{name:'Mark all as read'}).click();await win.getByText('2 updates marked as read').waitFor();
   assert.equal(await cards.getByRole('button',{name:'Mark unread',exact:true}).count(),2);
   await (await board('All boards in my feed')).click();await page.waitForFunction(()=>document.querySelectorAll('.bu-workspace-feed-card').length===4);
   // Hide a board, and bring it back in Feed settings.
   await board('Fund Released Tracker');await list.locator('.bu-feed-row').filter({hasText:'Fund Released Tracker'}).hover();
   await win.getByRole('button',{name:'Board actions for Fund Released Tracker'}).click();await win.getByRole('menuitem',{name:'Hide board from feed'}).click();
   await page.waitForFunction(()=>document.querySelectorAll('.bu-workspace-feed-card').length===3);
   await win.getByRole('button',{name:'Feed settings'}).click();const settings=win.getByRole('dialog',{name:'Feed settings'});await shot('settings');
   await settings.getByRole('searchbox',{name:'Search boards'}).fill('fund');await settings.getByRole('checkbox',{name:'Fund Released Tracker'}).click();await win.getByText('Fund Released Tracker is in your feed').waitFor();assert.equal(await settings.getByRole('checkbox',{name:'Fund Released Tracker'}).isChecked(),true);
   await page.keyboard.press('Escape');await settings.waitFor({state:'detached'});assert.equal(await win.isVisible(),true,'Escape closes only the dialog');
   await page.waitForFunction(()=>document.querySelectorAll('.bu-workspace-feed-card').length===4);
   // Other tabs.
   const tab=name=>win.locator('.bu-feed-tabs').getByRole('button',{name});
   for(const [name,expected] of [['All account',5],['I was mentioned',1],['Bookmarked',1]]){await tab(name).click();await page.waitForFunction(n=>document.querySelectorAll('.bu-workspace-feed-card').length===n,expected);}
   await tab('All updates').click();await page.waitForFunction(()=>document.querySelectorAll('.bu-workspace-feed-card').length===4);
   await win.getByRole('button',{name:'Mark all as read',exact:true}).click();await win.getByText('1 update marked as read').waitFor();
   assert.equal(read.has('87'),false,'a board outside the feed is not marked');
   await win.locator('.bu-feed-show>button').click();await win.getByRole('menuitemradio',{name:'Unread updates',exact:true}).click();await win.getByRole('heading',{name:'No unread updates'}).waitFor();await shot('empty');
   assert.ok(await win.locator('.board-updates-drawer').evaluate(x=>x.scrollWidth<=x.clientWidth+1),'no sideways scroll');
   // Item name opens the update; Close returns.
   await win.getByRole('button',{name:'Show read updates'}).click();await cards.first().waitFor();
   await cards.first().locator('.bu-feed-location').click();await win.waitFor({state:'detached'});await page.waitForFunction(()=>/item|update/i.test(location.hash));
   assert.deepEqual(app.errors,[]);
   console.log('BOARD_UPDATE_FEED_PASS '+JSON.stringify({width,theme,calls:calls.length}));
  }catch(error){await page.screenshot({path:(shots||'/tmp')+'/feed-failure.png'}).catch(()=>{});console.error(app.errors);throw error;}
  await app.close();
 }
}finally{await browser.close();}
