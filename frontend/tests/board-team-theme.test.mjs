import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {syncTeamBoardTheme,syncEssentialColumnsTheme,prepareTeamBoardTheme} from '../board/presentation/team-board-theme.js';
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
 assert.match(first.href, /monday-board\.css\?v=team-boards-r143e7-cp-board-inline-mobile-pins-cp-board-autosave-01a-cp-board-toolbar-parity-02b-cp-board-updates-10c-cp-board-fullcell-01-cp-board-updates-10d-pdf-cp-board-column-menu-discussion-parity-09-polish-03-perf-01$/);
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
 assert.match(teamBoardNewItemLabel(),/New board name/);
 assert.match(teamBoardRowDetailIcon(),/<svg/);
 assert.equal(teamBoardToolbarLabel('toString'),'');
});

test('R143E5 status colors mirror the local palette without mutating IDs or exposing markup', async()=>{
 const {renderTeamBoardStatus,statusPaint}=await import('../board/presentation/team-board-colors.js');
 const config={labels:[
  {id:'done',name:'Done',color:'#00c875'},
  {id:'blocked',name:'Stuck',color:'#e2445c'},
  {id:'in_progress',name:'Working on it',color:'#fdab3d'},
  {id:'mb107_default',name:'Default label',color:'#c4c4c4'},
  {id:'invalid',name:'<img src=x>',color:'" onmouseover="bad'}
 ]};
 const copy=JSON.stringify(config);
 for(const [id,hex,name] of [['done','#00c875','Done'],['blocked','#e2445c','Stuck'],['in_progress','#fdab3d','Working on it']]){
  const markup=renderTeamBoardStatus(id,config);
  assert.ok(markup.includes('data-mb107-paint="'+hex+'"'));
  assert.ok(markup.endsWith('>'+name+'</span>'));
 }
 for(const raw of [null,'','mb107_default']){
  assert.match(renderTeamBoardStatus(raw,config),/data-mb107-paint="#c4c4c4" aria-label="Empty status"><\/span>$/);
 }
 assert.doesNotMatch(renderTeamBoardStatus('invalid',config),/<img|onmouseover/);
 assert.equal(statusPaint('#22C55E'),'#00c875');
 // CP-BOARD-STATUS-GRAY-19: a column's default label is a real status, also after an import.
 const imported={labels:[{id:'import_1',name:'Alex P. Señagan',color:'#7f8a9a'}],default_label_id:'import_1'};
 assert.match(renderTeamBoardStatus('import_1',imported),/data-mb107-paint="#808080">Alex P\. Señagan<\/span>$/);
 assert.match(renderTeamBoardStatus(null,imported),/data-mb107-paint="#c4c4c4" aria-label="Empty status"><\/span>$/);
 assert.equal(JSON.stringify(config),copy);
});

test('R143E5 group accents are stable and restricted to safe attributes',async()=>{
 const {groupColorAttribute,teamGroupTone}=await import('../board/presentation/presentation.js');
 assert.equal(groupColorAttribute('#5B7CFA'),' data-mb125-color="#5b7cfa"');
 assert.equal(groupColorAttribute('red" onclick="bad'),'');
 const columns=[{key:'record',title:'Item'}];
 assert.match(boardTable({columns,teamDesign:true,groupAccent:'#dc7a34',groupId:'fixture'}),/data-mb125-color="#dc7a34"/);
 assert.doesNotMatch(boardTable({columns,teamDesign:false,groupAccent:'#dc7a34'}),/data-mb125-color/);
 assert.equal(teamGroupTone('fixture'),teamGroupTone('fixture'));
});

