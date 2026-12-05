// A narrow import format identifies existing registered personnel by exact ID.
export function parsePersonnelImport(text){
 if(typeof text!=='string'||text.length>65536)throw Error('Choose a CSV file no larger than 64 KiB.');
 const lines=text.replace(/^\uFEFF/,'').split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
 if(lines.shift()!=='person_id')throw Error('CSV must have one column headed person_id.');
 if(!lines.length||lines.length>50)throw Error('Provide 1–50 registered personnel IDs per file.');
 return lines.map(line=>{
  const id=line.startsWith('"')&&line.endsWith('"')?line.slice(1,-1):line;
  if(!/^[A-Za-z0-9_-]{1,128}$/.test(id))throw Error('Each row must contain one canonical personnel ID.');
  return id;
 });
}
function entry(personId,directory,employees){
 const person=directory.personnel.find(row=>row.personId===personId);
 if(!person)return {personId,status:'Unknown personnel ID'};
 const base={personId,name:person.name};
 if(person.linkedEmployeeId)return {...base,status:'Already enrolled'};
 if(person.conflictingEmailEmployeeId||(person.conflictingEmployeeId&&person.conflictingEmployeeId!==person.matchingUnlinkedEmployeeId))
  return {...base,status:'Identity conflict'};
 const existing=employees.find(row=>row.id===person.matchingUnlinkedEmployeeId);
 if(person.matchingUnlinkedEmployeeId&&!existing)return {...base,status:'Employee link unavailable'};
 if(existing&&!existing.active)return {...base,status:'Reactivate existing employee first'};
 return {...base,status:'Eligible',targetId:existing?.id??null,targetRevision:existing?.revision??null};
}
export function planPersonnelImport(text,directory,employees){
 const ids=parsePersonnelImport(text),seen=new Set();
 return ids.map(personId=>{
  if(seen.has(personId))return {personId,status:'Duplicate file row'};
  seen.add(personId);return entry(personId,directory,employees);
 });
}
/** Each write uses the existing revision-aware enrollment RPC, then a fresh
 * directory read confirms the exact canonical link before advancing.
 * A batch is NOT atomic; stop on the first uncertain result, never retry it.
 */
export async function executePersonnelImport(repository,plan,{isCurrent=()=>true}={}){
 const selected=plan.filter(row=>row.status==='Eligible');
 if(!selected.length||selected.length>50||new Set(selected.map(row=>row.personId)).size!==selected.length)throw Error('Preview eligible personnel before enrolling.');
 const receipts=[];
 for(const candidate of selected){
  let status='Not attempted',employeeId=null,attempted=false;
  try{
   if(!isCurrent())throw Error('View changed.');
   const snapshot=await repository.load();
   if(snapshot.scope!=='management'||!isCurrent())throw Error('Management view changed.');
   const directory=await repository.loadPersonnel();
   const current=entry(candidate.personId,directory,snapshot.employees);
   if(current.status!=='Eligible'||current.targetId!==candidate.targetId||current.targetRevision!==candidate.targetRevision||!isCurrent())throw Error('Personnel changed; preview again.');
   attempted=true;
   const saved=await repository.linkPersonnel(candidate.personId);
   employeeId=saved.id;
   if(!isCurrent())throw Error('View changed after request.');
   const fresh=await repository.load();
   const confirmed=await repository.loadPersonnel();
   if(!isCurrent()||fresh.scope!=='management'||!fresh.employees.some(row=>row.id===saved.id&&row.active&&row.revision===saved.revision)||
      !confirmed.personnel.some(row=>row.personId===candidate.personId&&row.linkedEmployeeId===saved.id))throw Error('Enrollment readback differs.');
   status='Confirmed';
  }catch{
   status=attempted?'Unconfirmed — reconcile before retry':'Stopped — preview again';
  }
  receipts.push({personId:candidate.personId,name:candidate.name,status,employeeId});
  if(status!=='Confirmed')break;
 }
 for(const candidate of selected.slice(receipts.length))receipts.push({personId:candidate.personId,name:candidate.name,status:'Not attempted',employeeId:null});
 return {receipts,confirmed:receipts.filter(row=>row.status==='Confirmed').length,eligible:selected.length,skipped:plan.length-selected.length};
}
