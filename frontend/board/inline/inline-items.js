import {STATUS_COLOR_ALIASES} from '../presentation/status-colors.js';
import {isItemId} from '../columns/item-id.js';
import {boardValues,derivedValue} from '../columns/derived-values.js';
/** CP-BOARD-ROW01: shared board footer and typed inline cell controls.
 * Manual writes are limited to ordinary signed boards; domain-owned boards
 * must be populated via their own authoritative application workflow.
 */
import {ApiError} from '../../session.js';
import {isProtectedBoard} from '../services/card-lifecycle.js';
import {timelineSummaryMarkup} from '../presentation/timeline-picker.js';
import {moduleByBoardName} from '../services/manifest.js';
import {validUuid} from '../../data.js';
import {cmp02Validate,cmp02VisibleValue,cmp02RatingMax,
 cmp02PercentageDecimals} from './typed-cmp02.js';
import {peopleList,peopleSettings,peopleMembers,dropdownOptions,dropdownChips,
 dropdownList,dropdownSettings,formatNumber,formatDateCell,splitDate,
 dateSettings,summarizeNumbers} from '../columns/essential-formats.js';

const esc=value=>String(value??'').replace(/[&<>"']/g,
 c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const TYPES=new Set(['text','long_text','number','date','status','dropdown',
 'people','checkbox','email','url','timeline','files','doc','connect','formula','phone','rating','percentage']);
const builtInKeys=new Set(['status','assignee','due_date','notes']);
export function canManuallyEditBoard(board,canEdit=false){
 return !!canEdit&&validUuid(board?.id)&&validUuid(board?.workspace_id)&&
  board.status==='active'&&!isProtectedBoard(board)&&
  !moduleByBoardName(board.name);
}
export function genericBoardColumns(detail,{primaryTitle='Record',columnLabels={},minimal=false,hiddenVirtual=[]}={}){
 const cols=Array.isArray(detail?.columns)?detail.columns:[];
 const hidden=new Set(Array.isArray(hiddenVirtual)?hiddenVirtual:[]);
 const base=minimal?[{key:'record',title:primaryTitle}]:
  [{key:'record',title:primaryTitle},{key:'status',title:'Status'},
   {key:'owner',title:'Owner'},{key:'due',title:'Due date'}]
    .filter(c=>c.key==='record'||!hidden.has(c.key));
 const custom=cols.filter(c=>validUuid(c.id)&&c.visible!==false&&
  !c.system_key&&TYPES.has(c.data_type)).sort((a,b)=>a.position-b.position);
 return [...base,...custom.map(c=>({key:'col:'+c.id,title:columnLabels[c.id]||c.name})),
  ...(minimal||hidden.has('actions')?[]:[{key:'actions',title:'Actions'}])];
}
export function cellColumn(detail,key){
 const cols=Array.isArray(detail?.columns)?detail.columns:[];
 if(key==='record')return {id:null,name:'Record',data_type:'text',system_key:'title',required:true,config:{}};
 if(key.startsWith('col:')){
  const c=cols.find(col=>col.id===key.slice(4)&&col.system_key==null&&
   col.visible!==false&&TYPES.has(col.data_type));
  return c||null;
 }
 const system={status:'status',owner:'assignee',due:'due_date'}[key];
 if(!system)return null;
 const real=cols.find(c=>c.system_key===system&&
  c.visible!==false&&TYPES.has(c.data_type))||null;
 if(real)return real;
 // Standard ordinary boards can lack a physical status column. Their signed,
 // revision-guarded status edits use CP-BOARD-BULK02, never the title CAS path.
 if(key==='status')return {id:null,name:'Status',data_type:'status',virtual:true,
  system_key:'status',required:true,config:{labels:[
   {id:'not_started',label:'Not started'},
   {id:'in_progress',label:'In progress'},
   {id:'blocked',label:'Blocked'},
   {id:'done',label:'Done'}]}};
 return null;
}
/** Render-local index: match the first value exactly as the original find.
 * A new index is created for each authorized render, never reused for CAS writes.
 */
export function createBoardCellValueIndex(detail){
 const lookup=new Map();
 for(const cell of boardValues(detail)){
  const key=cell.item_id+':'+cell.column_id;
  if(!lookup.has(key))lookup.set(key,cell.value);
 }
 return lookup;
}
export function expectedCellValue(detail,item,key,renderValues=null){
 if(key==='record')return item.title;
 if(key==='status')return item.status??null;
 if(key==='owner')return item.assignee_id??null;
 if(key==='due')return item.due_date??null;
 if(key.startsWith('col:')){
  if(renderValues)return renderValues.get(item.id+':'+key.slice(4))??null;
  const derived=derivedValue(detail,item,key.slice(4));
  if(derived!==undefined)return derived;
  const found=(detail?.values||[]).find(v=>v.item_id===item.id&&v.column_id===key.slice(4));
  return found?.value??null;
 }
 return null;
}
/** The saved value is the stable option ID; render the current configured label. */
export function configuredStatus(value,config={}){
 const id=String(value??'');
 const labels=Array.isArray(config?.labels)?config.labels:[];
 const option=labels.find(o=>o&&typeof o==='object'&&String(o.id)===id);
 const name=option&&[option.label,option.title,option.name]
  .find(x=>typeof x==='string'&&x.trim().length>0);
 const color=typeof option?.color==='string'&&/^#[0-9a-f]{6}$/i.test(option.color)?
  option.color:null;
 return {label:name||id||'—',color};
}
/** CSP-safe rendering of the known configured board palette; never interpolate CSS. */
export function statusColorClass(color){
 const safe=typeof color==='string'?color.toLowerCase():'';
 return ({
  '#7f8a9a':'board-status-color-muted',
  '#4f7df3':'board-status-color-blue',
  '#e64f70':'board-status-color-rose',
  '#22c55e':'board-status-color-green',
  '#23b784':'board-status-color-tealgreen',
  '#f59e0b':'board-status-color-amber',
  '#d9a227':'board-status-color-gold',
  '#ef4444':'board-status-color-red',
  '#8b5cf6':'board-status-color-purple',
  '#6d5bd0':'board-status-color-indigo',
  '#2a9bb8':'board-status-color-cyan',
  '#d54a9c':'board-status-color-pink'
 })[safe]||'board-status-color-neutral';
}
export function visibleValue(value,type,config={},ordinal=null,members=[]){
 // People and Dropdown hold arrays since the Essentials revision; an empty one
 // reads the same as an absent cell, so these answer before the null check.
 if(type==='people'){
  const names=peopleMembers(value,members)
   .map(person=>person.name||person.email||person.id);
  return names.length?names.join(', '):'—';
 }
 if(type==='dropdown'){
  const chips=dropdownChips(value,config);
  return chips.length?chips.map(chip=>chip.label).join(', '):'—';
 }
 if(value==null||value==='')return '—';
 if(type==='formula')return typeof value==='number'?formatNumber(value,config):typeof value==='string'?value:'—';
 if(type==='doc')return String(value?.title||'—');
 if(type==='connect')return Array.isArray(value)&&value.length?value.map(row=>row.name??'No access').join(', '):'—';
 if(type==='files'&&Array.isArray(value))return value.map(file=>file?.name).filter(Boolean).join(', ')||'—';
 if(type==='number')return formatNumber(value,config);
 if(type==='date')return formatDateCell(value,config);
 if(type==='status')return configuredStatus(value,config).label;
 if(type==='checkbox')return value===true?'Yes':'No';
 if(['phone','rating','percentage'].includes(type))
  return cmp02VisibleValue(value,type,config);
 if(type==='timeline'&&typeof value==='object')
  return [value.start,value.end].filter(Boolean).join(' → ')||'—';
 if(typeof value==='object')return '—';
 return String(value);
}
export function editableCellButton({key,item,detail,writable,editing=false,cellContent,saveStatus=null,saveMessage=""}){
 const col=cellColumn(detail,key);
 if(!writable||!col||editing||isItemId(col))return cellContent;
 // Keep dedicated picker markers, but every authorized editable cell has one
 // native button spanning its usable value surface. No central pencil target.
 const pickerClass={status:' board-full-status-trigger',people:' board-full-people-trigger',
  date:' board-full-date-trigger',dropdown:' board-full-dropdown-trigger',
  checkbox:' board-full-checkbox-trigger',timeline:' board-full-timeline-trigger',files:' board-full-files-trigger',doc:' board-full-doc-trigger',
  connect:' board-full-connect-trigger',formula:' board-full-formula-trigger'}[col.data_type]||'';
 return '<button type="button" class="board-inline-cell-trigger board-full-cell-trigger'+pickerClass+
  '" data-action="inline-cell-start" '+
  'data-item-id="'+esc(item.id)+'" data-column-key="'+esc(key)+'" '+
  // A checkbox is one click, as in the reference: it says what it is and whether it is checked.
  (col.data_type==='checkbox'?'role="checkbox" aria-checked="'+/is-checked/.test(cellContent)+'" aria-label="'+esc(col.name||key)+' for '+esc(item.title)+'"':
  'aria-label="Edit '+esc(col.name||key)+' for '+esc(item.title)+'"')+
  (saveStatus?' data-inline-save="'+esc(saveStatus)+'" title="'+esc(saveMessage)+'"':'')+'>'+cellContent+
  (saveStatus?'<span class="board-inline-save-mark" role="status" aria-label="'+esc(saveMessage)+'">'+(saveStatus==='pending'?'…':'!')+'</span>':'')+
  '</button>';
}
export function optionsOf(col,members=[]){
 if(col.data_type==='people')return members
  .filter(m=>validUuid(m.user_id)).map(m=>({id:m.user_id,label:m.display_name||m.email||'Member'}));
 if(col.data_type==='status')return Array.isArray(col.config?.labels)?
  col.config.labels.filter(o=>o?.active!==false).map(o=>({
   id:String(o.id),label:String(o.label||o.title||o.name||o.id),color:typeof o.color==='string'?o.color:null})):[];
 if(col.data_type==='dropdown')return dropdownOptions(col.config)
  .map(o=>({id:o.id,label:o.label}));
 return [];
}
function validCalendarDate(value){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 const [year,month,day]=value.split('-').map(Number);
 if(year<1||month<1||month>12||day<1)return false;
 const leap=year%4===0&&(year%100!==0||year%400===0);
 const days=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31];
 return day<=days[month-1];
}
export function inputForColumn(col,value,members=[]){
 if(!col||!TYPES.has(col.data_type)||['files','doc','connect','formula'].includes(col.data_type))throw new ApiError('Unsupported inline column type.',400);
 const type=col.data_type,required=col.required?' required':'';
 // People and Dropdown normally use their popovers. This multi-select is the
 // keyboard-only and no-popover fallback, so it accepts the same array shape.
 if(['dropdown','people'].includes(type)){
  const options=optionsOf(col,members);
  const chosen=new Set(type==='people'?peopleList(value):dropdownList(value,col.config));
  const single=type==='people'
   ?peopleSettings(col.config).max===1
   :dropdownSettings(col.config).limitOne;
  const size=Math.min(Math.max(options.length,2),6);
  return '<select name="value" aria-label="'+esc(col.name)+'"'+required+
   (single?'':' multiple size="'+size+'"')+'>'+
   (single?'<option value="">—</option>':'')+
   options.map(o=>'<option value="'+esc(o.id)+'"'+
    (chosen.has(o.id)?' selected':'')+'>'+esc(o.label)+'</option>').join('')+'</select>';
 }
 if(type==='status'){
  const options=optionsOf(col,members);
  return '<select name="value" aria-label="'+esc(col.name)+'"'+required+'>'+
    '<option value="">—</option>'+options.map(o=>'<option value="'+esc(o.id)+'"'+
    (o.id===String(value??'')?' selected':'')+'>'+esc(o.label)+'</option>').join('')+'</select>';
 }
 if(type==='date'){
  const {date,time}=splitDate(value);
  if(!dateSettings(col.config).includeTime)
   return '<input type="date" name="value" aria-label="'+esc(col.name)+'" value="'+
    esc(date)+'"'+required+' />';
  return '<div class="board-inline-range">'+
   '<label>Date <input type="date" name="value" value="'+esc(date)+'"'+required+' /></label>'+
   '<label>Time <input type="time" name="time" value="'+esc(time)+'" /></label></div>';
 }
 if(type==='rating'){
  const max=cmp02RatingMax(col.config);
  return '<select name="value" aria-label="'+esc(col.name)+'"'+required+'>'+
   '<option value="">—</option>'+
   Array.from({length:max},(_,i)=>'<option value="'+(i+1)+'"'+
    (Number(value)===i+1?' selected':'')+'>'+(i+1)+' / '+max+'</option>').join('')+
   '</select>';
 }
 if(type==='checkbox')return '<label class="board-inline-boolean"><input type="checkbox" name="value"'+
   (value===true?' checked':'')+' /> Yes</label>';
 if(type==='timeline')return '<div class="board-inline-range">'+
  '<label>Start <input type="date" name="start" value="'+esc(value?.start||'')+'"'+required+' /></label>'+
  '<label>End <input type="date" name="end" value="'+esc(value?.end||'')+'"'+required+' /></label></div>';
 if(type==='long_text')return '<textarea name="value" maxlength="5000" rows="2" aria-label="'+esc(col.name)+'"'+
  required+'>'+esc(value??'')+'</textarea>';
 const inputType={number:'number',date:'date',email:'email',url:'url',
  phone:'tel',percentage:'number'}[type]||'text';
 const max={text:1000,email:320,url:2000,phone:16}[type];
 const step=type==='number'?' step="any"':
  type==='percentage'?' min="0" max="100" step="'+
   (10**(-cmp02PercentageDecimals(col.config)))+'"':'';
 return '<input type="'+inputType+'" name="value"'+(max?' maxlength="'+max+'"':'')+
   step+' aria-label="'+esc(col.name)+'" '+
   'value="'+esc(value??'')+'"'+required+' />';
}
export function parseCellForm(col,formData){
 if(!col)throw new ApiError('Column no longer exists.',409);
 if(isItemId(col))throw new ApiError('Generated Item IDs are read-only.',403);
 const type=col.data_type;
 if(type==='checkbox')return formData.get('value')==='on';
 if(type==='timeline'){
  const start=String(formData.get('start')||''),end=String(formData.get('end')||'');
  if(!start&&!end&&!col.required)return null;
  if(!validCalendarDate(start)||!validCalendarDate(end)||
    end<start)throw new ApiError('Choose a valid timeline with end after start.',400);
  return {start,end};
 }
 // Multi-value types read every selected entry, not just the first.
 if(type==='people'||type==='dropdown'){
  const chosen=formData.getAll('value').map(v=>String(v??'').trim()).filter(Boolean);
  if(!chosen.length){
   if(col.required)throw new ApiError('A required field cannot be empty.',400);
   return null;
  }
  if(type==='people'){
   const {max}=peopleSettings(col.config);
   if(chosen.some(id=>!validUuid(id)))throw new ApiError('Choose a board member.',400);
   if(max!==null&&chosen.length>max)
    throw new ApiError('This column allows at most '+max+(max===1?' person.':' people.'),400);
   return [...new Set(chosen)];
  }
  const known=dropdownOptions(col.config);
  const ids=chosen.map(token=>{
   const match=known.find(o=>o.id===token)||
    known.find(o=>o.label.toLocaleLowerCase()===token.toLocaleLowerCase());
   if(!match)throw new ApiError('Select a supported option.',400);
   return match.id;
  });
  if(dropdownSettings(col.config).limitOne&&new Set(ids).size>1)
   throw new ApiError('This column allows one option.',400);
  return [...new Set(ids)];
 }
 const raw=String(formData.get('value')??'').trim();
 if(!raw){
  if(col.required||col.system_key==='title')throw new ApiError('A required field cannot be empty.',400);
  return null;
 }
 if(['phone','rating','percentage'].includes(type)){
  try{return cmp02Validate(type,raw,col.config);}
  catch(error){throw new ApiError(error.message,400);}
 }
 if(type==='number'){
  const n=Number(raw);
  if(!Number.isFinite(n))throw new ApiError('Enter a finite number.',400);
  return n;
 }
 if(type==='date'){
  if(!validCalendarDate(raw))
   throw new ApiError('Enter a valid date.',400);
  const time=String(formData.get('time')||'').trim();
  if(dateSettings(col.config).includeTime&&time){
   if(!/^\d{2}:\d{2}$/.test(time))throw new ApiError('Enter a valid time.',400);
   return raw+'T'+time;
  }
 }
 if(type==='email'&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw))
  throw new ApiError('Enter a valid email address.',400);
 if(type==='url'&&!/^https?:\/\/[^\s]+$/i.test(raw))
  throw new ApiError('Enter a valid HTTP(S) URL.',400);
 const max=col.system_key==='title'?240:type==='long_text'?5000:type==='email'?320:
  type==='url'?2000:1000;
 if(raw.length>max)throw new ApiError('Value exceeds the permitted length.',400);
 if(type==='status'&&!optionsOf(col,[]).some(o=>o.id===raw))
  throw new ApiError('Select a supported option.',400);
 return raw;
}
/** Capture user input before normalization so simply leaving a cell never writes. */
export function readInlineDraft(col,form){
 const data=new FormData(form);
 if(col.data_type==='checkbox')return {checked:data.has('value')};
 if(col.data_type==='timeline')return {start:String(data.get('start')||''),end:String(data.get('end')||'')};
 // People and Dropdown render a multi-select. data.get would keep only the
 // first entry, so a reopened draft would silently drop the rest and an
 // untouched cell would compare as edited.
 if(col.data_type==='people'||col.data_type==='dropdown')
  return {values:data.getAll('value').map(v=>String(v??'').trim()).filter(Boolean)};
 return {value:String(data.get('value')??'')};
}
export function inlineDraftValue(col,draft){
 if(col.data_type==='checkbox')return draft.checked;
 if(col.data_type==='timeline')return {start:draft.start,end:draft.end};
 if(col.data_type==='people'||col.data_type==='dropdown')return draft.values||[];
 return draft.value;
}
/** Storage still holds a pre-Essentials string for People and Dropdown on any
 * board the backfill has not reached, while the editor now always produces an
 * array. Compare both sides in the array shape so an untouched legacy cell is
 * never mistaken for an edit and never rewritten on open and dismiss. This is
 * for comparison only: the stored value is passed through unchanged as the
 * optimistic-concurrency token.
 */
