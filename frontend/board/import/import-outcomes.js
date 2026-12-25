// Outcome CSV contains source row numbers and verified statuses, never cell data.
const statuses={create:'created',update:'updated',skip:'skipped'};
const safeCell=value=>{
 let text=String(value??'');
 if(/^\s*[=+@-]/.test(text))text="'"+text;
 return '"'+text.replaceAll('"','""')+'"';
};
export function buildImportOutcomeRows({verified=[],rejected=[],excluded=[],expectedRows=[]}={}){
 const rows=new Map();
 const add=(row,status,reason='')=>{
  if(!Number.isSafeInteger(row)||row<1||rows.has(row))
   throw new Error('Source row outcomes cannot be uniquely reconciled.');
  rows.set(row,{row,status,reason});
 };
 for(const item of verified){
  if(!Object.hasOwn(statuses,item.outcome))throw new Error('Unknown verified row outcome.');
  add(item.row,item.unchanged&&item.outcome==='skip'?'unchanged':statuses[item.outcome]);
 }
 for(const item of rejected)add(item.row,'validation_error',item.reason);
 for(const row of excluded)add(row,'excluded','Excluded worksheet row');
 for(const row of expectedRows)if(!rows.has(row))add(row,'unverified','Check the destination before retrying.');
 return [...rows.values()].sort((a,b)=>a.row-b.row);
}
export function importOutcomeCsv(rows){
 return '\uFEFF'+[['Source row','Status','Reason'],...rows.map(row=>[row.row,row.status,row.reason])]
  .map(cells=>cells.map(safeCell).join(',')).join('\r\n');
}
