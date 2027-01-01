// Genuine Stage-G caller provides signed GoTrue/PostgREST actors and disposable PG only.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const read=async(dir,name)=>readFile(resolve(dir,name),'utf8');
const median=a=>{const s=[...a].sort((x,y)=>x-y),i=Math.floor(s.length/2);return s.length%2?s[i]:(s[i-1]+s[i])/2;};
const p95=a=>[...a].sort((x,y)=>x-y)[Math.ceil(a.length*.95)-1];
const wait=ms=>new Promise(r=>setTimeout(r,ms));
export const longText=Array.from({length:79},(_,i)=>createHash('sha256').update('long-'+i).digest('hex')).join('').slice(0,5000);
export const phases={
 prepare:'01-preflight.sql',build:'02-create-concurrently.sql',patch:'03-patch-writers.sql',
 retire:'04-retirement-preflight.sql',drop:'05-drop-concurrently.sql',rollback:'06-rollback-writers-retain-safe-index.sql'
};
export async function valueFingerprint(sql){
 return (await sql("select count(*)::integer count,md5(coalesce(jsonb_agg(to_jsonb(v) order by item_id,column_id)::text,'[]')) digest from public.work_board_item_values v")).rows[0];
}
export async function phase(ctx,name){
 const before=await valueFingerprint(ctx.sql);const started=performance.now();
 await ctx.sql(await read(ctx.dir,phases[name]));
 assert.deepEqual(await valueFingerprint(ctx.sql),before,'Index phase mutated existing cell data: '+name);
 console.log('INDEX_PHASE_PASS',JSON.stringify({name,elapsedMs:Math.round(performance.now()-started),cells:before.count}));
}
export async function positionPhase(ctx,rollback=false){
 const before=await valueFingerprint(ctx.sql);
 const name=rollback?'02-position-rollback.sql':'01-position-patch.sql';
 await ctx.sql(await read(resolve(ctx.dir,'../position-fix'),name));
 assert.deepEqual(await valueFingerprint(ctx.sql),before,'Position writer patch mutated existing cell data');
 console.log('POSITION_WRITER_PHASE_PASS',JSON.stringify({rollback,cells:before.count}));
}
export async function verifyMatchModes(ctx,label,{reproduceExtendedPositionBug=false}={}){
 const {rpc,expect,actor,sql,first}=ctx;
 const owner=await actor('match-index-'+label,{role:'admin'}),viewer=await actor('match-index-viewer-'+label,{role:'viewer'});
 const summaries=[],probes=[],defects=[];
 for(const contract of ['m143-v1','m143-v2']){
  const endpoint=contract==='m143-v1'?'wm_import_board_wizard_atomic':'wm_import_board_wizard_extended_atomic';
  const board=expect(await rpc(owner,'wm_create_board_configured',{p_name:'Disposable matching '+label+' '+contract,p_description:'Synthetic',p_columns:[{name:'Reference',data_type:'text',config:{}},{name:'Amount',data_type:'number',config:{}}]}));
  const group=(await first('select id from public.work_board_groups where board_id=$1 order by position limit 1',[board])).id;
  const groupB=expect(await rpc(owner,'wm_add_board_group',{p_board_id:board,p_title:'Other group'}));
  const ref=(await first("select id from public.work_board_columns where board_id=$1 and name='Reference'",[board])).id;
  const amount=(await first("select id from public.work_board_columns where board_id=$1 and name='Amount'",[board])).id;
  const mappings=[{source:'Item',action:'item'},{source:'Reference',action:'existing',columnId:ref},{source:'Amount',action:'existing',columnId:amount}];
  const args=async(rows,behavior,matchColumnId=ref,scope='group',groupId=group)=>({p_board_id:board,p_expected_updated_at:(await first('select updated_at::text rev from public.work_boards where id=$1',[board])).rev,p_payload:{contract,mappings,newColumns:[],group:{action:'existing',groupId},matches:{behavior,matchColumnId,scope},rows}});
  const run=async(rows,behavior,matchColumnId=ref,scope='group',groupId=group,person=owner)=>rpc(person,endpoint,await args(rows,behavior,matchColumnId,scope,groupId));
  const counts=[];
  const count=(r,c,u,s)=>{const out=expect(r);assert.deepEqual([out.created,out.updated,out.skipped,out.rejected],[c,u,s,0]);counts.push([c,u,s]);return out;};
  count(await run([{title:'Alpha',values:{Reference:'Mixed Case',Amount:1}},{title:'Spare',values:{Reference:'probe',Amount:7}}],'add-new','item'),2,0,0);
  count(await run([{title:'Beta',values:{Reference:'cross-group',Amount:2}}],'add-new','item','group',groupB),1,0,0);
  const item=async title=>first('select id,updated_at::text version,group_id,position from public.work_board_items where board_id=$1 and title=$2',[board,title]);
  count(await run([{title:'not imported',values:{Reference:'mixed CASE'}}],'skip'),0,0,1);
  let a=await item('Alpha');count(await run([{title:'Alpha updated',values:{Reference:'Mixed Case'},expected_item_updated_at:a.version}],'update'),0,1,0);
  count(await run([{title:'not found',values:{Reference:'absent'}}],'update'),0,0,1);
  let b=await item('Beta');
  count(await run([{title:'skip cross',values:{Reference:' CROSS-group '},expected_item_id:b.id}],'skip',ref,'board'),0,0,1);
  count(await run([{title:'Beta updated',values:{Reference:'cross-group'},expected_item_id:b.id,expected_item_updated_at:b.version}],'update',ref,'board'),0,1,0);
  assert.equal((await item('Beta updated')).group_id,groupB);
  // A matched-only board update above stays on its original read path. Mix
  // one existing match and two unmatched rows, which must append in order.
  b=await item('Beta updated');
  const priorItems=(await sql('select id,group_id,position from public.work_board_items where board_id=$1 order by id',[board])).rows;
  const maxPosition=Math.max(...priorItems.filter(r=>r.group_id===group).map(r=>r.position));
  const matched={title:'Beta mixed updated',values:{Reference:'cross-group'},expected_item_id:b.id,expected_item_updated_at:b.version};
  const unmatched=[{title:'Gamma',values:{Reference:'new-key',Amount:3},expected_item_id:null},{title:'Delta',values:{Reference:'second-new-key',Amount:5},expected_item_id:null}];
  const mixed=[matched,unmatched[0],unmatched[1]];
  const state=async()=> (await first(`select
   (select to_jsonb(x) from public.work_boards x where id=$1) board,
   (select jsonb_agg(to_jsonb(x) order by id) from public.work_board_items x where board_id=$1) items,
   (select jsonb_agg(to_jsonb(v) order by v.item_id,v.column_id) from public.work_board_item_values v join public.work_board_items x on x.id=v.item_id where x.board_id=$1) cells,
   (select count(*)::integer from public.work_board_events where board_id=$1) events`,[board]));
  if(reproduceExtendedPositionBug){
   const unsupportedBefore=await state();
   const columnsBefore=(await sql('select to_jsonb(c) column_def from public.work_board_columns c where board_id=$1 order by id',[board])).rows;
   for(const type of ['doc','connect','formula']){
    const payload=await args([{title:'unsupported typed import',values:{Unsupported:'Not a structured native value'}}],'add-new','item');
    payload.p_payload.mappings=[{source:'Item',action:'item'},{source:'Unsupported',action:'create',name:'Unsupported',columnType:type}];
    payload.p_payload.newColumns=[{source:'Unsupported',name:'Unsupported',type,config:{}}];
    const failure=expect(await rpc(owner,endpoint,payload),400);
    assert.equal(failure.code,'22023');assert.match(failure.message,/New choice\/status columns require explicit configured option approval/);
    assert.deepEqual(await state(),unsupportedBefore);
    assert.deepEqual((await sql('select to_jsonb(c) column_def from public.work_board_columns c where board_id=$1 order by id',[board])).rows,columnsBefore);
   }
   console.log('CURRENT_NATIVE_TYPES_UNSUPPORTED_IMPORT_NO_WRITE_PASS',contract);
  }
  const snapshotBefore=await state();
  if(reproduceExtendedPositionBug&&contract==='m143-v2'){
   const failure=expect(await run(mixed,'update',ref,'board'),400);
   assert.equal(failure.code,'23502');assert.match(failure.message,/null value in column "position"/);
   assert.deepEqual(await state(),snapshotBefore,'Rejected baseline mixed update partially wrote data');
   defects.push(contract);console.log('GENUINE_ORIGINAL_EXTENDED_POSITION_23502_NO_WRITE_PASS');
   // Explicit fixture setup after the reproduced failed transaction, not a
   // claimed successful mixed update. Seed equivalent state for unaffected
   // downstream parity checks using ordinary signed operations.
   const onlyMatch=expect(await run([matched],'update',ref,'board'));assert.deepEqual([onlyMatch.created,onlyMatch.updated,onlyMatch.skipped],[0,1,0]);
   const seedNew=expect(await run(unmatched.map(({expected_item_id,...row})=>row),'add-new','item'));assert.deepEqual([seedNew.created,seedNew.updated,seedNew.skipped],[2,0,0]);
  }else{
   const receipt=expect(await run(mixed,'update',ref,'board'));assert.deepEqual([receipt.created,receipt.updated,receipt.skipped,receipt.rejected], [2,1,0,0]);
   console.log('SIGNED_MIXED_MATCH_UNMATCHED_POSITION_PASS',JSON.stringify({label,contract,created:2,updated:1}));
  }
  const gamma=await item('Gamma'),delta=await item('Delta'),beta=await item('Beta mixed updated');
  assert.equal(gamma.group_id,group);assert.equal(delta.group_id,group);
  assert.equal(gamma.position,maxPosition+1);assert.equal(delta.position,maxPosition+2);
  assert.equal(beta.id,b.id);assert.equal(beta.group_id,groupB);assert.equal(beta.position,b.position);
  const afterPrior=(await sql('select id,group_id,position from public.work_board_items where id=any($1::uuid[]) order by id',[priorItems.map(r=>r.id)])).rows;
  assert.deepEqual(afterPrior,priorItems,'Mixed update reordered existing items');
  a=await item('Alpha updated');count(await run([{title:'numeric skip',values:{Amount:1},expected_item_id:a.id}],'skip',amount,'board'),0,0,1);
  expect(await run([{title:'wrong expected',values:{Reference:'mixed case'},expected_item_id:null}],'skip',ref,'board'),409);
  expect(await run([{title:'denied',values:{Reference:'separate'}}],'add-new','item','group',group,viewer),403);
  count(await run([{title:'Duplicate',values:{Reference:'new-key',Amount:4}}],'add-new','item','group',groupB),1,0,0);
  expect(await run([{title:'ambiguous',values:{Reference:'new-key'},expected_item_id:null}],'skip',ref,'board'),409);
  const snapshot=(await sql(`select g.title as grp,i.title,i.position,c.name,v.value from public.work_board_items i
    join public.work_board_groups g on g.id=i.group_id
    join public.work_board_item_values v on v.item_id=i.id join public.work_board_columns c on c.id=v.column_id
    where i.board_id=$1 order by g.title,i.title,c.name`,[board])).rows;
  assert.equal(snapshot.find(r=>r.title==='Alpha updated'&&r.name==='Amount').value,1);
  assert.ok(snapshot.some(r=>r.title==='Beta mixed updated'&&r.grp==='Other group'));
  assert.ok(!snapshot.some(r=>['not imported','not found','skip cross','numeric skip','wrong expected','denied','ambiguous'].includes(r.title)));
  summaries.push({contract,counts,snapshot});probes.push({owner,board,col:ref,item:(await item('Spare')).id});
 }
 console.log('SIGNED_MATCH_MODE_PASS',JSON.stringify({label,contracts:summaries.map(s=>s.contract),perContractModeReceipts:summaries[0].counts.length}));
 assert.deepEqual(defects,reproduceExtendedPositionBug?['m143-v2']:[]);return {summaries,probe:probes[0],defects};
}
export async function benchmark(ctx){
 const {sql}=ctx;
 await sql(`create temp table bimp_idx_items as select n,md5('item'||n)::uuid id,md5('board'||(n/38596))::uuid board_id,md5('group'||(n/38596)||':'||(n%6))::uuid group_id,null::timestamptz archived_at from generate_series(0,231575) n;
  alter table bimp_idx_items add primary key(id);
  create temp table bimp_idx_old as select md5('col'||(n/38596))::uuid column_id,id item_id,to_jsonb(' QA-'||lpad(n::text,7,'0')||' ') value from bimp_idx_items;
  create temp table bimp_idx_digest as select * from bimp_idx_old;
  create index bimp_idx_old_lookup on bimp_idx_old (column_id,lower(btrim(coalesce(value#>>'{}',''))),item_id);
  create index bimp_idx_digest_lookup on bimp_idx_digest (column_id,md5(lower(btrim(coalesce(value#>>'{}','')))),item_id);
  analyze bimp_idx_items;analyze bimp_idx_old;analyze bimp_idx_digest;`);
 const n=13579, board=(await sql("select md5('board'||($1::integer/38596))::uuid board,md5('group'||($1::integer/38596)||':'||($1::integer%6))::uuid grp,md5('col'||($1::integer/38596))::uuid col,lower(btrim(' QA-'||lpad($1::integer::text,7,'0')||' ')) key",[n])).rows[0];
 const plans=[];
 const run=async(kind,scope)=>{
  const table=kind==='old'?'bimp_idx_old':'bimp_idx_digest';
  const params=[board.col,board.board,board.key,...(scope==='group'?[board.grp]:[])];
  const q=`select count(*)::integer count,min(i.id::text)::uuid id from bimp_idx_items i join ${table} v on v.item_id=i.id and v.column_id=$1
   where i.board_id=$2 and i.archived_at is null ${scope==='group'?'and i.group_id=$4':''}
   ${kind==='digest'?"and md5(lower(btrim(coalesce(v.value#>>'{}',''))))=md5($3)":''}
   and lower(btrim(coalesce(v.value#>>'{}','')))=$3`;
  const data=(await sql(q,params)).rows[0];const p=(await sql('explain(analyze,buffers,format json) '+q,params)).rows[0]['QUERY PLAN'][0];
  const lookup=kind==='old'?'bimp_idx_old_lookup':'bimp_idx_digest_lookup';
  const allNodes=node=>[node,...(node.Plans||[]).flatMap(allNodes)];
  const lookupNode=allNodes(p.Plan).find(node=>node['Index Name']===lookup);
  assert.ok(lookupNode,scope+' '+kind+' lookup index not used');
  if(kind==='digest'){
   assert.match(lookupNode['Index Cond']||'',/md5\(/,'Digest index condition absent');
   assert.match(lookupNode.Filter||'',/lower\(btrim\(COALESCE\(\(value #>>/,'Exact normalized equality residual absent from lookup scan');
  }
  assert.equal(data.count,1);return {data,ms:Number(p['Execution Time']),plan:p.Plan};
 };
 for(const scope of ['group','board']){
  await run('old',scope);await run('digest',scope);
  const old=[],digest=[];
  for(let i=0;i<6;i++){const a=i%2?await run('digest',scope):await run('old',scope);const b=i%2?await run('old',scope):await run('digest',scope);
   assert.deepEqual(a.data,b.data);const oldRun=i%2?b:a,newRun=i%2?a:b;old.push(oldRun.ms);digest.push(newRun.ms);
   if(i===0)plans.push({scope,oldPlan:oldRun.plan,digestPlan:newRun.plan});}
  const m1=median(old),m2=median(digest),p1=p95(old),p2=p95(digest);
  console.log('MATCH_INDEX_BENCHMARK',JSON.stringify({rows:231576,scope,paired:6,old,digest,oldMedianMs:m1,digestMedianMs:m2,oldP95Ms:p1,digestP95Ms:p2,plans:plans.at(-1)}));
  assert.ok(m2<=Math.max(m1*1.2,m1+0.5)&&p2<=Math.max(p1*1.25,p1+1),scope+' digest lookup regressed');
 }
 // Deliberately force a shared *synthetic* bucket, not a claimed MD5 collision.
 const falseBucket=(await sql("select array_agg(value order by value) entries from (values ('bucket','exact'),('bucket','different')) v(hash,value) where hash='bucket' and value='exact'")).rows[0];
 assert.deepEqual(falseBucket.entries,['exact']);
 await sql('drop table bimp_idx_old,bimp_idx_digest,bimp_idx_items');
 console.log('INDEX_EXACT_RESIDUAL_FORCED_BUCKET_PASS');
}
export async function buildWithSignedWriter(ctx,probe){
 const {db,contend,sql,rpc,expect,dir}=ctx;
 await phase(ctx,'prepare');
 await contend.query('begin');let build;
 try{
  const blocker=(await contend.query('select pg_backend_pid() pid')).rows[0].pid;
  await contend.query('lock table public.work_board_item_values in row exclusive mode');
  await sql("set lock_timeout='5s'");await sql("set statement_timeout='90s'");
  const ddl=await read(dir,phases.build);const started=performance.now();build=db.query(ddl);build.catch(()=>{});
  let blocked=false;
  for(let attempt=0;attempt<30;attempt++){
   const r=(await contend.query("select exists(select 1 from pg_stat_activity where pid<>pg_backend_pid() and $1=any(pg_blocking_pids(pid)) and query ilike '%CREATE INDEX CONCURRENTLY work_board_item_values_match_digest_idx%') blocked",[blocker])).rows[0];if(r.blocked){blocked=true;break;}await wait(50);
  }
  assert.ok(blocked,'Concurrent build did not show held transaction as blocker');
  const snapshot=async()=> (await contend.query(`select v.value,v.updated_at::text cell_revision,b.updated_at::text board_revision,
    (select count(*)::integer from public.work_board_events where board_id=b.id and entity_id=i.id::text and event_type='item.cell_updated') events
    from public.work_board_item_values v join public.work_board_items i on i.id=v.item_id join public.work_boards b on b.id=i.board_id
    where v.item_id=$1 and v.column_id=$2`,[probe.item,probe.col])).rows[0];
  const prior=await snapshot();assert.equal(prior.value,'probe');
  const value='probe-writes-during-index-build';const stamp=performance.now();
  assert.equal(expect(await rpc(probe.owner,'wm_set_board_cell_if_current',{p_item_id:probe.item,p_column_id:probe.col,p_value:value,p_expected_value:'probe'}),204),null,'Void CAS must have no response body');
  const elapsed=performance.now()-stamp;assert.ok(elapsed<4000,'Ordinary write stalled during concurrent index build');
  const persisted=await snapshot();assert.equal(persisted.value,value);
  assert.equal(persisted.events,prior.events+1,'Exactly one signed cell audit event required');
  assert.ok(persisted.cell_revision>prior.cell_revision&&persisted.board_revision>prior.board_revision,'Signed write must advance cell and Board revisions');
  const stillHeld=(await contend.query("select exists(select 1 from pg_stat_activity where pid<>pg_backend_pid() and $1=any(pg_blocking_pids(pid)) and query ilike '%CREATE INDEX CONCURRENTLY work_board_item_values_match_digest_idx%') blocked",[blocker])).rows[0];
  assert.equal(stillHeld.blocked,true,'Concurrent build must remain held across ordinary signed CAS');
  console.log('CONCURRENT_INDEX_SIGNED_WRITER_PASS' ,JSON.stringify({writerMs:Math.round(elapsed),buildWaiting:true}));
  await contend.query('commit');await build;console.log('INDEX_CONCURRENT_BUILD_PASS',JSON.stringify({elapsedMs:Math.round(performance.now()-started)}));
 }catch(e){await contend.query('rollback');if(build)await build.catch(()=>{});throw e;}finally{await sql('reset lock_timeout');await sql('reset statement_timeout');}
 assert.equal((await ctx.first('select value from public.work_board_item_values where item_id=$1 and column_id=$2',[probe.item,probe.col])).value,'probe-writes-during-index-build');
}
