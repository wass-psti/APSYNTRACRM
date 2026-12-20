import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {validateSubitems} from '../board/presentation/subitems.js';
const root=new URL('../../',import.meta.url);
const manifest=JSON.parse(readFileSync(new URL('release/boards-r143e6/source-manifest.json',root),'utf8'));
test('board handoff files match reviewed source and only runtime candidates load',async()=>{
 for(const file of manifest.files){
  const url=new URL(file.path,root);
  assert.equal(createHash('sha256').update(readFileSync(url)).digest('hex'),file.runtimeSha256||file.sha256,file.path);
  if(file.path.startsWith('frontend/board/')&&file.path.endsWith('.js'))await import(url.href);
  if(file.path.endsWith('.sql'))assert.match(file.path,/^release\/boards-r143e6\/backend-source\//);
 }
});
const board='11111111-1111-4111-8111-111111111111',parent='22222222-2222-4222-8222-222222222222';
test('subitem response is bounded to exact signed parent and board',()=>{
 const valid={board_id:board,parent_id:parent,editable:false,items:[]};
 assert.equal(validateSubitems(valid,board,parent),valid);
 for(const invalid of [{...valid,board_id:parent},{...valid,parent_id:board},{...valid,editable:'true'},{...valid,items:[{}]}]){
  assert.throws(()=>validateSubitems(invalid,board,parent));
 }
});
