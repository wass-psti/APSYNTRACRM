import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
  validContentTree, parseContentTree, createContentTreeRefresh, buildContentView, materializeTree, moveNode, addFolder, renameFolder,
  recolorFolder, deleteFolder, sortTreeAlphabetically, moveTargets, ancestorsOf, readOpenFolders, writeOpenFolders,
  flattenTree, nodeKey
} from '../sidebar-content-tree.js';
import {renderContentSection} from '../sidebar-content-ui.js';

const WS = 'a0000000-0000-4000-8000-000000000001';
const F1 = 'f0000000-0000-4000-8000-000000000001';
const F2 = 'f0000000-0000-4000-8000-000000000002';
const F3 = 'f0000000-0000-4000-8000-000000000003';
const B1 = 'b0000000-0000-4000-8000-000000000001';
const B2 = 'b0000000-0000-4000-8000-000000000002';
const B3 = 'b0000000-0000-4000-8000-000000000003';
const tree = () => [
  {k: 'folder', id: F1, name: 'HR', color: '#E2445C', children: [
    {k: 'app', r: '#/time-tracker'},
    {k: 'board', id: B1},
    {k: 'folder', id: F2, name: 'Payroll', color: null, children: [{k: 'board', id: B2}]}
  ]},
  {k: 'app', r: '#/chatroom'}
];
const available = {
  apps: [{route: '#/time-tracker', label: 'TimeTracker'}, {route: '#/chatroom', label: 'Chatroom'}, {route: '#/fueltrack', label: 'FuelTrack+'}],
  boards: [{id: B1, name: 'Hiring'}, {id: B2, name: 'Payroll Calendar'}, {id: B3, name: 'IT Tickets'}]
};
const memory = () => {const m = new Map();return {getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v))};};

test('the tree validator matches the server rules', () => {
  assert.ok(validContentTree(tree()));
  assert.ok(validContentTree([]));
  assert.ok(!validContentTree([{k: 'app', r: '#/a'}, {k: 'app', r: '#/a'}]), 'duplicate entries');
  assert.ok(!validContentTree([{k: 'app', r: 'javascript:alert(1)'}]), 'unsafe route');
  assert.ok(!validContentTree([{k: 'app', r: '#/a', extra: 1}]), 'unknown keys');
  assert.ok(!validContentTree([{k: 'board', id: 'not-a-uuid'}]));
  assert.ok(!validContentTree([{k: 'folder', id: F1, name: '   ', color: null, children: []}]), 'blank folder name');
  assert.ok(!validContentTree([{k: 'folder', id: F1, name: 'A', color: 'red', children: []}]), 'colour format');
  let deep = [];
  for (let i = 6; i >= 1; i--) deep = [{k: 'folder', id: 'f0000000-0000-4000-8000-00000000000' + i, name: 'L' + i, color: null, children: deep}];
  assert.ok(!validContentTree(deep), 'six folder levels');
  assert.ok(validContentTree(deep[0].children), 'five folder levels');
});

test('the signed read is accepted only for this workspace and contract', () => {
  const ok = parseContentTree({contract: 'apsyntra-content-tree-v1', workspaceId: WS, tree: tree(), revision: 3, canEdit: true}, WS);
  assert.deepEqual({revision: ok.revision, canEdit: ok.canEdit}, {revision: 3, canEdit: true});
  assert.equal(parseContentTree({contract: 'apsyntra-content-tree-v1', workspaceId: 'other', tree: [], revision: 0}, WS), null);
  assert.equal(parseContentTree({contract: 'apsyntra-app-order-v1', workspaceId: WS, tree: [], revision: 0}, WS), null);
  assert.equal(parseContentTree({contract: 'apsyntra-content-tree-v1', workspaceId: WS, tree: [{k: 'x'}], revision: 0}, WS), null);
  assert.equal(parseContentTree({contract: 'apsyntra-content-tree-v1', workspaceId: WS, tree: [], revision: -1}, WS), null);
  assert.equal(parseContentTree({contract: 'apsyntra-content-tree-v1', workspaceId: WS, tree: [], revision: 0}, WS).canEdit, false);
});

