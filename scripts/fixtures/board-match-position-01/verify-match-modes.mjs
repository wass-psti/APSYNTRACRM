// Signed GoTrue/PostgREST matching regression, previously proven on the isolated 66-source fixture.
import assert from 'node:assert/strict';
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
