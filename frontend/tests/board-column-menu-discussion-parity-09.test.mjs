import test from 'node:test';
import assert from 'node:assert/strict';
import {isColumnAccessTarget,readColumnAccessIndicators,readColumnAccessPolicy,saveColumnAccessPolicy,duplicateColumn,COLUMN_ACCESS_TYPES} from '../board/columns/column-access.js';
import {renderColumnMenu} from '../board/presentation/column-menu-monday.js';
import {boardTable} from '../board/presentation/presentation.js';
import {renderTeamBoardQuickActions} from '../board/presentation/team-board-header.js';
import {readFileSync} from 'node:fs';
const board='00000000-0000-4000-8000-000000000001',id='00000000-0000-4000-8000-000000000002',copy='00000000-0000-4000-8000-000000000003',person='00000000-0000-4000-8000-000000000004';
const rev='2026-12-30T00:00:00Z',next='2026-12-30T00:00:01Z';
const raw={id,column_key:'custom:'+id,data_type:'text',config:{},required:false,system_key:null};
const detail={board:{id:board,updated_at:rev},columns:[raw],status_view_projection_version:1},column={id,type:'text',deletable:true};
const row={column_id:id,required:false,editing_restricted:true,view_restricted:false,editing_allowed:false,access_supported:true,duplicate_supported:false};
const policy={board_id:board,column_id:id,mode:'edit',updated_at:rev,supported:true,restricted:false,allowed_user_ids:null};
test('only independent supported custom types are eligible',()=>{
 for(const type of COLUMN_ACCESS_TYPES)assert.equal(isColumnAccessTarget({...raw,data_type:type}),true);
 for(const type of ['formula','item_id'])assert.equal(isColumnAccessTarget({...raw,data_type:type}),false);
 for(const patch of [{system_key:'title'},{required:true},{column_key:'status'},{config:{item_id_v1:true}},{virtual:true}])assert.equal(isColumnAccessTarget({...raw,...patch}),false);
});
test('signed capabilities are scoped to visible columns and exact revision',async()=>{
 const response={board_id:board,updated_at:rev,column_access_version:1,rows:[row]};
 const map=await readColumnAccessIndicators({rpc:async(name,args,opts)=>{assert.equal(name,'wm_board_column_access_indicators_v2');assert.deepEqual(args,{p_board_id:board});assert.equal(opts.freshRead,true);return response;}},detail);
 // Before the update is installed the older indicators still work.
 const names=[];const older=await readColumnAccessIndicators({rpc:async name=>{names.push(name);if(name.endsWith('_v2'))throw Object.assign(new Error('missing'),{code:'PGRST202',status:404});return response;}},detail);
 assert.deepEqual(names,['wm_board_column_access_indicators_v2','wm_board_column_access_indicators_v1']);assert.equal(older.size,1);
 assert.equal(map.columnAccessVersion,1);assert.deepEqual(map.get(id),Object.fromEntries(Object.entries(row).filter(([k])=>k!=='column_id')));
 for(const bad of [{...response,updated_at:next},{...response,rows:[{...row,column_id:copy}]},{...response,rows:[row,row]},{...response,rows:[{...row,editing_allowed:'false'}]}])await assert.rejects(readColumnAccessIndicators({rpc:async()=>bad},detail));
});
test('signed policy read, set, removal and CAS validation',async()=>{
 const read=await readColumnAccessPolicy({rpc:async(name,args)=>{assert.equal(name,'wm_board_column_access_read_v1');assert.equal(args.p_mode,'edit');assert.equal(args.p_expected_updated_at,rev);return policy;}},detail,column,'edit');
 assert.equal(read.restricted,false);
 const api={rpc:async(name,args)=>{assert.equal(name,'wm_board_column_access_set_v1');return {...policy,updated_at:next,restricted:args.p_allowed_user_ids!==null,allowed_user_ids:args.p_allowed_user_ids};}};
 for(const allowed of [[],[person],null])assert.deepEqual((await saveColumnAccessPolicy(api,detail,column,read,allowed,'edit')).allowed_user_ids,allowed);
 await assert.rejects(saveColumnAccessPolicy(api,detail,column,{...read,updated_at:next},[],'edit'));
 await assert.rejects(saveColumnAccessPolicy(api,detail,column,read,[person,person],'edit'));
});
test('duplicate receipt verifies mode, column, revision and whether values were copied',async()=>{
 const api={rpc:async(name,args)=>{assert.equal(name,'wm_board_column_duplicate_v1');return {board_id:board,source_column_id:id,column_id:copy,data_type:'text',name:'Text copy',with_values:args.p_with_values,value_rows:args.p_with_values?4:0,reference_rows:0,updated_at:next};}};
 assert.equal((await duplicateColumn(api,detail,column,true)).value_rows,4);
 assert.equal((await duplicateColumn(api,detail,column,false)).value_rows,0);
 await assert.rejects(duplicateColumn({rpc:async()=>({...await api.rpc('wm_board_column_duplicate_v1',{p_with_values:false}),value_rows:1})},detail,column,false),e=>e.schemaOutcomeUncertain===true);
});
test('all supported column menus retain both duplication modes and signed restriction actions',()=>{
 for(const type of COLUMN_ACCESS_TYPES){
  const base={key:'col:'+id,name:'Custom',type,can:{duplicate:true,sort:true,rename:true,hide:true,delete:true},settings:[['column-access-edit','Restrict column editing','lock'],['column-access-view','Restrict column view','eye-off']]};
  const enabled=renderColumnMenu(base);
  assert.match(enabled,/data-action="column-access-edit"/);
  assert.match(enabled,/data-action="column-access-view"/);
  for(const mode of ['column','values'])assert.match(enabled,new RegExp('data-mode="'+mode+'"><span>'));
  const blocked=renderColumnMenu({...base,duplicateBlocked:true,settings:base.settings.map(x=>[...x,true,'Signed backend required'])});
  for(const mode of ['column','values'])assert.match(blocked,new RegExp('data-mode="'+mode+'" disabled aria-disabled="true"'));
  assert.match(blocked,/data-action="column-access-edit"[^>]*disabled/);
  assert.match(blocked,/data-action="column-access-view"[^>]*disabled/);
  assert.match(enabled,/Sort ascending/);
 }
});
test('board header discussion button is before the activity avatar and opens Board Discussion',()=>{
 const html=renderTeamBoardQuickActions('User','U');
 assert.match(html,/data-aps-board-local="discussion"[^>]*aria-label="Add to board discussion"/);
 assert.doesNotMatch(html,/data-aps-board-local="discussion"[^>]*disabled/);
 assert.ok(html.indexOf('data-aps-board-local="discussion"')<html.indexOf('data-action="board-activity"'));
});
test('current sort markup and custom title/menu/resize are independently positioned',()=>{
 const html=boardTable({teamDesign:true,columns:[{key:'record',title:'Item'},{key:'col:'+id,title:'Text'}],rows:[],headerSort:{sortable:()=>true}});
 assert.match(html,/class="aps-board-column-title">Text/);
 assert.match(html,/class="mb148-sort"/);
 assert.match(html,/aria-label="Column options for Text"/);
 const css=readFileSync(new URL('../board/presentation/monday-board.css',import.meta.url),'utf8');
 assert.match(css,/\.mb148-sort\{position:absolute;z-index:8;top:-4px;left:50%;transform:translate\(-50%,-50%\)/);
 assert.match(css,/data-column-key\^="col:"\] > \.board-heading-label\{[^}]*padding:0 30px!important/);
 assert.match(css,/data-column-key\^="col:"\] > \.board-column-more\{right:7px!important;width:24px!important/);
 assert.match(css,/\.board-group-scroll:has\(\.mb148-sort\)\{padding-top:16px!important;margin-top:-16px!important/);
});

test('Status access popovers reuse established placement and preserve notification scope initialization',()=>{
 const source=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 assert.match(source,/placeUnderCell as placeStatusPolicyPicker/);
 assert.match(source,/placeStatusPolicyPicker\(node,anchor\)/);
 assert.match(source,/function render\(\)\{\s*refreshNotificationScope\(\);/);
 assert.doesNotMatch(source,/node\.style\./);
});
