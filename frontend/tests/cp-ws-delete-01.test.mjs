/** CP-WS-DELETE-01 — delete, restore and leave workspaces (Monday-style). */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {browseWorkspaces,workspaceMenuSections,normalizeWorkspaceDirectory,workspaceOptionEntries,renderWorkspaceDeletedPage,trashDaysLeft} from '../workspace-ui.js';
import {WorkspaceLifecycleClient,normalizeWorkspaceDeleteReceipt,normalizeWorkspaceRestoreReceipt,
 normalizeWorkspaceLeaveReceipt,normalizeWorkspaceTrash} from '../workspace-lifecycle-client.js';

const actor='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const main='00000000-0000-4000-8000-000000000001';
const project='00000000-0000-4000-8000-000000000002';
const lifecycle={create(){},update(){},leaveWorkspace(){},deleteWorkspace(){},trash(){},restoreWorkspace(){}};
const rawDirectory=(over={},rowOver={})=>({schemaVersion:1,userId:actor,activeWorkspaceId:project,isAdmin:true,canCreate:true,
 canManage:true,canDelete:true,canLeave:true,rows:[
  {id:main,name:'Work Management',relation:'member',isMember:true,privacy:'closed',active:false,pinned:false,lastOpenedAt:null,protected:true},
  {id:project,name:'Project X',relation:'owner',isMember:true,privacy:'open',active:true,pinned:false,lastOpenedAt:null,protected:false,...rowOver}
 ],...over});
const parse=(over,rowOver)=>normalizeWorkspaceDirectory(rawDirectory(over,rowOver),{userId:actor,workspaceId:project});
const reasons=directory=>Object.fromEntries(workspaceOptionEntries(directory,lifecycle)
 .filter(entry=>entry[0]!=='divider').map(([id,,,reason])=>[id,reason]));

test('directory parser carries protected, canDelete and canLeave; tolerates older servers',()=>{
 const d=parse();
 assert.equal(d.canDelete,true);
 assert.equal(d.canLeave,true);
 assert.equal(d.rows.find(row=>row.id===main).protected,true);
 const older=normalizeWorkspaceDirectory({...rawDirectory(),canDelete:undefined,canLeave:undefined,
  rows:rawDirectory().rows.map(({protected:_p,...row})=>row)},{userId:actor,workspaceId:project});
 assert.equal(older.status,'SIGNED_DIRECTORY');
 assert.equal(older.canDelete,false);
 assert.equal(older.rows[0].protected,false);
 assert.equal(parse({canDelete:'yes'}).status,'INVALID');
 assert.equal(parse({},{protected:1}).status,'INVALID');
 assert.equal(parse({isAdmin:false,canManage:false,canCreate:false,canDelete:true},{}).canDelete,false,'only admins can delete');
});

test('options follow Monday: everything available to an admin in an ordinary workspace',()=>{
 const entries=workspaceOptionEntries(parse(),lifecycle);
 assert.deepEqual(entries.filter(e=>e[0]!=='divider').map(e=>e[2]),
  ['Browse all workspaces','Add workspace','Manage workspace','Rename workspace','Change type','Leave workspace','Delete workspace']);
 assert.ok(Object.values(reasons(parse())).every(reason=>reason===''));
});

test('the protected main workspace cannot be deleted, left or have its type changed',()=>{
 const d=normalizeWorkspaceDirectory({...rawDirectory(),activeWorkspaceId:main,rows:[
  {...rawDirectory().rows[0],active:true},{...rawDirectory().rows[1],active:false}]},{userId:actor,workspaceId:main});
 const r=reasons(d);
 assert.equal(r.delete,'The main workspace cannot be deleted');
 assert.equal(r.leave,'You cannot leave the main workspace');
 assert.equal(r.type,'The main workspace type cannot be changed');
 assert.equal(r.rename,'','renaming stays available');
});

