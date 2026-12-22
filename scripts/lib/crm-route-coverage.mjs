/** Coverage diagnostics only: a function not invoked in sampled routes is NOT
 * proof that its module can be removed. Top-level effects and export users
 * still need manual dependency review before any lazy-load experiment.
 */
function modulePath(url,origin){
  try{
    const parsed=new URL(url);
    if(parsed.origin!==origin||!parsed.pathname.startsWith('/APSYNTRACRM/frontend/')||!/\.m?js$/.test(parsed.pathname))return null;
    return parsed.pathname.slice('/APSYNTRACRM/'.length);
  }catch{return null;}
}
function unionLength(intervals){
  let end=0,total=0;
  for(const [start,stop] of intervals.sort((a,b)=>a[0]-b[0]||a[1]-b[1])){
    if(stop<=end)continue;
    total+=stop-Math.max(start,end);
    end=stop;
  }
  return total;
}
export function summarizeRouteCoverage(scripts,resources,origin){
  const modules=new Map();
  const row=path=>{
    if(!modules.has(path))modules.set(path,{path,encoded:0,decoded:0,requests:0,reportedFunctions:0,calledFunctions:0,uncalledSourceUnits:0});
    return modules.get(path);
  };
  for(const resource of resources){
    const path=modulePath(resource.url,origin);
    if(!path)continue;
    const r=row(path);
    r.requests++;
    r.encoded+=resource.encoded||0;
    r.decoded+=resource.decoded||0;
  }
  for(const script of scripts){
    const path=modulePath(script.url,origin);
    if(!path)continue;
    const r=row(path);
    const ranges=script.functions.map(fn=>({name:fn.functionName,range:fn.ranges[0]})).filter(fn=>fn.range);
    const end=Math.max(0,...ranges.map(fn=>fn.range.endOffset));
    // Exclude V8's synthetic module/script wrapper, not nested anonymous bodies.
    const functions=ranges.filter(({name,range})=>!(name===''&&range.startOffset===0&&range.endOffset===end));
    r.reportedFunctions+=functions.length;
    r.calledFunctions+=functions.filter(fn=>fn.range.count>0).length;
    r.uncalledSourceUnits+=unionLength(functions.filter(fn=>fn.range.count===0).map(({range})=>[range.startOffset,range.endOffset]));
  }
  return [...modules.values()].sort((a,b)=>b.encoded-a.encoded||a.path.localeCompare(b.path));
}
export function aggregateRouteCoverage(samples){
  const modules=new Map();
  for(const sample of samples){
    for(const phase of ['cold','warm']){
      for(const row of sample[phase]){
        if(!modules.has(row.path))modules.set(row.path,{path:row.path,coldFetches:0,coldSampleCount:0,coldReportedFunctions:0,coldCalls:0,warmFetches:0,warmCalls:0,maxColdEncoded:0,maxColdDecoded:0,maxColdUncalledSourceUnits:0});
        const m=modules.get(row.path);
        if(phase==='cold'){
          m.coldFetches+=row.requests;
          m.coldSampleCount++;
          m.coldReportedFunctions=Math.max(m.coldReportedFunctions,row.reportedFunctions);
          m.coldCalls+=row.calledFunctions;
          m.maxColdEncoded=Math.max(m.maxColdEncoded,row.encoded);
          m.maxColdDecoded=Math.max(m.maxColdDecoded,row.decoded);
          m.maxColdUncalledSourceUnits=Math.max(m.maxColdUncalledSourceUnits,row.uncalledSourceUnits);
        }else{
          m.warmFetches+=row.requests;
          m.warmCalls+=row.calledFunctions;
        }
      }
    }
  }
  const ranked=[...modules.values()].sort((a,b)=>b.maxColdEncoded-a.maxColdEncoded||a.path.localeCompare(b.path));
  const withReportedUncalled=ranked.filter(m=>m.coldFetches>0&&m.coldReportedFunctions>0&&m.coldCalls===0);
  const noReportedFunction=ranked.filter(m=>m.coldFetches>0&&m.coldReportedFunctions===0);
  return {sampleCount:samples.length,uniqueModulePaths:ranked.length,
    coldFetchedButNoInvokedReportedFunctionCount:withReportedUncalled.length,
    coldFetchedWithoutReportedFunctionCount:noReportedFunction.length,
    candidatePaths:withReportedUncalled.slice(0,40),
    largestColdModules:ranked.slice(0,25)};
}
