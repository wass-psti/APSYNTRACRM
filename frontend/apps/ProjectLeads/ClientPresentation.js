// Presentation defaults from the pinned original Clients workspace.
// Existing records (including explicitly absent fields) are never defaulted on edit.
export function clientInitialValues(client=null){
 const values={name:"",industry:"",address:"",notes:"",preferredCurrencyCode:"PHP",preferredLanguage:"en-PH"};
 if(client)for(const key of Object.keys(values))values[key]=client[key]??"";
 return values;
}
export function contactLanguage(row=null){return row?row.preferredLanguage??"":"en-PH";}
export function duplicateClientDescription(row){
 const industry=row.industry||"Industry not set";
 return typeof row.similarityPercent==="number"&&Number.isFinite(row.similarityPercent)?industry+" · "+row.similarityPercent+"% match":industry;
}
export const clientRegistryColumns=["Client","Industry","Contacts","Sites","Leads","Currency","Language"];
export function clientRegistryValue(row,label){
 switch(label){
  case "Client":return row.name;
  case "Industry":return row.industry;
  case "Contacts":return row._count?.contacts;
  case "Sites":return row._count?.sites;
  case "Leads":return row._count?.leads;
  case "Currency":return row.preferredCurrencyCode;
  case "Language":return row.preferredLanguage;
 }
}
export function currencyAmount(value,code){return value===null||value===undefined||value===""?"—":String(value)+(code?" "+code:"");}

// Counts are optional until the independently approved database projection is active.
export function clientSectionLabel(label,key,counts){
 const count=counts?.[key];
 return Number.isSafeInteger(count)&&count>=0?label+" · "+count:label;
}
export function clientAssigneeLabel(row){
 if(!Array.isArray(row.assignees))return "Not available";
 if(row.assignees.length===0)return row.assigneeCount>0?"Not available":"Unassigned";
 const names=row.assignees.map(a=>a.name).join(", ");
 return row.assigneeCount>row.assignees.length?names+" · +"+(row.assigneeCount-row.assignees.length)+" more":names;
}
export function clientCoordinates(row){
 const valid=value=>value!==null&&value!==undefined&&value!==""&&Number.isFinite(Number(value));
 return valid(row.latitude)&&valid(row.longitude)?String(row.latitude)+", "+String(row.longitude):"—";
}
export function clientDateLabel(value){
 if(!value)return "Not recorded";
 const date=new Date(value);
 return Number.isFinite(date.getTime())?date.toLocaleDateString("en-PH",{day:"2-digit",month:"short",year:"numeric",...( /^\d{4}-\d{2}-\d{2}$/.test(value)?{timeZone:"UTC"}:{})}):"Not recorded";
}
export function clientCurrencyTotals(rows,key){
 return (rows??[]).map(row=>row.currencyCode+" "+row[key]).join(" · ")||"—";
}
