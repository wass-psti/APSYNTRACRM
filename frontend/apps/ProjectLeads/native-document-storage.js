import {SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY} from "../../config.js";
import {WORK_MANAGEMENT_WORKSPACE_ID,isWorkspaceId} from "../../workspace-identity.js";
export const validSize=n=>Number.isSafeInteger(n)&&n>=12&&n<=5*1024*1024;
export const validChecksum=value=>typeof value==="string"&&/^[0-9a-f]{64}$/.test(value);
export async function checksum(bytes){
 const digest=await crypto.subtle.digest("SHA-256",bytes);
 return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,"0")).join("");
}
export function sameBytes(a,b){
 if(a.byteLength!==b.byteLength)return false;
 const left=new Uint8Array(a),right=new Uint8Array(b);
 return left.every((byte,index)=>byte===right[index]);
}

export function createNativeDocumentStorage({auth,api,workspaceId,isCurrent=()=>true,baseUrl=SUPABASE_URL,apiKey=SUPABASE_PUBLISHABLE_KEY,fetchImpl=fetch,createUrl=blob=>URL.createObjectURL(blob),revokeUrl=url=>URL.revokeObjectURL(url),bucket}){
 const actor=auth?.userId,urls=new Set();
 let closed=false;
 const origin=new URL(baseUrl);
 if(origin.username||origin.password||origin.pathname!=="/"||origin.search||origin.hash||
   (origin.protocol!=="https:"&&!(origin.protocol==="http:"&&["127.0.0.1","localhost"].includes(origin.hostname))))throw Error("Invalid Storage endpoint.");
 function check(){
  if(closed||!isCurrent()||!auth?.isSignedIn||auth.userId!==actor||!isWorkspaceId(actor)||
   workspaceId!==WORK_MANAGEMENT_WORKSPACE_ID||typeof api?.rpc!=="function")throw Error("Project Leads session changed or unavailable.");
 }
 async function transfer(path,method,body,mime){
  check();
  const token=await auth.token();check();
  if(typeof token!=="string"||!token)throw Error("User session required.");
  const url=origin.origin+"/storage/v1/object/"+(method==="GET"?"authenticated/":"")+bucket+"/"+
   path.split("/").map(encodeURIComponent).join("/");
  const response=await fetchImpl(url,{method,cache:"no-store",credentials:"omit",redirect:"error",
   headers:{apikey:apiKey,Authorization:"Bearer "+token,...(mime?{"Content-Type":mime,"x-upsert":"false"}:{})},
   ...(body?{body}:{})});
  check();
  if(!response.ok)throw Object.assign(Error("Document file transfer failed (HTTP "+response.status+")."),{status:response.status});
  return response;
 }
 async function read(path){
  const response=await transfer(path,"GET");
  const bytes=await response.arrayBuffer();check();
  if(!validSize(bytes.byteLength))throw Error("Stored document file size is invalid.");
  return bytes;
 }

 return {actor,check,read,transfer,link(bytes,mime){check();const url=createUrl(new Blob([bytes],{type:mime}));urls.add(url);return {url};},close(){closed=true;for(const url of urls)revokeUrl(url);urls.clear();}};
}
