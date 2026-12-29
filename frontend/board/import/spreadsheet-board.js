/** New-board spreadsheet preparation is read-only until explicit commit. */
import {validateImportSheet} from './import-parse.js';
import {buildImportPlan,inferImportType,MAX_IMPORT_DESTINATION_COLUMNS} from './import-core.js';
import {executeBoardImportBatched} from './import-batches.js';
import {importDigest} from './import-durable.js';
import {validUuid} from '../../data.js';

export const spreadsheetBoardTypes=['text','number','status','email','date'];
const fail=message=>{throw new Error(message);};
const clean=value=>String(value??'').trim();
const uuid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const colors=['#7f8a9a','#4f7df3','#e64f70','#23b784','#6d5bd0','#2a9bb8','#d9a227','#d54a9c'];
function headerOf(entry){
 const values=entry?.values||[];
 const width=values.reduce((n,value,i)=>clean(value)?i+1:n,0);
 const headers=Array.from({length:width},(_,i)=>clean(values[i]));
 return headers.length>=2&&headers.every(x=>x&&x.length<=80)&&
  new Set(headers.map(x=>x.toLowerCase())).size===headers.length?headers:null;
}
export function spreadsheetHeaderChoices(raw){
 return (raw?.entries||[]).filter(entry=>headerOf(entry)).map(entry=>({row:entry.number,headers:headerOf(entry)}));
}
export function selectSpreadsheetHeader(raw,row){
 const selected=raw.entries.find(e=>e.number===Number(row));
 const headers=headerOf(selected);
 if(!headers)fail('Choose a header row with at least two unique, nonempty column names (80 characters maximum).');
 if(headers.length>100)fail('A new-board spreadsheet may contain at most 100 source columns.');
 const entries=raw.entries.filter(e=>e.number>selected.number&&e.values.some(value=>clean(value)));
 if(entries.some(e=>e.values.slice(headers.length).some(value=>clean(value))))fail('A data row contains values beyond the selected headers. Choose the correct header or repair the source.');
 if(entries.length>8000)fail('New-board creation supports at most 8,000 data rows; split the source file.');
 const rows=entries.map(e=>Array.from({length:headers.length},(_,i)=>e.values[i]??''));
 const rowSet=new Set(entries.map(e=>e.number));
 return {...validateImportSheet(headers,rows),worksheet:raw.worksheet||raw.name,headerRow:selected.number,
   rowNumbers:entries.map(e=>e.number),formulaWarnings:(raw.formulaWarnings||[]).filter(w=>rowSet.has(w.row)),
   omittedAbove:raw.entries.filter(e=>e.number<selected.number).map(e=>e.number)};
}
function statusLabels(values){
 const labels=[...new Set(values.map(clean).filter(Boolean))];
 if(labels.length<1||labels.length>40||labels.some(x=>x.length>80||/^[=+@]/.test(x)||/^-(?!\d)/.test(x))||
  new Set(labels.map(x=>x.toLowerCase())).size!==labels.length)
  fail('Status needs 1–40 unambiguous labels of at most 80 characters. Choose Text to keep incompatible labels.');
 return labels.map((name,i)=>({id:'import_'+(i+1),name,color:colors[i%colors.length],active:true,description:''}));
}
export function suggestSpreadsheetTypes(sheet,itemIndex){
 return sheet.headers.map((name,i)=>{
  if(i===itemIndex)return 'item';
  const values=sheet.rows.map(row=>row[i]).filter(v=>clean(v));
  if(!values.length)return 'text';
  const inferred=inferImportType(name,values);
  if(['number','email','date'].includes(inferred))return inferred;
  if(new Set(values.map(clean)).size<=9){
   try{statusLabels(values);return 'status';}catch{/* avoid collapsing case-distinct labels */}
  }
  return 'text';
 });
}
function mappingsFor(sheet,types,columns){
 return sheet.headers.map((source,i)=>{
  if(types[i]==='item')return {source,action:'item',type:'text'};
  if(types[i]==='skip')return {source,action:'skip',type:'text'};
  const c=columns.find(x=>x.name===source&&x.data_type===types[i]);
  if(!c)fail('A reviewed spreadsheet column is missing from the Board.');
  return {source,action:'existing',columnId:c.id,type:types[i]};
 });
}
const matches={behavior:'add-new',scope:'board'};
function planFor(sheet,detail,types,extendedReferences){
 if(detail.groups.length!==1)fail('The new Board group changed; inspect the Board before continuing.');
 const mappings=mappingsFor(sheet,types,detail.columns);
 const group={action:'existing',groupId:detail.groups[0].id};
 return {mappings,group,plan:buildImportPlan({sheet,detail,mappings,group,matches,extendedReferences})};
}
export function reviewSpreadsheetBoard({sheet,types,name,description='',workspaceId,formulaConfirmed=false,extendedReferences=false}){
 name=clean(name);
 if(!name||name.length>120)fail('Enter a Board name of 1–120 characters.');
 if(typeof description!=='string'||description.length>1200)fail('Board description must not exceed 1,200 characters.');
 if(!validUuid(workspaceId))fail('Select the signed workspace.');
 if(!Array.isArray(types)||types.length!==sheet.headers.length||types.filter(t=>t==='item').length!==1||
  types.some(t=>!['item','skip',...spreadsheetBoardTypes].includes(t)))fail('Select exactly one Item-name column and supported column types.');
 if(types.filter(t=>t!=='item'&&t!=='skip').length>MAX_IMPORT_DESTINATION_COLUMNS)
  fail('Our Board supports 30 physical columns. Explicitly exclude the additional source columns.');
 const columns=sheet.headers.flatMap((source,i)=>{
  const type=types[i];
  if(type==='item'||type==='skip')return [];
  return [{name:source,data_type:type,config:type==='status'?{labels:statusLabels(sheet.rows.map(row=>row[i]))}:{}}];
 });
 const reviewedSheet={...sheet,formulaWarningsConfirmed:formulaConfirmed};
 const detail={board:{id:uuid(1),workspace_id:workspaceId,name,description,status:'active',updated_at:'2026-01-01T00:00:00.000Z'},
  groups:[{id:uuid(2),title:'Main group'}],items:[],values:[],
  columns:columns.map((c,i)=>({...c,id:uuid(i+3),column_key:'col_'+i,visible:true,position:i,system_key:null}))};
 // The real existing importer validates every title and typed cell before any write.
 const draft=planFor(reviewedSheet,detail,types,extendedReferences);
 return {name,description,sheet:reviewedSheet,types:[...types],columns,workspaceId,
  primaryLabel:sheet.headers[types.indexOf('item')],extendedReferences,preview:draft.plan.preview};
}
function same(a,b){return JSON.stringify(a)===JSON.stringify(b);}
function checkExistingPrefix(review,detail){
 if(detail.board?.workspace_id!==review.workspaceId||detail.board?.name!==review.name||
   detail.board?.description!==review.description||detail.columns.length!==review.columns.length)
  fail('The recovered Board is different from the reviewed source. Inspect it before continuing.');
 const draft=planFor(review.sheet,detail,review.types,review.extendedReferences);
 const group=draft.group.groupId,items=[...(detail.items||[])].sort((a,b)=>a.position-b.position);
 if(items.length>draft.plan.readback.rows.length||items.some((item,i)=>item.group_id!==group||item.archived_at||item.position!==i))
  fail('The recovered Board contains unexpected records or order. Inspect it before continuing.');
 const byCell=new Map((detail.values||[]).map(v=>[v.item_id+':'+v.column_id,v.value]));
 for(let i=0;i<items.length;i++){
  const actual=items[i],expected=draft.plan.readback.rows[i];
  if(actual.title!==expected.title)fail('Existing row '+(i+1)+' differs from the reviewed source.');
  for(const mapping of draft.mappings.filter(m=>m.action==='existing')){
   const value=byCell.get(actual.id+':'+mapping.columnId)??null;
   if(!same(value,expected.values[mapping.source]??null))fail('Existing row '+(i+1)+' contains changed values. No duplicate rows were submitted.');
  }
 }
 return {completed:items.length,draft};
}
const markerKey=(user,workspace)=>'apsyntra:spreadsheet-board:'+user+':'+workspace;
async function retryExact(rpc,name,args,onUncertain=()=>{}){
 try{return await rpc(name,args);}
 catch(error){
  const code=Number(error?.status);
  if(Number.isInteger(code)&&code>=400&&code<500&&![408,429].includes(code))throw error;
  onUncertain();
  return rpc(name,args); // Same exact server idempotency key; never issue a different intent.
 }
}
export async function createSpreadsheetBoard({api,auth,review,folderId=null,storage=globalThis.localStorage,
  crypto=globalThis.crypto,locks=globalThis.navigator?.locks,onProgress=()=>{}}){
 const actor=await auth.getVerifiedUser(),ctx=await api.context();
 if(!validUuid(actor?.id)||auth.userId!==actor.id||ctx.user_id!==actor.id||
   ctx.workspace_id!==review.workspaceId||ctx.profile?.status!=='active')fail('Signed workspace changed. Review again.');
 if(!storage||!crypto?.randomUUID)fail('Secure recovery storage is unavailable. No Board was created.');
 const digest=await importDigest({name:review.name,description:review.description,types:review.types,
  sheet:review.sheet,folderId,extendedReferences:review.extendedReferences},crypto);
 const storageKey=markerKey(actor.id,review.workspaceId);
 const run=async()=>{
 const stored=storage.getItem(storageKey);
 let intent;
 if(stored){
  try{intent=JSON.parse(stored);}catch{fail('A previous import recovery marker is invalid. Do not create a duplicate Board.');}
  if(intent.sourceDigest!==digest||!validUuid(intent.requestId))fail('A prior spreadsheet Board creation is unresolved. Reselect the identical file, Board name, folder and mapping to recover it.');
 }else{
  intent={sourceDigest:digest,requestId:crypto.randomUUID()};
  storage.setItem(storageKey,JSON.stringify(intent)); // Must succeed before the first write.
 }
 let owned=JSON.stringify(intent);
 const assertOwnership=()=>{
  if(storage.getItem(storageKey)!==owned)fail('Another tab changed this import recovery marker. Reopen the reviewed import.');
 };
 assertOwnership();
 const params={p_request_id:intent.requestId,p_workspace_id:review.workspaceId,p_folder_id:folderId,
  p_name:review.name,p_description:review.description,p_primary_label:review.primaryLabel,
  p_columns:review.columns,p_source_digest:digest};
 const rpc=(name,args)=>{assertOwnership();return api.rpc(name,args);};
 let boardId,uncertain=false;
 try{
  boardId=await retryExact(rpc,'wm_spreadsheet_board_create_once',params,()=>{uncertain=true;});
 }catch(error){
  // Only a fresh, definitively rejected first request can be abandoned. A
  // later rejection cannot disprove a preceding commit with lost acknowledgement.
  if(!stored&&!uncertain&&!intent.boardId&&[400,403,404,422].includes(Number(error?.status))&&storage.getItem(storageKey)===owned){
   storage.removeItem(storageKey);
   if(storage.getItem(storageKey)===null){
    const editable=Error(error.message||'Board creation was rejected.',{cause:error});
    editable.canEditReview=true;throw editable;
   }
  }
  throw error;
 }
 if(!validUuid(boardId)||intent.boardId&&intent.boardId!==boardId)fail('Board creation confirmation is uncertain. Reopen this import with the same source.');
 assertOwnership();
 intent={...intent,boardId};
 owned=JSON.stringify(intent);
 storage.setItem(storageKey,owned);
 const progressParams={p_request_id:intent.requestId,p_workspace_id:review.workspaceId,p_board_id:boardId};
 const readProgress=async()=>{const value=await api.rpc('wm_spreadsheet_board_progress',progressParams,{requestKind:'read'});
  if(!Number.isSafeInteger(value)||value<0||value>review.sheet.rows.length)fail('The signed import receipt count is invalid; inspect the Board before continuing.');
  return value;};
 const detail=await api.board(boardId,{importVerification:true});
 if(detail.board?.id!==boardId)fail('The returned Board does not match its creation receipt.');
 const {completed}=checkExistingPrefix(review,detail);
 if(await readProgress()!==completed)fail('The Board rows differ from the signed import receipt. No duplicate rows were submitted.');
 onProgress({boardId,completed,rows:review.sheet.rows.length});
 if(completed<review.sheet.rows.length){
  const sheet={...review.sheet,rows:review.sheet.rows.slice(completed),rowNumbers:review.sheet.rowNumbers.slice(completed)};
  const {mappings,group,plan}=planFor(sheet,detail,review.types,review.extendedReferences);
  const wrapped=new Proxy(api,{get(target,property){
   if(property==='rpc')return (name,args)=>['wm_import_board_wizard_atomic','wm_import_board_wizard_extended_atomic'].includes(name)?
    retryExact(rpc,'wm_spreadsheet_board_batch_once',{p_request_id:intent.requestId,p_workspace_id:review.workspaceId,...args}):
    rpc(name,args);
   const value=target[property];return typeof value==='function'?value.bind(target):value;
  }});
  await executeBoardImportBatched({api:wrapped,auth,detail,sheet,mappings,group,matches,
   extendedReferences:review.extendedReferences,approvedPlan:plan,
   onProgress:p=>onProgress({boardId,completed:completed+p.completed,rows:review.sheet.rows.length})});
 }
 const final=await api.board(boardId,{importVerification:true});
 if(final.board?.id!==boardId||checkExistingPrefix(review,final).completed!==review.sheet.rows.length||await readProgress()!==review.sheet.rows.length)
  fail('The created Board has not been fully reconciled. Reopen this import with the same reviewed source.');
 const finalContext=await api.context();
 if(finalContext.user_id!==actor.id||finalContext.workspace_id!==review.workspaceId||finalContext.profile?.status!=='active')
  fail('Signed workspace changed before completion. Reopen the original import.');
 assertOwnership();
 storage.removeItem(storageKey);
 return {boardId,rows:review.sheet.rows.length,columns:review.columns.length};
 };
 // One active operation per signed scope across tabs. Do not enqueue a second
 // click, which could become a new intent after the first tab completes.
 if(locks?.request)return locks.request(storageKey,{ifAvailable:true},lock=>{
  if(!lock){const error=Error('A spreadsheet import is active in another tab. Wait for it to finish.');error.canEditReview=true;throw error;}
  return run();
 });
 return run();
}
