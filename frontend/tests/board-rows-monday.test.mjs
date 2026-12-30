// CP-BOARD-ROWS-01: Monday-style selected-row bar, board archive/delete, item Trash.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderRowsBar,ROWS_BAR_ACTIONS} from '../board/presentation/selection-footer.js';
import {boardRowsAction,boardRowsMovePreview,boardLifecycle,boardRowsHistory,ROW_LIMIT} from '../board/services/board-rows.js';
import {renderGroupAddRow} from '../board/inline/inline-items.js';
import {renderBoardOptions} from '../board/presentation/board-options.js';
import {workbookXlsx} from '../board/presentation/activity-export.js';
import {boardGroupCountLabel} from '../board/presentation/group-counts.js';
import {boardTable} from '../board/presentation/presentation.js';
import {renderBoardExcel} from '../board/presentation/board-excel.js';

const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const BOARD='11111111-1111-4111-8111-111111111111',OTHER='22222222-2222-4222-8222-222222222222';
const ITEM='33333333-3333-4333-8333-333333333333',GROUP='44444444-4444-4444-8444-444444444444';
const api=reply=>{const calls=[];return {calls,rpc:async(name,args)=>{calls.push({name,args});return reply(name,args);}};};

test('the bar offers Duplicate, Export, Archive, Delete and Move to, and nothing else',()=>{
 assert.deepEqual(ROWS_BAR_ACTIONS.map(([action])=>action),['duplicate','export','archive','delete','move']);
 const html=renderRowsBar({count:2,term:'Board names',canEdit:true});
 for(const label of ['Duplicate','Export','Archive','Delete','Move to'])assert.match(html,new RegExp('>'+label+'</span>'));
 for(const excluded of ['Convert','Sidekick','Apps'])assert.doesNotMatch(html,new RegExp(excluded));
 assert.match(html,/data-rows-count>2</);
 assert.match(html,/Board names selected/);
 assert.match(html,/data-rows-action="clear" aria-label="Clear selection"/);
 assert.doesNotMatch(html,/ style=/);
});

test('viewers can export but not change the selected rows',()=>{
 const html=renderRowsBar({count:1,term:'Item',canEdit:false});
 assert.match(html,/data-rows-action="export"(?![^>]*disabled)/);
 for(const action of ['duplicate','archive','delete','move'])assert.match(html,new RegExp('data-rows-action="'+action+'"[^>]*disabled'));
});

test('row actions validate the selection and the signed receipt',async()=>{
 const ok=api((name,args)=>({boardId:args.p_board_id,action:args.p_action,changed:1,createdIds:args.p_action==='duplicate'?[OTHER]:[]}));
 await boardRowsAction(ok,BOARD,'trash',[ITEM]);
 assert.deepEqual(ok.calls[0],{name:'wm_board_rows_v1',args:{p_board_id:BOARD,p_action:'trash',p_item_ids:[ITEM],p_options:{}}});
 await boardRowsAction(ok,BOARD,'duplicate',[ITEM]);
 await boardRowsAction(ok,BOARD,'move_group',[ITEM],{groupId:GROUP});
 assert.deepEqual(ok.calls[2].args.p_options,{groupId:GROUP});
 await assert.rejects(boardRowsAction(ok,BOARD,'convert',[ITEM]),/Unsupported/);
 await assert.rejects(boardRowsAction(ok,BOARD,'trash',[]),/Select between/);
 await assert.rejects(boardRowsAction(ok,BOARD,'trash',[ITEM,ITEM]),/Select between/);
 await assert.rejects(boardRowsAction(ok,BOARD,'trash',Array.from({length:ROW_LIMIT+1},()=>ITEM)),/Select between/);
 await assert.rejects(boardRowsAction(ok,BOARD,'move_board',[ITEM],{destinationBoardId:BOARD,destinationGroupId:GROUP,expectedDroppedValues:0}),/another board/);
 const wrong=api(()=>({boardId:OTHER,action:'trash',changed:1,createdIds:[]}));
 await assert.rejects(boardRowsAction(wrong,BOARD,'trash',[ITEM]),/could not be verified/);
});

