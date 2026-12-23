import {issueProcurement,sha256,ProcurementError} from "./issue.js";
const uuid=value=>typeof value==="string"&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value);
const allowedOrigin="https://apsyntracrm.watchdog-521.workers.dev";
async function boundedJson(request){
 const reader=request.body?.getReader();
 if(!reader)throw new ProcurementError("Request body required.");
 let length=0;const parts=[];
 try{while(true){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>4096)throw new ProcurementError("Request body too large.",413);parts.push(value);}}
 finally{await reader.cancel().catch(()=>{});}
 try{return JSON.parse(await new Blob(parts).text());}catch{throw new ProcurementError("Invalid JSON.");}
}
export function createProcurementHandler({authenticate,adapterFor,local=false}){
 return async request=>{
  const origin=request.headers.get("origin");
  const allowed=!origin||origin===allowedOrigin||(local&&/^http:\/\/127\.0\.0\.1:\d+$/.test(origin));
  const headers={"Cache-Control":"no-store","Vary":"Origin","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Expose-Headers":"Content-Disposition, X-Document-SHA256"};
  if(origin&&allowed)headers["Access-Control-Allow-Origin"]=origin;
  const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{...headers,"Content-Type":"application/json"}});
  if(!allowed)return json({error:"Origin unavailable."},403);
  if(request.method==="OPTIONS")return new Response(null,{status:204,headers});
  if(request.method!=="POST")return json({error:"Method not allowed."},405);
  let phase="authenticate";
  try{
   const claims=await authenticate(request.headers.get("authorization"));
   phase="parse";const input=await boundedJson(request);
   if(!input||typeof input!=="object"||Array.isArray(input))throw new ProcurementError("Invalid request.");
   const {operation,...fields}=input,adapter=adapterFor(claims);
   if(operation==="generate"){phase="generate";return json(await issueProcurement(fields,adapter));}
   if(operation==="download"){
    phase="download";
    if(Object.keys(fields).sort().join(",")!=="format,leadId,workspaceId"||!uuid(fields.workspaceId)||!uuid(fields.leadId)||!["pdf","xlsx"].includes(fields.format))throw new ProcurementError("Invalid download request.");
    const artifact=await adapter.download(fields);
    const bytes=await adapter.readArtifact(artifact.objectPath);
    if(!(bytes instanceof Uint8Array)||bytes.length!==artifact.sizeBytes||await sha256(bytes)!==artifact.checksum)throw new ProcurementError("Stored document integrity mismatch.",409);
    if(typeof artifact.filename!=="string"||!/^[a-zA-Z0-9._-]+$/.test(artifact.filename))throw new ProcurementError("Invalid stored filename.",500);
    const mime=fields.format==="pdf"?"application/pdf":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    if(artifact.mimeType!==mime)throw new ProcurementError("Invalid stored artifact.",500);
    return new Response(bytes,{headers:{...headers,"Content-Type":mime,"Content-Disposition":'attachment; filename="'+artifact.filename+'"',"X-Document-SHA256":artifact.checksum,"X-Content-Type-Options":"nosniff"}});
   }
   throw new ProcurementError("Invalid operation.");
  }catch(error){
   if(error instanceof ProcurementError)return json({error:error.message},error.status);
   const status={"PT409":409,"PT404":404,"42501":403,"28000":401,"22023":400,"22P02":400}[error?.code]??500;
   // Keep unexpected server diagnostics useful without exposing SQL, tokens,
   // database URLs, commercial data or user-supplied values.
   if(status===500){
    const safe=value=>typeof value==="string"&&/^[A-Za-z0-9_]{1,40}$/.test(value)?value:"unknown";
    console.error("PROJECT_LEADS_PROCUREMENT_DIAGNOSTIC "+JSON.stringify({phase,code:safe(error?.code),name:safe(error?.name),cause:safe(error?.cause?.code)}));
   }
   return json({error:status===409?"Lead or evidence changed. Refresh before retrying.":status===403?"Existing commercial permission required.":status===401?"Active signed session required.":status===404?"Document unavailable.":status===400?"Invalid request or incomplete evidence.":"Procurement operation failed."},status);
  }
 };
}
