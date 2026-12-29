/** Keep a pending FuelTrack idempotency key across same-tab page reloads.
 * Only a compact payload fingerprint and opaque key are stored locally.
 * The pending entry is removed after the signed readback verifies the request.
 */
const STORAGE_KEY='apsyntra:fueltrack:v3:pending-submissions:v1';
const MAX_PENDING=100;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function fingerprintKey(value){
 let hash=14695981039346656037n;
 for(let index=0;index<value.length;index++){
  hash^=BigInt(value.charCodeAt(index));
  hash=BigInt.asUintN(64,hash*1099511628211n);
 }
 return hash.toString(16).padStart(16,'0')+':'+value.length;
}
function resolveStorage(storage){
 if(storage!==undefined)return storage;
 try{return globalThis.sessionStorage;}catch{return null;}
}
function validEntry(entry){
 return !!entry&&typeof entry.scope==='string'&&entry.scope.length<=512&&
  typeof entry.fingerprintKey==='string'&&entry.fingerprintKey.length<=40&&
  typeof entry.key==='string'&&UUID.test(entry.key);
}
function readEntries(storage){
 if(!storage||typeof storage.getItem!=='function')return [];
 try{
  const parsed=JSON.parse(storage.getItem(STORAGE_KEY)||'[]');
  return Array.isArray(parsed)?parsed.filter(validEntry).slice(-MAX_PENDING):[];
 }catch{return [];}
}
function submissionScope({userId,workspaceId,boardId}){
 return [boardId,workspaceId,userId].join('|');
}

export function getFuelTrackSubmissionKey({
 fingerprint,userId,workspaceId,boardId,storage,createId
}={}){
 if(typeof fingerprint!=='string'||!fingerprint||
  typeof userId!=='string'||!userId||
  typeof workspaceId!=='string'||!workspaceId||
  typeof boardId!=='string'||!boardId||
  typeof createId!=='function')
  throw new TypeError('Invalid FuelTrack submission identity.');
 const scope=submissionScope({userId,workspaceId,boardId});
 const keyFingerprint=fingerprintKey(fingerprint);
 const activeStorage=resolveStorage(storage);
 const entries=readEntries(activeStorage);
 const existing=entries.find(entry=>
  entry.scope===scope&&entry.fingerprintKey===keyFingerprint);
 if(existing)return {fingerprint,key:existing.key,scope};

 const key=createId();
 if(typeof key!=='string'||!UUID.test(key))
  throw new TypeError('Invalid FuelTrack idempotency key.');
 const next=entries.filter(entry=>
  !(entry.scope===scope&&entry.fingerprintKey===keyFingerprint));
 next.push({scope,fingerprintKey:keyFingerprint,key});
 if(activeStorage&&typeof activeStorage.setItem==='function'){
  try{activeStorage.setItem(STORAGE_KEY,JSON.stringify(next.slice(-MAX_PENDING)));}catch{}
 }
 return {fingerprint,key,scope};
}

export function clearFuelTrackSubmissionKey({
 fingerprint,userId,workspaceId,boardId,key,storage
}={}){
 if(typeof fingerprint!=='string'||!fingerprint||
  typeof userId!=='string'||!userId||
  typeof workspaceId!=='string'||!workspaceId||
  typeof boardId!=='string'||!boardId||
  typeof key!=='string'||!UUID.test(key))return false;
 const scope=submissionScope({userId,workspaceId,boardId});
 const keyFingerprint=fingerprintKey(fingerprint);
 const activeStorage=resolveStorage(storage);
 const entries=readEntries(activeStorage);
 const next=entries.filter(entry=>
  !(entry.scope===scope&&entry.fingerprintKey===keyFingerprint&&entry.key===key));
 if(next.length===entries.length)return false;
 if(activeStorage&&typeof activeStorage.setItem==='function'){
  try{
   if(next.length)activeStorage.setItem(STORAGE_KEY,JSON.stringify(next));
   else if(typeof activeStorage.removeItem==='function')activeStorage.removeItem(STORAGE_KEY);
   else activeStorage.setItem(STORAGE_KEY,'[]');
  }catch{}
 }
 return true;
}

/** Replace a stale pending key after the server confirms it replays a terminal
 * request. This preserves retry idempotency while allowing a new request with
 * identical details after the earlier request has completed or been rejected.
 */
export function replaceFuelTrackSubmissionKey({
 fingerprint,userId,workspaceId,boardId,storage,createId
}={}){
 if(typeof fingerprint!=='string'||!fingerprint||
  typeof userId!=='string'||!userId||
  typeof workspaceId!=='string'||!workspaceId||
  typeof boardId!=='string'||!boardId||
  typeof createId!=='function')
  throw new TypeError('Invalid FuelTrack submission identity.');
 const key=createId();
 if(typeof key!=='string'||!UUID.test(key))
  throw new TypeError('Invalid FuelTrack idempotency key.');
 const scope=submissionScope({userId,workspaceId,boardId});
 const keyFingerprint=fingerprintKey(fingerprint);
 const activeStorage=resolveStorage(storage);
 const entries=readEntries(activeStorage).filter(entry=>
  !(entry.scope===scope&&entry.fingerprintKey===keyFingerprint));
 const next=[...entries,{scope,fingerprintKey:keyFingerprint,key}].slice(-MAX_PENDING);
 if(activeStorage&&typeof activeStorage.setItem==='function'){
  try{activeStorage.setItem(STORAGE_KEY,JSON.stringify(next));}catch{}
 }
 return {fingerprint,key,scope};
}

/** Only completed and rejected requests are terminal for repeat submission.
 * Approved and refueling_done requests must retain their original idempotency key.
 */
export function isFuelTrackTerminalRequestState(state){
 return state==='completed'||state==='rejected';
}
