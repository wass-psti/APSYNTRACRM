import test from 'node:test';
import assert from 'node:assert/strict';
import {signedGroupDestinations,signedGroupOperation,signedGroupAppearance,assertGroupOperationReadback} from '../board/services/team-group-operations.js';
import {readColumnDescriptions,columnDescriptionRequest,renderColumnDescriptionIndicator} from '../board/presentation/column-description.js';
const board='11111111-1111-4111-8111-111111111111';
const other='22222222-2222-4222-8222-222222222222';
const groupId='33333333-3333-4333-8333-333333333333';
const duplicate='44444444-4444-4444-8444-444444444444';
const workspaceId='55555555-5555-4555-8555-555555555555';
const revision='2026-12-20T12:04:00Z';
const group={id:groupId,updated_at:revision,total_item_count:4};
const mock=value=>({calls:[],async rpc(name,args,options){this.calls.push({name,args,options});return value;}});
test('eligible group destination read is signed, fresh and bound to exact identifiers',async()=>{
 const api=mock({boardId:board,groupId,destinations:[other]});
 assert.deepEqual((await signedGroupDestinations(api,board,group)).ids,[other]);
 assert.equal(api.calls[0].options.freshRead,true);
 for(const destinations of [[board],[other,other],['not-a-uuid']]){
  await assert.rejects(signedGroupDestinations(mock({boardId:board,groupId,destinations}),board,group));
 }
});
test('duplicate and move receipts use revision and disable unauthorized write replay',async()=>{
 for(const action of ['items','updates','move']){
  const target=action==='move'?other:null;
  const receipt={boardId:board,sourceGroupId:groupId,groupId:target?groupId:duplicate,destinationId:target||board,action};
  const api=mock(receipt);
  assert.equal(await signedGroupOperation(api,board,group,action,target),receipt);
  assert.equal(api.calls[0].args.p_expected_updated_at,revision);
  assert.equal(api.calls[0].options.retryUnauthorized,false);
  await assert.rejects(signedGroupOperation(mock({...receipt,destinationId:groupId}),board,group,action,target));
 }
});
test('move and duplication require both scoped fresh snapshots and preserved count',()=>{
 const snap=(id,groups)=>({board:{id,workspace_id:workspaceId,status:'active'},groups});
 const source=snap(board,[group,{...group,id:duplicate}]);
 const args={workspaceId,boardId:board,group,receipt:{groupId:duplicate},source,destination:source,action:'items',target:null};
 assert.equal(assertGroupOperationReadback(args).id,duplicate);
 assert.throws(()=>assertGroupOperationReadback({...args,destination:snap(board,[{...group,id:duplicate,total_item_count:3}])}));
 const move={...args,action:'move',target:other,receipt:{groupId},source:snap(board,[]),destination:snap(other,[group])};
 assert.equal(assertGroupOperationReadback(move).id,groupId);
 assert.throws(()=>assertGroupOperationReadback({...move,source:snap(board,[group])}));
 assert.throws(()=>assertGroupOperationReadback({...move,destination:snap(other,[])}));
 assert.throws(()=>assertGroupOperationReadback({...move,destination:{...move.destination,board:{...move.destination.board,workspace_id:other}}}));
});
test('group appearance checks exact receipt and sends compare-and-swap',async()=>{
 const receipt={boardId:board,groupId,title:'Revised',accentColor:'#00c875',updatedAt:revision};
 const api=mock(receipt);
 assert.equal(await signedGroupAppearance(api,board,group,{title:'Revised',accent:'#00c875'}),receipt);
 assert.equal(api.calls[0].options.retryUnauthorized,false);
 await assert.rejects(signedGroupAppearance(mock({...receipt,title:'Other'}),board,group,{title:'Revised',accent:'#00c875'}));
});
test('column metadata validates scope, does not expose protected columns, and safely escapes markup',async()=>{
 const detail={board:{id:board,updated_at:revision},columns:[{id:groupId},{id:other,system_key:'system'}]};
 const descriptions=[{column_id:groupId,description:'<example>"'}];
 assert.deepEqual(await readColumnDescriptions(mock({board_id:board,descriptions}),detail),{[groupId]:'<example>"'});
 await assert.rejects(readColumnDescriptions(mock({board_id:board,descriptions:[{column_id:other,description:'private'}]}),detail));
 await assert.rejects(readColumnDescriptions(mock({board_id:other,descriptions}),detail));
 assert.match(renderColumnDescriptionIndicator('<example>"'),/&lt;example&gt;&quot;/);
 const api=mock({board_id:board,column_id:groupId,action:'save',description:'Updated',updated_at:revision});
 await columnDescriptionRequest(api,detail,groupId,'save','Updated');
 assert.equal(api.calls[0].options.retryUnauthorized,false);
});
