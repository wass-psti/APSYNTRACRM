import {SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY} from "../../config.js";
import {WORK_MANAGEMENT_WORKSPACE_ID,isWorkspaceId} from "../../workspace-identity.js";
export function createNativeProcurement({auth,workspaceId,isCurrent=()=>true,baseUrl=SUPABASE_URL,apiKey=SUPABASE_PUBLISHABLE_KEY,fetchImpl=fetch}){
 const actor=auth?.userId;
 function check(){if(!isCurrent()||!auth?.isSignedIn||auth.userId!==actor||workspaceId!==WORK_MANAGEMENT_WORKSPACE_ID)throw Error("Signed Project Leads session required.");}
 async function request(operation,leadId,fields){
  check();if(!isWorkspaceId(leadId))throw Error("Invalid lead identity.");
  const token=await auth.token();check();if(!token)throw Error("Signed session required.");
  const response=await fetchImpl(baseUrl.replace(/\/$/,"")+"/functions/v1/project-leads-procurement",{method:"POST",headers:{apikey:apiKey,Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({operation,workspaceId,leadId,...fields}),signal:AbortSignal.timeout(140000),redirect:"error"});
  check();if(!response.ok){const error=await response.json().catch(()=>({}));throw Object.assign(Error(error.error||"Procurement request failed."),{status:response.status});}return response;
 }
 return {
  async generate(leadId,expectedVersion){if(!Number.isSafeInteger(expectedVersion)||expectedVersion<1)throw Error("Invalid lead version.");const response=await request("generate",leadId,{expectedVersion,confirmed:true});const result=await response.json();check();if(result?.workspaceId!==workspaceId||result.crmUserId!==actor||result.contract!=="project-leads-handover-v1")throw Error("Invalid procurement receipt.");return result;},
  async download(leadId,format,document){if(!["pdf","xlsx"].includes(format)||document?.format!==format||!/^[0-9a-f]{64}$/.test(document.checksum)||typeof document.filename!=="string")throw Error("Invalid procurement document.");
   const response=await request("download",leadId,{format});const bytes=await response.arrayBuffer();check();const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),x=>x.toString(16).padStart(2,"0")).join("");if(bytes.byteLength<12||bytes.byteLength>5*1024*1024||hash!==document.checksum||response.headers.get("X-Document-SHA256")!==hash)throw Error("Official procurement download integrity mismatch.");
   const mime=format==="pdf"?"application/pdf":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";if(response.headers.get("Content-Type")!==mime)throw Error("Invalid procurement content type.");return {filename:document.filename,blob:new Blob([bytes],{type:mime})};}
 };
}
