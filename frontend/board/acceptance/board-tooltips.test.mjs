/** Board tooltip coverage.
 * The board markup carries `data-aps-board-tip` on dozens of controls, but the
 * attribute is inert without the shared engine in collaboration/people.js.
 * These checks keep the engine installed and keep the anchors that the engine
 * has no other way to reach from silently losing their labels again.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderBoardCollapsedRollup} from '../presentation/group-rollups.js';
import {renderTeamBoardQuickActions} from '../presentation/team-board-header.js';

const read=name=>readFileSync(new URL(name,import.meta.url),'utf8');

test('the shared tooltip engine is exported and self-installs on import',()=>{
 const source=read('../collaboration/people.js');
 assert.match(source,/export function installBoardHeaderQuickActions/);
 assert.match(source,/\ninstallBoardHeaderQuickActions\(\);\s*$/);
 // Hover, keyboard focus and dismissal must all be wired, or the tooltip
 // becomes mouse-only and fails keyboard access.
 for(const event of ['pointerover','pointerout','focusin','focusout','scroll','keydown']){
  assert.ok(source.includes("addEventListener('"+event+"'"),event);
 }
 assert.match(source,/doc\.__apsBoardQuickActionsInstalled/,'install must stay idempotent');
});

test('touch pointers do not raise a tooltip over the control being tapped',()=>{
 assert.match(read('../collaboration/people.js'),/if\(e\.pointerType==='touch'\)return;/);
});

test('the activity quick action is labelled and the discussion control stays disabled',()=>{
 const html=renderTeamBoardQuickActions('Clive Owen N. Delima','CD');
 assert.ok(html.includes('data-aps-board-tip="View activity log"'));
 // board-team-theme.test.mjs guards this: the discussion surface is a local
 // preview and must not be advertised as a connected inbox. A disabled button
 // takes no pointer events, so it keeps its native title instead of a board
 // tooltip. Do not swap this for data-aps-board-tip without lifting that guard.
 assert.match(html,/disabled aria-label="Board discussion not connected"/);
 assert.doesNotMatch(html,/data-aps-board-local="discussion"/);
});

test('invite rows explain ownership and why removal is unavailable',()=>{
 const source=read('../collaboration/invite.js');
 assert.match(source,/is an owner of this board/);
 assert.match(source,/Board owners cannot be removed here/);
 assert.match(source,/Your own access cannot be removed here/);
 assert.ok(source.includes('data-aps-board-tip="Remove board access"'));
 // The blocked control stays focusable so the reason is reachable by keyboard.
 assert.match(source,/aps-invite-remove-placeholder" tabindex="0"/);
});

test('collapsed group rollups offer Expand group only on ordinary boards',()=>{
 const columns=[{key:'record',title:'Item'},{key:'status',title:'Status'}];
 const args={detail:{board:{}},items:[],columns,layout:{visible:['record','status']},
  complete:true,groupId:'g1',groupTitle:'Test Group 4',itemCount:4};
 assert.ok(renderBoardCollapsedRollup({...args,showColumnLabels:true})
  .includes('data-aps-board-tip="Expand group"'));
 assert.doesNotMatch(renderBoardCollapsedRollup({...args,showColumnLabels:false}),
  /data-aps-board-tip/,'application-managed boards keep their own presentation');
});

test('the add-column control is labelled and uses a drawn icon, not a glyph',()=>{
 const source=read('../presentation/presentation.js');
 assert.ok(source.includes('data-aps-board-tip="Add column"'));
 assert.match(source,/class="mb111-add-icon"/);
});

test('group headings and subitem toggles carry their board tooltips',()=>{
 const source=read('../../app.js');
 assert.match(source,/data-aps-board-tip="'\+\(collapsed\?'Expand group':'Collapse group'\)\+'"/);
 assert.ok(source.includes('data-aps-board-tip="Expand subitems"'));
});

test('the board info panel can open the signed creator profile',()=>{
 const source=read('../../app.js');
 assert.ok(read('../presentation/board-title-info.js').includes('data-action="board-creator-profile"'));
 assert.ok(source.includes("case 'board-creator-profile':"),'the panel action is handled');
 const handler=source.slice(source.indexOf("case 'board-creator-profile':"),
  source.indexOf("case 'board-share-preview':"));
 // Access is re-authorized against the live signed board before the dialog opens.
 assert.match(handler,/await db\.allowed\(boardId,'view'\)!==true/);
 assert.match(handler,/state\.board\.board\.created_by===creatorId/);
 assert.match(handler,/mb101Profile/,'a revoked viewer must lose the open dialog');
 assert.doesNotMatch(handler,/db\.(update|insert|delete|rpc)\(/,'the profile dialog is read-only');
});

test('people.js keeps a narrow static graph so restricted harnesses can serve it',()=>{
 // scripts/cp-tt-bootstrap-ot03-browser.mjs serves board/collaboration/people.js
 // from a fixed allowlist and 404s anything else, so a new static import there
 // stalls that TimeTracker browser acceptance run rather than failing loudly.
 const harness=readFileSync(new URL('../../../scripts/cp-tt-bootstrap-ot03-browser.mjs',import.meta.url),'utf8');
 const block=harness.slice(harness.indexOf('const allowedModules=new Set(['),harness.indexOf(']);'));
 const allowed=new Set([...block.matchAll(/'([^']+)'/g)].map(m=>m[1]));
 assert.ok(allowed.has('/frontend/board/collaboration/people.js'));
 const source=read('../collaboration/people.js');
 const statics=[...source.matchAll(/^import\s[^'"]*?from\s*['"]([^'"]+)['"]/gm)].map(m=>m[1]);
 for(const spec of statics){
  const served='/frontend/board/collaboration/'+spec;
  const resolved=new URL(spec,'file:///frontend/board/collaboration/').pathname;
  assert.ok(allowed.has(resolved),served+' must be on the harness allowlist or be a dynamic import');
 }
 // The discussion drawer is deliberately loaded on demand, not statically.
 assert.doesNotMatch(source,/^import[^\n]*board-discussion\.js/m);
 assert.match(source,/import\('\.\.\/presentation\/board-discussion\.js'\)/);
});