export function inlineComparableValue(col,value){
 if(col?.data_type==='people')return peopleList(value);
 if(col?.data_type==='dropdown')return dropdownList(value,col.config);
 return value;
}
/** JSON objects compare by value, not incidental key order. */
export function inlineValuesEqual(a,b){
 if(a===b)return true;
 if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
 const keys=Object.keys(a);
 return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&inlineValuesEqual(a[k],b[k]));
}
export function inlineEditorProps(col,value,members=[]){
 const type=col.data_type;
 const options=type==='rating'?Array.from({length:cmp02RatingMax(col.config)},(_,i)=>({id:String(i+1),label:(i+1)+' / '+cmp02RatingMax(col.config)})):optionsOf(col,members);
 return {type,name:col.name,required:!!col.required,value:typeof value==='object'?'':String(value??''),checked:value===true,
  start:value?.start||'',end:value?.end||'',options,
  maxLength:{text:col.system_key==='title'?240:1000,email:320,url:2000,phone:16}[type],
  step:type==='number'?'any':type==='percentage'?String(10**(-cmp02PercentageDecimals(col.config))):undefined};
}
export function renderInlineCellEditor({item,key,detail,members=[],draft=null}){
 const col=cellColumn(detail,key);
 if(!col||isItemId(col))return '';
 return '<form class="board-inline-cell-form" data-inline-cell-form="'+esc(item.id)+'" '+
  'data-column-key="'+esc(key)+'" aria-label="Edit '+esc(col.name||key)+'">'+
  inputForColumn(col,draft?inlineDraftValue(col,draft):expectedCellValue(detail,item,key),members)+'</form>';
}
/** CP-BOARD-ROWS-01: the words follow the item column's title, as in Monday
 * ("+ Add board name" when the column is called "Board name"). */
