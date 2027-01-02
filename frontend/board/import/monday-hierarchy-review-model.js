/** A separate, read-only preview decision model for hierarchy-aware imports.
 * The existing flat import remains untouched. Never dispatch a write from here.
 */
import {classifyMondayHierarchy} from './monday-export-hierarchy.js';

const text=value=>String(value??'');
const nonempty=value=>text(value).trim()!=='';
const reasonOf=value=>text(value).trim();
const validReason=value=>!!value&&value.length<=500;
const fail=message=>{throw Error(message);};
const isStructural=(row,index)=>index===row.titleColumn||index===0||index===1||
 text(row.columns[index]).trim().toLowerCase()==='item id (auto generated)';
function sourceCells(row){
 return row.values.flatMap((value,index)=>nonempty(value)?[{index,value}]:[]);
}
export function buildMondayHierarchyReviewModel(raw,{decisions=[]}={}){
 const report=classifyMondayHierarchy(raw);
 if(!Array.isArray(decisions))fail('Invalid hierarchy review decisions.');
 const byRow=new Map(report.unknown.map(row=>[row.row,row]));
 const records=new Map([...report.parents,...report.children].map(row=>[row.sourceId,row]));
 const accepted=new Map(),usedTargets=new Set(),retained=[];
 for(const decision of decisions){
  const source=byRow.get(decision?.row),reason=reasonOf(decision?.reason);
  if(!source||source.code!=='unclassified-nonempty-row'||accepted.has(source.row)||!validReason(reason))
   fail('Choose an unresolved nonstructural source row and explain the decision.');
  if(decision.action==='exclude'){
   if(decision.mappings!==undefined)fail('An exclusion cannot also retain values.');
   accepted.set(source.row,{row:source.row,action:'exclude',reason});
   continue;
  }
  if(decision.action!=='retain')fail('Choose Retain as reviewed value or Explicitly exclude.');
  const cells=sourceCells(source),mappings=decision.mappings;
  if(!Array.isArray(mappings)||mappings.length!==cells.length||!cells.length)
   fail('Every populated source cell must have one explicit destination.');
  const cellByIndex=new Map(cells.map(cell=>[cell.index,cell])),seen=new Set(),normalized=[];
  for(const mapping of mappings){
   const origin=cellByIndex.get(mapping?.sourceColumn),target=records.get(mapping?.targetSourceId),index=mapping?.targetColumn;
   if(!origin||seen.has(origin.index)||!target||!Number.isSafeInteger(index)||index<0||index>=target.cells.length||
    isStructural(target,index)||nonempty(target.cells[index]))
    fail('Select a unique populated source cell and an empty nonstructural destination cell.');
   const key=JSON.stringify([target.sourceId,index]);
   if(usedTargets.has(key))fail('Two reviewed values cannot target the same destination cell.');
   seen.add(origin.index);usedTargets.add(key);
   const entry={sourceRow:source.row,sourceColumn:origin.index,targetSourceId:target.sourceId,
    targetRow:target.row,targetColumn:index,targetColumnName:target.columns[index],value:origin.value};
   normalized.push(entry);retained.push(entry);
  }
  normalized.sort((a,b)=>a.sourceColumn-b.sourceColumn);
  accepted.set(source.row,{row:source.row,action:'retain',reason,mappings:normalized});
 }
 const unresolved=report.issues.filter(issue=>!(issue.code==='unclassified-nonempty-row'&&accepted.has(issue.row)));
 const decisionsReviewed=[...accepted.values()].sort((a,b)=>a.row-b.row);
 // Keep originals intact; immutable projected typed-review inputs are a separate
 // object. Later typed mapping must still validate each retained cell before any
 // signed creation. No inference, filename fetching, auto-parent association.
 const projected=new Map([...records].map(([id,row])=>[id,{...row,cells:[...row.cells]}]));
 for(const mapping of retained)projected.get(mapping.targetSourceId).cells[mapping.targetColumn]=mapping.value;
 const projectRow=row=>{
  const current=projected.get(row.sourceId);
  // A projected parent must expose the same projected children as the child list:
  // do not leave an original child payload hidden under the projected parent.
  return row.children?{...current,children:row.children.map(projectRow)}:current;
 };
 const groups=report.groups.map(group=>({...group,parents:group.parents.map(projectRow)}));
 return {contract:'monday-hierarchy-explicit-review-v1',worksheet:report.worksheet,boardTitle:report.boardTitle,
  counts:report.counts,original:report,groups,
  parents:report.parents.map(projectRow),children:report.children.map(projectRow),
  pendingRows:report.unknown.filter(row=>!accepted.has(row.row)).map(row=>({...row,
   allowedActions:row.code==='unclassified-nonempty-row'?['retain','exclude']:[],
   sourceCells:sourceCells(row)})),
  reviewedDecisions:decisionsReviewed,unresolvedIssues:unresolved,
  // This is only the review-model gate. It is never a signed import-ready flag.
  hierarchyReviewComplete:unresolved.length===0,requiresTypedReview:true};
}
/** UI can populate target-column choices only after reviewer picks a target item.
 * Exclude structural names/IDs and already populated cells from the picker.
 */
export function availableHierarchyReviewTargets(model,sourceId){
 const row=[...model.parents,...model.children].find(item=>item.sourceId===sourceId);
 if(!row)return [];
 return row.columns.flatMap((name,index)=>!isStructural(row,index)&&!nonempty(row.cells[index])?
  [{index,name}]:[]);
}
