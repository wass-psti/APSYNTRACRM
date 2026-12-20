import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {formatItemId,readItemIdOrdinals,saveItemId} from '../board/columns/item-id.js';
const board='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',item='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',col='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
test('Item ID custom key uses authoritative ordinal, not row index',async()=>{
 const calls=[];
 const api={async rpc(name,args,options){calls.push({name,args,options});return [{item_id:item,column_id:col,ordinal:2}];}};
 const rows=await readItemIdOrdinals(api,board,[item],[col]);
 assert.equal(rows.get(item+'|'+col),2);
 assert.equal(formatItemId(42,{mode:'custom',prefix:'TST',zeros:2,copy:'id'},rows.get(item+'|'+col)),'TST-002');
 assert.equal(formatItemId(42,{mode:'custom',prefix:'TST',zeros:2,copy:'id'}),'');
 assert.equal(calls[0].options.freshRead,true);
 await assert.rejects(readItemIdOrdinals(api,board,[item],[]));
 await assert.rejects(readItemIdOrdinals({rpc:async()=>[{item_id:item,column_id:col,ordinal:2},{item_id:item,column_id:col,ordinal:2}]},board,[item],[col]));
});
test('Item ID configuration uses one revision-bound write with exact receipt and no unauthorized replay',async()=>{
 const revision='2026-12-20T12:00:00Z';
 const api={async rpc(name,args,options){assert.equal(name,'wm_board_item_id_configure');assert.equal(args.p_expected_updated_at,revision);assert.equal(options.retryUnauthorized,false);return {board_id:board,column_id:col,action:'adopt',updated_at:revision};}};
 assert.equal((await saveItemId(api,{board:{id:board,updated_at:revision}},{action:'adopt',columnId:col})).column_id,col);
});
test('qualified candidate separates trigger branches and filters hidden groups without adding production migration',()=>{
 const sql=readFileSync(new URL('../../release/boards-r143e6/backend-source/qualification/r143e7_item_id_candidate.sql',import.meta.url),'utf8');
 const fn=sql.slice(sql.indexOf('CREATE FUNCTION private.wm_item_id_guard_column'),sql.indexOf('CREATE TRIGGER wm_item_id_guard_column'));
 assert.match(fn,/IF TG_OP='DELETE' THEN[\s\S]*?RETURN OLD;\s*END IF;\s*IF NEW.config/);
 assert.match(sql,/private.wm_r142_ordinary_board_v1\(p_board_id,'manage'\)/);
 assert.match(sql,/private.wm_r142_ordinary_board_v1\(p_board_id,'view'\)/);
 assert.match(sql,/NOT private.wm_r143c_hidden_v1\(i.group_id\)/);
 assert.match(sql,/FROM PUBLIC,anon,authenticated/);
});
