import test from 'node:test';
import assert from 'node:assert/strict';
import {renderBoardOptions,installBoardOptions} from '../presentation/board-options.js';
test('reference menus and original guarded import action',()=>{
 const html=renderBoardOptions({canImport:true,canRename:true,canFavorite:true,canTerminology:true,items:true});
 for(const label of ['Board options','Activity log','Discussion','Notifications','Permissions','Settings','More actions','Archive board','Delete board','View archive / trash','Rename board','Add to favorites','Change board type','Default item values','Use card for item creation','Create items via email','Change item terminology','Archived history','Save as a template','Build a report from board','Export board to Excel','Import activities','Manage duplicates','Duplicate board','Full screen'])assert.ok(html.includes(label),label);
 assert.match(html,/id="mb-options-more"[^>]*>[\s\S]*?data-action="board-import"[^>]*>[\s\S]*?<span>Import activities<\/span>/);
 assert.equal((html.match(/data-action="board-import"/g)||[]).length,1);
 assert.doesNotMatch(html,/Import CSV\/XLSX/);
 for(const action of ['board-activity','board-members','board-structure','board-layout-reset','refresh-board','board-groups-collapse-all','board-groups-expand-all'])assert.ok(html.includes(`data-action="${action}"`),action);
});
test('no import action or board mutations are exposed without permission',()=>{
 const html=renderBoardOptions();assert.doesNotMatch(html,/data-action="board-import"|data-mb-option-local="rename"|data-mb-option-local="favorite"|data-mb-option-local="terminology"|data-action="board-card-trash"|data-action="board-groups-collapse-all"/);
 assert.match(html,/<button[^>]*disabled[^>]*>[\s\S]*?<span>Import activities<\/span>/);
});
test('engineering diagnostics remain gated',()=>{assert.doesNotMatch(renderBoardOptions(),/profile-rendering/);assert.match(renderBoardOptions({engineering:true}),/data-action="profile-rendering"/);});

test('removed options are absent and section separators remain',()=>{
 const html=renderBoardOptions({canImport:true,items:true});
 assert.doesNotMatch(html,/Power-Ups|AI suggestions|Give feedback|mb-options-power/);
 assert.equal((html.match(/role="separator"/g)||[]).length,5);
 assert.match(html,/mb-options-settings/);assert.match(html,/mb-options-more/);assert.match(html,/mb-options-archive/);
});


test('board options bell uses committed mute or custom preference, including on reopen',()=>{
 const pref={dataset:{mbNotificationPref:'receive_all'}};
 const handlers=new Map();
 let svg='';
 const button={dataset:{},querySelector:()=>({remove(){svg='';}}),insertAdjacentHTML:(_where,markup)=>{svg=markup;}};
 const panel={id:'mb-board-options-panel',querySelector:selector=>selector.includes('notifications')?button:null,matches:()=>false};
 const doc={getElementById:()=>panel,querySelector:selector=>selector==='[data-mb-open-notifications]'?pref:null,addEventListener:(name,fn)=>handlers.set(name,fn),defaultView:{addEventListener(){}}};
 installBoardOptions(doc);
 for(const [value,expected] of [['receive_all','bell'],['custom','bellOff'],['mute_all','bellOff'],['receive_all','bell'],['custom','bellOff'],[undefined,'bell']]){
  pref.dataset.mbNotificationPref=value;
  handlers.get('mb-board-notification-pref-changed')();
  assert.equal(button.dataset.mbNotificationIcon,expected);
  assert.equal(svg.includes('M2 22 22 2'),expected==='bellOff');
 }
 pref.dataset.mbNotificationPref='custom';
 handlers.get('toggle')({target:panel,newState:'open'});
 assert.equal(button.dataset.mbNotificationIcon,'bellOff');
});
