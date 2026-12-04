// A candidate is a review hint, never evidence that two people are identical.
const normalized=value=>String(value??'').normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
export function duplicateCandidates(employees){
 const groups=[];
 for(const [field,label] of [['employee_code','Directory identifier'],['email','Email'],['name','Name']]){
  const map=new Map();
  for(const row of employees){
   const value=normalized(row[field]);if(!value)continue;
   const records=map.get(value)||[];records.push(row);map.set(value,records);
  }
  for(const [key,rows] of map)if(new Set(rows.map(row=>row.id)).size>1)groups.push({field,label,key,rows:[...rows].sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id))});
 }
 return groups;
}
