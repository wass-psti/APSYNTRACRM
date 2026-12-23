import test from 'node:test';
import assert from 'node:assert/strict';
import {renderBoardOptions} from '../presentation/board-options.js';
import {readFileSync} from 'node:fs';

test('ordinary board options retain signed recovery, transfer and layout commands',()=>{
 const html=renderBoardOptions({catalog:true,items:true,canTrash:true,canImport:true,canExport:true});
 for(const action of ['team-board-archive','team-board-trash','board-activity','board-import','board-export-excel','board-members','board-structure','board-layout-reset','board-groups-expand-all','board-groups-collapse-all']){
  assert.ok(html.includes('data-action="'+action+'"'),action);
 }
 assert.doesNotMatch(html,/Group recovery|data-mb-option-local="(trash-history|archived-history)"/);
});
test('restricted menu only exposes allowed commands',()=>{
 const html=renderBoardOptions({catalog:true,items:true});
 assert.doesNotMatch(html,/data-action="(team-board-trash|board-import|board-export-excel|profile-rendering)"|data-mb-option-local="rename"/);
});
test('host pairs reference options with the notification and title controls on ordinary boards',()=>{
 const source=readFileSync(new URL('../../app.js',import.meta.url),'utf8');
 assert.match(source,/boardToolbarMore = teamDesign\?renderBoardOptions\(/);
 assert.match(source,/teamDesign\?renderBoardTitleInfo\(/);
 for(const action of ['team-board-archive','team-board-trash','board-export-excel'])assert.ok(source.includes("case '"+action+"':"));
});

test('Archive and Trash open the signed group history in place',()=>{
 const source=readFileSync(new URL('../../app.js',import.meta.url),'utf8');
 assert.match(source,/openBoardArchiveHistory\(document,\{tab,groupOnly:true,authorized:scope.current,loadRecords:load/);
 const cases=source.slice(source.indexOf("case 'team-board-archive'"),source.indexOf("case 'board-export-excel'"));
 assert.match(cases,/showTeamGroupRecovery\(name==='team-board-trash'\?'trash':'archive'\)/);
 assert.doesNotMatch(cases,/location.hash|showArchived|showTrash/);
});
