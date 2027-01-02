/** Keep a pending FuelTrack idempotency key across same-tab page reloads.
 * Only a compact payload fingerprint and opaque key are stored locally.
 * The pending entry is removed after the signed readback verifies the request.
 */
const STORAGE_KEY='apsyntra:fueltrack:v3:pending-submissions:v1';
const MAX_PENDING=100;
const STORAGE_ERROR='FuelTrack cannot safely save the submission recovery key in this tab. Your inputs are retained. Restore browser session storage and retry from this same tab.';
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
 if(!storage||typeof storage.getItem!=='function')throw new Error(STORAGE_ERROR);
 try{
  const raw=storage.getItem(STORAGE_KEY);
  const parsed=raw===null?[]:JSON.parse(raw);
  if(!Array.isArray(parsed)||parsed.length>MAX_PENDING||!parsed.every(validEntry))
   throw new Error('Invalid stored recovery keys');
  return parsed;
 }catch{throw new Error(STORAGE_ERROR);}
}
function writeEntries(storage,entries){
 try{
  const raw=JSON.stringify(entries);
  storage.setItem(STORAGE_KEY,raw);
  if(storage.getItem(STORAGE_KEY)!==raw)throw new Error('Recovery key readback mismatch');
 }catch{throw new Error(STORAGE_ERROR);}
}
function submissionScope({userId,workspaceId,boardId}){
 return [boardId,workspaceId,userId].join('|');
}

export function getFuelTrackSubmissionKey({
 fingerprint,userId,workspaceId,boardId,storage,createId,expectedKey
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
 // An in-memory pending identity must never silently become a different key.
 if(expectedKey!==undefined&&existing?.key!==expectedKey)throw new Error(STORAGE_ERROR);
 if(existing)return {fingerprint,key:existing.key,scope};
 if(entries.length>=MAX_PENDING)
  throw new Error('Too many unresolved FuelTrack submissions in this tab. Reconcile an earlier request before creating another.');
 const key=createId();
 if(typeof key!=='string'||!UUID.test(key))
  throw new TypeError('Invalid FuelTrack idempotency key.');
 writeEntries(activeStorage,[...entries,{scope,fingerprintKey:keyFingerprint,key}]);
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
 try{
  const entries=readEntries(activeStorage);
  const next=entries.filter(entry=>
   !(entry.scope===scope&&entry.fingerprintKey===keyFingerprint&&entry.key===key));
  if(next.length===entries.length)return false;
  writeEntries(activeStorage,next);
  return true;
 }catch{return false;}
}
