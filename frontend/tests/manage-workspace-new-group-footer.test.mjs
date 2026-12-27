import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {personSubtitle, parseWorkspacePeople, contentAssetRows, filterAssets, renderManageWorkspace,
  renderWorkspaceInviteDialog, assetDate} from '../manage-workspace.js';

const app = readFileSync('frontend/app.js', 'utf8');
const css = readFileSync('frontend/board/presentation/essential-monday.css', 'utf8');
const WS = '00000000-0000-4000-8000-000000000001';
const U1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', U2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const B1 = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const avatar = (p) => p.name.slice(0, 2);
const people = () => parseWorkspacePeople({contract: 'apsyntra-workspace-people-v1', workspaceId: WS, workspaceName: 'Work Management',
  people: [{id: U1, name: 'Alex <b>', department: 'General Administration', teams: ['General Administration'], admin: true},
    {id: U2, name: 'Lucky', department: 'OJT', teams: ['IT Specialists'], admin: false}],
  boardCreators: {[B1]: U1, bad: U2}}, WS);

test('Add new group creates "New Group" at once, without a name prompt', () => {
  assert.doesNotMatch(app, /openModal\('Add board group'/);
  assert.match(app, /const groupId=await db\.addGroup\(boardId,'New Group'\);/);
  assert.match(app, /if\(boardGroupAddPending\)break;/, 'double clicks add one group per click only');
});

test('the group footer leaves the item column blank and the coloured edge stops above it', () => {
  assert.match(css, /Revision 150/);
  assert.match(css, /:has\(\.board-column-summaries\)::before \{[\s\S]*?bottom: var\(--mb150-footer-h, 37px\);[\s\S]*?background: var\(--mb-group-current\);/);
  assert.match(css, /td\.board-summary-lead::before,[\s\S]*?content: none !important;/);
  assert.match(css, /\.board-group-scroll:has\(> \.board-table \.board-column-summaries\) \{ border-bottom-color: transparent !important; \}/);
  assert.match(readFileSync('frontend/board/presentation/team-board-theme.js', 'utf8'), /essential-monday\.css\?v=150/);
});

test('people subtitles read "Department - Team" without repeating the same name', () => {
  assert.equal(personSubtitle('OJT', ['IT Specialists']), 'OJT - IT Specialists');
  assert.equal(personSubtitle('General Administration', ['General Administration']), 'General Administration');
  assert.equal(personSubtitle('', ['A', 'B']), 'A, B');
  assert.equal(personSubtitle(null, []), '');
});

test('the signed people read is validated and board creators are kept only when well formed', () => {
  const model = people();
  assert.equal(model.people.length, 2);
  assert.equal(model.people[0].admin, true);
  assert.equal(model.creators.get(B1), U1);
  assert.equal(model.creators.size, 1);
  assert.equal(parseWorkspacePeople({contract: 'apsyntra-workspace-people-v1', workspaceId: 'other', people: []}, WS), null);
  assert.equal(parseWorkspacePeople({contract: 'x', workspaceId: WS, people: []}, WS), null);
  assert.equal(parseWorkspacePeople({contract: 'apsyntra-workspace-people-v1', workspaceId: WS, people: [{id: 'nope'}]}, WS), null);
});

test('content assets carry their folder path and filter by name, folder and type', () => {
  const view = [{kind: 'folder', id: 'f', name: 'HR', color: null, children: [
    {kind: 'app', route: '#/time-tracker', item: {label: 'TimeTracker'}},
    {kind: 'folder', id: 'g', name: 'Payroll', color: null, children: [{kind: 'board', id: B1, item: {name: 'Payroll Calendar', board: {id: B1, created_at: '2022-12-10T00:00:00Z', updated_at: '2024-12-17T00:00:00Z'}}}]}]},
  {kind: 'app', route: '#/chatroom', item: {label: 'Chatroom'}}];
  const rows = contentAssetRows(view);
  assert.deepEqual(rows.map((r) => r.name + ':' + r.path.map((p) => p.name).join('>')), ['TimeTracker:HR', 'Payroll Calendar:HR>Payroll', 'Chatroom:']);
  assert.deepEqual(filterAssets(rows, {query: 'payroll'}).map((r) => r.name), ['Payroll Calendar']);
  assert.deepEqual(filterAssets(rows, {query: 'hr'}).map((r) => r.name), ['TimeTracker', 'Payroll Calendar']);
  assert.deepEqual(filterAssets(rows, {type: 'app'}).map((r) => r.name), ['TimeTracker', 'Chatroom']);
  assert.equal(assetDate('2022-12-10T12:00:00Z'), 'Dec 10, 2022');
  assert.equal(assetDate('bad'), '');
  const html = renderManageWorkspace({workspaceName: 'Work Management', people: people().people, creators: people().creators,
    assets: rows, tab: 'content', renderAvatar: avatar, iconFor: () => ''});
  assert.match(html, /Invite \/ 2/);
  assert.match(html, /<th scope="col">Asset name<\/th><th scope="col">Creator<\/th><th scope="col">Creation date<\/th><th scope="col">Last modified<\/th><th scope="col">Folder<\/th>/);
  assert.match(html, /Dec 10, 2022/);
  assert.match(html, /aria-disabled="true" data-aps-board-tip="Workspace permissions come with workspace management"/);
  assert.match(html, /role="tablist"/);
  assert.doesNotMatch(html, /Agent Outputs|AI summary/);
  assert.doesNotMatch(html, /\sstyle=/);
});

test('the invite dialog lists every employee, escaped, with admins crowned and removal not yet available', () => {
  const html = renderWorkspaceInviteDialog({workspaceName: 'Work Management', people: people().people, renderAvatar: avatar});
  assert.match(html, /Invite to this workspace/);
  assert.match(html, /Anyone at Work Management can access this workspace/);
  assert.match(html, /Alex &lt;b&gt;/);
  assert.doesNotMatch(html, /Alex <b>/);
  assert.match(html, /aps-ws-crown is-owner/);
  assert.match(html, /OJT - IT Specialists/);
  assert.equal((html.match(/class="aps-ws-remove" aria-disabled="true"/g) || []).length, 2);
  assert.match(renderWorkspaceInviteDialog({people: null, renderAvatar: avatar}), /Loading members/);
});

test('Manage workspace is a page route, with Dashboard, Teams and Settings in its menu', () => {
  assert.match(app, /'<a class="nav-link aps-manage-workspace'\+\(manageActive\?' active':''\)\+'" href="#\/workspace" data-manage-workspace'/);
  assert.match(app, /parts\[0\]==='workspace'\?'workspace'/);
  assert.match(app, /else if\(state\.view==='workspace'\)shell\(manageWorkspacePage\(\)\);/);
  assert.match(app, /db\.rpc\('apsyntra_workspace_people_v1',\{p_workspace_id:workspace\}\)/);
  assert.match(app, /openContentMenu\(menu,manageWorkspaceItems\(\),/);
  assert.match(readFileSync('frontend/sidebar-active-route.js', 'utf8'), /'workspace'\n\]\);/);
});

test('the people read is limited to active members of the selected workspace', () => {
  const sql = readFileSync('supabase/migrations/20261227210000_workspace_people_overview.sql', 'utf8');
  assert.match(sql, /p_workspace_id IS DISTINCT FROM public\.current_workspace_id\(actor\)/);
  assert.match(sql, /m\.user_id = actor AND m\.active IS TRUE AND p\.status = 'active'/);
  assert.match(sql, /public\.work_board_access\(b\.id, 'view'\)/, 'creators only for boards the caller can view');
  assert.match(sql, /SECURITY DEFINER SET search_path = ''/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.apsyntra_workspace_people_v1\(uuid\) FROM PUBLIC, anon;/);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.apsyntra_workspace_people_v1\(uuid\) TO authenticated;/);
  assert.doesNotMatch(sql, /'email'/, 'no email addresses are returned');
});
