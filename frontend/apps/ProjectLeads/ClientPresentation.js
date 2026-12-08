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
