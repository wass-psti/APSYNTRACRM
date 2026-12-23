import {isWorkspaceId} from "../../workspace-identity.js";
import {documentCategories,supportsDocumentPreview} from "./document-transport.js";
import {createNativeDocumentStorage,validSize,validChecksum,checksum,sameBytes} from "./native-document-storage.js";
export const LEAD_DOCUMENT_BUCKET="project-leads-lead-documents";
const extensions={"application/pdf":/\.pdf$/i,"application/vnd.openxmlformats-officedocument.wordprocessingml.document":/\.docx$/i,"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":/\.xlsx$/i,"image/png":/\.png$/i,"image/jpeg":/\.jpe?g$/i};
const signatures={"application/pdf":[37,80,68,70,45],"image/png":[137,80,78,71,13,10,26,10],"image/jpeg":[255,216,255]};
const validName=(name,mime)=>typeof name==="string"&&name.length>=1&&name.length<=255&&name===name.trim()&&!/[\x00-\x1f\x7f/\\]/.test(name)&&Object.hasOwn(extensions,mime)&&extensions[mime].test(name);
const validVersion=n=>Number.isSafeInteger(n)&&n>0;
const validDate=s=>typeof s==="string"&&Number.isFinite(Date.parse(s));
const validRow=r=>isWorkspaceId(r?.id)&&isWorkspaceId(r.fileId)&&documentCategories.includes(r.category)&&validName(r.filename,r.mimeType)&&validSize(r.sizeBytes)&&validChecksum(r.checksum)&&validVersion(r.fileVersion)&&validDate(r.createdAt)&&(r.scannedAt===null||validDate(r.scannedAt))&&typeof r.current==="boolean"&&typeof r.nativeAvailable==="boolean"&&typeof r.contentIndexed==="boolean";
export function createNativeLeadDocuments(options){
 const {api,workspaceId}=options;
 const storage=createNativeDocumentStorage({...options,bucket:LEAD_DOCUMENT_BUCKET});
 function scope(lead){storage.check();if(!isWorkspaceId(lead))throw Error("Invalid lead identity.");}
 async function rpc(name,lead,args,contract){scope(lead);const result=await api.rpc(name,{p_workspace_id:workspaceId,p_lead_id:lead,...args});storage.check();if(result?.contract!==contract||result.workspaceId!==workspaceId||result.crmUserId!==storage.actor||result.leadId!==lead)throw Error("Unexpected signed lead document response.");return result;}
 return {
  close:()=>storage.close(),
  async search(lead,{query="",limit=25,cursor=null}={}){
   if(typeof query!=="string"||query.length>120||!Number.isInteger(limit)||limit<1||limit>100||(cursor!==null&&(!isWorkspaceId(cursor.id)||!validVersion(cursor.fileVersion)||!validDate(cursor.createdAt))))throw Error("Invalid document page.");
   const result=await rpc("project_leads_native_lead_documents_v1",lead,{p_query:query,p_limit:limit,p_after_version:cursor?.fileVersion??null,p_after_created:cursor?.createdAt??null,p_after_id:cursor?.id??null},"project-leads-native-lead-documents-v1");
   if(!Array.isArray(result.items)||result.items.length>limit||!result.items.every(validRow)||(result.nextCursor!==null&&(!isWorkspaceId(result.nextCursor?.id)||!validVersion(result.nextCursor.fileVersion)||!validDate(result.nextCursor.createdAt))))throw Error("Invalid lead document page.");
   return result;
  },
  async upload(lead,{category,expectedVersion,file}){
   scope(lead);
   if(!documentCategories.includes(category)||!Number.isInteger(expectedVersion)||expectedVersion<0||expectedVersion>=2147483647||!file||!validSize(file.size)||!validName(file.name,file.type))throw Error("Select PDF, DOCX, XLSX, PNG or JPEG up to 5 MiB.");
   const bytes=await file.arrayBuffer();storage.check();
   if(bytes.byteLength!==file.size)throw Error("Selected file size changed.");
   const signature=signatures[file.type]??[80,75,3,4];
   if(!signature.every((value,index)=>new Uint8Array(bytes)[index]===value))throw Error("Select a document with a matching file signature.");
   const digest=await checksum(bytes),objectId=crypto.randomUUID();
   const path=["native_library_lead",workspaceId,lead,storage.actor,objectId].join("/");
   let uploadError;try{await storage.transfer(path,"POST",new Blob([bytes],{type:file.type}),file.type);}catch(error){uploadError=error;}
   let stored;try{stored=await storage.read(path);}catch(error){throw uploadError??error;}
   if(!sameBytes(bytes,stored)||await checksum(stored)!==digest)throw Error("Document upload failed byte verification.");
   const result=await rpc("project_leads_native_lead_document_commit_v1",lead,{p_category:category,p_expected_version:expectedVersion,p_object_id:objectId,p_filename:file.name,p_mime_type:file.type,p_size_bytes:file.size,p_checksum:digest},"project-leads-native-lead-document-commit-v1");
   const d=result.document;
   if(!validRow(d)||!d.current||!d.nativeAvailable||d.fileVersion!==expectedVersion+1||d.filename!==file.name||d.category!==category||d.mimeType!==file.type||d.sizeBytes!==file.size||d.checksum!==digest||d.scannedAt!==null||d.contentIndexed)throw Error("Unexpected upload receipt. Refresh before retrying.");
   return result;
  },
  async download(lead,attachmentId,preview=false){
   if(!isWorkspaceId(attachmentId)||typeof preview!=="boolean")throw Error("Invalid attachment.");
   const r=await rpc("project_leads_native_lead_document_read_v1",lead,{p_attachment_id:attachmentId,p_preview:preview},"project-leads-native-lead-document-v1");
   const p=typeof r.objectPath==="string"?r.objectPath.split("/"):[];
   if(r.attachmentId!==attachmentId||p.length!==5||p[0]!=="native_library_lead"||p[1]!==workspaceId||p[2]!==lead||!isWorkspaceId(p[3])||!isWorkspaceId(p[4])||!validSize(r.sizeBytes)||!validName(r.filename,r.mimeType)||!validChecksum(r.checksum)||(preview&&!supportsDocumentPreview(r.mimeType)))throw Error("Invalid saved lead attachment.");
   const bytes=await storage.read(r.objectPath);
   if(bytes.byteLength!==r.sizeBytes||await checksum(bytes)!==r.checksum)throw Error("Document download failed byte verification.");
   return storage.link(bytes,r.mimeType);
  }
 };
}
