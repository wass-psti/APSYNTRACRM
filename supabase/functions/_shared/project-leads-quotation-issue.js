// Inactive candidate: the signed database adapter owns authorization,
// current-source validation and atomic persistence.
export class QuotationIssueError extends Error {
 constructor(message,status=400){super(message);this.status=status;}
}
const MAX_BYTES=5*1024*1024;
const formats={pdf:"application/pdf",docx:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"};
const uuid=v=>typeof v==="string"&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(v);
const hash=v=>typeof v==="string"&&/^[0-9a-f]{64}$/.test(v);
const version=v=>Number.isSafeInteger(v)&&v>0&&v<2147483647;
const exactKeys=(v,keys)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).sort().join(",")===keys.slice().sort().join(",");
const identityKeys=["workspaceId","leadId","quoteId","leadVersion","quoteVersion"];
function validateIdentity(v){
 if(!uuid(v.workspaceId)||!uuid(v.leadId)||!uuid(v.quoteId)||!version(v.leadVersion)||!version(v.quoteVersion))
  throw new QuotationIssueError("Invalid quotation revision identity.");
}
export function validateGenerationRequest(v){
 if(!exactKeys(v,identityKeys))throw new QuotationIssueError("Invalid quotation generation request.");
 validateIdentity(v);return v;
}
function timestamp(v){
 if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(v))return NaN;
 const t=Date.parse(v);
 if(!Number.isFinite(t)||new Date(t).toISOString()!==v.replace(/(?<!\.\d{3})Z$/,".000Z"))return NaN;
 return t;
}
export function validateManualDeliveryRequest(v,now=Date.now()){
 if(!exactKeys(v,[...identityKeys,"generationId","method","deliveredAt","reference","confirmed"]))throw new QuotationIssueError("Invalid manual delivery request.");
 validateIdentity(v);
 if(!uuid(v.generationId)||!["email","hand_delivery","courier","other"].includes(v.method)||!Number.isFinite(timestamp(v.deliveredAt))||timestamp(v.deliveredAt)>now||
  typeof v.reference!=="string"||v.reference.trim().length<1||v.reference.length>500||/[\x00-\x1f\x7f]/.test(v.reference)||v.confirmed!==true)
  throw new QuotationIssueError("Record actual external delivery with its reference and time.");
 return {...v,reference:v.reference.trim()};
}
export async function sha256(bytes){
 return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),v=>v.toString(16).padStart(2,"0")).join("");
}
function validBytes(bytes,format){
 if(!(bytes instanceof Uint8Array)||bytes.length<12||bytes.length>MAX_BYTES)return false;
 const magic=format==="pdf"?[37,80,68,70,45]:[80,75,3,4];
 return magic.every((v,i)=>bytes[i]===v);
}
const validReference=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,180}-R[1-9]\d*$/.test(v);
const prefix=v=>"native_quote/"+v.workspaceId+"/"+v.quoteId+"/";
function validArtifact(f,v,reference){
 return f&&Object.hasOwn(formats,f.format)&&f.mimeType===formats[f.format]&&uuid(f.fileId)&&f.objectPath===prefix(v)+f.fileId+"."+f.format&&
 f.filename===reference+"."+f.format&&version(f.sizeBytes)&&f.sizeBytes>=12&&f.sizeBytes<=MAX_BYTES&&hash(f.checksum);
}
async function verifyStored(adapter,f){
 const bytes=await adapter.readArtifact(f.objectPath);
 if(!validBytes(bytes,f.format)||bytes.length!==f.sizeBytes||await sha256(bytes)!==f.checksum)throw new QuotationIssueError("Stored quotation integrity mismatch.",409);
 return bytes;
}
// Generation does not record external delivery or change the quote to SENT.
export async function generateQuotation(request,adapter){
 const input=validateGenerationRequest(request),source=await adapter.loadSource(input);
 if(!source||!hash(source.sourceHash)||!validReference(source.reference)||!source.record||source.record.id!==input.quoteId||
 source.record.leadId!==input.leadId||source.record.version!==input.quoteVersion||source.record.status!=="DRAFT")
  throw new QuotationIssueError("Current approved quotation source unavailable.",409);
 const artifacts=[];
 for(const format of ["pdf","docx"]){
  const output=await adapter.render(source.record,format);
  if(!output||output.mimeType!==formats[format]||output.filename!==source.reference+"."+format||!validBytes(output.bytes,format))
   throw new QuotationIssueError("Invalid server-generated quotation artifact.",500);
  const fileId=crypto.randomUUID();
  const f={fileId,format,mimeType:output.mimeType,filename:output.filename,objectPath:prefix(input)+fileId+"."+format,sizeBytes:output.bytes.length,checksum:await sha256(output.bytes)};
  await adapter.writeArtifact(f.objectPath,output.bytes,f.mimeType);
  const stored=await verifyStored(adapter,f);
  if(!stored.every((v,i)=>v===output.bytes[i]))throw new QuotationIssueError("Stored quotation bytes differ.",409);
  artifacts.push(f);
 }
 // Recheck source hash and versions under the lead lock in the adapter.
 // Do not delete potentially committed objects on an ambiguous failure.
 return adapter.registerGeneration(input,{sourceHash:source.sourceHash,artifacts,malwareScanPerformed:false});
}
export async function recordManualDelivery(request,adapter,now=Date.now()){
 const input=validateManualDeliveryRequest(request,now),g=await adapter.loadGeneration(input);
 if(!g||g.id!==input.generationId||!hash(g.sourceHash)||!validReference(g.reference)||g.quoteId!==input.quoteId||g.leadId!==input.leadId||
 g.workspaceId!==input.workspaceId||g.quoteVersion!==input.quoteVersion||!Number.isFinite(timestamp(g.generatedAt))||timestamp(input.deliveredAt)<timestamp(g.generatedAt)||
 !Array.isArray(g.artifacts)||g.artifacts.length!==2||new Set(g.artifacts.map(f=>f?.format)).size!==2||!g.artifacts.every(f=>validArtifact(f,input,g.reference)))
  throw new QuotationIssueError("Current generated quotation originals unavailable.",409);
 for(const f of g.artifacts)await verifyStored(adapter,f);
 // The adapter alone may transition the current revision to SENT.
 return adapter.registerDelivery(input,{sourceHash:g.sourceHash,artifacts:g.artifacts,delivery:"MANUAL_EXTERNAL_RECORD"});
}
