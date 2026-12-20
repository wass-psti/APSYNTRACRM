import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderColumnHeaderMenu} from '../presentation/column-header-menu.js';
import {renderColumnDescription,normalizeColumnDescription,columnDescriptionRequest} from '../presentation/column-description.js';
const detail={board:{id:'board',updated_at:'revision'}};
const receipt=(action,description='')=>({board_id:'board',column_id:'column',action,description,updated_at:'revision'});
test('description action is available only with explicit permission including pending and active Item IDs',()=>{
 for(const opts of [{type:'number',adoptItemId:true},{type:'item_id'},{type:'text'}]){
  assert.match(renderColumnHeaderMenu({...opts,canDescribe:true}),/data-mb109-action="description"[^>]*>.*?Add column description/);
  assert.doesNotMatch(renderColumnHeaderMenu(opts),/data-mb109-action="description"/);
 }
});
test('compact popup has labeled input, Cancel and initially disabled Save',()=>{
 const html=renderColumnDescription();assert.match(html,/placeholder="Briefly describe this column"/);assert.match(html,/data-desc-cancel>Cancel/);assert.match(html,/data-desc-save disabled>Save/);assert.doesNotMatch(html,/type="number"|Column type/);
});
test('description validation preserves text as text, trims surrounding whitespace and allows removal',()=>{
 assert.equal(normalizeColumnDescription('  <script>foo</script>  '),'<script>foo</script>');assert.equal(normalizeColumnDescription('  '),'');assert.throws(()=>normalizeColumnDescription('x'.repeat(501)),/500/);
});
test('read and save send only signed board and column metadata with CAS',async()=>{
 const calls=[];const api={rpc:async(name,args)=>{calls.push([name,args]);return receipt(args.p_action,args.p_description||'');}};
 await columnDescriptionRequest(api,detail,'column');await columnDescriptionRequest(api,detail,'column','save','  Details ');
 assert.deepEqual(calls,[['wm_board_column_description',{p_board_id:'board',p_column_id:'column',p_expected_updated_at:'revision',p_action:'read',p_description:null}],['wm_board_column_description',{p_board_id:'board',p_column_id:'column',p_expected_updated_at:'revision',p_action:'save',p_description:'Details'}]]);
});
test('missing database support and uncertain or mismatched receipts do not report success',async()=>{
 await assert.rejects(columnDescriptionRequest({rpc:async()=>{throw {code:'PGRST202'};}},detail,'column'),/not installed/);
 await assert.rejects(columnDescriptionRequest({rpc:async()=>{throw Error('network');}},detail,'column','save','x'),/outcome is uncertain/);
 await assert.rejects(columnDescriptionRequest({rpc:async()=>({...receipt('save','x'),column_id:'wrong'})},detail,'column','save','x'),/outcome is uncertain/);
});
test('migration keeps descriptions separate from values, locks board revision and checks ownership and permissions',()=>{
 const sql=readFileSync(new URL('../../../supabase/migration-candidates/20261202033600_cp_board_column_description_v1.sql',import.meta.url),'utf8');
 assert.match(sql,/ENABLE ROW LEVEL SECURITY/);assert.match(sql,/FROM PUBLIC,anon,authenticated/);assert.match(sql,/wm_board_is_protected/);assert.match(sql,/work_board_access\(p_board_id,'manage'\)/);assert.match(sql,/b.updated_at IS DISTINCT FROM p_expected_updated_at/);assert.match(sql,/id=p_column_id AND board_id=p_board_id FOR UPDATE/);assert.doesNotMatch(sql,/work_board_item_values|item_id_settings|UPDATE public.work_board_columns/);
 const app=readFileSync(new URL('../../app.js',import.meta.url),'utf8');assert.match(app,/action==='description'&&canDescribe/);assert.match(app,/await verifyInlineColumnBoard\(snapshot\)/);
});
