// CP08's existing signed, append-only PDF storage. No public URL or local-only record.
const maxBytes=5*1024*1024;
const pdfPrefix=[37,80,68,70,45];
const pdfName=name=>typeof name==='string'&&name===name.trim()&&Array.from(name).length<=240&&name.toLowerCase().endsWith('.pdf')&&!/[\x00-\x1f\x7f/\\]/.test(name);
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');
function verifyPdf(bytes){
 if(bytes.length<5||bytes.length>maxBytes||!pdfPrefix.every((byte,index)=>bytes[index]===byte))
  throw Error('Choose a valid PDF file up to 5 MiB.');
}
function encodeBytes(bytes){
 let text='';
 for(let start=0;start<bytes.length;start+=32768)text+=String.fromCharCode(...bytes.subarray(start,start+32768));
 return btoa(text);
}
export async function prepareOrderIntakePdf(blob,filename,id=crypto.randomUUID()){
 if(!pdfName(filename)||!(blob instanceof Blob)||!['','application/pdf'].includes(blob.type)||blob.size>maxBytes)
  throw Error('Choose a valid PDF file up to 5 MiB with a valid filename.');
 const bytes=new Uint8Array(await blob.arrayBuffer());
 verifyPdf(bytes);
 return {id,filename,sha256:await digest(bytes),byteCount:bytes.length,base64:encodeBytes(bytes),blob};
}
function scope(client,row){
 if(!row?.id||row.workspace_id!==client.workspaceId||!['native','legacy'].includes(row.record_kind)||
  !Number.isSafeInteger(row.revision)||row.revision<1)throw Error('Invalid Order Intake document scope.');
}
export async function saveOrderIntakePdf(client,row,prepared,category,metadata=null){
 scope(client,row);
 if(!['generated_confirmation','client_po'].includes(category)||!prepared?.id||!pdfName(prepared.filename))
  throw Error('Invalid Order Intake PDF.');
 const receipt=await client.request(()=>client.api.rpc('order_intake_save_document',{
  p_id:prepared.id,p_order_id:row.id,p_kind:row.record_kind,p_revision:row.revision,
  p_category:category,p_filename:prepared.filename,p_mime:'application/pdf',p_base64:prepared.base64,
  p_sha256:prepared.sha256,p_metadata:metadata}));
 if(receipt?.id!==prepared.id||receipt.sha256!==prepared.sha256||receipt.byteCount!==prepared.byteCount||!receipt.createdAt)
  throw Error('PDF storage receipt could not be confirmed. Retry the same file.');
 return receipt;
}
export async function readOrderIntakePdf(client,row,entry){
 scope(client,row);
 if(!entry?.stored||entry.workspace_id!==row.workspace_id||entry.order_id!==row.id||entry.record_kind!==row.record_kind||
  !['generated_confirmation','client_po'].includes(entry.category))throw Error('PDF is unavailable for this order.');
 const receipt=await client.request(()=>client.auth.authorized('/rest/v1/rpc/order_intake_read_document',{
  method:'POST',body:JSON.stringify({p_id:entry.id}),retryableRead:true}));
 if(receipt?.id!==entry.id||receipt.filename!==entry.filename||!pdfName(receipt.filename)||
  receipt.mimeType!=='application/pdf'||receipt.byteCount!==entry.byte_count||
  typeof receipt.base64!=='string'||receipt.base64.length>7100000||!/^[a-f0-9]{64}$/.test(receipt.sha256))
  throw Error('Stored PDF could not be verified.');
 const bytes=Uint8Array.from(atob(receipt.base64),c=>c.charCodeAt(0));
 verifyPdf(bytes);
 if(bytes.length!==receipt.byteCount||await digest(bytes)!==receipt.sha256)throw Error('Stored PDF failed integrity verification.');
 return {blob:new Blob([bytes],{type:'application/pdf'}),filename:receipt.filename};
}
export function downloadOrderIntakePdf(blob,filename){
 const url=URL.createObjectURL(blob);
 const link=document.createElement('a');
 link.href=url;link.download=filename;document.body.append(link);
 try{link.click();}finally{link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
}