export function renderGroupAddRow({groupId,enabled=false,busy=false,domain=false,label='Item'}={}){
 if(!enabled)return ''; // Do not surface implementation details on protected boards.
 const term=String(label??'').trim()||'Item',lower=term.toLowerCase();
 const hintTerm=term.replace(/\S+/g,word=>word[0].toUpperCase()+word.slice(1));
 return '<form class="board-inline-add-form" data-inline-add-row="'+esc(groupId)+'">'+
  '<label class="sr-only" for="board-add-'+esc(groupId)+'">New '+esc(lower)+'</label>'+
  '<span aria-hidden="true" class="board-inline-add-icon">＋</span>'+
  '<input id="board-add-'+esc(groupId)+'" name="title" maxlength="240" required '+
   'placeholder="+ Add '+esc(lower)+'" aria-label="Add '+esc(lower)+' to this group" aria-describedby="board-add-hint-'+esc(groupId)+'" autocomplete="off" enterkeyhint="done"'+(busy?' disabled':'')+' />'+
  '<button class="board-inline-add-submit" type="submit"'+(busy?' disabled':'')+'>Add '+esc(lower)+'</button>'+
  '<p class="board-inline-add-hint" id="board-add-hint-'+esc(groupId)+'">Press <strong>Shift</strong> + <strong>Enter</strong> to add another '+esc(hintTerm)+'</p></form>';
}
export function groupColumnSummaries({items=[],columns=[],detail}={}){
 const cells={record:items.length+' item'+(items.length===1?'':'s')};
 const active=items.filter(x=>!x.archived_at);
 const statuses=new Map();
 for(const item of active)if(item.status)statuses.set(item.status,(statuses.get(item.status)||0)+1);
 const statusParts=[...statuses].sort((a,b)=>b[1]-a[1]);
 cells.status=statusParts.length?statusParts.slice(0,2).map(([s,n])=>n+' '+s).join(' · '):'—';
 cells.owner=new Set(active.map(x=>x.assignee_id).filter(Boolean)).size+' assigned';
 const dates=active.map(x=>x.due_date).filter(Boolean).sort();
 cells.due=dates.length?'Next '+dates[0]:'—';
 const lookup=new Map(boardValues(detail).map(v=>[v.item_id+':'+v.column_id,v.value]));
 for(const c of columns.filter(c=>c.key?.startsWith('col:'))){
  const id=c.key.slice(4),col=(detail?.columns||[]).find(x=>x.id===id);
  if(!col)continue;
  const vals=active.map(x=>lookup.get(x.id+':'+id)).filter(v=>v!=null);
  if(isItemId(col)){cells[c.key]='';continue;}
  if(col.data_type==='number'||col.data_type==='formula'){
   // Honours the column's configured summary function and number format.
   const rollup=summarizeNumbers(vals.filter(v=>typeof v==='number'),col.config);
   cells[c.key]=rollup?rollup.label+' '+rollup.text:'—';
  }else if(col.data_type==='checkbox')cells[c.key]=vals.filter(v=>v===true).length+' checked';
  else if(col.data_type==='people'){
   // Multi-value cells: count the distinct people, not the filled cells.
   const assigned=new Set(vals.flatMap(v=>peopleList(v)));
   cells[c.key]=assigned.size?assigned.size+' assigned':'—';
  }else if(col.data_type==='dropdown'){
   const filled=vals.filter(v=>dropdownList(v,col.config).length).length;
   cells[c.key]=filled?filled+' filled':'—';
  }else cells[c.key]=vals.length+' filled';
 }
 return cells;
}
/** Revision 147: column summaries as in the reference boards. Built only from
 * the board's own configuration and counts (trusted markup).
 * - Status: a "battery" of label shares. Each segment names its label, count
 *   and share on hover; the column can show All Labels or only What's Done.
 * - Checkbox: checked over the group's items ("6 / 16").
 * - Numbers: the configured function, with its name beneath.
 * - Timeline: the group's overall range.
 * Every other type is left blank, as the reference does.
 * statusModes maps a column key to 'all' or 'done'. */
