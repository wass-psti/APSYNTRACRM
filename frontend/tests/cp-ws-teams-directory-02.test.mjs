/** CP-WS-TEAMS-DIRECTORY-02 — Teams is the one place for departments, job titles
 * and workspace roles. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseWorkspacePeople,renderTeamsPanel,renderDepartmentManager,workspaceRoleControl,WORKSPACE_ROLES} from '../manage-workspace.js';

const ws='00000000-0000-4000-8000-000000000001';
const id=n=>'a0000000-0000-4000-8000-0000000000'+String(n).padStart(2,'0');
const dept=(n,name,kind='department',count=0)=>({id:'d0000000-0000-4000-8000-0000000000'+String(n).padStart(2,'0'),name,kind,count});
const raw={contract:'apsyntra-workspace-people-v1',workspaceId:ws,workspaceName:'Work Management',canManageTeams:true,
 canManageRoles:true,actorRole:'admin',catalogRevision:7,
 departments:['Engineering (iFAB)','On-The-Job Training (Intern)'],
 departmentCatalog:[dept(1,'Engineering (iFAB)','department',21),dept(9,'On-The-Job Training (Intern)','internship',1)],
 people:[
  {id:id(1),name:'Alex',department:'Engineering (iFAB)',jobTitle:'General Manager',workspaceRole:'admin',roleLocked:true,systemAdmin:true,admin:true},
  {id:id(2),name:'Bea',department:'Engineering (iFAB)',jobTitle:null,workspaceRole:'member',roleLocked:false,systemAdmin:false},
  {id:id(3),name:'Cy',department:null,workspaceRole:'owner',roleLocked:false},
  {id:id(4),name:'Dee',department:null,workspaceRole:'bogus'}
 ]};
const avatar=()=>'';

test('parser carries workspace roles, locks and the department catalog',()=>{
 const data=parseWorkspacePeople(raw,ws);
 assert.equal(data.canManageRoles,true);
 assert.equal(data.catalogRevision,7);
 assert.equal(data.actorRole,'admin');
 assert.deepEqual(data.catalog.map(d=>[d.name,d.kind,d.count]),[['Engineering (iFAB)','department',21],['On-The-Job Training (Intern)','internship',1]]);
 const byName=Object.fromEntries(data.people.map(p=>[p.name,p]));
 assert.equal(byName.Alex.roleLocked,true);
 assert.equal(byName.Alex.systemAdmin,true);
 assert.equal(byName.Cy.workspaceRole,'owner');
 assert.equal(byName.Dee.workspaceRole,'member','unknown roles fall back to Member');
 const older=parseWorkspacePeople({...raw,departmentCatalog:undefined,catalogRevision:undefined,canManageRoles:undefined},ws);
 assert.deepEqual(older.catalog,[]);
 assert.equal(older.catalogRevision,null);
 assert.equal(older.canManageRoles,false);
});

test('the four workspace roles, in Monday order',()=>{
 assert.deepEqual(WORKSPACE_ROLES.map(r=>r[1]),['Owner','Admin','Member','Viewer']);
});

test('role control: select for managers, chip for locked people, self and owners (unless the actor is an owner)',()=>{
 const people=parseWorkspacePeople(raw,ws).people;
 const [alex,bea,cy]=people;
 const opts={canManageRoles:true,actorId:id(9),actorRole:'admin'};
 assert.match(workspaceRoleControl(bea,opts),/<select[^>]+data-aps-ws-role="a0000000-0000-4000-8000-000000000002"/);
 assert.doesNotMatch(workspaceRoleControl(bea,opts),/value="owner"/,'an Admin cannot make owners');
 assert.match(workspaceRoleControl(bea,{...opts,actorRole:'owner'}),/value="owner"/);
 assert.match(workspaceRoleControl(alex,opts),/aps-ws-role-chip is-admin[\s\S]*System Admin/);
 assert.doesNotMatch(workspaceRoleControl(alex,opts),/<select/);
 assert.doesNotMatch(workspaceRoleControl(cy,opts),/<select/,'only an owner changes an owner');
 assert.doesNotMatch(workspaceRoleControl(bea,{...opts,actorId:bea.id}),/<select/,'no changing your own role');
 assert.doesNotMatch(workspaceRoleControl(bea,{...opts,canManageRoles:false}),/<select/);
});

test('department manager: rename, delete confirmation with counts, internship protected, add form',()=>{
 const catalog=parseWorkspacePeople(raw,ws).catalog;
 const html=renderDepartmentManager({catalog});
 assert.match(html,/data-aps-ws-dept-add/);
 assert.match(html,/data-aps-ws-dept-action="rename" data-id="d0000000-0000-4000-8000-000000000001"/);
 assert.match(html,/aria-label="Delete On-The-Job Training \(Intern\)" disabled title="The internship department is used by the OJT login/);
 assert.match(html,/Internship/);
 const confirm=renderDepartmentManager({catalog,confirmDelete:catalog[0].id});
 assert.match(confirm,/Delete “Engineering \(iFAB\)”\?/);
 assert.match(confirm,/21 people will have no department\. Records already filed keep it\./);
 assert.match(confirm,/data-aps-ws-dept-action="confirm-delete" data-id="d0000000-0000-4000-8000-000000000001" data-count="21"/);
 const editing=renderDepartmentManager({catalog,editing:catalog[0].id});
 assert.match(editing,/data-aps-ws-dept-rename="d0000000-0000-4000-8000-000000000001"/);
 assert.match(renderDepartmentManager({catalog:[{...catalog[0],name:'<x>'}]}),/&lt;x&gt;/);
});

test('Teams panel shows the department manager only to Teams managers',()=>{
 const data=parseWorkspacePeople(raw,ws);
 const base={people:data.people,departments:data.departments,renderAvatar:avatar,catalog:data.catalog,canManageRoles:true,actorId:id(9),actorRole:'admin'};
 assert.match(renderTeamsPanel({...base,canManage:true}),/aps-ws-dept-manager/);
 assert.doesNotMatch(renderTeamsPanel({...base,canManage:false}),/aps-ws-dept-manager/);
 assert.match(renderTeamsPanel({...base,canManage:true}),/data-teams-page="departments"/);
});

test('migration: company list, internship flag, cascades, roles and grants',()=>{
 const sql=readFileSync('supabase/migrations/20261230110000_cp_ws_teams_directory_02.sql','utf8');
 assert.match(sql,/^BEGIN;/m);assert.match(sql,/^COMMIT;/m);
 for(const name of ['Engineering (iFAB)','Engineering (RND)','Information Technology','Sales & Marketing','Finance & Accounting',
  'Human Resources (HR)','Materials & Logistics','General Administrator (CEO)','On-The-Job Training (Intern)'])
  assert.ok(sql.includes("'"+name+"'"),name);
 assert.match(sql,/\(10, 'Engineering \(iFAB\)', 'department', 'Engineering'\)/);
 assert.match(sql,/\(90, 'On-The-Job Training \(Intern\)', 'internship', 'OJT'\)/);
 assert.match(sql,/c\.workspace_id=d\.workspace_id AND c\.name=d\.department AND c\.kind='internship'/,'OJT login follows the flag');
 assert.doesNotMatch(sql,/d\.department='OJT'/);
 assert.match(sql,/UPDATE private\.tt_ot_approval_authority\s+SET department = p_new_name/);
 assert.match(sql,/The internship department is used by the OJT login and cannot be deleted/);
 assert.match(sql,/You cannot change your own workspace role/);
 assert.match(sql,/System Admin roles are managed by the platform/);
 assert.match(sql,/Only a workspace owner can change who is an owner/);
 assert.match(sql,/WHEN 'owner' THEN 'admin' WHEN 'admin' THEN 'admin' WHEN 'viewer' THEN 'viewer'/);
 assert.match(sql,/CASE WHEN v_tier = 'supervisor' THEN 'supervisor' ELSE 'employee' END/);
 for(const fn of ['apsyntra_workspace_role_set_v1(uuid,uuid,text)','apsyntra_workspace_department_mutate_v1(uuid,text,uuid,text,bigint,integer)']){
  assert.ok(sql.includes('GRANT EXECUTE ON FUNCTION public.'+fn+' TO authenticated;'),fn);
 }
 assert.doesNotMatch(sql,/GRANT EXECUTE ON FUNCTION private\./);
 assert.doesNotMatch(sql,/DROP TABLE|TRUNCATE|DISABLE TRIGGER/i);
});

test('app: old Teams page lands on Manage workspace Teams; handlers call the new RPCs',()=>{
 const app=readFileSync('frontend/app.js','utf8');
 const shell=readFileSync('frontend/shell-navigation.js','utf8');
 assert.match(app,/if\(parts\[0\]==='user-role-management'\)\{\s*const teamsRoute='#\/workspace\/teams';/);
 assert.match(app,/if\(parts\[0\]==='workspace'&&WORKSPACE_TABS\.includes\(parts\[1\]\)\)\{workspacePage\.tab=parts\[1\];if\(parts\[1\]==='teams'\)workspacePage\.teamsPage=teamsPageKey\(parts\[2\]\);\}/);
 // Existing Teams links keep their address; the route sends them to Manage workspace -> Teams.
 assert.match(shell,/href="#\/user-role-management" data-account-item/);
 assert.match(app,/db\.rpc\('apsyntra_workspace_role_set_v1'/);
 assert.match(app,/db\.rpc\('apsyntra_workspace_department_mutate_v1'/);
 assert.match(app,/p_expected_revision:data\.catalogRevision/);
 const css=readFileSync('frontend/manage-workspace.css','utf8');
 assert.match(css,/\.aps-ws-dept-manager/);
 assert.match(css,/html\[data-aps-monday-theme="dark"\] #app \.aps-ws-role-badge/);
});
