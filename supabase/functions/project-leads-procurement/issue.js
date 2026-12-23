// Server-only orchestration. All source data and identifiers come from the trusted adapter.
export class ProcurementError extends Error {
 constructor(message,status=400){super(message);this.status=status;}
}
const MAX_BYTES=5*1024*1024;
const uuid=value=>typeof value==="string"&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value);
const digest=value=>typeof value==="string"&&/^[0-9a-f]{64}$/.test(value);
export function validateGenerationRequest(value){
 if(!value||typeof value!=="object"||Array.isArray(value)||Object.keys(value).sort().join(",")!=="confirmed,expectedVersion,leadId,workspaceId"||
 !uuid(value.workspaceId)||!uuid(value.leadId)||!Number.isSafeInteger(value.expectedVersion)||value.expectedVersion<1||value.expectedVersion>=2147483647||value.confirmed!==true)
  throw new ProcurementError("Invalid generation request.");
 return value;
}
export async function sha256(bytes){
 return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),x=>x.toString(16).padStart(2,"0")).join("");
}
function validBytes(bytes){return bytes instanceof Uint8Array&&bytes.length>=12&&bytes.length<=MAX_BYTES;}
async function verify(bytes,size,checksum){
 if(!validBytes(bytes)||bytes.length!==size||!digest(checksum)||await sha256(bytes)!==checksum)
  throw new ProcurementError("Stored document integrity mismatch.",409);
}
function equal(a,b){return a.length===b.length&&a.every((value,i)=>value===b[i]);}
function signature(bytes,mime){
 const magic={"application/pdf":[37,80,68,70,45],"image/png":[137,80,78,71,13,10,26,10],"image/jpeg":[255,216,255],"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":[80,75,3,4]}[mime];
 return !!magic&&magic.every((value,i)=>bytes[i]===value);
}
export async function issueProcurement(request,adapter){
 const input=validateGenerationRequest(request);
 // Authenticated adapter must check the active workspace, commercial role and lead revision.
 const source=await adapter.loadSource(input);
 if(!source||!uuid(source.handoverId)||!digest(source.sourceHash)||!source.model||!uuid(source.po?.fileId)||!digest(source.po?.checksum)||
  !Number.isSafeInteger(source.po?.sizeBytes)||source.po.sizeBytes<12||source.po.sizeBytes>MAX_BYTES||
  typeof source.po?.objectPath!=="string"||!source.po.objectPath.startsWith("native_library_lead/"+input.workspaceId+"/"+input.leadId+"/"))
  throw new ProcurementError("Current approved procurement source unavailable.",409);
 const poBytes=await adapter.readPO(source.po);
 await verify(poBytes,source.po.sizeBytes,source.po.checksum);
 if(!signature(poBytes,source.po.mimeType))throw new ProcurementError("PO file signature mismatch.",409);
 const artifacts=[];
 // Each output is generated on the trusted server; never accept browser-supplied output bytes or hashes.
 for(const variant of ["public","commercial"]){
  for(const format of ["pdf","xlsx"]){
   const rendered=await adapter.render(source.model,variant,format);
   const mimeType=format==="pdf"?"application/pdf":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
   if(!validBytes(rendered?.bytes)||rendered.mimeType!==mimeType||!signature(rendered.bytes,mimeType)||typeof rendered.filename!=="string"||
      !rendered.filename.endsWith("."+format)||rendered.filename.length>255||/[\x00-\x1f/\\]/.test(rendered.filename))throw new ProcurementError("Invalid server-generated artifact.",500);
   const id=crypto.randomUUID(),objectPath="native_procurement/"+input.workspaceId+"/"+source.handoverId+"/"+id+"."+format;
   const checksum=await sha256(rendered.bytes);
   await adapter.writeArtifact(objectPath,rendered.bytes,mimeType);
   const stored=await adapter.readArtifact(objectPath);
   await verify(stored,rendered.bytes.length,checksum);
   if(!equal(stored,rendered.bytes))throw new ProcurementError("Stored artifact bytes differ.",409);
   artifacts.push({fileId:id,objectPath,variant,format,filename:rendered.filename,mimeType,sizeBytes:stored.length,checksum});
  }
 }
 // The DB adapter must recheck the signed context and source hash under the lead lock;
 // commit all metadata, audit evidence and checklist completion in one transaction.
 // Failed attempts may leave private unregistered immutable objects; never delete on an ambiguous commit.
 return adapter.register(input,{sourceHash:source.sourceHash,po:{fileId:source.po.fileId,checksum:source.po.checksum,sizeBytes:source.po.sizeBytes},artifacts,malwareScanPerformed:false});
}
