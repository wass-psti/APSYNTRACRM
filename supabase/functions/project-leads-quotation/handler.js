import {generateQuotation,recordManualDelivery,QuotationIssueError,sha256} from "../_shared/project-leads-quotation-issue.js";
const originProduction="https://apsyntracrm.watchdog-521.workers.dev";
const uuid=v=>typeof v==="string"&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(v);
const mime={pdf:"application/pdf",docx:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"};
const hash=v=>typeof v==="string"&&/^[0-9a-f]{64}$/.test(v);
const keys=(value,expected)=>value&&typeof value==="object"&&!Array.isArray(value)&&Object.keys(value).sort().join(",")===expected.slice().sort().join(",");
const identity=["workspaceId","leadId","quoteId"];
async function boundedJson(request){
 const reader=request.body?.getReader();if(!reader)throw new QuotationIssueError("Request body required.");
 const parts=[];let size=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>4096)throw new QuotationIssueError("Request body too large.",413);parts.push(value);}}
 finally{await reader.cancel().catch(()=>{});}
 try{return JSON.parse(await new Blob(parts).text());}catch{throw new QuotationIssueError("Invalid JSON.");}
}
function checkIdentity(input){
 if(!identity.every(k=>uuid(input[k])))throw new QuotationIssueError("Invalid quotation identity.");
}
function verifyGeneration(g,input){
 if(!g||!uuid(g.id)||!identity.every(k=>g[k]===input[k])||!Number.isSafeInteger(g.quoteVersion)||g.quoteVersion<1||
  typeof g.generatedAt!=="string"||!Number.isFinite(Date.parse(g.generatedAt))||typeof g.reference!=="string"||!/^[A-Za-z0-9_-]{1,180}-R[1-9]\d*$/.test(g.reference)||
  g.malwareScanPerformed!==false||!Array.isArray(g.artifacts)||g.artifacts.length!==2||new Set(g.artifacts.map(f=>f?.format)).size!==2)
  throw new QuotationIssueError("Native quotation originals unavailable.",409);
 for(const f of g.artifacts){
  if(!f||!Object.hasOwn(mime,f.format)||!uuid(f.fileId)||f.mimeType!==mime[f.format]||f.filename!==g.reference+"."+f.format||
   f.objectPath!=="native_quote/"+input.workspaceId+"/"+input.quoteId+"/"+f.fileId+"."+f.format||
   !Number.isSafeInteger(f.sizeBytes)||f.sizeBytes<12||f.sizeBytes>5*1024*1024||!hash(f.checksum))
   throw new QuotationIssueError("Invalid native quotation document metadata.",409);
 }
 return g;
}
function publicGeneration(g){
 const {id,workspaceId,leadId,quoteId,quoteVersion,generatedAt,reference}=g;
 return {id,workspaceId,leadId,quoteId,quoteVersion,generatedAt,reference,malwareScanPerformed:false,
  artifacts:g.artifacts.map(({fileId,format,mimeType,filename,sizeBytes,checksum})=>({fileId,format,mimeType,filename,sizeBytes,checksum}))};
}
// Adapter methods must use the existing signed database context. Current
// resolves only the eligible draft generation or immutable delivered original.
export function createQuotationHandler({authenticate,adapterFor,local=false}){
 return async request=>{
  const origin=request.headers.get("origin");
  const allowed=!origin||origin===originProduction||(local&&/^http:\/\/127\.0\.0\.1:\d+$/.test(origin));
  const headers={"Cache-Control":"no-store","Vary":"Origin","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Expose-Headers":"Content-Disposition, X-Document-SHA256"};
  if(origin&&allowed)headers["Access-Control-Allow-Origin"]=origin;
  const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{...headers,"Content-Type":"application/json"}});
  if(!allowed)return json({error:"Origin unavailable."},403);
  if(request.method==="OPTIONS")return new Response(null,{status:204,headers});
  if(request.method!=="POST")return json({error:"Method not allowed."},405);
  try{
   const claims=await authenticate(request.headers.get("authorization"));
   if(!uuid(claims?.sub))throw new QuotationIssueError("Active signed session required.",401);
   const input=await boundedJson(request);
   if(!input||typeof input!=="object"||Array.isArray(input))throw new QuotationIssueError("Invalid request.");
   const {operation,...fields}=input;checkIdentity(fields);
   const adapter=adapterFor(claims,{workspaceId:fields.workspaceId,leadId:fields.leadId,quoteId:fields.quoteId});
   const envelope=value=>({contract:"project-leads-native-quotation-"+operation+"-v1",crmUserId:claims.sub,workspaceId:fields.workspaceId,leadId:fields.leadId,quoteId:fields.quoteId,...value});
   if(operation==="current"){
    if(!keys(fields,identity))throw new QuotationIssueError("Invalid current quotation request.");
    const g=await adapter.current(fields);
    return json(envelope({generation:g===null?null:publicGeneration(verifyGeneration(g,fields))}));
   }
   if(operation==="generate"){
    const g=verifyGeneration(await generateQuotation(fields,adapter),fields);
    if(g.quoteVersion!==fields.quoteVersion)throw new QuotationIssueError("Quotation generation revision mismatch.",409);
    return json(envelope({generation:publicGeneration(g)}));
   }
   if(operation==="delivery"){
    const receipt=await recordManualDelivery(fields,adapter);
    if(receipt?.lead?.id!==fields.leadId||receipt.lead.version!==fields.leadVersion+1||receipt.quote?.id!==fields.quoteId||receipt.quote.leadId!==fields.leadId||
     receipt.quote.version!==fields.quoteVersion+1||receipt.quote.status!=="SENT"||Date.parse(receipt.quote.sentAt)!==Date.parse(fields.deliveredAt)||
     receipt.delivery?.generationId!==fields.generationId||receipt.delivery.delivery!=="MANUAL_EXTERNAL_RECORD")
     throw new QuotationIssueError("Invalid manual delivery transaction receipt.",409);
    return json(envelope({lead:receipt.lead,quote:receipt.quote,delivery:{generationId:receipt.delivery.generationId,delivery:receipt.delivery.delivery}}));
   }
   if(operation==="download"){
    if(!keys(fields,[...identity,"generationId","format"])||!uuid(fields.generationId)||!Object.hasOwn(mime,fields.format))throw new QuotationIssueError("Invalid quotation download request.");
    const g=verifyGeneration(await adapter.current({workspaceId:fields.workspaceId,leadId:fields.leadId,quoteId:fields.quoteId}),fields);
    if(g.id!==fields.generationId)throw new QuotationIssueError("Quotation generation changed. Refresh.",409);
    const f=g.artifacts.find(x=>x.format===fields.format);
    const bytes=await adapter.readArtifact(f.objectPath);
    if(!(bytes instanceof Uint8Array)||bytes.length!==f.sizeBytes||await sha256(bytes)!==f.checksum)throw new QuotationIssueError("Stored quotation integrity mismatch.",409);
    return new Response(bytes,{headers:{...headers,"Content-Type":f.mimeType,"Content-Disposition":'attachment; filename="'+f.filename+'"',"X-Document-SHA256":f.checksum,"X-Content-Type-Options":"nosniff"}});
   }
   throw new QuotationIssueError("Invalid operation.");
  }catch(error){
   if(error instanceof QuotationIssueError)return json({error:error.message},error.status);
   const status={"PT409":409,"PT404":404,"42501":403,"28000":401,"22023":400,"22P02":400}[error?.code]??500;
   return json({error:status===409?"Quotation or evidence changed. Refresh before retrying.":status===403?"Existing permission required.":status===401?"Active signed session required.":status===404?"Quotation unavailable.":status===400?"Invalid request or incomplete evidence.":"Native quotation operation failed."},status);
  }
 };
}
