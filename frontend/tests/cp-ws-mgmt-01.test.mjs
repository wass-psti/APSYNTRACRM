/** CP-WS-MGMT-01 — Monday-style workspace management (directory, dropdown,
 * browser, filter, add, edit) and its admin-only server contract. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
 normalizeWorkspaceDirectory,directoryFromMemberCatalog,workspaceMenuSections,browseWorkspaces,
 renderWorkspaceSwitcher,workspaceTone,workspaceInitial,normalizeServerWorkspaceCatalog,BROWSE_TABS
} from '../workspace-ui.js';
import {WorkspaceLifecycleClient} from '../workspace-lifecycle-client.js';

const actor='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const current='00000000-0000-4000-8000-000000000001';
const owned='00000000-0000-4000-8000-000000000002';
const outside='00000000-0000-4000-8000-000000000003';
const collab='00000000-0000-4000-8000-000000000004';
const raw=(over={})=>({schemaVersion:1,userId:actor,activeWorkspaceId:current,isAdmin:true,canCreate:true,canManage:true,
 rows:[
  {id:current,name:'Work Management',relation:'member',isMember:true,privacy:'closed',active:true,pinned:false,lastOpenedAt:'2026-12-29T09:00:00Z'},
  {id:owned,name:'Lucky Ampalayohan Vibes',relation:'owner',isMember:true,privacy:'open',active:false,pinned:true,lastOpenedAt:'2026-12-29T08:00:00Z'},
  {id:outside,name:'APSGroup of Companies',relation:null,isMember:false,privacy:'closed',active:false,pinned:false,lastOpenedAt:null},
  {id:collab,name:'KPI',relation:'collaborator',isMember:true,privacy:'open',active:false,pinned:false,lastOpenedAt:'2026-12-28T08:00:00Z'}
 ],...over});
const scope={userId:actor,workspaceId:current};

test('directory parser accepts the exact signed shape and admin flags',()=>{
 const d=normalizeWorkspaceDirectory(raw(),scope);
 assert.equal(d.status,'SIGNED_DIRECTORY');
 assert.equal(d.isAdmin,true);
 assert.equal(d.canCreate,true);
 assert.equal(d.rows.length,4);
 assert.equal(d.rows.find(r=>r.id===outside).relation,null);
 assert.ok(d.rows.every(r=>r.verifiedScope==='SIGNED_DIRECTORY'));
 assert.ok(Object.isFrozen(d)&&Object.isFrozen(d.rows[0]));
});
test('directory parser fails closed on forged or inconsistent responses',()=>{
 const bad=[
  raw({userId:outside}),raw({activeWorkspaceId:owned}),raw({schemaVersion:2}),raw({isAdmin:'yes'}),
  // A non-admin response may not hold a workspace the caller is not in.
  raw({isAdmin:false}),
  raw({rows:raw().rows.map(r=>r.id===outside?{...r,relation:'member'}:r)}),
  raw({rows:raw().rows.map(r=>r.id===owned?{...r,relation:'admin'}:r)}),
  raw({rows:raw().rows.map(r=>r.id===current?{...r,isMember:false,relation:null}:r)}),
  raw({rows:[...raw().rows,raw().rows[1]]}),
  raw({rows:raw().rows.map(r=>r.id===owned?{...r,lastOpenedAt:'yesterday'}:r)}),
  raw({rows:raw().rows.filter(r=>r.id!==current)}),
  raw({rows:[]})
 ];
 for(const input of bad)assert.equal(normalizeWorkspaceDirectory(input,scope).status,'INVALID');
 const plain=normalizeWorkspaceDirectory(raw({isAdmin:false,canCreate:true,canManage:true,
  rows:raw().rows.filter(r=>r.isMember)}),scope);
 assert.equal(plain.status,'SIGNED_DIRECTORY');
 assert.equal(plain.canCreate,false,'canCreate is ignored unless the server says admin');
 assert.equal(plain.canManage,false);
});
test('dropdown sections follow Monday: Pinned, Recent (without pinned), My workspaces',()=>{
 const d=normalizeWorkspaceDirectory(raw(),scope);
 const sections=workspaceMenuSections(d);
 assert.deepEqual(sections.map(s=>s.label),['Pinned workspaces','Recent workspaces','My workspaces']);
 assert.deepEqual(sections[0].rows.map(r=>r.id),[owned]);
 assert.deepEqual(sections[1].rows.map(r=>r.id),[current,collab]);
 assert.ok(!sections[2].rows.some(r=>r.id===outside),'My workspaces lists memberships only');
 const search=workspaceMenuSections(d,'aps');
 assert.deepEqual(search.map(s=>s.label),['Other workspaces'],'admins find unjoined workspaces by search');
 const member=normalizeWorkspaceDirectory(raw({isAdmin:false,rows:raw().rows.filter(r=>r.isMember)}),scope);
 assert.deepEqual(workspaceMenuSections(member,'aps'),[]);
});
test('browse tabs, search and filters match Monday',()=>{
 const d=normalizeWorkspaceDirectory(raw(),scope);
 assert.deepEqual(Object.values(BROWSE_TABS),['All workspaces','Recent workspaces','Workspaces owned by me','Workspaces I’m a member of','Workspaces I collaborate in']);
 assert.deepEqual(browseWorkspaces(d).map(r=>r.name),['Lucky Ampalayohan Vibes','Work Management','KPI','APSGroup of Companies']);
 assert.deepEqual(browseWorkspaces(d,{tab:'owner'}).map(r=>r.id),[owned]);
 assert.deepEqual(browseWorkspaces(d,{tab:'collaborator'}).map(r=>r.id),[collab]);
 assert.deepEqual(browseWorkspaces(d,{tab:'recent'}).map(r=>r.id),[current,owned,collab]);
 assert.deepEqual(browseWorkspaces(d,{query:'APS'}).map(r=>r.id),[outside]);
 assert.deepEqual(browseWorkspaces(d,{filters:{privacy:['open']}}).map(r=>r.id),[owned,collab]);
 assert.deepEqual(browseWorkspaces(d,{filters:{membership:['owner','collaborator'],privacy:['open']}}).map(r=>r.id),[owned,collab]);
 assert.deepEqual(browseWorkspaces(d,{tab:'nope',filters:{membership:['<x>']}}).length,4);
});
test('sidebar switcher: Workspace header, tile trigger and admin-only add button',()=>{
 const d=normalizeWorkspaceDirectory(raw(),scope);
 const admin=renderWorkspaceSwitcher({id:current,name:'Work Management'},{directory:d});
 assert.match(admin,/<span class="ws-m-head-title">Workspace<\/span>/);
 assert.match(admin,/data-action="ws-m-more"/);
 assert.match(admin,/data-action="ws-m-search"/);
 assert.match(admin,/data-action="ws01-open"[^>]*aria-haspopup="dialog" aria-expanded="false"/);
 assert.match(admin,/class="ws-m-avatar ws-m-avatar-xs ws-m-tone-\d+"/);
 assert.match(admin,/data-action="ws-m-create" aria-label="Add workspace"/);
 const member=normalizeWorkspaceDirectory(raw({isAdmin:false,rows:raw().rows.filter(r=>r.isMember)}),scope);
 assert.doesNotMatch(renderWorkspaceSwitcher({id:current,name:'Work Management'},{directory:member}),/ws-m-create/);
 assert.doesNotMatch(renderWorkspaceSwitcher({id:current,name:'Work Management'}),/ws-m-create/);
 // A directory from another workspace scope never enables the button.
 assert.doesNotMatch(renderWorkspaceSwitcher({id:owned,name:'Other'},{directory:d}),/ws-m-create/);
 const hostile=renderWorkspaceSwitcher({id:current,name:'<img src=x onerror=1>'},{directory:d});
 assert.doesNotMatch(hostile,/<img/);
 assert.doesNotMatch(admin,/style=/);
});
test('workspace tiles are stable and need no inline style',()=>{
 assert.equal(workspaceTone(current),workspaceTone(current));
 assert.ok(workspaceTone('x')>=0&&workspaceTone('x')<16);
 assert.equal(workspaceInitial(' lucky'),'L');
 assert.equal(workspaceInitial(''),'W');
 const css=readFileSync('frontend/workspace-monday.css','utf8');
 for(let i=0;i<16;i++)assert.match(css,new RegExp('\\.ws-m-tone-'+i+'\\{--ws-m-color:#'));
});
test('membership catalog fallback keeps working before the migration is applied',()=>{
 const catalog=normalizeServerWorkspaceCatalog({schemaVersion:1,userId:actor,activeWorkspaceId:current,rows:[
  {id:current,name:'Work Management',relation:'member',privacy:'closed',active:true},
  {id:owned,name:'Lucky',relation:'owner',privacy:'open',active:false}]},scope);
 const d=directoryFromMemberCatalog(catalog,scope);
 assert.equal(d.status,'SIGNED_DIRECTORY');
 assert.equal(d.isAdmin,false);
 assert.equal(d.canCreate,false);
 assert.equal(d.compatibility,true);
});
const signedApi=(rpc)=>({
 auth:{userId:actor,getVerifiedUser:async()=>({id:actor})},
 api:{context:async()=>({user_id:actor,workspace_id:current,profile:{status:'active'}}),rpc}
});
test('lifecycle directory reads wm_ws_mgmt_directory and falls back only when it is not deployed',async()=>{
 const calls=[];
 let client=new WorkspaceLifecycleClient(signedApi(async name=>{calls.push(name);return raw();}));
 assert.equal((await client.directory(current)).isAdmin,true);
 assert.deepEqual(calls,['wm_ws_mgmt_directory']);
 calls.length=0;
 client=new WorkspaceLifecycleClient(signedApi(async name=>{
  calls.push(name);
  if(name==='wm_ws_mgmt_directory')throw Object.assign(Error('missing'),{status:404,code:'PGRST202'});
  return {schemaVersion:1,userId:actor,activeWorkspaceId:current,rows:[{id:current,name:'WM',relation:'member',privacy:'closed',active:true}]};
 }));
 const fallback=await client.directory(current);
 assert.deepEqual(calls,['wm_ws_mgmt_directory','wm_ws01_list']);
 assert.equal(fallback.canCreate,false);
 client=new WorkspaceLifecycleClient(signedApi(async()=>{throw Object.assign(Error('denied'),{status:403});}));
 await assert.rejects(client.directory(current),/denied/);
});
test('lifecycle enter uses wm_ws_mgmt_enter and verifies the server context afterwards',async()=>{
 let ctx=current;const calls=[];
 const client=new WorkspaceLifecycleClient({
  auth:{userId:actor,getVerifiedUser:async()=>({id:actor})},
  api:{context:async()=>({user_id:actor,workspace_id:ctx,profile:{status:'active'}}),
   rpc:async(name,args)=>{calls.push([name,args]);ctx=outside;
    return {schemaVersion:1,workspaceId:outside,previousWorkspaceId:current,switched:true,joined:true};}}
 });
 const receipt=await client.enter(outside,current);
 assert.equal(receipt.joined,true);
 assert.deepEqual(calls,[['wm_ws_mgmt_enter',{p_workspace_id:outside,p_expected_workspace_id:current}]]);
 ctx=current;
 const stuck=new WorkspaceLifecycleClient({...signedApi(async()=>({schemaVersion:1,workspaceId:outside,previousWorkspaceId:current,switched:true}))});
 await assert.rejects(stuck.enter(outside,current),/was not observed/);
 await assert.rejects(client.enter(outside,owned),/Stale workspace context/);
});
test('lifecycle pin and update validate their receipts',async()=>{
 const client=new WorkspaceLifecycleClient(signedApi(async(name,args)=>name==='wm_ws_mgmt_pin'?
  {schemaVersion:1,workspaceId:args.p_workspace_id,pinned:args.p_pinned}:
  {schemaVersion:1,workspaceId:args.p_workspace_id,name:args.p_name,privacy:args.p_privacy,updated:true}));
 assert.deepEqual(await client.pin(owned,true),{workspaceId:owned,pinned:true});
 assert.equal((await client.update({workspaceId:owned,name:' Renamed ',privacy:'open'})).name,'Renamed');
 await assert.rejects(client.update({workspaceId:owned,name:'<x>',privacy:'open'}),/Invalid workspace settings/);
 const liar=new WorkspaceLifecycleClient(signedApi(async()=>({schemaVersion:1,workspaceId:owned,name:'Other',privacy:'open',updated:true})));
 await assert.rejects(liar.update({workspaceId:owned,name:'Renamed',privacy:'open'}),/update receipt/);
});
test('migration: admin-only creation, join-on-open for admins, grants and audit',()=>{
 const sql=readFileSync('supabase/migrations/20261229200000_cp_ws_mgmt_01_monday_workspaces.sql','utf8');
 assert.match(sql,/p\.platform_role = 'admin_general_manager'/);
 assert.match(sql,/lower\(btrim\(a\.role\)\) = 'admin'/);
 assert.doesNotMatch(sql,/apsyntra_crm_effective_role/,'the personal-workspace CRM Admin must not count');
 assert.match(sql,/REVOKE EXECUTE ON FUNCTION public\.wm_ws01_create\(text, text, uuid\) FROM authenticated;/);
 for(const fn of ['wm_ws_mgmt_directory()','wm_ws_mgmt_enter(uuid, uuid)','wm_ws_mgmt_create(text, text, uuid)','wm_ws_mgmt_update(uuid, text, text)','wm_ws_mgmt_pin(uuid, boolean)']){
  assert.ok(sql.includes('REVOKE ALL ON FUNCTION public.'+fn+' FROM PUBLIC, anon, authenticated;'),fn);
  assert.ok(sql.includes('GRANT EXECUTE ON FUNCTION public.'+fn+' TO authenticated;'),fn);
 }
 assert.match(sql,/IF NOT private\.ws_mgmt_is_admin\(v_actor\) THEN\s+RAISE EXCEPTION 'Foreign workspace selection denied'/);
 assert.match(sql,/RAISE EXCEPTION 'Stale workspace context' USING ERRCODE = '40001';[\s\S]*INSERT INTO public\.workspace_members/);
 assert.match(sql,/v_receipt := public\.wm_ws01_select\(p_workspace_id, p_expected_workspace_id\);/);
 assert.match(sql,/'workspace\.admin_joined'/);
 assert.doesNotMatch(sql,/GRANT (SELECT|INSERT|UPDATE|DELETE) ON/i);
 assert.match(sql,/SELECT c\.actor_id, c\.workspace_id, max\(coalesce\(c\.updated_at, now\(\)\)\)[\s\S]*?GROUP BY c\.actor_id, c\.workspace_id\s+ON CONFLICT \(user_id, workspace_id\) DO UPDATE/);
 assert.match(sql,/^BEGIN;/m);
 assert.match(sql,/^COMMIT;/m);
});
test('stylesheet is bundled and CSP-safe; app wires the new panels',()=>{
 const manifest=readFileSync('scripts/priority5-style-manifest.mjs','utf8');
 const bundle=readFileSync('frontend/apsyntra-styles.bundle.css','utf8');
 const css=readFileSync('frontend/workspace-monday.css','utf8');
 const ui=readFileSync('frontend/workspace-ui.js','utf8');
 const app=readFileSync('frontend/app.js','utf8');
 assert.match(manifest,/"frontend\/workspace-monday\.css"/);
 assert.ok(bundle.includes('/* frontend/workspace-monday.css */'));
 assert.match(css,/html\[data-aps-monday-theme="dark"\]\{/);
 assert.match(css,/var\(--aps-font-heading/);
 assert.match(css,/var\(--aps-font-body/);
 assert.doesNotMatch(ui,/\bstyle\s*=\s*["']/);
 assert.match(ui,/sheet\.insertRule\('body > \.ws-m-layer #ws-m-floating\{left:'/);
 for(const action of ['ws01-open','ws-m-more','ws-m-create','ws-m-browse','ws-m-settings'])
  assert.ok(app.includes("case '"+action+"':"),action);
 assert.match(app,/async function refreshWorkspaceDirectory\(\)/);
 const data=readFileSync('frontend/data.js','utf8');
 assert.match(data,/'wm_ws01_list','wm_ws_mgmt_directory',/);
 assert.match(data,/name==='wm_ws01_select'\|\|name==='wm_ws_mgmt_enter'/);
});
