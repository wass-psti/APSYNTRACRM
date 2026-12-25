import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {execFileSync} from 'node:child_process';

const origin='http://127.0.0.1:43001';
assert.equal(process.env.GITHUB_ACTIONS,'true','Only run this fixture in isolated GitHub CI');
const secret=process.env.PGRST_JWT_SECRET;
assert.ok(secret?.length>=32);
const board='11111111-1111-4111-8111-111111111111',column='33333333-3333-4333-8333-333333333333';
const owner='55555555-5555-4555-8555-555555555555',viewer='66666666-6666-4666-8666-666666666666',revoked='77777777-7777-4777-8777-777777777777';
const current='2026-12-25T12:00:00Z',stale='2026-12-24T12:00:00Z';
const token=sub=>{
 const head=Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url');
 const body=Buffer.from(JSON.stringify({sub,role:'authenticated',exp:Math.floor(Date.now()/1000)+600})).toString('base64url');
 return head+'.'+body+'.'+createHmac('sha256',secret).update(head+'.'+body).digest('base64url');
};
const sql=query=>execFileSync('psql',['-X','-At','-v','ON_ERROR_STOP=1','-c',query],{encoding:'utf8'}).trim();
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
for(let i=0;i<30;i++){
 try{if((await fetch(origin+'/',{signal:AbortSignal.timeout(1000)})).ok)break;}catch{}
 if(i===29)throw Error('Disposable PostgREST did not become ready');
 await pause(1000);
}
const rpc=async(name,args,actor)=>{
 const started=performance.now();
 const response=await fetch(origin+'/rpc/'+name,{
  method:'POST',headers:{'content-type':'application/json',...(actor?{Authorization:'Bearer '+token(actor)}:{})},body:JSON.stringify(args),
  signal:AbortSignal.timeout(2500)
 });
 return {status:response.status,data:await response.json(),elapsedMs:performance.now()-started};
};
const read=(actor,revision=current,id=board)=>rpc('wm_board_column_descriptions_read',{p_board_id:id,p_expected_updated_at:revision},actor);
const edit=(actor,revision=current,action='read',description=null)=>rpc('wm_board_column_description',{p_board_id:board,p_column_id:column,p_expected_updated_at:revision,p_action:action,p_description:description},actor);
const expectConflict=result=>{
 assert.equal(result.status,409);assert.equal(result.data.code,'PT409');assert.match(result.data.message,/Board changed; refresh before/);assert.ok(result.elapsedMs<2500);
 return result.elapsedMs;
};
assert.equal(sql(`SELECT bool_and(p.proacl::text=o.acl AND p.provolatile=o.provolatile AND p.prosecdef=o.prosecdef AND p.proconfig::text=o.config AND pg_get_functiondef(p.oid)=replace(o.definition,'''40001''','''PT409''')) FROM private.fixture_original_functions o JOIN pg_proc p ON p.oid=o.oid;`),'t','Exact stored definition and catalog metadata must be preserved apart from PT409');
assert.equal((await read(owner)).data.descriptions[0].description,'Before conflict');
assert.equal((await read(viewer)).data.descriptions[0].description,'Before conflict');
assert.equal((await edit(owner)).data.description,'Before conflict');
assert.equal(sql("SELECT count(*) FROM private.fixture_audit;"),'0');
assert.match(sql("SELECT string_agg(DISTINCT application_name,',') FROM pg_stat_activity WHERE application_name LIKE 'PostgREST%'"),/PostgREST 14\.5/);
const rollback=()=>Number(sql('SELECT xact_rollback FROM pg_stat_database WHERE datname=current_database();'));
await pause(1100);const before=rollback();
const durations=[
 expectConflict(await read(owner,stale)),
 expectConflict(await read(viewer,stale)),
 expectConflict(await read(owner,null)),
 expectConflict(await edit(owner,stale,'read')),
 expectConflict(await edit(owner,stale,'save','Must not persist'))
];
await pause(1200);const after=rollback();
await pause(1200);const stopped=rollback();
assert.ok(after-before<=durations.length+2,'Too many database rollbacks from five stale requests: '+(after-before));
assert.ok(stopped-after<=1,'Background rollback storm persisted after the requests completed');
assert.equal(sql("SELECT count(*) FROM private.fixture_audit;"),'0');
assert.equal(sql("SELECT description FROM private.wm_column_descriptions WHERE column_id='"+column+"';"),'Before conflict');
assert.equal((await read(owner)).status,200);
assert.equal((await edit(viewer,current,'save','Forbidden')).status,403);
assert.equal((await read(owner,current,'22222222-2222-4222-8222-222222222222')).status,403);
assert.equal((await read(revoked)).status,403);
assert.ok([401,403,404].includes((await read(null)).status));
const saved=await edit(owner,current,'save','After one verified write');
assert.equal(saved.status,200);assert.equal(saved.data.description,'After one verified write');
expectConflict(await edit(owner,current,'save','Duplicate attempt'));
const verified=await read(owner,saved.data.updated_at);
assert.equal(verified.status,200);assert.equal(verified.data.descriptions[0].description,'After one verified write');
assert.equal(sql("SELECT count(*) FROM private.fixture_audit;"),'1');
console.log('BOARD_COLUMN_PT409_SIGNED_PASS '+JSON.stringify({postgrest:'14.5',conflictDurationsMs:durations,rollbackDelta:after-before,idleRollbackDelta:stopped-after,oneAuthorizedWrite:true,unchangedACL:true,exactDefinition:true,denials:true}));
console.log(sql("SELECT proname||' '||md5(pg_get_functiondef(oid)) FROM pg_proc WHERE oid IN ('public.wm_board_column_description(uuid,uuid,timestamptz,text,text)'::regprocedure,'public.wm_board_column_descriptions_read(uuid,timestamptz)'::regprocedure) ORDER BY proname;"));
