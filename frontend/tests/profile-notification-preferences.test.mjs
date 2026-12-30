import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {decodeMentionPreferences,mentionPreferenceConflict} from '../apps/CrmShell/ui/profile-notification-contract.ts';
const workspaceId='00000000-0000-4000-8000-000000000001',actorId='00000000-0000-4000-8000-000000000002';
const board='00000000-0000-4000-8000-000000000003',scope={workspaceId,actorId};
const raw={contract:'apsyntra-own-board-mention-preferences-v1',...scope,revision:0,mentionsEnabled:true,boardId:null,boardMuted:null,mutedBoards:[],hasMore:false};
test('Board mention preferences verify receipt identity, revision, list and exact requested Board',()=>{
 assert.equal(decodeMentionPreferences(raw,scope,null).mentionsEnabled,true);
 assert.equal(decodeMentionPreferences({...raw,boardId:board,boardMuted:true},scope,board).boardMuted,true);
 for(const malformed of [{actorId:board},{workspaceId:board},{revision:-1},{revision:9007199254740992},{mentionsEnabled:1},{boardMuted:false},{boardId:board},{mutedBoards:[{id:'bad',name:'Board'}]},{mutedBoards:[{id:board,name:'Board'},{id:board,name:'Duplicate'}]},{hasMore:true}])assert.throws(()=>decodeMentionPreferences({...raw,...malformed},scope,null));
 assert.throws(()=>decodeMentionPreferences({...raw,boardId:board,boardMuted:true,mutedBoards:[{id:board,name:'Board'}]},scope,board));
 assert.ok(mentionPreferenceConflict({code:'PT409'}));assert.equal(mentionPreferenceConflict({status:403}),false);
});
test('Preference RPCs do not alter Board data, delivery history, or existing v2 inbox',()=>{
 const sql=readFileSync(new URL('../../sql/candidates/cp-crm-profile-settings-01d.sql',import.meta.url),'utf8');
 assert.match(sql,/ENABLE ROW LEVEL SECURITY/g);assert.match(sql,/REVOKE ALL ON TABLE[^;]+FROM PUBLIC,anon,authenticated,service_role/);
 assert.match(sql,/private\.apsyntra_own_profile_details_actor_v1\(p_workspace_id\)/);assert.match(sql,/private\.wm_r142_ordinary_board_v1\(b.id,'view'\)/);
 assert.match(sql,/NOT EXISTS\(SELECT 1 FROM private\.apsyntra_board_mention_mutes[\s\S]+?ORDER BY created_at DESC,id LIMIT 50/);
 assert.match(sql,/public\.wm_board_update_reminders_inbox_v1\(p_workspace_id\)/);assert.match(sql,/private\.wm_board_feed_badge_v1\(p_workspace_id\)/);
 assert.doesNotMatch(sql,/(?:INSERT INTO|UPDATE|DELETE FROM) public\.(?:work_board|workspace_members|profiles)/i);
 assert.doesNotMatch(sql,/(?:UPDATE|DELETE FROM) private\.wm_board_update_(?:mentions|schedules|feed_reads)/i);
 assert.doesNotMatch(sql,/CREATE (?:OR REPLACE )?FUNCTION public\.wm_board_update_inbox_v2/);
 const data=readFileSync(new URL('../data.js',import.meta.url),'utf8');
 assert.match(data,/const BOARD_READ_RPC=new Set\(\[[\s\S]*?'apsyntra_own_board_mention_preferences_v1','wm_board_update_inbox_v3'/);
 assert.match(data,/const DOMAIN_MUTATION_RPC=new Set\(\[[\s\S]*?'apsyntra_own_board_mention_preferences_set_v1'/);
});