test('R143E5 creation and header quick actions use existing signed entry points',async()=>{
 const {teamBoardNewItemControl}=await import('../board/presentation/team-board-controls.js');
 const {renderTeamBoardQuickActions}=await import('../board/presentation/team-board-header.js');
 for(const action of ['new-item','new-group','board-import'])assert.ok(teamBoardNewItemControl().includes('data-action="'+action+'"'));
 assert.doesNotMatch(teamBoardNewItemControl({disabled:true}),/new-group|board-import/);
 assert.match(teamBoardNewItemControl({disabled:true}),/data-action="new-item" disabled/);
 const header=renderTeamBoardQuickActions('<User>','CO');
 assert.match(header,/data-action="board-activity"/);
 assert.match(header,/data-aps-board-local="discussion"[^>]*aria-label="Add to board discussion"/);
 assert.doesNotMatch(header,/data-aps-board-local="discussion"[^>]*disabled/);
 assert.ok(header.indexOf('data-aps-board-local="discussion"')<header.indexOf('data-action="board-activity"'));
 assert.doesNotMatch(header,/<User>/);
});

test('narrow ordinary board scrollers temporarily release pins without changing widths or preferences',async()=>{
 const {pinFit}=await import('../board/presentation/toolbar-pin-columns.js');
 const widths=[290,185,180],original=[...widths];
 assert.deepEqual(pinFit(widths,366),{scrollAll:true,offsets:[null,null,null]});
 assert.deepEqual(pinFit(widths,640),{scrollAll:false,offsets:[0,290,null]});
 assert.deepEqual(pinFit(widths,1100),{scrollAll:false,offsets:[0,290,475]});
 assert.deepEqual(widths,original);
 assert.deepEqual(pinFit([290],296),{scrollAll:true,offsets:[null]});
 assert.deepEqual(pinFit([160],296),{scrollAll:false,offsets:[0]});
});

function themeDocument(){
 const links=[];
 const doc={head:{
  querySelector(selector){
   if(selector==='link[data-aps-board-team-theme]')return links.find(l=>l.dataset.apsBoardTeamTheme)||null;
   const key=selector.match(/data-aps-board-essentials="([^"]+)"/)?.[1];
   return links.find(l=>l.dataset.apsBoardEssentials===key&&key)||null;
  },
  append(link){links.push(link);}
 },createElement(){
  const link=new EventTarget();link.dataset={};link.sheet=null;
  link.remove=()=>{const i=links.indexOf(link);if(i>=0)links.splice(i,1);};
  return link;
 }};
 return {doc,links};
}
test('Board theme readiness waits for the four existing styles in cascade order',async()=>{
 const {doc,links}=themeDocument();
 let settled=false;
 const ready=prepareTeamBoardTheme(doc,1000).then(result=>{settled=true;return result;});
 const duplicate=prepareTeamBoardTheme(doc,1000);
 assert.equal(links.length,4);
 assert.deepEqual(links.map(l=>l.href.split('/').pop().split('?')[0]),['monday-board.css','essential-columns.css','essential-monday.css','board-views.css']);
 for(const link of links.slice(0,3)){link.sheet={};link.dispatchEvent(new Event('load'));}
 await Promise.resolve();assert.equal(settled,false);
 links[3].sheet={};links[3].dispatchEvent(new Event('load'));
 assert.equal(await ready,true);assert.equal(await duplicate,true);
 assert.equal(await prepareTeamBoardTheme(doc,1000),true);
 syncTeamBoardTheme(false,doc);syncEssentialColumnsTheme(false,doc);
 assert.equal(links.length,0);
});
test('Board theme readiness fails open at a finite deadline and allows normal retry',async()=>{
 const {doc,links}=themeDocument();
 const ready=prepareTeamBoardTheme(doc,1000);
 links[1].dispatchEvent(new Event('error'));
 assert.equal(await ready,false);assert.equal(links.length,3);
 syncEssentialColumnsTheme(true,doc);assert.equal(links.length,4);
 assert.equal(await prepareTeamBoardTheme(doc,5),false);
 syncTeamBoardTheme(false,doc);syncEssentialColumnsTheme(false,doc);
 assert.equal(links.length,0);
});
