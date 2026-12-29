import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {matchesQuery,orderApplications,parseAppOrder,accountMenuMarkup} from '../shell-navigation.js';

const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const memoryStorage=()=>{const map=new Map();return {getItem:k=>map.has(k)?map.get(k):null,setItem:(k,v)=>map.set(k,String(v)),removeItem:k=>map.delete(k),map};};

test('sidebar search matches every word, ignoring case and accents',()=>{
 assert.equal(matchesQuery('TimeTracker','time'),true);
 assert.equal(matchesQuery('Paseo de Lomboy','lomboy paseo'),true);
 assert.equal(matchesQuery('Alex P. Señagan board','senagan'),true);
 assert.equal(matchesQuery('Fund Tracker','fuel'),false);
 assert.equal(matchesQuery('Anything','   '),true);
});

test('saved app order wins, unknown keys are dropped and new apps keep default order',()=>{
 const defaults=['#/a','#/b','#/c','#/d'];
 assert.deepEqual(orderApplications(defaults,null),defaults);
 assert.deepEqual(orderApplications(defaults,['#/c','#/a']),['#/c','#/a','#/b','#/d']);
 assert.deepEqual(orderApplications(defaults,['#/gone','#/d','#/d']),['#/d','#/a','#/b','#/c']);
});

test('workspace app order comes only from a valid signed server response',()=>{
 const ws='11111111-1111-4111-8111-111111111111';
 const ok={contract:'apsyntra-app-order-v1',workspaceId:ws,order:['#/time-tracker','#/fund-tracker','#/time-tracker'],canEdit:true};
 assert.deepEqual(parseAppOrder(ok,ws),{workspaceId:ws,order:['#/time-tracker','#/fund-tracker'],canEdit:true});
 assert.equal(parseAppOrder({...ok,workspaceId:'other'},ws),null,'another workspace is ignored');
 assert.equal(parseAppOrder({...ok,contract:'x'},ws),null);
 assert.equal(parseAppOrder(null,ws),null);
 assert.deepEqual(parseAppOrder({...ok,order:['javascript:alert(1)','#/ok',7,'#/UPPER']},ws).order,['#/ok']);
 assert.equal(parseAppOrder({...ok,canEdit:'true'},ws).canEdit,false,'only a literal true grants editing');
});
test('only administrators can drag; order is shared, never stored per browser',()=>{
 const nav=read('../shell-navigation.js'),app=read('../app.js');
 assert.doesNotMatch(nav,/localStorage|aps\.sidebar\.appOrder/);
 assert.match(nav,/const editable = \(sidebar\) => sidebar\?\.dataset\.appOrderEditable === 'true'/);
 assert.match(nav,/!editable\(link\.closest\('\.aps-sidebar'\)\)\) return;/);
 assert.match(nav,/new CustomEvent\('aps:app-order-change'/);
 assert.doesNotMatch(nav,/reset\.textContent = 'Reset'/);
 assert.match(app,/db\.rpc\('apsyntra_app_order_read',\{p_workspace_id:workspace\}\)/);
 assert.match(app,/db\.rpc\('apsyntra_app_order_set',\{p_workspace_id:workspace,p_routes:routes\}\)/);
 assert.match(app,/previous\.canEdit!==true/);
 assert.match(app,/data-app-order-editable="\$\{state\.appOrder\?\.workspaceId===state\.context\?\.workspace_id&&state\.appOrder\.canEdit===true\?'true':'false'\}"/);
 const sql=readFileSync(new URL('../../supabase/migrations/20261208024100_cp_shell_04_workspace_app_order.sql',import.meta.url),'utf8');
 assert.match(sql,/public\.apsyntra_role_is_admin\(\) IS DISTINCT FROM TRUE/);
 assert.match(sql,/REVOKE ALL ON private\.apsyntra_workspace_app_order FROM PUBLIC, anon, authenticated/);
 assert.match(sql,/GRANT EXECUTE ON FUNCTION public\.apsyntra_app_order_set\(uuid, text\[\]\) TO authenticated/);
});
test('top bar keeps workspace and theme controls in the account menu and exposes visible global search',()=>{
 const app=read('../app.js'),monday=read('../monday-inspired-ui.js');
 assert.doesNotMatch(app,/ws01-topbar-launch/);
 const search=app.match(/<button type="button" class="aps-global-search-trigger" data-global-search-open[\s\S]*?<\/button>/)?.[0]||'';
 assert.ok(search,'The shared topbar must expose a global search button.');
 assert.doesNotMatch(search,/\shidden(?:\s|>)/);
 assert.match(search,/aria-label="Search APSYNTRA CRM"/);
 assert.match(search,/data-global-search-key/);
 assert.doesNotMatch(monday,/<button[^>]*data-aps-monday-theme-toggle/);
});

test('account menu offers profile, workspace, theme and Log Out with escaped identity',()=>{
 const html=accountMenuMarkup({name:'<Ana>',email:'ana@example.com',workspace:'Work & Ops',teams:false,avatarSrc:'',initials:'AN',theme:'dark'});
 assert.match(html,/role="menu" aria-label="Account"/);
 assert.match(html,/<strong>&lt;Ana&gt;<\/strong>/);
 assert.match(html,/Work &amp; Ops/);
 assert.match(html,/href="#\/settings"/);
 assert.doesNotMatch(html,/user-role-management/);
 assert.match(html,/data-account-theme="dark" aria-checked="true"/);
 assert.match(html,/data-account-theme="light" aria-checked="false"/);
 assert.match(html,/data-action="logout"[^>]*>[\s\S]*?<span>Log Out<\/span>/);
 assert.match(accountMenuMarkup({name:'A',teams:true,theme:'light'}),/href="#\/user-role-management"/);
});

test('shell: admin-only workspace creation, no top-bar invite or sign-out, avatar opens the account menu',()=>{
 const app=read('../app.js'),ws=read('../workspace-ui.js'),monday=read('../monday-inspired-ui.js');
 // CP-WS-MGMT-01 (2026-12-29): "Add workspace" returns for System Admins and
 // Admins only, from the server-computed directory flag.
 assert.doesNotMatch(ws,/data-ws01-action="create"/);
 assert.match(ws,/directory\.canCreate===true&&directory\.workspaceId===row\?\.id\?/);
 assert.match(ws,/session\.directory\.canCreate===true&&typeof session\.options\.lifecycle\?\.create==='function'/);
 assert.doesNotMatch(monday,/add\.dataset\.action\s*=\s*'new-board'/);
 assert.match(app,/class="avatar top-avatar"[^>]*aria-haspopup="menu"[^>]*data-account-menu-trigger/);
 assert.match(app,/data-app-order-scope=/);
 assert.match(monday,/mountSidebarTools\(app\)/);
 assert.match(monday,/mountAccountMenu\(app, \{getTheme: \(\) => theme, setTheme\}\)/);
});
