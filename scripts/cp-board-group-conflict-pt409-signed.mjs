import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {execFileSync,spawn} from 'node:child_process';
assert.equal(process.env.GITHUB_ACTIONS,'true');
const origin='http://127.0.0.1:43001',secret=process.env.PGRST_JWT_SECRET;
assert.ok(secret?.length>=32);
const workspace='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',board='11111111-1111-4111-8111-111111111111',
 group='33333333-3333-4333-8333-333333333333',owner='55555555-5555-4555-8555-555555555555',
 viewer='66666666-6666-4666-8666-666666666666',revoked='77777777-7777-4777-8777-777777777777';
const current='2026-12-25T12:00:00Z',stale='2026-12-24T12:00:00Z';
const token=sub=>{const head=Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url'),body=Buffer.from(JSON.stringify({sub,role:'authenticated',exp:Math.floor(Date.now()/1000)+600})).toString('base64url');return head+'.'+body+'.'+createHmac('sha256',secret).update(head+'.'+body).digest('base64url');};
const sql=query=>execFileSync('psql',['-X','-At','-v','ON_ERROR_STOP=1','-c',query],{encoding:'utf8'}).trim();
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
for(let i=0;i<30;i++){try{if((await fetch(origin+'/',{signal:AbortSignal.timeout(1000)})).ok)break;}catch{}if(i===29)throw Error('Disposable PostgREST unavailable');await pause(1000);}
const rpc=async(actor,action,revision,count,id=group,ws=workspace)=>{
 const started=performance.now();
 const response=await fetch(origin+'/rpc/wm_r143_group_lifecycle_v2',{method:'POST',headers:{'content-type':'application/json',...(actor?{Authorization:'Bearer '+token(actor)}:{})},
 body:JSON.stringify({p_workspace_id:ws,p_board_id:board,p_group_id:id,p_expected_updated_at:revision,p_action:action,p_expected_item_count:count}),
 signal:AbortSignal.timeout(2500)});
 return {status:response.status,data:await response.json(),elapsedMs:performance.now()-started};
};
const audit=()=>Number(sql("SELECT count(*) FROM private.fixture_audit;"));
const state=()=>sql("SELECT coalesce((SELECT status FROM private.wm_r143_group_recovery_v2 WHERE group_id='"+group+"'),'active');");
const items=()=>Number(sql('SELECT count(*) FROM public.work_board_items;'));
const statusValues=()=>JSON.parse(sql("SELECT coalesce(jsonb_object_agg(item_id::text,value),'{}'::jsonb) FROM public.work_board_item_values;"));
const originalStatus={'99999999-9999-4999-8999-999999999998':'done'};
const restoredStatus={...originalStatus,'88888888-8888-4888-8888-888888888888':'open'};
const conflict=r=>{assert.equal(r.status,409);assert.equal(r.data.code,'PT409');assert.match(r.data.message,/changed; refresh/);assert.ok(r.elapsedMs<2500);return r.elapsedMs;};
assert.equal(sql(`SELECT bool_and(p.proacl::text=o.acl AND p.provolatile=o.provolatile AND p.prosecdef=o.prosecdef AND p.proconfig::text=o.config AND pg_get_functiondef(p.oid)=replace(o.definition,'''40001''','''PT409''')) FROM private.fixture_original_functions o JOIN pg_proc p ON p.oid=o.oid;`),'t');
const rollback=()=>Number(sql('SELECT xact_rollback FROM pg_stat_database WHERE datname=current_database();'));
await pause(1100);const rb0=rollback();
const durations=[
 conflict(await rpc(owner,'archive',stale,2)),
 conflict(await rpc(owner,'archive',current,3)),
 conflict(await rpc(owner,'archive',current,2,'99999999-9999-4999-8999-999999999999')),
 conflict(await rpc(owner,'restore',current,null))
];
await pause(1200);const rb1=rollback();await pause(1200);const rb2=rollback();
assert.ok(rb1-rb0<=durations.length+2);assert.ok(rb2-rb1<=1);
assert.equal(audit(),0);assert.equal(state(),'active');assert.equal(items(),2);assert.deepEqual(statusValues(),originalStatus);
// An actual competing transaction holds the new Status-policy advisory lock.
const holder=spawn('psql',['-X','-qAt','-v','ON_ERROR_STOP=1'],{stdio:['pipe','pipe','pipe']});
let released=false;
try{
 const ready=new Promise((resolve,reject)=>{
  let output='';const timer=setTimeout(()=>reject(Error('Status lock holder did not become ready')),2500);
  holder.stdout.on('data',chunk=>{output+=chunk.toString();if(output.includes('LOCK_READY')){clearTimeout(timer);resolve();}});
  holder.on('error',error=>{clearTimeout(timer);reject(error);});
  holder.on('exit',code=>{if(code!==0){clearTimeout(timer);reject(Error('Status lock holder exited: '+code));}});
 });
 holder.stdin.write("BEGIN;\nSELECT pg_advisory_xact_lock(hashtextextended('apsyntra.status.policy:"+board+"',0));\nSELECT 'LOCK_READY';\n");
 await ready;
 const locked=await rpc(owner,'archive',current,2);
 assert.equal(locked.status,409);assert.equal(locked.data.code,'PT409');assert.match(locked.data.message,/Board is busy/);
 assert.equal(audit(),0);assert.equal(state(),'active');assert.deepEqual(statusValues(),originalStatus);
 holder.stdin.end("ROLLBACK;\n");released=true;
 await new Promise((resolve,reject)=>holder.once('exit',code=>code===0?resolve():reject(Error('Status lock holder exit '+code))));
}finally{if(!released)holder.kill();}
assert.match(sql("SELECT string_agg(DISTINCT application_name,',') FROM pg_stat_activity WHERE application_name LIKE 'PostgREST%'"),/PostgREST 14\.5/);
const archived=await rpc(owner,'archive',current,2);
assert.equal(archived.status,200);assert.equal(archived.data.itemCount,2);assert.equal(audit(),1);assert.equal(state(),'archive');assert.deepEqual(statusValues(),originalStatus);
conflict(await rpc(owner,'archive',current,2));
conflict(await rpc(owner,'restore',current,null));assert.equal(audit(),1);assert.equal(state(),'archive');assert.equal(items(),2);
const restored=await rpc(owner,'restore',archived.data.updatedAt,null);assert.equal(restored.status,200);assert.equal(audit(),2);assert.equal(state(),'active');assert.deepEqual(statusValues(),restoredStatus);
const trashed=await rpc(owner,'trash',restored.data.updatedAt,2);assert.equal(trashed.status,200);assert.equal(audit(),3);assert.equal(state(),'trash');assert.equal(items(),2);
const recovered=await rpc(owner,'restore',trashed.data.updatedAt,null);assert.equal(recovered.status,200);assert.equal(audit(),4);assert.equal(state(),'active');assert.deepEqual(statusValues(),restoredStatus);assert.equal(sql('SELECT count(*) FROM private.wm_status_seed_v1;'),'0');
assert.equal((await rpc(viewer,'archive',recovered.data.updatedAt,2)).status,403);
assert.equal((await rpc(revoked,'archive',recovered.data.updatedAt,2)).status,403);
assert.equal((await rpc(owner,'archive',recovered.data.updatedAt,2,group,'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')).status,403);
assert.ok([401,403,404].includes((await rpc(null,'archive',recovered.data.updatedAt,2)).status));assert.equal(audit(),4);assert.equal(items(),2);
console.log('BOARD_GROUP_PT409_SIGNED_PASS '+JSON.stringify({postgrest:'14.5',conflictDurationsMs:durations,rollbackDelta:rb1-rb0,idleRollbackDelta:rb2-rb1,exactDefinition:true,unchangedAcl:true,staleWrites:0,normalAuditRows:4,retainedItems:2,requiredStatusSeed:true,existingStatusPreserved:true,statusLockBusyConflict:true,denials:true}));
console.log(sql("SELECT md5(pg_get_functiondef('public.wm_r143_group_lifecycle_v2(uuid,uuid,uuid,timestamptz,text,bigint)'::regprocedure));"));