test('members see why they cannot delete; nobody can leave their only workspace',()=>{
 const member=parse({isAdmin:false,canManage:false,canCreate:false,canDelete:false},{relation:'member'});
 const r=reasons(member);
 assert.match(r.delete,/don’t have permission to delete/);
 assert.match(r.rename,/As a “workspace member” you don’t have permission to rename/);
 assert.equal(r.leave,'');
 assert.equal(reasons(parse({canLeave:false})).leave,'You cannot leave your only workspace');
});

test('CP-WS-OPTIONS-02: the page menu is Monday’s four options, and owners manage their own workspace',()=>{
 const compact=workspaceOptionEntries(parse(),lifecycle,{compact:true});
 assert.deepEqual(compact.map(e=>e[2]||e[0]),['Rename workspace','Change type','divider','Leave workspace','Delete workspace']);
 const owner=reasons(parse({isAdmin:false,canManage:false,canCreate:false,canDelete:false},{relation:'owner',canManage:true,lastOwner:true}));
 assert.equal(owner.rename+owner.type+owner.delete,'');
 assert.match(owner.leave,/only owner/);assert.equal('create' in owner,false,'adding stays with admins');
 const before=reasons(parse({canDelete:undefined,canLeave:undefined}));
 assert.match(before.delete,/database update/);assert.match(before.leave,/database update/);assert.equal(before.rename,'');
});
test('CP-WS-OPTIONS-02: only joinable Open workspaces appear for people outside them',()=>{
 const other={id:'00000000-0000-4000-8000-000000000003',name:'Open team',relation:null,isMember:false,privacy:'open',active:false,pinned:false,lastOpenedAt:null};
 const over=row=>({isAdmin:false,canManage:false,canCreate:false,canDelete:false,rows:[...rawDirectory().rows,row]});
 assert.equal(parse(over(other)).status,'INVALID');
 const d=parse(over({...other,canJoin:true}));
 assert.equal(d.status,'SIGNED_DIRECTORY');
 assert.ok(browseWorkspaces(d).some(row=>row.canJoin));
 assert.equal(workspaceMenuSections(d).some(section=>section.rows.some(row=>row.canJoin)),false,'not under My workspaces');
 assert.equal(workspaceMenuSections(d,'open t').at(-1).id,'others');
 const sql=readFileSync('supabase/migrations/20261230200000_cp_ws_options_02_monday.sql','utf8');
 assert.match(sql,/p\.privacy = 'open'\)\s+AND NOT private\.ws_mgmt_is_protected\(p_workspace\)\s+AND NOT private\.ws_mgmt_is_deleted\(p_workspace\)\s+AND NOT EXISTS \(SELECT 1 FROM private\.ws02_personal_workspaces/);
 assert.match(sql,/NOT v_admin AND NOT private\.ws_mgmt_can_join/);
});
test('receipts are strict',()=>{
 const del={schemaVersion:1,workspaceId:project,name:'Project X',deleted:true,memberCount:3,
  deletedAt:'2026-12-30T04:00:00Z',purgeAfter:'2027-01-29T04:00:00Z',activeWorkspaceId:main};
 assert.equal(normalizeWorkspaceDeleteReceipt(del,project).activeWorkspaceId,main);
 assert.throws(()=>normalizeWorkspaceDeleteReceipt({...del,activeWorkspaceId:project},project),/delete receipt/);
 assert.throws(()=>normalizeWorkspaceDeleteReceipt({...del,workspaceId:main},project),/delete receipt/);
 assert.throws(()=>normalizeWorkspaceDeleteReceipt({...del,deleted:false},project),/delete receipt/);
 const restore={schemaVersion:1,workspaceId:project,name:'Project X',restored:true,restoredMembers:3,actorIsMember:true};
 assert.equal(normalizeWorkspaceRestoreReceipt(restore,project).restoredMembers,3);
 assert.throws(()=>normalizeWorkspaceRestoreReceipt({...restore,restoredMembers:-1},project),/restore receipt/);
 const leave={schemaVersion:1,workspaceId:project,name:'Project X',left:true,activeWorkspaceId:main};
 assert.equal(normalizeWorkspaceLeaveReceipt(leave,project).name,'Project X');
 assert.throws(()=>normalizeWorkspaceLeaveReceipt({...leave,activeWorkspaceId:project},project),/leave receipt/);
 const trash=normalizeWorkspaceTrash({schemaVersion:1,rows:[{id:project,name:'Project X',deletedAt:del.deletedAt,
  purgeAfter:del.purgeAfter,deletedBy:'Alex',memberCount:3,purgeStatus:'pending'}]});
 assert.equal(trash[0].deletedBy,'Alex');
 assert.throws(()=>normalizeWorkspaceTrash({schemaVersion:1,rows:[{id:project,name:'X',deletedAt:del.deletedAt,
  purgeAfter:del.purgeAfter,deletedBy:'A',memberCount:1,purgeStatus:'gone'}]}),/Invalid workspace trash/);
});

