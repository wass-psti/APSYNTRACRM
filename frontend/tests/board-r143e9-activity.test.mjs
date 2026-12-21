import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeBoardActivity,filterBoardActivity,renderBoardActivityResults,activityRelativeTime} from '../board/presentation/activity-ui-enhanced.js';
import {boardActivityXlsx} from '../board/presentation/activity-export.js';
const rows=normalizeBoardActivity([{id:1,event_type:'group.created',entity_type:'group',entity_id:'g1',actor_id:'a',actor_name:'Alex',created_at:'2026-11-27T08:00:00Z',payload:{title:'Monday'},message:'Group added'},{id:2,event_type:'item.update_added',entity_type:'item',actor_id:'b',actor_name:'Blair',created_at:'2026-11-26T08:00:00Z',payload:{group_id:'g1',column_name:'Start',title:'Item'},message:'Update posted'},{id:3,event_type:'item.updated',created_at:'2025-01-01T08:00:00Z',message:'=1+1'}]);
test('filters use signed metadata, recorded updates and calendar dates',()=>{assert.equal(filterBoardActivity(rows,{group:'g1'}).length,2);assert.equal(filterBoardActivity(rows,{column:'Start'}).length,1);assert.equal(filterBoardActivity(rows,{tab:'updates'}).length,1);assert.equal(filterBoardActivity(rows,{time:'earlier',now:new Date('2026-11-27T12:00:00Z')}).length,1);assert.equal(activityRelativeTime('2026-11-27T08:00:00Z',Date.parse('2026-11-27T08:31:00Z')),'31m');});
test('reference exclusions, tooltips, group and column choices',()=>{const {html}=renderBoardActivityResults(rows);assert.doesNotMatch(html,/AI Powered|Efficiency|Automation activity|Other activities/);assert.match(html,/data-mb-activity-tip/);assert.match(html,/Monday/);assert.match(html,/Start/);assert.match(html,/Export to Excel/);assert.match(html,/data-mb-activity-tab="last-viewed" aria-pressed="false"/);});
test('Excel output is a ZIP workbook and uses inline strings rather than formulas',()=>{const bytes=boardActivityXlsx(rows);const text=new TextDecoder().decode(bytes);assert.equal(new DataView(bytes.buffer).getUint32(0,true),0x04034b50);assert.match(text,/xl\/worksheets\/sheet1.xml/);assert.match(text,/t="inlineStr"/);assert.match(text,/=1\+1/);assert.doesNotMatch(text,/<f>/);});

test('activity search opts out of the global search enhancer while preserving the original input ID',()=>{
 const {html}=renderBoardActivityResults(rows);
 assert.match(html,/<label data-aps-search-native class="mb-activity-search [^"]*"><svg[^>]*>/);
 assert.equal((html.match(/id="board-activity-search"/g)||[]).length,1);
 assert.match(html,/placeholder="Search"/);
 const expanded=renderBoardActivityResults(rows,{searchOpen:true,search:'Update'}).html;
 assert.match(expanded,/mb-activity-search is-expanded/);
 assert.match(expanded,/placeholder="Search this board"/);
 assert.match(expanded,/value="Update"/);
});


test('group filter lists actual current board groups including empty ones, with recorded event counts',()=>{
 const groupNames=new Map([['g0','Main group'],['g1','Biometrics Time Log']]);
 const {html}=renderBoardActivityResults(rows,{groupNames});
 assert.match(html,/data-mb-activity-filter="group" data-value="g0"[^>]*><span>Main group<\/span><small>0<\/small>/);
 assert.match(html,/data-mb-activity-filter="group" data-value="g1"[^>]*><span>Biometrics Time Log<\/span><small>2<\/small>/);
 assert.doesNotMatch(html,/data-mb-activity-filter="group"[^>]*data-mb-activity-tip="Monday"/);
 assert.equal(renderBoardActivityResults(rows,{groupNames,group:'g0'}).total,0);
 assert.equal(renderBoardActivityResults(rows,{groupNames,group:'g1'}).total,2);
 const empty=renderBoardActivityResults([],{groupNames}).html;
 assert.match(empty,/Main group/);assert.match(empty,/Biometrics Time Log/);
 assert.doesNotMatch(renderBoardActivityResults(rows,{groupNames:new Map()}).html,/data-mb-activity-filter="group"/);
});