test('each person sees only what they can open; unfiled items follow at the end', () => {
  const view = buildContentView(tree(), {apps: available.apps.slice(1), boards: [available.boards[0], available.boards[2]]});
  const labels = (nodes) => nodes.map((n) => n.kind === 'folder' ? n.name + '[' + labels(n.children) + ']' : n.item.label || n.item.name).join(',');
  // TimeTracker and Payroll Calendar are not available: Payroll (now empty) is hidden.
  assert.equal(labels(view), 'HR[Hiring],Chatroom,FuelTrack+,IT Tickets');
  const admin = buildContentView(tree(), {apps: [], boards: []}, {showEmptyFolders: true});
  assert.equal(labels(admin), 'HR[Payroll[]]', 'administrators still see empty folders');
});

test('materializing files every available item without dropping saved ones', () => {
  const next = materializeTree(tree(), available);
  assert.deepEqual(next.slice(2), [{k: 'app', r: '#/fueltrack'}, {k: 'board', id: B3}]);
  assert.equal(flattenTree(next).length, flattenTree(tree()).length + 2);
  const hidden = materializeTree([{k: 'app', r: '#/secret'}], {apps: [], boards: []});
  assert.deepEqual(hidden, [{k: 'app', r: '#/secret'}], 'items others can see are kept');
});

test('moving keeps order, refuses a folder inside itself and limits depth', () => {
  const up = moveNode(tree(), 'app:#/chatroom', {parentId: null, index: 0});
  assert.equal(nodeKey(up[0]), 'app:#/chatroom');
  const into = moveNode(tree(), 'app:#/chatroom', {parentId: F2});
  assert.deepEqual(into[0].children[2].children.map(nodeKey), ['board:' + B2, 'app:#/chatroom']);
  const down = moveNode(tree(), 'app:#/time-tracker', {parentId: F1, index: 2});
  assert.deepEqual(down[0].children.map(nodeKey), ['board:' + B1, 'app:#/time-tracker', 'folder:' + F2]);
  assert.equal(moveNode(tree(), 'folder:' + F1, {parentId: F2}), null, 'not into its own subfolder');
  assert.equal(moveNode(tree(), 'folder:' + F1, {parentId: F1}), null, 'not into itself');
  assert.equal(moveNode(tree(), 'app:#/missing', {parentId: null}), null);
  assert.equal(moveNode(tree(), 'app:#/chatroom', {parentId: F3}), null, 'unknown folder');
  let deep = [];
  for (let i = 5; i >= 1; i--) deep = [{k: 'folder', id: 'f0000000-0000-4000-8000-00000000000' + i, name: 'L' + i, color: null, children: deep}];
  deep.push({k: 'folder', id: F3, name: 'Extra', color: null, children: []});
  assert.equal(moveNode(deep, 'folder:' + F3, {parentId: 'f0000000-0000-4000-8000-000000000005'}), null, 'sixth level refused');
  assert.ok(validContentTree(tree()), 'moves never mutate the input');
});

test('folders can be added, renamed, recoloured and deleted without losing contents', () => {
  const added = addFolder(tree(), {parentId: F1, name: '  Recruiting  ', id: F3});
  assert.equal(added.tree[0].children.at(-1).name, 'Recruiting');
  assert.equal(addFolder(tree(), {name: 'x', id: 'bad'}), null);
  assert.equal(renameFolder(tree(), F2, 'Pay & Benefits')[0].children[2].name, 'Pay & Benefits');
  assert.equal(renameFolder(tree(), F2, ''), null);
  assert.equal(recolorFolder(tree(), F2, '#579BFC')[0].children[2].color, '#579BFC');
  assert.equal(recolorFolder(tree(), F2, 'url(x)'), null);
  const removed = deleteFolder(tree(), F2);
  assert.deepEqual(removed[0].children.map(nodeKey), ['app:#/time-tracker', 'board:' + B1, 'board:' + B2]);
  const removedTop = deleteFolder(tree(), F1);
  assert.deepEqual(removedTop.map(nodeKey), ['app:#/time-tracker', 'board:' + B1, 'folder:' + F2, 'app:#/chatroom']);
});

