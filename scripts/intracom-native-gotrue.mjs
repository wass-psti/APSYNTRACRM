// Real disposable GoTrue sessions and PostgREST RPCs; no production services.
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {createServer} from 'node:http';
import {createServer as createViteServer} from 'vite';
import {chromium} from 'playwright';
import {createIntracomRepository} from '../frontend/apps/Intracom/native-repository.js';
import {WORK_MANAGEMENT_WORKSPACE_ID as w} from '../frontend/workspace-identity.js';
const [authPort,restPort,dbName]=process.argv.slice(2);
assert.match(authPort,/^\d{2,5}$/);assert.match(restPort,/^\d{2,5}$/);assert.match(dbName,/^cpic03a1-\d+-pg$/);
const authBase='http://127.0.0.1:'+authPort,restBase='http://127.0.0.1:'+restPort;
const password=randomBytes(24).toString('base64url')+'Aa1!';
async function call(base,path,{method='GET',body,token}={}){
 const res=await fetch(base+path,{method,headers:{Accept:'application/json',...(body===undefined?{}:{'Content-Type':'application/json'}),...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(12000)});
 const raw=await res.text();let data;try{data=JSON.parse(raw);}catch{data=raw;}
 return {status:res.status,data};
}
async function ready(base,path){for(let i=0;i<42;i++){try{if((await call(base,path)).status<500)return;}catch{}await new Promise(r=>setTimeout(r,350));}throw Error('Disposable service unavailable');}
function sql(query){return execFileSync('docker',['exec',dbName,'psql','-X','-qAt','-v','ON_ERROR_STOP=1','-U','postgres','-c',query],{encoding:'utf8',timeout:12000}).trim();}
async function login(label,department,company){
 const email='fixture-'+randomBytes(7).toString('hex')+'@example.test';
 assert.equal((await call(authBase,'/signup',{method:'POST',body:{email,password}})).status,200);
 const response=await call(authBase,'/token?grant_type=password',{method:'POST',body:{email,password}});assert.equal(response.status,200);
 const {user,access_token:token,refresh_token}=response.data;
 assert.match(user.id,/^[a-f0-9-]{36}$/);assert.ok(token&&refresh_token);
 const fresh=await call(authBase,'/token?grant_type=refresh_token',{method:'POST',body:{refresh_token}});assert.equal(fresh.status,200);assert.equal(fresh.data.user.id,user.id);
 const actor={label,department,company,id:user.id,token:fresh.data.access_token};
 assert.equal((await call(authBase,'/user',{token:actor.token})).data.id,actor.id);
 return actor;
}
async function registerDirectoryIdentity(){
 const email='directory-'+randomBytes(7).toString('hex')+'@example.test';
 assert.equal((await call(authBase,'/signup',{method:'POST',body:{email,password}})).status,200);
 const response=await call(authBase,'/token?grant_type=password',{method:'POST',body:{email,password}});
 assert.equal(response.status,200);
 assert.match(response.data.user.id,/^[a-f0-9-]{36}$/);
 return response.data.user.id;
}
function repository(actor){
 const auth={isSignedIn:true,userId:actor.id};
 return createIntracomRepository({auth,workspaceId:w,api:{async rpc(name,args){
   const result=await call(restBase,'/rpc/'+name,{method:'POST',body:args,token:actor.token});
   if(result.status!==200){const err=new Error(result.data?.message||'RPC failed');err.code=result.data?.code;err.status=result.status;throw err;}
   return result.data;
 }}});
}
await ready(authBase,'/health');await ready(restBase,'/');
const sales=await login('Sales','SALES','WASS'),eng=await login('Engineering','ENG','PSTI'),finance=await login('Finance','FINANCE','WAO');
assert.notEqual(sales.id,eng.id);assert.notEqual(sales.id,finance.id);assert.notEqual(eng.id,finance.id);
assert.notEqual(sales.token,eng.token);assert.notEqual(sales.token,finance.token);assert.notEqual(eng.token,finance.token);
sql("insert into public.workspaces values ('"+w+"'); insert into dda.department(workspace_id,id,name) values ('"+w+"','SALES','Sales and Marketing'),('"+w+"','ENG','Engineering'),('"+w+"','FINANCE','Finance'),('"+w+"','IT','Information Technology'),('"+w+"','LOGISTICS','Logistics'),('"+w+"','OPERATIONS','Operations'),('"+w+"','PROCUREMENT','Procurement'),('"+w+"','HR','HR and Administration'),('"+w+"','OJT_PENDING','OJT placement pending')");
for(const a of [sales,eng,finance]){
 sql("insert into public.profiles values ('"+a.id+"','Fixture "+a.label+"','active'); insert into public.workspace_members values ('"+w+"','"+a.id+"',true); insert into dda.person values ('"+w+"','"+a.id+"','Fixture "+a.label+"','"+a.department+"','"+a.company+"'); insert into intracom.department_grant values ('"+w+"','"+a.id+"','"+a.department+"',true,"+(a===eng)+")");
}
sql("insert into intracom.group_grant values ('"+w+"','"+eng.id+"',true,true)");
const departmentIds=['ENG','FINANCE','IT','LOGISTICS','OPERATIONS','PROCUREMENT','SALES'];
const companyIds=['WASS','PSTI','WAO'];
const directoryEmployeeRows=[];
for(let index=1;index<=40;index+=1){
 const id=await registerDirectoryIdentity();
 const displayName='Fixture Directory Employee '+String(index).padStart(2,'0');
 const departmentId=index===39?'HR':index===40?'OJT_PENDING':departmentIds[(index-1)%departmentIds.length];
 const company=companyIds[(index-1)%companyIds.length];
 directoryEmployeeRows.push({id,displayName,departmentId,company});
}
const profileValues=directoryEmployeeRows.map(x=>"('"+x.id+"','"+x.displayName+"','active')").join(',');
const membershipValues=directoryEmployeeRows.map(x=>"('"+w+"','"+x.id+"',true)").join(',');
const personValues=directoryEmployeeRows.map(x=>"('"+w+"','"+x.id+"','"+x.displayName+"','"+x.departmentId+"','"+x.company+"')").join(',');
sql("insert into public.profiles(id,display_name,status) values "+profileValues+"; insert into public.workspace_members(workspace_id,user_id,active) values "+membershipValues+"; insert into dda.person(workspace_id,id,name,department_id,company) values "+personValues);
const s=repository(sales),e=repository(eng),financeRepository=repository(finance);
const directory=await s.loadDirectory();assert.equal(directory.actor.id,sales.id);
const expectedDepartments=['ENG','FINANCE','IT','LOGISTICS','OPERATIONS','PROCUREMENT','SALES'];
assert.deepEqual(directory.departments.map(x=>x.id).sort(),expectedDepartments);
assert.equal(directory.people.length,43,'The disposable directory must contain 43 active employee identities.');
assert.equal(new Set(directory.people.map(x=>x.id)).size,43,'Directory employee IDs must remain unique.');
assert.equal(directory.people.filter(x=>x.departmentId!==null).length,41,'All non-HR/non-OJT fixture employees must project to one of the seven departments.');
assert.equal(directory.people.filter(x=>x.departmentId===null).length,2,'HR and OJT-pending employee department fields must remain unavailable in this fixture.');
assert.deepEqual([...new Set(directory.people.map(x=>x.company))].sort(),['PSTI','WAO','WASS']);
const hrEmployee=directory.people.find(x=>x.name==='Fixture Directory Employee 39');
const ojtEmployee=directory.people.find(x=>x.name==='Fixture Directory Employee 40');
assert.ok(hrEmployee&&ojtEmployee,'The HR and OJT directory fixtures must exist.');
assert.equal(hrEmployee.departmentId,null);assert.equal(hrEmployee.hrReadable,false);
assert.equal(ojtEmployee.departmentId,null);assert.equal(ojtEmployee.hrReadable,false);
assert.equal(directory.departments.find(x=>x.id==='SALES').canPost,true);
assert.equal(directory.departments.find(x=>x.id==='ENG').canPost,false);
assert.equal(directory.departments.find(x=>x.id==='FINANCE').canPost,false);
const engineeringDirectory=await e.loadDirectory(),financeDirectory=await financeRepository.loadDirectory();
assert.equal(engineeringDirectory.people.length,43);assert.equal(financeDirectory.people.length,43);
assert.equal(engineeringDirectory.departments.find(x=>x.id==='ENG').canPost,true);
assert.equal(financeDirectory.departments.find(x=>x.id==='FINANCE').canPost,true);
assert.equal((await s.listThreads()).items.length,0);
await assert.rejects(s.loadParticipation({start:'2026-01-01',end:'2027-01-01'}),err=>err.code==='42501');
const command={requestId:randomUUID(),action:'create',record:{departmentId:'SALES',type:'Issue',title:'Two-session issue',body:'**Persistent** fixture'}};
const created=await s.submit(command);assert.equal(created.version,1);assert.equal((await s.submit(command)).replayed,true);
const id=created.threadId;
assert.equal((await e.loadThread(id)).thread.title,'Two-session issue');
const edit={requestId:randomUUID(),threadId:id,expectedVersion:1,action:'edit',record:{body:'**Edited** persistent fixture'}};
assert.equal((await s.submit(edit)).version,2);assert.equal((await s.submit(edit)).replayed,true);
let detail=await e.loadThread(id);assert.equal(detail.thread.body,'**Edited** persistent fixture');assert.equal(detail.revisionCount,1);
const reply={requestId:randomUUID(),threadId:id,expectedVersion:2,action:'reply',record:{body:'Cross-company engineering response'}};
assert.equal((await e.submit(reply)).version,3);
assert.equal((await s.loadThread(id)).replies.length,1);
assert.equal((await e.listThreads({query:'Cross-company engineering response'})).items[0].id,id);
const replyId=(await e.loadThread(id)).replies[0].id;
const hide={requestId:randomUUID(),threadId:id,expectedVersion:3,action:'hide-reply',record:{replyId,reason:'Disposable moderation acceptance'}};
assert.equal((await e.submit(hide)).version,4);
detail=await s.loadThread(id);assert.equal(detail.replies[0].hidden,true);
const visibleReply={requestId:randomUUID(),threadId:id,expectedVersion:4,action:'reply',record:{body:'Visible follow-up after moderation'}};
assert.equal((await e.submit(visibleReply)).version,5);
detail=await e.loadThread(id);assert.equal(detail.replies[1].hidden,false);
const transfer={requestId:randomUUID(),threadId:id,expectedVersion:5,action:'transfer',record:{departmentId:'ENG',ownerId:eng.id}};
assert.equal((await e.submit(transfer)).version,6);
detail=await e.loadThread(id);assert.equal(detail.thread.department_id,'ENG');assert.equal(detail.thread.owner_id,eng.id);
const update={requestId:randomUUID(),threadId:id,expectedVersion:6,action:'update',record:{status:'In Progress',priority:'High',ownerId:eng.id,targetDate:'2026-12-15',nextAction:'Complete cross-company review'}};
assert.equal((await e.submit(update)).version,7);
detail=await e.loadThread(id);assert.equal(detail.thread.status,'In Progress');assert.equal(detail.thread.priority,'High');assert.equal(detail.thread.next_action,'Complete cross-company review');
const pin={requestId:randomUUID(),threadId:id,expectedVersion:7,action:'pin',record:{}};
assert.equal((await e.submit(pin)).version,8);assert.equal((await e.loadThread(id)).thread.pinned,true);
const requestClose={requestId:randomUUID(),threadId:id,expectedVersion:8,action:'request-close',record:{outcome:'Resolved',summary:'Author requests moderator closure'}};
assert.equal((await s.submit(requestClose)).version,9);assert.equal((await e.loadThread(id)).thread.status,'In Progress');
const close=()=>e.submit({requestId:randomUUID(),threadId:id,expectedVersion:9,action:'close',record:{outcome:'Resolved',summary:'One authoritative closure'}});
const outcomes=await Promise.allSettled([close(),close()]);
assert.equal(outcomes.filter(x=>x.status==='fulfilled').length,1);assert.equal(outcomes.find(x=>x.status==='rejected').reason.code,'PT409');
detail=await s.loadThread(id);assert.equal(detail.resolutions.length,1);assert.equal(detail.thread.status,'Closed');
const requestReopen={requestId:randomUUID(),threadId:id,expectedVersion:10,action:'request-reopen',record:{reason:'Author requests a follow-up'}};
assert.equal((await s.submit(requestReopen)).version,11);assert.equal((await e.loadThread(id)).thread.status,'Closed');
assert.equal((await e.submit({requestId:randomUUID(),threadId:id,expectedVersion:11,action:'reopen',record:{reason:'Follow-up'}} )).version,12);
detail=await e.loadThread(id);assert.equal(detail.thread.status,'Open');assert.equal(detail.thread.pinned,true);assert.equal(detail.resolutions.length,1);
const expectedActions=['create','edit','reply','hide-reply','reply','transfer','update','pin','request-close','close','request-reopen','reopen'];
assert.deepEqual(detail.events.map(event=>event.kind),expectedActions);
assert.equal((await e.loadToolbox()).counts.Open,1);
const report=await e.loadParticipation({start:'2020-01-01',end:'2100-01-01'});assert.equal(report.contributors,2);
console.log('INTRACOM_M6_ALL_11_LIFECYCLE_ACTIONS_PASS');
// Exercise the actual operational renderer with real signed RPC responses, in
// separate browser contexts. Tokens remain server-side in this test-only proxy.
const actors={sales,eng};let interruptedRequest=null,replayedRequest=false,browserThreadId=null;
// Use Vite's module pipeline so browser imports of React and ReactDOM resolve
// exactly as they do in the application instead of serving raw ES modules.
const viteServer=await createViteServer({server:{middlewareMode:true},appType:'custom',logLevel:'error'});
const originServer=createServer(async(req,res)=>{
 try{
   const url=new URL(req.url,'http://127.0.0.1');
   if(url.pathname==='/favicon.ico'){res.writeHead(204);res.end();return;}
   if(url.pathname==='/'){
     const label=url.searchParams.get('actor'),actor=actors[label];if(!actor){res.writeHead(400);res.end();return;}
     const html='<!doctype html><html lang="en" data-aps-monday-theme="light"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/frontend/apsyntra-styles.bundle.css"></head><body><main id="host"></main><script type="module">import {createIntracomHostSync} from "/frontend/intracom-host.js"; const auth={isSignedIn:true,userId:'+JSON.stringify(actor.id)+'};const api={async rpc(name,args){const response=await fetch("/fixture-rpc/'+label+'/"+name,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(args)});const data=await response.json();if(!response.ok){const error=new Error(data.message);error.code=data.code;error.status=response.status;throw error;}return data;}};const sync=createIntracomHostSync({native:true});await sync({container:document.querySelector("#host"),auth,api,userId:auth.userId,workspaceId:'+JSON.stringify(w)+'});</script></body></html>';
     res.writeHead(200,{'Content-Type':'text/html'});res.end(html);return;
   }
   const match=url.pathname.match(/^\/fixture-rpc\/(sales|eng)\/(intracom_(?:directory|list|detail|submit|toolbox|participation)_v1)$/);
   if(match&&req.method==='POST'){
     let body='';for await(const chunk of req)body+=chunk;
     const args=JSON.parse(body),result=await call(restBase,'/rpc/'+match[2],{method:'POST',body:args,token:actors[match[1]].token});
     if(match[1]==='sales'&&match[2]==='intracom_submit_v1'&&args.p_action==='create'&&args.p_record?.title==='Native browser issue'&&result.status===200){
       if(!interruptedRequest){interruptedRequest=args.p_request_id;browserThreadId=result.data.threadId;res.writeHead(503,{'Content-Type':'application/json'});res.end(JSON.stringify({code:'NETWORK_UNAVAILABLE',message:'Fixture response interrupted after commit'}));return;}
       replayedRequest=args.p_request_id===interruptedRequest&&result.data.replayed===true;
     }
     res.writeHead(result.status,{'Content-Type':'application/json'});res.end(JSON.stringify(result.data));return;
   }
   viteServer.middlewares(req,res,()=>{if(!res.headersSent){res.writeHead(404);res.end();}});
 }catch{if(!res.headersSent)res.writeHead(500);res.end('Fixture request failed');}
});
let browser;
try{
 await new Promise(r=>originServer.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+originServer.address().port;
 browser=await chromium.launch({headless:true,...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{}),args:['--no-sandbox','--disable-dev-shm-usage']});
 const p=await browser.newPage({viewport:{width:1440,height:900}}),q=await browser.newPage({viewport:{width:1440,height:900}}),tabletPortrait=await browser.newPage({viewport:{width:834,height:1112}}),tabletLandscape=await browser.newPage({viewport:{width:1024,height:768}});const errors=[],failedResponses=[],failedRequests=[];let expectedInterruptedResponses=0;
 for(const page of [p,q,tabletPortrait,tabletLandscape]){
  page.on('pageerror',err=>errors.push(err.message));
  page.on('console',msg=>{if(msg.type()==='error'&&!msg.text().startsWith('Failed to load resource:'))errors.push(msg.text());});
  page.on('response',response=>{
   if(response.status()<400)return;
   const url=new URL(response.url());
   if(response.status()===503&&url.pathname==='/fixture-rpc/sales/intracom_submit_v1'){expectedInterruptedResponses+=1;return;}
   failedResponses.push(response.status()+' '+url.pathname);
  });
  page.on('requestfailed',request=>failedRequests.push(new URL(request.url()).pathname+': '+(request.failure()?.errorText||'request failed')));
 }
 await p.goto(origin+'/?actor=sales');await p.locator('.ic-portal__sidebar-footer').getByText('Fixture Sales',{exact:true}).waitFor();
 assert.equal(await p.getByText(/Demo participant|synthetic data only/).count(),0);
 await p.getByRole('button',{name:'New Thread',exact:true}).click();
 await p.getByLabel('Title',{exact:true}).fill('Native browser issue');
 await p.getByLabel('Description',{exact:true}).fill('**Native** persistent browser discussion');
 await p.getByRole('button',{name:'Publish thread'}).click();
 await p.getByRole('alert').getByText('Fixture response interrupted after commit').waitFor();
 assert.equal(await p.getByLabel('Title',{exact:true}).inputValue(),'Native browser issue');
 await p.getByRole('button',{name:'Publish thread'}).click();
 await p.getByRole('heading',{name:'Native browser issue'}).waitFor();
 assert.ok(replayedRequest,'An ambiguous commit must reuse its exact request ID');
 assert.equal((await s.listThreads({query:'Native browser issue'})).items.length,1);
 console.log('INTRACOM_NATIVE_AMBIGUOUS_COMMIT_RECOVERY_PASS');
 assert.equal(await p.locator('.ic-formatted strong').textContent(),'Native');
 await q.goto(origin+'/?actor=eng');await q.locator('.ic-portal__sidebar-footer').getByText('Fixture Engineering',{exact:true}).waitFor();
 await q.getByRole('button',{name:/IC-.*Native browser issue/}).click();
 const duplicateIds=await q.locator('#host [id]').evaluateAll(elements=>{const seen=new Set(),duplicates=new Set();for(const element of elements){if(seen.has(element.id))duplicates.add(element.id);seen.add(element.id);}return [...duplicates];});assert.deepEqual(duplicateIds,[],'Native thread detail must not render duplicate form IDs');
 await q.getByLabel('Reply',{exact:true}).fill('Independent mobile reply');await q.getByRole('button',{name:'Post reply'}).click();
 await q.getByText('Independent mobile reply',{exact:true}).first().waitFor();
 await q.getByRole('button',{name:'Refresh',exact:true}).click();
 await q.getByRole('heading',{name:'Native browser issue'}).waitFor();
 await p.reload();await p.getByRole('button',{name:/IC-.*Native browser issue/}).click();await p.getByRole('heading',{name:'Native browser issue'}).waitFor();await p.locator('[data-native-target]').getByText('Independent mobile reply',{exact:true}).waitFor();
 assert.equal(await p.getByRole('button',{name:'Close thread',exact:true}).count(),0);
 await p.getByLabel('Description',{exact:true}).fill('Edited native browser discussion');
 await p.getByRole('button',{name:'Save revision'}).click();
 await p.getByText('Description edited',{exact:true}).waitFor();
 await p.locator('.ic-formatted').filter({hasText:'Edited native browser discussion'}).first().waitFor();
 await q.reload();
 await q.getByRole('button',{name:/IC-.*Native browser issue/}).click();
 await q.getByRole('heading',{name:'Native browser issue'}).waitFor();
 assert.ok(browserThreadId,'The browser-created thread ID must be captured from the committed RPC response');
 const browserReplyId=(await e.loadThread(browserThreadId)).replies.find(reply=>!reply.hidden).id;
 await q.getByLabel('Reply to moderate').selectOption(browserReplyId);
 await q.getByLabel('Moderation reason').fill('Disposable browser moderation acceptance');
 await q.getByRole('button',{name:'Hide reply'}).click();
 await q.getByText('Reply hidden by moderator.',{exact:true}).waitFor();
 await q.getByLabel('Reply',{exact:true}).fill('Visible follow-up after moderation');
 await q.getByRole('button',{name:'Post reply'}).click();
 await q.getByLabel('Thread activity timeline').getByText('Visible follow-up after moderation',{exact:true}).waitFor();
 await q.getByLabel('Destination workspace').selectOption('ENG');await q.getByLabel('Destination owner').selectOption(eng.id);
 await q.getByRole('button',{name:'Transfer thread'}).click();
 await q.getByText(/Engineering · Topic · Normal · Open/).waitFor();
 await q.getByLabel('Status',{exact:true}).selectOption('In Progress');
 await q.getByLabel('Priority',{exact:true}).selectOption('High');
 await q.getByLabel('Target date',{exact:true}).fill('2026-12-15');
 await q.getByLabel('Next action',{exact:true}).fill('Complete browser acceptance');
 await q.getByRole('button',{name:'Save progress'}).click();
 await q.getByText(/Engineering · Topic · High · In Progress/).waitFor();
 await q.getByRole('button',{name:'Pin thread',exact:true}).click();
 await q.getByRole('button',{name:'Unpin thread',exact:true}).waitFor();
 await p.reload();
 await p.getByRole('button',{name:/IC-.*Native browser issue/}).click();
 await p.getByLabel('Proposed outcome',{exact:true}).selectOption('Resolved');
 await p.getByLabel('Proposed resolution',{exact:true}).fill('Author requests moderator closure');
 await p.getByRole('button',{name:'Request closure'}).click();
 const closureSave=await Promise.race([
  p.getByRole('status').getByText('Saved to CRM.',{exact:true}).waitFor().then(()=> 'saved'),
  p.locator('.ic-form-error').waitFor().then(()=> 'error'),
 ]);
 if(closureSave==='error')throw new Error('Request closure UI rejected: '+await p.locator('.ic-form-error').first().textContent());
 const closureRequestDetail=await s.loadThread(browserThreadId);
 assert.ok(closureRequestDetail.events.some(event=>event.kind==='request-close'),'The author closure request must be committed');
 await p.getByLabel('Thread activity timeline').getByText('Closure requested',{exact:true}).waitFor();
 await q.reload();
 await q.getByRole('button',{name:/IC-.*Native browser issue/}).click();
 await q.getByLabel('Closing outcome',{exact:true}).selectOption('Resolved');await q.getByLabel('Resolution summary',{exact:true}).fill('Native browser resolution');
 await q.getByRole('button',{name:'Close thread',exact:true}).click();await q.getByText('This thread is closed and read-only.').waitFor();
 await p.reload();
 await p.getByRole('button',{name:/IC-.*Native browser issue/}).click();
 await p.getByLabel('Reason for requesting reopening',{exact:true}).fill('Author requests follow-up');
 await p.getByRole('button',{name:'Request reopening'}).click();
 await p.getByRole('status').getByText('Saved to CRM.',{exact:true}).waitFor();
 const reopeningRequestDetail=await s.loadThread(browserThreadId);
 assert.ok(reopeningRequestDetail.events.some(event=>event.kind==='request-reopen'),'The author reopening request must be committed');
 await p.getByLabel('Thread activity timeline').getByText('Reopening requested',{exact:true}).waitFor();
 await q.reload();
 await q.getByRole('button',{name:/IC-.*Native browser issue/}).click();
 await q.getByLabel('Reopening reason',{exact:true}).fill('Native follow-up');
 await q.getByRole('button',{name:'Reopen thread'}).click();await q.getByRole('button',{name:'Post reply'}).waitFor();
 console.log('INTRACOM_M6_BROWSER_LIFECYCLE_PASS');
 await q.getByRole('button',{name:'Daily Toolbox'}).click();await q.getByRole('button',{name:'Open · 2'}).waitFor();
 await q.getByRole('button',{name:'Management Reports'}).click();await q.getByRole('heading',{name:'Weekly activity'}).waitFor();await q.getByText(/2 distinct contributors/).waitFor();

 // M7: create disposable department fixtures after the M6 toolbox/report checks.
 const salesWorkspaceThread=await s.submit({requestId:randomUUID(),action:'create',record:{departmentId:'SALES',type:'Topic',title:'Sales workspace thread',body:'Sales department fixture'}});
 const engineeringWorkspaceThread=await e.submit({requestId:randomUUID(),action:'create',record:{departmentId:'ENG',type:'Topic',title:'Engineering workspace thread',body:'Engineering department fixture',ownerId:eng.id}});
 const financeWorkspaceThread=await financeRepository.submit({requestId:randomUUID(),action:'create',record:{departmentId:'FINANCE',type:'Topic',title:'Finance workspace thread',body:'Finance department fixture',ownerId:finance.id}});
 await e.submit({requestId:randomUUID(),threadId:salesWorkspaceThread.threadId,expectedVersion:1,action:'pin',record:{}});
 await e.submit({requestId:randomUUID(),threadId:financeWorkspaceThread.threadId,expectedVersion:1,action:'close',record:{outcome:'Resolved',summary:'Closed Finance workspace fixture'}});
 const salesDepartmentRows=await s.listThreads({departmentId:'SALES'});
 const engineeringDepartmentRows=await s.listThreads({departmentId:'ENG'});
 const financeDepartmentRows=await s.listThreads({departmentId:'FINANCE'});
 assert.equal(salesDepartmentRows.items.length,1);assert.equal(salesDepartmentRows.items[0].id,salesWorkspaceThread.threadId);assert.equal(salesDepartmentRows.items[0].pinned,true);
 assert.equal(engineeringDepartmentRows.items.length,3);assert.ok(engineeringDepartmentRows.items.some(x=>x.id===engineeringWorkspaceThread.threadId));assert.ok(engineeringDepartmentRows.items.every(x=>x.departmentId==='ENG'));
 assert.equal(financeDepartmentRows.items.length,1);assert.equal(financeDepartmentRows.items[0].id,financeWorkspaceThread.threadId);assert.equal(financeDepartmentRows.items[0].status,'Closed');
 assert.equal((await s.listThreads({departmentId:'HR'})).items.length,0);assert.equal((await s.listThreads({departmentId:'OJT_PENDING'})).items.length,0);
 console.log('INTRACOM_M7_DEPARTMENT_DIRECTORY_AND_FILTER_PASS');

 await p.getByRole('button',{name:'Department Workspaces',exact:true}).click();
 await p.getByRole('heading',{name:'Department Workspaces'}).waitFor();
 assert.equal(await p.locator('.ic-department-tile').count(),7,'The signed directory must render seven available department workspaces.');
 assert.equal(await p.locator('.ic-department-tile').filter({hasText:'HR and Administration'}).count(),0);
 assert.equal(await p.locator('.ic-department-tile').filter({hasText:'OJT placement pending'}).count(),0);
 assert.equal(await p.locator('.ic-portal__sidebar-footer').getByText('Native CRM data',{exact:true}).count(),1);
 const salesTile=p.locator('.ic-department-tile').filter({hasText:'Sales and Marketing'});
 await salesTile.click();
 await p.getByRole('heading',{name:'Sales and Marketing'}).waitFor();
 const salesPinnedCard=p.locator('.ic-ui-card').filter({hasText:'Pinned threads'});
 assert.equal(await salesPinnedCard.locator('.ic-thread').count(),1);
 assert.equal(await salesPinnedCard.getByText('Sales workspace thread',{exact:true}).count(),1);
 assert.equal(await p.getByText('Engineering workspace thread',{exact:true}).count(),0);
 assert.equal(await p.getByText('Finance workspace thread',{exact:true}).count(),0);
 assert.equal(await p.getByRole('button',{name:'New thread in this department',exact:true}).count(),1);
 await p.getByRole('button',{name:'New thread in this department',exact:true}).click();
 await p.getByLabel('Owning workspace',{exact:true}).waitFor();
 assert.equal(await p.getByLabel('Owning workspace',{exact:true}).inputValue(),'SALES','Department-specific creation must retain the selected workspace.');
 await p.getByLabel('Title',{exact:true}).fill('Sales workspace posted from department');
 await p.getByLabel('Description',{exact:true}).fill('Created from the selected department workspace');
 await p.getByRole('button',{name:'Publish thread',exact:true}).click();
 await p.getByRole('heading',{name:'Sales workspace posted from department'}).waitFor();
 const persistedSalesPost=await e.listThreads({departmentId:'SALES',query:'Sales workspace posted from department'});
 assert.equal(persistedSalesPost.items.length,1);
 assert.equal(persistedSalesPost.items[0].departmentId,'SALES');
 await p.getByRole('button',{name:'Department Workspaces',exact:true}).click();
 await p.getByRole('heading',{name:'Department Workspaces'}).waitFor();
 await p.locator('.ic-department-tile').filter({hasText:'Sales and Marketing'}).click();
 await p.getByRole('heading',{name:'Sales and Marketing'}).waitFor();
 const salesActiveCard=p.locator('.ic-ui-card').filter({hasText:'Active threads'});
 assert.equal(await salesActiveCard.getByText('Sales workspace posted from department',{exact:true}).count(),1);
 await p.locator('.ic-department-tile').filter({hasText:'Engineering'}).click();
 await p.getByRole('heading',{name:'Engineering'}).waitFor();
 const engineeringActiveCard=p.locator('.ic-ui-card').filter({hasText:'Active threads'});
 assert.equal(await engineeringActiveCard.getByText('Engineering workspace thread',{exact:true}).count(),1);
 assert.equal(await p.getByText('Sales workspace thread',{exact:true}).count(),0);
 assert.equal(await p.getByText('Finance workspace thread',{exact:true}).count(),0);
 assert.equal(await p.getByRole('button',{name:'New thread in this department',exact:true}).count(),0,'A read-only department must not show its create action.');
 await p.locator('.ic-department-tile').filter({hasText:'Finance'}).click();
 await p.getByRole('heading',{name:'Finance'}).waitFor();
 const financeClosedCard=p.locator('.ic-ui-card').filter({hasText:'Closed threads'});
 assert.equal(await financeClosedCard.getByText('Finance workspace thread',{exact:true}).count(),1);
 assert.equal(await p.getByText('Sales workspace thread',{exact:true}).count(),0);
 assert.equal(await p.getByText('Engineering workspace thread',{exact:true}).count(),0);
 assert.equal(await p.getByRole('button',{name:'New thread in this department',exact:true}).count(),0);
 console.log('INTRACOM_M7_DEPARTMENT_WORKSPACES_BROWSER_PASS');

 const colors=[];for(const theme of ['light','dark']){await q.evaluate(t=>document.documentElement.dataset.apsMondayTheme=t,theme);colors.push(await q.locator('.intracom h1').evaluate(el=>getComputedStyle(el).color));assert.ok(await q.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));}
 assert.notEqual(colors[0],colors[1]);
 const viewportMatrix=[
  {name:'desktop',page:p,width:1440,height:900},
  {name:'tablet-portrait',page:tabletPortrait,width:834,height:1112},
  {name:'tablet-landscape',page:tabletLandscape,width:1024,height:768},
  {name:'mobile',page:q,width:390,height:844},
 ];
 for(const item of viewportMatrix){
  await item.page.setViewportSize({width:item.width,height:item.height});
  await item.page.goto(origin+'/?actor=eng');
  await item.page.getByRole('heading',{name:'Discussion Feed'}).waitFor();
  assert.equal(await item.page.getByText(/Demo participant|synthetic data only/).count(),0,item.name+' synthetic fallback');
  const portal=item.page.locator('.intracom[data-ic-renderer="react-native"]');
  await portal.waitFor();
  assert.equal(await portal.locator('.ic-portal__nav-item').count(),5,item.name+' native navigation');
  const overflow=await item.page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);
  assert.equal(overflow,false,item.name+' horizontal overflow');
  const themeColors=[];
  for(const theme of ['light','dark']){
   await item.page.evaluate(value=>document.documentElement.dataset.apsMondayTheme=value,theme);
   themeColors.push(await item.page.locator('.ic-portal__content h1').evaluate(el=>getComputedStyle(el).color));
   assert.equal(await item.page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,item.name+' '+theme+' horizontal overflow');
  }
  assert.notEqual(themeColors[0],themeColors[1],item.name+' light/dark theme parity');
 }
 assert.equal(expectedInterruptedResponses,1,'Exactly one intentionally interrupted create response must be observed');
 assert.deepEqual(failedResponses,[],'Unexpected HTTP error responses: '+failedResponses.join(', '));
 assert.deepEqual(failedRequests,[],'Unexpected failed network requests: '+failedRequests.join(', '));
 assert.deepEqual(errors,[],'Unexpected browser errors: '+errors.join(', '));
 console.log('INTRACOM_REAL_GOTRUE_NATIVE_BROWSER_PASS · 4 viewports · light/dark · expected receipt retry');
}finally{await browser?.close();await new Promise(r=>originServer.close(r));await viteServer.close();}
