/** 01D4C signed receipt orchestration. Disabled at production wizard entry.
 * Recovery stores only digest, request/Board UUID and exact pending revision.
 * No source cells, signed tokens or attachments in persistent browser storage. */
import {normalizedSpreadsheetColumnConfig} from './spreadsheet-board.js?v=cp-board-import-parity-01b-cp-board-import-parity-01d2';
import {hierarchyManifest} from './monday-hierarchy-plan.js';
import {importDigest} from './import-durable.js?v=cp-board-import-parity-01d2';
import {validUuid} from '../../data.js';
const fail=message=>{throw Error(message);};
const canonical=value=>Array.isArray(value)?value.map(canonical):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])])):value;
const same=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
const bytes=value=>new TextEncoder().encode(JSON.stringify(value)).length;
const rpcNames={create:'wm_spreadsheet_hierarchy_create_once_v1',parent:'wm_spreadsheet_hierarchy_parent_batch_once_v1',
 child:'wm_spreadsheet_hierarchy_subitems_once_v1',progress:'wm_spreadsheet_hierarchy_progress_v1'};
const idEqual=(a,b)=>a?.sourceRow===b?.sourceRow&&a?.sourceId===b?.sourceId;
const checkedUUIDs=values=>values.every(validUuid)&&new Set(values).size===values.length;
function requireRevision(value){if(typeof value!=='string'||!Number.isFinite(Date.parse(value)))fail('Signed Board revision is unavailable.');return value;}
export function hierarchyParentBatches(plan,created){
 const groups=new Map(created.groups.map(g=>[g.sourceRow,g.groupId]));
 const output=[];let batch=null;
 const budget=plan.scalarContract==='m143-v2'?400:800;
 for(const row of plan.parents){
  const groupId=groups.get(row.groupRow);
  if(!groupId)fail('Signed group receipt is incomplete.');
  if(!batch||batch.groupId!==groupId||batch.rows.length>=200||batch.cells+Object.keys(row.payload.values).length>budget||
   bytes([...batch.rows,row.payload])>115000){
   batch={ordinal:row.ordinal,groupId,rows:[],sources:[],cells:0};output.push(batch);
  }
  batch.rows.push(row.payload);batch.sources.push({sourceRow:row.sourceRow,sourceId:row.sourceId});
  batch.cells+=Object.keys(row.payload.values).length;
 }
 return output.map(b=>({
  ordinal:b.ordinal,payload:{contract:plan.scalarContract,mappings:created.mappings,rows:b.rows,newColumns:[],
   group:{action:'existing',groupId:b.groupId},matches:{behavior:'add-new',scope:'board'},attachmentRowStart:b.ordinal},
  sources:b.sources
 }));
}
function verifyCreate(plan,receipt,requestId,manifest){
 if(receipt?.contract!=='wm-spreadsheet-hierarchy-create-v1'||receipt.requestId!==requestId||!validUuid(receipt.boardId)||
  !/^[a-f0-9]{64}$/.test(receipt.manifestDigest)||receipt.parentCount!==plan.parents.length||receipt.childCount!==plan.children.length||
  !Array.isArray(receipt.groups)||!Array.isArray(receipt.columns)||!Array.isArray(receipt.mappings)||
  receipt.groups.length!==plan.groups.length||receipt.columns.length!==plan.columns.length||
  !checkedUUIDs(receipt.groups.map(x=>x.groupId))||!checkedUUIDs(receipt.columns.map(x=>x.id)))fail('Signed hierarchy creation receipt differs.');
 if(!plan.groups.every((g,i)=>receipt.groups[i].sourceRow===g.sourceRow&&receipt.groups[i].name===g.name)||
  !plan.columns.every(c=>receipt.columns.filter(x=>x.name===c.name&&x.type===c.data_type&&x.systemKey===null&&same(x.config,normalizedSpreadsheetColumnConfig(c))).length===1)||
  !same(receipt.mappings,manifest.mappings.map(m=>m.action==='item'?m:{source:m.source,action:'existing',columnId:receipt.columns.find(c=>c.name===m.columnName)?.id})))
  fail('Signed hierarchy group/column mapping differs.');
 requireRevision(receipt.updatedAt);
}
function childGroups(plan){
 const groups=new Map();for(const c of plan.children){const list=groups.get(c.parentSourceId)||[];list.push(c);groups.set(c.parentSourceId,list);}return groups;
}
function verifyProgress(plan,created,progress){
 if(progress?.contract!=='wm-spreadsheet-hierarchy-progress-v1'||progress.boardId!==created.boardId||progress.requestId!==created.requestId||
  progress.parentCount!==plan.parents.length||progress.childCount!==plan.children.length||!same(progress.groups,created.groups)||
  !Array.isArray(progress.parents)||!Array.isArray(progress.children)||progress.parents.length>plan.parents.length||progress.children.length>plan.children.length||
  !checkedUUIDs(progress.parents.map(p=>p.itemId))||!checkedUUIDs(progress.children.map(c=>c.subitemId)))fail('Signed hierarchy progress receipt differs.');
 const groupMap=new Map(created.groups.map(g=>[g.sourceRow,g.groupId]));
 const parentIds=new Map();
 progress.parents.forEach((p,i)=>{
  if(!idEqual(p,plan.parents[i])||p.ordinal!==i||p.groupId!==groupMap.get(plan.parents[i].groupRow))fail('Signed parent prefix differs from its physical source row.');
  parentIds.set(p.sourceId,p.itemId);
 });
 const byChild=new Map(plan.children.map(c=>[c.sourceId,c])),seen=new Set();
 for(const c of progress.children){
  const expected=byChild.get(c.sourceId);
  if(!expected||!idEqual(c,expected)||c.parentId!==parentIds.get(expected.parentSourceId)||seen.has(c.sourceId))fail('Signed subitem receipt differs.');
  seen.add(c.sourceId);
 }
 for(const siblings of childGroups(plan).values()){
  const saved=siblings.filter(c=>seen.has(c.sourceId)).length;
  if(saved!==0&&saved!==siblings.length)fail('Signed subitem receipt is partial.');
 }
 if(progress.children.length&&progress.parents.length!==plan.parents.length)fail('Subitems were created before parents completed.');
 return progress;
}
function verifyBoard(plan,created,progress,detail){
 if(detail?.board?.id!==created.boardId||detail.board.workspace_id!==plan.workspaceId||detail.board.name!==plan.name||
  detail.board.description!==plan.description||detail.board.status!=='active'||!Array.isArray(detail.items)||!Array.isArray(detail.values)||
  !Array.isArray(detail.groups)||!Array.isArray(detail.columns)||
  !same([...detail.groups].sort((a,b)=>a.position-b.position).map(g=>({groupId:g.id,name:g.title})),created.groups.map(g=>({groupId:g.groupId,name:g.name})))||
  !same([...detail.columns].sort((a,b)=>a.id.localeCompare(b.id)).map(c=>({id:c.id,name:c.name,type:c.data_type,config:c.config,systemKey:c.system_key})),
   [...created.columns].sort((a,b)=>a.id.localeCompare(b.id)))||
  !same([...detail.columns].sort((a,b)=>a.position-b.position).map(c=>c.name),plan.columns.map(c=>c.name))||
  detail.columns.some((c)=>c.visible===false||c.required===true)||
  detail.items.length!==progress.parents.length)fail('The actual Board schema or row count differs. Inspect it before continuing.');
 const rows=new Map(detail.items.map(x=>[x.id,x])),values=new Map();
 for(const cell of detail.values){
  const key=cell.item_id+':'+cell.column_id;if(values.has(key))fail('Duplicate authoritative cell receipt.');values.set(key,cell.value);
 }
 const orderedGroups=new Map();
 for(const item of detail.items){
  const list=orderedGroups.get(item.group_id)||[];list.push(item);orderedGroups.set(item.group_id,list);
 }
 for(const list of orderedGroups.values())list.sort((a,b)=>a.position-b.position);
 const actualGroups=new Map([...orderedGroups].map(([group,list])=>[group,list.map(r=>r.id)]));
 for(const [g,gids] of actualGroups)if(!same(gids,progress.parents.filter(p=>p.groupId===g).map(p=>p.itemId)))fail('Authoritative parent order differs.');
 for(const p of progress.parents){
  const item=rows.get(p.itemId),expected=plan.parents[p.ordinal].readback;
  if(!item||item.group_id!==p.groupId||item.archived_at||item.title!==expected.title)fail('Authoritative parent UUID/title/group differs.');
  for(const m of created.mappings.filter(x=>x.action==='existing'))
   if(!same(values.get(p.itemId+':'+m.columnId)??null,expected.values[m.source]??null))fail('An authoritative parent cell differs from its verified typed source.');
 }
 return requireRevision(detail.board.updated_at);
}
async function verifyChildren(plan,created,progress,rpc,check,onlyParent=null){
 const byId=new Map(progress.children.map(c=>[c.sourceId,c])),byParent=childGroups(plan);
 for(const parent of progress.parents){
  if(onlyParent&&parent.sourceId!==onlyParent)continue;
  const expected=byParent.get(parent.sourceId)||[];
  if(!expected.length||!expected.some(c=>byId.has(c.sourceId)))continue;
  check();const result=await rpc('wm_board_subitems_read_v2',{p_board_id:created.boardId,p_parent_id:parent.itemId},{freshRead:true,requestKind:'read'});check();
  if(result?.board_id!==created.boardId||result.parent_id!==parent.itemId||!Array.isArray(result.items)||result.items.length!==expected.length)fail('Authoritative subitem readback count differs.');
  for(const [i,c] of expected.entries()){
   const item=result.items[i],p=c.patch,receipt=byId.get(c.sourceId);
   if(!item||!receipt||item.id!==receipt.subitemId||item.parent_id!==parent.itemId||item.title!==p.title||
    (item.owner_id??null)!==(p.owner_id??null)||(item.status??'none')!==(p.status??'none')||
    (item.due_date??null)!==(p.due_date??null)||(item.due_time??null)!==(p.due_time??null)||item.archived_at)
    fail('Authoritative subitem identity or values differ. Inspect the Board before continuing.');
  }
 }
}
export async function executeHierarchyImport({api,auth,plan,folderId=null,storage=globalThis.localStorage,crypto=globalThis.crypto,
 locks=globalThis.navigator?.locks,signal,onProgress=()=>{},enabled=false}){
 if(enabled!==true)fail('Hierarchy signed creation is not released.');
 const actor=await auth.getVerifiedUser(),ctx=await api.context();
 if(actor?.id!==plan.actorId||auth.userId!==plan.actorId||ctx.user_id!==plan.actorId||
 ctx.workspace_id!==plan.workspaceId||ctx.profile?.status!=='active'||!storage||!crypto?.randomUUID||!locks?.request)
  fail('Verified workspace and exclusive recovery storage are required.');
 const check=()=>{if(signal?.aborted)throw new DOMException('Import paused before the next signed operation. Reopen the identical source to resume.','AbortError');
  if(auth.userId!==plan.actorId)fail('Signed identity changed; import paused.');};
 check();
 const key='apsyntra:monday-hierarchy:v1:'+plan.actorId+':'+plan.workspaceId;
 const sourceDigest=await importDigest(canonical({plan,folderId}),crypto);
 const flatKey='apsyntra:spreadsheet-board:'+plan.actorId+':'+plan.workspaceId;
 // Share the existing flat creation lock: two modes cannot create competing
 // Boards for one signed workspace while an earlier receipt is unresolved.
 return locks.request(flatKey,{ifAvailable:true},async lock=>{
  if(!lock)fail('An identical workspace hierarchy import is active in another tab.');
  check();if(storage.getItem(flatKey)!==null)fail('An unfinished flat spreadsheet import must be recovered first.');
  let marker,owned=storage.getItem(key);const hadMarker=!!owned;
  if(owned){try{marker=JSON.parse(owned);}catch{fail('A prior hierarchy recovery marker is invalid.');}
   if(marker?.version!==1||marker.sourceDigest!==sourceDigest||!validUuid(marker.requestId)||
    marker.boardId!==undefined&&!validUuid(marker.boardId))fail('An unresolved import exists. Reselect the exact workbook, mapping and destination.');
  }else marker={version:1,sourceDigest,requestId:crypto.randomUUID()};
  const assertOwned=()=>{if(storage.getItem(key)!==owned)fail('Another tab changed the hierarchy recovery marker.');};
  const save=patch=>{assertOwned();marker={...marker,...patch};owned=JSON.stringify(marker);storage.setItem(key,owned);assertOwned();};
  const rpc=(name,args,opts)=>{assertOwned();return api.rpc(name,args,opts);};
  // Read-only canonical digests first; cancel here creates no marker and no records.
  const manifest=await hierarchyManifest(plan,{rpc,crypto,check});check();
  // A changed directory must not cause a new Board to be created. The actual
  // backend still validates every signed People value and Board membership.
  if(plan.columns.some(c=>c.data_type==='people')){
   const directory=await rpc('apsyntra_teams_v2',{p_workspace_id:plan.workspaceId},{freshRead:true,requestKind:'read'});
   const {verifyImportPeopleDirectory}=await import('./import-native-identities.js?v=cp-board-import-parity-01d2');
   const roster=verifyImportPeopleDirectory(directory,{actorId:plan.actorId,workspaceId:plan.workspaceId});
   const active=new Set(roster.people.map(p=>p.id));
   for(const p of plan.parents)for(const c of plan.columns.filter(c=>c.data_type==='people')){
    const ids=p.payload.values[c.name];if(ids&&(!Array.isArray(ids)||ids.some(id=>!active.has(id))))fail('A reviewed People identity is no longer active.');
   }
  }
  check();if(!owned)save({});
  const args={p_request_id:marker.requestId,p_workspace_id:plan.workspaceId,p_folder_id:folderId,p_name:plan.name,p_description:plan.description,
   p_primary_label:plan.primaryLabel,p_columns:plan.columns,p_manifest:manifest};
  // No automatic retry of a mutation: explicit Resume replays exact args.
  let created;
  try{created=await rpc(rpcNames.create,args);}
  catch(error){
   if(!hadMarker&&[400,403,404,422].includes(Number(error?.status))){
    assertOwned();storage.removeItem(key);
    const editable=Error(error.message||'Board creation was rejected.',{cause:error});editable.canEditReview=true;throw editable;
   }
   throw error;
  }
  verifyCreate(plan,created,marker.requestId,manifest);
  if(marker.boardId&&marker.boardId!==created.boardId)fail('Recovered Board UUID changed.');
  save({boardId:created.boardId});check();
  const scope={p_request_id:marker.requestId,p_workspace_id:plan.workspaceId,p_board_id:created.boardId};
  const readProgress=async()=>{check();const result=verifyProgress(plan,created,await rpc(rpcNames.progress,scope,{freshRead:true,requestKind:'read'}));check();return result;};
  const readBoard=async progress=>{check();const detail=await api.board(created.boardId,{importVerification:true,freshRead:true});check();return verifyBoard(plan,created,progress,detail);};
  let progress=await readProgress(),revision=await readBoard(progress);
  await verifyChildren(plan,created,progress,rpc,check);
  const report=()=>onProgress({boardId:created.boardId,completed:progress.parents.length+progress.children.length,rows:plan.parents.length+plan.children.length});
  report();
  const batches=hierarchyParentBatches(plan,created),childrenByParent=new Map();
  for(const child of plan.children){const list=childrenByParent.get(child.parentSourceId)||[]; list.push({sourceRow:child.sourceRow,sourceId:child.sourceId,patch:child.patch});childrenByParent.set(child.parentSourceId,list);}
  const parentArgs=(batch,rev)=>({...scope,p_expected_updated_at:rev,p_payload:batch.payload,p_sources:batch.sources});
  const childArgs=(sourceId,rev)=>{
   const parent=progress.parents.find(p=>p.sourceId===sourceId),children=childrenByParent.get(sourceId);
   if(!parent||!children?.length)fail('The exact parent receipt is unavailable.');
   return {...scope,p_parent_source_id:sourceId,p_parent_id:parent.itemId,p_expected_updated_at:rev,p_children:children};
  };
  async function sendPending(){
   check();const pending=marker.pending;let receipt;
   if(pending?.kind==='parent'){
    const batch=batches.find(b=>b.ordinal===pending.ordinal);if(!batch)fail('Pending parent batch is not in the exact reviewed plan.');
    receipt=await rpc(rpcNames.parent,parentArgs(batch,requireRevision(pending.revision)));
    if(!Array.isArray(receipt?.hierarchyRows)||receipt.hierarchyRows.length!==batch.sources.length||
     !receipt.hierarchyRows.every((row,i)=>idEqual(row,batch.sources[i])&&row.ordinal===batch.ordinal+i&&row.groupId===batch.payload.group.groupId&&row.itemId===receipt.createdItemIds?.[i])||
     !checkedUUIDs(receipt.hierarchyRows.map(p=>p.itemId))||receipt.created!==batch.sources.length||receipt.attachmentRowStart!==batch.ordinal)
     fail('Signed parent batch acknowledgement differs.');
   }else if(pending?.kind==='child'){
    const args=childArgs(pending.sourceId,requireRevision(pending.revision));
    receipt=await rpc(rpcNames.child,args);
    if(receipt?.contract!=='wm-spreadsheet-hierarchy-children-v1'||receipt.boardId!==scope.p_board_id||receipt.requestId!==scope.p_request_id||receipt.parentId!==args.p_parent_id||
     !Array.isArray(receipt.children)||receipt.children.length!==args.p_children.length||
     !receipt.children.every((c,i)=>idEqual(c,args.p_children[i])&&c.parentId===args.p_parent_id)||
     !checkedUUIDs(receipt.children.map(c=>c.subitemId)))fail('Signed child acknowledgement differs.');
   }else fail('Invalid pending hierarchy recovery operation.');
   // If interrupted after ACK, leave the original pending revision intact.
   // Signed immutable progress will be re-read; historical replay cannot write.
   check();progress=await readProgress();
   if(pending.kind==='parent'&&!receipt.hierarchyRows.every(r=>same(r,progress.parents[r.ordinal])))fail('Parent acknowledgement and signed progress disagree.');
   if(pending.kind==='child'&&!receipt.children.every(c=>progress.children.some(r=>idEqual(r,c)&&r.subitemId===c.subitemId&&r.parentId===c.parentId)))fail('Child acknowledgement and signed progress disagree.');
   revision=await readBoard(progress);if(pending.kind==='child')await verifyChildren(plan,created,progress,rpc,check,pending.sourceId);
   save({pending:null});report();
  }
  if(marker.pending)await sendPending();
  for(const batch of batches){
   if(progress.parents.length>=batch.ordinal+batch.sources.length)continue;
   if(progress.parents.length!==batch.ordinal)fail('Parent prefix no longer aligns with the deterministic batch boundary.');
   check();save({pending:{kind:'parent',ordinal:batch.ordinal,revision}});await sendPending();
  }
  for(const parent of plan.parents){
   const children=childrenByParent.get(parent.sourceId);if(!children?.length)continue;
   if(children.every(c=>progress.children.some(x=>idEqual(x,c))))continue;
   check();save({pending:{kind:'child',sourceId:parent.sourceId,revision}});await sendPending();
  }
  progress=await readProgress();await readBoard(progress);await verifyChildren(plan,created,progress,rpc,check);
  if(progress.parents.length!==plan.parents.length||progress.children.length!==plan.children.length)fail('Hierarchy was not fully verified.');
  const finalContext=await api.context();check();
  if(finalContext.user_id!==plan.actorId||finalContext.workspace_id!==plan.workspaceId||finalContext.profile?.status!=='active')fail('Signed workspace changed before completion.');
  assertOwned();storage.removeItem(key);
  return {boardId:created.boardId,groups:created.groups.length,rows:progress.parents.length,subitems:progress.children.length,columns:created.columns.length};
 });
}