export const STATUS_SUMMARY_MODES=['all','done'];
const pct=(n,total)=>{const v=Math.round(n*1000/total)/10;return (Number.isInteger(v)?String(v):v.toFixed(1))+'%';};
/** Labels the column treats as done: an explicit flag, else the Done label. */
export function statusDoneLabelIds(labels=[]){
 const flagged=labels.filter(l=>l?.done===true||l?.is_done===true);
 const pick=flagged.length?flagged:labels.filter(l=>String(l?.id)==='done'||/^(done|completed|complete)$/i.test(String(l?.name||l?.label||'')));
 return new Set(pick.map(l=>String(l.id)));
}
export function groupColumnSummaryMarkup({items=[],columns=[],detail,statusModes=null}={}){
 const out={};
 const active=items.filter(x=>!x.archived_at);
 if(!active.length)return out;
 const total=active.length;
 const lookup=new Map(boardValues(detail).map(v=>[v.item_id+':'+v.column_id,v.value]));
 for(const c of columns.filter(c=>c.key?.startsWith('col:'))){
  const id=c.key.slice(4),col=(detail?.columns||[]).find(x=>x.id===id);
  if(!col||isItemId(col))continue;
  if(col.data_type==='status'){
   const labels=Array.isArray(col.config?.labels)?col.config.labels:[];
   const mode=statusModes?.get?.(c.key)==='done'?'done':'all';
   const done=statusDoneLabelIds(labels);
   const counts=new Map();
   for(const item of active){
    const value=String(lookup.get(item.id+':'+id)??'');
    const known=labels.find(l=>String(l?.id)===value&&value!=='mb107_default');
    const bucket=known?String(known.id):'';
    counts.set(bucket,(counts.get(bucket)||0)+1);
   }
   let parts=[...labels.filter(l=>counts.has(String(l?.id))).map(l=>({id:String(l.id),
    name:String(l.name||l.label||l.id),color:statusBarPaint(l.color),count:counts.get(String(l.id))})),
    ...(counts.has('')?[{id:'',name:'Empty',color:'#c4c4c4',count:counts.get('')}]:[])];
   if(mode==='done'){
    const shown=parts.filter(p=>done.has(p.id));
    const rest=total-shown.reduce((n,p)=>n+p.count,0);
    parts=[...shown,...(rest>0?[{id:'',name:'',color:'',count:rest,gap:true}]:[])];
   }
   let used=0;
   const summary=parts.filter(p=>!p.gap).map(p=>p.name+' '+p.count+'/'+total).join(', ')||'Nothing done yet';
   out[c.key]='<button type="button" class="mb147-battery" data-action="board-summary-status" data-column-key="'+esc(c.key)+
    '" data-mb147-mode="'+mode+'" aria-haspopup="dialog" aria-label="'+esc((mode==='done'?"What's Done: ":'All labels: ')+summary+'. Change summary')+'">'+
    parts.map((p,i)=>{
     const share=i===parts.length-1?100-used:Math.round(p.count*100/total);
     used+=share;
     const size=Math.max(0,Math.min(100,share));
     return p.gap?'<span class="mb144-status-seg mb147-gap" data-mb144-share="'+size+'" aria-hidden="true"></span>':
      '<span class="mb144-status-seg" data-mb140-paint="'+esc(p.color)+'" data-mb144-share="'+size+
      '" data-aps-board-tip="'+esc(p.name+' '+p.count+'/'+total+'  '+pct(p.count,total))+'" aria-hidden="true"></span>';
    }).join('')+'</button>';
  }else if(col.data_type==='checkbox'){
   const checked=active.filter(x=>lookup.get(x.id+':'+id)===true).length;
   out[c.key]='<span class="mb147-count" aria-label="'+checked+' of '+total+' checked">'+checked+' / '+total+'</span>';
  }else if(col.data_type==='timeline'&&col.system_key==null){
   out[c.key]=timelineSummaryMarkup(active.map(x=>lookup.get(x.id+':'+id)));
  }else if(col.data_type==='number'||col.data_type==='formula'){
   const vals=active.map(x=>lookup.get(x.id+':'+id)).filter(v=>typeof v==='number');
   const rollup=summarizeNumbers(vals,col.config);
   out[c.key]=rollup?'<span class="mb144-number-summary"><strong>'+esc(rollup.text)+'</strong><small>'+
    esc(rollup.label.toLocaleLowerCase())+'</small></span>':'';
  }
 }
 return out;
}
const STATUS_BAR_COLORS=new Set(['#00c875','#fdab3d','#e2445c','#c4c4c4','#037f4c','#9cd326','#cab641','#ffcb00',
 '#ff642e','#ffadad','#ff7575','#bb3354','#e50073','#ff5ac4','#ff99e7','#a25ddc','#784bd1','#7e3b8a','#401694',
 '#5559df','#225091','#579bfc','#4ecdc4','#66ccff','#75b7cb','#a1b1c3','#808080','#333333','#805344','#e484b7',
 '#c1a88a','#9de1ed','#d49b8e','#2166c5','#195b62','#bda8f5','#a9bce7','#a6a1bf','#594343']);
function statusBarPaint(color){
 const hex=String(color||'').toLowerCase();
 return STATUS_BAR_COLORS.has(hex)?hex:STATUS_COLOR_ALIASES[hex]||'#c4c4c4';
}
