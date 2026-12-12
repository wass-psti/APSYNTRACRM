import {SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY} from "../../config.js";
import {WORK_MANAGEMENT_WORKSPACE_ID,isWorkspaceId} from "../../workspace-identity.js";

// Inactive client contract. The host must explicitly supply this adapter after
// the signed native quotation endpoint is implemented and qualified.
const mime={pdf:"application/pdf",docx:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"};
const version=v=>Number.isSafeInteger(v)&&v>0&&v<2147483647;
const checksum=v=>typeof v==="string"&&/^[0-9a-f]{64}$/.test(v);
const validTime=v=>typeof v==="string"&&Number.isFinite(Date.parse(v));
function document(file,reference){
 return file&&Object.hasOwn(mime,file.format)&&isWorkspaceId(file.fileId)&&file.mimeType===mime[file.format]&&
 file.filename===reference+"."+file.format&&version(file.sizeBytes)&&file.sizeBytes>=12&&file.sizeBytes<=5*1024*1024&&checksum(file.checksum);
}
function generation(value,leadId,quoteId,workspaceId){
 if(!value||!isWorkspaceId(value.id)||value.workspaceId!==workspaceId||value.leadId!==leadId||value.quoteId!==quoteId||
 !version(value.quoteVersion)||!validTime(value.generatedAt)||typeof value.reference!=="string"||!/^[A-Za-z0-9_-]{1,180}-R[1-9]\d*$/.test(value.reference)||
 !Array.isArray(value.artifacts)||value.artifacts.length!==2||new Set(value.artifacts.map(x=>x?.format)).size!==2||
 !value.artifacts.every(x=>document(x,value.reference))||value.malwareScanPerformed!==false)
 throw Error("Invalid native quotation generation receipt.");
 // The UI does not need private Storage paths or internal source hashes.
 return {id:value.id,workspaceId,leadId,quoteId,quoteVersion:value.quoteVersion,generatedAt:value.generatedAt,reference:value.reference,
 artifacts:value.artifacts.map(({fileId,format,mimeType,filename,sizeBytes,checksum})=>({fileId,format,mimeType,filename,sizeBytes,checksum})),malwareScanPerformed:false};
}
export function createNativeQuotation({auth,workspaceId,isCurrent=()=>true,baseUrl=SUPABASE_URL,apiKey=SUPABASE_PUBLISHABLE_KEY,fetchImpl=fetch}){
 const actor=auth?.userId;
 function check(){
  if(!isCurrent()||!auth?.isSignedIn||!isWorkspaceId(actor)||auth.userId!==actor||workspaceId!==WORK_MANAGEMENT_WORKSPACE_ID)throw Error("Signed Project Leads session required.");
 }
 function identity(leadId,quoteId){
  if(!isWorkspaceId(leadId)||!isWorkspaceId(quoteId))throw Error("Invalid quotation identity.");
 }
 function versions(leadVersion,quoteVersion){
  if(!version(leadVersion)||!version(quoteVersion))throw Error("Invalid quotation revision.");
 }
 async function request(operation,leadId,quoteId,fields={}){
  check();identity(leadId,quoteId);
  const token=await auth.token();check();if(!token)throw Error("Signed session required.");
  const response=await fetchImpl(baseUrl.replace(/\/$/,"")+"/functions/v1/project-leads-quotation",{method:"POST",headers:{apikey:apiKey,Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({operation,workspaceId,leadId,quoteId,...fields}),signal:AbortSignal.timeout(140000),redirect:"error"});
  check();if(!response.ok){const err=await response.json().catch(()=>({}));check();throw Object.assign(Error(typeof err.error==="string"?err.error:"Native quotation request failed."),{status:response.status});}
  return response;
 }
 async function receipt(operation,leadId,quoteId,fields){
  const response=await request(operation,leadId,quoteId,fields),value=await response.json();check();
  if(value?.workspaceId!==workspaceId||value.crmUserId!==actor||value.leadId!==leadId||value.quoteId!==quoteId||value.contract!=="project-leads-native-quotation-"+operation+"-v1")throw Error("Invalid signed quotation receipt.");
  return value;
 }
 return {
  async current(leadId,quoteId){
   const result=await receipt("current",leadId,quoteId);
   return result.generation===null?null:generation(result.generation,leadId,quoteId,workspaceId);
  },
  async generate(leadId,quoteId,leadVersion,quoteVersion){
   versions(leadVersion,quoteVersion);
   const result=await receipt("generate",leadId,quoteId,{leadVersion,quoteVersion}),g=generation(result.generation,leadId,quoteId,workspaceId);
   if(g.quoteVersion!==quoteVersion)throw Error("Quotation generation revision mismatch.");
   return g;
  },
  async recordDelivery(leadId,quoteId,leadVersion,quoteVersion,generationId,evidence){
   versions(leadVersion,quoteVersion);
   if(!isWorkspaceId(generationId)||!evidence||!["email","hand_delivery","courier","other"].includes(evidence.method)||
    !validTime(evidence.deliveredAt)||Date.parse(evidence.deliveredAt)>Date.now()||typeof evidence.reference!=="string"||
    !evidence.reference.trim()||evidence.reference.length>500||/[\x00-\x1f\x7f]/.test(evidence.reference)||evidence.confirmed!==true)
    throw Error("Actual external delivery method, time and reference required.");
   const result=await receipt("delivery",leadId,quoteId,{leadVersion,quoteVersion,generationId,method:evidence.method,deliveredAt:new Date(evidence.deliveredAt).toISOString(),reference:evidence.reference.trim(),confirmed:true});
   if(result.lead?.id!==leadId||result.lead.version!==leadVersion+1||result.quote?.id!==quoteId||result.quote.leadId!==leadId||
    result.quote.version!==quoteVersion+1||result.quote.status!=="SENT"||Date.parse(result.quote.sentAt)!==Date.parse(evidence.deliveredAt)||
    result.delivery?.generationId!==generationId||result.delivery.delivery!=="MANUAL_EXTERNAL_RECORD")
    throw Error("Invalid manual delivery transaction receipt.");
   return result;
  },
  async download(leadId,quoteId,g,format){
   const current=generation(g,leadId,quoteId,workspaceId),file=current.artifacts.find(x=>x.format===format);
   if(!file)throw Error("Invalid native quotation document.");
   const response=await request("download",leadId,quoteId,{generationId:current.id,format});
   if(response.headers.get("Content-Type")!==file.mimeType||response.headers.get("X-Document-SHA256")!==file.checksum)throw Error("Quotation download metadata mismatch.");
   const reader=response.body?.getReader();if(!reader)throw Error("Quotation download unavailable.");
   const chunks=[];let total=0;
   try{while(true){const {done,value}=await reader.read();check();if(done)break;total+=value.length;if(total>file.sizeBytes)throw Error("Quotation download size mismatch.");chunks.push(value);}}
   finally{await reader.cancel().catch(()=>{});}
   if(total!==file.sizeBytes)throw Error("Quotation download size mismatch.");
   const bytes=new Uint8Array(total);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
   const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),x=>x.toString(16).padStart(2,"0")).join("");check();
   if(hash!==file.checksum)throw Error("Quotation download integrity mismatch.");
   return {filename:file.filename,blob:new Blob([bytes],{type:file.mimeType})};
  }
 };
}
