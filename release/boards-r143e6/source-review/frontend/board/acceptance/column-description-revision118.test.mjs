import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readColumnDescriptions,renderColumnDescriptionIndicator} from '../presentation/column-description.js';
import {boardTable} from '../presentation/presentation.js';
const detail={board:{id:'b',updated_at:'r'},columns:[{id:'c'},{id:'hidden',visible:false},{id:'system',system_key:'title'},{id:'required',required:true}]};
const receipt=descriptions=>({board_id:'b',descriptions});
const rpc=descriptions=>({rpc:async()=>receipt(descriptions)});
test('signed metadata batch uses board revision and returns only matching column descriptions',async()=>{
 const api={rpc:async(name,args)=>{assert.equal(name,'wm_board_column_descriptions_read');assert.deepEqual(args,{p_board_id:'b',p_expected_updated_at:'r'});return receipt([{column_id:'c',description:'Timeline description'}]);}};
 assert.deepEqual(await readColumnDescriptions(api,detail),{c:'Timeline description'});
 assert.deepEqual(await readColumnDescriptions(rpc([]),detail),{});
 assert.deepEqual(await readColumnDescriptions({rpc:()=>{throw Error('no request expected');}},{...detail,columns:[]}),{});
});
test('batch read rejects cross-board, foreign, hidden, system, required, duplicate and malformed entries',async()=>{
 for(const id of ['foreign','hidden','system','required'])await assert.rejects(readColumnDescriptions(rpc([{column_id:id,description:'x'}]),detail));
 for(const description of ['',null,'x'.repeat(501)])await assert.rejects(readColumnDescriptions(rpc([{column_id:'c',description}]),detail));
 await assert.rejects(readColumnDescriptions({rpc:async()=>({board_id:'other',descriptions:[]})},detail));
 await assert.rejects(readColumnDescriptions(rpc([{column_id:'c',description:'a'},{column_id:'c',description:'b'}]),{...detail,columns:[{id:'c'},{id:'d'}]}));
});
test('icon only renders for nonblank descriptions, with safe escaped tooltip and accessible name',()=>{
 for(const v of [null,undefined,'','  ','x'.repeat(501)])assert.equal(renderColumnDescriptionIndicator(v),'');
 const html=renderColumnDescriptionIndicator('<img onerror="evil"> & details');
 assert.match(html,/class="mb118-column-info"/);assert.match(html,/data-aps-board-tip-side="top"/);
 assert.match(html,/data-aps-board-tip="&lt;img onerror=&quot;evil&quot;&gt; &amp; details"/);
 assert.doesNotMatch(html,/<img/);assert.match(html,/aria-label="Show column information:/);
});
test('table places the info button after the title; clear description and hidden columns suppress the indicator',()=>{
 const cols=[{key:'record',title:'Item'},{key:'col:c',title:'Timeline',description:'Delivery dates'},{key:'col:d',title:'Numbers'}];
 const args={columns:cols,rows:[],virtualize:false,minimal:true};
 const html=boardTable(args);assert.match(html,/class="mb118-heading-title">Timeline<\/span><button type="button" class="mb118-column-info"/);
 assert.equal((html.match(/class="mb118-column-info"/g)||[]).length,1);
 assert.match(html,/data-aps-board-tip="Delivery dates"/);
 assert.doesNotMatch(boardTable({...args,columns:cols.map(c=>({...c,description:''}))}),/mb118-column-info/);
 assert.doesNotMatch(boardTable({...args,layout:{hidden:['col:c']}}),/mb118-column-info/);
});
test('migration is read only and restricted to signed ordinary-board view access; manager write contract is untouched',()=>{
 const sql=readFileSync(new URL('../../../supabase/migration-candidates/20261202054500_cp_board_column_description_read_v1.sql',import.meta.url),'utf8');
 assert.match(sql,/work_board_access\(p_board_id,'view'\)/);assert.match(sql,/wm_board_config_session_active/);assert.match(sql,/b.updated_at IS DISTINCT FROM p_expected_updated_at/);assert.match(sql,/c.board_id=b.id AND c.visible IS DISTINCT FROM false/);assert.match(sql,/FROM PUBLIC,anon,authenticated/);assert.match(sql,/TO authenticated/);assert.doesNotMatch(sql,/\b(?:INSERT INTO|UPDATE public|DELETE FROM)\b/i);
});
test('application loads descriptions during initial and refresh snapshots and pagination; refresh invalidates after verified saving',()=>{
 const app=readFileSync(new URL('../../app.js',import.meta.url),'utf8');const data=readFileSync(new URL('../../data.js',import.meta.url),'utf8');
 assert.match(app,/return tab==='items'\?hydrateBoardColumnDescriptions\(detail,scope\):detail/);assert.match(app,/await readColumnDescriptions\(db,detail\)/);assert.match(app,/await hydrateBoardColumnDescriptions\(detail,snapshot\)/);assert.match(app,/await columnDescriptionRequest\(db,fresh,col.id,'save',text\);if\(authorized\(\)\)\{db.invalidateBoardCache/);assert.match(data,/'wm_board_column_descriptions_read'/);
});
