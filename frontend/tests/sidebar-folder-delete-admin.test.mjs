import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {deleteFolder, flattenTree} from '../sidebar-content-tree.js';

const app = readFileSync('frontend/app.js', 'utf8');
const ui = readFileSync('frontend/sidebar-content-ui.js', 'utf8');
const F = (id, name, children = []) => ({k: 'folder', id, name, color: null, children});
const A1 = 'f1111111-0000-4000-8000-000000000001', A2 = 'f2222222-0000-4000-8000-000000000002';
const B = 'b3333333-0000-4000-8000-000000000003';

test('deleting a folder never deletes the apps or boards inside it', () => {
  const tree = [F(A1, 'HR', [{k: 'app', r: '#/time-tracker'}, F(A2, 'Payroll', [{k: 'board', id: B}])]), {k: 'app', r: '#/chatroom'}];
  const next = deleteFolder(tree, A1);
  const refs = flattenTree(next).map((e) => e.node.k === 'folder' ? 'folder:' + e.node.name : e.node.k + ':' + (e.node.r || e.node.id));
  assert.deepEqual(refs, ['app:#/time-tracker', 'folder:Payroll', 'board:' + B, 'app:#/chatroom']);
  assert.equal(deleteFolder(tree, 'missing'), null);
});

test('apps have no delete option; only admins get folder delete, rename and rearranging', () => {
  assert.equal((ui.match(/label: 'Delete'/g) || []).length, 1, 'the only Delete is the folder one');
  assert.match(ui, /if \(model\.canEdit && folder\) \{\n      items\.push\(\n        \{label: 'Rename'/);
  assert.match(app, /contentSaveError='Only System Admins and Admins can arrange the sidebar\.';return false;/);
});

test('a sidebar change is replayed on the current tree after another admin saved first', () => {
  assert.match(app, /function saveWorkspaceContentTree\(next,message,redo=null\)\{/);
  assert.match(app, /if\(conflict&&redo&&attempt===0\)\{\n     next=await rebase\(\);\n     if\(Array\.isArray\(next\)\)continue;/);
  assert.match(app, /if\(!Array\.isArray\(next\)\)next=redo\?await rebase\(\):null;/, 'an out-of-date screen is re-read first');
  assert.match(ui, /\(tree\) => api\.ops\.deleteFolder\(tree, folderId\)/);
  assert.match(ui, /\(tree\) => api\.ops\.moveNode\(tree, key, destination\)/);
  assert.match(app, /commit:\(next,message,redo\)=>saveWorkspaceContentTree\(next,message,redo\),/);
});

test('a failed folder delete says why instead of a generic failure', () => {
  assert.match(app, /contentSaveError=redo\?CONTENT_GONE:'That change could not be made\.';\n   toast\(contentSaveError,true\);/);
  assert.doesNotMatch(app, /throw new ApiError\('The folder could not be deleted\.'\)/);
});
