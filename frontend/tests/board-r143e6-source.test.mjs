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
 assert.deepEqual(validateSubitems(valid,board,parent),{...valid,columns:validateSubitems(valid,board,parent).columns});
 assert.deepEqual(validateSubitems(valid,board,parent).columns.map(c=>c.key),['owner','status','date'],'a server without subitem columns keeps the three fixed ones');
 for(const invalid of [{...valid,board_id:parent},{...valid,parent_id:board},{...valid,editable:'true'},{...valid,items:[{}]}]){
  assert.throws(()=>validateSubitems(invalid,board,parent));
 }
});

test('production ledger archive and last candidate bodies match the read-only catalog receipt',()=>{
 const folder=new URL('release/boards-r143e6/backend-source/verified-ledger/',root);
 const evidence=JSON.parse(readFileSync(new URL('catalog-receipt.json',folder),'utf8'));
 for(const entry of evidence.files){
  const bytes=readFileSync(new URL(entry.file,folder));
  assert.equal(createHash('sha256').update(bytes).digest('hex'),entry.sha256);
  assert.equal(createHash('md5').update(bytes).digest('hex'),entry.md5);
  assert.equal(Array.from(bytes.toString('utf8')).length,entry.characterCount);
 }
 const candidate=readFileSync(new URL('release/boards-r143e6/backend-source/release/r143d1/20261216010000_cp_wm_r143d1_group_recovery.candidate.sql',root),'utf8');
 const bodies=new Map();
 for(const match of candidate.matchAll(/CREATE(?: OR REPLACE)? FUNCTION\s+(public|private)\.(\w+)\s*\([^;]*?\)\s+RETURNS\s+.*?\bAS\s+(\$\w*\$)(.*?)\3/gis)){
  bodies.set(match[1]+'.'+match[2],createHash('md5').update(match[4].replace(/\s+/g,'')).digest('hex'));
 }
 for(const routine of evidence.routines)assert.equal(bodies.get(routine.qualifiedName),routine.normalizedBodyMd5,routine.qualifiedName);
 assert.equal(evidence.routines.length,13);
 assert.deepEqual(evidence.missingPublicRoutines,['wm_board_item_id_read','wm_board_item_id_configure']);
});
