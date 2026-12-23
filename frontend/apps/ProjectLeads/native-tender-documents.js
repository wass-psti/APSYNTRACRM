import {SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY} from "../../config.js";
import {WORK_MANAGEMENT_WORKSPACE_ID,isWorkspaceId} from "../../workspace-identity.js";

export const TENDER_BUCKET="project-leads-tender-documents";
const maxBytes=5*1024*1024;
const mimeExtensions={
 "application/pdf":".pdf",
 "application/vnd.openxmlformats-officedocument.wordprocessingml.document":".docx",
 "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":".xlsx"
};
const validSize=n=>Number.isSafeInteger(n)&&n>=12&&n<=maxBytes;
const validChecksum=value=>typeof value==="string"&&/^[0-9a-f]{64}$/.test(value);
function validName(name,mime){
 return typeof name==="string"&&name.length>=1&&name.length<=255&&name===name.trim()&&
  !/[\x00-\x1f\x7f/\\]/.test(name)&&Object.hasOwn(mimeExtensions,mime)&&name.toLowerCase().endsWith(mimeExtensions[mime]);
}
async function checksum(bytes){
 const digest=await crypto.subtle.digest("SHA-256",bytes);
 return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,"0")).join("");
}
function sameBytes(a,b){
 if(a.byteLength!==b.byteLength)return false;
 const left=new Uint8Array(a),right=new Uint8Array(b);
 return left.every((byte,index)=>byte===right[index]);
}
function checkSignature(bytes,mime){
 const b=new Uint8Array(bytes);
 const signature=mime==="application/pdf"?[37,80,68,70,45]:[80,75,3,4];
 if(!signature.every((byte,index)=>b[index]===byte))throw Error("Select a document with a matching file signature.");
}
function pathFor(workspace,tender,user,object){
 return ["native_pre_bid",workspace,tender,user,object].join("/");
}

// Candidate only: use the existing signed session and private Supabase Storage.
// No independent runtime, privileged browser key, external scanner, or file-system journal.
export function createNativeTenderDocuments({
 auth,api,workspaceId,isCurrent=()=>true,baseUrl=SUPABASE_URL,apiKey=SUPABASE_PUBLISHABLE_KEY,
 fetchImpl=fetch,createUrl=blob=>URL.createObjectURL(blob),revokeUrl=url=>URL.revokeObjectURL(url)
}={}){
 const actor=auth?.userId,urls=new Set();
 let closed=false;
 const origin=new URL(baseUrl);
 if(origin.username||origin.password||origin.pathname!=="/"||origin.search||origin.hash||
   (origin.protocol!=="https:"&&!(origin.protocol==="http:"&&["127.0.0.1","localhost"].includes(origin.hostname))))throw Error("Invalid Storage endpoint.");
 function check(){
  if(closed||!isCurrent()||!auth?.isSignedIn||auth.userId!==actor||!isWorkspaceId(actor)||
   workspaceId!==WORK_MANAGEMENT_WORKSPACE_ID||typeof api?.rpc!=="function")throw Error("Project Leads session changed or unavailable.");
 }
 function scope(tender){
  check();
  if(!isWorkspaceId(tender))throw Error("Invalid tender identity.");
 }
 async function transfer(path,method,body,mime){
  check();
  const token=await auth.token();check();
  if(typeof token!=="string"||!token)throw Error("User session required.");
  const url=origin.origin+"/storage/v1/object/"+(method==="GET"?"authenticated/":"")+TENDER_BUCKET+"/"+
   path.split("/").map(encodeURIComponent).join("/");
  const response=await fetchImpl(url,{method,cache:"no-store",credentials:"omit",redirect:"error",
   headers:{apikey:apiKey,Authorization:"Bearer "+token,...(mime?{"Content-Type":mime,"x-upsert":"false"}:{})},
   ...(body?{body}:{})});
  check();
  if(!response.ok)throw Object.assign(Error("Tender file transfer failed (HTTP "+response.status+")."),{status:response.status});
  return response;
 }
 async function read(path){
  const response=await transfer(path,"GET");
  const bytes=await response.arrayBuffer();check();
  if(!validSize(bytes.byteLength))throw Error("Stored tender file size is invalid.");
  return bytes;
 }
 async function rpc(name,tender,args,contract){
  scope(tender);
  const result=await api.rpc(name,{p_workspace_id:workspaceId,p_tender_id:tender,...args});
  check();
  if(result?.contract!==contract||result.workspaceId!==workspaceId||result.crmUserId!==actor||result.tenderId!==tender)
   throw Error("Unexpected signed tender document response.");
  return result;
 }
 return {
  close(){closed=true;for(const url of urls)revokeUrl(url);urls.clear();},
  async uploadTender(tender,version,file){
   scope(tender);
   if(!Number.isSafeInteger(version)||version<1||version>=2147483647||!file||!validSize(file.size)||
    !validName(file.name,file.type)||typeof file.arrayBuffer!=="function")throw Error("Select PDF, DOCX or XLSX up to 5 MiB.");
   const bytes=await file.arrayBuffer();check();
   if(bytes.byteLength!==file.size)throw Error("Selected file size changed.");
   checkSignature(bytes,file.type);
   const digest=await checksum(bytes);check();
   const objectId=crypto.randomUUID(),path=pathFor(workspaceId,tender,actor,objectId);
   const body=new Blob([bytes],{type:file.type});
   let uploadError;
   try{await transfer(path,"POST",body,file.type);}catch(error){uploadError=error;}
   // A lost PUT response may still have committed. Re-read the same immutable path.
   let stored;
   try{stored=await read(path);}catch(error){throw uploadError??error;}
   if(!sameBytes(bytes,stored)||await checksum(stored)!==digest)throw Error("Tender upload failed byte verification.");
   const result=await rpc("project_leads_native_tender_document_commit_v1",tender,{
    p_expected_version:version,p_object_id:objectId,p_filename:file.name,p_mime_type:file.type,
    p_size_bytes:file.size,p_checksum:digest
   },"project-leads-tender-document-commit-v1");
   if(result.tender?.id!==tender||result.tender.version!==version+1||!Array.isArray(result.tender.documents)||
    !result.tender.documents.some(d=>d.current&&d.filename===file.name&&d.mimeType===file.type&&d.sizeBytes===file.size&&d.checksum===digest&&d.scannedAt===null))
    throw Error("Unexpected tender upload receipt. Refresh before retrying.");
   return result.tender;
  },
  async downloadTender(tender,attachmentId){
   scope(tender);
   if(!isWorkspaceId(attachmentId))throw Error("Invalid tender attachment.");
   const result=await rpc("project_leads_native_tender_document_read_v1",tender,{p_attachment_id:attachmentId},"project-leads-native-tender-document-v1");
   const parts=typeof result.objectPath==="string"?result.objectPath.split("/"):[];
   if(result.attachmentId!==attachmentId||parts.length!==5||parts[0]!=="native_pre_bid"||parts[1]!==workspaceId||parts[2]!==tender||
    !isWorkspaceId(parts[3])||!isWorkspaceId(parts[4])||!validSize(result.sizeBytes)||!validName(result.filename,result.mimeType)||!validChecksum(result.checksum))
    throw Error("Invalid saved tender attachment.");
   const bytes=await read(result.objectPath);
   if(bytes.byteLength!==result.sizeBytes||await checksum(bytes)!==result.checksum)throw Error("Tender download failed byte verification.");
   check();
   const url=createUrl(new Blob([bytes],{type:result.mimeType}));urls.add(url);
   return {url};
  }
 };
}
