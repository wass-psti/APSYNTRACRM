/** New-board spreadsheet preparation is read-only until explicit commit. */
import {createImportFormulaManifest,bindImportFormulas} from './import-formula-review.js';
import {reviewSpreadsheetDocs,persistSpreadsheetDocs,verifySpreadsheetDocPointers,verifySpreadsheetDocRows} from './spreadsheet-doc-import.js';
import {validateImportSheet} from './import-parse.js';
import {buildImportPlan,inferImportType,hasPaddedIntegerText,valueAsType,MAX_IMPORT_DESTINATION_COLUMNS} from './import-core.js?v=cp-board-import-parity-01d2-cp-board-import-padded-identifiers-01';
import {executeBoardImportBatched} from './import-batches.js?v=cp-board-import-parity-01d2';
import {importDigest} from './import-durable.js?v=cp-board-import-parity-01d2';
import {validUuid} from '../../data.js';
import {createImportDropdownConfig,buildImportPeopleIndex,resolveImportPeople,verifyImportPeopleDirectory} from './import-native-identities.js?v=cp-board-import-parity-01d2';
import {detectMondayCheckboxMarkers} from '../../monday-import-compat.js';

export const spreadsheetBoardTypes=['text','long_text','number','status','email','date','checkbox','url','timeline','dropdown','people'];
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
 if(labels.length>50||labels.some(x=>x.length>80||/^[=+@]/.test(x)||/^-(?!\d)/.test(x))||
  new Set(labels.map(x=>x.toLowerCase())).size!==labels.length)
  fail('Status needs up to 50 unambiguous labels of at most 80 characters. Choose Text to keep incompatible labels.');
 // Keep legacy IDs when safe, including for unfinished imports.
 // Otherwise choose a deterministic prefix disjoint from all source labels.
 const names=new Set(labels.map(x=>x.toLowerCase()));
 let prefix='import_';
 while(labels.some((_,i)=>names.has(prefix+(i+1))))prefix='_'+prefix;
 return (labels.length?labels:['Default Label']).map((name,i)=>({id:prefix+(i+1),name,color:colors[i%colors.length],active:true,description:''}));
}
export function spreadsheetHasTime(values){
 return values.some(value=>/\d{2}:\d{2}/.test(clean(value)));
}
function validType(values,type,config={}){
 try{values.forEach(v=>valueAsType(v,type,config,true));return true;}catch{return false;}
}
export function suggestSpreadsheetTypes(sheet,itemIndex){
 return sheet.headers.map((name,i)=>{
  if(i===itemIndex)return 'item';
  const values=sheet.rows.map(row=>row[i]).filter(v=>clean(v)&&clean(v)!=='<NULL>');
  if(!values.length)return 'text';
  const inferred=inferImportType(name,values);
  if(/^long text$/i.test(name))return 'long_text';
  if(/^text$/i.test(name))return 'text';
  if(validType(values,'timeline'))return 'timeline';
  if(validType(values,'url'))return 'url';
  if(validType(values,'email'))return 'email';
  if(values.some(v=>clean(v).length>1000||/[\r\n]/.test(clean(v))))return 'long_text';
  if(detectMondayCheckboxMarkers(sheet,name)||inferred==='checkbox'&&validType(values,'checkbox')&&(!values.every(v=>/^[01]$/.test(clean(v)))||/checkbox|^is |checked|enabled|active/i.test(name)))return 'checkbox';
  // Keep identifier-like integer text out of the generic numeric fallback.
  if(inferred==='text'&&hasPaddedIntegerText(values))return 'text';
  if(inferred==='number')return validType(values,'number')?'number':'text';
  if(values.every(v=>/^[+-]?[\d.,]+$/.test(clean(v))))return validType(values,'number')?'number':'text';
  if(inferred==='date'||spreadsheetHasTime(values)){
   return validType(values,'date',{include_time:spreadsheetHasTime(values)})?'date':'text';
  }
  if(new Set(values.map(clean)).size<=9||inferred==='status'){
   try{statusLabels(values);return 'status';}catch{/* keep distinct labels as Text */}
  }
  return 'text';
 });
}
function mappingsFor(sheet,types,columns){
 return sheet.headers.map((source,i)=>{
  if(types[i]==='item')return {source,action:'item',type:'text'};
  if(types[i]==='skip'||types[i]==='formula'||types[i]==='doc')return {source,action:'skip',type:'text'};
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
export function reviewSpreadsheetBoard({sheet,types,name,description='',workspaceId,formulaConfirmed=false,extendedReferences=false,dateModes={},peopleDirectory=null,peopleMappings=new Map(),dropdownLimits={},peopleLimits={},formulaExpressions={},formulaResultsConfirmed=false,stagedFormulaReview=false,docChoices={},stagedDocReview=false,docReviewer}){
 name=clean(name);
 if(!name||name.length>120)fail('Enter a Board name of 1–120 characters.');
 if(typeof description!=='string'||description.length>1200)fail('Board description must not exceed 1,200 characters.');
 if(!validUuid(workspaceId))fail('Select the signed workspace.');
 if(!Array.isArray(types)||types.length!==sheet.headers.length||types.filter(t=>t==='item').length!==1||
  types.some(t=>!['item','skip',...spreadsheetBoardTypes,...(stagedFormulaReview?['formula']:[]),...(stagedDocReview?['doc']:[])].includes(t)))fail('Select exactly one Item-name column and supported column types.');
 if(types.filter(t=>t!=='item'&&t!=='skip').length>MAX_IMPORT_DESTINATION_COLUMNS)
  fail('Our Board supports 30 physical columns. Explicitly exclude the additional source columns.');
 const columns=sheet.headers.flatMap((source,i)=>{
  const type=types[i];
  if(type==='item'||type==='skip')return [];
  const values=sheet.rows.map(row=>row[i]).filter(v=>clean(v)!=='<NULL>');
  let config={};
  if(type==='status')config={labels:statusLabels(values)};
  if(type==='dropdown')config=createImportDropdownConfig(values.some(v=>clean(v))?values:['Option 1','Option 2'],{limitOne:dropdownLimits[i]===true});
  if(type==='people'){const max=peopleLimits[i]??null;if(max!==null&&(!Number.isInteger(max)||max<1||max>50))fail('Invalid People selection limit.');config={max};}
  if(type==='date'){
   const mode=dateModes[i];
   if(mode!==undefined&&!['date-only','date-time'].includes(mode))fail('Choose a valid date format for '+source+'.');
   if(spreadsheetHasTime(values)&&mode===undefined)fail('Select Date only or Date and time explicitly for '+source+'.');
   if(mode==='date-time')config={include_time:true};
  }
  return [{name:source,data_type:type,config}];
 });
 const primaryLabel=sheet.headers[types.indexOf('item')];
 let formulaReview;
 if(types.includes('formula')){
  if(!formulaResultsConfirmed)fail('Confirm that native Formula columns use the reviewed expressions, not saved spreadsheet results.');
  const expressions=Object.fromEntries(columns.filter(c=>c.data_type==='formula').map(c=>[c.name,Object.hasOwn(formulaExpressions,c.name)?formulaExpressions[c.name]:undefined]));
  const manifest=createImportFormulaManifest(columns.map((c,i)=>({...c,id:uuid(i+3)})),expressions,primaryLabel);
  formulaReview={expressions,manifest};
 }
 const docReview=types.includes('doc')?reviewSpreadsheetDocs({sheet,types,docChoices,docReviewer}):null;
 const nativeIdentityImport=types.some(t=>t==='dropdown'||t==='people');
 let reviewedSheet={...sheet,formulaWarningsConfirmed:formulaConfirmed};
 if(nativeIdentityImport){
  const hasPeople=types.includes('people');
  if(hasPeople&&(!peopleDirectory||peopleDirectory.workspaceId!==workspaceId||!validUuid(peopleDirectory.actorId)))fail('Load the signed workspace People directory before reviewing.');
  const index=hasPeople?buildImportPeopleIndex(peopleDirectory.people):null;
  const rows=sheet.rows.map((row,r)=>row.map((value,i)=>{
   if(types[i]!=='people'||!clean(value)||clean(value)==='<NULL>')return value;
   try{return resolveImportPeople(value,index,{approvedMappings:peopleMappings,max:peopleLimits[i]??null});}
   catch(error){fail('Row '+(sheet.rowNumbers?.[r]??r+2)+' · '+sheet.headers[i]+': '+error.message);}
  }));
  reviewedSheet={...reviewedSheet,rows,nativeIdentityImport:true};
 }
 const detail={board:{id:uuid(1),workspace_id:workspaceId,name,description,status:'active',updated_at:'2026-01-01T00:00:00.000Z'},
  groups:[{id:uuid(2),title:'Main group'}],items:[],values:[],
  columns:columns.map((c,i)=>({...c,id:uuid(i+3),column_key:'col_'+i,visible:true,position:i,system_key:null}))};
 // The real existing importer validates every title and typed cell before any write.
 const draft=planFor(reviewedSheet,detail,types,extendedReferences);
 return {name,description,sheet:reviewedSheet,types:[...types],columns,workspaceId,
  primaryLabel,extendedReferences,preview:draft.plan.preview,
  ...(formulaReview?{formulaReview}:{}),...(docReview?{docReview}:{}),
  ...(nativeIdentityImport?{identityReview:{source:sheet.rows,columns,actorId:types.includes('people')?peopleDirectory.actorId:null}}:{})};
}
function same(a,b){
 if(Object.is(a,b))return true;
 if(!a||!b||typeof a!=='object'||typeof b!=='object')return false;
 if(Array.isArray(a)||Array.isArray(b))return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>same(v,b[i]));
 const ak=Object.keys(a).sort(),bk=Object.keys(b).sort();
 return ak.length===bk.length&&ak.every((k,i)=>k===bk[i]&&same(a[k],b[k]));
}
export function normalizedSpreadsheetColumnConfig(column){
 const c=column.config||{};
 let shape={};
 switch(column.data_type){
  case 'formula':case 'number':shape={unit:{symbol:'',position:'right'},decimals:'auto',thousands:true,separator:'comma_period',function:'sum'};break;
  case 'date':shape={include_time:c.include_time===true,first_day:'sunday'};break;
  case 'status':shape={labels:c.labels.map((label,position)=>({...label,position})),default_label_id:c.labels[0].id};break;
  case 'dropdown':shape={options:c.options,limit_one:c.limit_one===true};break;
  case 'people':shape={max:c.max??null};break;
  case 'timeline':shape={show_as_milestone:false,include_weekends:true,deadline:false,duration_column_id:null,reminder_days:null};break;
 }
 if(column.data_type==='formula')shape={...shape,formula:c.formula,refs:c.refs};
 // Revision 141 applies default validation to every native column shape.
 return {...shape,validation:{required:false,rules:[]}};
}
function checkExistingPrefix(review,detail){
 if(detail.board?.workspace_id!==review.workspaceId||detail.board?.name!==review.name||
   detail.board?.description!==review.description||detail.columns.length!==review.columns.length)
  fail('The recovered Board is different from the reviewed source. Inspect it before continuing.');
 // The configured writer normalizes default settings and Status positions.
 // Compare that canonical schema to the actual sorted persisted columns,
 // rather than raw request JSON (or only names/types).
 const ordered=[...detail.columns].sort((a,b)=>a.position-b.position);
 const formulaConfigs=review.formulaReview?bindImportFormulas(review.columns,ordered,review.formulaReview.expressions,review.primaryLabel):null;
 for(const [i,c] of review.columns.entries()){
  const actual=ordered[i];
  if(!actual||actual.position!==i||actual.name!==c.name||actual.data_type!==c.data_type||
    actual.visible===false||actual.required===true||actual.system_key!=null||
    !same(actual.config||{},normalizedSpreadsheetColumnConfig(c.data_type==='formula'?{...c,config:formulaConfigs?.get(actual.id)}:c)))
   fail('The recovered Board column order or configuration differs from the reviewed source. No more rows were submitted.');
 }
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
  crypto=globalThis.crypto,locks=globalThis.navigator?.locks,onProgress=()=>{},formulaCreationEnabled=false,docCreationEnabled=false,docReviewer}){
 const typed=review.types.includes('formula'),hasDocs=review.types.includes('doc'),native=typed||hasDocs;
 if(hasDocs&&(!docCreationEnabled||!review.docReview))fail('Doc creation is not yet certified. No Board was created.');
 if(hasDocs&&!same(reviewSpreadsheetDocs({sheet:review.sheet,types:review.types,docChoices:review.docReview.choices,docReviewer}),review.docReview))fail('Doc review changed. Review again before creating the Board.');
 if(typed&&(!formulaCreationEnabled||!review.formulaReview))fail('Formula creation is not yet certified. No Board was created.');
 const formulaManifest=typed?createImportFormulaManifest(review.columns.map((c,i)=>({...c,id:uuid(i+3)})),review.formulaReview.expressions,review.primaryLabel):null;
 if(typed&&!same(formulaManifest,review.formulaReview.manifest))fail('Formula review changed. Review again before creating the Board.');
 const actor=await auth.getVerifiedUser(),ctx=await api.context();
 if(!validUuid(actor?.id)||auth.userId!==actor.id||ctx.user_id!==actor.id||
   ctx.workspace_id!==review.workspaceId||ctx.profile?.status!=='active')fail('Signed workspace changed. Review again.');
 if(review.identityReview?.actorId&&review.identityReview.actorId!==actor.id)fail('The reviewed People directory belongs to a different signed user.');
 if(!storage||!crypto?.randomUUID)fail('Secure recovery storage is unavailable. No Board was created.');
 if(review.types.includes('people'))try{
  const fresh=verifyImportPeopleDirectory(await api.rpc('apsyntra_teams_v2',{p_workspace_id:review.workspaceId},{freshRead:true}),
   {actorId:actor.id,workspaceId:review.workspaceId});
  if(auth.userId!==actor.id)fail('Signed People identity changed before import.');
  const allowed=new Set(fresh.people.map(p=>p.id));
  for(const row of review.sheet.rows)for(const [i,type] of review.types.entries())if(type==='people'&&clean(row[i])&&clean(row[i])!=='<NULL>'){
   if(!Array.isArray(row[i])||row[i].some(id=>!allowed.has(id)))fail('A reviewed person is no longer an active workspace member. Review again before creating the Board.');
  }
 }catch(error){
  if(storage.getItem(markerKey(actor.id,review.workspaceId))===null){const editable=Error(error.message,{cause:error});editable.canEditReview=true;editable.peopleReviewStale=true;throw editable;}
  throw error;
 }
 const digest=await importDigest({name:review.name,description:review.description,types:review.types,
  sheet:review.sheet,folderId,extendedReferences:review.extendedReferences,
  ...(typed?{formulaColumns:review.columns,formulaManifest}:{}),
  ...(hasDocs?{docColumns:review.columns,docReview:review.docReview}:{}),
  ...(review.identityReview?{identityReview:review.identityReview}:{}),
  ...(review.columns.some(c=>c.data_type==='date'&&c.config.include_time===true)?{dateTimeColumns:review.columns.filter(c=>c.data_type==='date'&&c.config.include_time===true).map(c=>c.name)}:{})},crypto);
 const storageKey=markerKey(actor.id,review.workspaceId);
 const run=async()=>{
 if(storage.getItem('apsyntra:monday-hierarchy:v1:'+actor.id+':'+review.workspaceId)!==null)
  fail('An unfinished hierarchy spreadsheet import must be recovered first.');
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
  p_columns:review.columns,p_source_digest:digest,...(native?{p_formulas:formulaManifest??[]}:{})};
 const rpc=(name,args)=>{assertOwnership();return api.rpc(name,args);};
 let boardId,uncertain=false;
 try{
  boardId=await retryExact(rpc,native?'wm_spreadsheet_formula_board_create_once':'wm_spreadsheet_board_create_once',params,()=>{uncertain=true;});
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
  if(stored&&Number(error?.status)===409)
   throw Error('The prior creation request cannot be replayed exactly. Its recovery marker is retained; inspect its existing Board before making a new import.',{cause:error});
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
 if(hasDocs)await verifySpreadsheetDocRows(api,progressParams,detail,completed);
 onProgress({boardId,completed,rows:review.sheet.rows.length});
 if(completed<review.sheet.rows.length){
  const sheet={...review.sheet,rows:review.sheet.rows.slice(completed),rowNumbers:review.sheet.rowNumbers.slice(completed)};
  const {mappings,group,plan}=planFor(sheet,detail,review.types,review.extendedReferences);
  let nextOrdinal=completed;
  const wrapped=new Proxy(api,{get(target,property){
   if(property==='rpc')return async (name,args)=>{
    if(!['wm_import_board_wizard_atomic','wm_import_board_wizard_extended_atomic'].includes(name))return rpc(name,args);
    const payload=hasDocs?{...args.p_payload,attachmentRowStart:nextOrdinal}:args.p_payload;
    const result=await retryExact(rpc,'wm_spreadsheet_board_batch_once',{p_request_id:intent.requestId,p_workspace_id:review.workspaceId,...args,p_payload:payload});
    if(hasDocs){
     if(result.attachmentRowStart!==nextOrdinal||result.created!==payload.rows.length||!Array.isArray(result.createdItemIds)||
      result.createdItemIds.length!==payload.rows.length||new Set(result.createdItemIds).size!==payload.rows.length||result.createdItemIds.some(id=>!validUuid(id)))
      fail('Identified import batch receipt differs from the reviewed rows. No documents were submitted.');
     nextOrdinal+=result.created;
    }
    return result;
   };
   const value=target[property];return typeof value==='function'?value.bind(target):value;
  }});
  await executeBoardImportBatched({api:wrapped,auth,detail,sheet,mappings,group,matches,
   extendedReferences:review.extendedReferences,approvedPlan:plan,
   onProgress:p=>onProgress({boardId,completed:completed+p.completed,rows:review.sheet.rows.length})});
 }
 const final=await api.board(boardId,{importVerification:true});
 if(final.board?.id!==boardId||checkExistingPrefix(review,final).completed!==review.sheet.rows.length||await readProgress()!==review.sheet.rows.length)
  fail('The created Board has not been fully reconciled. Reopen this import with the same reviewed source.');
 if(hasDocs){
  await verifySpreadsheetDocRows(api,progressParams,final,review.sheet.rows.length);
  const saveJournal=docJournal=>{assertOwnership();const next={...intent,docJournal};const serialized=JSON.stringify(next);storage.setItem(storageKey,serialized);intent=next;owned=serialized;assertOwnership();};
  await persistSpreadsheetDocs({api,auth,actorId:actor.id,boardId,requestId:intent.requestId,review,detail:final,crypto,journal:intent.docJournal,saveJournal,onProgress,assertOwnership});
  const verified=await api.board(boardId,{importVerification:true});
  if(verified.board?.id!==boardId||checkExistingPrefix(review,verified).completed!==review.sheet.rows.length||await readProgress()!==review.sheet.rows.length)
   fail('The imported Board changed during Doc creation. Inspect it before continuing.');
  await verifySpreadsheetDocRows(api,progressParams,verified,review.sheet.rows.length);
  if(!same(await verifySpreadsheetDocPointers({review,detail:verified,crypto,requestId:intent.requestId,complete:true}),intent.docJournal.binding))fail('The imported Doc target identities changed. Inspect the Board before continuing.');
 }
 const finalContext=await api.context();
 if(finalContext.user_id!==actor.id||finalContext.workspace_id!==review.workspaceId||finalContext.profile?.status!=='active')
  fail('Signed workspace changed before completion. Reopen the original import.');
 assertOwnership();
 storage.removeItem(storageKey);
 return {boardId,rows:review.sheet.rows.length,columns:review.columns.length,...(hasDocs?{docs:review.docReview.cells.length}:{})};
 };
 // One active operation per signed scope across tabs. Do not enqueue a second
 // click, which could become a new intent after the first tab completes.
 if(locks?.request)return locks.request(storageKey,{ifAvailable:true},lock=>{
  if(!lock){const error=Error('A spreadsheet import is active in another tab. Wait for it to finish.');error.canEditReview=true;throw error;}
  return run();
 });
 return run();
}
