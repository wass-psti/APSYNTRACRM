import test from 'node:test';
import assert from 'node:assert/strict';
import {DomainApi} from '../data.js';
import {readProtectedSourcingItems,readProtectedSourcingItem} from '../material-sourcing-application.js';
import {loadOperationalCommercial} from '../apps/MaterialSourcing/native-screen.js';
import {MATERIAL_SOURCING_BOARD_ID as boardId} from '../material-sourcing-schema-plan.js';
import {WORK_MANAGEMENT_WORKSPACE_ID as workspaceId} from '../workspace-identity.js';
const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
const userId=id(1001),callsFor=()=>[];
const values=itemId=>({'Buying Price':{value:Number(itemId.slice(-3)),revision:2}});
function fixture(overrides={}){
 const calls=callsFor();
 const auth={isSignedIn:true,userId,accessToken:'fixture-token',getVerifiedUser:async()=>({id:userId}),authorized:async(path,opts)=>{
  const name=path.split('/').at(-1);calls.push({name,opts});
  if(name==='wm_auth_access_context')return {user_id:userId,workspace_id:workspaceId,profile:{status:'active'}};
  if(name==='work_board_access')return true;
  if(name==='mrh_sourcing_board_viewer_read')return values(opts.body.p_item_id);
  if(name==='mrh_sourcing_board_viewer_batch_read_v1'){
   const rows=opts.body.p_item_ids.map(itemId=>({itemId,allowed:true,cells:values(itemId)}));
   const result={boardId,workspaceId,rows};
   return overrides.batch?overrides.batch(result,auth):result;
  }
  throw Error('Unexpected request '+name);
 }};
 const api=new DomainApi(auth);
 return {auth,api,boardId,workspaceId,calls};
}
function hostFor(ids){
 const rows=ids.map(itemId=>{
  const price={dataset:{msCommercial:'buyingPrice'},textContent:'—',title:''};
  const status={textContent:''};
  const row={dataset:{msItem:itemId},isConnected:true,querySelector:()=>status,querySelectorAll:()=>[price]};
  const button={dataset:{id:itemId},isConnected:true,disabled:false,hasAttribute:s=>s==='data-ms-auto-commercial',closest:()=>row};
  return {button,row,price,status};
 });
 return {rows,host:{isConnected:true,querySelectorAll:s=>s==='[data-ms-auto-commercial]'?rows.map(x=>x.button):[]}};
}
for(const n of [1,10,50,200,201]){
 test('automatic native register signs one commercial request per bounded page: '+n,async()=>{
  const scope=fixture(),{host,rows}=hostFor(Array.from({length:n},(_,i)=>id(i+1)));
  const generation=scope.api.boardReadGeneration;
  await loadOperationalCommercial(host,{...scope,isCurrent:()=>true});
  const expected=Math.ceil(n/200);
  assert.equal(scope.calls.filter(x=>x.name==='mrh_sourcing_board_viewer_batch_read_v1').length,expected);
  assert.equal(scope.calls.length,expected*4);
  assert.equal(scope.api.boardReadGeneration,generation);
  assert.ok(scope.calls.every(x=>x.opts.requestKind==='read'));
  for(let i=0;i<n;i++){
   assert.equal(rows[i].price.textContent,new Intl.NumberFormat('en-PH',{minimumFractionDigits:2}).format(i+1));
   assert.equal(rows[i].status.textContent,'');assert.equal(rows[i].button.disabled,false);
  }
 });
}
test('mixed denied rows never render values and do not lose permitted siblings',async()=>{
 const scope=fixture({batch:r=>{r.rows[1]={itemId:r.rows[1].itemId,allowed:false,cells:null};return r;}});
 const {host,rows}=hostFor([id(1),id(2)]);
 await loadOperationalCommercial(host,{...scope,isCurrent:()=>true});
 assert.equal(rows[0].price.textContent,'1.00');assert.equal(rows[1].price.textContent,'—');
 assert.equal(rows[1].status.textContent,'Commercial values unavailable.');
});
test('malformed duplicate response and wrong workspace fail closed; explicit detail stays single item',async()=>{
 for(const batch of [r=>({...r,workspaceId:id(3000)}),r=>({...r,rows:[r.rows[0],r.rows[0]]})]){
  const scope=fixture({batch});await assert.rejects(()=>readProtectedSourcingItems({...scope,itemIds:[id(1),id(2)]}),/Invalid protected sourcing/);
 }
 const scope=fixture();assert.equal((await readProtectedSourcingItem({...scope,itemId:id(2)}))['Buying Price'].value,2);
 assert.equal(scope.calls.filter(x=>x.name==='mrh_sourcing_board_viewer_read').length,1);
});
test('reject duplicate/input cap before any transport; stale route and signed token change suppress results',async()=>{
 const scope=fixture();for(const itemIds of [[],[id(1),id(1)],Array.from({length:201},(_,i)=>id(i+1))])await assert.rejects(()=>readProtectedSourcingItems({...scope,itemIds}),/distinct/);
 assert.equal(scope.calls.length,0);
 let current=true;
 const stale=fixture({batch:r=>{current=false;return r;}});
 const {host,rows}=hostFor([id(1)]);
 await loadOperationalCommercial(host,{...stale,isCurrent:()=>current});assert.equal(rows[0].price.textContent,'—');
 const changed=fixture({batch:(r,auth)=>{auth.accessToken='new-token';return r;}});
 await assert.rejects(()=>readProtectedSourcingItems({...changed,itemIds:[id(1)]}),/session changed/i);
});

