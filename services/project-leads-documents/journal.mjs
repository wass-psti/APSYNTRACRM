import {open,readFile,readdir,rename,unlink,mkdir,stat} from "node:fs/promises";
import {resolve,isAbsolute,join} from "node:path";
import {randomUUID,createHash} from "node:crypto";

const keyPattern=/^(?:library_client|rfq|quote|pre_bid)\/[0-9a-f-]{36}\/[0-9a-f-]{36}$/;
const reasons=new Set(["upload-pending","storage-cleanup-failed","commit-outcome-unknown","put-outcome-unknown"]);
function validate(key){if(typeof key!=="string"||!keyPattern.test(key))throw Error("Invalid document journal key.");}
const filename=key=>createHash("sha256").update(key).digest("hex")+".json";
async function syncDirectory(path){const handle=await open(path,"r");try{await handle.sync();}finally{await handle.close();}}

// A single private processing deployment owns this directory on persistent storage.
// Journal entries contain object identifiers only, never document content or credentials.
// Record intent BEFORE the object PUT; a crash at any later stage leaves a record.
export async function createDocumentJournal(directory){
 if(typeof directory!=="string"||!isAbsolute(directory))throw Error("An absolute persistent journal directory is required.");
 const root=resolve(directory);
 await mkdir(root,{recursive:true,mode:0o700});
 const info=await stat(root);
 if(!info.isDirectory()||(info.mode&0o077)!==0)throw Error("Document journal directory must be private.");
 await syncDirectory(root);
 async function write(key,reason){
  validate(key);if(!reasons.has(reason))throw Error("Invalid journal reason.");
  const temporary=join(root,"."+randomUUID()+".tmp"),target=join(root,filename(key));
  const handle=await open(temporary,"wx",0o600);
  try{
   try{await handle.writeFile(JSON.stringify({key,reason,recordedAt:new Date().toISOString()})+"\n","utf8");await handle.sync();}
   finally{await handle.close();}
   await rename(temporary,target);await syncDirectory(root);
  }catch(error){await unlink(temporary).catch(()=>{});throw error;}
 }
 async function complete(key){
  validate(key);
  try{await unlink(join(root,filename(key)));}catch(error){if(error.code!=="ENOENT")throw error;}
  await syncDirectory(root);
 }
 return {
  begin:key=>write(key,"upload-pending"),
  report:({key,reason})=>write(key,reason),
  complete,
  async pending(){
   const result=[];
   for(const name of (await readdir(root)).sort()){
    if(!/^[0-9a-f]{64}\.json$/.test(name))continue;
    const value=JSON.parse(await readFile(join(root,name),"utf8"));
    validate(value.key);
    if(filename(value.key)!==name||!reasons.has(value.reason)||!Number.isFinite(Date.parse(value.recordedAt)))throw Error("Invalid document journal entry.");
    result.push(value);
   }
   return result;
  }
 };
}

// Read-only review. Missing database references are NOT automatic deletion authority:
// an interrupted or in-flight transaction may still complete.
export async function inspectDocumentJournal(journal,lookup){
 const result=[];
 for(const entry of await journal.pending()){
  const referenced=await lookup(entry.key);
  if(typeof referenced!=="boolean")throw Error("Invalid reconciliation lookup.");
  result.push({...entry,disposition:referenced?"referenced-retain":"unreferenced-review-required"});
 }
 return result;
}
