import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {syncTeamBoardTheme} from '../board/presentation/team-board-theme.js';
import {boardTable} from '../board/presentation/presentation.js';

test('ordinary board theme is inserted once and removed on route exit', () => {
 let link = null;
 const doc = {
  head: {
   querySelector: () => link,
   append: element => { link = element; }
  },
  createElement: tag => ({tag, dataset:{}, remove: () => { link = null; }})
 };
 syncTeamBoardTheme(false, doc);
 assert.equal(link, null);
 syncTeamBoardTheme(true, doc);
 const first = link;
 assert.equal(first.rel, 'stylesheet');
 assert.match(first.href, /monday-board\.css\?v=team-boards-r143e4a-pointer$/);
 syncTeamBoardTheme(true, doc);
 assert.equal(link, first);
 syncTeamBoardTheme(false, doc);
 assert.equal(link, null);
});

test('the team table skin adds visual hooks without changing row identity', () => {
 const input = {
  groupId:'synthetic-group', virtualize:false,
  columns:[{key:'record',title:'Record'}],
  rows:[{itemId:'sample-id',cells:{record:'Sample record'}}],
  selection:{enabled:true,selected:new Set()}
 };
 const regular=boardTable(input), team=boardTable({...input,teamDesign:true});
 assert.doesNotMatch(regular,/mb-board-grid|data-mb-tone|data-mb-selection/);
 assert.match(team,/mb-board-grid/);
 assert.match(team,/data-mb-tone="[0-5]"/);
 assert.match(team,/data-mb-selection="true"/);
 for (const markup of [regular,team]){
  assert.match(markup,/data-bulk-row="sample-id"/);
  assert.match(markup,/data-board-select-item="sample-id"/);
  assert.match(markup,/Sample record/);
 }
});

test('native and protected boards do not activate the team skin',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 assert.match(app,/state\.view==='board'&&usesTeamBoardDesign\(designBoard,state\.tab\)/);
 assert.match(app,/tab==='items'&&board&&!isProtectedBoard\(board\)&&\s*!isStandaloneApplicationBoard\(board\)&&!moduleByBoardName\(board\.name\)/);
 assert.match(app,/syncTeamBoardTheme\(useTeamBoard\)/);
});

test('team board information uses the existing board snapshot and escapes text', async () => {
 const {renderTeamBoardHeader}=await import('../board/presentation/team-board-header.js');
 const html=renderTeamBoardHeader({name:'Board <tag>', description:'Description & context'});
 assert.match(html,/Board &lt;tag&gt;/);
 assert.match(html,/Description &amp; context/);
 assert.match(html,/popovertarget="team-board-info"/);
 assert.match(html,/popover="auto"/);
 assert.doesNotMatch(html,/<tag>|data-action=|<form/);
});


test('team toolbar presents Lucide icons and keeps the existing board handlers', async () => {
 const {teamBoardToolbarLabel,teamBoardNewItemLabel,teamBoardRowDetailIcon} =
  await import('../board/presentation/team-board-controls.js');
 for (const [kind,label] of [['person','Person'],['filter','Filter'],['sort','Sort'],['group','Group by']]){
  assert.match(teamBoardToolbarLabel(kind),new RegExp('<span>'+label+'</span>'));
  assert.match(teamBoardToolbarLabel(kind),/aria-hidden="true"/);
 }
 assert.match(teamBoardNewItemLabel(),/New item/);
 assert.match(teamBoardRowDetailIcon(),/<svg/);
 assert.equal(teamBoardToolbarLabel('toString'),'');
});
