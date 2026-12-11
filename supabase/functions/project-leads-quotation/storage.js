import {QuotationIssueError} from "../_shared/project-leads-quotation-issue.js";

export const QUOTATION_BUCKET="project-leads-lead-documents";
const MAX_BYTES=5*1024*1024;
const mimeTypes={pdf:"application/pdf",docx:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"};
const idPattern="[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}";
const uuid=new RegExp("^"+idPattern+"$");
const filePattern=new RegExp("^("+idPattern+")\\.(pdf|docx)$");

// Server-only transport: callers obtain paths from the signed transaction
// adapter, not request JSON. No browser Storage permissions are changed.
export function createQuotationStorage({baseUrl,authorizedFetch,workspaceId,quoteId}){
 if(typeof authorizedFetch!=="function"||!uuid.test(workspaceId??"")||!uuid.test(quoteId??""))throw Error("Quotation Storage context unavailable.");
 const base=new URL(baseUrl);
 if(!["https:","http:"].includes(base.protocol)||base.username||base.password||base.search||base.hash||base.pathname!=="/")throw Error("Invalid Storage origin.");
 const prefix="native_quote/"+workspaceId+"/"+quoteId+"/";
 function formatFor(path){
  const match=typeof path==="string"&&path.startsWith(prefix)&&filePattern.exec(path.slice(prefix.length));
  if(!match)throw new QuotationIssueError("Invalid stored quotation path.",409);
  return match[2];
 }
 async function writeArtifact(path,bytes,mime){
  const format=formatFor(path);
  if(mimeTypes[format]!==mime||!(bytes instanceof Uint8Array)||bytes.length<12||bytes.length>MAX_BYTES)throw new QuotationIssueError("Invalid quotation artifact.",409);
  const response=await authorizedFetch(base.origin+"/storage/v1/object/"+QUOTATION_BUCKET+"/"+path,{method:"POST",headers:{"Content-Type":mime,"x-upsert":"false"},body:new Blob([bytes],{type:mime}),redirect:"error",signal:AbortSignal.timeout(20000)});
  await response.body?.cancel().catch(()=>{});
  if(!response.ok)throw new QuotationIssueError("Native quotation Storage upload failed.",409);
 }
 async function readArtifact(path){
  const format=formatFor(path);
  const response=await authorizedFetch(base.origin+"/storage/v1/object/authenticated/"+QUOTATION_BUCKET+"/"+path,{method:"GET",headers:{"Cache-Control":"no-cache"},redirect:"error",signal:AbortSignal.timeout(20000)});
  const reader=response.body?.getReader();
  if(!reader)throw new QuotationIssueError("Stored quotation unavailable.",409);
  const parts=[];let size=0;
  try{
   if(!response.ok||response.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase()!==mimeTypes[format])throw new QuotationIssueError("Stored quotation unavailable or invalid content type.",409);
   const length=response.headers.get("Content-Length");
   if(length!==null&&(!/^\d+$/.test(length)||Number(length)>MAX_BYTES||Number(length)<12))throw new QuotationIssueError("Stored quotation size invalid.",409);
   while(true){
    const {done,value}=await reader.read();if(done)break;
    size+=value.length;if(size>MAX_BYTES)throw new QuotationIssueError("Stored quotation exceeds supported size.",409);
    parts.push(value);
   }
   if(size<12||(length!==null&&size!==Number(length)))throw new QuotationIssueError("Stored quotation size invalid.",409);
  }finally{await reader.cancel().catch(()=>{});}
  const bytes=new Uint8Array(size);let offset=0;
  for(const part of parts){bytes.set(part,offset);offset+=part.length;}
  return bytes;
 }
 return {writeArtifact,readArtifact};
}
