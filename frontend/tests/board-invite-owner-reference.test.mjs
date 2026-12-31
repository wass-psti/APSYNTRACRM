import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderBoardInviteDialog} from '../board/collaboration/invite.js';

const people = {status: 'SIGNED_MEMBERSHIP', boardId: 'b', workspaceId: 'w', people: [
  {id: 'u1', name: 'Lucky Ampalayohan', role: 'owner'},
  {id: 'u2', name: 'Lex Marion B. Sefiagan', role: 'editor'},
  {id: 'u3', name: 'Alex <b>', role: 'viewer'}
]};
const directory = {status: 'VERIFIED_SIGNED_CANDIDATES', boardId: 'b', workspaceId: 'w', members: []};

test('the dialog follows the reference: lock policy line and no extra headings or footnotes', () => {
  const html = renderBoardInviteDialog({people, directory, manage: true, accessEnabled: true, ownerEnabled: true, currentUserId: 'u1'});
  assert.match(html, /<h2 id="aps-invite-title">Invite to this board<\/h2>/);
  assert.match(html, /Only invited people can find this board<\/p>/);
  assert.match(html, /lucide|<path/);
  assert.match(html, /<h3 class="aps-invite-sr" id="aps-invite-members-title">People invited to this board<\/h3>/, 'heading kept for screen readers only');
  assert.doesNotMatch(html, /Copying a board link does not grant permission/);
  assert.doesNotMatch(html, /data-aps-invite-workspace/, 'email invites move into the search dropdown');
  assert.doesNotMatch(html, /\sstyle=/);
});

test('owners can make an invited member an owner, and the last owner is protected', () => {
  const html = renderBoardInviteDialog({people, directory, manage: true, accessEnabled: true, ownerEnabled: true, currentUserId: 'u1'});
  assert.match(html, /data-aps-invite-owner="u2" data-owner="true" aria-label="Make Lex owner"/);
  assert.match(html, /data-aps-invite-owner="u3" data-owner="true" aria-label="Make Alex owner"/);
  assert.doesNotMatch(html, /data-aps-invite-owner="u1"/, 'the only owner cannot be removed');
  assert.match(html, /A board needs at least one owner/);
  const two = {...people, people: people.people.map((p) => p.id === 'u2' ? {...p, role: 'owner'} : p)};
  const twoHtml = renderBoardInviteDialog({people: two, directory, manage: true, accessEnabled: true, ownerEnabled: true, currentUserId: 'u1'});
  assert.match(twoHtml, /data-aps-invite-owner="u1" data-owner="false" aria-label="Remove Lucky Ampalayohan from owners"/);
  assert.match(twoHtml, /data-aps-invite-owner="u2" data-owner="false"/);
});

test('people who cannot manage the board see the crown but cannot change owners', () => {
  const viewer = renderBoardInviteDialog({people, directory, manage: false, ownerEnabled: true, currentUserId: 'u3'});
  assert.doesNotMatch(viewer, /data-aps-invite-owner=/);
  assert.match(viewer, /aps-invite-crown is-owner" tabindex="0" aria-label="Lucky Ampalayohan is an owner of this board"/);
  assert.match(viewer, /Only board owners and Admins can invite people to this board\./);
  assert.match(viewer, /data-aps-invite-workspace/, 'the email request stays available');
  assert.doesNotMatch(viewer, /<b>/);
});

test('the owner change is server-checked, keeps one owner and is logged', () => {
  const sql = readFileSync('supabase/migrations/20261227110000_board_member_owner_toggle.sql', 'utf8');
  assert.match(sql, /IF NOT public\.work_board_access\(p_board_id, 'manage'\) THEN/);
  assert.match(sql, /A board needs at least one owner/);
  assert.match(sql, /Invite this person to the board first/);
  assert.match(sql, /next_role := 'editor';/);
  assert.match(sql, /FOR UPDATE;/);
  assert.match(sql, /PERFORM public\.work_board_log\(/);
  assert.match(sql, /SECURITY DEFINER SET search_path = ''/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.wm_set_board_member_owner\(uuid, uuid, boolean\) FROM PUBLIC, anon;/);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.wm_set_board_member_owner\(uuid, uuid, boolean\) TO authenticated;/);
  const app = readFileSync('frontend/app.js', 'utf8');
  assert.match(app, /onSetOwner:manage\?async\(memberId,owner\)=>\{\s*await assertManager\(\);/);
  assert.match(app, /db\.rpc\('wm_set_board_member_owner',\{p_board_id:boardId,p_user_id:memberId,p_owner:owner===true\}\)/);
  const invite = readFileSync('frontend/board/collaboration/invite.js', 'utf8');
  assert.match(invite, /throw Error\('Board ownership did not reconcile after the signed write\.'\)/);
  assert.match(invite, /lucideMarkup\(name\)/);
  assert.doesNotMatch(invite, /<path d="m3 7 5 4 4-6 4 6 5-4-2 12H5z"\/>/, 'no hand-drawn crown');
});
