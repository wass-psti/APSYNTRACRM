import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtempSync,writeFileSync,mkdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {assetIdentity,createStaticImportReader,summarizeModuleChain,aggregateChainSamples} from './crm-startup-request-chain.mjs';
const origin='https://127.0.0.1:1234',basePath='/APSYNTRACRM';
const asset=path=>assetIdentity(origin+basePath+'/frontend/'+path,origin,basePath);
const row=(path,request,response,end,initiators=[])=>({...asset(path),request,response,end,initiators,encoded:100,status:200,protocol:'h2',failed:false,initiatorType:'script'});
test('module identities distinguish cache-key variants but never expose API queries',()=>{
  assert.notEqual(asset('feature.js?v=one').key,asset('feature.js?v=two').key);
  assert.equal(asset('feature.js?v=one').path,'frontend/feature.js');
  assert.doesNotMatch(asset('feature.js?v=secret').key,/secret/);
  assert.equal(assetIdentity(origin+'/rest/v1/rpc/private?secret=1',origin,basePath),null);
  assert.equal(assetIdentity('https://example.com/APSYNTRACRM/frontend/a.js',origin,basePath),null);
});
test('only preboot responses count; observed initiator beats static alternative and no overlap is summed',()=>{
  const a=row('app.js',20,40,80),b=row('lib.js?v=a',55,65,100,[a.key]),c=row('lib.js?v=b',60,70,105),d=row('leaf.js',78,90,130,[b.key]),later=row('optional.js',140,150,170);
  const staticMap=new Map([[a.key,[b.key,c.key]],[c.key,[d.key]]]);
  const result=summarizeModuleChain([a,b,c,d,later],{entryMs:135,readImports:r=>staticMap.get(r.key)||[]});
  assert.equal(result.requestCount,4);assert.equal(result.peakConcurrentRequests,4);assert.equal(result.idleWithinFetchWindowMs,0);
  assert.deepEqual(result.lastChains[0].map(r=>r.path),['frontend/app.js','frontend/lib.js','frontend/leaf.js']);
  assert.equal(result.lastChains[0].at(-1).parent.basis,'observed-initiator');
  assert.equal(result.rows.find(r=>r.key===c.key).parent.basis,'single-static-importer');
  assert.deepEqual(result.duplicatePaths,[{path:'frontend/lib.js',identities:2}]);
  assert.ok(!JSON.stringify(result).includes('https://'));
});
test('source reader resolves only static relative frontend imports',()=>{
  const dir=mkdtempSync(join(tmpdir(),'crm-chain-unit-'));mkdirSync(join(dir,'frontend'));
  try{
    writeFileSync(join(dir,'frontend/app.js'),`import {x} from './a.js?v=1'; export * from './b.js'; import('./lazy.js');`);
    const read=createStaticImportReader(dir,origin,basePath);
    assert.deepEqual(read(asset('app.js')),[asset('a.js?v=1').key,asset('b.js').key]);
  }finally{rmSync(dir,{recursive:true,force:true});}
});
test('aggregate requires six matched baseline pairs and preserves distinct stages',()=>{
  const samples=Array.from({length:6},(_,round)=>['direct-origin','intercept-all'].map(mode=>({role:'Requestor',route:'Overview',round,mode,readyMs:100,entryMs:50,lastScriptMs:40,scriptCpuMs:5,prebootLongTaskMs:0,prebootTransferredBytes:100,warmMs:30,chain:{requestCount:1,peakConcurrentRequests:1,fetchWindowMs:30,idleWithinFetchWindowMs:0,observedParentCount:0,staticParentCount:0,duplicatePaths:[],lastResponseMs:40,lastChains:[[{path:'frontend/app.js',request:10,end:40}]]}}))).flat();
  assert.equal(aggregateChainSamples(samples).sampleCount,12);
  const reference=aggregateChainSamples(samples.filter(s=>s.mode==='intercept-all'),{referenceOnly:true});
  assert.equal(reference.sampleCount,6);assert.ok(!reference.groups[0]['direct-origin']);assert.ok(!reference.groups[0].pairedDirectMinusInterceptMs);
  assert.throws(()=>aggregateChainSamples(samples.slice(0,-1)),/Six baseline pairs/);
});
