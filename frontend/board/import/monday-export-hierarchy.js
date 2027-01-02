/** Read-only classifier for an explicitly selected Monday-style workbook sheet.
 * Does not infer relationships from names, evaluate formulas, fetch file links,
 * or create rows. A blocked review retains all source rows for explicit repair.
 */
const ITEM_ID='item id (auto generated)';
const clean=value=>String(value??'').trim();
const folded=value=>clean(value).toLowerCase();
const filled=values=>Array.from(values||[]).flatMap((value,index)=>clean(value)?[index]:[]);
const exactKeys=values=>{
 const indexes=filled(values),width=indexes.at(-1)+1;
 if(!Number.isSafeInteger(width)||width<3||width>100)return null;
 const names=Array.from({length:width},(_,i)=>clean(values[i]));
 if(names.some(x=>!x||x.length>80)||new Set(names.map(folded)).size!==width)return null;
 return names;
};
function structure(entry,kind){
 const names=exactKeys(entry?.values);
 if(!names)return null;
 const keys=names.map(folded),id=keys.indexOf(ITEM_ID);
 const expected=kind==='parent'?['name','subitems']:['subitems','name'];
 if(id<2||keys[0]!==expected[0]||keys[1]!==expected[1])return null;
 return {names,keys,id};
}
const same=(a,b)=>!!a&&!!b&&a.id===b.id&&a.keys.length===b.keys.length&&a.keys.every((key,i)=>key===b.keys[i]);
const label=entry=>filled(entry?.values).length===1&&clean(entry.values[0])?clean(entry.values[0]):null;
// Accept canonical decimal source IDs without Number conversion (long IDs and
// leading zeros are significant source strings). Reject scientific/rounded IDs.
function sourceId(value){
 if(typeof value==='number')return Number.isSafeInteger(value)&&value>0?String(value):null;
 const raw=String(value??'');
 return /^[0-9]{1,32}$/.test(raw)&&/[1-9]/.test(raw)?raw:null;
}
function snapshot(entry){return {row:entry.number,values:Array.from(entry.values||[],v=>v??'')};}
function validTitle(text,max){return !!text&&text.length<=max&&!/[\u0000-\u001f\u007f]/.test(text);}
function summaryMatches(summary,children){
 // Monday export summary ordering may differ from worksheet child ordering.
 // Exact unordered names are paired by the explicit subitem table, not parsed
 // as child IDs. Prefix/duplicate ambiguity is a review blocker, never guessed.
 if(!summary||!children.length)return !summary&&!children.length;
 const names=children.map(x=>x.title);
 if(new Set(names).size!==names.length)return false;
 const locations=names.map(name=>({name,index:summary.indexOf(name)}));
 if(locations.some(x=>x.index<0)||new Set(locations.map(x=>x.index)).size!==locations.length)return false;
 const ordered=locations.sort((a,b)=>a.index-b.index);
 return ordered.map(x=>x.name).join(', ')===summary;
}
/** Strict detection avoids treating a normal spreadsheet with a title and
 * arbitrary Name column as a hierarchical export. Call only for selected sheet. */
export function detectMondayHierarchy(raw){
 const entries=raw?.entries;
 if(!Array.isArray(entries)||entries.length<3)return null;
 const header=structure(entries[2],'parent');
 if(!header||!label(entries[0])||!label(entries[1]))return null;
 if(entries[1].number!==entries[0].number+1||entries[2].number!==entries[1].number+1)return null;
 return {worksheet:String(raw.worksheet||raw.name||''),headerRow:entries[2].number};
}
/** Routing hint only. A Name/Subitems header followed by a child-shaped row
 * or reversed subitem header is not a safe flat worksheet. Missing export
 * metadata does not authorize guessing a group or parent. */
