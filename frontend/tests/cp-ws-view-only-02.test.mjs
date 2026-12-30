/** CP-WS-VIEW-ONLY-02 — Workspace Management is configured only by Admins and System Admins. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderManageWorkspace} from '../manage-workspace.js';

const base={workspaceName:'Work Management',people:[{id:'a',name:'Ana'}],renderAvatar:()=>'',iconFor:()=>'',tab:'content'};

test('non-admins see a locked Invite and the view-only note on every tab',()=>{
 const html=renderManageWorkspace(base);
 assert.doesNotMatch(html,/data-aps-ws-invite-open/);
 assert.match(html,/aps-ws-invite-button is-disabled" aria-disabled="true"/);
 assert.match(html,/View only\./);
 assert.match(renderManageWorkspace({...base,tab:'collaborators'}),/View only\./);
});

test('Admins and System Admins keep Invite and see no note',()=>{
 for(const flags of [{canManageTeams:true},{canManageRoles:true}]){
  const html=renderManageWorkspace({...base,...flags});
  assert.match(html,/data-aps-ws-invite-open/);
  assert.doesNotMatch(html,/View only\./);
 }
});

test('OJT configuration uses the Workspace Management rule; TimeTracker attendance does not change',()=>{
 const sql=readFileSync('supabase/migrations/20261231030000_cp_ws_ojt_admin_only_01.sql','utf8');
 assert.match(sql,/COALESCE\(private\.apsyntra_workspace_teams_manager\(auth\.uid\(\),v_ws\),false\)/);
 for(const fn of ['timetracker_ojt_admin_snapshot','timetracker_ojt_intern_set','timetracker_ojt_group_set','timetracker_ojt_late_rules','timetracker_ojt_late_rule_set'])
  assert.match(sql,new RegExp('CREATE OR REPLACE FUNCTION public\\.'+fn+'\\('));
 assert.doesNotMatch(sql,/'IT Administrator','HR'|private\.tt_ojt_admin\(p_board_id\)|timetracker_ojt_admin_mutate|DROP |DELETE FROM/);
});