test('delete re-reads the signed context and refuses if the deleted workspace is still active',async()=>{
 let ctx=project;const calls=[];
 const make=moveTo=>new WorkspaceLifecycleClient({
  auth:{userId:actor,getVerifiedUser:async()=>({id:actor})},
  api:{context:async()=>({user_id:actor,workspace_id:ctx,profile:{status:'active'}}),
   rpc:async(name,args)=>{calls.push([name,args]);ctx=moveTo;
    return {schemaVersion:1,workspaceId:project,name:'Project X',deleted:true,memberCount:2,
     deletedAt:'2026-12-30T04:00:00Z',purgeAfter:'2027-01-29T04:00:00Z',activeWorkspaceId:main};}}
 });
 const receipt=await make(main).deleteWorkspace(project);
 assert.equal(receipt.activeWorkspaceId,main);
 assert.deepEqual(calls[0],['wm_ws_mgmt_delete',{p_workspace_id:project}]);
 ctx=project;
 await assert.rejects(make(project).deleteWorkspace(project),/still active/);
 await assert.rejects(make(main).deleteWorkspace('not-a-uuid'),/Invalid workspace target/);
});

test('restore never switches the caller; trash and leave call their RPCs',async()=>{
 const calls=[];
 let ctx=main;
 const client=new WorkspaceLifecycleClient({
  auth:{userId:actor,getVerifiedUser:async()=>({id:actor})},
  api:{context:async()=>({user_id:actor,workspace_id:ctx,profile:{status:'active'}}),
   rpc:async(name,args)=>{calls.push(name);
    if(name==='wm_ws_mgmt_trash')return {schemaVersion:1,rows:[]};
    if(name==='wm_ws_mgmt_leave'){ctx=main;return {schemaVersion:1,workspaceId:args.p_workspace_id,name:'Project X',left:true,activeWorkspaceId:main};}
    return {schemaVersion:1,workspaceId:args.p_workspace_id,name:'Project X',restored:true,restoredMembers:2,actorIsMember:true};}}
 });
 assert.equal((await client.restoreWorkspace(project)).actorIsMember,true);
 assert.deepEqual(await client.trash(),[]);
 ctx=project;
 assert.equal((await client.leaveWorkspace(project)).activeWorkspaceId,main);
 assert.deepEqual(calls,['wm_ws_mgmt_restore','wm_ws_mgmt_trash','wm_ws_mgmt_leave']);
});

test('deleted page escapes the name and offers Trash only to admins; days-left math',()=>{
 const html=renderWorkspaceDeletedPage({name:'<b>X</b>'},{canRestore:true});
 assert.match(html,/“&lt;b&gt;X&lt;\/b&gt;” workspace has been deleted/);
 assert.match(html,/data-action="ws-m-trash"/);
 assert.doesNotMatch(renderWorkspaceDeletedPage({name:'X'}),/data-action="ws-m-trash"/);
 const now=Date.parse('2026-12-30T00:00:00Z');
 assert.equal(trashDaysLeft('2027-01-29T00:00:00Z',now),30);
 assert.equal(trashDaysLeft('2026-12-29T00:00:00Z',now),0);
});