export function inspectMondayHierarchy(raw){
 const recognized=detectMondayHierarchy(raw),entries=raw?.entries;
 if(!Array.isArray(entries))return null;
 const index=entries.findIndex(entry=>folded(entry?.values?.[0])==='name'&&folded(entry?.values?.[1])==='subitems');
 if(index<0)return null;
 const nativeIdHeader=entries[index].values.some(value=>folded(value)===ITEM_ID);
 const subitemRows=[],reversedRows=[],childRows=[];
 let reversed=false;
 for(let i=index+1;i<entries.length;i++){
  const entry=entries[i],values=entry?.values;
  if(folded(values?.[0])==='subitems'&&folded(values?.[1])==='name'){
   reversed=true;reversedRows.push(entry.number);continue;
  }
  if(!clean(values?.[0])&&clean(values?.[1])&&(nativeIdHeader||reversed))childRows.push(entry.number);
  if(clean(values?.[0]))reversed=false;
 }
 // An ordinary Name/Subitems column alone is not evidence of an export.
 // Require native ID metadata or the explicit reversed header followed by a
 // child-shaped row before blocking flat mode on an incomplete worksheet.
 if(nativeIdHeader||reversedRows.length&&childRows.length)subitemRows.push(...new Set([...reversedRows,...childRows].sort((a,b)=>a-b)));
 return recognized||subitemRows.length?{recognized:!!recognized,headerRow:entries[index].number,subitemRows}:null;
}
export function classifyMondayHierarchy(raw){
 const detected=detectMondayHierarchy(raw);
 if(!detected)throw Error('The selected sheet does not contain the recognized Monday export hierarchy headers.');
 const entries=raw.entries;
 if(entries.length>20070||entries.some((entry,i)=>!Number.isSafeInteger(entry.number)||entry.number<1||
  i>0&&entry.number<=entries[i-1].number||!Array.isArray(entry.values)||entry.values.length>256))
  throw Error('Invalid or unordered source worksheet rows.');
 const first=structure(entries[2],'parent'),groups=[],parents=[],children=[],metadata=[],separators=[],unknown=[],issues=[];
 const ids=new Set(),numericIds=new Set(),groupTitles=new Set(),rowClass=new Map();
 let currentGroup=null,currentParent=null,activeChildHeader=null,knownChildHeader=null;
 const issue=(row,code)=>issues.push({row,code});
 const put=(entry,kind)=>{if(rowClass.has(entry.number))throw Error('Source row classified twice.');rowClass.set(entry.number,kind);};
 const note=(entry,kind)=>{put(entry,kind);metadata.push({...snapshot(entry),kind});};
 const unresolved=(entry,code)=>{put(entry,'unknown');unknown.push({...snapshot(entry),code});issue(entry.number,code);};
 const finishParent=()=>{
  if(currentParent){
   if(!summaryMatches(currentParent.subitemSummary,currentParent.children))issue(currentParent.row,'subitem-summary-unreconciled');
   if(activeChildHeader&&!currentParent.children.length)issue(activeChildHeader.row,'empty-subitem-section');
  }
  currentParent=null;activeChildHeader=null;
 };
 const startGroup=(entry,header)=>{
  finishParent();const title=label(entry),key=folded(title);
  if(!validTitle(title,120)||groupTitles.has(key))issue(entry.number,'ambiguous-group-title');
  groupTitles.add(key);
  currentGroup={row:entry.number,title,headerRow:header.number,parents:[]};groups.push(currentGroup);
  note(entry,'group');note(header,'main-header');
 };
 const checkedId=(entry,shape)=>{
  const id=sourceId(entry.values[shape.id]);
  if(!id)return {code:'missing-or-invalid-source-id'};
  if(ids.has(id)||numericIds.has(id.replace(/^0+/,'')))return {code:'duplicate-source-id'};
  return {id};
 };
 const register=(entry,shape,kind,title,index,parentId=null)=>{
  const id=checkedId(entry,shape);
  if(id.code){unresolved(entry,id.code);return null;}
  if(!validTitle(title,240)){unresolved(entry,'invalid-item-name');return null;}
  if(entry.values.slice(shape.names.length).some(x=>clean(x))){unresolved(entry,'outside-active-header');return null;}
  ids.add(id.id);numericIds.add(id.id.replace(/^0+/,''));put(entry,kind);
  return {...snapshot(entry),sourceId:id.id,title,groupRow:currentGroup.row,parentSourceId:parentId,
   titleColumn:index,headerRow:kind==='parent'?currentGroup.headerRow:activeChildHeader.row,
   columns:[...shape.names],cells:Array.from({length:shape.names.length},(_,i)=>entry.values[i]??'')};
 };
 note(entries[0],'board-title');startGroup(entries[1],entries[2]);
 for(let i=3;i<entries.length;i++){
  const entry=entries[i],next=entries[i+1],values=entry.values;
  if(!filled(values).length){note(entry,'separator');continue;}
  const main=structure(entry,'parent'),child=structure(entry,'child');
  if(label(entry)&&next&&next.number===entry.number+1&&same(structure(next,'parent'),first)){
   const prev=entries[i-1];
   // Later groups must have a structural separator, as emitted by this format.
   // An adjacent one-cell title without a separator could be an item missing ID.
   if(prev&&entry.number>prev.number+1||prev&&!filled(prev.values).length){startGroup(entry,next);i++;continue;}
   finishParent();unresolved(entry,'ambiguous-group-title-without-separator');continue;
  }
  if(main){finishParent();unresolved(entry,same(main,first)?'main-header-without-group':'changed-main-header');continue;}
  if(child){
   if(!currentParent||!currentParent.subitemSummary||activeChildHeader||entry.number!==currentParent.row+1||
      knownChildHeader&&!same(child,knownChildHeader)){
    finishParent();unresolved(entry,'ambiguous-subitem-header');continue;
   }
   knownChildHeader=child;activeChildHeader={...child,row:entry.number};
   note(entry,'subitem-header');continue;
  }
  if(clean(values[0])){
   finishParent();
   const row=register(entry,first,'parent',clean(values[0]),0);
   if(row){row.subitemSummary=clean(values[1]);row.children=[];currentParent=row;parents.push(row);currentGroup.parents.push(row);}
   continue;
  }
  if(activeChildHeader&&currentParent&&clean(values[1])){
   const expected=activeChildHeader.row+currentParent.children.length+1;
   if(entry.number!==expected){unresolved(entry,'noncontiguous-subitem-row');finishParent();continue;}
   const row=register(entry,activeChildHeader,'subitem',clean(values[1]),1,currentParent.sourceId);
   if(row){currentParent.children.push(row);children.push(row);}
   else finishParent();
   continue;
  }
  finishParent();unresolved(entry,'unclassified-nonempty-row');
 }
 finishParent();
 for(const parent of parents)if(groupTitles.has(folded(parent.title)))issue(parent.row,'group-item-title-collision');
 for(const group of groups)if(!group.parents.length)issue(group.row,'empty-group');
 for(let i=1;i<entries.length;i++){
  const start=entries[i-1].number+1,end=entries[i].number-1;
  if(start<=end)separators.push({from:start,to:end,kind:'absent-blank-row-span'});
 }
 for(const warning of raw.formulaWarnings||[]){
  const kind=rowClass.get(warning.row);
  if(kind!=='parent'&&kind!=='subitem')issue(warning.row,'structural-formula-without-cache');
  else{
   const row=kind==='parent'?parents.find(x=>x.row===warning.row):children.find(x=>x.row===warning.row);
   const col=String(warning.cell||'').match(/^[A-Z]+/i)?.[0]?.toUpperCase();
   let n=0;for(const c of col||'')n=n*26+c.charCodeAt(0)-64;
   if(n-1===row.titleColumn||folded(row.columns[n-1])===ITEM_ID||kind==='parent'&&n===2)
    issue(warning.row,'structural-formula-without-cache');
  }
 }
 if(parents.length+children.length>8000)issue(entries[2].number,'new-board-row-limit');
 if(rowClass.size!==entries.length)throw Error('Unclassified source rows remain.');
 return {contract:'monday-export-hierarchy-review-v1',worksheet:detected.worksheet,
  boardTitle:label(entries[0]),headerRow:detected.headerRow,parentHeaders:[...first.names],
  subitemHeaders:knownChildHeader?[...knownChildHeader.names]:null,
  groups,parents,children,metadata,unknown,separators,issues,
  formulaWarnings:[...(raw.formulaWarnings||[])],
  counts:{sourceRows:entries.length,groups:groups.length,parents:parents.length,subitems:children.length,
   uniqueSourceIds:ids.size,metadata:metadata.length,unknown:unknown.length},
  canProceed:issues.length===0};
}

/** Review only: explicit user exclusion of an otherwise unclassified row.
 * Structural/conflict errors require repaired source; they are never waived.
 * A successful review is not authority to run an import or skip typed mapping.
 */
export function reviewMondayHierarchy(raw,{excludeUnknownRows=[]}={}){
 const report=classifyMondayHierarchy(raw);
 if(!Array.isArray(excludeUnknownRows))throw Error('Invalid exclusion review.');
 const acknowledged=new Map();
 for(const entry of excludeUnknownRows){
  const reason=clean(entry?.reason);
  const unknown=report.unknown.find(x=>x.row===entry?.row&&x.code==='unclassified-nonempty-row');
  if(!unknown||!reason||reason.length>500||acknowledged.has(entry.row))
   throw Error('Each exclusion must identify an unresolved source row and explicit reason.');
  acknowledged.set(entry.row,{row:entry.row,reason});
 }
 const unresolved=report.issues.filter(x=>!(x.code==='unclassified-nonempty-row'&&acknowledged.has(x.row)));
 return {...report,explicitExclusions:[...acknowledged.values()].sort((a,b)=>a.row-b.row),
  unresolvedIssues:unresolved,canProceed:unresolved.length===0};
}
