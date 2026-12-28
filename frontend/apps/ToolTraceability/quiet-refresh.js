// Read limits match the existing signed list contracts, not an export or full reload.
export const QUIET_LIMITS=Object.freeze({tools:200,requests:200,myRequests:50,personnel:200});
export function quietSnapshotFits(snapshot){
 return Object.entries(QUIET_LIMITS).every(([key,limit])=>Array.isArray(snapshot?.[key])&&snapshot[key].length<=limit);
}
export function sameProjection(a,b){
 if(Object.is(a,b))return true;
 if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
 const keys=Object.keys(a);
 return keys.length===Object.keys(b).length&&keys.every(key=>Object.hasOwn(b,key)&&sameProjection(a[key],b[key]));
}
export function completeQuietPage(page,limit){
 if(!page||!Array.isArray(page.items)||!Number.isSafeInteger(page.total)||page.total<0)
  throw Error('Invalid Tool Traceability quiet page');
 if(page.total>limit)return null;
 if(page.items.length!==page.total||page.cursor!=null||
    page.items.some(row=>typeof row?.id!=='string'||!row.id)||new Set(page.items.map(row=>row.id)).size!==page.total)
  throw Error('Incomplete Tool Traceability quiet page');
 return page.items;
}
export function validateSelfPolicy(policy,previous){
 const groups=['sections','actions','actionLimits'];
 if(!['ADMIN','LOGISTICS','USER','VIEWER'].includes(policy?.role)||!Number.isSafeInteger(policy.version)||policy.version<0||
 groups.some(group=>!policy[group]||!previous?.[group]||typeof policy[group]!=='object'||Array.isArray(policy[group])||
   Object.keys(policy[group]).length!==Object.keys(previous[group]).length||
   Object.keys(previous[group]).some(key=>typeof policy[group][key]!=='boolean')))
  throw Error('Invalid signed Tool Traceability self policy');
 return policy;
}
export function quietDenied(error){
 return [401,403].includes(error?.status)||['42501','28000'].includes(error?.code);
}
