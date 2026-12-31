import {cellColor} from './toolbar-display-options.js';
import {renderColumnDescriptionIndicator} from './column-description.js';
import {registerBoardWindow} from './window.js';
import {headerSortMarkup} from './column-sort.js';
import {icon} from './essential-popup.js';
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
/** Puts source before target, or after it. */
export function reorderVisible(keys,source,target,after=false){
 if(source===target||!keys.includes(source)||!keys.includes(target))return [...keys];
 const next=keys.filter(k=>k!==source);
 next.splice(next.indexOf(target)+(after?1:0),0,source);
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
/** Board tables on a phone (CP-MOBILE-SHELL-01); board-views.css sets the same row height. */
export const PHONE_NAME_WIDTH=208,PHONE_ROW_HEIGHT=44;
export function boardTable({columns=[],rows=[],empty='No persisted records',layout=null,groupId='ungrouped',selection=null,footer='',summaries=null,summaryMarkup=null,addColumn=false,minimal=false,virtualize=true,primaryEditable=false,teamDesign=false,groupAccent=null,viewOptions=null,headerSort=null}={}){
 const available=columns.map(c=>c.key);
 const pref=normalizeLayout(layout||{},[],available);
 const visible=pref.columns.filter(k=>!pref.hidden.includes(k));
 const lookup=new Map(columns.map(c=>[c.key,c]));
 const cells=visible.map(k=>lookup.get(k));
 const pinIndex=teamDesign?visible.indexOf(viewOptions?.pinThrough):-1;
 const pinCount=pinIndex>0&&pinIndex<6&&visible[pinIndex]!=='actions'?pinIndex+1:0;
 const pinAttr=i=>i>0&&i<pinCount?' data-mb81-pin="'+i+'"':'';
 const colorAttr=(row,key)=>{const color=teamDesign&&row.itemId&&key!=='actions'?cellColor(viewOptions?.displayRules||[],viewOptions?.colorIndex?.get(row.itemId),key):'';return color?' data-mb82-color="'+esc(color)+'"':'';};
 const headerHeight=teamDesign&&[1,2,3].includes(Number(viewOptions?.headerHeight))?Number(viewOptions.headerHeight):1;
 const itemHeight=teamDesign&&[1,2,3].includes(Number(viewOptions?.itemHeight))?Number(viewOptions.itemHeight):1;
 // Everyone gets the last, empty column: without it the others would stretch to
 // fill the board, and people without "+" would see different widths.
 const endColumn=addColumn||teamDesign;
 // On a phone the saved name column would leave room for nothing else. It is
 // narrowed on screen only; the saved width still applies on larger screens.
 const phone=teamDesign&&viewOptions?.phone===true;
 const width=k=>phone&&k==='record'?Math.min(pref.widths[k],PHONE_NAME_WIDTH):pref.widths[k];
 const tall=phone&&itemHeight===1,rowHeight=tall?PHONE_ROW_HEIGHT:36*itemHeight;
 const tableWidth=visible.reduce((total,k)=>total+width(k),0)+(endColumn?56:0);
 const renderRows=(batch,offset=0)=>batch.map((row,index)=>'<tr data-searchable="'+esc(row.search||'')+'"'+
   (selection?.enabled&&row.itemId&&selection.selected?.has(row.itemId)?' class="board-row-selected" aria-selected="true"':'')+
   (selection?.enabled&&row.itemId?' data-bulk-row="'+esc(row.itemId)+'"':'')+
   ' aria-rowindex="'+(offset+index+2)+'">'+
   visible.map((k,i)=>'<td'+(i===0?' class="board-frozen-column"':row.statusKeys?.includes(k)?' class="board-status-click-cell"':'')+pinAttr(i)+colorAttr(row,k)+'>'+
    (i===0&&selection?.enabled&&row.itemId?'<input id="board-row-select-'+esc(row.itemId)+'" name="board-row-select-'+esc(row.itemId)+'" type="checkbox" class="board-row-select" data-board-select-item="'+esc(row.itemId)+'" aria-label="Select this record"'+(selection.selected?.has(row.itemId)?' checked':'')+' />':'')+
    String(row.cells?.[k]??'<span class="board-empty-cell" aria-label="Empty cell"></span>')+'</td>').join('')+(endColumn?'<td class="board-add-column-spacer"></td>':'')+'</tr>').join('');
 const windowed=virtualize?registerBoardWindow(groupId,rows,renderRows,visible.length+(endColumn?1:0),rowHeight):null;
 const teamTone=teamGroupTone(groupId);
 // State classes for the group's own rules; `:has()` here would re-style the whole table (page-marks.js).
 const sorts=teamDesign&&cells.some(c=>headerSortMarkup(c,headerSort))?' mb-header-sorts':'';
 const panelClass='panel board-group-panel'+(teamDesign?' mb-board-grid':'')+sorts+(summaries?' mb-summaries':'');
 const toneMarkup=teamDesign?' data-mb-tone="'+teamTone+'"'+groupColorAttribute(groupAccent):'';
 return '<div class="'+panelClass+'"'+toneMarkup+'><div class="table-scroll board-group-scroll'+sorts+(summaries?' mb-summaries':'')+'" '+
  'role="region" tabindex="0" aria-label="Horizontally scrollable board group">'+
  '<table class="board-table board-table-custom'+(endColumn?' mb-end-column':'')+'" data-group-id="'+esc(groupId)+'"'+
  (teamDesign&&selection?.enabled?' data-mb-selection="true"':'')+
  (pinCount?' data-mb81-pin-count="'+pinCount+'"':'')+(teamDesign?' data-mb82-header="'+headerHeight+'" data-mb82-item="'+itemHeight+'"'+(tall?' data-mb-phone-rows':''):'')+
  (windowed!==null?' data-board-virtual="true" aria-rowcount="'+(rows.length+1)+'"':'')+
  ' width="'+tableWidth+'">'+
  '<colgroup>'+visible.map(k=>'<col data-column-key="'+esc(k)+'" width="'+width(k)+'">').join('')+(endColumn?'<col width="56">':'')+'</colgroup>'+
  '<thead><tr>'+cells.map((c,i)=>'<th scope="col" data-column-key="'+esc(c.key)+'" draggable="'+(i>1||(minimal&&i>0))+'"'+
    (i===0?' class="board-frozen-column"':'')+pinAttr(i)+
    (i>1||(minimal&&i>0)?' tabindex="0" aria-keyshortcuts="Alt+Shift+ArrowLeft Alt+Shift+ArrowRight" title="Drag column to reorder; Alt+Shift+Left/Right to move"':'')+'>'+
   '<span class="board-heading-label">'+(i===0&&selection?.enabled?'<input id="board-select-all-'+esc(groupId)+'" name="board-select-all-'+esc(groupId)+'" type="checkbox" class="board-select-all" data-board-select-all="'+esc(groupId)+'" aria-label="Select visible eligible items in this group" />':'')+
   (c.key==='record'&&primaryEditable?'<button type="button" class="board-primary-label-button" data-action="board-primary-label-edit" aria-label="Rename primary column '+esc(c.title)+'" title="Click to rename primary column">'+esc(c.title)+'</button>':teamDesign&&c.key.startsWith('col:')?'<span class="aps-board-column-title">'+esc(c.title)+'</span>':esc(c.title))+(teamDesign?renderColumnDescriptionIndicator(c.description):'')+'</span>'+
   (teamDesign?headerSortMarkup(c,headerSort):'')+
   '<button type="button" class="board-column-more" data-action="board-column-context" '+
    'data-column-key="'+esc(c.key)+'" aria-label="Column options for '+esc(c.title)+'" '+
    'aria-haspopup="menu" aria-expanded="false" title="Column options">'+(teamDesign?icon('ellipsis',18):'⋮')+'</button>'+
   '<button type="button" class="board-column-resize" data-column-key="'+esc(c.key)+'" '+
    'aria-label="Resize '+esc(c.title)+' column" title="Drag to resize">↔</button>'+
   '</th>').join('')+(addColumn?'<th scope="col" class="board-add-column-header"><button type="button" data-action="board-add-column" aria-label="Add a new board column" aria-haspopup="dialog" aria-expanded="false" data-aps-board-tip="Add column"><svg class="mb111-add-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M12 4v16M4 12h16"/></svg></button></th>':endColumn?'<th class="board-add-column-header" aria-hidden="true"></th>':'')+'</tr></thead>'+
  // An empty message of '' leaves an empty group with only its header and add row, as in Monday.
  '<tbody>'+(rows.length?(windowed??renderRows(rows)):empty===''?'':
   '<tr><td colspan="'+(visible.length+(endColumn?1:0))+'" class="board-empty-row">'+esc(empty)+'</td></tr>')+
  '</tbody>'+
  (footer||summaries?'<tfoot class="board-footer">'+
   (footer?'<tr class="board-add-item-row"><td colspan="'+(visible.length+(endColumn?1:0))+'">'+footer+'</td></tr>':'')+
   (summaries?'<tr class="board-column-summaries">'+visible.map((k,i)=>
    // The item column and anything before it carry no summary (reference boards).
    '<td'+(k==='record'?' class="board-frozen-column board-summary-lead"':i<visible.indexOf('record')?' class="board-summary-lead"':'')+pinAttr(i)+' aria-label="'+esc(lookup.get(k)?.title||k)+' summary">'+(typeof summaryMarkup?.[k]==='string'&&summaryMarkup[k]?summaryMarkup[k]:esc(summaries[k]??'—'))+'</td>').join('')+(endColumn?'<td class="board-add-column-spacer"></td>':'')+'</tr>':'')+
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

export function hideColumnKeys(columns){return columns.map(c=>typeof c==='string'?c:c.key).filter(k=>k!=='actions'&&!BOARD_REQUIRED_COLUMNS.includes(k));}
export function reorderHideColumns(keys,from,to,after=false){
 if(from===to||!keys.includes(from)||!keys.includes(to))return [...keys];
 const next=keys.filter(k=>k!==from);next.splice(next.indexOf(to)+(after?1:0),0,from);return next;
}
const hideGlyph=c=>{
 const type=c.type||({owner:'people',due:'date'})[c.key]||'text';
 const clock=['time','date','timeline'].includes(type);
 const formula=['formula','number','percentage'].includes(type);
 const kind=clock?'clock':formula?'formula':type==='status'?'status':type==='people'?'people':'text';
 const icon=clock?'<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle cx="8" cy="8" r="5.5" fill="white"/><path d="M8 4.6V8l2.5 1.5" fill="none" stroke="#9958d2" stroke-linecap="round" stroke-width="1.2"/></svg>':({formula:'ƒₓ',status:'≡',people:'♙',text:'Tᴛ'})[kind];
 return '<span aria-hidden="true" class="mb77-glyph mb77-'+kind+'">'+icon+'</span>';
};
export function ordinaryBoardColumnMenu(columns,layout,{canReorder=true}={}){
 const pref=normalizeLayout(layout||{},[],columns.map(c=>c.key));
 const lookup=new Map(columns.map(c=>[c.key,c]));
 const choices=pref.columns.filter(k=>hideColumnKeys(columns).includes(k)).map(k=>lookup.get(k));
 const selected=choices.filter(c=>!pref.hidden.includes(c.key)).length;
 const all=choices.length>0&&selected===choices.length;
 const checkbox=(name)=>'<input type="checkbox" data-mb77-all="'+name+'" '+(all?'checked ':'')+(choices.length?'':'disabled ')+'aria-label="'+(name==='all'?'All columns':'Item columns')+'" />';
 const hideIcon='<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.75 10s2.9-5 8.25-5 8.25 5 8.25 5-2.9 5-8.25 5-8.25-5-8.25-5Z"/><circle cx="10" cy="10" r="2.4"/><path d="M3 17 17 3"/></svg>';
 const searchIcon='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="10" cy="10" r="6.5"/><path d="m15 15 5 5"/></svg>';
 const clearIcon='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17"/></svg>';
 const grip='<svg viewBox="0 0 12 20" width="12" height="20" fill="currentColor" aria-hidden="true">'+[4,8,12,16].map(y=>'<circle cx="4" cy="'+y+'" r="1.25"/><circle cx="8" cy="'+y+'" r="1.25"/>').join('')+'</svg>';
 return '<details class="board-column-menu board-hide-columns mb77-hide'+(selected<choices.length?' bv-tool-active':'')+'" name="mb-board-toolbar"><summary aria-label="Hide or show columns" data-aps-board-tip="Hidden columns"><span class="board-tool-summary-inner"><span class="board-tool-icon">'+hideIcon+'</span><span>Hide'+(selected<choices.length?' / '+(choices.length-selected):'')+'</span></span></summary>'+
 '<div class="board-column-menu-content mb77-panel" role="group" aria-label="Column visibility">'+
 '<header class="mb77-heading"><span>Display columns</span><button type="button" data-board-view-save="hide" disabled>Save to this view</button></header>'+
 '<div class="mb77-search" data-aps-search-native data-aps-input-native>'+searchIcon+'<input type="search" id="board-hide-search" data-board-hide-search aria-label="Find columns to show or hide" placeholder="Find columns to show/hide" autocomplete="off" /><button type="button" data-mb77-clear aria-label="Clear column search" hidden>'+clearIcon+'</button></div>'+
 '<div class="board-hide-columns-list mb77-list"><label class="mb77-all">'+checkbox('all')+'<strong>All columns</strong><span class="mb77-count">'+selected+' selected</span></label><label class="mb77-item-all">'+checkbox('items')+'<span>Item columns</span></label>'+
 choices.map(c=>'<div class="board-hide-columns-choice mb77-choice" data-board-hide-option="'+esc(c.title.toLocaleLowerCase())+'" data-mb77-key="'+esc(c.key)+'">'+(canReorder?'<button type="button" class="mb77-grip" draggable="true" aria-label="Reorder '+esc(c.title)+'" aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown">'+grip+'</button>':'<span class="mb77-grip-spacer"></span>')+'<label><input id="board-column-'+esc(c.key)+'" type="checkbox" data-board-column-toggle="'+esc(c.key)+'" '+(!pref.hidden.includes(c.key)?'checked ':'')+'aria-label="Show '+esc(c.title)+'" />'+hideGlyph(c)+'<span>'+esc(c.title)+'</span></label></div>').join('')+
 '<div class="mb77-empty"'+(choices.length?' hidden':'')+'>'+(choices.length?'No results found':'No configurable item columns')+'</div></div></div></details>';
}
