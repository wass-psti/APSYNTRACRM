/** CP-WS-TEAMS-14 in the real app: the Teams window (look, create, add, owners, main team, join
 * requests, picture), row arrows that follow the rows on screen, the contact card on an
 * @mention, and "N Items / N Subitems" beside a group. Fixture replies only.
 * Run: CHROME_BIN=/usr/bin/google-chrome node scripts/cp-ws-teams-14-browser.mjs */
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {launchFixtureBrowser,openBoardApp} from './fixtures/board-app-fixture.mjs';
import {boardViewsServer} from './fixtures/board-views-server.mjs';
const shots=process.env.BOARD_PARITY_SCREENSHOT_DIR;if(shots)await mkdir(shots,{recursive:true});
const until=async(check,message,ms=12000)=>{const end=Date.now()+ms;for(;;){try{const value=await check();if(value)return value;}catch(error){if(Date.now()>end)throw error;}if(Date.now()>end)assert.fail(message);await new Promise(r=>setTimeout(r,60));}};
const browser=await launchFixtureBrowser();

const subitems=(views,app)=>views.state.subs.push(...[0,0,2].map((n,i)=>({id:app.id(300+i),parent_id:app.items[n].id,title:'Part '+(i+1)})));
/** The database rules this window relies on, kept small. */
function teamsServer({admin=true,missing=false}={}){
 const views=boardViewsServer({}),calls=[];
 const s={calls,teams:[],members:[],requests:[],people:[]};
 const setup=app=>{
  const {id,actor,mate,items,updates}=app;
  subitems(views,app);
  s.people=[[actor,'Fixture Owner','Operations Manager'],[mate,'Ann Cruz','Accountant'],[id(6),'Ben Santos','IT Support Specialist'],[id(7),'Cara Reyes',null],[id(8),'Dan Lim','Sales Engineer']].map(([pid,name,jobTitle])=>({id:pid,name,jobTitle,email:name.split(' ')[0].toLowerCase()+'@example.invalid',avatarPath:null}));
  s.teams=[[id(41),'Information Technology'],[id(42),'Finance & Accounting'],[id(43),'Engineering (RND)'],[id(44),'On-The-Job Training (Intern)','internship']].map(([tid,name,kind='department'])=>({id:tid,name,kind,picture:null}));
  s.members=[[41,actor,1,1],[41,id(6),0,1],[42,mate,1,1],[42,id(6),0,0],[43,id(8),0,1]].map(([t,userId,owner,main])=>({teamId:id(t),userId,owner:!!owner,main:!!main}));
  s.requests=[{teamId:id(41),userId:id(7),at:app.stamp()}];
  const document={type:'doc',content:[{type:'paragraph',content:[{type:'mention',attrs:{id:mate,label:'Ann Cruz'}},{type:'text',text:' please check the quotation.'}]}]};
  updates[items[0].id]=[{id:'51',body:'@Ann Cruz please check the quotation.',richContent:{version:1,document},authorId:actor,createdAt:app.stamp()}];
 };
 const snapshot=app=>({contract:'apsyntra-teams-v2',workspaceId:app.workspaceId,actorId:app.actor,canManage:admin,people:s.people,members:s.members,
  teams:s.teams.map(t=>{const canEdit=admin||s.members.some(m=>m.teamId===t.id&&m.userId===app.actor&&m.owner);return {...t,canEdit,requested:s.requests.some(r=>r.teamId===t.id&&r.userId===app.actor)};}),
  requests:s.requests.filter(r=>admin||s.members.some(m=>m.teamId===r.teamId&&m.userId===app.actor&&m.owner))});
 const reply=async call=>{
  const {rpc,args,app}=call,{id}=app;
  if(missing&&/^apsyntra_(teams_v2|team_|person_card)/.test(rpc||''))return {status:404,body:{code:'PGRST202',message:'Could not find the function'}};
  if(rpc==='apsyntra_workspace_people_v1')return {body:{contract:'apsyntra-workspace-people-v1',workspaceId:app.workspaceId,workspaceName:'Work',canManageTeams:admin,canManageRoles:false,actorRole:'admin',catalogRevision:1,
   departments:s.teams.map(t=>t.name),departmentCatalog:s.teams.map(t=>({id:t.id,name:t.name,kind:t.kind,count:s.members.filter(m=>m.teamId===t.id&&m.main).length})),
   people:s.people.map(p=>({...p,department:s.teams.find(t=>s.members.some(m=>m.main&&m.userId===p.id&&m.teamId===t.id))?.name??null,teams:s.teams.filter(t=>s.members.some(m=>!m.main&&m.userId===p.id&&m.teamId===t.id)).map(t=>t.name)}))}};
  if(rpc==='apsyntra_teams_v2')return {body:snapshot(app)};
  if(rpc==='apsyntra_team_boards_v1')return {body:{contract:'apsyntra-team-boards-v1',workspaceId:app.workspaceId,teamId:args.p_team_id,boards:args.p_team_id===id(41)?[{id:app.boardId,name:'Quotation Tracker',type:'main',memberCount:5,members:[app.actor,id(6),app.mate]}]:[]}};
  if(rpc==='apsyntra_team_change_v2'){
   calls.push(args);const team=args.p_team_id,ids=args.p_user_ids||[],own=(t,u)=>s.members.find(m=>m.teamId===t&&m.userId===u);let target=team;
   const add=()=>ids.forEach(u=>{if(!own(target,u))s.members.push({teamId:target,userId:u,owner:false,main:!s.members.some(m=>m.userId===u&&m.main)});s.requests=s.requests.filter(r=>!(r.teamId===target&&r.userId===u));});
   if(args.p_action==='create'){if(s.teams.some(t=>t.name===args.p_name))return {status:400,body:{code:'23505',message:'A department with that name already exists'}};target=id(60+s.teams.length);s.teams.push({id:target,name:args.p_name,kind:'department',picture:args.p_picture});add();}
   else if(['add','approve'].includes(args.p_action))add();
   else if(args.p_action==='remove')s.members=s.members.filter(m=>m!==own(team,ids[0]));
   else if(args.p_action==='main')s.members.forEach(m=>{if(m.userId===ids[0])m.main=m.teamId===team;});
   else if(/^owner/.test(args.p_action))own(team,ids[0]).owner=args.p_action==='owner_on';
   else if(args.p_action==='picture')s.teams.find(t=>t.id===team).picture=args.p_picture;
   else if(args.p_action==='rename')s.teams.find(t=>t.id===team).name=args.p_name;
   else if(args.p_action==='request')s.requests.push({teamId:team,userId:app.actor});
   else if(args.p_action==='cancel')s.requests=s.requests.filter(r=>r.userId!==app.actor);
   else if(args.p_action==='delete'){s.teams=s.teams.filter(t=>t.id!==team);s.members=s.members.filter(m=>m.teamId!==team);}
   return {body:{...snapshot(app),changed:{action:args.p_action,teamId:target}}};
  }
  if(rpc==='apsyntra_person_card_v1')return {body:{contract:'apsyntra-person-card-v1',workspaceId:app.workspaceId,id:args.p_user_id,name:'Ann Cruz',avatarPath:null,email:'ann@example.invalid',role:'admin',jobTitle:'Accountant',team:'Finance & Accounting',teams:[],phone:null,mobile:'0917 000 0000'}};
  return views.reply(call);
 };
 return {s,setup,reply};
}
async function start(options={},open={}){
 const server=teamsServer(options),app=await openBoardApp(browser,{width:1600,setup:server.setup,rpcReply:server.reply,...open}),{page}=app;
 await page.locator('tr[data-bulk-row]').first().waitFor({timeout:30000});
 const teams=page.locator('.aps-teams'),openTeams=async()=>{await page.locator('[data-account-menu-trigger]:visible').first().click();await page.getByRole('menuitem',{name:'Teams',exact:true}).click();await teams.waitFor();};
 return {...server,app,page,teams,openTeams,sub:page.locator('.aps-teams-sub'),shot:name=>shots?page.screenshot({path:shots+'/teams-'+name+'.png'}):null,drawer:page.locator('.board-updates-drawer'),
  icon:n=>page.locator('.board-item-open[data-id="'+app.items[n].id+'"]').first(),finish:async()=>{assert.deepEqual(app.errors,[]);await app.close();}};
}
try{
 for(const theme of ['light','dark']){
  const {s,app,page,teams,openTeams,sub,shot,drawer,icon,finish}=await start({},{theme}),{id}=app;
  // Beside the group: its rows, then the subitems inside them.
  await until(async()=>/3 \S.*\/ 3 Subitems$/.test(await page.locator('small:has([data-group-subitems])').first().textContent()),'rows and subitems beside the group');
  // Arrows in the side panel follow the rows on screen; the open row is marked.
  await icon(0).click();await drawer.locator('.bu-card').first().waitFor();
  const title=drawer.locator('#board-updates-title'),next=drawer.locator('[data-bu-step="next"]'),previous=drawer.locator('[data-bu-step="previous"]'),row=page.locator('tr.bu-row-open');
  assert.equal(await previous.isDisabled(),true,'the first row has nothing above it');await shot('panel-'+theme);
  // The contact card of someone mentioned.
  const mention=drawer.locator('.bu-mention',{hasText:'@Ann Cruz'}).first();await mention.hover();const card=page.locator('.aps-person-card');await card.waitFor();
  assert.match(await card.textContent(),/Ann Cruz[\s\S]*Accountant[\s\S]*Manila[\s\S]*Admin/);assert.doesNotMatch(await card.textContent(),/0917/);
  await card.getByRole('button',{name:'Contact Details'}).click();await card.getByText('0917 000 0000').waitFor();await card.getByText('ann@example.invalid').waitFor();await shot('card-'+theme);
  await page.mouse.move(700,700);await card.waitFor({state:'detached'});
  await mention.focus();await page.keyboard.press('Enter');await card.waitFor();await page.keyboard.press('Escape');await card.waitFor({state:'detached'});assert.equal(await drawer.isVisible(),true,'Escape closes the card first');
  // Text typed for one row waits there.
  await drawer.locator('#board-update-body').click();const editor=drawer.locator('.bu-composer .tiptap');await editor.waitFor();await editor.fill('Not posted yet');
  await next.click();await until(async()=>await title.textContent()==='Item 2'&&!await previous.isDisabled(),'the second row');
  assert.match(await row.textContent(),/Item 2/);assert.equal(await page.locator('.board-updates-backdrop.bu-expanded').count(),0,'still the side panel');
  assert.equal(await next.evaluate(el=>el===document.activeElement),true,'the arrow can be pressed again');
  await page.keyboard.press('Enter');await until(async()=>await title.textContent()==='Item 3'&&!await previous.isDisabled(),'the third row');
  await next.click();await until(async()=>await title.textContent()==='Item 4'&&!await previous.isDisabled(),'on to the next group');
  await next.click();await until(async()=>await title.textContent()==='Item 5'&&!await previous.isDisabled(),'the last row');assert.equal(await next.isDisabled(),true);
  await drawer.getByRole('button',{name:'Open as modal'}).click();await previous.click();await until(async()=>await title.textContent()==='Item 4'&&!await previous.isDisabled(),'back, in the modal');
  assert.equal(await page.locator('.board-updates-backdrop.bu-expanded').count(),1,'still the modal');await shot('modal-'+theme);
  for(const name of ['Item 3','Item 2','Item 1']){await previous.click();await until(async()=>await title.textContent()===name&&!await next.isDisabled(),name);}
  await until(async()=>/Not posted yet/.test(await drawer.locator('.bu-composer .tiptap').textContent()),'the typed text is still there');
  await drawer.getByRole('button',{name:'Close item updates'}).click();await drawer.waitFor({state:'hidden'});
  // The Teams window.
  await openTeams();await teams.getByRole('heading',{name:'All teams'}).waitFor();await teams.locator('.aps-teams-table tbody tr').nth(3).waitFor();await shot('all-'+theme);
  await teams.locator('[data-teams-list] button',{hasText:'Information Technology'}).click();await teams.getByRole('tab',{name:'Users: 2'}).waitFor();await teams.getByRole('tab',{name:'Content: 1'}).waitFor();await shot('team-'+theme);
  await teams.getByRole('button',{name:'Approve'}).click();await teams.getByRole('tab',{name:'Users: 3'}).waitFor();assert.equal(await teams.locator('.aps-teams-requests').count(),0);
  await teams.getByRole('button',{name:'Add users'}).click();await sub.getByPlaceholder('Search by name, title or email').fill('dan');await sub.locator('[data-pick]').first().click();await sub.locator('[data-pick]').first().click();await shot('add-'+theme);
  await sub.getByRole('button',{name:'Add 2 users'}).click();await sub.waitFor({state:'detached'});await page.getByText('Added 2 team members successfully').waitFor();await teams.getByRole('tab',{name:'Users: 5'}).waitFor();
  const member=name=>teams.locator('tbody tr',{hasText:name});
  await member('Dan Lim').getByText('Main team: Engineering (RND)').waitFor();
  await member('Dan Lim').getByRole('button',{name:/Options/}).click();await shot('menu-'+theme);await page.getByRole('menuitem',{name:'Set as main team'}).click();await until(async()=>!await member('Dan Lim').getByText('Main team:').count(),'the main team moved');
  assert.equal(s.members.filter(m=>m.userId===id(8)).length,2,'both teams stay');
  await member('Dan Lim').getByRole('button',{name:/Options/}).click();await page.getByRole('menuitem',{name:'Make team owner'}).click();await member('Dan Lim').locator('.aps-teams-crown').waitFor();
  await member('Ann Cruz').getByRole('button',{name:/Options/}).click();await page.getByRole('menuitem',{name:'Remove from team'}).click();await sub.getByRole('button',{name:'Remove',exact:true}).click();await teams.getByRole('tab',{name:'Users: 4'}).waitFor();
  await teams.getByPlaceholder('Search by name or email').fill('cara@');assert.equal(await teams.locator('tbody tr').count(),1);
  await teams.getByRole('tab',{name:/Content/}).click();await teams.getByRole('link',{name:'Quotation Tracker'}).waitFor();await shot('content-'+theme);
  // A new team with a picture; the same name twice is refused in place.
  await teams.getByRole('button',{name:'New team'}).click();const name=sub.getByLabel('Team name');await name.fill('Engineering (RND)');await sub.getByRole('button',{name:'Create team'}).click();await sub.getByText('already exists').waitFor();
  const png=Buffer.from(await page.evaluate(()=>{const c=document.createElement('canvas');c.width=300;c.height=200;const x=c.getContext('2d');x.fillStyle='#e2445c';x.fillRect(0,0,300,200);return c.toDataURL('image/png').split(',')[1];}),'base64');
  await sub.locator('[data-upload]').setInputFiles({name:'team.png',mimeType:'image/png',buffer:png});await sub.locator('[data-upload-face] img').waitFor();await name.fill('Safety & Compliance');await sub.locator('[data-pick]').first().click();await shot('create-'+theme);
  await sub.getByRole('button',{name:'Create team'}).click();await teams.getByRole('heading',{name:'Safety & Compliance'}).waitFor();assert.match(s.calls.at(-1).p_picture,/^data:image\/webp;base64,/);
  await until(()=>teams.locator('.aps-teams-face.is-large img').evaluate(img=>img.naturalWidth===160),'the team picture');
  await teams.getByRole('button',{name:'Team options'}).click();await page.getByRole('menuitem',{name:'Delete team'}).click();await sub.getByRole('button',{name:'Delete team'}).click();await teams.getByRole('heading',{name:'All teams'}).waitFor();
  await page.keyboard.press('Escape');await teams.waitFor({state:'detached'});
  await finish();
 }
 { // A row that is not on screen is skipped.
  const {app,page,icon,drawer,finish}=await start();
  await icon(0).click();await drawer.locator('[data-bu-step="next"]').waitFor();
  await page.evaluate(item=>document.querySelector('.board-item-open[data-id="'+item+'"]').closest('tr').remove(),app.items[1].id);
  await drawer.locator('[data-bu-step="next"]').click();await until(async()=>await drawer.locator('#board-updates-title').textContent()==='Item 3','a row that is not on screen is skipped');
  await finish();
 }
 { // Everyone else can look and ask; owners manage their own team only.
  const {s,page,teams,openTeams,shot,finish}=await start({admin:false});
  await openTeams();await teams.locator('tbody tr').first().waitFor();assert.equal(await teams.getByRole('button',{name:'New team'}).count(),0);
  await teams.locator('[data-teams-list] button',{hasText:'Finance'}).click();await teams.getByRole('button',{name:'Request to join',exact:true}).click();await teams.getByRole('button',{name:'Cancel request'}).waitFor();await shot('member');
  assert.equal(s.calls.at(-1).p_action,'request');assert.equal(await teams.getByRole('button',{name:/Options for/}).count(),0);
  await teams.locator('[data-teams-list] button',{hasText:'Information'}).click();await teams.getByRole('button',{name:'Add users'}).waitFor();
  await teams.getByRole('button',{name:'Close Teams'}).click();await teams.waitFor({state:'detached'});await finish();
 }
 { // Before the database update: a clear message.
  const {teams,openTeams,page,finish}=await start({missing:true});
  await openTeams();await teams.getByText(/needs a database update first/).waitFor();await page.keyboard.press('Escape');await finish();
 }
 for(const width of [390,768,1440]){
  const {page,teams,shot,finish}=await start({},{width,height:820});
  // From Manage workspace, which also shows the main team and the extra ones.
  await page.evaluate(()=>{location.hash='#/workspace/teams';});await page.getByText('Also in Finance & Accounting').waitFor();await shot('page-'+width);await page.getByRole('button',{name:/^Open Teams/}).click();
  await teams.locator('[data-teams-list] button',{hasText:'Information'}).click();await teams.getByRole('tab',{name:'Users: 2'}).waitFor();
  const box=await teams.boundingBox();assert.ok(box.x>=0&&box.x+box.width<=width,'inside the screen');assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no sideways page scroll');await shot('phone-'+width);
  await finish();
 }
 console.log('CP_WS_TEAMS_14: PASS');
}finally{await browser.close();}