test('missing exact named batch endpoint uses original bounded single-item reads once per route',async()=>{
 const endpoint='public.mrh_sourcing_board_viewer_batch_read_v1(';
 for(const error of [
  Object.assign(new Error('Could not find the function '+endpoint+'p_board_id, p_item_ids) in the schema cache'),{status:404,code:'PGRST202'}),
  Object.assign(new Error('function '+endpoint+'uuid, uuid[]) does not exist'),{status:404,code:'42883'})
 ]){
  const scope=fixture({batch:()=>{throw error;}}),{host,rows}=hostFor(Array.from({length:201},(_,i)=>id(i+1)));
  await loadOperationalCommercial(host,{...scope,isCurrent:()=>true});
  assert.equal(scope.calls.filter(x=>x.name==='mrh_sourcing_board_viewer_batch_read_v1').length,1);
  assert.equal(scope.calls.filter(x=>x.name==='mrh_sourcing_board_viewer_read').length,201);
  for(let i=0;i<201;i++){
   assert.equal(rows[i].price.textContent,new Intl.NumberFormat('en-PH',{minimumFractionDigits:2}).format(i+1));
   assert.equal(rows[i].status.textContent,'');assert.equal(rows[i].button.disabled,false);
  }
 }
});
test('denial, generic errors, nested missing functions, malformed rows and stale authorization never fall back',async()=>{
 const missing=Object.assign(new Error('Could not find the function public.mrh_sourcing_board_viewer_batch_read_v1(p_board_id, p_item_ids) in the schema cache'),{status:404,code:'PGRST202'});
 const cases=[
  ()=>{throw Object.assign(new Error('Sourcing board access denied.'),{status:403,code:'42501'});},
  ()=>{throw Object.assign(new Error('Unavailable'),{status:503,code:'PGRST000'});},
  ()=>{throw Object.assign(new Error('function private.other_function() does not exist'),{status:404,code:'42883'});},
  ()=>{throw Object.assign(new Error('Could not find function public.unrelated() in schema cache'),{status:404,code:'PGRST202'});},
  ()=>({rows:[]}),
  (_,auth)=>{auth.accessToken='new-token';throw missing;}
 ];
 for(const batch of cases){
  const scope=fixture({batch}),{host,rows}=hostFor([id(1),id(2)]);
  await loadOperationalCommercial(host,{...scope,isCurrent:()=>true});
  assert.equal(scope.calls.filter(x=>x.name==='mrh_sourcing_board_viewer_read').length,0);
  for(const row of rows){assert.equal(row.price.textContent,'—');assert.equal(row.status.textContent,'Commercial values unavailable.');}
 }
 let current=true;
 const stale=fixture({batch:()=>{current=false;throw missing;}}),{host,rows}=hostFor([id(1)]);
 await loadOperationalCommercial(host,{...stale,isCurrent:()=>current});
 assert.equal(stale.calls.filter(x=>x.name==='mrh_sourcing_board_viewer_read').length,0);
 assert.equal(rows[0].price.textContent,'—');
});
