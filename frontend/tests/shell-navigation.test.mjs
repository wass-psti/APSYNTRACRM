import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {matchesQuery,orderApplications,readAppOrder,writeAppOrder,accountMenuMarkup,APP_ORDER_PREFIX,SHELL_ICON_NAMES} from '../shell-navigation.js';
import {lucideNodes} from '../lucide-icons.js';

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

test('app order is stored per user and workspace scope and tolerates bad data',()=>{
 const storage=memoryStorage();
 assert.equal(readAppOrder(storage,'u:w'),null);
 assert.equal(writeAppOrder(storage,'u:w',['#/b','#/a']),true);
 assert.deepEqual(readAppOrder(storage,'u:w'),['#/b','#/a']);
 assert.equal(readAppOrder(storage,'u:other'),null);
 storage.setItem(APP_ORDER_PREFIX+'u:bad','{not json');
 assert.equal(readAppOrder(storage,'u:bad'),null);
 storage.setItem(APP_ORDER_PREFIX+'u:obj','{"a":1}');
 assert.equal(readAppOrder(storage,'u:obj'),null);
 writeAppOrder(storage,'u:w',null);
 assert.equal(readAppOrder(storage,'u:w'),null);
 const broken={getItem(){throw new Error('denied');},setItem(){throw new Error('denied');},removeItem(){}};
 assert.equal(readAppOrder(broken,'x'),null);
 assert.equal(writeAppOrder(broken,'x',['#/a']),false);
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

test('shell: no workspace creation, no top-bar invite or sign-out, avatar opens the account menu',()=>{
 const app=read('../app.js'),ws=read('../workspace-ui.js'),monday=read('../monday-inspired-ui.js');
 assert.doesNotMatch(ws,/data-ws01-action="create"/);
 assert.doesNotMatch(ws,/Add workspace/);
 assert.doesNotMatch(monday,/add\.dataset\.action\s*=\s*'new-board'/);
 assert.match(app,/class="avatar top-avatar"[^>]*aria-haspopup="menu"[^>]*data-account-menu-trigger/);
 assert.match(app,/data-app-order-scope=/);
 assert.match(monday,/mountSidebarTools\(app\)/);
 assert.match(monday,/mountAccountMenu\(app, \{getTheme: \(\) => theme, setTheme\}\)/);
});


test('shell navigation controls use canonical shared Lucide geometry',()=>{
 const source=read('../shell-navigation.js');
 assert.doesNotMatch(source,/const svg\s*=\s*\(path/);
 assert.match(source,/lucideSvgMarkup/);
 for(const [name,icon] of Object.entries(SHELL_ICON_NAMES)) assert.ok(lucideNodes(icon).length>0,name);
 assert.equal(SHELL_ICON_NAMES.grip,'grip-vertical');
 assert.equal(SHELL_ICON_NAMES.reorder,'arrow-up-down');
});
