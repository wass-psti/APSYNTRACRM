import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseWorkspacePeople,groupByDepartment,renderTeamsPanel,renderManageWorkspace,WORKSPACE_TABS,NO_DEPARTMENT} from '../manage-workspace.js';
import {setWorkspaceDirectory,workspaceEmployeeLabel} from '../organization/workspace-directory.js';

const ws='00000000-0000-4000-8000-000000000001';
const a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222',c='33333333-3333-4333-8333-333333333333';
const raw={contract:'apsyntra-workspace-people-v1',workspaceId:ws,workspaceName:'Work Management',canManageTeams:true,
 departments:['Engineering','HR','Information Technology'],
 people:[{id:a,name:'Edmundo Rosal',department:'Engineering',jobTitle:'Field Technician',teams:['Engineering']},
  {id:b,name:'Lucky Ampalayohan',department:'Information Technology',jobTitle:null,teams:[]},
  {id:c,name:'New Hire',department:null,jobTitle:null,teams:[]}],boardCreators:{}};
const avatar=p=>p.name[0];

test('Teams is a Manage workspace tab', () => {
 assert.ok(WORKSPACE_TABS.includes('teams'));
 const data=parseWorkspacePeople(raw,ws);
 const html=renderManageWorkspace({workspaceName:'Work Management',people:data.people,departments:data.departments,
  canManageTeams:true,tab:'teams',renderAvatar:avatar,iconFor:()=>''});
 assert.match(html,/data-aps-ws-tab="teams"[^>]*aria-selected="true"/);
 assert.match(html,/aps-ws-team-head/);
 assert.doesNotMatch(html,/Agent Outputs/);
});

test('parse keeps department, job title, catalog and manager flag', () => {
 const data=parseWorkspacePeople(raw,ws);
 assert.deepEqual(data.departments,['Engineering','HR','Information Technology']);
 assert.equal(data.canManageTeams,true);
 assert.equal(data.people[0].jobTitle,'Field Technician');
 assert.equal(data.people[0].subtitle,'Field Technician · Engineering');
 assert.equal(parseWorkspacePeople({...raw,canManageTeams:'yes'},ws).canManageTeams,false);
});

test('groups follow the catalog and list unassigned people last', () => {
 const groups=groupByDepartment(parseWorkspacePeople(raw,ws).people,raw.departments);
 assert.deepEqual(groups.map(g=>[g.name,g.members.length]),[['Engineering',1],['HR',0],['Information Technology',1],[NO_DEPARTMENT,1]]);
});

test('only managers get edit controls; values are escaped', () => {
 const people=parseWorkspacePeople({...raw,people:[{...raw.people[0],jobTitle:'<b>x</b>'}]},ws).people;
 const view=renderTeamsPanel({people,departments:raw.departments,canManage:false,renderAvatar:avatar});
 assert.doesNotMatch(view,/data-aps-ws-team-edit/);
 assert.match(view,/&lt;b&gt;x&lt;\/b&gt;/);
 const edit=renderTeamsPanel({people,departments:raw.departments,canManage:true,renderAvatar:avatar});
 assert.match(edit,new RegExp('data-aps-ws-team-edit="'+a+'"'));
 assert.match(edit,/<option value="Engineering" selected>/);
 assert.match(edit,/maxlength="80"/);
 const saving=renderTeamsPanel({people,departments:raw.departments,canManage:true,saving:a,renderAvatar:avatar});
 assert.match(saving,/aria-busy="true"/);
});

test('search matches job titles and departments', () => {
 const people=parseWorkspacePeople(raw,ws).people;
 const html=renderTeamsPanel({people,departments:raw.departments,query:'technician',renderAvatar:avatar});
 assert.match(html,/Edmundo Rosal/);
 assert.doesNotMatch(html,/Lucky Ampalayohan/);
});

test('workspace directory labels board invite rows', () => {
 setWorkspaceDirectory(parseWorkspacePeople(raw,ws));
 assert.equal(workspaceEmployeeLabel(a),'Field Technician · Engineering');
 assert.equal(workspaceEmployeeLabel(b),'Information Technology');
 assert.equal(workspaceEmployeeLabel(c),'');
 setWorkspaceDirectory(null);
 assert.equal(workspaceEmployeeLabel(a),'');
});

test('migration writes departments through the shared catalog with audit', () => {
 const sql=readFileSync(new URL('../../supabase/migrations/20261229170000_cp_ws_teams_directory_01.sql',import.meta.url),'utf8');
 assert.match(sql,/Department is not in the current catalog/);
 assert.match(sql,/INSERT INTO private\.tt_employee_department_audit/);
 assert.match(sql,/UPDATE private\.tt_department_catalog_state SET revision=revision\+1/);
 assert.match(sql,/apsyntra_crm_effective_role\(p_actor,p_workspace\)='admin'/);
 assert.match(sql,/REVOKE ALL ON FUNCTION public\.apsyntra_workspace_employee_set_v1[^;]*authenticated/);
 assert.match(sql,/GRANT EXECUTE ON FUNCTION public\.apsyntra_workspace_employee_set_v1\(uuid,uuid,text,text\) TO authenticated/);
});