test('sorting, move targets and ancestors follow the visible names', () => {
  const labels = {'app:#/time-tracker': 'TimeTracker', 'app:#/chatroom': 'Chatroom', ['board:' + B1]: 'Hiring', ['board:' + B2]: 'Payroll Calendar'};
  const sorted = sortTreeAlphabetically(tree(), (node) => labels[nodeKey(node)]);
  assert.deepEqual(sorted.map(nodeKey), ['app:#/chatroom', 'folder:' + F1]);
  assert.deepEqual(sorted[1].children.map(nodeKey), ['board:' + B1, 'folder:' + F2, 'app:#/time-tracker']);
  assert.deepEqual(moveTargets(tree(), 'folder:' + F1).map((t) => t.id), [], 'a folder cannot move into itself or below');
  assert.deepEqual(moveTargets(tree(), 'app:#/chatroom').map((t) => t.name), ['HR', 'Payroll']);
  assert.deepEqual(ancestorsOf(tree(), 'board:' + B2), [F1, F2]);
});

test('open folders are remembered per person and workspace in this browser', () => {
  const storage = memory();
  writeOpenFolders('u:w', new Set([F1, 'junk']), storage);
  writeOpenFolders('u:other', new Set([F2]), storage);
  assert.deepEqual([...readOpenFolders('u:w', storage)], [F1]);
  assert.deepEqual([...readOpenFolders('u:other', storage)], [F2]);
  storage.setItem('aps.sidebar.contentFolders.v1', '{broken');
  assert.equal(readOpenFolders('u:w', storage).size, 0);
});

