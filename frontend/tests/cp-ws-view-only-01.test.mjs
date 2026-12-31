import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderTeamsPanel} from '../manage-workspace.js';
const id=n=>'a0000000-0000-4000-8000-00000000000'+n;
const people=[{id:id(1),name:'Ana',department:'Engineering',jobTitle:'Lead',workspaceRole:'admin'},{id:id(2),name:'Ben',department:null,jobTitle:null,workspaceRole:'member'}];
const catalog=[{id:id(8),name:'Engineering',kind:'department',count:1},{id:id(9),name:'OJT',kind:'internship',count:0}];
const panel=(page,rest)=>renderTeamsPanel({people,departments:['Engineering','OJT'],catalog,renderAvatar:()=>'',actorId:id(2),page,...rest});
const controls=html=>(html.match(/<(?:input|select|button|textarea|form)\b[^>]*>/g)||[]).filter(tag=>!/data-aps-ws-teams-search|data-action="teams-open"/.test(tag));
test('people who are not admins can read every Teams page and change nothing',()=>{
 for(const page of ['departments','roles']){
  const html=panel(page,{canManage:false,canManageRoles:false});
  assert.match(html,/View only\.<\/strong> Only Admins and System Admins can make changes here\./);
  assert.match(html,/Ana/);
  assert.deepEqual(controls(html),[],page);
 }
 for(const page of ['ojt','accounts','app-roles'])assert.match(panel(page,{}),/not available to your account/);
});
test('admins keep their controls and see no note',()=>{
 for(const page of ['departments','roles']){
  const html=panel(page,{canManage:true,canManageRoles:true,actorRole:'admin'});
  assert.doesNotMatch(html,/View only/);assert.ok(controls(html).length,page);
 }
});
test('the database rule lists Admins and System Admins, not IT Administrators',()=>{
 const sql=readFileSync(new URL('../../supabase/migrations/20261230190000_cp_ws_view_only_01.sql',import.meta.url),'utf8');
 const body=sql.slice(sql.indexOf('CREATE OR REPLACE'));
 assert.match(body,/apsyntra_workspace_role_manager/);assert.match(body,/'System Admin'/);assert.doesNotMatch(body,/IT Administrator/);
 assert.match(body,/REVOKE ALL ON FUNCTION private\.apsyntra_workspace_teams_manager/);
});
