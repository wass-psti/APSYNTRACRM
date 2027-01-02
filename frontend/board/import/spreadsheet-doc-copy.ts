/** 01D5B isolated adapter. No production wizard import or enabled write path.
 * Doc content is copied from an explicitly selected signed cell, never a URL
 * or spreadsheet title alone. Persist only identities and digests in recovery.
 */
import {validUuid} from "../../data.js";
import {BoardDocImages,loadBoardDoc} from "../collaboration/board-docs.js";
import {normalizeBoardDoc,inlineImageKeys,type BoardUpdateNode} from "../collaboration/ui/board-update-document.ts";

type Source={boardId:string;itemId:string;columnId:string;docId:string;title:string};
type SourceSnapshot=Source&{revision:number;content:BoardUpdateNode;images:Record<string,string>};
type ImageProof={sourceKey:string;sizeBytes:number;mimeType:string;sha256:string};
type Media=ImageProof&{targetKey:string};
type Review={source:Source;ordinal:number;sourceRow:number;position:number;revision:number;contentDigest:string;snapshotDigest:string;images:ImageProof[]};
type Target={workspaceId:string;requestId:string;boardId:string;itemId:string;columnId:string;sourceDigest:string;expectedUpdatedAt:string};
type Marker={version:1;actor:string;target:Target;review:Review;docId:string;media:Media[]};
type Api={rpc(name:string,args:Record<string,unknown>,options?:Record<string,unknown>):Promise<any>;context():Promise<any>;board(id:string,options:Record<string,unknown>):Promise<any>};
type Auth={userId:string;isSignedIn:boolean;getVerifiedUser():Promise<{id:string}>;token():Promise<string>};
type MediaStore={read(path:string):Promise<Blob|null>;upload(columnId:string,key:string,file:File):Promise<string>};
type Environment={api:Api;auth:Auth;workspaceId:string;current:()=>boolean;storage:Pick<Storage,"getItem"|"setItem"|"removeItem">;mediaStore?:(boardId:string,itemId:string)=>MediaStore;locks?:Pick<LockManager,"request">};
// The legacy JS constructor infers its default callback as the literal true.
// This typed adapter describes the actual runtime boolean callback contract.
const NativeDocImageStorage=BoardDocImages as unknown as new(auth:Auth,boardId:string,itemId:string,options:{current:()=>boolean})=>MediaStore;
const MAX_IMAGE=20*1024*1024;
const fail=(message:string):never=>{throw new Error(message);};
const uuid=(s:unknown):s is string=>typeof s==="string"&&validUuid(s);
const sha=(s:unknown):s is string=>typeof s==="string"&&/^[a-f0-9]{64}$/.test(s);
const canonical=(value:any):any=>Array.isArray(value)?value.map(canonical):value&&typeof value==="object"?Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])])):value;
const equal=(a:unknown,b:unknown)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
const digest=async(value:BufferSource)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",value)),n=>n.toString(16).padStart(2,"0")).join("");
const jsonDigest=(value:unknown)=>digest(new TextEncoder().encode(JSON.stringify(canonical(value))));
const targetPath=(target:Target,key:string)=>target.boardId+"/"+target.itemId+"/doc-"+target.columnId+"-"+key;
const validPath=(path:unknown,key:string):path is string=>{
 if(typeof path!=="string")return false;
 const parts=path.split("/"),tail=parts[2]??"";
 return parts.length===3&&uuid(parts[0])&&uuid(parts[1])&&tail.startsWith("doc-")&&uuid(tail.slice(4,40))&&tail.slice(40)==="-"+key&&uuid(key);
};
const missing=(error:any)=>error?.status===404||(error?.status===400&&["not_found","NoSuchKey"].includes(error?.code));
const duplicate=(error:any)=>error?.status===409||(error?.status===400&&/already.?exists/i.test(String(error?.code)+" "+String(error?.message)));
const verifyCurrent=(env:Environment,actor:string)=>{
 if(env.auth.isSignedIn!==true||env.auth.userId!==actor||!env.current())fail("Signed Doc import context changed.");
};
async function scope(env:Environment,actor=env.auth.userId){
 verifyCurrent(env,actor);
 const user=await env.auth.getVerifiedUser(),ctx=await env.api.context();
 if(!uuid(actor)||user?.id!==actor||ctx?.user_id!==actor||ctx.workspace_id!==env.workspaceId||ctx.profile?.status!=="active")fail("Signed Doc import scope changed.");
 verifyCurrent(env,actor);return actor;
}
function storageFor(env:Environment,boardId:string,itemId:string):MediaStore{
 return env.mediaStore?.(boardId,itemId)??new NativeDocImageStorage(env.auth,boardId,itemId,{current:env.current});
}
async function readSnapshot(env:Environment,source:Source):Promise<SourceSnapshot>{
 if(![source.boardId,source.itemId,source.columnId,source.docId].every(uuid)||typeof source.title!=="string"||!source.title.trim())fail("Choose an actual source Doc.");
 const detail=await env.api.board(source.boardId,{complete:false,includeItems:false,freshRead:true});
 if(detail?.board?.id!==source.boardId||detail.board.workspace_id!==env.workspaceId||detail.board.status!=="active"||detail.board.archived_at||detail.board.trashed_at||
 !detail.columns?.some((col:any)=>col.id===source.columnId&&col.data_type==="doc"&&col.visible!==false))fail("Source Doc column is unavailable.");
 const {doc}=await loadBoardDoc(env.api,source.boardId,source.itemId,source.columnId);
 if(!doc||doc.id!==source.docId||doc.title!==source.title)throw Error("Source Doc identity or title changed.");
 // Reject malformed or unsupported stored rich JSON instead of silently
 // normalizing it into a different document.
 const normal=normalizeBoardDoc(doc.content).document;
 if(!equal(normal,doc.content))fail("Source Doc requires native editor review before import.");
 const keys=inlineImageKeys(normal).sort();
 if(!equal(keys,Object.keys(doc.images).sort())||keys.some(key=>!validPath(doc.images[key],key)))fail("Source Doc image manifest differs from its document.");
 return {...source,revision:doc.revision,content:normal,images:doc.images};
}
async function inspectImage(env:Environment,path:string,key:string,actor:string){
 if(!validPath(path,key))fail("Invalid private Doc image path.");
 verifyCurrent(env,actor);
 const [boardId,itemId]=path.split("/");
 // Existing signed storage policy is used for every byte. No public URLs,
 // no service credentials, no file name inference and no external fetch.
 const blob=await storageFor(env,boardId,itemId).read(path);
 if(!blob||!blob.size||blob.size>MAX_IMAGE)fail("Source Doc image is unavailable or exceeds 20 MB.");
 const bytes=new Uint8Array(await blob!.arrayBuffer());verifyCurrent(env,actor);
 const at=(...n:number[])=>n.every((v,i)=>bytes[i]===v);
 const ascii=(offset:number,value:string)=>Array.from(value).every((v,i)=>bytes[offset+i]===v.charCodeAt(0));
 const mime=at(137,80,78,71,13,10,26,10)?"image/png":at(255,216,255)?"image/jpeg":ascii(0,"RIFF")&&ascii(8,"WEBP")?"image/webp":ascii(0,"GIF87a")||ascii(0,"GIF89a")?"image/gif":null;
 if(!mime||mime!==blob!.type)fail("Source Doc image format is unsupported or differs.");
 const proof={sourceKey:key,sizeBytes:bytes.byteLength,mimeType:mime!,sha256:await digest(bytes)};
 verifyCurrent(env,actor);return {proof,bytes,blob:blob!};
}
/** Source-only payload sealed in the unified reviewed cell before creation. */
export function reviewedDocPayload(review:Review){
 return {contract:"wm-spreadsheet-doc-source-v2",source:{...review.source,revision:review.revision},
  snapshotDigest:review.snapshotDigest,images:review.images.map(image=>({...image}))};
}
export async function reviewDocCopy(env:Environment,source:Source,ordinal:number,sourceRow:number,position:number):Promise<Review>{
 if(!Number.isSafeInteger(ordinal)||ordinal<0||ordinal>=8000||!Number.isSafeInteger(sourceRow)||sourceRow<1||sourceRow>1048576||
  !Number.isSafeInteger(position)||position<0||position>29)fail("Invalid worksheet row or column.");
 const actor=await scope(env),snapshot=await readSnapshot(env,source),images:ImageProof[]=[];
 if(Object.keys(snapshot.images).length>60)fail("Source Doc has more than 60 images.");
 for(const key of Object.keys(snapshot.images).sort())images.push((await inspectImage(env,snapshot.images[key],key,actor)).proof);
 await scope(env,actor);
 if(!equal(snapshot,await readSnapshot(env,source)))fail("Source Doc changed during review.");
 // Only the authoritative signed native Doc row is hashed. This narrow
 // endpoint preserves the ordinary spreadsheet digest limit and returns no
 // source content or raw image paths, only the bound identity and digest.
 const sealed=await env.api.rpc("wm_spreadsheet_doc_source_digest_v2",{p_workspace_id:env.workspaceId,p_board_id:source.boardId,
  p_item_id:source.itemId,p_column_id:source.columnId,p_doc_id:source.docId,p_revision:snapshot.revision},{freshRead:true});
 if(sealed?.contract!=="wm-spreadsheet-doc-source-digest-v2"||sealed.boardId!==source.boardId||sealed.itemId!==source.itemId||
  sealed.columnId!==source.columnId||sealed.docId!==source.docId||sealed.title!==source.title||sealed.revision!==snapshot.revision||
  !sha(sealed.snapshotDigest))fail("Reviewed source snapshot digest unavailable.");
 await scope(env,actor);
 return {source,ordinal,sourceRow,position,revision:snapshot.revision,contentDigest:await jsonDigest(snapshot),snapshotDigest:sealed.snapshotDigest,images};
}
function markerKey(actor:string,target:Target,review:Review){
 return ["apsyntra:doc-import-v2",actor,target.workspaceId,target.requestId,target.columnId,review.ordinal].join(":");
}
function durableMarker(env:Environment,actor:string,target:Target,review:Review):Marker{
 const key=markerKey(actor,target,review);let existing:string|null;
 try{existing=env.storage.getItem(key);}catch{return fail("Recovery storage is unavailable; no Doc upload or save was sent.");}
 if(existing!==null){
  let mark:Marker;try{mark=JSON.parse(existing);}catch{return fail("Original Doc recovery marker is invalid; reconcile first.");}
  if(mark.version!==1||mark.actor!==actor||!equal(mark.review,review)||!equal({...mark.target,expectedUpdatedAt:target.expectedUpdatedAt},target)||!uuid(mark.docId)||
  !Number.isFinite(Date.parse(mark.target.expectedUpdatedAt))||!Array.isArray(mark.media)||!equal(mark.media.map(({targetKey,...image})=>image),review.images)||
  mark.media.some(m=>!uuid(m.targetKey)||review.images.some(i=>i.sourceKey===m.targetKey))||new Set(mark.media.map(m=>m.targetKey)).size!==mark.media.length)fail("Original Doc recovery differs; reconcile without overwriting.");
  return mark;
 }
 const mark:Marker={version:1,actor,target:{...target},review:structuredClone(review),docId:crypto.randomUUID(),media:review.images.map(image=>({...image,targetKey:crypto.randomUUID()}))};
 try{const value=JSON.stringify(mark);env.storage.setItem(key,value);if(env.storage.getItem(key)!==value)fail("Recovery marker did not persist.");}catch{return fail("Recovery storage is unavailable; no Doc upload or save was sent.");}
 return mark;
}
export function remapDocImages(content:BoardUpdateNode,media:Media[]):BoardUpdateNode{
 const map=new Map(media.map(m=>[m.sourceKey,m.targetKey]));
 const walk=(n:BoardUpdateNode):BoardUpdateNode=>{
  const out={...n};
  if(n.type==="attachmentImage"){
   const target=map.get(String(n.attrs?.fileKey));if(!target)fail("Unmapped Doc image.");
   out.attrs={...n.attrs,fileKey:target};
  }
  if(n.content)out.content=n.content.map(walk);
  return out;
 };
 if(!equal(inlineImageKeys(content).sort(),[...map.keys()].sort()))fail("Doc image manifest changed.");
 return walk(content);
}
async function verifyImageAt(env:Environment,path:string,media:Media,actor:string,expected:Uint8Array){
 const received=await inspectImage(env,path,media.targetKey,actor);
 if(received.proof.sha256!==media.sha256||received.proof.sizeBytes!==media.sizeBytes||received.proof.mimeType!==media.mimeType||received.bytes.some((b,i)=>b!==expected[i]))fail("Destination Doc image bytes differ; reconcile without replacing.");
}
async function stageImage(env:Environment,mark:Marker,snapshot:SourceSnapshot,media:Media){
 const source=await inspectImage(env,snapshot.images[media.sourceKey],media.sourceKey,mark.actor);
 const {targetKey,...reviewed}=media;
 if(!equal(source.proof,reviewed))fail("Reviewed source image bytes changed.");
 const path=targetPath(mark.target,targetKey);
 try{await verifyImageAt(env,path,media,mark.actor,source.bytes);return;}catch(error){if(!missing(error))throw error;}
 verifyCurrent(env,mark.actor);
 let uploaded:string|undefined;
 try{
  uploaded=await storageFor(env,mark.target.boardId,mark.target.itemId).upload(mark.target.columnId,targetKey,new File([source.blob],targetKey,{type:media.mimeType}));
 }catch(error:any){
  // Unknown transport and immutable-name conflict may be reconciled only
  // through exact signed byte readback. Never replace or remove an object.
  if(error?.status!==undefined&&!duplicate(error))throw error;
 }
 if(uploaded!==undefined&&uploaded!==path)fail("Destination image path differs.");
 await verifyImageAt(env,path,media,mark.actor,source.bytes);
}
async function copyLocked(env:Environment,target:Target,review:Review){
 if(![target.workspaceId,target.requestId,target.boardId,target.itemId,target.columnId].every(uuid)||target.workspaceId!==env.workspaceId||
 target.boardId===review.source.boardId||!sha(target.sourceDigest)||!sha(review.contentDigest)||!sha(review.snapshotDigest)||!Number.isFinite(Date.parse(target.expectedUpdatedAt)))fail("Invalid reviewed Doc destination.");
 const actor=await scope(env),snapshot=await readSnapshot(env,review.source);
 if(snapshot.revision!==review.revision||await jsonDigest(snapshot)!==review.contentDigest||!equal(Object.keys(snapshot.images).sort(),review.images.map(i=>i.sourceKey).sort()))fail("Reviewed source Doc changed.");
 const mapping=await env.api.rpc("wm_spreadsheet_review_cell_check_v2",{p_workspace_id:target.workspaceId,p_request_id:target.requestId,p_board_id:target.boardId,
  p_ordinal:review.ordinal,p_item_id:target.itemId,p_column_id:target.columnId,p_expected_type:"doc",p_reviewed_payload:reviewedDocPayload(review)},{freshRead:true});
 if(mapping?.contract!=="wm-spreadsheet-review-cell-check-v2"||mapping.sourceRow!==review.sourceRow||mapping.ordinal!==review.ordinal||
  mapping.itemId!==target.itemId||mapping.columnId!==target.columnId)fail("Signed reviewed Doc cell identity differs.");
 const detail=await env.api.board(target.boardId,{complete:false,includeItems:false,freshRead:true});
 if(detail?.board?.id!==target.boardId||detail.board.workspace_id!==target.workspaceId||detail.board.status!=="active"||
 !detail.columns?.some((c:any)=>c.id===target.columnId&&c.data_type==="doc"&&c.position===review.position&&c.visible!==false&&c.column_key?.startsWith("custom_")))fail("Destination Doc column changed.");
 const observed=await loadBoardDoc(env.api,target.boardId,target.itemId,target.columnId);
 if(!observed.canEdit)fail("Destination Doc edit access denied.");
 // Before any upload persist the exact identities and original Board revision.
 let existingMarker:string|null;
 try{existingMarker=env.storage.getItem(markerKey(actor,target,review));}catch{return fail("Recovery storage is unavailable; no Doc upload or save was sent.");}
 if(existingMarker===null&&(observed.doc||detail.board.updated_at!==target.expectedUpdatedAt))fail("Destination Doc or Board changed before import.");
 const mark=durableMarker(env,actor,target,review);
 const assertOwnership=()=>{verifyCurrent(env,actor);if(env.storage.getItem(markerKey(actor,target,review))!==JSON.stringify(mark))fail("Original Doc recovery marker changed; reconcile before continuing.");};
 assertOwnership();
 const rewritten=remapDocImages(snapshot.content,mark.media);
 const images=Object.fromEntries(mark.media.map(m=>[m.targetKey,targetPath(mark.target,m.targetKey)]));
 if(observed.doc&&(!equal(observed.doc.content,rewritten)||!equal(observed.doc.images,images)||observed.doc.id!==mark.docId||observed.doc.revision!==1||observed.doc.title!==snapshot.title))fail("Destination Doc changed; reconcile without overwriting.");
 for(const media of mark.media){await scope(env,actor);assertOwnership();await stageImage(env,mark,snapshot,media);assertOwnership();}
 await scope(env,actor);
 if(!equal(snapshot,await readSnapshot(env,review.source)))fail("Reviewed source Doc changed.");
 assertOwnership();
 const receipt=await env.api.rpc("wm_spreadsheet_doc_copy_once_v2",{
  p_workspace_id:target.workspaceId,p_request_id:target.requestId,p_board_id:target.boardId,p_row_ordinal:review.ordinal,p_source_row:review.sourceRow,
  p_item_id:target.itemId,p_column_id:target.columnId,p_source_digest:target.sourceDigest,p_expected_updated_at:mark.target.expectedUpdatedAt,p_doc_id:mark.docId,p_source:snapshot,p_media:mark.media
 },{retryUnauthorized:false});
 if(receipt?.contract!=="wm-spreadsheet-doc-copy-v2"||receipt.boardId!==target.boardId||receipt.requestId!==target.requestId||receipt.ordinal!==review.ordinal||
 receipt.sourceRow!==review.sourceRow||receipt.itemId!==target.itemId||receipt.columnId!==target.columnId||receipt.docId!==mark.docId||receipt.revision!==1||
 receipt.title!==snapshot.title||!equal(receipt.images,images)||!Number.isFinite(Date.parse(receipt.updatedAt)))fail("Signed Doc receipt differs.");
 const saved=await loadBoardDoc(env.api,target.boardId,target.itemId,target.columnId);
 if(saved.doc?.id!==mark.docId||saved.doc.revision!==1||saved.doc.title!==snapshot.title||!equal(saved.doc.content,rewritten)||!equal(saved.doc.images,images))fail("Saved Doc readback differs.");
 for(const media of mark.media){
  const original=await inspectImage(env,snapshot.images[media.sourceKey],media.sourceKey,actor);
  if(original.proof.sha256!==media.sha256)fail("Reviewed source image changed.");
  await verifyImageAt(env,targetPath(target,media.targetKey),media,actor,original.bytes);
 }
 await scope(env,actor);
 assertOwnership();
 // The verified receipt stays in the import-level checkpoint. The cell marker
 // is intentionally retained until the whole import is certified, not deleted
 // here (a reload between cells must not generate a fresh Doc identity).
 return {receipt,markerKey:markerKey(actor,target,review)};
}

export async function copyReviewedDoc(env:Environment,target:Target,review:Review,{docCommitEnabled=false}={}){
 if(docCommitEnabled!==true)fail("Doc import write support has not passed signed acceptance.");
 // The enclosing spreadsheet workflow owns its workspace-level lock. This
 // supplementary cell lock also prevents two direct adapter calls from
 // allocating different immutable paths. Unsupported browsers fail closed
 // rather than making concurrent uploads with conflicting durable markers.
 const locks=env.locks??globalThis.navigator?.locks;
 if(!locks?.request)fail("Exclusive Doc import recovery is unavailable in this browser.");
 return locks.request(markerKey(env.auth.userId,target,review),{ifAvailable:true},lock=>{
  if(!lock)fail("This Doc import is already active in another tab.");
  return copyLocked(env,target,review);
 });
}
