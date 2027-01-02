/** BIMP-03: reusable, signed board-import wizard for ordinary APSYNTRA boards. */
import {ApiError} from '../../session.js';
import {canManuallyEditBoard} from '../inline/inline-items.js';
import {parseImportFile} from './import-parse.js?v=cp-board-import-xls-01';
import {normalizeImportFailure} from './import-errors.js';
import {choiceCreationPreview,provisionImportChoiceColumn} from './import-choice-setup.js';
import {detectMondayCheckboxMarkers} from '../../monday-import-compat.js';
import {importMappingReadiness,skipPendingImportChoice,
 matchConfiguredImportChoice,reassignImportItemMapping} from './import-readiness.js';
import {availableImportColumns,initialImportMappings,CREATABLE_IMPORT_TYPES,
 buildImportPlan,reviewImportSourceRows,BOARD_IMPORT_MATCH_TYPES} from './import-core.js?v=cp-board-import-parity-01d1-cp-board-import-padded-identifiers-01';
import {executeBoardImportBatched,IMPORT_BATCH_SIZE,importBatchSize} from './import-batches.js?v=cp-board-import-parity-01d1';
import {readImportRecovery,clearImportRecovery,sealImportRecovery,
 importDigest,verifyImportRecovery} from './import-durable.js?v=cp-board-import-parity-01d1';
import {reconcileImportSummary} from './import-summary.js';
import {buildImportOutcomeRows,importOutcomeCsv} from './import-outcomes.js';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({
 '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'}[c]));
