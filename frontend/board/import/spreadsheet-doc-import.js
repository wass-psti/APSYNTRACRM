/** Native Doc import review and recovery. All document mutations use the
 * ordinary Board Doc API, never the scalar cell writer. */
import {loadBoardDoc,saveBoardDoc} from '../collaboration/board-docs.js';
import {importDigest} from './import-durable.js?v=cp-board-import-parity-01d2';
import {validUuid} from '../../data.js';

const fail=message=>{throw Error(message);};
const same=(a,b)=>{
 if(Object.is(a,b))return true;
 if(!a||!b||typeof a!=='object'||typeof b!=='object')return false;
 if(Array.isArray(a)||Array.isArray(b))return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>same(v,b[i]));
 const ak=Object.keys(a).sort(),bk=Object.keys(b).sort();
 return ak.length===bk.length&&ak.every((k,i)=>k===bk[i]&&same(a[k],b[k]));
};

/** One explicit format and title per source column. Native content is
 * normalized by the existing editor's review helper, injected from its bundle. */
export function reviewSpreadsheetDocs({sheet,types,docChoices,docReviewer}){
 if(typeof docReviewer!=='function')fail('Native Doc review is unavailable.');
 const choices=Object.create(null),cells=[],previews=[];
 for(const [i,type] of types.entries()){
  if(type!=='doc')continue;
  const name=sheet.headers[i],choice=Object.hasOwn(docChoices??{},name)?docChoices[name]:null;
  if(!choice||!['literal','native-json','skip'].includes(choice.mode))fail('Choose how to import Doc column '+name+'.');
  if(choice.mode==='skip'){choices[name]={mode:'skip'};continue;}
  const title=String(choice.title??'').trim();
  if(!title)fail('Choose a title for documents in '+name+'.');
  choices[name]={mode:choice.mode,title};
  for(const [rowIndex,row] of sheet.rows.entries()){
   const raw=row[i]??'';
   if(typeof raw!=='string'&&typeof raw!=='number'&&typeof raw!=='boolean')fail('Doc source must be text in '+name+'.');
   try{
    const value=docReviewer({mode:choice.mode,title,source:String(raw)});
    if(value.kind==='doc'){
     cells.push({rowIndex,sourceIndex:i,name,title:value.title,content:value.content});
     if(previews.filter(p=>p.sourceIndex===i).length<3){const end=/[\uD800-\uDBFF]/.test(value.plainText.charAt(1199))?1199:1200;previews.push({sourceIndex:i,name,row:sheet.rowNumbers?.[rowIndex]??rowIndex+2,text:value.plainText.slice(0,end),truncated:value.plainText.length>end,lineEndingsNormalized:value.lineEndingsNormalized});}
    }
   }catch(error){fail('Row '+(sheet.rowNumbers?.[rowIndex]??rowIndex+2)+' · '+name+': '+error.message);}
  }
 }
 return {choices:{...choices},cells,previews};
}

/** Stable document ID scoped to the real Board creation intent and real cell.
 * Never derive a document ID from a row title or guessed column position. */
async function docId(crypto,requestId,itemId,columnId){
 const hex=await importDigest(['native-doc-v1',requestId,itemId,columnId],crypto);
 return hex.slice(0,8)+'-'+hex.slice(8,12)+'-4'+hex.slice(13,16)+'-8'+hex.slice(17,20)+'-'+hex.slice(20,32);
}

/** Existing identified import receipt is authoritative even when two source
 * rows have identical item names and literal cells. Never infer row identity
 * from content or mutable order alone. */
export async function verifySpreadsheetDocRows(api,params,detail,count){
 const receipt=await api.rpc('wm_spreadsheet_attachment_rows_v1',params,{requestKind:'read',freshRead:true});
 const items=[...(detail.items||[])].sort((a,b)=>a.position-b.position);
 const rows=receipt?.rows;
 if(receipt?.contract!=='wm-spreadsheet-attachment-rows-v1'||receipt.boardId!==params.p_board_id||
  receipt.requestId!==params.p_request_id||!Array.isArray(rows)||rows.length!==count||items.length!==count||
  new Set(rows.map(r=>r.itemId)).size!==count||rows.some((r,i)=>r.ordinal!==i||!validUuid(r.itemId)||r.itemId!==items[i].id||items[i].position!==i))
  fail('The identified import row receipt differs from the actual Board. Stop and inspect it before resuming.');
 return rows.map(r=>r.itemId);
}

/** A compact journal binds the verified full row order and physical Doc column
 * IDs before any Doc writes. On recovery, compare the identical binding. */
