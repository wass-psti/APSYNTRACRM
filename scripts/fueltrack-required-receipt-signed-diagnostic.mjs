/** Disposable GoTrue + PostgREST + Storage and real browser receipt acceptance.
 * This branch-only diagnostic never uses production credentials or records. */
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {createServer} from 'node:http';
import {chromium} from 'playwright';
assert.equal(process.env.GITHUB_ACTIONS,'true');
const status=JSON.parse(await readFile(process.argv[2],'utf8'));
const api=new URL(status.API_URL),db=new URL(status.DB_URL);
assert.equal(api.hostname,'127.0.0.1');assert.equal(db.hostname,'127.0.0.1');
const anon=status.ANON_KEY,service=status.SERVICE_ROLE_KEY;
assert.ok(anon&&service);
const board='7af78b3f-67bf-4600-9aa1-9006d19d486e',workspace='11111111-1111-4111-8111-111111111111';
function sql(input){
 const r=spawnSync('docker',['exec','-i','supabase_db_ft-required-receipt','psql','-X','-q','-At','-v','ON_ERROR_STOP=1','-U','supabase_admin','-d','postgres'],{input,encoding:'utf8',maxBuffer:2*1024*1024});
 if(r.status!==0)throw Error('Disposable SQL failed: '+String(r.stderr||'').slice(-1800));
 return r.stdout.trim();
}
async function request(path,{token=anon,key=anon,data}={}){
 const response=await fetch(new URL(path,api),{method:data===undefined?'GET':'POST',
  headers:{apikey:key,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:data===undefined?undefined:JSON.stringify(data)});
 const raw=await response.text();return {status:response.status,body:raw?JSON.parse(raw):null};
}
async function actor(label,email){
 const password=randomBytes(24).toString('base64url');
 const made=await request('/auth/v1/admin/users',{token:service,key:service,data:{email,password,email_confirm:true}});
 assert.ok([200,201].includes(made.status),'synthetic auth create '+label+' '+made.status);
 const signed=await request('/auth/v1/token?grant_type=password',{data:{email,password}});
 assert.equal(signed.status,200);assert.equal(signed.body.user.id,made.body.id);
 assert.equal((await request('/auth/v1/user',{token:signed.body.access_token})).body.id,made.body.id);
 return {id:made.body.id,token:signed.body.access_token};
}
async function rpc(user,name,data={},expect=200){
 const r=await request('/rest/v1/rpc/'+name,{token:user.token,data});
 assert.ok((Array.isArray(expect)?expect:[expect]).includes(r.status),name+' status '+r.status+' code '+String(r.body?.code??''));
 return r.body;
}
const [admin,user,peer,foreign,bootstrap]=await Promise.all([
 actor('admin','admin@example.test'),actor('user','user@example.test'),actor('peer','peer@example.test'),
 actor('foreign','foreign@example.test'),actor('bootstrap','bootstrap@example.test')
]);
const mapping={'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa':admin.id,'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb':user.id,
 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee':peer.id,'cccccccc-cccc-4ccc-8ccc-cccccccccccc':foreign.id,
 'ffffffff-ffff-4fff-8fff-ffffffffffff':bootstrap.id};
const remap=s=>Object.entries(mapping).reduce((str,[a,b])=>str.replaceAll(a,b),s);
let fixture=await readFile('sql/tests/fueltrack-v3-backend-core-fixture.sql','utf8');
fixture=fixture.slice(fixture.indexOf('create table public.profiles'));
fixture=fixture.replace(/create schema storage;\ncreate table storage\.objects\([\s\S]*?\n\);/,'');
assert.ok(!fixture.includes('create table storage.objects'),'use actual Supabase Storage tables');
sql(remap(fixture));
sql("insert into storage.buckets(id,name,public) values('work-board-files','work-board-files',false);");
for(const path of ['20261110021141_fueltrack_v3_backend_core.sql','20261110021200_fueltrack_v3_board_receipts.sql',
 '20261110163848_fueltrack_v3_module_scoped_workflows.sql','20261219125321_cp_fueltrack_user_owned_refueling_receipts_01a.sql'])
 sql(await readFile('supabase/migrations/'+path,'utf8'));
let identities=await readFile('sql/tests/fueltrack-v3-required-receipt-fixture.sql','utf8');
identities=identities.replace(/CREATE TABLE auth\.users\([^;]*;/,'').replace(/INSERT INTO auth\.users VALUES[\s\S]*?;/,'');
assert.ok(!identities.includes('CREATE TABLE auth.users')&&!identities.includes('INSERT INTO auth.users'));
sql(remap(identities));
sql("update public.profiles set platform_role='employee' where id='"+user.id+"';");
sql(await readFile('supabase/migrations/20261223124833_cp_ft_required_receipt_01a.sql','utf8'));
await new Promise(r=>setTimeout(r,800));sql("notify pgrst, 'reload schema';");
await new Promise(r=>setTimeout(r,800));
assert.equal(await rpc(admin,'apsyntra_role_is_bootstrap'),false);
assert.equal(await rpc(user,'apsyntra_role_is_bootstrap'),false);
assert.equal(await rpc(bootstrap,'apsyntra_role_is_bootstrap'),true);
const boardArgs={p_board_id:board};
async function create(owner,label){
 const body=await rpc(owner,'fueltrack_v3_submit',{...boardArgs,p_client_key:crypto.randomUUID(),p_kind:'vehicle',
 p_details:{plate:'GAN 8289',owner:'Synthetic Driver',origin:'Office',destination:'Depot',purpose:label}});
 assert.equal(body.state,'submitted');return body.id;
}
async function ready(owner,label,marker=owner){
 const id=await create(owner,label);
 await rpc(admin,'fueltrack_v3_decide',{...boardArgs,p_request_id:id,p_expected_revision:1,p_decision:'approved'});
 await rpc(marker,'fueltrack_v3_mark_refueled',{...boardArgs,p_request_id:id,p_expected_revision:2});
 return id;
}
const ownerId=await ready(user,'Signed owner receipt');
const adminId=await ready(user,'Signed administrator receipt',admin);
const bootstrapId=await ready(bootstrap,'Signed bootstrap exemption',bootstrap);
const completeArgs=id=>({...boardArgs,p_request_id:id,p_expected_revision:3,p_actual_amount:500,p_fuel_liters:10,p_receipt_number:'NOT-A-PICTURE'});
for(const [actor,id] of [[user,ownerId],[admin,adminId]]){
 const denied=await rpc(actor,'fueltrack_v3_complete',completeArgs(id),400);
 assert.equal(denied.code,'22023');assert.match(denied.message,/Receipt \/ Photo/);
}
console.log('SIGNED_EMPTY_RECEIPT_DENIED ordinary user and nonbootstrap CRM/module admin');
const server=createServer(async(req,res)=>{
 try{
  const path=new URL(req.url,'http://127.0.0.1').pathname;
  if(path==='/'){res.setHeader('content-type','text/html');return res.end('<main>Disposable receipt acceptance</main>');}
  if(!/^\/frontend\/[A-Za-z0-9._/-]+\.js$/.test(path)||path.includes('..')){res.statusCode=404;return res.end();}
  res.setHeader('content-type','text/javascript');res.end(await readFile('.'+path));
 }catch{res.statusCode=404;res.end();}
});
let browser;
try{
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined});
 const page=await browser.newPage();
 await page.goto('http://127.0.0.1:'+server.address().port+'/');
 for(const [actor,id] of [[user,ownerId],[admin,adminId]]){
  const result=await page.evaluate(async({token,actorId,id,apiKey,baseUrl,boardId,workspaceId})=>{
   const {FuelTrackV3ReceiptStorageClient,ensureFuelTrackCompletionReceipt}=await import('/frontend/fueltrack-v3-receipt-storage.js');
   const {FuelTrackV3DomainClient}=await import('/frontend/fueltrack-v3-domain-client.js');
   const auth={isSignedIn:true,userId:actorId,token:async()=>token,refresh:async()=>token};
   const api={rpc:async(name,args)=>{
    const r=await fetch(baseUrl+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:apiKey,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(args)});
    const body=await r.json();if(!r.ok){const e=Error(name+' '+r.status+' '+body.code);e.status=r.status;throw e;}return body;
   }};
   let uploaded=0;
   const storage=new FuelTrackV3ReceiptStorageClient({auth,api,boardId,workspaceId,apiKey,baseUrl,
    fetchImpl:(url,opt)=>{if(opt?.method==='POST'&&String(url).includes('/storage/v1/object/work-board-files/'))uploaded++;return fetch(url,opt);}});
   const canvas=document.createElement('canvas');canvas.width=48;canvas.height=32;
   const context=canvas.getContext('2d');context.fillStyle='#eef';context.fillRect(0,0,48,32);context.fillStyle='#111';context.fillText('Receipt',3,15);
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
   if(!blob?.size)throw Error('Synthetic PNG generation failed');
   const receiptFile=new File([blob],'synthetic.png',{type:'image/png'});
   const first=await ensureFuelTrackCompletionReceipt({storage,requestId:id,receiptFile});
   const retained=await ensureFuelTrackCompletionReceipt({storage,requestId:id});
   const client=new FuelTrackV3DomainClient({auth,api,boardId,workspaceId});
   const completed=await client.complete({requestId:id,expectedRevision:3,actualAmount:500,fuelLiters:10,receiptNumber:null});
   const receipt=await storage.read(id);
   return {first:first.status,retained:retained.retained,uploaded,state:completed.state,revision:completed.revision,registered:receipt.status};
  },{token:actor.token,actorId:actor.id,id,apiKey:anon,baseUrl:api.origin,boardId:board,workspaceId:workspace});
  assert.deepEqual(result,{first:'VERIFIED_RECEIPT',retained:true,uploaded:1,state:'completed',revision:4,registered:'VERIFIED_RECEIPT'});
  console.log('SIGNED_BROWSER_RECEIPT_VERIFIED '+(actor===admin?'ordinary admin':'request owner')+' upload once; registered actual PNG, decoded signed readback, completion persisted');
 }
 const exempt=await rpc(bootstrap,'fueltrack_v3_complete',completeArgs(bootstrapId));
 assert.equal(exempt.state,'completed');assert.equal(exempt.revision,4);
 assert.equal((await rpc(bootstrap,'fueltrack_v3_receipt_read',{...boardArgs,p_request_id:bootstrapId})).status,'NO_RECEIPT');
 const ids=[ownerId,adminId,bootstrapId].map(id=>"'"+id+"'").join(',');
 assert.equal(sql("select count(*) from public.fueltrack_v3_requests where id in ("+ids+") and state='completed' and revision=4"),'3');
 assert.equal(sql("select count(*) from public.fueltrack_v3_receipts where request_id in ("+ids+")"),'2');
 assert.equal(sql("select count(*) from public.fueltrack_v3_audit_events where request_id in ("+ids+") and operation='complete'"),'3');
 console.log('SIGNED_BOOTSTRAP_EXEMPT and exactly three completions, two attached receipts, three complete audit events');
 console.log('FT_REQUIRED_RECEIPT_GOTRUE_STORAGE_BROWSER_PASS');
}finally{await browser?.close();await new Promise(ok=>server.close(ok));}