test('person picker uses only recorded actor avatars and a separate circled help control',()=>{
 const {html}=renderBoardActivityResults(rows,{actor:'a',openMenu:'person'});
 const panel=html.split('class="mb-activity-pop mb-activity-people"')[1].split('</details>')[0];
 assert.match(panel,/class="mb-activity-person-help" data-mb-activity-tip="See activities recorded by a specific person on this board"/);
 assert.doesNotMatch(panel,/All people/);
 assert.equal((panel.match(/data-mb-activity-filter="actor"/g)||[]).length,2);
 assert.match(panel,/data-value="a" aria-pressed="true"/);
 assert.match(renderBoardActivityResults([]).html,/No recorded people/);
});
test('activity avatar and adjacent text retain independent tooltip targets',()=>{
 const {html}=renderBoardActivityResults(rows);
 assert.match(html,/class="mb-activity-subject"><span class="mb-activity-avatar-tip" data-mb-activity-tip="Alex"/);
 assert.match(html,/data-mb-activity-tip="Monday" data-tip-clipped/);
 assert.doesNotMatch(html,/class="mb-activity-subject" data-mb-activity-tip/);
});


test('Last viewed has its own columns and explicitly unavailable data, not actor activity timestamps',()=>{
 const result=renderBoardActivityResults(rows,{tab:'last-viewed'});
 assert.match(result.html,/data-mb-activity-tab="last-viewed" aria-pressed="true"/);
 assert.match(result.html,/mb-viewed-columns/);assert.match(result.html,/Viewing history is not available yet/);
 assert.doesNotMatch(result.html,/Alex|Blair|mb-activity-toolbar|mb-activity-row/);assert.equal(result.total,0);
});
test('Updates is independent of activity filters and displays only real update audit events',()=>{
 const result=renderBoardActivityResults(rows,{tab:'updates',search:'no match',actor:'a'});
 assert.equal(result.total,1);assert.match(result.html,/Update posted/);assert.match(result.html,/Blair/);assert.doesNotMatch(result.html,/Alex|mb-activity-toolbar|mb-activity-row/);
 const empty=renderBoardActivityResults(rows.filter(r=>r.eventType!=='item.update_added'),{tab:'updates'});
 assert.match(empty.html,/No updates found/);assert.match(empty.html,/No update events in the retrieved activity records/);assert.equal(empty.total,0);
});

test('activity export dispatches through the signed mainline route',()=>{const {html}=renderBoardActivityResults(rows);assert.match(html,/data-board-history-action="export-activity"/);assert.doesNotMatch(html,/data-mb-activity-export/);});

import {cellColumn,editableCellButton,parseCellForm,renderInlineCellEditor,groupColumnSummaries} from '../board/inline/inline-items.js';
test('generated Item ID stays a physical number column but cannot be edited or totalled',()=>{
 const id='11111111-1111-4111-8111-111111111111';
 const item={id:'22222222-2222-4222-8222-222222222222'};
 const col={id,data_type:'number',system_key:null,visible:true,config:{item_id_v1:true}};
 const detail={columns:[col],items:[item],values:[]};
 const key='col:'+id;
 assert.equal(cellColumn(detail,key).data_type,'number');
 assert.equal(editableCellButton({key,item,detail,writable:true,cellContent:'ID-1'}),'ID-1');
 assert.equal(renderInlineCellEditor({item,key,detail}),'');
 assert.throws(()=>parseCellForm(col,new FormData()),/read-only/);
 assert.equal(groupColumnSummaries({items:[item],columns:[{key}],detail})[key],'');
});
