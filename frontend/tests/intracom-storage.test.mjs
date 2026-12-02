import test from 'node:test';
import assert from 'node:assert/strict';
import {createDemoStorage} from '../apps/Intracom/storage.js';
import {createFixtures} from '../apps/Intracom/fixtures.js';
import {changeThread} from '../apps/Intracom/domain.js';
function memory(){const data=new Map();return {getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};}
const state=()=>({threads:createFixtures(),notifications:[],nextId:7,drafts:{},preferences:{}});
test('synthetic state round trips and account namespaces stay separate',()=>{
  const storage=memory(), a=createDemoStorage(storage,'a'), b=createDemoStorage(storage,'b'), value=state();
  value.drafts['demo-1']={title:'Synthetic draft'};
  value.notifications.push({id:1,read:false});
  assert.equal(a.save(value),true);
  assert.deepEqual(a.load(),{...value,version:1});
  assert.equal(b.load(),null);
  assert.equal(createDemoStorage(storage,'').save(value),false);
});
test('unavailable or invalid storage falls back without throwing',()=>{
  const broken=createDemoStorage({getItem(){throw Error('blocked');},setItem(){throw Error('quota');}},'a');
  assert.equal(broken.load(),null);assert.equal(broken.save(state()),false);
  const storage=memory();storage.setItem('intracom-demo:v1:a','{"version":2}');
  assert.equal(createDemoStorage(storage,'a').load(),null);
});
test('priority changes preserve thread identity and reject invalid values',()=>{
  const t=createFixtures()[0], actor='demo-1';
  const updated=changeThread(t,{action:'update',priority:'High'},{actor});
  assert.equal(updated.priority,'High');assert.equal(updated.id,t.id);
  assert.equal(updated.history.length,t.history.length+1);
  assert.throws(()=>changeThread(t,{action:'update',priority:'Invalid'},{actor}),/priority/);
});
