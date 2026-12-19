import test from 'node:test';
import assert from 'node:assert/strict';
import {createFundTrackerRegistrySolidHost} from '../fund-tracker-solid-host.js';
import {createOrderIntakeRegistryHost} from '../order-intake-react-host.js';
import {createMaterialRegistryHost} from '../material-sourcing-react-host.js';

const cases=[
 ['Fund Tracker',createFundTrackerRegistrySolidHost,'mountFundTrackerHost',n=>({result:{status:'PASS'},model:{rows:[n]},searchQuery:'saved'})],
 ['Order Intake',createOrderIntakeRegistryHost,'mountOrderIntakeHost',n=>({route:{section:'all-orders'},model:{rows:[n]}})],
 ['Material Sourcing',createMaterialRegistryHost,'mountMaterialRegistryHost',n=>({model:{automatic:true,projection:{scope:{workspaceId:'w'}},rows:[n]},filters:{search:'saved'}})]
];
for(const [name,create,mountName,props] of cases){
 test(name+' retains root across 20 unchanged refreshes and changed data',async()=>{
  let mounts=0,disposals=0;const updates=[];
  const host=create({loadHost:async()=>({[mountName]:()=>{mounts++;return {update:p=>{updates.push(p);return true;},dispose:()=>{disposals++;}};}})});
  const container={isConnected:true,innerHTML:'native',querySelector:()=>({}),setAttribute(){},removeAttribute(){}};
  const scope={container,auth:{isSignedIn:true,userId:'u'},api:{},userId:'u',workspaceId:'w'};
  assert.equal(await host.prepare(),true);
  assert.equal(host.mount({...scope,...props(1)}),true);
  for(let i=0;i<20;i++)assert.equal(host.mount({...scope,...props(1)}),true);
  assert.equal(updates.length,0);
  assert.equal(host.mount({...scope,...props(2)}),true);
  assert.equal(updates.length,1);
  assert.deepEqual(updates[0].model.rows,[2]);
  assert.equal(mounts,1);assert.equal(disposals,0);
  host.dispose();assert.equal(disposals,1);
 });
}