let styleReady;
function loadImportStyle(){
 if(!styleReady)styleReady=new Promise(resolve=>{
  const link=document.createElement('link');link.rel='stylesheet';
  link.href=new URL('./import-parity.css?v=cp-board-import-parity-01c-cp-board-import-parity-01d1-cp-board-import-parity-01d4-hierarchy',import.meta.url).href;
  link.addEventListener('load',resolve,{once:true});
  link.addEventListener('error',resolve,{once:true});
  document.head.append(link);
 });
 return styleReady;
}
const choice=(id,label,selected)=>'<option value="'+esc(id)+'"'+(selected?' selected':'')+'>'+esc(label)+'</option>';
export async function openBoardImportWizard({api,auth,boardId,onComplete=async()=>{}}={}){
 if(!api?.board||!api?.allowed||!api?.context||!auth?.getVerifiedUser)
  throw new ApiError('Signed board-import clients unavailable.',403);
 let [actor,ctx,detail,edit,manage]=await Promise.all([
  auth.getVerifiedUser(),api.context(),api.board(boardId,{includeExtendedRefs:true}),
  api.allowed(boardId,'edit'),api.allowed(boardId,'manage')]);
 if(actor?.id!==auth.userId||ctx.user_id!==actor.id||ctx.workspace_id!==detail.board.workspace_id||
    ctx.profile?.status!=='active'||!edit||!canManuallyEditBoard(detail.board,true))
  throw new ApiError('Only signed ordinary-board editors can import records.',403);
 const state={step:1,file:null,sheet:0,mappings:[],group:'create',groupName:'Imported items',
  behavior:'add-new',matchColumnId:'item',scope:'board',defaultChoice:'',allowColumns:manage,manage,busy:false,
  complete:null,error:'',notice:'',confirmed:false,plan:null,uncertain:false,renderedStep:0,
  omittedRowsConfirmed:false,formulaWarningsConfirmed:false,importProgress:null,
  extendedReferences:api.extendedRefsSupported===true,
  resumeCheckpoint:null,recoveryMarker:readImportRecovery({userId:actor.id,boardId}),
  recoveryMode:false,recoverySourceDigest:null,recoveryOffset:0,
  originalReceipt:null,originalOutcomes:[],outcomes:null,executionPlan:null,rejectedAckKey:null};
 const overlay=document.createElement('div');
 overlay.className='aps-import-overlay';
 overlay.setAttribute('role','presentation');
 const previousFocus=document.activeElement;
 const [{mountBoardImportReact}]=await Promise.all([import('../inline/ui/generated/board-inline-react-host.js?v=cp-board-updates-10d-pdf-cp-ws-teams-14-cp-board-file-viewer-15-cp-board-import-parity-01c-cp-board-import-parity-01d1-cp-board-column-types-16-cp-board-import-parity-01d2-cp-board-import-parity-01d4-hierarchy-cp-board-import-hierarchy-default-01-cp-board-update-feed-menu-17-cp-board-import-hierarchy-visibility-01-cp-board-import-xls-01-cp-board-import-padded-identifiers-01-cp-board-import-native-formula-01-cp-board-import-native-doc-01'),loadImportStyle()]);
 const chrome=mountBoardImportReact(overlay);
 const close=()=>{
  if(state.busy)return;
  chrome.dispose();overlay.remove();previousFocus?.focus?.();
 };
 const sheet=()=>state.file?.sheets[state.sheet];
 const choiceSheet=()=>state.scope==='board'?{...sheet(),rows:sheet().rows.map(row=>row.map(value=>String(value??'').trim()==='<NULL>'?'':value))}:sheet();
 const missing=()=>state.mappings.filter(m=>m.action==='create');
 const readiness=()=>importMappingReadiness(state.mappings,state.allowColumns);
 const group=()=>state.group==='create'?
  {action:'create',name:state.groupName}:
  {action:'existing',groupId:state.group};
 const matches=()=>({behavior:state.behavior,matchColumnId:state.matchColumnId,
  ...(state.scope==='board'?{scope:'board'}:{})});
 const rowReview=()=>reviewImportSourceRows({
  sheet:sheet(),detail,mappings:state.mappings,
  matches:matches(),
  extendedReferences:state.extendedReferences});
 const rejectionKey=review=>JSON.stringify({
  worksheet:state.sheet,mappings:state.mappings,
  behavior:state.behavior,matchColumnId:state.matchColumnId,
  rows:review.rejected.map(entry=>entry.row)});
 const fullImportSheet=()=>rowReview().sheet;
 const recoverSheet=()=>{
  const accepted=fullImportSheet();
  return state.recoveryMode?{...accepted,
   rows:accepted.rows.slice(state.recoveryOffset),
   rowNumbers:accepted.rowNumbers?.slice(state.recoveryOffset),
   omittedRowsConfirmed:true,formulaWarningsConfirmed:true}:accepted;
 };
 const computePlan=({requireRowAcknowledgement=true}={})=>{
  if(readiness().pendingChoices.length)
   throw new Error('Finish or explicitly skip each pending Status/Dropdown setup before proceeding.');
  const report=rowReview();
  if(!report.acceptedRows)
   throw new Error('All source rows were rejected. Repair the worksheet or mapping before importing.');
  if(state.recoveryMode){
   const expected=state.recoveryMarker?.rejectedSourceRows||[];
   if(JSON.stringify(expected)!==JSON.stringify(report.rejected.map(row=>row.row))||
      report.acceptedRows!==state.recoveryMarker.rows)
    throw new Error('The validated source-row exclusions differ from the verified recovery. Reconcile before continuing.');
  }else if(requireRowAcknowledgement&&report.rejected.length&&
      state.rejectedAckKey!==rejectionKey(report))
   throw new Error('Review and explicitly confirm exclusion of '+report.rejected.length+
    ' rejected source rows before importing.');
  return buildImportPlan({sheet:{...recoverSheet(),omittedRowsConfirmed:state.omittedRowsConfirmed,
   formulaWarningsConfirmed:state.formulaWarningsConfirmed},detail,mappings:state.mappings,
   group:group(),matches:matches(),
   allowColumns:state.allowColumns,extendedReferences:state.extendedReferences});
 };
 function upload(){return '<div class="aps-import-upload-slot"></div>';}
 function mapStep(){
  const s=sheet(),columns=availableImportColumns(detail);
  const sourceRange=s.rowNumbers?.length?
   ' · Excel rows '+s.rowNumbers[0]+'–'+s.rowNumbers.at(-1):'';
  const skipped=s.omittedRows?.length?
   ' · source rows requiring exclusion: '+s.omittedRows.slice(0,25).join(', ')+
   (s.omittedRows.length>25?' and '+(s.omittedRows.length-25)+' more':''):'';
  const sourceInfo=s.worksheet?
   '<p class="aps-import-source-info" role="status">Source: '+esc(s.worksheet)+
   sourceRange+skipped+' · '+s.rows.length+' importable records</p>':'';
  const formulaWarnings=s.formulaWarnings||[];
  const formulaWarningInfo=formulaWarnings.length?
   '<p class="aps-import-formula-note" role="status"><strong>'+formulaWarnings.length+
   ' formula cell'+(formulaWarnings.length===1?' has':'s have')+
   ' no cached result and will be imported as blank.</strong> APSYNTRA does not calculate Excel formulas. Review: '+
   formulaWarnings.slice(0,5).map(w=>esc(w.cell)+(w.column?' ('+esc(w.column)+')':'')).join(', ')+
   (formulaWarnings.length>5?' and '+(formulaWarnings.length-5)+' more.':'.')+'</p>':'';
  const formulaAcknowledgement=formulaWarnings.length?
   '<button type=\"button\" class=\"secondary\" data-imp-confirm-formulas>'+
   (state.formulaWarningsConfirmed?'Confirmed: import unavailable formula results as blank':
    'Confirm blank values for '+formulaWarnings.length+' uncached formula cells')+'</button>':'';
  const omittedRows=s.omittedRows||[];
  const omittedRowsAcknowledgement=omittedRows.length?
   '<div class=\"aps-import-resolve\" role=\"group\" aria-label=\"Worksheet summary rows\">'+
   '<p>'+omittedRows.length+' summary, nested-table, or structurally incompatible row'+(omittedRows.length===1?'':'s')+
   ' cannot become items in this table. Source rows: '+omittedRows.slice(0,25).join(', ')+
   (omittedRows.length>25?' and '+(omittedRows.length-25)+' more':'')+
   '. Verify these separately before exclusion.</p>'+
   '<button type=\"button\" class=\"secondary\" data-imp-confirm-omitted>'+
   (state.omittedRowsConfirmed?'Confirmed: exclude these summary rows':'Confirm exclusion of summary rows')+'</button></div>':'';
  const groupChoices=choice('create','New group',state.group==='create')+
   (detail.groups||[]).map(g=>choice(g.id,g.title,state.group===g.id)).join('');
  const header='<div class="aps-import-map-grid aps-import-map-heading"><span>'+
   esc(state.file.name)+'</span><span>Board columns</span></div>';
  const mapping=state.mappings.map((m,i)=>{
   const opts=[choice('skip',"Don't import column",m.action==='skip'),
    choice('item','Item (main title)',m.action==='item'),
    ...columns.map(c=>choice('existing:'+c.id,c.name+' · '+c.type+(c.visible===false?' · hidden':''),
     m.action==='existing'&&m.columnId===c.id))];
   if(state.manage&&!state.recoveryMode){
    if(CREATABLE_IMPORT_TYPES.includes(m.type)||m.action==='create')
     opts.push(choice('create','Create new column…',m.action==='create'));
    opts.push(choice('setup:status','Configure new Status…',
     m.action==='configure'&&m.choiceType==='status'));
    opts.push(choice('setup:dropdown','Configure new Dropdown…',
     m.action==='configure'&&m.choiceType==='dropdown'));
   }
   const suggest=m.type||'text';
   let choiceSetup='';
   if(m.action==='configure'){
    let proposed=null,error='';
    try{proposed=choiceCreationPreview({sheet:choiceSheet(),source:m.source,
     type:m.choiceType,name:m.name,detail,existingColumnId:m.existingColumnId});}
    catch(err){error=String(err.message||err);}
    choiceSetup='<div class="aps-import-choice-config" role="group" aria-label="Choice column approval">'+
     '<p>Configured '+esc(m.choiceType)+
     '. This is a separate audited schema operation before record import.</p>'+
     (m.existingColumnId?'<p>Existing column: <strong>'+esc(m.name||m.source)+'</strong></p>':
      '<label>New column name<input name="imp-choice-name-'+i+
      '" data-imp-choice-name="'+i+'" maxlength="80" value="'+esc(m.name||m.source)+'"></label>')+
     (proposed?'<p>Labels ('+proposed.labels.length+'): '+
      proposed.labels.map(esc).join(' · ')+'</p>'+
      (m.existingColumnId?
       '<p>'+proposed.added.length+' missing Status label(s) will be added and '+proposed.reactivated.length+' inactive label(s) will be reactivated. Existing IDs and saved values are preserved; this configuration remains if you cancel import.</p>':
       '<p>This creates the configured board column now. It remains available if you cancel the later record import.</p>')+
      '<button type="button" class="secondary" data-imp-choice-create="'+i+'">'+
       (m.existingColumnId?'Add missing Status labels':'Create configured '+esc(m.choiceType)+' column')+'</button>':
      '<p class="aps-import-error" role="alert">'+esc(error)+'</p>')+
     '</div>';
   }
   return '<div class="aps-import-map-grid aps-import-map-row" data-imp-map-row="'+i+'"><div><b>'+
    esc(m.source)+'</b><small>Detected: '+esc(suggest)+'</small><small>Example: '+
    (m.action==='skip'&&m.conflict?'Value omitted for incompatible source':
     esc(s.rows.find(r=>String(r[i]??'').trim())?.[i]??'—').slice(0,100))+
    '</small></div>'+
    '<div><label class="sr-only" for="imp-map-'+i+'">Map '+esc(m.source)+'</label>'+
    '<select id="imp-map-'+i+'" data-imp-map="'+i+'">'+opts.join('')+'</select>'+
    (m.action==='skip'&&m.conflict?
     '<p class="aps-import-notice" role="status">A same-name board column exists ('+
      esc(m.conflict.destinationTypes.join(', '))+'), but its data is '+
      (m.conflict.reason==='ambiguous'?'ambiguous':'not fully compatible')+
      (m.conflict.row?' at worksheet row '+esc(m.conflict.row):'')+
      '. Select a compatible destination or explicitly exclude this source; no data will be silently discarded.</p>':'')+
    (m.action==='create'?'<div class="aps-import-proposed">'+
     '<label>New column name<input name="imp-column-name-'+i+'" data-imp-name="'+i+'" maxlength="80" value="'+esc(m.name||m.source)+'"></label>'+
     '<label>Column type<select name="imp-column-type-'+i+'" data-imp-type="'+i+'">'+
      CREATABLE_IMPORT_TYPES.map(t=>choice(t,t,t===(m.columnType||m.type))).join('')+
     choice('unsupported','Select a compatible type…',!CREATABLE_IMPORT_TYPES.includes(m.columnType||m.type))+
     '</select></label></div>':'')+choiceSetup+'</div></div>';
  }).join('');
  const newCols=missing();
  const mondayCheckboxSources=state.mappings.filter(m=>{
   const column=m.action==='existing'?columns.find(c=>c.id===m.columnId):null;
   return (m.action==='create'?m.columnType:column?.type)==='checkbox'&&
    detectMondayCheckboxMarkers(s,m.source);
  });
  const gate=readiness(),choicePending=gate.pendingChoices,pendingSkips=gate.pendingSkips;
  const skippedChoices=state.mappings.filter(m=>m.action==='skip'&&
   (m.type==='status'||m.type==='dropdown'));
  return '<section class="aps-import-config"><h2>Map your file columns to this board</h2>'+
   '<p>Existing compatible columns are reused. Item is required and cannot be duplicated.</p>'+
   sourceInfo+formulaWarningInfo+formulaAcknowledgement+omittedRowsAcknowledgement+
   '<div class="aps-import-controls"><label>Item name column<select name="imp-primary" data-imp-primary>'+choice('', 'Select item name column',!state.mappings.some(m=>m.action==='item'))+state.mappings.map((m,i)=>choice(i,m.source,m.action==='item')).join('')+'</select></label>'+(state.file.sheets.length>1?'<label>Worksheet<select name="imp-sheet" data-imp-sheet>'+state.file.sheets.map((x,i)=>choice(i,x.name,i===state.sheet)).join('')+'</select></label>':'')+'<label>Add items to<select name="imp-group" data-imp-group>'+groupChoices+
   '</select></label>'+(state.group==='create'?'<label>New group name<input name="imp-group-name" maxlength="120" data-imp-group-name value="'+esc(state.groupName)+'"></label>':'')+
   '<label>Unmapped columns<select name="imp-default" data-imp-default>'+choice('','Choose default',!state.defaultChoice)+choice('skip',"Don't import",state.defaultChoice==='skip')+
   (state.manage?choice('create','Create columns on import',state.defaultChoice==='create'):'')+'</select></label></div>'+
   '<div class="aps-import-counts-slot"></div><div class="aps-import-mapping">'+header+mapping+'</div>'+
   (mondayCheckboxSources.length?
    '<p role="status" class="aps-import-checkbox-note">monday.com checkbox pattern detected in '+
    mondayCheckboxSources.map(m=>esc(m.source)).join(', ')+
    ': "v" will import as checked (true), and empty cells as unchecked (false).'+
    ' Generic blank cells in other columns remain empty.</p>':'')+
   (pendingSkips.length?'<div class="aps-import-resolve" role="region" aria-label="Unmapped column decisions">'+
    '<h3>'+pendingSkips.length+' unmapped source column'+(pendingSkips.length===1?' needs':'s need')+' a decision</h3>'+
    '<p>Choose an existing board column above, or confirm that the source values should be excluded. Nothing is silently discarded.</p>'+
    pendingSkips.map(({index,source,type})=>'<div class="aps-import-resolve-row"><strong>'+esc(source)+' ('+esc(type)+')</strong>'+
     '<button type="button" class="secondary" data-imp-confirm-skip="'+index+'">Confirm exclude</button></div>').join('')+
    '</div>':'')+
   (choicePending.length?'<div class="aps-import-resolve" role="region" aria-label="Required choice-column decisions">'+
    '<h3>'+choicePending.length+' Status/Dropdown decision'+(choicePending.length===1?'':'s')+
    ' required before continuing</h3>'+
    '<p>These choice columns are separate from the '+newCols.length+
    ' ordinary proposed column'+(newCols.length===1?'':'s')+
    '. Configure their source labels with board-manager approval, map to a compatible existing column, or explicitly exclude their data.</p>'+
    choicePending.map(({index,source,type})=>
     '<div class="aps-import-resolve-row"><strong>'+esc(source)+' ('+esc(type)+')</strong>'+
     '<div class="aps-import-choice">'+
     '<button type="button" class="primary" data-imp-review-choice="'+index+'">Review '+esc(source)+' setup</button>'+
     '<button type="button" class="secondary" data-imp-skip-choice="'+index+'">Skip '+esc(source)+' values (do not import)</button>'+
     '</div></div>').join('')+
    '<p>No records have been imported. Approved ordinary columns are not created until you click Import Now.</p>'+
    '</div>':'')+
   (skippedChoices.length?'<p class="aps-import-excluded" role="status">Not importing values from: '+
    skippedChoices.map(m=>esc(m.source)).join(', ')+
    '. You can restore these mappings before importing.</p>':'')+
   (newCols.length?'<div class="aps-import-permission" role="status">'+
    '<h3>'+newCols.length+' proposed column'+(newCols.length===1?'':'s')+'</h3>'+
    '<p>'+newCols.map(m=>esc(m.name||m.source)+' ('+esc(m.columnType||m.type)+')').join(' · ')+'</p>'+
    '<p>These columns will be created together with the imported records when you confirm Import Now.</p>'+
    '</div>':'')+'</section>';
 }
 function matchStep(){
  const cols=availableImportColumns(detail).filter(c=>
   (state.scope==='board'?BOARD_IMPORT_MATCH_TYPES:['text','email','url','dropdown','status']).includes(c.type)&&
   state.mappings.some(m=>m.action==='existing'&&m.columnId===c.id));
  let result=null,validation='',report=null;
  try{report=rowReview();}catch(error){validation=String(error.message||error);}
  try{result=state.busy?state.executionPlan||state.plan:computePlan();
   if(!state.busy)state.plan=result;
  }catch(error){validation=String(error.message||error);if(!state.busy)state.plan=null;}
  const radio=(id,title,description)=>'<label class="aps-import-match '+(state.behavior===id?'selected':'')+'">'+
   '<input type="radio" name="imp-behavior" value="'+id+'"'+(state.behavior===id?' checked':'')+' />'+
   '<span><strong>'+esc(title)+'</strong><small>'+esc(description)+'</small></span></label>';
  const matchSelect='<label>Matched by<select name="imp-match" data-imp-match>'+
   choice('item','Item title',state.matchColumnId==='item')+
   cols.map(c=>choice(c.id,c.name,state.matchColumnId===c.id)).join('')+'</select></label>';
  return '<section class="aps-import-match-screen"><h2>'+
   (state.recoveryMode?'Review remaining rows':'Set duplicate behavior')+'</h2>'+
   (state.recoveryMode?'<p>Previously verified '+state.recoveryMarker.completed+
    ' of '+state.recoveryMarker.rows+' rows. Only remaining rows can be submitted.</p>':'')+
   '<p>'+(state.scope==='board'?'Search all active groups on this board. New rows go to the selected group.':'Choose how rows in this file match records in the destination Group.')+'</p>'+
   radio('add-new','Add as new items','Create every row; existing records are never changed.')+
   radio('skip','Skip','Do not import rows matching an existing record.')+
   radio('update','Update',state.scope==='board'?'Update matches in their existing groups and add unmatched rows. Blank cells preserve values; <NULL> explicitly clears them.':'Update matching items only; preserve empty destination cells.')+
   (state.behavior==='add-new'?'':matchSelect)+
   (report?.rejected.length?
    '<section class="aps-import-rejected" aria-label="Rejected worksheet records">'+
    '<h3>'+report.rejected.length+' rejected of '+report.sourceRows+' source rows</h3>'+
    '<p>'+report.acceptedRows+' valid rows remain. Rejected records are never imported unless corrected. Review their source row numbers and explicitly confirm exclusion before proceeding.</p>'+
    '<div class="aps-import-rejected-list">'+
    report.rejected.slice(0,25).map(row=>
     '<p>Row '+esc(row.row)+' · '+esc(row.column)+': '+esc(row.reason)+'</p>').join('')+
    (report.rejected.length>25?'<p>+'+(report.rejected.length-25)+
     ' additional rejected rows. Download the complete local report.</p>':'')+
    '</div><button type="button" class="secondary" data-imp="rejections-download">Download all rejected rows (CSV)</button>'+
    '<button type="button" class="secondary" data-imp="rejections-confirm">'+
    (state.rejectedAckKey===rejectionKey(report)?'Confirmed: exclude rejected source rows':
     'Confirm exclusion of '+report.rejected.length+' rejected rows')+
    '</button></section>':'')+
   (validation?'<p class="aps-import-error" role="alert">'+esc(validation)+'</p>':'')+
   (result?'<div class="aps-import-summary"><h3>Import preview</h3><p>'+
    result.preview.newItems+' new · '+result.preview.updatedItems+' updates · '+
    result.preview.skippedItems+' skipped · '+(result.preview.duplicateRows||0)+' existing matches · '+result.preview.newColumns+
    ' new columns · '+result.preview.rowCount+' accepted rows'+
    (report?.rejected.length?' · '+report.rejected.length+' rejected':'')+'</p>'+
    (readiness().skipped.length?'<p>Excluded source columns: '+
     readiness().skipped.map(esc).join(', ')+'. Their values will not be imported.</p>':'')+
    '<p>'+(result.preview.rowCount>importBatchSize(result,{extendedReferences:state.extendedReferences})?
     'This workbook will be imported in '+Math.ceil(result.preview.rowCount/importBatchSize(result,{extendedReferences:state.extendedReferences}))+
     ' sequential batches of up to '+importBatchSize(result,{extendedReferences:state.extendedReferences})+' records. Each batch is atomic and independently verified; earlier batches remain committed if a later batch fails.':
     'The server will atomically validate and commit this import against the current board revision.')+'</p>'+
    '<label class="aps-import-final-check"><input type="checkbox" name="imp-confirm" data-imp-confirm'+
    (state.confirmed?' checked':'')+' /> I have reviewed the mapping and the selected duplicate behavior.</label>'+
    '</div>':'')+'</section>';
 }
 function resultStep(){
  const r=state.complete;
  const reconciled=r.reconciled!==false;
  return '<section class="aps-import-success" role="'+(reconciled?'status':'alert')+'"><h2>'+
   (reconciled?'Import committed':'Import committed — reconciliation required')+'</h2>'+
   '<div class="aps-import-summary"><p>Source rows: '+r.sourceRows+
   ' · Valid rows: '+r.validRows+' · Inserted: '+r.created+' · Updated: '+r.updated+
   ' · Skipped: '+r.skipped+' · Duplicate matches: '+r.duplicates+
   ' · Rejected: '+r.rejectedRows+' rejected source row'+(r.rejectedRows===1?'':'s')+
   ' · Excluded worksheet rows: '+r.excludedWorksheetRows+
   ' · Failed: '+(r.failedRows===null?'Unreconciled':r.failedRows)+'</p>'+
   '<p><strong>Committed database writes: '+r.committedWrites+'</strong> ('+
   r.created+' inserted + '+r.updated+' updated). Skipped rows are not counted as persisted writes.</p>'+
   (reconciled?'': '<p>Reconciliation issues: '+r.reconciliationIssues.map(esc).join(' ')+' '+
    (r.unreconciledRows?'Unreconciled valid rows: '+r.unreconciledRows+'. ':'')+
    'Do not repeat this import until the destination board has been refreshed and reconciled.</p>')+
   '<p>'+r.columnsCreated+' columns created · '+r.groupsCreated+' groups created.</p></div>'+
   '<p>Refresh and audit verification are available on your board.</p>'+
   (state.outcomes?'<button type="button" class="secondary" data-imp="outcomes-download">Download import summary (CSV)</button>':'')+'</section>';
 }
 function render(){
  const active=overlay.contains(document.activeElement)?document.activeElement:null;
  const focusId=active?.id,focusName=active?.getAttribute('name'),focusValue=active?.value;
  const previousScroll=overlay.querySelector('.aps-import-body')?.scrollTop||0;
  const sameStep=state.renderedStep===state.step;
  if(!overlay.isConnected)document.body.append(overlay);
  chrome.render({step:state.step,busy:state.busy});
  overlay.querySelector('.aps-import-body').innerHTML=(state.step===1?upload():state.step===2?mapStep():
   state.step===3?matchStep():resultStep())+
   (state.notice?'<p class="aps-import-notice" role="status">'+esc(state.notice)+'</p>':'')+
   (state.importProgress?'<p class="aps-import-notice" role="status">Verified '+
    state.importProgress.completed+' of '+state.importProgress.rows+' rows across '+
    state.importProgress.batch+' of '+state.importProgress.total+' batches'+
    (rowReview().rejected.length?' ('+rowReview().rejected.length+' source rows excluded after review)':'')+'.</p>':'')+
   (state.error?'<p class="aps-import-error" role="alert">'+esc(state.error)+'</p>':'')+
   '';
  overlay.querySelector('.aps-import-footer').innerHTML=
   (state.step>1&&state.step<4?'<button class="secondary" data-imp="back"'+
    (state.busy?' disabled':'')+'>Back</button>':'<span></span>')+
   '<span class="aps-import-fill"></span>'+
   (state.step===2?(state.uncertain?
     '<button class="secondary" data-imp="close">Close and verify board</button>':
     readiness().pendingChoices.length?
     '<button class="primary" data-imp="review-choice"'+(state.busy?' disabled':'')+
     '>Review '+readiness().pendingChoices.length+' Status/Dropdown setup'+
     (readiness().pendingChoices.length===1?'':'s')+'</button>':
     '<button class="primary" data-imp="next"'+(state.busy?' disabled':'')+
     (readiness().pendingSkips.length?'>Resolve '+readiness().pendingSkips.length+' unmapped columns':'>Next: Handle matches')+'</button>'):'')+
   (state.step===3?(state.uncertain?
    '<button class="secondary" data-imp="close">Close and verify the board</button>':
    (state.resumeCheckpoint?
     '<button class="primary" data-imp="resume"'+(state.busy?' disabled':'')+
     '>Resume after '+state.resumeCheckpoint.completed+' verified rows</button>':
     state.importProgress?.completed?
      '<button class="secondary" data-imp="close">Close and reconcile imported rows</button>':
      '<button class="primary" data-imp="import"'+
      (!state.plan||!state.confirmed||state.busy?' disabled':'')+'>'+
      (state.busy?'Importing…':state.recoveryMode?'Verify and resume remaining rows':'Import Now')+'</button>')):'')+
   (state.step===4?'<button class="primary" data-imp="close">Done</button>':'')+
   '';
  if(state.step===1)chrome.upload(overlay.querySelector('.aps-import-upload-slot'),{busy:state.busy,batchSize:IMPORT_BATCH_SIZE,recovery:state.recoveryMarker});
  if(state.step===2){
   const list=state.mappings;
   chrome.counts(overlay.querySelector('.aps-import-counts-slot'),{
    mapped:list.filter(m=>m.action==='existing'||m.action==='item').length,
    create:list.filter(m=>m.action==='create').length,
    excluded:list.filter(m=>m.action==='skip'&&m.requiresDecision!==true).length,
    pending:list.filter(m=>m.action==='configure'||(m.action==='skip'&&m.requiresDecision===true)).length});
  }
  const body=overlay.querySelector('.aps-import-body');
  body.scrollTop=sameStep?previousScroll:0;
  if(!sameStep)body.focus({preventScroll:true});
  else if(active){
   const controls=[...overlay.querySelectorAll('input,select,button')];
   const focused=controls.find(el=>focusId&&el.id===focusId)||
    controls.find(el=>focusName&&el.name===focusName&&el.value===focusValue)||
    controls.find(el=>focusName&&el.name===focusName);
   focused?.focus({preventScroll:true});
  }
  state.renderedStep=state.step;
 }
 async function readFile(file){
  if(state.busy)return;
  state.busy=true;state.error='';state.notice='';render();
  try{
   const parsed=await parseImportFile(file,{includeRowNumbers:!state.recoveryMarker||state.recoveryMarker.scope==='board'});
   if(!overlay.isConnected)return;
   const marker=state.recoveryMarker;
   const candidate=marker?.worksheetIndex;
   if(marker){
    if(!Number.isInteger(candidate)||!parsed.sheets[candidate]||
       await importDigest(parsed.sheets[candidate])!==marker.sourceDigest)
     throw new ApiError('This workbook differs from the previous import. Reselect the original source or explicitly discard the recovery marker.',409);
   }
   state.file=parsed;state.sheet=marker?candidate:0;
   state.recoveryMode=!!marker;
   state.recoverySourceDigest=marker?.sourceDigest||null;
   state.recoveryOffset=marker?.completed||0;
   state.originalReceipt=marker?.receipt||null;
   state.scope=marker?(marker.scope||'group'):'board';
   state.originalOutcomes=marker?.verifiedOutcomes||[];state.defaultChoice='';
   state.omittedRowsConfirmed=!!marker;state.formulaWarningsConfirmed=!!marker;
   if(marker){
    state.group=marker.groupId;state.behavior=marker.behavior;
    state.matchColumnId=marker.matchColumnId;
    state.notice='Source verified. Review the remaining '+
     (marker.rows-marker.completed)+' rows and mapping before continuing.';
   }
   state.mappings=initialImportMappings(parsed.sheets[state.sheet],detail,{
    canCreate:state.manage&&!marker,extendedReferences:state.extendedReferences,boardWide:state.scope==='board'});
   state.allowColumns=state.manage&&!marker;
   state.groupName=('Imported '+parsed.name.replace(/\.(xlsx|xls|csv)$/i,'')).slice(0,120);
   state.step=2;state.allowColumns=state.manage&&!marker;
  }catch(error){
   if(/Workbook contains no populated worksheets to import\./.test(String(error?.message||''))){
    state.notice='This workbook contains no importable item rows. No records or columns were changed. Select a workbook with populated items to continue.';
   }else state.error=normalizeImportFailure(error,'file-read').message;
  }finally{state.busy=false;render();}
 }
 function adjustMapping(index,value){
  const m=state.mappings[index];
  if(!m)return;
  state.confirmed=false;state.notice='';state.error='';
  if(value==='item'){
   state.mappings=reassignImportItemMapping(state.mappings,index);
  }else if(value==='create')state.mappings[index]={...m,action:'create',
   name:m.name||m.source,columnType:CREATABLE_IMPORT_TYPES.includes(m.type)?m.type:'unsupported'};
  else if(value==='setup:status'||value==='setup:dropdown')
   state.mappings[index]={...m,action:'configure',
    name:m.name||m.source,choiceType:value.slice(6)};
  else if(value==='skip')state.mappings[index]={...m,action:'skip',requiresDecision:false};
  else if(value.startsWith('existing:'))state.mappings[index]={...m,
   action:'existing',columnId:value.slice(9),requiresDecision:false};
  state.allowColumns=state.manage&&!state.recoveryMode;
 }
 function focusChoice(index){
  const target=overlay.querySelector('[data-imp-map-row="'+index+'"]');
  target?.scrollIntoView?.({block:'center',behavior:'auto'});
  target?.querySelector('[data-imp-map]')?.focus?.({preventScroll:true});
 }
 async function createChoice(index){
  if(state.busy||state.uncertain||!state.manage)return;
  const mapping=state.mappings[index];
  if(!mapping||mapping.action!=='configure')return;
  state.busy=true;state.error='';state.notice='';render();
  try{
   const result=await provisionImportChoiceColumn({api,auth,boardId,
    detail,sheet:choiceSheet(),source:mapping.source,
    type:mapping.choiceType,name:mapping.name||mapping.source,
    existingColumnId:mapping.existingColumnId});
   detail=result.detail;
   state.mappings=matchConfiguredImportChoice(state.mappings,index,result.columnId);
   state.allowColumns=state.manage;state.confirmed=false;
   state.notice=result.existing?'Existing Status labels updated. Review the mappings before importing.':
    'Configured '+mapping.choiceType+' column created. Review the remaining ordinary columns before importing.';
  }catch(error){
   const failure=normalizeImportFailure(error,'schema-write');
   state.error=failure.message;
   if(failure.uncertain)state.uncertain=true;
  }finally{state.busy=false;render();}
 }
 async function doImport(resume=false){
  if(state.busy||state.uncertain||!state.confirmed||!state.plan||
     (resume&&!state.resumeCheckpoint)||
     (!resume&&state.importProgress?.completed))return;
  state.busy=true;state.error='';render();
  let phase='preflight';
  try{
   const plan=resume?state.executionPlan:computePlan();
   const sourceReport=rowReview();
   const reviewedSource=sourceReport.sheet;
   const rejectedSourceRows=sourceReport.rejected.map(r=>r.row);
   // A single atomic import needs no durable recovery hash. Avoid adding
   // an unrelated crypto prerequisite to formerly supported small files.
   if(!state.recoverySourceDigest&&
      plan.payload.rows.length>importBatchSize(plan,{extendedReferences:state.extendedReferences}))
    state.recoverySourceDigest=await importDigest(sheet());
   if(!resume)state.executionPlan=plan;
   const recovering=state.recoveryMode;
   if(recovering&&!resume){
    await verifyImportRecovery({marker:state.recoveryMarker,fullSheet:reviewedSource,
     originalSource:sheet(),worksheetIndex:state.sheet,detail,mappings:state.mappings,group:group(),
     matches:matches(),
     userId:actor.id,workspaceId:ctx.workspace_id,
     extendedReferences:state.extendedReferences});
   }
   phase='record-write';
   const startingOffset=recovering?state.recoveryOffset:0;
   const earlierReceipt=recovering?state.originalReceipt:null;
   const receipt=await executeBoardImportBatched({api,auth,detail,
    sheet:{...recoverSheet(),omittedRowsConfirmed:state.omittedRowsConfirmed,
     formulaWarningsConfirmed:state.formulaWarningsConfirmed},
    mappings:state.mappings,group:group(),
    matches:matches(),
    allowColumns:state.allowColumns,extendedReferences:state.extendedReferences,
    approvedPlan:plan,
    resumeFrom:resume?state.resumeCheckpoint:null,
    onCheckpoint:async checkpoint=>{
     state.recoveryMarker=await sealImportRecovery({checkpoint,
      fullSheet:reviewedSource,worksheetIndex:state.sheet,userId:actor.id,
      rejectedSourceRows,
      matches:matches(),
      extendedReferences:state.extendedReferences,
      completedOffset:startingOffset,sourceDigest:state.recoverySourceDigest,
      priorReceipt:earlierReceipt,priorOutcomes:state.originalOutcomes});
    },
    onProgress:progress=>{
     state.importProgress={...progress,completed:progress.completed+startingOffset,
      rows:reviewedSource.rows.length};state.resumeCheckpoint=null;render();
    }});
   clearImportRecovery({userId:actor.id,boardId});state.recoveryMarker=null;
   state.resumeCheckpoint=null;
   const totalReceipt=earlierReceipt?Object.fromEntries(
    ['created','updated','skipped','duplicates','columnsCreated','groupsCreated'].map(k=>
     [k,(earlierReceipt[k]||0)+(receipt[k]||0)])):receipt;
   const excludedWorksheetRows=sheet().omittedRows?.length||0;
   const importSummary=reconcileImportSummary({
    sourceRows:sourceReport.sourceRows+excludedWorksheetRows,
    validRows:sourceReport.acceptedRows,rejectedRows:sourceReport.rejected.length,
    excludedWorksheetRows,receipt:totalReceipt
   });
   state.complete=importSummary;state.step=4;
   if(state.scope==='board'&&importSummary.reconciled){
    try{
     state.outcomes=buildImportOutcomeRows({
      verified:[...state.originalOutcomes,...state.executionPlan.readback.rows.map(row=>({row:row.sourceRow,outcome:row.outcome,...(row.unchanged?{unchanged:true}:{})}))],
      rejected:sourceReport.rejected,excluded:sheet().omittedRows||[],
      expectedRows:reviewedSource.rowNumbers||[]});
     if(state.outcomes.length!==importSummary.sourceRows||state.outcomes.some(row=>row.status==='unverified'))state.outcomes=null;
    }catch{state.outcomes=null;}
    if(!state.outcomes)state.error='The committed row totals are verified, but the row-by-row report could not reconcile. Review the board before retrying.';
   }
   if(!importSummary.reconciled)
    state.error='Database writes were verified, but source-row accounting did not reconcile. Refresh the board and audit before attempting another import.';
   try{await onComplete(importSummary);}catch{
    state.error=(state.error?state.error+' ':'')+'The board refresh failed. Refresh the board before starting another import.';
   }
  }catch(error){
   const failure=normalizeImportFailure(error,phase);
   state.uncertain=failure.uncertain;
   if(failure.uncertain){
    clearImportRecovery({userId:actor.id,boardId});state.recoveryMarker=null;
   }
   state.resumeCheckpoint=error?.importBatchResume||null;
   const progress=error?.importBatchProgress;
   if(progress?.verifiedCommitted)
    state.importProgress={...(state.importProgress||{}),
     completed:progress.completed+(state.recoveryMode?state.recoveryOffset:0),
     rows:fullImportSheet().rows.length,
     batch:progress.committedBatches+1,total:Math.ceil(fullImportSheet().rows.length/
      importBatchSize(state.executionPlan||state.plan,{extendedReferences:state.extendedReferences}))};
   state.error=progress?
    ('Import stopped after '+progress.completed+' of '+progress.totalRows+
     ' approved rows were verified'+(rowReview().rejected.length?
      '; '+rowReview().rejected.length+' source rows were excluded by review':'')+'. '+
      (progress.verifiedCommitted?
       'The latest batch is verified as committed; the next-batch mapping could not be prepared. Do not resubmit it. ':
       progress.outcomeUncertain?
        'The most recent batch may also have committed; do not resubmit before reconciling the board. ':
        'Previously verified batches remain committed. ')+failure.message):failure.message;
  }finally{state.busy=false;render();}
 }
 overlay.addEventListener('click',event=>{
  if(event.target===overlay){close();return;}
  const button=event.target.closest('[data-imp]');if(!button||state.busy)return;
  const action=button.dataset.imp;
  if(action==='close'){close();return;}
  if(action==='clear-recovery'){
   clearImportRecovery({userId:actor.id,boardId});
   state.recoveryMarker=null;state.recoveryMode=false;state.scope='board';
   state.notice='Recovery marker discarded. Re-upload to start a new import.';
   render();return;
  }
  if(action==='browse'){overlay.querySelector('#aps-import-file-input')?.click();return;}
  if(action==='back'){state.step--;state.error='';state.notice='';state.confirmed=false;render();return;}
  if(action==='review-choice'){
   const pending=readiness().pendingChoices[0];
   if(pending)focusChoice(pending.index);
   return;
  }
  if(action==='next'){
   state.error='';
   const gate=readiness();
   if(gate.pendingSkips.length){state.error='Map or explicitly confirm exclusion for every unmapped source column.';render();overlay.querySelector('[data-imp-confirm-skip]')?.focus();return;}
   if((sheet().omittedRows||[]).length&&!state.omittedRowsConfirmed){state.error='Confirm exclusion of worksheet summary/footer rows before continuing.';render();overlay.querySelector('[data-imp-confirm-omitted]')?.focus();return;}
   if((sheet().formulaWarnings||[]).length&&!state.formulaWarningsConfirmed){state.error='Confirm that formula cells without cached results will import as blank.';render();overlay.querySelector('[data-imp-confirm-formulas]')?.focus();return;}
   if(gate.pendingChoices.length){focusChoice(gate.pendingChoices[0].index);return;}
   try{
    if(gate.awaitingColumnApproval)
     throw new Error('Choose Allow or Decline for the proposed ordinary columns.');
    // Even a fully rejected sheet needs a review screen with every rejection
    // available for correction/export; it must never enable Import Now.
    if(rowReview().acceptedRows)
     computePlan({requireRowAcknowledgement:false});
    state.step=3;state.confirmed=false;
   }catch(error){state.error=String(error.message||error);}
   render();return;
  }
  if(action==='rejections-confirm'){
   const review=rowReview();
   state.rejectedAckKey=rejectionKey(review);
   state.confirmed=false;state.error='';render();return;
  }
  if(action==='outcomes-download'&&state.outcomes){
   const url=URL.createObjectURL(new Blob([importOutcomeCsv(state.outcomes)],{type:'text/csv;charset=utf-8'}));
   try{const link=document.createElement('a');link.href=url;link.download='board-import-summary.csv';link.click();}
   finally{setTimeout(()=>URL.revokeObjectURL(url),5000);}
   return;
  }
  if(action==='rejections-download'){
   const report=rowReview();
   const quote=value=>'"'+String(value??'').replaceAll('"','""')+'"';
   const rows=[['Source row','Column','Reason'],...report.rejected.map(r=>[
    String(r.row),r.column,r.reason])];
   const csv='\uFEFF'+rows.map(cells=>cells.map(value=>{
    const safe=/^[=+@-]/.test(String(value))?"'"+value:value;
    return quote(safe);
   }).join(',')).join('\r\n');
   const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
   try{const link=document.createElement('a');link.href=url;link.download='board-import-rejected-rows.csv';
    link.click();}finally{setTimeout(()=>URL.revokeObjectURL(url),5000);}
   return;
  }
  if(action==='import')void doImport();
  if(action==='resume')void doImport(true);
 });
 overlay.addEventListener('click',event=>{
  if(state.busy||state.uncertain)return;
  const button=event.target.closest('[data-imp-choice-create], [data-imp-review-choice], [data-imp-skip-choice], [data-imp-confirm-skip], [data-imp-confirm-formulas], [data-imp-confirm-omitted]');
  if(!button)return;
  if(button.dataset.impChoiceCreate!=null){
   void createChoice(Number(button.dataset.impChoiceCreate));return;
  }
  if(button.dataset.impReviewChoice!=null){
   focusChoice(Number(button.dataset.impReviewChoice));return;
  }
  if(button.dataset.impConfirmFormulas!=null){state.formulaWarningsConfirmed=true;state.confirmed=false;state.error='';state.notice='Confirmed: uncached formula cells will import as blank.';render();return;}
  if(button.dataset.impConfirmOmitted!=null){state.omittedRowsConfirmed=true;state.confirmed=false;state.error='';state.notice='Confirmed: summary/footer rows will be excluded.';render();return;}
  if(button.dataset.impConfirmSkip!=null){
   const index=Number(button.dataset.impConfirmSkip),mapping=state.mappings[index];
   if(mapping?.action==='skip'&&mapping.requiresDecision===true){
    state.mappings=state.mappings.map((m,i)=>i===index?{...m,requiresDecision:false}:m);
    state.confirmed=false;state.error='';state.notice='Confirmed exclusion of '+mapping.source+' values.';render();
   }
   return;
  }
  if(button.dataset.impSkipChoice!=null){
   const index=Number(button.dataset.impSkipChoice);
   const source=state.mappings[index]?.source;
   state.mappings=skipPendingImportChoice(state.mappings,index);
   state.confirmed=false;state.error='';
   state.notice='Excluded '+source+' values from this import. The remaining approved ordinary columns are unchanged.';
   render();
  }
 });
 overlay.addEventListener('change',event=>{
  const el=event.target;
  if(el.id==='aps-import-file-input'){if(el.files?.[0])void readFile(el.files[0]);return;}
  if(el.dataset.impSheet!=null){state.sheet=Number(el.value);state.mappings=initialImportMappings(sheet(),detail,{canCreate:state.manage,
    extendedReferences:state.extendedReferences,boardWide:state.scope==='board'});state.defaultChoice='';state.allowColumns=state.manage;state.omittedRowsConfirmed=false;state.formulaWarningsConfirmed=false;state.confirmed=false;state.error='';render();return;}
  if(el.dataset.impChoiceName!=null){
   const index=Number(el.dataset.impChoiceName);
   state.mappings[index].name=el.value.trim();
   state.confirmed=false;render();return;
  }
  if(el.dataset.impPrimary!=null){if(el.value!=='')adjustMapping(Number(el.value),'item');render();return;}
  if(el.dataset.impMap!=null){adjustMapping(Number(el.dataset.impMap),el.value);render();return;}
  if(el.dataset.impGroup!=null){state.group=el.value;state.confirmed=false;render();return;}
  if(el.dataset.impDefault!=null){
   state.defaultChoice=el.value;
   if(el.value==='create'&&state.manage&&!state.recoveryMode){
    state.mappings=state.mappings.map(m=>m.action==='skip'&&m.requiresDecision===true&&
     CREATABLE_IMPORT_TYPES.includes(m.type)&&!m.conflict?
     {...m,action:'create',name:m.source,columnType:m.type}:m);
   }else if(el.value==='skip'){
    state.mappings=state.mappings.map(m=>m.action==='skip'?{...m,requiresDecision:false}:m);
   }
   state.allowColumns=state.manage&&!state.recoveryMode;state.confirmed=false;render();return;
  }
  if(el.name==='imp-behavior'){state.behavior=el.value;state.confirmed=false;render();return;}
  if(el.dataset.impMatch!=null){state.matchColumnId=el.value;state.confirmed=false;render();return;}
  if(el.dataset.impConfirm!=null){state.confirmed=el.checked;render();}
 });
 overlay.addEventListener('input',event=>{
  const el=event.target;
  if(el.dataset.impGroupName!=null){state.groupName=el.value;state.confirmed=false;return;}
  if(el.dataset.impChoiceName!=null){
   state.mappings[Number(el.dataset.impChoiceName)].name=el.value;
   state.confirmed=false;return;
  }
  if(el.dataset.impName!=null){
   state.mappings[Number(el.dataset.impName)].name=el.value;
   state.allowColumns=state.manage;state.confirmed=false;return;
  }
  if(el.dataset.impType!=null){
   state.mappings[Number(el.dataset.impType)].columnType=el.value;
   state.allowColumns=state.manage;state.confirmed=false;
  }
 });
 overlay.addEventListener('dragover',event=>{
  if(event.target.closest('[data-imp-drop]'))event.preventDefault();
 });
 overlay.addEventListener('drop',event=>{
  if(!event.target.closest('[data-imp-drop]'))return;
  event.preventDefault();if(event.dataTransfer?.files?.[0])void readFile(event.dataTransfer.files[0]);
 });
 const escHandler=event=>{
  if(event.key==='Escape'){event.preventDefault();close();}
  if(event.key==='Tab'){
   const focusable=[...overlay.querySelectorAll('button:not([disabled]),input:not([disabled]):not([hidden]),select:not([disabled])')];
   if(!focusable.length)return;
   if(event.shiftKey&&document.activeElement===focusable[0]){event.preventDefault();focusable.at(-1).focus();}
   else if(!event.shiftKey&&document.activeElement===focusable.at(-1)){event.preventDefault();focusable[0].focus();}
  }
 };
 overlay.addEventListener('keydown',escHandler);
 render();overlay.querySelector('.aps-import-close')?.focus();
}
