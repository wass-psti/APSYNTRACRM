import test from 'node:test';
import assert from 'node:assert/strict';
import {scheduleBoardGeometry} from '../board/presentation/layout-frame.js';
import {defaultBoardGroupCollapsed,reconcileBoardGroupPreferences} from '../board/preferences/group-state-client.js';

function frames(){
 const pending=new Map();let id=0;
 return {
  requestAnimationFrame(fn){pending.set(++id,fn);return id;},
  cancelAnimationFrame(n){pending.delete(n);},
  count:()=>pending.size,
  flush(){const callbacks=[...pending.values()];pending.clear();for(const fn of callbacks)fn(1);}
 };
}
test('all Board geometry reads precede dependent writes in one frame',()=>{
 const win=frames(),order=[];
 for(const key of ['window','rail','pin-a','pin-b']){
  scheduleBoardGeometry(win,key,()=>{order.push('read '+key);return ()=>order.push('write '+key);});
 }
 assert.equal(win.count(),1);
 win.flush();
 assert.deepEqual(order,['read window','read rail','read pin-a','read pin-b','write window','write rail','write pin-a','write pin-b']);
 assert.equal(win.count(),0);
});
test('same-surface geometry coalesces and departing scopes cancel',()=>{
 const win=frames(),order=[];
 const cancelOld=scheduleBoardGeometry(win,'rail',()=>{throw Error('superseded')});
 const cancel=scheduleBoardGeometry(win,'rail',()=>()=>order.push('rail'));
 cancelOld();assert.equal(win.count(),1);
 scheduleBoardGeometry(win,'pin',()=>()=>order.push('pin'));
 cancel();win.flush();assert.deepEqual(order,['pin']);
 const cancelLast=scheduleBoardGeometry(win,'stale',()=>{throw Error('departed')});
 cancelLast();assert.equal(win.count(),0);win.flush();
});
test('independent documents have independent frame queues',()=>{
 const a=frames(),b=frames(),order=[];
 scheduleBoardGeometry(a,'rail',()=>()=>order.push('a'));
 scheduleBoardGeometry(b,'rail',()=>()=>order.push('b'));
 b.flush();assert.deepEqual(order,['b']);a.flush();assert.deepEqual(order,['b','a']);
});
test('initial verified group defaults retain revision without redrawing',()=>{
 for(const count of [2,6]){
  const groups=Array.from({length:count},(_,i)=>({id:'g'+i}));
  const collapsed=new Map(),revisions=new Map(),keyFor=id=>'scope:'+id;
  const preferences=groups.map(g=>({group_id:g.id,collapsed:defaultBoardGroupCollapsed(groups,g.id),revision:3}));
  assert.equal(reconcileBoardGroupPreferences(groups,preferences,{keyFor,collapsed,revisions}),false);
  for(const g of preferences){assert.equal(collapsed.get(keyFor(g.group_id)),g.collapsed);assert.equal(revisions.get(keyFor(g.group_id)),3);}
  assert.equal(reconcileBoardGroupPreferences(groups,[{...preferences[0],revision:4}],{keyFor,collapsed,revisions}),false);
  assert.equal(revisions.get('scope:g0'),4);
  assert.equal(reconcileBoardGroupPreferences(groups,[{...preferences[0],collapsed:true,revision:5}],{keyFor,collapsed,revisions}),true);
  assert.equal(collapsed.get('scope:g0'),true);
  assert.equal(reconcileBoardGroupPreferences(groups,[{group_id:'foreign',collapsed:true,revision:7}],{keyFor,collapsed,revisions}),false);
  assert.equal(collapsed.has('scope:foreign'),false);
 }
});
