import {renderColumnDescriptionIndicator} from './column-description.js';
import {registerBoardWindow} from './window.js';
/**
 * APSYNTRA board presentation state. Never grants access or changes record schemas.
 * Each harmless layout value is scoped to a verified actor/workspace/board identity.
 */
const ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PREFIX='apsyntra.board-layout.v1';
export const BOARD_COLUMN_MIN=84;
export const BOARD_COLUMN_MAX=600;
export const BOARD_DEFAULT_WIDTH=185;
export const BOARD_REQUIRED_COLUMNS=Object.freeze(['record','status']);
export function preferenceKey(context,boardId){
 const user=context?.user_id,workspace=context?.workspace_id;
 if(!ID.test(user||'')||!ID.test(workspace||'')||!ID.test(boardId||''))return null;
 return [PREFIX,user,workspace,boardId].join(':');
}
export function columnWidth(width){
 const n=Number(width);
 return Number.isFinite(n)?Math.min(BOARD_COLUMN_MAX,Math.max(BOARD_COLUMN_MIN,Math.round(n))):BOARD_DEFAULT_WIDTH;
}
export function reorderVisible(keys,source,target){
 if(source===target||!keys.includes(source)||!keys.includes(target))return [...keys];
 const next=keys.filter(k=>k!==source);
 next.splice(next.indexOf(target),0,source);
 return next;
}
export function normalizeLayout(raw,tabs,columns){
 const availableTabs=[...new Set(tabs)];
 const availableColumns=[...new Set(columns)];
 const tabsStored=Array.isArray(raw?.tabs)?raw.tabs:[];
 const colsStored=Array.isArray(raw?.columns)?raw.columns:[];
 const ordered=(existing,stored)=>[
  ...stored.filter((x,i)=>typeof x==='string'&&existing.includes(x)&&stored.indexOf(x)===i),
  ...existing.filter(x=>!stored.includes(x))
 ];
 const hidden=Array.isArray(raw?.hidden)?
  [...new Set(raw.hidden.filter(k=>availableColumns.includes(k)&&
    !BOARD_REQUIRED_COLUMNS.includes(k)&&k!=='actions'))]:[];
 const widths=Object.create(null);
 for(const key of availableColumns)widths[key]=columnWidth(raw?.widths?.[key]??(key==='record'?290:BOARD_DEFAULT_WIDTH));
 return {tabs:ordered(availableTabs,tabsStored),
  columns:[...availableColumns.filter(k=>BOARD_REQUIRED_COLUMNS.includes(k)),
   ...ordered(availableColumns.filter(k=>!BOARD_REQUIRED_COLUMNS.includes(k)),colsStored)],hidden,widths};
}
export function loadBoardLayout(context,boardId,tabs,columns,storage=globalThis.localStorage){
 const key=preferenceKey(context,boardId);
 if(!key||!storage)return normalizeLayout({},tabs,columns);
 try{
  const source=storage.getItem(key);
  if(!source||source.length>8000)return normalizeLayout({},tabs,columns);
  return normalizeLayout(JSON.parse(source),tabs,columns);
 }catch{return normalizeLayout({},tabs,columns);}
}
export function saveBoardLayout(context,boardId,layout,storage=globalThis.localStorage){
 const key=preferenceKey(context,boardId);
 if(!key||!storage)return false;
 try{
  // Layouts contain identifiers, not titles, rows, employee names or GPS.
  storage.setItem(key,JSON.stringify(layout));return true;
 }catch{return false;}
}
export function resetBoardLayout(context,boardId,storage=globalThis.localStorage){
 const key=preferenceKey(context,boardId);
 if(!key||!storage)return false;
 try{storage.removeItem(key);return true;}catch{return false;}
}
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function groupColorAttribute(color) {
 const hex=typeof color==='string'?color.toLowerCase():'';
 return /^#[0-9a-f]{6}$/.test(hex)?' data-mb125-color="'+hex+'"':'';
}
export function teamGroupTone(id) {
 return Array.from(String(id)).reduce((sum,letter)=>sum+letter.charCodeAt(0),0)%6;
}
export function boardTable({columns=[],rows=[],empty='No persisted records',layout=null,groupId='ungrouped',selection=null,footer='',summaries=null,addColumn=false,minimal=false,virtualize=true,primaryEditable=false,teamDesign=false,groupAccent=null,viewOptions=null}={}){
 const available=columns.map(c=>c.key);
 const pref=normalizeLayout(layout||{},[],available);
 const visible=pref.columns.filter(k=>!pref.hidden.includes(k));
 const lookup=new Map(columns.map(c=>[c.key,c]));
 const cells=visible.map(k=>lookup.get(k));
 const pinIndex=teamDesign?visible.indexOf(viewOptions?.pinThrough):-1;
 const pinCount=pinIndex>0&&pinIndex<6&&visible[pinIndex]!=='actions'?pinIndex+1:0;
 const pinAttr=i=>i>0&&i<pinCount?' data-mb81-pin="'+i+'"':'';
 const headerHeight=teamDesign&&[1,2,3].includes(Number(viewOptions?.headerHeight))?Number(viewOptions.headerHeight):1;
 const itemHeight=teamDesign&&[1,2,3].includes(Number(viewOptions?.itemHeight))?Number(viewOptions.itemHeight):1;
 const tableWidth=visible.reduce((total,k)=>total+pref.widths[k],0)+(addColumn?56:0);
 const renderRows=(batch,offset=0)=>batch.map((row,index)=>'<tr data-searchable="'+esc(row.search||'')+'"'+
   (selection?.enabled&&row.itemId&&selection.selected?.has(row.itemId)?' class="board-row-selected" aria-selected="true"':'')+
   (selection?.enabled&&row.itemId?' data-bulk-row="'+esc(row.itemId)+'"':'')+
   ' aria-rowindex="'+(offset+index+2)+'">'+
   visible.map((k,i)=>'<td'+(i===0?' class="board-frozen-column"':row.statusKeys?.includes(k)?' class="board-status-click-cell"':'')+pinAttr(i)+'>'+
    (i===0&&selection?.enabled&&row.itemId?'<input id="board-row-select-'+esc(row.itemId)+'" name="board-row-select-'+esc(row.itemId)+'" type="checkbox" class="board-row-select" data-board-select-item="'+esc(row.itemId)+'" aria-label="Select this record"'+(selection.selected?.has(row.itemId)?' checked':'')+' />':'')+
    String(row.cells?.[k]??'<span class="board-empty-cell" aria-label="Empty cell"></span>')+'</td>').join('')+(addColumn?'<td class="board-add-column-spacer"></td>':'')+'</tr>').join('');
 const windowed=virtualize?registerBoardWindow(groupId,rows,renderRows,visible.length+(addColumn?1:0),36*itemHeight):null;
 const teamTone=teamGroupTone(groupId);
 const panelClass='panel board-group-panel'+(teamDesign?' mb-board-grid':'');
 const toneMarkup=teamDesign?' data-mb-tone="'+teamTone+'"'+groupColorAttribute(groupAccent):'';
 return '<div class="'+panelClass+'"'+toneMarkup+'><div class="table-scroll board-group-scroll" '+
  'role="region" tabindex="0" aria-label="Horizontally scrollable board group">'+
  '<table class="board-table board-table-custom" data-group-id="'+esc(groupId)+'"'+
  (teamDesign&&selection?.enabled?' data-mb-selection="true"':'')+
  (pinCount?' data-mb81-pin-count="'+pinCount+'"':'')+(teamDesign?' data-mb82-header="'+headerHeight+'" data-mb82-item="'+itemHeight+'"':'')+
  (windowed!==null?' data-board-virtual="true" aria-rowcount="'+(rows.length+1)+'"':'')+
  ' width="'+tableWidth+'">'+
  '<colgroup>'+visible.map(k=>'<col data-column-key="'+esc(k)+'" width="'+pref.widths[k]+'">').join('')+(addColumn?'<col width="56">':'')+'</colgroup>'+
  '<thead><tr>'+cells.map((c,i)=>'<th scope="col" data-column-key="'+esc(c.key)+'" draggable="'+(i>1||(minimal&&i>0))+'"'+
    (i===0?' class="board-frozen-column"':'')+pinAttr(i)+
    (i>1||(minimal&&i>0)?' tabindex="0" aria-keyshortcuts="Alt+Shift+ArrowLeft Alt+Shift+ArrowRight" title="Drag column to reorder; Alt+Shift+Left/Right to move"':'')+'>'+
   '<span class="board-heading-label">'+(i===0&&selection?.enabled?'<input id="board-select-all-'+esc(groupId)+'" name="board-select-all-'+esc(groupId)+'" type="checkbox" class="board-select-all" data-board-select-all="'+esc(groupId)+'" aria-label="Select visible eligible items in this group" />':'')+
   (c.key==='record'&&primaryEditable?'<button type="button" class="board-primary-label-button" data-action="board-primary-label-edit" aria-label="Rename primary column '+esc(c.title)+'" title="Click to rename primary column">'+esc(c.title)+'</button>':esc(c.title))+(teamDesign?renderColumnDescriptionIndicator(c.description):'')+'</span>'+
   '<button type="button" class="board-column-more" data-action="board-column-context" '+
    'data-column-key="'+esc(c.key)+'" aria-label="Column options for '+esc(c.title)+'" '+
    'aria-haspopup="menu" aria-expanded="false" title="Column options">⋮</button>'+
   '<button type="button" class="board-column-resize" data-column-key="'+esc(c.key)+'" '+
    'aria-label="Resize '+esc(c.title)+' column" title="Drag to resize">↔</button>'+
   '</th>').join('')+(addColumn?'<th scope="col" class="board-add-column-header"><button type="button" data-action="board-add-column" aria-label="Add a new board column" title="Add column">＋</button></th>':'')+'</tr></thead>'+
  '<tbody>'+(rows.length?(windowed??renderRows(rows)):
   '<tr><td colspan="'+(visible.length+(addColumn?1:0))+'" class="board-empty-row">'+esc(empty)+'</td></tr>')+
  '</tbody>'+
  (footer||summaries?'<tfoot class="board-footer">'+
   (footer?'<tr class="board-add-item-row"><td colspan="'+(visible.length+(addColumn?1:0))+'">'+footer+'</td></tr>':'')+
   (summaries?'<tr class="board-column-summaries">'+visible.map((k,i)=>
    '<td'+(k==='record'?' class="board-frozen-column"':'')+pinAttr(i)+' aria-label="'+esc(lookup.get(k)?.title||k)+' summary">'+esc(summaries[k]??'—')+'</td>').join('')+(addColumn?'<td class="board-add-column-spacer"></td>':'')+'</tr>':'')+
  '</tfoot>':'')+
  '</table></div></div>';
}
/** Toolbar Hide is visibility-only; column management stays in the header context menu. */
export function boardColumnMenu(columns,layout,{summaryMarkup='◉ Hide'}={}){
 const pref=normalizeLayout(layout||{},[],columns.map(c=>c.key));
 return '<details class="board-column-menu board-hide-columns"><summary aria-label="Hide or show columns">'+summaryMarkup+'</summary>'+
  '<div class="board-column-menu-content" role="group" aria-label="Column visibility">'+
  '<div class="board-hide-columns-title"><strong>Hide columns</strong><span>Personal board view</span></div>'+
  '<label class="sr-only" for="board-hide-search">Find a column</label>'+
  '<input type="search" id="board-hide-search" data-board-hide-search placeholder="Search columns…" autocomplete="off" />'+
  '<div class="board-hide-columns-list">'+
  columns.map(c=>'<label class="board-hide-columns-choice" data-board-hide-option="'+esc(c.title.toLocaleLowerCase())+'" for="board-column-'+esc(c.key)+'">'+
   '<span>'+esc(c.title)+'</span><input id="board-column-'+esc(c.key)+'" type="checkbox" role="switch" data-board-column-toggle="'+esc(c.key)+'" '+
   (!pref.hidden.includes(c.key)?'checked ':'')+
   (BOARD_REQUIRED_COLUMNS.includes(c.key)||c.key==='actions'?'disabled title="Required board column" ':'')+
   'aria-label="Show '+esc(c.title)+'" /></label>').join('')+'</div>'+
  '<div class="board-hide-columns-actions"><button type="button" data-action="board-columns-hide-all">Hide all</button>'+
  '<button type="button" data-action="board-columns-show-all">Show all</button></div>'+
  '</div></details>';
}
