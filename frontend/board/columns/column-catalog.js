/** CMP-01: only operational, server-backed ordinary-board column types.
 * Inventory is intentionally narrower than monday.com; no AI, Marketplace,
 * or proprietary monday columns. Files (Revision
 * 147) stores private uploads in the board's work-board-files folder.
 */
import {CMP02_SCHEMA_ACTIVATED} from '../inline/typed-cmp02.js';
/** Staged contracts are not selectable until database activation is accepted. */
export const CMP02_STAGED_CATALOG=Object.freeze([
 {type:'phone',label:'Phone',group:'Super useful',
  description:'International E.164 phone number.',icon:'☎',keywords:'mobile contact calling'},
 {type:'rating',label:'Rating',group:'Super useful',
  description:'Whole-number rating on a configurable 3–10 point scale.',icon:'★',keywords:'stars score max'},
 {type:'percentage',label:'Percentage',group:'Super useful',
  description:'Percentage points 0–100 with 0–4 decimal places.',icon:'%',keywords:'percent progress rate'}
]);
export const BOARD_STANDARD_COLUMN_CATALOG=Object.freeze([

 {type:'text',label:'Text',group:'Essentials',description:'Single-line text up to 1,000 characters.',icon:'T',keywords:'name label'},
 {type:'long_text',label:'Long Text',group:'Essentials',description:'Multiline notes up to 5,000 characters.',icon:'≡',keywords:'notes description'},
 {type:'number',label:'Numbers',group:'Essentials',description:'Validated numbers with unit, decimals and a column summary.',icon:'123',keywords:'numeric amount currency unit'},
 {type:'status',label:'Status',group:'Essentials',description:'Configured labels with stable IDs and status colors.',icon:'●',keywords:'priority phase state'},
 {type:'dropdown',label:'Dropdown',group:'Essentials',description:'One or more choices from configurable, colour-coded options.',icon:'▾',keywords:'category select tags multi'},
 {type:'date',label:'Date',group:'Essentials',description:'Calendar date, optionally with time, free of timezone drift.',icon:'▦',keywords:'day calendar deadline'},
 {type:'people',label:'People',group:'Essentials',description:'Authorized board-member assignments, up to the column limit.',icon:'♙',keywords:'member assignee owner multi'},
 {type:'checkbox',label:'Checkbox',group:'Essentials',description:'Boolean yes/no tracking.',icon:'☑',keywords:'true false'},
 {type:'timeline',label:'Timeline',group:'Super useful',description:'Start and end dates with validity checking.',icon:'⟷',keywords:'range dates'},
 {type:'email',label:'Email',group:'Super useful',description:'Validated email address.',icon:'@',keywords:'contact'},
 {type:'url',label:'Link',group:'Super useful',description:'Validated HTTP(S) URL.',icon:'↗',keywords:'website url'},
 {type:'files',label:'Files',group:'Super useful',description:'Private files and documents for each item, up to 20 MB each.',icon:'F',keywords:'file upload attachment document pdf image'},
 {type:'doc',label:'Doc',group:'Super useful',description:'A document in each row, with headings, lists, tables and images.',icon:'D',keywords:'document page notes write'},
 {type:'connect',label:'Connect boards',group:'Super useful',description:'Link rows to rows of other boards, shown on both.',icon:'⇄',keywords:'link relation mirror board'},
 {type:'formula',label:'Formula',group:'Super useful',description:'Works out a value from the other columns of the row.',icon:'Σ',keywords:'calculate function math sum if'},
 ...(CMP02_SCHEMA_ACTIVATED?CMP02_STAGED_CATALOG:[])
]);
export const BOARD_STANDARD_COLUMN_GROUPS=Object.freeze(['Essentials','Super useful']);
export const SUPPORTED_COLUMN_TYPE_IDS=Object.freeze(BOARD_STANDARD_COLUMN_CATALOG.map(x=>x.type));
export const BOARD_COLUMN_PRESETS=Object.freeze([
 {type:'priority_preset',label:'Priority (Status preset)',group:'Presets',
  description:'A real Status column with Critical, High, Medium and Low options.',
  icon:'!',keywords:'priority urgency severity labels',backendType:'status'}
]);
export const COLUMN_CENTER_GROUPS=Object.freeze([...BOARD_STANDARD_COLUMN_GROUPS,'Presets']);
const COLUMN_CENTER_ENTRIES=Object.freeze([...BOARD_STANDARD_COLUMN_CATALOG,...BOARD_COLUMN_PRESETS]);
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({
 '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function findStandardColumnType(type){
 return BOARD_STANDARD_COLUMN_CATALOG.find(x=>x.type===type)||null;
}
export function searchStandardColumns(query=''){
 const words=String(query||'').trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
 return BOARD_STANDARD_COLUMN_CATALOG.filter(x=>
  words.every(w=>[x.label,x.description,x.type,x.keywords,x.group]
   .join(' ').toLocaleLowerCase().includes(w)));
}
/** Converts a visual preset into an existing authoritative schema type. */
export function resolveColumnTypeSelection(type,options=''){
 if(type==='priority_preset')
  return {type:'status',options:'Critical\nHigh\nMedium\nLow',preset:'priority'};
 if(!SUPPORTED_COLUMN_TYPE_IDS.includes(type))
  throw new Error('Unsupported column type or preset.');
 return {type,options:String(options??''),preset:null};
}
export function renderColumnTypeOptions(entries=COLUMN_CENTER_ENTRIES){
 const options=[];
 for(const group of COLUMN_CENTER_GROUPS){
  const subset=entries.filter(x=>x.group===group);
  if(!subset.length)continue;
  options.push('<optgroup label="'+escape(group)+'">'+subset.map(x=>
   '<option value="'+escape(x.type)+'">'+escape(x.label)+' — '+
   escape(x.description)+'</option>').join('')+'</optgroup>');
 }
 return options.join('');
}
export function renderColumnCenterCards(){
 return '<div class="board-column-center-cards" role="group" aria-label="Available operational columns and presets">'+
  COLUMN_CENTER_GROUPS.map(group=>{
   const items=COLUMN_CENTER_ENTRIES.filter(x=>x.group===group);
   return '<section class="board-column-center-category" data-column-group>'+
    '<h5>'+escape(group)+'</h5><div class="board-column-center-grid">'+
    items.map(x=>'<button type="button" data-column-type="'+escape(x.type)+'" '+
      'data-column-search-words="'+escape([x.label,x.description,x.keywords].join(' ').toLowerCase())+
      '" aria-pressed="'+(x.type==='text'?'true':'false')+'" class="board-column-center-choice">'+
      '<span class="board-column-icon" aria-hidden="true">'+escape(x.icon)+'</span>'+
      '<span class="board-column-choice-info"><strong>'+escape(x.label)+'</strong>'+
      '<small>'+escape(x.description)+'</small></span></button>').join('')+
    '</div></section>';
  }).join('')+'</div>';
}
