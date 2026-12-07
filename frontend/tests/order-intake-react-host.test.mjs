import test from 'node:test';
import assert from 'node:assert/strict';
import {createOrderIntakeRegistryHost} from '../order-intake-react-host.js';
function fixture(){
 const attributes=new Map(),markers=new Set();
 const container={isConnected:true,innerHTML:'native fallback',
  querySelector:selector=>markers.has(selector)?{}:null,
  setAttribute:(name,value)=>attributes.set(name,value),removeAttribute:name=>attributes.delete(name),markers};
 const model={partial:false};
 const props={container,route:{section:'all-orders'},model,auth:{isSignedIn:true,userId:'fixture-user'},
  api:{},userId:'fixture-user',workspaceId:'fixture-workspace'};
 return {container,attributes,markers,props};
}
test('lazy loading, synchronous mount, idempotency and disposal',async()=>{
 const {container,attributes,markers,props}=fixture();let loads=0,mounts=0,disposals=0;
 const host=createOrderIntakeRegistryHost({loadHost:async()=>{
  loads++;return {mountOrderIntakeHost(element,received){
   assert.equal(received.model,props.model);markers.add('[data-oi-react-table]');mounts++;
   element.innerHTML='react output';
   return {dispose:()=>disposals++};
  }};
 }});
 assert.equal(host.mount(props),false);
 assert.deepEqual(await Promise.all([host.prepare(),host.prepare()]),[true,true]);
 assert.equal(loads,1);assert.equal(host.mount(props),true);
 assert.equal(attributes.get('data-oi-react-root'),'true');assert.equal(host.mount(props),true);
 assert.equal(mounts,1);host.dispose();host.dispose();assert.equal(disposals,1);
 assert.equal(attributes.has('data-oi-react-root'),false);assert.equal(container.innerHTML,'native fallback');
});
test('partial, unsigned, workflow and disconnected states retain native rendering',async()=>{
 const {container,props}=fixture();let mounts=0;
 const host=createOrderIntakeRegistryHost({loadHost:async()=>({mountOrderIntakeHost(){mounts++;return {dispose(){}};}})});
 await host.prepare();
 assert.equal(host.mount({...props,model:{partial:true}}),false);
 assert.equal(host.mount({...props,auth:{isSignedIn:false,userId:'fixture-user'}}),false);
 assert.equal(host.mount({...props,route:{section:'workflow'}}),false);
 container.isConnected=false;assert.equal(host.mount(props),false);assert.equal(mounts,0);
 assert.equal(container.innerHTML,'native fallback');
});
test('failed React rendering restores the native fallback',async()=>{
 const {container,props,attributes}=fixture();
 const host=createOrderIntakeRegistryHost({loadHost:async()=>({mountOrderIntakeHost(){throw Error('synthetic render failure');}})});
 await host.prepare();assert.equal(host.mount(props),false);
 assert.equal(container.innerHTML,'native fallback');assert.equal(attributes.has('data-oi-react-root'),false);
});
test('failed bundle loading leaves the native presentation available',async()=>{
 const {container,props}=fixture();
 const host=createOrderIntakeRegistryHost({loadHost:async()=>{throw Error('bundle unavailable');}});
 assert.equal(await host.prepare(),false);assert.equal(host.mount(props),false);
 assert.equal(container.innerHTML,'native fallback');
});