test('moving to another board sends the reviewed number of dropped values',async()=>{
 const preview=api(()=>({boardId:BOARD,destinationBoardId:OTHER,droppedValues:2,droppedColumns:['Location'],matchedColumns:['Notes'],blocked:null,itemsWithFiles:0}));
 const result=await boardRowsMovePreview(preview,BOARD,[ITEM],OTHER);
 assert.equal(result.droppedValues,2);
 const move=api((name,args)=>({boardId:args.p_board_id,action:args.p_action,changed:1,createdIds:[]}));
 await boardRowsAction(move,BOARD,'move_board',[ITEM],{destinationBoardId:OTHER,destinationGroupId:GROUP,expectedDroppedValues:2});
 assert.deepEqual(move.calls[0].args.p_options,{destinationBoardId:OTHER,destinationGroupId:GROUP,expectedDroppedValues:2});
});

test('board archive, delete and restore check the expected status',async()=>{
 const ok=api((name,args)=>({boardId:args.p_board_id,action:args.p_action,previousStatus:args.p_expected_status,
  status:{archive:'archived',trash:'trashed',restore:'active'}[args.p_action]}));
 await boardLifecycle(ok,{id:BOARD,status:'active'},'archive');
 await boardLifecycle(ok,{id:BOARD,status:'active'},'trash');
 await boardLifecycle(ok,{id:BOARD,status:'trashed'},'restore');
 assert.deepEqual(ok.calls.map(c=>[c.name,c.args.p_action,c.args.p_expected_status]),
  [['wm_board_lifecycle_v2','archive','active'],['wm_board_lifecycle_v2','trash','active'],['wm_board_lifecycle_v2','restore','trashed']]);
 await assert.rejects(boardLifecycle(ok,{id:BOARD,status:'active'},'purge'),/not available/);
});

test('item history rows are checked before the dialog shows them',async()=>{
 const row={id:ITEM,board_id:BOARD,workspace_id:OTHER,type:'Items',tab:'trash',title:'Test 4',board_name:'Lucky',
  occurred_at:'2026-12-30T07:00:00Z',updated_at:'2026-12-30T07:00:00Z',actor_name:'Lucky',can_restore:true,can_delete:true};
 const rows=await boardRowsHistory(api(()=>[row]),{boardId:BOARD,workspaceId:OTHER,tab:'trash'});
 assert.equal(rows[0].title,'Test 4');
 await assert.rejects(boardRowsHistory(api(()=>[{...row,board_id:OTHER}]),{boardId:BOARD,workspaceId:OTHER,tab:'trash'}),/Invalid item history/);
});

test('the add row follows the item column name, with the Shift + Enter hint',()=>{
 const html=renderGroupAddRow({groupId:GROUP,enabled:true,label:'Board name'});
 assert.match(html,/placeholder="\+ Add board name"/);
 assert.match(html,/Press <strong>Shift<\/strong> \+ <strong>Enter<\/strong> to add another Board Name/);
 assert.match(renderGroupAddRow({groupId:GROUP,enabled:true}),/placeholder="\+ Add item"/);
 assert.equal(renderGroupAddRow({groupId:GROUP,enabled:false,label:'Board name'}),'');
});

test('an empty ordinary group shows no "No items" row, and its count reads "No Items"',()=>{
 const columns=[{key:'record',title:'Item'}];
 assert.doesNotMatch(boardTable({columns,rows:[],empty:''}),/board-empty-row/);
 assert.match(boardTable({columns,rows:[],empty:'No items in this group yet'}),/No items in this group yet/);
 assert.equal(boardGroupCountLabel({count:0,persistedCount:0,label:'Item'}),'No Items');
 const app=read('../app.js');
 assert.match(app,/empty:teamDesign\?'':'No items in this group yet'/);
});

test('board options enable Archive board and Delete board for owners only',()=>{
 const owner=renderBoardOptions({catalog:true,canArchive:true});
 assert.match(owner,/data-action="board-archive-current"/);
 assert.match(owner,/data-action="board-delete-current"/);
 const editor=renderBoardOptions({catalog:true});
 assert.doesNotMatch(editor,/board-archive-current|board-delete-current/);
 assert.match(editor,/disabled title="Only board owners can archive or delete this board"[^>]*>.*Archive board/s);
});

