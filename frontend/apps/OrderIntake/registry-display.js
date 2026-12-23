export const displayValue=value=>value===null||value===undefined||value===''?'—':value;
const currencySymbols={PHP:'₱',USD:'$',EUR:'€'};
export function displayMoney(value,currency){
 if(value==null||value==='')return '—';
 const formatted=String(value).replace(/^(-?)(\d+)(\.\d+)?$/,(all,sign,whole,fraction)=>sign+whole.replace(/\B(?=(\d{3})+(?!\d))/g,',')+(fraction||''));
 return currency?(currencySymbols[currency]||currency)+' '+formatted:formatted+' (currency unknown)';
}
export function displayDate(value){
 const match=/^(\d{4})-(\d{2})-(\d{2})/.exec(String(value||''));
 if(!match)return displayValue(value);
 const date=new Date(Date.UTC(Number(match[1]),Number(match[2])-1,Number(match[3])));
 return new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}).format(date);
}
export const statusSlug=value=>String(value||'unknown').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
