/** CP-WS-TEAMS-PAGES-08: opens each Teams page in Chrome with app.js's own page controller and
 * deterministic fixtures. Run: CHROME_BIN=/usr/bin/google-chrome node scripts/cp-ws-teams-pages-08-browser.mjs */
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {chromium} from 'playwright';

const source=readFileSync('frontend/app.js','utf8');
const slice=(from,to)=>{const a=source.indexOf(from),b=source.indexOf(to,a);assert.ok(a>=0&&b>a,from);return source.slice(a,b);};
const controller=slice("const workspacePage={tab:'content'","let workspaceInvite=null;");
const handlers=slice("root.addEventListener('click',event=>{\n const page=event.target.closest?.('.aps-ws-page');","function closeWorkspaceInviteOffRoute()");
const roles=slice('// CP-WS-APP-ROLES-05: Teams -> App roles. One persistent host','function syncApplicationRoleTabs(');
const shots=process.env.TEAMS_PAGES_SCREENSHOTS;
if(shots)mkdirSync(shots,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url());
  const floating=url.pathname.match(/floating-ui\.(core|dom)\.umd\.min\.js$/);
  if(floating)return route.fulfill({contentType:'text/javascript',body:readFileSync('node_modules/@floating-ui/'+floating[1]+'/dist/'+floating[0])});
  if(url.origin!=='http://teams.fixture')return route.abort();
  if(url.pathname==='/frontend/fixture')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body><div id="app"><div class="shell"><aside class="sidebar aps-sidebar"></aside><main class="main"><div class="main-content"></div></main></div></div></body>'});
  try{return route.fulfill({contentType:'text/javascript',body:readFileSync(resolve('.'+url.pathname))});}catch{return route.abort();}
 });
 await page.goto('http://teams.fixture/frontend/fixture#/workspace/teams');
 await page.addStyleTag({content:readFileSync('frontend/apsyntra-styles.bundle.css','utf8')});
 await page.evaluate(async()=>{
  window.mw=await import('/frontend/manage-workspace.js');
  window.tr=await import('/frontend/teams-app-roles.js');
  (await import('/frontend/select-experience.js')).startSelectExperience(document.body);
 });
 await page.addScriptTag({content:`(()=>{
 const {parseWorkspacePeople,contentAssetRows,renderManageWorkspace,WORKSPACE_TABS,teamsPageKey,workspaceTabHref}=mw;
 const {teamsAppRoleModules,renderTeamsAppRolesOverview,renderTeamsAppRolePicker,renderTeamsAppRolesShell}=tr;
 const root=document.querySelector('#app'),WS='00000000-0000-4000-8000-000000000001',uid=n=>'a0000000-0000-4000-8000-0000000000'+String(n).padStart(2,'0');
 const e=v=>String(v),state={view:'workspace',adminVerified:true,userRoleBusy:false,context:{workspace_id:WS,user_id:uid(1),profile:{}}};
 const auth={isSignedIn:true,userId:uid(1)};
 const names=['Ana Cruz','Ben Uy','Carla Reyes','Dan Lim','Ella Santos','Finn Go','Gia Tan','OJT','Hana Sy Dela Cruz','Ivan P. Otto'];
 const people=names.map((name,i)=>({id:uid(i+1),name,department:i<3?'Engineering':i<5?'Finance and Accounting':i<6?'Information Technology':i<7?null:'OJT',
  jobTitle:i===0?'General Manager':null,workspaceRole:i===0?'admin':'member',systemAdmin:i===0,roleLocked:i===0}));
 window.migrated=true;window.calls=[];window.dirty=false;window.confirmed=0;
 const db={async rpc(name,args){calls.push([name,args]);
  if(name==='apsyntra_workspace_people_v1')return {contract:mw.WORKSPACE_PEOPLE_CONTRACT,workspaceId:WS,workspaceName:'Work Management',people:structuredClone(people),
   departments:['Engineering','Finance and Accounting','Information Technology','OJT'],canManageTeams:!window.viewer,canManageRoles:migrated&&!window.viewer,actorRole:'admin',catalogRevision:migrated?1:null,
   departmentCatalog:migrated?['Engineering','Finance and Accounting','Information Technology','OJT'].map((n,i)=>({id:'d'+uid(i).slice(1),name:n,kind:n==='OJT'?'internship':'department',count:people.filter(p=>p.department===n).length})):[]};
  if(name==='apsyntra_workspace_employee_set_v1'){const p=people.find(x=>x.id===args.p_user_id);if(args.p_department)p.department=args.p_department;if(args.p_job_title!==null)p.jobTitle=args.p_job_title;
   return {contract:'apsyntra-workspace-employee-set-v1',userId:p.id,workspaceId:WS};}
  if(name==='apsyntra_workspace_role_set_v1'){const p=people.find(x=>x.id===args.p_user_id);p.workspaceRole=args.p_role;return {contract:'apsyntra-workspace-role-set-v1',userId:p.id,workspaceId:WS,role:args.p_role};}
  throw Error('unexpected '+name);},
  nativeApplicationBoardContext:async()=>({workspaceId:WS,board:{id:uid(90)}})};
 const groups=[{userId:uid(8),enabled:true,interns:[['Hana Sy Dela Cruz',true],['Ivan P. Otoo',true],['Jon Bautista',true],['Kay Ramos',false]].map(([name,active],i)=>({id:uid(50+i),name,active}))}];
 const timeTrackerOjt={admin:async()=>({groups}),lateRules:async()=>[]};
 const snapshot={users:people.map(p=>({id:p.id,name:p.name,email:p.name.toLowerCase().replace(/[^a-z]+/g,'.')+'@example.invalid'})),moduleAssignments:people.map(p=>({userId:p.id,moduleId:'time-tracker',role:'Employee',enabled:true}))};
 const userRoleManager={snapshot:async()=>snapshot};
 class AccountInviteClient{async list(){return [];}}
 const memberInitials=n=>n.split(' ').map(x=>x[0]).slice(0,2).join(''),memberAvatarPath=()=>null,verifiedBoardAvatarPath=()=>null;
 const workspaceName=()=>'Work Management',currentContentTree=()=>({tree:[]}),buildContentView=()=>[],contentAvailable=()=>[],setWorkspaceDirectory=()=>{};
 const mountAvatarImages=()=>null,profileAvatarClient=null,repaintWorkspaceInvite=()=>{};let avatarHydrationPromise,approvedRouteHash='',nativeRolePage=null;
 const confirm=()=>{window.confirmed++;return false;};
 function syncNativeRoleConfigurationPage(host,id,mode,teams){nativeRolePage={teams:true,dispose:Object.assign(()=>{},{hasDraft:()=>window.dirty})};
  host.querySelector('.application-role-settings-grid').innerHTML='<p data-editor="'+id+'">Editor for '+id+'</p>';setTimeout(()=>teams.onSnapshot(snapshot),0);}
 ${controller}
 ${roles}
 ${handlers}
 window.open_=hash=>{const parts=hash.slice(2).split('/');workspacePage.tab=parts[1]||workspacePage.tab;if(parts[1]==='teams')workspacePage.teamsPage=teamsPageKey(parts[2]);
  root.querySelector('.main-content').innerHTML=manageWorkspacePage();syncTeamsAppRoles(root);};
 window.addEventListener('hashchange',()=>open_(location.hash));
 window.reload_=async()=>{await loadWorkspacePeople({force:true});};
 open_(location.hash);
 })();`});
 const nav=page.getByRole('navigation',{name:'Teams pages'});
 const link=name=>nav.getByRole('link',{name});
 await page.locator('.aps-ws-directory').waitFor();
 await link('Employee Accounts').waitFor();
 const shot=async name=>{if(shots){await page.waitForTimeout(250);await page.screenshot({path:shots+'/'+name+'.png',fullPage:true});}};
 const pages=[['Teams & Job Titles','departments','.aps-ws-directory'],['Role Configuration','roles','.aps-ws-roles-table'],
  ['App Role Configuration','app-roles','.aps-ws-app-roles'],['OJT Interns','ojt','.aps-ws-ojt-accounts'],['Employee Accounts','accounts','.aps-ws-acct']];
 for(const [width,theme] of [[1440,'light'],[1440,'dark'],[820,'light'],[390,'light'],[390,'dark']]){
  await page.setViewportSize({width,height:900});
  await page.evaluate(t=>{document.documentElement.dataset.apsMondayTheme=t;},theme);
  for(const [name,key,selector] of pages){
   await nav.getByRole('link',{name,exact:true}).click();
   await page.locator(selector).waitFor();
   for(const [,,other] of pages)if(other!==selector)assert.equal(await page.locator(other).count(),0,name+' shows only its own content');
   assert.equal(await page.evaluate(()=>location.hash),'#/workspace/teams/'+key);
   assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute('aria-current')),'page','focus stays on the page bar');
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' fits '+width);
   await shot(key+'-'+theme+'-'+width);
  }
 }
 await page.setViewportSize({width:1440,height:900});await page.evaluate(()=>{document.documentElement.dataset.apsMondayTheme='light';});
 // Back returns to the previous page.
 await link('OJT Interns').click();await page.goBack();
 await page.locator('.aps-ws-acct').waitFor();
 // OJT: both accounts on one intern, shared login department is fixed, near spelling is reported.
 await link('OJT Interns').click();
 const row=page.locator('.aps-ws-intern-row',{hasText:'Hana Sy Dela Cruz'});
 await row.getByText('hana.sy.dela.cruz@example.invalid').waitFor();
 await row.getByText('ojt@example.invalid').waitFor();
 await page.getByText('make the names the same').waitFor();
 // Save becomes the main action only once something changed, and the save reaches the server.
 await link('Teams & Job Titles').click();
 const form=page.locator('[data-aps-ws-team-edit]').nth(1);
 assert.equal(await form.evaluate(el=>el.classList.contains('is-dirty')),false);
 await form.locator('[name=jobTitle]').fill('Engineer');
 assert.equal(await form.evaluate(el=>el.classList.contains('is-dirty')),true);
 await page.evaluate(()=>reload_());
 assert.equal(await form.locator('[name=jobTitle]').inputValue(),'Engineer','a background refresh keeps unsaved typing');
 await form.getByRole('button',{name:/Save/}).click();
 await page.getByText('Saved Ben Uy.').waitFor();
 assert.equal(await form.evaluate(el=>el.classList.contains('is-dirty')),false,'saved row is quiet again');
 assert.equal(await page.evaluate(()=>calls.find(c=>c[0]==='apsyntra_workspace_employee_set_v1')[1].p_job_title),'Engineer');
 // Workspace role saves on choice.
 await nav.getByRole('link',{name:'Role Configuration',exact:true}).click();
 await page.locator('[data-aps-ws-role]').first().evaluate(el=>{el.value='viewer';el.dispatchEvent(new Event('change',{bubbles:true}));});
 await page.getByText('Ben Uy is now a Viewer.').waitFor();
 // App dropdown: switches the editor, keeps the choice, and never drops an unsaved draft.
 await link('App Role Configuration').click();
 const app=page.locator('select[data-aps-ws-app-role-module]');
 const choose=value=>app.evaluate((el,v)=>{el.value=v;el.dispatchEvent(new Event('change',{bubbles:true}));},value);
 await choose('tradelink');await page.locator('[data-editor="tradelink"]').waitFor();
 await page.evaluate(()=>{dirty=true;});
 await choose('time-tracker');assert.equal(await app.inputValue(),'tradelink','refused change restores the dropdown');
 await link('OJT Interns').click();assert.equal(await page.evaluate(()=>location.hash),'#/workspace/teams/app-roles','draft is kept');
 assert.equal(await page.evaluate(()=>confirmed),2);
 await page.evaluate(()=>{dirty=false;});
 await link('OJT Interns').click();await link('App Role Configuration').click();
 assert.equal(await app.inputValue(),'tradelink','last app is remembered');
 // Before the Teams directory migration, the pages say what is waiting instead of hiding it.
 await page.evaluate(()=>{migrated=false;return reload_();});
 await nav.getByRole('link',{name:'Role Configuration',exact:true}).click();
 await page.getByText('Changing workspace roles will be available').waitFor();
 await shot('roles-before-migration');
 await link('Teams & Job Titles').click();
 await page.getByText('Adding, renaming and deleting teams will be available').waitFor();
 // CP-WS-VIEW-ONLY-01: people who are not admins read the same pages without any control.
 await page.setViewportSize({width:1440,height:900});
 await page.evaluate(()=>{viewer=true;migrated=true;return reload_();});
 for(const [name,selector] of [['Teams & Job Titles','.aps-ws-directory'],['Role Configuration','.aps-ws-roles-table']]){
  await nav.getByRole('link',{name,exact:true}).click();await page.locator(selector).waitFor();
  await page.getByText('Only Admins and System Admins can make changes here.').waitFor();
  assert.equal(await page.locator('.aps-ws-teams-page').locator('input:not([data-aps-ws-teams-search]),select,button:not([data-action="teams-open"]),form').count(),0,name+' is read-only');
  await shot('view-only-'+name.split(' ')[0].toLowerCase());
 }
 assert.equal(await link('OJT Interns').count(),0);
 assert.deepEqual(errors,[]);
 console.log('TEAMS_PAGES_PASS: 5 pages x 5 layouts, history, OJT accounts, saves, app dropdown, drafts, pre-migration notes');
}finally{await browser.close();}
