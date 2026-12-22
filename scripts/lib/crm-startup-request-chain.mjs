/** Loopback diagnostic only. Record public frontend module identities and timings,
 * never headers, tokens, API request URLs, response bodies or signed record IDs. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve,sep} from 'node:path';
import ts from 'typescript';
const round=n=>Math.round(n*10)/10;
const median=values=>{const s=[...values].sort((a,b)=>a-b);return s.length%2?s[(s.length-1)/2]:(s[s.length/2-1]+s[s.length/2])/2;};

export function assetIdentity(url,origin,basePath='/APSYNTRACRM') {
  try {
    const u=new URL(url);
    if(u.origin!==origin||!u.pathname.startsWith(basePath+'/frontend/')||!/[.]m?js$/.test(u.pathname))return null;
    const path=u.pathname.slice(basePath.length+1);
    // Hash the query to distinguish browser module identities without logging it.
    const key=path+(u.search?'?'+createHash('sha256').update(u.search).digest('hex').slice(0,16):'');
    return {path,key,url:u.href};
  }catch{return null;}
}
function initiatorCandidates(initiator,origin,basePath){
  const result=[];
  const add=url=>{const asset=assetIdentity(url,origin,basePath);if(asset&&!result.includes(asset.key))result.push(asset.key);};
  add(initiator?.url);
  for(let stack=initiator?.stack;stack;stack=stack.parent)
    for(const frame of stack.callFrames||[])add(frame.url);
  return result;
}
export function collectModuleRequests(cdp,{origin,basePath}){
  const rows=new Map(); let documentStart=null;
  cdp.on('Network.requestWillBeSent',event=>{
    if(documentStart===null&&event.type==='Document'&&new URL(event.request.url).origin===origin)documentStart=event.timestamp;
    const asset=assetIdentity(event.request.url,origin,basePath);
    if(!asset)return;
    rows.set(event.requestId,{...asset,request:event.timestamp,initiators:initiatorCandidates(event.initiator,origin,basePath),
      initiatorType:event.initiator?.type??'unknown',response:null,end:null,encoded:null,protocol:null,failed:false});
  });
  cdp.on('Network.responseReceived',event=>{
    const row=rows.get(event.requestId);if(!row)return;
    row.response=event.timestamp;row.protocol=event.response.protocol;row.status=event.response.status;
  });
  cdp.on('Network.loadingFinished',event=>{
    const row=rows.get(event.requestId);if(!row)return;
    row.end=event.timestamp;row.encoded=event.encodedDataLength;
  });
  cdp.on('Network.loadingFailed',event=>{const row=rows.get(event.requestId);if(row)row.failed=true;});
  return {finish(navigationStart){
    assert.ok(Number.isFinite(documentStart),'Document request timestamp missing');
    assert.ok(Number.isFinite(navigationStart)&&Math.abs(navigationStart-documentStart)<0.25,'Chrome monotonic clock did not align');
    const ms=value=>value===null?null:round((value-navigationStart)*1000);
    return [...rows.values()].map(r=>({...r,request:ms(r.request),response:ms(r.response),end:ms(r.end)}));
  }};
}

// Build the import map once, from the actual checkout and generated host files.
// A static import may nominate a possible parent, not prove browser causality.
export function createStaticImportReader(root,origin,basePath){
 const cache=new Map();
 return row=>{
    if(cache.has(row.key))return cache.get(row.key);
    const file=resolve(root,row.path);
    assert.ok(file.startsWith(resolve(root,'frontend')+sep),'Frontend-only source');
    const ast=ts.createSourceFile(row.path,readFileSync(file,'utf8'),ts.ScriptTarget.Latest,true);
    const children=[];
    for(const node of ast.statements){
      if(!(ts.isImportDeclaration(node)||ts.isExportDeclaration(node))||!node.moduleSpecifier||!ts.isStringLiteral(node.moduleSpecifier))continue;
      if(!node.moduleSpecifier.text.startsWith('.'))continue;
      const child=assetIdentity(new URL(node.moduleSpecifier.text,row.url).href,origin,basePath);
      if(child)children.push(child.key);
    }
    cache.set(row.key,children);return children;
 };
}
export function summarizeModuleChain(raw,{entryMs,readImports}){
  const completed=raw.filter(row=>row.end!==null&&row.end<=entryMs+2&&!row.failed&&row.status===200);
  assert.ok(completed.length>0,'No preboot module network responses observed');
  const byKey=new Map();
  for(const r of completed){if(!byKey.has(r.key)||byKey.get(r.key).request>r.request)byKey.set(r.key,r);}
  const imports=new Map();
  for(const r of byKey.values())for(const child of readImports(r)){
    if(!imports.has(child))imports.set(child,[]);imports.get(child).push(r.key);
  }
  const parentOf=row=>{
    const eligible=key=>{const p=byKey.get(key);return p&&p.key!==row.key&&p.request<row.request;};
    const observed=row.initiators.find(eligible);
    if(observed)return {key:observed,basis:'observed-initiator'};
    const possible=(imports.get(row.key)||[]).filter(eligible).map(k=>byKey.get(k)).filter(p=>p.response!==null&&p.response<=row.request+2).sort((a,b)=>b.response-a.response);
    return possible.length?{key:possible[0].key,basis:possible.length===1?'single-static-importer':'possible-static-importer',alternatives:possible.length}:null;
  };
  const clean=({url,initiators,...row})=>({...row,parent:parentOf({url,initiators,...row})});
  const rows=[...byKey.values()].map(clean);
  const cleanByKey=new Map(rows.map(row=>[row.key,row]));
  const chain=leaf=>{
    const trace=[];let row=leaf;
    while(row){trace.push({key:row.key,path:row.path,request:row.request,response:row.response,end:row.end,parent:row.parent});row=row.parent?cleanByKey.get(row.parent.key):null;}
    return trace.reverse();
  };
  const latest=[...rows].sort((a,b)=>b.end-a.end).slice(0,5);
  const pathCounts=new Map();for(const row of rows)pathCounts.set(row.path,(pathCounts.get(row.path)||0)+1);
  const events=rows.flatMap(r=>[{at:r.request,change:1},{at:r.end,change:-1}]).sort((a,b)=>a.at-b.at||b.change-a.change);
  let active=0,peak=0,idleMs=0,previous=events[0].at;
  for(const event of events){if(active===0)idleMs+=event.at-previous;active+=event.change;peak=Math.max(peak,active);previous=event.at;}
  assert.equal(active,0,'Module request intervals must finish');
  return {rows,requestCount:rows.length,encodedTransferBytes:rows.reduce((sum,r)=>sum+(r.encoded||0),0),
    peakConcurrentRequests:peak,fetchWindowMs:round(events.at(-1).at-events[0].at),idleWithinFetchWindowMs:round(idleMs),
    lastResponseMs:latest[0].end,observedParentCount:rows.filter(r=>r.parent?.basis==='observed-initiator').length,
    staticParentCount:rows.filter(r=>r.parent?.basis.includes('static-importer')).length,
    duplicatePaths:[...pathCounts].filter(([,n])=>n>1).map(([path,identities])=>({path,identities})),
    lastChains:latest.map(chain)};
}

export function aggregateChainSamples(samples,{referenceOnly=false}={}){
  const observed=samples.filter(s=>s.mode===(referenceOnly?'intercept-all':'direct-origin'));
  assert.ok(observed.length>=6,'Selected diagnostic samples required');
  const groups=[];
  for(const identity of new Set(samples.map(s=>s.role+' / '+s.route))){
    const group=samples.filter(s=>s.role+' / '+s.route===identity);
    const result={identity};
    for(const mode of referenceOnly?['intercept-all']:['intercept-all','direct-origin']){
      const arm=group.filter(s=>s.mode===mode);assert.equal(arm.length,6,'Six baseline pairs per group required');
      result[mode]=Object.fromEntries(['readyMs','entryMs','lastScriptMs','scriptCpuMs','prebootLongTaskMs','prebootTransferredBytes'].map(k=>[k,round(median(arm.map(s=>s[k])))]));
      result[mode].requestCount=round(median(arm.map(s=>s.chain.requestCount)));
      for(const key of ['peakConcurrentRequests','fetchWindowMs','idleWithinFetchWindowMs'])result[mode][key]=round(median(arm.map(s=>s.chain[key])));
      result[mode].medianWarmMs=round(median(arm.map(s=>s.warmMs)));
    }
    if(!referenceOnly){
    const deltas=[];
    for(const round of new Set(group.map(s=>s.round))){
      const a=group.find(s=>s.round===round&&s.mode==='intercept-all'),b=group.find(s=>s.round===round&&s.mode==='direct-origin');
      assert.ok(a&&b,'Every diagnostic round must have both modes');
      deltas.push({ready:b.readyMs-a.readyMs,entry:b.entryMs-a.entryMs});
    }
    assert.equal(deltas.length,6);
    result.pairedDirectMinusInterceptMs={ready:round(median(deltas.map(d=>d.ready))),entry:round(median(deltas.map(d=>d.entry)))};
    }
    groups.push(result);
  }
  const late=new Map();
  for(const sample of observed)for(const path of new Set(sample.chain.lastChains.map(chain=>chain.at(-1).path))){
    const leaf=sample.chain.lastChains.find(chain=>chain.at(-1).path===path).at(-1);
    const a=late.get(path)||{path,occurrences:0,ends:[],starts:[]};a.occurrences++;a.ends.push(leaf.end);a.starts.push(leaf.request);late.set(path,a);
  }
  const lastModules=[...late.values()].sort((a,b)=>b.occurrences-a.occurrences).slice(0,12).map(a=>({path:a.path,occurrences:a.occurrences,medianRequestMs:round(median(a.starts)),medianEndMs:round(median(a.ends))}));
  const longest=observed.reduce((a,b)=>a.chain.lastResponseMs>b.chain.lastResponseMs?a:b);
  return {sampleCount:samples.length,groups,lastModules,medianObservedParentCount:round(median(observed.map(s=>s.chain.observedParentCount))),
    medianStaticParentCount:round(median(observed.map(s=>s.chain.staticParentCount))),
    medianDuplicatePaths:round(median(observed.map(s=>s.chain.duplicatePaths.length))),
    slowestObservedSample:{role:longest.role,route:longest.route,round:longest.round,lastChains:longest.chain.lastChains.slice(0,3)}};
}
