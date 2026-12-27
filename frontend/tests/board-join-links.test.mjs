import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {boardLinkMarkup, renderBoardInviteDialog} from '../board/collaboration/invite.js';

const sql = readFileSync('supabase/migrations/20261227190000_board_join_links.sql', 'utf8');
const app = readFileSync('frontend/app.js', 'utf8');
const people = {status: 'SIGNED_MEMBERSHIP', boardId: 'b', workspaceId: 'w', people: [{id: 'u1', name: 'Owner', role: 'owner'}]};

test('joining through a link never bypasses workspace, selected workspace or CRM tier', () => {
  assert.match(sql, /JOIN public\.workspace_members wm ON wm\.user_id = p\.id AND wm\.workspace_id = board_ws AND wm\.active IS TRUE/);
  assert.match(sql, /public\.current_workspace_id\(actor\) IS DISTINCT FROM board_ws/);
  assert.match(sql, /grant_role := CASE WHEN cap = 'viewer' THEN 'viewer' ELSE link\.link_role END;/);
  assert.match(sql, /link_role text NOT NULL DEFAULT 'viewer' CHECK \(link_role IN \('viewer', 'editor'\)\)/, 'never owner');
  assert.match(sql, /IF role_now IS NOT NULL THEN\s+RETURN/, 'existing membership is never changed');
  assert.match(sql, /You were removed from this board/);
  assert.match(sql, /ON CONFLICT \(board_id, user_id\) DO NOTHING/);
  assert.match(sql, /'member\.joined_by_link'/);
});

test('only board managers can read or change the link, and tables stay private', () => {
  assert.equal((sql.match(/NOT public\.work_board_access\(p_board_id, 'manage'\)/g) || []).length, 2);
  assert.match(sql, /REVOKE ALL ON private\.wm_board_join_links FROM PUBLIC, anon, authenticated;/);
  assert.match(sql, /REVOKE ALL ON private\.wm_board_link_joins FROM PUBLIC, anon, authenticated;/);
  for (const fn of ['wm_board_join_link_read\\(uuid\\)', 'wm_board_join_link_set\\(uuid, text, text\\)', 'wm_board_join_by_link\\(uuid, text\\)']) {
    assert.match(sql, new RegExp('REVOKE ALL ON FUNCTION public\\.' + fn + ' FROM PUBLIC, anon;'));
    assert.match(sql, new RegExp('GRANT EXECUTE ON FUNCTION public\\.' + fn + ' TO authenticated;'));
  }
  assert.match(sql, /'token', CASE WHEN l\.enabled THEN l\.token END/, 'no token while the link is off');
  assert.equal((sql.match(/SECURITY DEFINER SET search_path = ''/g) || []).length, 3);
});

test('owners copy a join link; others copy the plain address', () => {
  assert.match(app, /if\(state\.boardManage===true\)\{[\s\S]*?wm_board_join_link_read[\s\S]*?url\.hash='#\/boards\/'\+boardId\+'\?join='\+link\.token;/);
  assert.match(app, /Board link copied\. Only people invited to this board can open it\./);
  assert.doesNotMatch(app, /Existing permissions still apply\./);
});

test('opening a link joins first, strips the token and explains every refusal', () => {
  assert.match(app, /const joinToken=boardJoinTokenFromHash\(hash\);/);
  assert.match(app, /rest\.delete\('join'\);/);
  assert.match(app, /db\.rpc\('wm_board_join_by_link',\{p_board_id:boardId,p_token:token\}\)/);
  assert.match(app, /result\?\.contract!=='wm-board-join-v1'\|\|result\.boardId!==boardId/);
  assert.match(app, /return \{ok:false,keepLink:true,message:'This board is in another of your workspaces\./);
  assert.match(app, /const BOARD_JOIN_TOKEN=\/\^\[0-9a-f\]\{64\}\$\/;/);
});

test('the invite dialog shows link controls to owners only', () => {
  const owner = renderBoardInviteDialog({people, directory: null, manage: true, linkEnabled: true, workspaceName: 'Work Management'});
  assert.match(owner, /data-aps-invite-link aria-live="polite"/);
  const member = renderBoardInviteDialog({people, directory: null, manage: false, linkEnabled: true});
  assert.doesNotMatch(member, /data-aps-invite-link/);
  const on = boardLinkMarkup({enabled: true, role: 'editor'}, {workspaceName: '<Work>'});
  assert.match(on, /People in &lt;Work&gt; with the link join as/);
  assert.match(on, /<option value="editor" selected>Editor<\/option>/);
  for (const action of ['copy', 'reset', 'disable']) assert.match(on, new RegExp('data-aps-invite-link-action="' + action + '"'));
  const off = boardLinkMarkup({enabled: false, role: 'viewer'});
  assert.match(off, /Board link is off/);
  assert.match(off, /data-aps-invite-link-action="enable"/);
  assert.doesNotMatch(on + off, /\sstyle=/);
});

test('signed-out visitors with a board link see the log-in gate, and the link continues after sign-in', () => {
  assert.match(app, /To view the APSYNTRA CRM board, you must log in\./);
  assert.match(app, /if\(mode==='login'&&!message&&!notice&&!boardLinkGatePassed&&boardJoinTokenFromHash\(location\.hash\)\)\{/);
  assert.match(app, /data-board-link-login>Log in<\/button>/);
  assert.match(app, /const boardJoinHash=\/\^#\\\/boards\\\/\[0-9a-f-\]\{36\}\\\?\/\.test\(location\.hash\)&&boardJoinTokenFromHash\(location\.hash\)\?location\.hash:null;/);
  assert.match(app, /sharedUpdateHash\|\|boardJoinHash\|\|routeHome/);
  const css = readFileSync('frontend/board-invite.css', 'utf8');
  assert.match(css, /\.aps-board-link-gate\{/);
});
