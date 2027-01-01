/** Monday-style collapsed group summaries.
 * Pure, authorized presentation over records already returned by signed board reads.
 * Never infer whole-group totals or field aggregates from an incomplete page.
 */
import {normalizeLayout} from './presentation.js';
import {isItemId} from '../columns/item-id.js';
import {summarizeNumbers,peopleList,personInitials,personColor,
 dropdownChips} from '../columns/essential-formats.js';
import {boardValues} from '../columns/derived-values.js';
const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({
 '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'
}[c]));
const numeric=v=>typeof v==='number'&&Number.isFinite(v)?v:null;
const COLOR={
 done:'#42B77A',completed:'#42B77A',blocked:'#F07C80',
 stuck:'#F07C80',hold:'#E9C343',in_progress:'#E3BC43',
 working:'#E3BC43',planned:'#8A95AD',new:'#8A95AD'
};
const statusColor=value=>{
 const key=String(value||'').trim().toLowerCase().replace(/[\s-]+/g,'_');
 return COLOR[key]||'#8B95AC';
};
function getValue(detail,item,key,lookup){
 if(key==='record'||key==='actions')return null;
 if(key==='status')return item.status??null;
 if(key==='owner')return item.assignee_id??null;
 if(key==='due')return item.due_date??null;
 if(key.startsWith('col:'))return lookup.get(item.id+':'+key.slice(4))??null;
 return null;
}
function columnType(detail,key){
 if(key==='status')return 'status';
 if(key==='owner')return 'people';
 if(key==='due')return 'date';
 if(!key.startsWith('col:'))return null;
 return (detail?.columns||[]).find(c=>c.id===key.slice(4))?.data_type||null;
}
function statusBar(values){
 const entries=[...new Map(values.map(v=>[String(v??'—'),0])).keys()]
  .map(value=>({value,count:values.filter(v=>String(v??'—')===value).length}))
  .filter(row=>row.count>0);
 if(!entries.length)return '<span class="board-rollup-empty" aria-label="No status values"></span>';
 const total=values.length;
 let left=0;
 const svg=entries.map(({value,count},index)=>{
  const last=index===entries.length-1;
  const width=last?100-left:Math.round(count/total*1000)/10;
  const result='<rect x="'+left+'" y="0" width="'+width+'" height="8" fill="'+statusColor(value)+'"></rect>';
  left+=width;
  return result;
 }).join('');
 const label=entries.map(({value,count})=>value+': '+count).join(', ');
 return '<span class="board-rollup-status" title="'+escape(label)+'">'+
  '<svg viewBox="0 0 100 8" preserveAspectRatio="none" role="img" aria-label="'+escape(label)+'">'+svg+'</svg></span>';
}
/** People cells hold an array since the Essentials revision, so the stack is
 * built from every assignee across the group, not one id per cell. */