test('migration: soft delete, protections, guard exception, purge job and grants',()=>{
 const sql=readFileSync('supabase/migrations/20261230100000_cp_ws_delete_01_trash.sql','utf8');
 assert.match(sql,/^BEGIN;/m);assert.match(sql,/^COMMIT;/m);
 assert.match(sql,/WHERE w\.id = '00000000-0000-4000-8000-000000000001'/);
 assert.match(sql,/RAISE EXCEPTION 'The main workspace cannot be deleted'/);
 assert.match(sql,/RAISE EXCEPTION 'Workspace delete would leave % member\(s\) without a workspace'/);
 assert.match(sql,/UPDATE public\.workspace_members SET active = false\s+WHERE workspace_id = p_workspace_id AND active IS TRUE;/);
 assert.match(sql,/SET state = 'revoked'/);
 assert.match(sql,/DELETE FROM private\.ws01_session_choices WHERE workspace_id = p_workspace_id;/);
 assert.match(sql,/OR private\.ws_mgmt_is_deleted\(p_workspace_id\) THEN\s+RAISE EXCEPTION 'Foreign workspace selection denied'/);
 assert.match(sql,/AND NEW\.active IS FALSE\s+AND EXISTS \(SELECT 1 FROM private\.ws_mgmt_deleted_workspaces d/);
 assert.match(sql,/clock_timestamp\(\) \+ interval '30 days'/);
 assert.match(sql,/EXCEPTION WHEN foreign_key_violation OR restrict_violation/);
 assert.match(sql,/cron\.schedule\('apsyntra-ws-mgmt-purge', '23 3 \* \* \*'/);
 for(const fn of ['wm_ws_mgmt_delete(uuid)','wm_ws_mgmt_restore(uuid)','wm_ws_mgmt_trash()','wm_ws_mgmt_leave(uuid)']){
  assert.ok(sql.includes('REVOKE ALL ON FUNCTION public.'+fn+' FROM PUBLIC, anon, authenticated;'),fn);
  assert.ok(sql.includes('GRANT EXECUTE ON FUNCTION public.'+fn+' TO authenticated;'),fn);
 }
 assert.doesNotMatch(sql,/GRANT EXECUTE ON FUNCTION private\./);
 assert.doesNotMatch(sql,/DROP TABLE|DISABLE TRIGGER|TRUNCATE/i);
 assert.match(sql,/'canDelete', v_admin, 'canLeave', v_memberships > 1/);
});

test('app wires delete with an Undo toast, the deleted page and the RPC cache rules',()=>{
 const app=readFileSync('frontend/app.js','utf8');
 const data=readFileSync('frontend/data.js','utf8');
 assert.match(app,/showUndoToast\('We successfully deleted the workspace\.'/);
 assert.match(app,/renderWorkspaceDeletedPage\(notice/);
 assert.match(app,/case 'ws-m-trash':/);
 assert.match(app,/workspaceLifecycleClient\.restoreWorkspace\(receipt\.workspaceId\)/);
 assert.match(data,/'wm_ws_mgmt_delete','wm_ws_mgmt_leave'/);
 assert.match(data,/result\?\.deleted===true\|\|result\?\.left===true/);
 const css=readFileSync('frontend/workspace-monday.css','utf8');
 assert.match(css,/\.ws-m-layer-confirm/);
 assert.match(css,/\.ws-m-menu-action\[data-ws-m-tip\]/);
 assert.ok(readFileSync('frontend/apsyntra-styles.bundle.css','utf8').includes('.ws-m-deleted-page'));
});
