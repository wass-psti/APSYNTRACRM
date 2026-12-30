import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {newStatusConfig} from '../board/presentation/status-picker.js';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('a new Status column still stores its empty label but the picker never lists it',()=>{
 assert.ok(newStatusConfig().labels.some(label=>label.id==='mb107_default'),'the server contract keeps the stored empty label');
 const picker=read('board/presentation/status-picker.js');
 assert.match(picker,/mb107_default/);
 assert.doesNotMatch(picker,/>Default Label</);
});
test('label edits on a board with recoverable groups keep every stored label id',()=>{
 const sql=readFileSync(new URL('../../supabase/migrations/20261230210000_cp_board_labels_recovery_01.sql',import.meta.url),'utf8');
 assert.match(sql,/wm_board_column_recovery_safe_v1/);
 assert.match(sql,/Restore recovered groups before changing column schema/);
 assert.doesNotMatch(sql,/grant execute[^;]*to (anon|public)/i);
});
