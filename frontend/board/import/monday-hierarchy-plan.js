/** Exact 01D4C logical source contract. No network or Board mutation in this module. */
import {buildMondayHierarchyReviewModel} from './monday-hierarchy-review-model.js';
import {reviewSpreadsheetBoard,suggestSpreadsheetTypes} from './spreadsheet-board.js?v=cp-board-import-parity-01b-cp-board-import-parity-01d2';
import {buildImportPlan,valueAsType} from './import-core.js?v=cp-board-import-parity-01d2';
import {importDigest} from './import-durable.js?v=cp-board-import-parity-01d2';
import {validUuid} from '../../data.js';
const fail=message=>{throw Error(message);};
const text=value=>String(value??'').trim();
const structural=(name,index)=>index===0||index===1||text(name).toLowerCase()==='item id (auto generated)';
const uuid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const ordered=value=>Array.isArray(value)?value.map(ordered):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(k=>[k,ordered(value[k])])):value;
const size=v=>new TextEncoder().encode(JSON.stringify(v)).length;
const canonicalChildNames={owner_id:'owner',status:'status',due_date:'date',due_time:'time'};
export async function fileHierarchyFingerprint(file,crypto=globalThis.crypto){
 if(!file||file.size>8*1024*1024||!crypto?.subtle)fail('A verified spreadsheet fingerprint is required.');
 return [...new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer()))].map(x=>x.toString(16).padStart(2,'0')).join('');
}
export function hierarchyParentSheet(model){
 return {headers:model.original.parentHeaders,rows:model.parents.map(row=>row.cells),
  rowNumbers:model.parents.map(row=>row.row),worksheet:model.worksheet,headerRow:model.original.headerRow,
  omittedAbove:[],formulaWarnings:model.original.formulaWarnings.filter(w=>model.parents.some(p=>p.row===w.row))};
}
export function hierarchySuggestedTypes(model){
 const sheet=hierarchyParentSheet(model);
 return suggestSpreadsheetTypes(sheet,0).map((type,i)=>i===0?'item':structural(sheet.headers[i],i)?'skip':type);
}
export function hierarchyChildFields(model){
 return (model.original.subitemHeaders||[]).flatMap((name,index)=>structural(name,index)?[]:
  [{name,index,values:[...new Set(model.children.map(row=>text(row.cells[index])).filter(Boolean))]}]);
}
function childPlan(model,choices,actorId){
 const fields=hierarchyChildFields(model),used=new Set();
 for(const field of fields){
  if(!field.values.length)continue;
  const choice=choices[field.index];
  if(!choice||!['exclude',...Object.keys(canonicalChildNames)].includes(choice.action))fail('Review subitem column '+field.name+'.');
  if(choice.action==='exclude'){
   if(!text(choice.reason)||text(choice.reason).length>500)fail('Explain exclusion for subitem column '+field.name+'.');
  }else{
   if(used.has(choice.action))fail('Choose at most one source column for each subitem field.');
   used.add(choice.action);
  }
 }
 return model.children.map(row=>{
  const patch={title:row.title};
  for(const field of fields){
   const raw=text(row.cells[field.index]);if(!raw)continue;
   const choice=choices[field.index];
   if(choice.action==='exclude')continue;
   let value;
   switch(choice.action){
    case 'owner_id':
     // Existing subitem owner requires direct active Board membership. New
     // Board only guarantees creator. Never grant or infer additional access.
     value=choice.values?.[raw];
     if(!validUuid(value)||value!==actorId)fail('Subitem row '+row.row+' owner must be explicitly mapped to the signed creator. Other members require later authorized Board invitation.');
     break;
    case 'status':
     value=choice.values?.[raw];
     if(!['none','working','done','stuck'].includes(value))fail('Choose an exact native status for subitem row '+row.row+'.');
     break;
    case 'due_date':
     value=valueAsType(raw,'date',{},false);
     if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||/\d{2}:\d{2}/.test(raw))fail('Review an exact calendar date for subitem row '+row.row+'.');
     break;
    case 'due_time':
     if(!/^([01]\d|2[0-3]):[0-5]\d(:00)?$/.test(raw))fail('Review a wall-clock minute for subitem row '+row.row+'.');
     value=raw.slice(0,5)+':00';break;
    default:fail('Unsupported subitem mapping.');
   }
   patch[choice.action]=value;
  }
  if(patch.due_time&&!patch.due_date)fail('Subitem row '+row.row+' needs a date for its time.');
  return {sourceId:row.sourceId,sourceRow:row.row,parentSourceId:row.parentSourceId,patch};
 });
}
export function prepareHierarchyTypedReview({raw,decisions=[],workbookSha256,types,name,description='',workspaceId,actorId,
 formulaConfirmed=false,dateModes={},peopleDirectory=null,peopleMappings=new Map(),dropdownLimits={},peopleLimits={},childMappings={},parentExclusions={},
 extendedReferences=false}){
 if(!/^[a-f0-9]{64}$/.test(workbookSha256)||!validUuid(actorId))fail('Workbook and signed actor verification required.');
 const model=buildMondayHierarchyReviewModel(raw,{decisions});
 if(!model.hierarchyReviewComplete)fail('Resolve all hierarchy issues before typed review.');
 if(model.groups.length>25||model.groups.some(g=>g.parents.some(p=>p.children.length>200)))fail('Hierarchy exceeds the group or subitem bound.');
 if(!formulaConfirmed&&model.original.formulaWarnings.length)fail('Explicitly confirm uncached formula cells as blank.');
 const sheet=hierarchyParentSheet(model);
 if(!Array.isArray(types)||types[0]!=='item'||types.some((type,i)=>i>0&&structural(sheet.headers[i],i)&&type!=='skip'))fail('Keep structural Name, Subitems and source IDs separate from Board columns.');
 for(const [i,type] of types.entries())if(type==='skip'&&!structural(sheet.headers[i],i)&&sheet.rows.some(row=>text(row[i]))){
  if(!text(parentExclusions[i])||text(parentExclusions[i]).length>500)fail('Explain exclusion for parent column '+sheet.headers[i]+'.');
 }
 const review=reviewSpreadsheetBoard({sheet,types,name,description,workspaceId,formulaConfirmed,extendedReferences,dateModes,peopleDirectory,peopleMappings,dropdownLimits,peopleLimits});
 if(review.identityReview?.actorId&&review.identityReview.actorId!==actorId)fail('People review belongs to another signed actor.');
 const detail={board:{id:uuid(1),workspace_id:workspaceId,name:review.name,description:review.description,status:'active',updated_at:'2026-01-01T00:00:00.000Z'},
  groups:[{id:uuid(2),title:'Main group'}],items:[],values:[],columns:review.columns.map((c,i)=>({...c,id:uuid(i+3),column_key:'col_'+i,visible:true,position:i,system_key:null}))};
 const mappings=sheet.headers.flatMap((source,i)=>{
  if(types[i]==='item')return [{source,action:'item',type:'text'}];
  if(types[i]==='skip')return [{source,action:'skip',type:'text'}];
  const column=detail.columns.find(c=>c.name===source);
  return [{source,action:'existing',columnId:column.id,type:types[i]}];
 });
 const scalar=buildImportPlan({sheet:review.sheet,detail,mappings,group:{action:'existing',groupId:uuid(2)},matches:{behavior:'add-new',scope:'board'},extendedReferences});
 const parents=model.parents.map((row,ordinal)=>({sourceId:row.sourceId,sourceRow:row.row,ordinal,groupRow:row.groupRow,payload:scalar.payload.rows[ordinal],readback:scalar.readback.rows[ordinal]}));
 const children=childPlan(model,childMappings,actorId);
 const byParent=new Map(parents.map(x=>[x.sourceId,x])),byChild=new Map(children.map(x=>[x.sourceId,x]));
 const retained=model.reviewedDecisions.map(decision=>{
  if(decision.action==='exclude')return {...decision};
  return {...decision,mappings:decision.mappings.map(mapping=>{
   const parent=byParent.get(mapping.targetSourceId),child=byChild.get(mapping.targetSourceId);
   const reviewedKey=parent?mapping.targetColumnName:childMappings[mapping.targetColumn]?.action;
   if(child&&canonicalChildNames[reviewedKey]!==mapping.targetColumnName.toLowerCase())fail('A retained value must target the exact native subitem field name.');
   const reviewedValue=parent?parent.payload.values[reviewedKey]:child?.patch[reviewedKey];
   if(reviewedValue===undefined||reviewedValue===null||reviewedValue==='')fail('Retained row '+decision.row+' must have an imported, typed nonblank destination.');
   return {...mapping,reviewedKey,reviewedValue};
  })};
 });
 const groups=model.groups.map(g=>({sourceRow:g.row,name:g.title,parents:g.parents.map(row=>{
  const parent=byParent.get(row.sourceId);
  return {sourceRow:parent.sourceRow,sourceId:parent.sourceId,ordinal:parent.ordinal,children:row.children.map(c=>({sourceRow:c.row,sourceId:c.sourceId}))};
 })}));
 const structuralRows=model.original.metadata.filter(m=>m.kind!=='group').map(m=>m.row);
 if(new Set([...structuralRows,...groups.map(g=>g.sourceRow),...parents.map(p=>p.sourceRow),...children.map(c=>c.sourceRow),...retained.map(r=>r.row)]).size!==model.counts.sourceRows)
  fail('The complete physical source row coverage differs.');
 return {contract:'monday-hierarchy-typed-client-v1',workbookSha256,worksheet:model.worksheet,sourceRowCount:model.counts.sourceRows,structuralRows,
  review:{complete:true,decisions:retained},groups,parents,children,actorId,workspaceId,
  name:review.name,description:review.description,primaryLabel:review.primaryLabel,columns:review.columns,
  mappings:mappings.filter(m=>m.action!=='skip').map(m=>m.action==='item'?{source:m.source,action:'item'}:{source:m.source,action:'existing',columnName:m.source}),
  scalarContract:scalar.payload.contract,types,childMappings,parentExclusions};
}
// Server-side PostgreSQL jsonb canonical digest. Never simulate PostgreSQL text
// formatting in JS. The read-only call is bounded and cannot create records.
export async function hierarchyManifest(plan,{rpc,crypto=globalThis.crypto,check=()=>{}}){
 const digests=new Map(),entries=[...plan.parents.map(p=>[p.sourceId,p.payload]),...plan.children.map(c=>[c.sourceId,c.patch])];
 let batch=[];
 const flush=async()=>{
  if(!batch.length)return;
  check();const result=await rpc('wm_spreadsheet_hierarchy_digests_v1',{p_workspace_id:plan.workspaceId,p_values:batch.map(x=>x[1])},{requestKind:'read'});
  check();if(!Array.isArray(result)||result.length!==batch.length||result.some(x=>typeof x!=='string'||!/^([a-f0-9]{64})$/.test(x)))fail('Invalid signed hierarchy digest receipt.');
  batch.forEach((x,i)=>digests.set(x[0],result[i]));batch=[];
 };
 for(const entry of entries){
  if(size(entry[1])>120000)fail('A typed row exceeds the safe hierarchy batch bound.');
  if(batch.length===200||size([...batch.map(x=>x[1]),entry[1]])>120000)await flush();
  batch.push(entry);
 }
 await flush();
 const typedReviewDigest=await importDigest(ordered(plan),crypto);
 const manifest={contract:'monday-hierarchy-v1',workbookSha256:plan.workbookSha256,typedReviewDigest,worksheet:plan.worksheet,
  sourceRowCount:plan.sourceRowCount,structuralRows:plan.structuralRows,review:plan.review,mappings:plan.mappings,
  groups:plan.groups.map(g=>({...g,parents:g.parents.map(p=>({...p,payloadDigest:digests.get(p.sourceId),children:p.children.map(c=>({...c,payloadDigest:digests.get(c.sourceId)}))}))}))};
 if(size(manifest)>1900000)fail('Reviewed hierarchy manifest exceeds the safe size bound.');
 return manifest;
}
