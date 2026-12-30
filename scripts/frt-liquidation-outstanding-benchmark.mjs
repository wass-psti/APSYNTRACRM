/** Pre-registered disposable PostgreSQL gate for correctness repair. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const receipts=readFileSync(process.argv[2],'utf8').trim().split(/\r?\n/).map(line=>JSON.parse(line));
const paths=['Finance','Requestor'],pages=[1,100,2000],variants=['baseline','candidate'];
const rounds=7; // Initial warmup + six comparable alternating pairs.
const byKey=new Map();
for(const r of receipts){
 assert.ok(paths.includes(r.path)&&pages.includes(r.page)&&variants.includes(r.variant)&&Number.isInteger(r.round)&&r.round>=0&&r.round<rounds);
 assert.ok(Number.isFinite(r.ms)&&r.ms>=0);
 assert.equal(r.rows,r.page);assert.equal(r.matching,10000);
 assert.equal(r.outstanding,r.variant==='candidate'?r.page:0);
 assert.match(r.digest,/^[0-9a-f]{32}$/);
 const key=[r.path,r.page,r.round,r.variant].join('|');
 assert.ok(!byKey.has(key),'Duplicate measured exposure '+key);
 byKey.set(key,r);
}
assert.equal(byKey.size,paths.length*pages.length*rounds*variants.length);
const median=values=>{const sorted=[...values].sort((a,b)=>a-b);return (sorted[2]+sorted[3])/2;};
// Nearest-rank p95 across six paired observations is the maximum.
const p95=values=>Math.max(...values);
const within=(prior,next,relative,absolute)=>next-prior<=absolute||next<=prior*(1+relative);
const results=[];
for(const path of paths)for(const page of pages){
 const baseline=[],candidate=[];
 for(let round=0;round<rounds;round++){
  const a=byKey.get([path,page,round,'baseline'].join('|')),b=byKey.get([path,page,round,'candidate'].join('|'));
  assert.ok(a&&b,'Missing comparable pair');
  assert.equal(a.digest,b.digest,'Existing signed response differed at '+path+' / '+page+' / '+round);
  if(round){baseline.push(a.ms);candidate.push(b.ms);}
 }
 const a={median:median(baseline),p95:p95(baseline)},b={median:median(candidate),p95:p95(candidate)};
 const medianPass=within(a.median,b.median,.15,5),p95Pass=within(a.p95,b.p95,.25,10);
 results.push({path,page,baseline:a,candidate:b,medianPass,p95Pass,pairs:baseline.map((ms,i)=>({baseline:ms,candidate:candidate[i]}))});
}
console.log('CP_FRT_OUTSTANDING_POSTGRES_BENCHMARK',JSON.stringify({population:10000,warmupPairs:1,measuredPairs:6,results}));
assert.ok(results.every(result=>result.medianPass&&result.p95Pass),
 'Outstanding register performance gate failed (median +15% or +5ms, p95 +25% or +10ms); hold release and retain paired evidence.');
console.log('PASS exact signed register response parity and bounded page performance under PostgreSQL.');
