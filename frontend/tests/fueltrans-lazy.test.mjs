import test from 'node:test';
import assert from 'node:assert/strict';
import {createLazyFuelTransSync} from '../fueltrans-lazy.js';
import {readFileSync} from 'node:fs';
const deferred=()=>{let resolve,reject;const promise=new Promise((res,rej)=>{resolve=res;reject=rej});return {promise,resolve,reject}};
const flush=async()=>{for(let i=0;i<8;i++)await Promise.resolve();};
const container=()=>({isConnected:true,textContent:'',attrs:{},setAttribute(k,v){this.attrs[k]=v}});
test('does not load optional FuelTrans feature for default routes, logout or signed startup',async()=>{
 let loads=0;const actions=[];
 const sync=createLazyFuelTransSync({load:()=>{loads++;return Promise.resolve({syncFuelTrans:x=>actions.push(x)})}});
 sync({container:null});sync({container:null});await flush();
 assert.equal(loads,0);assert.deepEqual(actions,[]);
});
test('first feature visit imports once, retains options, and closes synchronously thereafter',async()=>{
 let loads=0;const received=[];const holder=container();
 const sync=createLazyFuelTransSync({load:()=>{loads++;return Promise.resolve({syncFuelTrans:opts=>received.push(opts)})}});
 const options={container:holder,workspaceId:'synthetic',boardId:'synthetic',auth:{},api:{}};
 sync(options);await flush();assert.equal(loads,1);assert.deepEqual(received,[options]);
 sync({container:null});assert.equal(received.at(-1).container,null);
 sync(options);assert.equal(loads,1);assert.equal(received.at(-1),options);
});
test('stale workspace/board/route cannot mount after a pending import',async()=>{
 const promise=deferred();let loads=0;const calls=[];
 const sync=createLazyFuelTransSync({load:()=>{loads++;return promise.promise}});
 const first=container(),next=container();
 sync({container:first,workspaceId:'workspace-a'});
 sync({container:null});
 sync({container:next,workspaceId:'workspace-b'});
 await flush();assert.equal(loads,1);
 promise.resolve({syncFuelTrans:opts=>calls.push(opts)});await flush();
 assert.equal(calls.length,1);assert.equal(calls[0].workspaceId,'workspace-b');
 sync({container:null});assert.equal(calls.at(-1).container,null);
});
test('disconnected container and rejected imports do not resurrect stale content',async()=>{
 const wait=deferred(),calls=[];const holder=container();
 const sync=createLazyFuelTransSync({load:()=>wait.promise});
 sync({container:holder});holder.isConnected=false;
 await flush();wait.resolve({syncFuelTrans:opts=>calls.push(opts)});await flush();
 assert.deepEqual(calls,[]);
 const rejected=deferred(),other=container();
 const syncFailure=createLazyFuelTransSync({load:()=>rejected.promise});
 syncFailure({container:other});await flush();rejected.reject(Error('private URL and credential'));
 await flush();assert.equal(other.attrs.role,'alert');
 assert.equal(other.textContent,'FuelTrans could not load. Reload the page to retry.');
 assert.doesNotMatch(other.textContent,/credential|private URL/);
});
test('embedded FuelTrans refresh preserves active editing and disposes its refresh listener',()=>{
 const native=readFileSync('frontend/fueltrans-native.js','utf8');
 const app=readFileSync('frontend/fueltrans/app.js','utf8');
 const client=readFileSync('frontend/fueltrans/supabase-client.js','utf8');
 assert.match(native,/if\(refresh\)mounted\.refresh\(\)/);
 assert.match(native,/base=null/);
 assert.match(native,/const appBase=base\|\|/);
 assert.match(native,/location\.hash===appBase/);
 assert.match(native,/location\.hash\.startsWith\(appBase\+'/);
 assert.match(native,/if\(!container\.contains\(mounted\.element\)\)container\.append\(mounted\.element\)/);
 assert.match(native,/root\.dispatchEvent\(new Event\('apsyntra:refresh'\)\)/);
 assert.match(app,/root\.addEventListener\('apsyntra:refresh',refreshFromHost\)/);
 assert.match(app,/const previousRoute=state\.route/);
 assert.match(app,/const retainCurrentView=previousRoute===route&&root\.childElementCount>0/);
 assert.match(app,/const showLoading=\(\)=>\{if\(!retainCurrentView\)skeleton\(\);\}/);
 assert.match(app,/showLoading\(\);await ticketList\('queue',revision\)/);
 assert.match(app,/focused\?\.matches\?\.\('input,textarea,select,\[contenteditable="true"\]'\)/);
 assert.match(app,/dirtyControlTracker\.hasDirtyControls\(\)/);
 assert.doesNotMatch(app,/control\.value!==control\.defaultValue/);
 assert.match(app,/dirtyControlTracker\.dispose\(\)/);
 assert.match(app,/removeEventListener\('apsyntra:refresh',refreshFromHost\)/);
 assert.match(client,/if\(method!=='GET'&&parsed\.pathname\.startsWith\('\/rest\/v1\/'\)/);
});
test('source integrates feature-only dynamic imports and preserves signed access checks',()=>{
 const app=readFileSync('frontend/app.js','utf8');
 assert.match(app,/import \{syncFuelTrans\} from '\.\/fueltrans-lazy\.js(?:\?v=[^']+)?'/);
 assert.doesNotMatch(app,/from '\.\/fueltrans-native\.js'/);
 assert.doesNotMatch(app,/from '\.\/board-import-ui\.js'/);
 assert.doesNotMatch(app,/from '\.\/board-operational-qa\.js'/);
 assert.match(app,/const \{openBoardImportWizard\}=await import\('\.\/board\/import\/import-ui\.js\?v=cp-board-import-sync-01-20261115-cp-form-dismissal-01a-cp-board-import-parity-01c-cp-board-import-parity-01d1-cp-board-import-parity-01d2-cp-board-column-types-16-cp-board-import-parity-01d4-hierarchy-cp-board-import-hierarchy-default-01-cp-board-import-xls-01-cp-board-import-padded-identifiers-01-cp-board-import-native-formula-01-cp-board-import-native-doc-01'\)/);
 assert.match(app,/const \{runTwelveBoardQa\}=await import\('\.\/board\/acceptance\/operational-qa\.js'\)/);
 assert.match(app,/if\(state\.boardId!==selected\|\|routeBoard\(\)!==selected\|\|/);
 assert.match(app,/syncFuelTrans\(\{container:null\}\)/);
});


test('sidebar navigation does not load a feature or cross an unmounted scope',async()=>{
 let loads=0;
 let mounted=null;
 const feature=options=>{mounted=options.container?options.workspaceId:null;};
 feature.navigate=({workspaceId,route})=>mounted!==null&&workspaceId===mounted&&route==='tickets';
 const sync=createLazyFuelTransSync({load:()=>{loads++;return Promise.resolve({syncFuelTrans:feature});}});
 const target={workspaceId:'test-workspace',route:'tickets'};
 assert.equal(sync.navigate(target),false);assert.equal(loads,0);
 sync({container:container(),workspaceId:target.workspaceId});
 await flush();
 assert.equal(sync.navigate(target),true);assert.equal(loads,1);
 assert.equal(sync.navigate({...target,workspaceId:'old-workspace'}),false);
 assert.equal(sync.navigate({...target,route:'users'}),false);
 sync({container:null});assert.equal(sync.navigate(target),false);
});
