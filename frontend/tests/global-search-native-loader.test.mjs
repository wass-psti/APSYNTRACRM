import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createLazyNativeSearchProvider} from '../global-search-native-loader.js';

const alice={userId:'alice',workspaceId:'operations'};
const bob={userId:'bob',workspaceId:'operations'};
function deferred(){
 let resolve,reject;
 const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});
 return {promise,resolve,reject};
}
function fixture({loadModule,read}={}){
 let scope=alice;
 const calls={loads:0,registries:0,queries:[]};
 const module={providers:true};
 const provider=createLazyNativeSearchProvider({
  loadModule:()=>{
   calls.loads++;
   return loadModule?loadModule(module):Promise.resolve(module);
  },
  createRegistry:value=>{
   assert.equal(value,module);
   calls.registries++;
   return {search:async(query,context)=>{
    calls.queries.push({query,context});
    return read?read(query,context):{results:[query]};
   }};
  },
  isCurrent:other=>scope?.userId===other.userId&&scope?.workspaceId===other.workspaceId
 });
 return {provider,calls,module,setScope:value=>{scope=value;}};
}
test('does not load code or create a provider until the palette is explicitly used',async()=>{
 const {provider,calls,module}=fixture();
 assert.deepEqual(calls,{loads:0,registries:0,queries:[]});
 const one=provider.prepare(),two=provider.prepare();
 assert.equal(one,two);
 assert.equal(await one,module);
 assert.deepEqual(calls,{loads:1,registries:0,queries:[]},'preparing the palette must not read signed data');
 const [first,second]=await Promise.all([provider.search('pump',alice),provider.search('tool',alice)]);
 assert.deepEqual(first,{results:['pump']});
 assert.deepEqual(second,{results:['tool']});
 assert.equal(calls.loads,1);
 assert.equal(calls.registries,1);
 assert.equal(calls.queries.length,2);
});
test('rejects a stale signed request before any module load',async()=>{
 const {provider,calls}=fixture();
 await assert.rejects(provider.search('pump',bob),/scope changed/);
 assert.deepEqual(calls,{loads:0,registries:0,queries:[]});
});
test('does not start signed reads if identity changes while the module loads',async()=>{
 const gate=deferred();
 const {provider,calls,setScope}=fixture({loadModule:module=>gate.promise.then(()=>module)});
 const pending=provider.search('pump',alice);
 setScope(bob);
 gate.resolve();
 await assert.rejects(pending,/scope changed/);
 assert.deepEqual(calls,{loads:1,registries:0,queries:[]});
 assert.deepEqual(await provider.search('tool',bob),{results:['tool']});
 assert.equal(calls.loads,1);
 assert.equal(calls.registries,1);
});
test('discards a response that arrived after workspace or identity transition',async()=>{
 const gate=deferred(),entered=deferred();
 const {provider,calls,setScope}=fixture({read:async()=>{entered.resolve();return gate.promise;}});
 const pending=provider.search('pump',alice);
 await entered.promise;
 setScope({...alice,workspaceId:'finance'});
 gate.resolve({results:['old signed response']});
 await assert.rejects(pending,/scope changed/);
 assert.equal(calls.queries.length,1);
});
test('reuses code but creates new registry for each signed workspace scope',async()=>{
 const {provider,calls,setScope}=fixture();
 await provider.search('pump',alice);
 setScope(bob);
 await provider.search('pump',bob);
 setScope({...bob,workspaceId:'other'});
 await provider.search('pump',{...bob,workspaceId:'other'});
 assert.equal(calls.loads,1);
 assert.equal(calls.registries,3);
});
test('isolates rejected module load from the next explicit search attempt',async()=>{
 let first=true;
 const {provider,calls}=fixture({loadModule:module=>{
  if(first){first=false;return Promise.reject(new Error('load failed'));}
  return Promise.resolve(module);
 }});
 await assert.rejects(provider.prepare(),/load failed/);
 assert.deepEqual(await provider.search('pump',alice),{results:['pump']});
 assert.equal(calls.loads,2);
 assert.equal(calls.registries,1);
});
test('shell imports the heavy native provider only dynamically and guards saved record reads',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 assert.doesNotMatch(app,/^import[^;]+from '\.\/global-search-native-apps\.js/m);
 assert.match(app,/loadModule:\(\)=>import\('\.\/global-search-native-apps\.js\?v=/);
 assert.match(app,/onOpen:\(\)=>\{void nativeSearchProvider\.prepare\(\)\.catch/);
 assert.match(app,/db\.searchWorkspaceContent\(query,40\),\s+nativeSearchProvider\.search\(query,scope\)/);
 assert.match(app,/if\(!globalSearchScopeCurrent\(scope\)\)return \[\];/);
 const pending=app.slice(app.indexOf('async function openPendingNativeSearchRecord'),app.indexOf('function showNativeSearchRecord'));
 const saved=app.slice(app.indexOf('async function openSavedApplicationRecord'),app.indexOf('// One controller for legacy'));
 for(const route of [pending,saved]){
  assert.match(route,/await nativeSearchProvider\.prepare\(\);\s+if\(!current\(\)\).+?\n\s+const record=await readNativeSearchRecordDetail/s);
  assert.match(route,/showNativeSearchRecord\(record,[^,]+,renderNativeSearchRecordDetail/);
 }
});