test('Content renders arranging controls only for administrators and escapes names', () => {
  const view = buildContentView([{k: 'folder', id: F1, name: '<img src=x>', color: '#E2445C', children: [{k: 'board', id: B1}]}],
    {apps: [], boards: [{id: B1, name: 'Hiring'}]});
  const renderApp = () => '<a class="nav-link" href="#/x">X</a>';
  const renderBoard = (id, item) => '<a class="nav-link" href="#/boards/' + id + '"><span class="nav-label">' + item.name + '</span></a>';
  const admin = renderContentSection({view, canEdit: true, canCreateBoard: true, renderApp, renderBoard, forceOpen: [F1]});
  assert.match(admin, /<h2 class="aps-content-title" id="aps-content-heading">Content<\/h2>/);
  assert.match(admin, /draggable="true"/);
  assert.match(admin, /data-content-action="add-menu"/);
  assert.match(admin, /aria-label="Options for Hiring"/);
  assert.match(admin, /data-content-tone="4"/);
  assert.match(admin, /aria-expanded="true" aria-controls="aps-content-folder-/);
  assert.doesNotMatch(admin, /<img src=x>/);
  assert.match(admin, /&lt;img src=x&gt;/);
  assert.doesNotMatch(admin, /\sstyle=/);
  const member = renderContentSection({view, canEdit: false, canCreateBoard: true, renderApp, renderBoard});
  assert.doesNotMatch(member, /draggable="true"|aria-label="Options for/);
  assert.match(member, /aria-label="Folder options for &lt;img src=x&gt;"/, 'members may start a board in a folder');
  assert.match(member, /aria-expanded="false"[^>]*>[\s\S]*?<ul class="aps-content-children"[^>]*hidden>/);
  const viewer = renderContentSection({view, canEdit: false, canCreateBoard: false, renderApp, renderBoard});
  assert.doesNotMatch(viewer, /data-content-action="(menu|add-menu)"/);
});

test('the migration keeps reads to members, writes to administrators and files only owned boards', () => {
  const sql = readFileSync('supabase/migrations/20261227100000_cp_shell_06_workspace_content_tree.sql', 'utf8');
  assert.match(sql, /ALTER TABLE private\.apsyntra_workspace_content_tree ENABLE ROW LEVEL SECURITY;/);
  assert.match(sql, /REVOKE ALL ON private\.apsyntra_workspace_content_tree FROM PUBLIC, anon, authenticated;/);
  assert.match(sql, /actor uuid := private\.apsyntra_app_order_member\(p_workspace_id\);/);
  assert.match(sql, /private\.ws01_signed_actor_session\(\) IS NULL OR public\.apsyntra_role_is_admin\(\) IS DISTINCT FROM TRUE/);
  assert.match(sql, /The sidebar was changed by someone else/);
  assert.match(sql, /m\.role = 'owner'/);
  assert.match(sql, /b\.archived_at IS NULL AND b\.trashed_at IS NULL/);
  for (const fn of ['apsyntra_content_tree_read\\(uuid\\)', 'apsyntra_content_tree_set\\(uuid, jsonb, bigint\\)', 'apsyntra_content_place_board\\(uuid, uuid, uuid\\)']) {
    assert.match(sql, new RegExp('REVOKE ALL ON FUNCTION public\\.' + fn + ' FROM PUBLIC, anon;'));
    assert.match(sql, new RegExp('GRANT EXECUTE ON FUNCTION public\\.' + fn + ' TO authenticated;'));
  }
  assert.match(sql, /REVOKE ALL ON FUNCTION private\.apsyntra_content_tree_valid\(jsonb\) FROM PUBLIC, anon, authenticated;/);
  assert.equal((sql.match(/SECURITY DEFINER SET search_path = ''/g) || []).length, 3);
});

test('the shell wires Content in place of Application, Boards and Recent boards', () => {
  const app = readFileSync('frontend/app.js', 'utf8');
  const sidebar = app.slice(app.indexOf('function sidebar(){'), app.indexOf('// One permission-checked application list'));
  assert.doesNotMatch(sidebar, /data-app-heading|sidebar-recent-heading|aria-label="Recent boards"/);
  assert.match(sidebar, /data-manage-workspace/);
  assert.match(sidebar, /showEmptyFolders:model\.canEdit===true/);
  assert.match(app, /db\.rpc\('apsyntra_content_tree_read',\{p_workspace_id:workspace\}\)/);
  assert.match(app, /db\.rpc\('apsyntra_content_tree_set',\s*\{p_workspace_id:workspace,p_tree:next,p_revision:previous\.revision\}\)/);
  assert.match(app, /db\.rpc\('apsyntra_content_place_board',\s*\{p_workspace_id:workspace,p_board_id:boardId,p_folder_id:folderId\}\)/);
  assert.match(app, /if\(folder\)await placeBoardInFolder\(id,folder\.id\);/);
  const shell = readFileSync('frontend/monday-inspired-ui.js', 'utf8');
  assert.doesNotMatch(shell, /mountBoardNavigationSections\(app\)/);
  const nav = readFileSync('frontend/shell-navigation.js', 'utf8');
  assert.match(nav, /filterContentTree\(sidebar, term, matchesQuery\)/);
  const ui = readFileSync('frontend/sidebar-content-ui.js', 'utf8');
  assert.match(ui, /showForegroundPopover\(element, trigger, \{/);
  assert.doesNotMatch(ui, /\.style\s*[.=]|fetch\(|\.rpc\(/);
  const manifest = readFileSync('scripts/priority5-style-manifest.mjs', 'utf8');
  assert.match(manifest, /"frontend\/sidebar-content-tree\.css"/);
});

function treeRefreshFixture(){
  let signed = {actor: 'owner', workspace: WS, token: 'token-owner'};
  let current = null;
  let time = 1000;
  let reads = 0;
  let applyCount = 0;
  let responder = async () => receipt(tree(), 12, true);
  let interaction = false;
  const reader = createContentTreeRefresh({
    scope: () => signed, model: () => current,
    apply: value => {current = value; applyCount++;},
    fetchTree: async () => {reads++; return responder();},
    canApply:()=>!interaction,
    now: () => time
  });
  return {reader, get current(){return current;}, get reads(){return reads;}, get applyCount(){return applyCount;},
    respond: fn => {responder = fn;}, setScope: (value,{retain=false}={}) => {signed = value;if(!retain)current = null;},
    interaction: value => {interaction=value;},
    setModel: value => {current = value;}, tick: n => {time += n;}};
}
const receipt = (nodes, revision, canEdit=false, workspaceId=WS) =>
  ({contract:'apsyntra-content-tree-v1', workspaceId, tree:nodes, revision, canEdit});

test('same-scope transient failures preserve persisted nested paths; a real denial clears the arrangement', async () => {
  const f = treeRefreshFixture();
  assert.equal(await f.reader.refresh(WS, {force:true}), true);
  assert.deepEqual(ancestorsOf(f.current.tree, 'board:'+B2), [F1,F2]);
  f.respond(async () => {throw Object.assign(Error('temporarily unavailable'), {status:503});});
  assert.equal(await f.reader.refresh(WS, {force:true}), false);
  assert.equal(f.applyCount,1);
  f.respond(async () => ({contract:'malformed',tree:[]}));
  assert.equal(await f.reader.refresh(WS, {force:true}), false);
  assert.deepEqual(ancestorsOf(f.current.tree, 'board:'+B2), [F1,F2]);
  f.respond(async () => {throw Object.assign(Error('membership revoked'), {status:403,code:'42501'});});
  assert.equal(await f.reader.refresh(WS, {force:true}), true);
  assert.deepEqual(f.current, {workspaceId:WS,tree:[],revision:0,canEdit:false,unavailable:true});
});

test('background refresh is bounded, coalesces overlapping reads, and leaves unchanged DOM projection untouched', async () => {
  const f = treeRefreshFixture();
  assert.equal(await f.reader.refresh(WS), true);
  for(let i=0;i<20;i++)assert.equal(await f.reader.refresh(WS),false);
  assert.equal(f.reads,1);
  f.tick(60000);
  let resolve;
  f.respond(() => new Promise(r=>resolve=r));
  const active=f.reader.refresh(WS);
  assert.equal(await f.reader.refresh(WS,{force:true}),false);
  resolve(receipt(tree(),13,true));
  assert.equal(await active,false,'revision-only update must not replace sidebar nodes');
  assert.equal(f.current.revision,13);
  f.tick(60000);
  f.respond(async()=>receipt(tree(),13,true));
  assert.equal(await f.reader.refresh(WS),false);
  assert.equal(f.reads,3);
  assert.equal(f.applyCount,2);
});

test('a pre-write response cannot overwrite the saved placement; actor/workspace changes discard late results', async () => {
  const f = treeRefreshFixture();
  await f.reader.refresh(WS,{force:true});
  let resolve;
  f.respond(()=>new Promise(r=>resolve=r));
  const stale=f.reader.refresh(WS,{force:true});
  const finish=f.reader.beginWrite();
  const newTree=moveNode(tree(),'board:'+B2,{parentId:F1});
  f.setModel(parseContentTree(receipt(newTree,13,true),WS));
  assert.equal(await f.reader.refresh(WS,{force:true}),false);
  finish();finish(); // release once even on conflict recovery
  resolve(receipt(tree(),12,true));
  assert.equal(await stale,false);
  assert.deepEqual(ancestorsOf(f.current.tree,'board:'+B2),[F1]);
  f.respond(()=>new Promise(r=>resolve=r));
  const staleActor=f.reader.refresh(WS,{force:true});
  f.setScope({actor:'viewer',workspace:WS,token:'token-viewer'});
  resolve(receipt(newTree,13,true));
  assert.equal(await staleActor,false);
  assert.equal(f.current,null);
  f.respond(async()=>receipt(newTree,13,false));
  assert.equal(await f.reader.refresh(WS),true);
  assert.equal(f.current.canEdit,false);
  f.respond(()=>new Promise(r=>resolve=r));
  const staleWorkspace=f.reader.refresh(WS,{force:true});
  f.setScope({actor:'viewer',workspace:'foreign',token:'token-viewer'});
  resolve(receipt(newTree,13,false));
  assert.equal(await staleWorkspace,false);
  assert.equal(f.current,null);
});

test('persisted arrangement is identical after reload and newly invited members resolve nested access only',async()=>{
  const f=treeRefreshFixture();
  await f.reader.refresh(WS,{force:true});
  const arranged=moveNode(tree(),'board:'+B1,{parentId:F2});
  f.respond(async()=>receipt(arranged,14,true));
  f.tick(60000);
  assert.equal(await f.reader.refresh(WS),true);
  // A member only sees the signed catalog subset, not all saved references.
  const before=buildContentView(f.current.tree,{apps:[],boards:[]});
  assert.deepEqual(before,[]);
  const invited={apps:[],boards:[{id:B1,name:'Hiring'}]};
  const view=buildContentView(f.current.tree,invited);
  assert.equal(view[0].id,F1);
  assert.equal(view[0].children[0].id,F2);
  assert.deepEqual(view[0].children[0].children.map(n=>n.id),[B1]);
  const member=renderContentSection({view,canEdit:false,openFolders:new Set([F1,F2]),
    renderApp:()=>'',renderBoard:id=>'<a href="#/boards/'+id+'">Hiring</a>'});
  assert.match(member,new RegExp('#/boards/'+B1));
  assert.doesNotMatch(member,new RegExp(B2+'|draggable="true"'));
  // Reload/authenticated re-read recreates the exact persisted path.
  f.setScope({actor:'viewer',workspace:WS,token:'member-token'});
  f.respond(async()=>receipt(arranged,14,false));
  assert.equal(await f.reader.refresh(WS),true);
  assert.deepEqual(buildContentView(f.current.tree,invited),view);
  assert.deepEqual(buildContentView(f.current.tree,{apps:[],boards:[]}),[]);
  // A legitimate reset must be accepted even though its revision is zero.
  f.respond(async()=>receipt([],0,false));
  f.tick(60000);
  assert.equal(await f.reader.refresh(WS),true);
  assert.equal(f.current.revision,0);
  assert.equal(buildContentView(f.current.tree,invited)[0].kind,'board');
});

test('same workspace account or token change never keeps stale edit authority on a failed read',async()=>{
 const f=treeRefreshFixture();
 await f.reader.refresh(WS,{force:true});
 assert.equal(f.current.canEdit,true);
 // Deliberately retain the model to prove the reader itself will not rely
 // merely on the workspace identifier when the signed actor changes.
 f.setScope({actor:'viewer',workspace:WS,token:'member-token'},{retain:true});
 f.respond(async()=>{throw Object.assign(Error('offline'),{status:503});});
 assert.equal(await f.reader.refresh(WS,{force:true}),true);
 assert.equal(f.current.canEdit,false);
 assert.deepEqual(f.current.tree,[]);
 f.respond(async()=>receipt(tree(),14,false));
 assert.equal(await f.reader.refresh(WS,{force:true}),true);
 f.setScope({actor:'viewer',workspace:WS,token:'renewed-token'},{retain:true});
 f.respond(async()=>{throw Object.assign(Error('offline'),{status:503});});
 assert.equal(await f.reader.refresh(WS,{force:true}),true);
 assert.deepEqual(f.current.tree,[]);
});

test('a sidebar interaction delays a changed read; an access denial is never deferred',async()=>{
 const f=treeRefreshFixture();
 await f.reader.refresh(WS,{force:true});
 let resolve;
 f.respond(()=>new Promise(r=>resolve=r));
 const pending=f.reader.refresh(WS,{force:true});
 f.interaction(true);
 resolve(receipt([],0,false));
 assert.equal(await pending,false);
 assert.equal(f.current.revision,12);
 f.interaction(false);
 f.respond(async()=>receipt([],0,false));
 assert.equal(await f.reader.refresh(WS),true);
 f.interaction(true);
 f.respond(async()=>{throw Object.assign(Error('revoked'),{status:403});});
 assert.equal(await f.reader.refresh(WS,{force:true}),true);
 assert.equal(f.current.unavailable,true);
});

test('committed spreadsheet placement supersedes an earlier tree request',async()=>{
 const f=treeRefreshFixture();
 await f.reader.refresh(WS,{force:true});
 let resolve;
 f.respond(()=>new Promise(r=>resolve=r));
 const preCommit=f.reader.refresh(WS,{force:true});
 const nextTree=moveNode(tree(),'board:'+B1,{parentId:F2});
 f.reader.invalidate();
 f.respond(async()=>receipt(nextTree,13,true));
 assert.equal(await f.reader.refresh(WS,{force:true}),true);
 resolve(receipt(tree(),12,true));
 assert.equal(await preCommit,false);
 assert.deepEqual(ancestorsOf(f.current.tree,'board:'+B1),[F1,F2]);
});

test('native-only sidebar catalog hydrates after startup, once per minute with no writes or changed app state',async()=>{
 const source=readFileSync('frontend/app.js','utf8');
 const from=source.indexOf('let sidebarCatalogRead=null,sidebarCatalogPending=null;');
 const to=source.indexOf('function contentLabel(node)',from);
 const scope={actor:'viewer',workspace:WS,token:'signed'};
 let tick=100000,reads=0,treeReads=0,patches=0,active=true,serial=4,interaction=false;
 let response=async()=>[{id:B1,name:'Hiring'}],treeChanged=false;
 const state={boards:[],boardCatalogError:'',activeForm:{draft:'preserve this'}};
 const injected = new Function('state','db','Date','contentSignedScope','contentScopeIsCurrent','contentInteractionInProgress',
  'contentBoards','refreshWorkspaceContentTree','syncContentSidebar','serialValue','errorMessage',
  'let deferredBoardCatalog=true;let routeSerial=serialValue();'+source.slice(from,to)+
   ';return {refresh:reconcileWorkspaceSidebar,routeChange:()=>{routeSerial=serialValue();}};')(
  state,{boards:async()=>{reads++;return response();}},{now:()=>tick},()=>active?scope:null,
  s=>active&&s===scope,()=>interaction,()=>state.boards,
  async()=>{treeReads++;return treeChanged;},()=>{patches++;},()=>serial,e=>e.message);
 await injected.refresh(WS,{includeCatalog:false});
 assert.equal(reads,0);
 await injected.refresh(WS,{includeCatalog:true});
 assert.equal(reads,1);assert.equal(patches,1);
 assert.deepEqual(state.boards,[{id:B1,name:'Hiring'}]);
 for(let i=0;i<20;i++)await injected.refresh(WS,{includeCatalog:true});
 assert.equal(reads,1);assert.equal(patches,1);
 tick+=60000;await injected.refresh(WS,{includeCatalog:true});
 assert.equal(reads,2);assert.equal(patches,1,'unchanged catalog must not replace sidebar');
 response=async()=>{throw Object.assign(Error('offline'),{status:503});};
 tick+=60000;await injected.refresh(WS,{includeCatalog:true});
 assert.equal(patches,1);assert.equal(state.boards[0].id,B1);
 response=async()=>{throw Object.assign(Error('revoked'),{status:403});};
 tick+=60000;await injected.refresh(WS,{includeCatalog:true});
 assert.deepEqual(state.boards,[]);assert.equal(patches,2);
 response=async()=>[{id:B2,name:'Secret'}];interaction=true;
 tick+=60000;await injected.refresh(WS,{includeCatalog:true});
 assert.deepEqual(state.boards,[]);
 interaction=false;active=false;
 await injected.refresh(WS,{includeCatalog:true});
 assert.deepEqual(state.activeForm,{draft:'preserve this'});
 assert.ok(treeReads>0);
});

test('reconciled sidebar write retries one signed conflict without losing another administrator change', async()=>{
 const source=readFileSync('frontend/app.js','utf8');
 const start=source.indexOf('let contentSaveTail=Promise.resolve();'),end=source.indexOf('function placeBoardInFolder(',start);
 const original={workspaceId:WS,tree:tree(),revision:12,canEdit:true};
 const remote={...original,tree:renameFolder(original.tree,F1,'Operations'),revision:13};
 const signed={actor:'owner',workspace:WS,token:'signed'};
 let scope=signed,server=remote,reads=0,locks=0;
 const state={contentTree:original,view:'board'},writes=[];
 const injected=new Function('state','db','contentSignedScope','contentScopeIsCurrent','currentContentTree','materializeTree','contentAvailable','refreshWorkspaceContentTree','contentTreeRefresh','parseContentTree','syncContentSidebar','toast','render',
  source.slice(start,end)+'\nreturn saveWorkspaceContentTree;')(
  state,{rpc:async(name,args)=>{
   assert.equal(name,'apsyntra_content_tree_set');assert.equal(locks,1);writes.push(args.p_revision);
   if(args.p_revision!==server.revision)throw Object.assign(Error('Conflict'),{code:'PT409'});
   server={...server,tree:args.p_tree,revision:server.revision+1};
   return {contract:'apsyntra-content-tree-v1',...server};
  }},()=>scope,v=>v===scope,()=>state.contentTree,materializeTree,()=>available,
  async()=>{assert.equal(locks,0);reads++;state.contentTree=server;},
  {beginWrite:()=>{locks++;let done=false;return()=>{if(!done){locks--;done=true;}};}},
  parseContentTree,()=>{},()=>{},()=>{});
 const redo=t=>moveNode(t,'board:'+B1,{parentId:F2});
 assert.equal(await injected(redo(original.tree),'Moved',redo),true);
 assert.deepEqual(writes,[12,13]);assert.equal(reads,1);assert.equal(locks,0);
 assert.equal(server.tree[0].name,'Operations');
 assert.deepEqual(ancestorsOf(server.tree,'board:'+B1),[F1,F2]);
 const next=renameFolder(server.tree,F1,'Changed');
 const pending=injected(next,'Rename');scope={...scope,actor:'other',token:'changed'};
 assert.equal(await pending,false);
 assert.deepEqual(writes,[12,13]);assert.equal(locks,0);
});
