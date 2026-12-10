import test from 'node:test';
import assert from 'node:assert/strict';
import {createTradeLinkReactHostSync} from '../tradelink-react-host.js';

function fixture(){
 const root={hidden:true};
 const fallback={hidden:false};
 const container={
  isConnected:true,
  dataset:{},
  querySelector(selector){
   if(selector==='[data-tradelink-react-root]')return root;
   if(selector==='[data-tradelink-react-fallback]')return fallback;
   return null;
  }
 };
 return {root,fallback,container};
}

const auth={isSignedIn:true,userId:'user-1'};
const baseArgs=(container,props={})=>({
 container,auth,api:{},userId:'user-1',workspaceId:'workspace-1',
 props:{
  documentId:'doc-1',selectedRevision:2,
  revisions:[{revision:2}],canManage:false,busy:false,...props
 }
});

test('TradeLink host mounts once, updates props and restores the fallback on disposal',async()=>{
 const {root,fallback,container}=fixture();
 let mounts=0;
 let updates=0;
 let disposals=0;
 const sync=createTradeLinkReactHostSync({
  load:async()=>({mountTradeLinkReactHost(){}}),
  mount:(module,target,runtime,props)=>{
   mounts++;
   assert.equal(target,root);
   assert.equal(runtime.workspace.workspaceId,'workspace-1');
   assert.equal(props.documentId,'doc-1');
   return {
    ready:Promise.resolve(true),
    update(){updates++;},
    dispose(){disposals++;}
   };
  }
 });
 assert.equal(await sync(baseArgs(container)),true);
 assert.equal(root.hidden,false);
 assert.equal(fallback.hidden,true);
 assert.equal(container.dataset.tradelinkReactState,'ready');
 await sync(baseArgs(container,{busy:true}));
 assert.equal(mounts,1);
 assert.equal(updates,1);
 await sync({container:null});
 assert.equal(disposals,1);
 assert.equal(root.hidden,true);
 assert.equal(fallback.hidden,false);
});

test('TradeLink host ignores a late bundle after the route has been disposed',async()=>{
 const {container}=fixture();
 let resolveBundle;
 let mounts=0;
 const sync=createTradeLinkReactHostSync({
  load:()=>new Promise(resolve=>{resolveBundle=resolve;}),
  mount:()=>{mounts++;return {ready:Promise.resolve(true),dispose(){}};}
 });
 const pending=sync(baseArgs(container));
 await sync({container:null});
 resolveBundle({mountTradeLinkReactHost(){}});
 assert.equal(await pending,false);
 assert.equal(mounts,0);
});

test('TradeLink host retains the static fallback when the React bundle fails',async()=>{
 const {root,fallback,container}=fixture();
 const sync=createTradeLinkReactHostSync({
  load:async()=>{throw new Error('bundle unavailable');}
 });
 assert.equal(await sync(baseArgs(container)),false);
 assert.equal(root.hidden,true);
 assert.equal(fallback.hidden,false);
 assert.equal(container.dataset.tradelinkReactState,'fallback');
});