export function bindSpreadsheetDocTargets(review,detail){
 const items=[...(detail.items||[])].sort((a,b)=>a.position-b.position);
 if(items.length!==review.sheet.rows.length||items.some((item,i)=>item.position!==i||!validUuid(item.id))||
  new Set(items.map(item=>item.id)).size!==items.length)fail('The actual imported Doc row identities cannot be verified.');
 const columns=review.types.flatMap((type,i)=>type==='doc'?[detail.columns.find(c=>c.data_type==='doc'&&c.name===review.sheet.headers[i])?.id]:[]);
 if(columns.some(id=>!validUuid(id))||new Set(columns).size!==columns.length)fail('The actual imported Doc column identities cannot be verified.');
 return {itemIds:items.map(item=>item.id),columnIds:columns};
}

/** Check actual cell pointers against precisely reviewed targets (including
 * blank/skipped cells). A final pass requires every planned Doc pointer. */
export async function verifySpreadsheetDocPointers({review,detail,crypto,requestId,complete=false}){
 const binding=bindSpreadsheetDocTargets(review,detail);
 const columns=new Map(review.types.flatMap((type,i)=>type==='doc'?[[i,detail.columns.find(c=>c.data_type==='doc'&&c.name===review.sheet.headers[i]).id]]:[]));
 const expected=new Map();
 for(const cell of review.docReview.cells){
  const itemId=binding.itemIds[cell.rowIndex],columnId=columns.get(cell.sourceIndex);
  expected.set(itemId+':'+columnId,{doc:await docId(crypto,requestId,itemId,columnId),title:cell.title});
 }
 const docColumns=new Set(binding.columnIds),seen=new Set();
 for(const value of detail.values||[]){
  if(!docColumns.has(value.column_id)||value.value==null)continue;
  const key=value.item_id+':'+value.column_id;
  if(seen.has(key)||!same(value.value,expected.get(key)))fail('A Doc cell pointer differs from the reviewed import. Inspect the Board before continuing.');
  seen.add(key);
 }
 if(complete&&seen.size!==expected.size)fail('Some imported Doc cell pointers could not be verified.');
 return binding;
}

/** No overwrite: revision zero only, exact readback on success or an uncertain
 * response. Previously verified documents must still match exactly on resume.
 * No parallel document writes; the Import marker is retained until all reconcile. */
export async function persistSpreadsheetDocs({api,auth,actorId,boardId,requestId,review,detail,crypto,journal,saveJournal,onProgress=()=>{},assertOwnership}){
 const binding=await verifySpreadsheetDocPointers({review,detail,crypto,requestId});
 if(journal&&!same(journal.binding,binding))fail('The recovered Doc target identities changed. No documents were submitted.');
 let completed=journal?.completed??0;
 if(!Number.isSafeInteger(completed)||completed<0||completed>review.docReview.cells.length)fail('Invalid Doc recovery progress.');
 if(!journal)saveJournal({binding,completed});
 const columns=new Map(review.types.flatMap((type,i)=>type==='doc'?[[i,detail.columns.find(c=>c.data_type==='doc'&&c.name===review.sheet.headers[i]).id]]:[]));
 const verifyScope=()=>{assertOwnership();if(auth.userId!==actorId)fail('Signed user changed before document import.');};
 const count=review.docReview.cells.length;
 for(const [index,cell] of review.docReview.cells.entries()){
  verifyScope();
  const itemId=binding.itemIds[cell.rowIndex],columnId=columns.get(cell.sourceIndex);
  const id=await docId(crypto,requestId,itemId,columnId);
  const exact=doc=>doc?.id===id&&doc.revision===1&&doc.title===cell.title&&same(doc.content,cell.content)&&same(doc.images,{});
  let found=await loadBoardDoc(api,boardId,itemId,columnId);
  verifyScope();
  if(found.doc&&!exact(found.doc))fail('A Doc cell was changed independently. No existing document was overwritten.');
  if(!found.doc){
   if(index<completed)fail('A previously verified Doc was removed. Inspect the Board before continuing.');
   if(!found.canEdit)fail('This Doc cell cannot be edited.');
   let problem;
   try{await saveBoardDoc(api,boardId,itemId,columnId,{id,revision:0,title:cell.title,content:cell.content,images:{}});}
   catch(error){problem=error;}
   verifyScope();
   found=await loadBoardDoc(api,boardId,itemId,columnId);
   verifyScope();
   if(!exact(found.doc))throw problem??Error('Document persistence could not be verified. Resume the identical import.');
  }
  if(index>=completed){
   completed=index+1;
   saveJournal({binding,completed});
  }
  onProgress({boardId,completed:review.sheet.rows.length,rows:review.sheet.rows.length,docsCompleted:Math.max(index+1,completed),docs:count});
 }
 return completed;
}
