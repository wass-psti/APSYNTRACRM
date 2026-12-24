import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeItemWorkspace,loadItemWorkspace,validWorkspaceFilePath} from '../board/collaboration/board-item-workspace.js';
const board='11111111-1111-4111-8111-111111111111',item='22222222-2222-4222-8222-222222222222';
const id='33333333-3333-4333-8333-333333333333',date='2026-12-23T00:00:00Z';
const file={id,storage_path:board+'/'+item+'/proof.txt',file_name:'proof.txt',size_bytes:4,mime_type:'text/plain',author_name:'Owner',author_email:'private@example.com',created_at:date};
const event={id:1,event_type:'item.change',message:'Updated item',actor_name:'Owner',actor_email:'private@example.com',created_at:date,payload:{private:'ignored'}};
test('Signed item workspace reads only requested item and projects files / audit presentation',async()=>{
 let calls=0;
 const raw={files:[file],activity:[event],updates:[{body:'Ignore this unpaginated history'}]};
 const result=await loadItemWorkspace({rpc:async(name,args,opts)=>{calls++;assert.equal(name,'wm_get_board_item_workspace');assert.deepEqual(args,{p_item_id:item});assert.equal(opts.freshRead,true);return raw;}},board,item);
 assert.equal(calls,1);assert.equal(result.files[0].fileName,'proof.txt');assert.equal(result.activity[0].message,'Updated item');
 assert.ok(!JSON.stringify(result).includes('private@example.com'));assert.ok(!JSON.stringify(result).includes('Ignore this'));assert.ok(!JSON.stringify(result).includes('payload'));
});
test('File scope, duplicates, path traversal and corrupted receipts fail closed',()=>{
 for(const path of [board+'/'+id+'/proof.txt',board+'/'+item+'/../proof.txt',board+'/'+item+'/..',board+'/'+item+'/x\\y',board+'/'+item+'//proof.txt'])assert.equal(validWorkspaceFilePath(path,board,item),false);
 assert.throws(()=>normalizeItemWorkspace({files:[file,file],activity:[]},board,item));
 assert.throws(()=>normalizeItemWorkspace({files:[{...file,storage_path:board+'/'+id+'/proof.txt'}],activity:[]},board,item));
 assert.throws(()=>normalizeItemWorkspace({files:[{...file,size_bytes:-1}],activity:[]},board,item));
 assert.throws(()=>normalizeItemWorkspace({files:[file],activity:[event,event]},board,item));
 assert.throws(()=>normalizeItemWorkspace({files:[file]},board,item));
});
test('Empty signed item has honest empty tabs',()=>assert.deepEqual(normalizeItemWorkspace({files:[],activity:[]},board,item),{files:[],activity:[]}));
