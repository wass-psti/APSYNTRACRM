import test from 'node:test';
import assert from 'node:assert/strict';
import {createFundTrackerRegistryHost} from '../fund-tracker-react-host.js';

function fixture(){
 const attributes=new Map();
 const container={isConnected:true,innerHTML:'native fallback',querySelector:()=>null,
  setAttribute:(name,value)=>attributes.set(name,value),removeAttribute:name=>attributes.delete(name)};
 const props={container,result:{status:'PASS'},model:{},auth:{isSignedIn:true,userId:'user'},api:{},userId:'user',workspaceId:'workspace'};
 return {container,attributes,props};
}

test('route-local bundle is lazy, concurrent preparation is shared and signed mount disposes once',async()=>{
 const {container,attributes,props}=fixture();
 let loads=0,mounts=0,disposals=0;
 const host=createFundTrackerRegistryHost({loadHost:async()=>{
  loads++;
  return {mountFundTrackerHost:(element,received)=>{
   assert.equal(received.model,props.model);
   mounts++;element.querySelector=()=>({});
   return {dispose:()=>disposals++};
  }};
 }});
 assert.equal(host.mount(props),false);
 assert.deepEqual(await Promise.all([host.prepare(),host.prepare()]),[true,true]);
 assert.equal(loads,1);
 assert.equal(host.mount(props),true);
 assert.equal(attributes.get('data-frt-react-root'),'true');
 assert.equal(host.mount(props),true);
 assert.equal(mounts,1);
 host.dispose();host.dispose();
 assert.equal(disposals,1);
 assert.equal(attributes.has('data-frt-react-root'),false);
 assert.equal(container.isConnected,true);
});
test('blocked, unsigned, busy and disconnected snapshots remain native',async()=>{
 const {container,props}=fixture();
 let mounts=0;
 const host=createFundTrackerRegistryHost({loadHost:async()=>({mountFundTrackerHost:()=>{mounts++;}})});
 await host.prepare();
 assert.equal(host.mount({...props,result:{status:'BLOCKED'}}),false);
 assert.equal(host.mount({...props,auth:{isSignedIn:false}}),false);
 assert.equal(host.mount({...props,busy:true}),false);
 container.isConnected=false;
 assert.equal(host.mount(props),false);
 assert.equal(mounts,0);
});
test('unavailable bundle retains native fallback',async()=>{
 const {container,props}=fixture();
 const host=createFundTrackerRegistryHost({loadHost:async()=>{throw Error('unavailable');}});
 assert.equal(await host.prepare(),false);
 assert.equal(host.mount(props),false);
 assert.equal(container.innerHTML,'native fallback');
});