function avatarStack(values,detail){
 const ids=[...new Set(values.flatMap(value=>peopleList(value)))];
 if(!ids.length)return '';
 const shown=ids.slice(0,3).map(id=>{
  const person=(detail?.members||[]).find(m=>String(m.user_id||m.id)===id);
  const name=String(person?.display_name||person?.email||'Assigned user');
  return '<span class="board-rollup-avatar" data-mb140-paint="'+escape(personColor(id))+
   '" title="'+escape(name)+'" aria-label="'+escape(name)+'">'+
   escape(personInitials({name:person?.display_name||'',email:person?.email||''}))+'</span>';
 }).join('');
 return '<span class="board-rollup-people">'+shown+
  (ids.length>3?'<span class="board-rollup-more">+'+(ids.length-3)+'</span>':'')+'</span>';
}
/** Dropdown distribution, coloured by each option's configured colour. */
function dropdownBar(values,config){
 const counts=new Map();
 for(const value of values)
  for(const chip of dropdownChips(value,config))
   counts.set(chip.id,{label:chip.label,color:chip.color,
    count:(counts.get(chip.id)?.count||0)+1});
 const entries=[...counts.values()];
 if(!entries.length)return '';
 const total=entries.reduce((sum,entry)=>sum+entry.count,0);
 let left=0;
 const bars=entries.map((entry,index)=>{
  const width=index===entries.length-1?100-left:Math.round(entry.count/total*1000)/10;
  const rect='<rect x="'+left+'" y="0" width="'+width+'" height="8" fill="'+entry.color+'"></rect>';
  left+=width;
  return rect;
 }).join('');
 const label=entries.map(entry=>entry.label+': '+entry.count).join(', ');
 return '<span class="board-rollup-status" title="'+escape(label)+'">'+
  '<svg viewBox="0 0 100 8" preserveAspectRatio="none" role="img" aria-label="'+
  escape(label)+'">'+bars+'</svg></span>';
}
export function boardGroupRollupCells({detail,items,columns,layout,complete=false}={}){
 const colLookup=new Map(columns.map(c=>[c.key,c]));
 const pref=normalizeLayout(layout||{},[],columns.map(c=>c.key));
 const keys=pref.columns.filter(k=>!pref.hidden.includes(k));
 const values=new Map(boardValues(detail).map(v=>[v.item_id+':'+v.column_id,v.value]));
 const summary={};
 for(const key of keys){
  summary[key]='';
  if(key==='record'||key==='actions'||!complete)continue;
  const type=columnType(detail,key);
  if(!['status','rating','timeline','number','formula','people','dropdown'].includes(type)||isItemId((detail?.columns||[]).find(c=>'col:'+c.id===key)))continue;
  const definition=(detail?.columns||[]).find(c=>'col:'+c.id===key);
  const entries=items.map(i=>getValue(detail,i,key,values)).filter(v=>v!==null&&v!==undefined&&v!=='');
  if(type==='status'){summary[key]=statusBar(entries);continue;}
  if(type==='people'){summary[key]=avatarStack(entries,detail);continue;}
  if(type==='dropdown'){summary[key]=dropdownBar(entries,definition?.config);continue;}
  if(type==='number'||type==='formula'){
   // The column's own summary function and number format decide this cell;
   // "None" deliberately leaves the rollup blank.
   const rollup=summarizeNumbers(entries.filter(v=>typeof v==='number'),definition?.config);
   summary[key]=rollup?'<strong class="board-rollup-number" title="'+escape(rollup.label)+'">'+
    '<span class="board-rollup-function">'+escape(rollup.label)+'</span>'+
    escape(rollup.text)+'</strong>':'';
   continue;
  }
  if(type==='rating'){
   const nums=entries.map(numeric).filter(v=>v!==null);
   const def=(detail?.columns||[]).find(x=>'col:'+x.id===key);
   const max=Number(def?.config?.max||def?.config?.max_rating||5);
   const bounded=Number.isSafeInteger(max)&&max>=3&&max<=10?max:5;
   summary[key]='<span class="board-rollup-rating">'+
    escape(nums.length?(nums.reduce((a,b)=>a+b,0)/nums.length).toFixed(1):'0')+
    ' / '+bounded+'</span>';
   continue;
  }
  if(type==='timeline'){
   const ranges=entries.filter(v=>v&&typeof v==='object'&&v.start&&v.end);
   if(ranges.length){
    const starts=ranges.map(v=>v.start).sort(),ends=ranges.map(v=>v.end).sort();
    summary[key]='<span class="board-rollup-range">'+escape(starts[0])+' – '+escape(ends.at(-1))+'</span>';
   }
  }
 }
 return {keys,widths:pref.widths,summary,total:keys.reduce((n,k)=>n+pref.widths[k],0)};
}
export function renderBoardCollapsedRollup({detail,items,columns,layout,complete=false,groupId='',groupTitle='',
 itemCount=0,countLabel=null,showColumnLabels=false}={}){
 const {keys,widths,summary,total}=boardGroupRollupCells({detail,items,columns,layout,complete});
 const titles=new Map(columns.map(column=>[column.key,column.title]));
 const formatCell=key=>{
  if(!complete)return '<span class="board-rollup-loading" title="Load remaining items for a complete summary"></span>';
  const label=showColumnLabels&&summary[key]?titles.get(key):'';
  return (label?'<div class="board-rollup-column-label"><small>'+escape(label)+'</small></div>':'')+summary[key];
 };
 return '<div class="board-collapsed-rollup-scroll board-group-summary-trigger" role="button" tabindex="0" data-action="board-group-toggle" data-id="'+escape(groupId)+'" aria-label="Expand '+escape(groupTitle)+' group"'+(showColumnLabels?' data-aps-board-tip="Expand group" data-aps-board-tip-side="top"':'')+' data-rollup-group="'+escape(groupId)+'">'+
  '<table class="board-collapsed-rollup-table" data-group-id="'+escape(groupId)+'" width="'+total+'">'+
  '<colgroup>'+keys.map(k=>'<col data-column-key="'+escape(k)+'" width="'+widths[k]+'">').join('')+'</colgroup>'+
  '<tbody><tr>'+keys.map(k=>'<td data-rollup-column="'+escape(k)+'"'+
    (k==='record'?' class="board-frozen-column"':'')+'>'+
    (k==='record'?'<span class="board-collapsed-group-name"><strong>'+escape(groupTitle)+'</strong><small>'+escape(countLabel??(itemCount===0?'No Tasks':itemCount.toLocaleString('en-US')+' Tasks'))+'</small></span>':formatCell(k))+
    '</td>').join('')+'</tr></tbody></table></div>';
}
