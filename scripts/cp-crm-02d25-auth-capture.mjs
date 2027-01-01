/** Disposable functional fixture only. Seal exact complete request IDs at the last observed browser boundary. */
const ids=(values,key)=>values.map(x=>x[key]);
function valid(list){return list.every(x=>typeof x==='string'&&/^ctx-\d+$/.test(x))&&new Set(list).size===list.length;}
function same(a,b){return a.length===b.length&&a.every(x=>b.includes(x));}
export async function captureCompleteAuthEvidence({readOrigins,readCalls,readResponses,now=Date.now,wait=ms=>new Promise(r=>setTimeout(r,ms)),timeoutMs=15000}){
 const started=now();let attempts=0,prior=null,last=null;
 for(;;){
  ++attempts;
  const remaining=timeoutMs-(now()-started);if(remaining<=0)throw Error('auth identity completion timed out '+JSON.stringify(last));
  let timer;let boundary;
  try{boundary=await Promise.race([readOrigins(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('auth identity browser observation timed out '+JSON.stringify(last))),remaining);})]);}
  finally{clearTimeout(timer);}
  // Copy only after the awaited browser observation. The three arrays must refer
  // to the same complete set of unique request IDs; no late event is dropped.
  const calls=structuredClone(readCalls()),origins=structuredClone(boundary.origins),responses=structuredClone(readResponses());
  const c=ids(calls.filter(x=>x.rpc==='wm_auth_access_context'),'qaRpcId'),o=ids(origins,'id'),r=ids(responses,'id');
  last={calls,origins,responses,boundary:{started,observedAt:boundary.at,observedMono:boundary.mono,route:boundary.route,sealedAt:now(),attempts,requestIds:c,originIds:o,responseIds:r}};
  if(![c,o,r].every(valid))throw Error('invalid/duplicate auth identity '+JSON.stringify(last));
  // Reject impossible identities once both native receipt and origin are present:
  // unmatched IDs stay pending only until the explicit bound; the strict
  // existing causal matcher still checks actual status/body/scope afterwards.
  if(c.length>0&&same(c,o)&&same(c,r)){
   if(prior&&same(prior,c)&&now()-started<=timeoutMs)return last;
   prior=c;
  }else prior=null;
  if(now()-started>=timeoutMs)throw Error('auth identity completion timed out '+JSON.stringify(last));
  await wait(10);
 }
}
