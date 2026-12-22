import test from 'node:test';
import assert from 'node:assert/strict';
import {summarizeRouteCoverage,aggregateRouteCoverage} from './crm-route-coverage.mjs';
const origin='https://127.0.0.1:1234';
const url=origin+'/APSYNTRACRM/frontend/report.js?v=fixture';
const f=(functionName,startOffset,endOffset,count)=>({functionName,ranges:[{startOffset,endOffset,count}]});
test('exclude wrapper, union nested uncalled ranges and exclude external scripts',()=>{
 const rows=summarizeRouteCoverage([
  {url,functions:[f('',0,100,1),f('outer',5,80,0),f('',12,22,0),f('called',81,95,3)]},
  {url:'https://not-local.invalid/APSYNTRACRM/frontend/a.js',functions:[f('x',0,5,1)]},
 ],[{url,encoded:30,decoded:100}],origin);
 assert.deepEqual(rows,[{path:'frontend/report.js',encoded:30,decoded:100,requests:1,reportedFunctions:3,calledFunctions:1,uncalledSourceUnits:75}]);
});
test('rank fetched paths with no invoked reported functions; distinguish missing evidence',()=>{
 const a=summarizeRouteCoverage([{url,functions:[f('',0,100,1),f('maybeLater',4,99,0)]}],
 [{url,encoded:35,decoded:100},{url:origin+'/APSYNTRACRM/frontend/side-effect.js',encoded:11,decoded:50}],origin);
 const b=summarizeRouteCoverage([{url,functions:[f('',0,100,0),f('maybeLater',4,99,1)]}],[],origin);
 const r=aggregateRouteCoverage([{cold:a,warm:b},{cold:a,warm:[]}]);
 assert.equal(r.coldFetchedButNoInvokedReportedFunctionCount,1);
 assert.equal(r.coldFetchedWithoutReportedFunctionCount,1);
 assert.equal(r.candidatePaths[0].warmCalls,1);
 assert.equal(r.candidatePaths[0].coldSampleCount,2);
 assert.equal(r.candidatePaths[0].maxColdEncoded,35);
});