test('Export to Excel for selected rows offers Updates and Subitems, without email',()=>{
 const html=renderBoardExcel({updates:true,subitems:true,showEmail:false,info:'Your export includes the 2 items you selected.'});
 assert.match(html,/name="updates"(?![^>]*disabled)/);
 assert.match(html,/name="subitems"(?![^>]*disabled)/);
 assert.doesNotMatch(html,/Email me a copy/);
 assert.match(html,/2 items you selected/);
 assert.match(renderBoardExcel(),/Email me a copy/);
 const bytes=workbookXlsx([['Lucky Board Test',[['Group','Item'],['Main group','Test 1']]],['Updates',[['Item','Author']]],['Subitems',[['Item','Subitem']]]]);
 const text=new TextDecoder().decode(bytes);
 assert.match(text,/<sheet name="Lucky Board Test" sheetId="1"/);
 assert.match(text,/<sheet name="Updates" sheetId="2"/);
 assert.match(text,/xl\/worksheets\/sheet3\.xml/);
});

test('the app wires the bar, board archive/delete and item Trash through signed RPCs',()=>{
 const app=read('../app.js'),data=read('../data.js');
 for(const name of ['wm_board_rows_v1','wm_board_lifecycle_v2'])assert.match(data,new RegExp("'"+name+"'"));
 for(const name of ['wm_board_rows_move_preview_v1','wm_board_rows_export_v1','wm_board_rows_history_v1','wm_board_trash_item_view_v1'])
  assert.match(data,new RegExp("'"+name+"'"));
 assert.match(app,/case 'board-archive-current':\{await changeCurrentBoardLifecycle\('archive'\)/);
 assert.match(app,/case 'board-delete-current':\{await changeCurrentBoardLifecycle\('trash'\)/);
 assert.match(app,/We'll keep it in your trash for 30 days, and then permanently delete it\./);
 assert.match(app,/showUndoToast\('We successfully deleted '\+rowsCountText/);
 assert.match(app,/showUndoToast\('We successfully archived '\+rowsCountText/);
 assert.match(app,/function syncBoardRowsBar\(\)/);
 assert.match(app,/reloadBoardAfterColumnWrite\(snapshot\.boardId\)/);
});

test('the migration keeps trashed items out of reads and limits who may act',()=>{
 const sql=read('../../supabase/migrations/20261230160000_cp_board_rows_01_monday_actions.sql');
 assert.match(sql,/CREATE TABLE IF NOT EXISTS private\.wm_board_item_trash_v1/);
 assert.equal((sql.match(/NOT EXISTS \(SELECT 1 FROM private\.wm_board_item_trash_v1 t WHERE t\.item_id = i\.id\)/g)||[]).length,2);
 assert.match(sql,/work_board_access\(p_board_id,'manage'\) IS DISTINCT FROM TRUE/);
 assert.match(sql,/private\.wm_r142_ordinary_board_v1\(p_board_id,'edit'\)/);
 assert.match(sql,/expectedDroppedValues/);
 assert.match(sql,/interval '30 days'/);
 assert.match(sql,/cron\.schedule\('apsyntra-board-trash-purge'/);
 for(const fn of ['wm_board_lifecycle_v2(uuid,text,text)','wm_board_rows_v1(uuid,text,uuid[],jsonb)','wm_board_rows_move_preview_v1(uuid,uuid[],uuid)',
  'wm_board_rows_export_v1(uuid,uuid[],boolean,boolean)','wm_board_rows_history_v1(uuid,text,timestamptz,timestamptz)','wm_board_trash_item_view_v1(uuid)']){
  assert.ok(sql.includes('REVOKE ALL ON FUNCTION public.'+fn+' FROM PUBLIC, anon, authenticated;'),fn);
  assert.ok(sql.includes('GRANT EXECUTE ON FUNCTION public.'+fn+' TO authenticated;'),fn);
 }
 assert.doesNotMatch(sql,/TO anon/);
});
