import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createServer} from 'node:http';
import {setTimeout as sleep} from 'node:timers/promises';

// Runs only in the same Stage-G disposable loopback GoTrue/PostgREST/PostgreSQL
// fixture as the certified position+row-core diagnostic. Never use live credentials.
export async function verifyAdvanced({ctx,ws,api,anon,dbUrl,Client,sha,aclSnapshot,dbDeadlocks}) {
 assert.equal(process.env.GITHUB_ACTIONS,'true');
 const apiURL=new URL(api), pgURL=new URL(dbUrl);
 assert.ok(['127.0.0.1','localhost'].includes(apiURL.hostname));
 assert.ok(['127.0.0.1','localhost'].includes(pgURL.hostname));
 assert.equal(apiURL.port,'54321');assert.equal(pgURL.port,'55432');
 const {sql,first,actor,rpc,expect}=ctx;
 const owner=await actor('row-core-advanced-owner',{role:'admin'});
 const scope=x=>({p_request_id:x.id,p_workspace_id:ws,p_board_id:x.board});
 const endpoint='/rest/v1/rpc/wm_spreadsheet_board_batch_once';
 const create=async(label)=>{
   const id=randomUUID();
   const board=expect(await rpc(owner,'wm_spreadsheet_board_create_once',{p_request_id:id,p_workspace_id:ws,p_folder_id:null,p_name:'Disposable row core advanced '+label+' '+id,p_description:'Synthetic receipt proof',p_primary_label:'Item',p_columns:[{name:'Reference',data_type:'text',config:{}}],p_source_digest:sha(Buffer.from(id))}));
   const group=(await first('select id from public.work_board_groups where board_id=$1 order by position limit 1',[board])).id;
   return {id,board,group};
 };
 const batch=async(x,start,n=1,prefix='Row',contract='m143-v2')=>({...scope(x),p_expected_updated_at:(await first('select updated_at::text rev from public.work_boards where id=$1',[x.board])).rev,p_payload:{contract,mappings:[{source:'Item',action:'item'}],newColumns:[],group:{action:'existing',groupId:x.group},matches:{behavior:'add-new',scope:'board'},rows:Array.from({length:n},(_,i)=>({title:prefix+'-'+i,values:{}})),attachmentRowStart:start}});
 const direct=async(p,timeout=120000)=>{
   const started=performance.now();
   const response=await fetch(api+endpoint,{method:'POST',redirect:'error',signal:AbortSignal.timeout(timeout),headers:{apikey:anon,authorization:'Bearer '+owner.token,'content-type':'application/json'},body:JSON.stringify(p)});
   return {status:response.status,body:await response.json(),ms:performance.now()-started};
 };
 const read=async x=>expect(await rpc(owner,'wm_spreadsheet_attachment_rows_v1',scope(x)));
 const counts=async x=>await first(`select
 (select count(*)::integer from public.work_board_items where board_id=$1) items,
 (select count(*)::integer from private.wm_spreadsheet_board_batches where actor_id=$2 and workspace_id=$3 and request_id=$4) batches,
 (select count(*)::integer from public.work_board_events where board_id=$1 and event_type='items.imported.wizard') audits`,[x.board,owner.id,ws,x.id]);
 const snapshot=async x=>await first(`select
 (select md5(coalesce(jsonb_agg(to_jsonb(i) order by id)::text,'[]')) from public.work_board_items i where board_id=$1) items,
 (select md5(coalesce(jsonb_agg(to_jsonb(r) order by batch_key)::text,'[]')) from private.wm_spreadsheet_board_batches r where actor_id=$2 and workspace_id=$3 and request_id=$4) batches,
 (select md5(coalesce(jsonb_agg(to_jsonb(e) order by id)::text,'[]')) from public.work_board_events e where board_id=$1) events,
 (select md5(to_jsonb(b)::text) from public.work_boards b where id=$1) board`,[x.board,owner.id,ws,x.id]);
 const catalog=async()=> (await sql(`select indexrelid::regclass::text name,pg_get_indexdef(indexrelid) definition,indisvalid,indisready from pg_index where indrelid in ('public.work_board_item_values'::regclass,'public.work_board_items'::regclass,'private.wm_spreadsheet_board_batches'::regclass) order by name`)).rows;
 const storage=async()=>await first("select count(*)::text n,md5(coalesce(jsonb_agg(to_jsonb(o) order by id)::text,'[]')) hash from storage.objects o");
 const beforeCatalog=await catalog(),beforeStorage=await storage(),beforeAcl=await aclSnapshot(),beforeDeadlocks=await dbDeadlocks();
 const bodyGuard=async()=> (await sql("select proname,md5(prosrc) body,proacl::text acl from pg_proc where oid in ('public.wm_import_board_wizard_atomic(uuid,timestamptz,jsonb)'::regprocedure,'public.wm_import_board_wizard_extended_atomic(uuid,timestamptz,jsonb)'::regprocedure,'public.wm_spreadsheet_board_batch_once(uuid,uuid,uuid,timestamptz,jsonb)'::regprocedure,'private.wm_spreadsheet_attachment_scope(uuid,uuid,uuid)'::regprocedure,'public.wm_spreadsheet_attachment_rows_v1(uuid,uuid,uuid)'::regprocedure) order by proname")).rows;
 const beforeBodies=await bodyGuard();
 const positive=r=>{assert.equal(r.status,200,JSON.stringify({status:r.status,code:r.body?.code,message:r.body?.message}));return r.body;};
 const negative=(r,code,status)=>{assert.equal(r.body?.code,code,JSON.stringify({status:r.status,code:r.body?.code,message:r.body?.message}));if(status!==undefined)assert.equal(r.status,status);};
 // Real upstream PostgREST commits then proxy destroys downstream transport
 // before emitting any headers/body. No credentials persisted or printed.
 const lost=await create('lost-transport'), lostArgs=await batch(lost,0,2,'Lost');
 let upstream,proxyFailure;
 const proxy=createServer(async(req,res)=>{
   try{
     assert.equal(req.url,endpoint);assert.equal(req.method,'POST');
     const chunks=[];for await(const chunk of req)chunks.push(chunk);
     const incoming=Buffer.concat(chunks);
     assert.deepEqual(JSON.parse(incoming.toString('utf8')),lostArgs);
     const response=await fetch(api+endpoint,{method:'POST',redirect:'error',signal:AbortSignal.timeout(12000),headers:{apikey:anon,authorization:'Bearer '+owner.token,'content-type':'application/json'},body:incoming});
     upstream={status:response.status,body:await response.json()};
     // Upstream response proves server completion; downstream receives zero bytes.
     res.socket.destroy();
   }catch(e){proxyFailure=e;res.socket?.destroy();}
 });
 await new Promise((resolve,reject)=>{proxy.once('error',reject);proxy.listen(0,'127.0.0.1',resolve)});
 try{
   const url='http://127.0.0.1:'+proxy.address().port+endpoint;
   await assert.rejects(fetch(url,{method:'POST',signal:AbortSignal.timeout(15000),headers:{'content-type':'application/json'},body:JSON.stringify(lostArgs)}),e=>e instanceof TypeError&&e.cause?.code==='UND_ERR_SOCKET');
   assert.ifError(proxyFailure);const committed=positive(upstream);
   assert.deepEqual(await counts(lost),{items:2,batches:1,audits:1});
   assert.deepEqual(positive(await direct(lostArgs)),committed);
   assert.deepEqual(await counts(lost),{items:2,batches:1,audits:1});
   assert.deepEqual((await read(lost)).rows,committed.createdItemIds.map((itemId,ordinal)=>({itemId,ordinal})));
 }finally{proxy.closeAllConnections();await new Promise(resolve=>proxy.close(resolve))}
 console.log('GENUINE_ROW_CORE_LOST_TRANSPORT_PASS');
 // Hold exact native advisory lock on a separate PG connection. Require distinct
 // actual database waiters observed, then release and bound response completion.
 // This measures existing blocking behavior, not a new fail-fast policy.
 const lockTest=async(x,key,inputs,nWaiters)=>{
   const holder=new Client({connectionString:dbUrl});await holder.connect();
   let started,pending=[];
   try{
     await holder.query('BEGIN');
     const {rows:[{pid}]}=await holder.query('select pg_backend_pid() pid');
     await holder.query('select pg_advisory_xact_lock(hashtextextended($1,0))',[key]);
     started=performance.now();
     pending=inputs.map(p=>direct(p,12000));
     // Observe this exact lock identity, not a generic wait_event or sleep-only guess.
     let actualWaiters=0;
     const deadline=performance.now()+5000;
     while(performance.now()<deadline){
       actualWaiters=Number((await first(`select count(distinct l.pid)::integer n from pg_locks l join pg_locks h on h.locktype=l.locktype and h.database is not distinct from l.database and h.classid=l.classid and h.objid=l.objid and h.objsubid=l.objsubid where h.pid=$1 and h.granted and h.locktype='advisory' and l.pid<>h.pid and not l.granted`,[pid])).n);
       if(actualWaiters>=nWaiters)break;
       await sleep(25);
     }
     assert.ok(actualWaiters>=nWaiters,'Did not observe required independent actual DB sessions blocked on exact lock');
     assert.deepEqual(await counts(x),{items:0,batches:0,audits:0});
     const heldMs=performance.now()-started;
     await holder.query('COMMIT');
     const out=await Promise.all(pending);
     assert.ok(out.every(r=>r.ms<12000),'Request exceeded bounded diagnostic deadline');
     return {out,actualWaiters,heldMs,completedMs:out.map(r=>r.ms)};
   }finally{
     await holder.query('ROLLBACK').catch(()=>{});
     await Promise.allSettled(pending);
     await holder.end();
   }
 };
 const intentKey=x=>'wm_spreadsheet_board:'+owner.id+':'+ws+':'+x.id;
 const same=await create('same-key'), sameArgs=await batch(same,0,2,'Same');
 const sameResult=await lockTest(same,intentKey(same),[sameArgs,sameArgs],2);
 const a=positive(sameResult.out[0]),b=positive(sameResult.out[1]);
 assert.deepEqual(a,b);assert.deepEqual(await counts(same),{items:2,batches:1,audits:1});
 const different=await create('changed-key'), firstArgs=await batch(different,0,2,'First'), secondArgs={...firstArgs,p_payload:{...firstArgs.p_payload,rows:[{title:'Second-0',values:{}},{title:'Second-1',values:{}}]}};
 const diffResult=await lockTest(different,intentKey(different),[firstArgs,secondArgs],2);
 assert.deepEqual(diffResult.out.map(r=>r.status).sort(),[200,409]);
 const winnerIndex=diffResult.out.findIndex(r=>r.status===200), loserIndex=1-winnerIndex;
 negative(diffResult.out[loserIndex],'PT409',409);
 const winner=positive(diffResult.out[winnerIndex]),winningArgs=[firstArgs,secondArgs][winnerIndex];
 assert.deepEqual(positive(await direct(winningArgs)),winner);
 assert.deepEqual(await counts(different),{items:2,batches:1,audits:1});
 assert.deepEqual((await sql('select title from public.work_board_items where board_id=$1 order by position',[different.board])).rows.map(r=>r.title),winningArgs.p_payload.rows.map(r=>r.title));
 const held=await create('native-board-lock'),heldArgs=await batch(held,0,1,'Held');
 const heldResult=await lockTest(held,held.board,[heldArgs],1);
 positive(heldResult.out[0]);assert.deepEqual(await counts(held),{items:1,batches:1,audits:1});
 console.log('GENUINE_ROW_CORE_CONCURRENCY_PASS',{same:{waiters:sameResult.actualWaiters,heldMs:sameResult.heldMs,completedMs:sameResult.completedMs},different:{waiters:diffResult.actualWaiters,heldMs:diffResult.heldMs,completedMs:diffResult.completedMs},native:{waiters:heldResult.actualWaiters,heldMs:heldResult.heldMs,completedMs:heldResult.completedMs}});
 // Exact max identified import: native 5000 batch and cumulative 8000 limit.
 // Do not raise database role/statement timeouts, alter production index or skip
 // verification. Use a longer client timeout only to measure genuine server behavior.
 const maximum=await create('max-8000');
 const large1=await batch(maximum,0,5000,'First'), timed1=await direct(large1), receipt1=positive(timed1);
 assert.equal(receipt1.created,5000);assert.equal(receipt1.createdItemIds.length,5000);
 const large2=await batch(maximum,5000,3000,'Second'), timed2=await direct(large2), receipt2=positive(timed2);
 assert.equal(receipt2.created,3000);assert.equal(receipt2.createdItemIds.length,3000);
 const ids=[...receipt1.createdItemIds,...receipt2.createdItemIds];assert.equal(ids.length,8000);assert.equal(new Set(ids).size,8000);
 const map=await read(maximum);assert.deepEqual(map.rows,ids.map((itemId,ordinal)=>({itemId,ordinal})));
 const stored=(await sql('select id,position from public.work_board_items where board_id=$1 order by position,id',[maximum.board])).rows;
 assert.equal(stored.length,8000);assert.deepEqual(stored.map(r=>r.id),ids);
 assert.deepEqual(stored.map(r=>r.position),Array.from({length:8000},(_,i)=>i));
 assert.deepEqual(await counts(maximum),{items:8000,batches:2,audits:2});
 assert.deepEqual(positive(await direct(large1)),receipt1);assert.deepEqual(positive(await direct(large2)),receipt2);
 const unchanged=await snapshot(maximum);
 for(const [start,code,status] of [[8000,'PT409',409],[7999,'PT409',409],[-1,'22023',400],[0.5,'22023',400],[10000,'22023',400],['8000','22023',400]]){
   negative(await direct(await batch(maximum,start,1,'Rejected')),code,status);
   assert.deepEqual(await snapshot(maximum),unchanged,'Denied batch wrote data or changed receipt');
 }
 const overNative=await create('over-native-cap'),overSnapshot=await snapshot(overNative);
 negative(await direct(await batch(overNative,0,5001,'Too many')),'54000');
 assert.deepEqual(await snapshot(overNative),overSnapshot,'Native overflow changed data');
 assert.deepEqual(await counts(overNative),{items:0,batches:0,audits:0});
 assert.deepEqual(await catalog(),beforeCatalog);assert.deepEqual(await storage(),beforeStorage);
 assert.deepEqual(await aclSnapshot(),beforeAcl);assert.deepEqual(await bodyGuard(),beforeBodies);
 assert.equal(await dbDeadlocks(),beforeDeadlocks);
 console.log('GENUINE_ROW_CORE_MAX_BOUNDARY_PASS',{rows:8000,batches:2,maxBatch:5000,firstMs:timed1.ms,secondMs:timed2.ms,exactIds:true,invalidAndOverflowZeroMutation:true,storageUntouched:true,indexUntouched:true});
}
