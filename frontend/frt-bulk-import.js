/** CP-FRT-REQUEST-CONTROLS-02A — Bulk Import CSV template, validation and dialog. */
import {FRT_EXPENSE_CATEGORIES,FRT_DEPARTMENT_OPTIONS,FRT_FUND_SOURCE_GROUPS} from './frt-dropdown-config.js';
import {workspaceDepartments} from './organization/workspace-directory.js?v=cp-ws-dir-07';
import {lucideMarkup} from './lucide-icons.js';
export const FRT_IMPORT_COLUMNS=Object.freeze(['Company','Fund Source','Category','Amount','Date Needed','Department','Description','Recipient Bank','Account Name','Account Number','Order Intake No']);
export const FRT_IMPORT_LIMIT=200;
const MAX_BYTES=1024*1024,SAMPLE='SAMPLE';
const samples=[
 ['WASS','Cash in Bank - BPI','Office Supplies Expense','5000','12/15/2026','Finance & Accounting','SAMPLE - replace this row: office supplies','BPI','John Doe','1234567890','OI-2026-001'],
 ['PSTI','Cash on Hand','Travel & Subsistence','3000','12/20/2026','Engineering','SAMPLE - replace this row: site visit travel','GCash','Jane Doe','09171234567',''],
];
const cell=value=>/[",\r\n]/.test(value)?'"'+value.replace(/"/g,'""')+'"':value;
export const frtImportTemplateCsv=()=>'\uFEFF'+[FRT_IMPORT_COLUMNS,...samples].map(row=>row.map(cell).join(',')).join('\r\n')+'\r\n';
/** RFC 4180 records, keeping the spreadsheet line each record starts on. */
export function parseCsv(text){
 const source=String(text||'').replace(/^\uFEFF/,''),records=[];
 let fields=[],value='',quoted=false,line=1,start=1;
 const endField=()=>{fields.push(value);value='';};
 const endRecord=()=>{endField();if(fields.some(item=>item.trim()))records.push({line:start,fields});fields=[];};
 for(let i=0;i<source.length;i++){
  const ch=source[i];
  if(quoted){
   if(ch==='"'&&source[i+1]==='"'){value+='"';i++;}
   else if(ch==='"')quoted=false;
   else{if(ch==='\n')line++;value+=ch;}
  }else if(ch==='"'&&!value.trim()){quoted=true;value='';}
  else if(ch===',')endField();
  else if(ch==='\n'||ch==='\r'){
   if(ch==='\r'&&source[i+1]==='\n')i++;
   endRecord();line++;start=line;
  }else value+=ch;
 }
 if(quoted)return {records,error:'A quotation mark is not closed. Save the file again as CSV.'};
 endRecord();
 return {records,error:''};
}
const key=value=>String(value||'').normalize('NFKC').replace(/[\u2010-\u2015\u2212]/g,'-').replace(/\s*-\s*/g,'-').replace(/\s+/g,' ').trim().toLowerCase();
const categories=new Map(FRT_EXPENSE_CATEGORIES.map(value=>[key(value),value]));
// CP-WS-DIRECTORY-SOURCE-07: Teams departments first; the old list keeps older files importable.
const departmentFor=value=>new Map([...FRT_DEPARTMENT_OPTIONS,...workspaceDepartments()].map(name=>[key(name),name])).get(key(value))||'';
const sources=FRT_FUND_SOURCE_GROUPS.flatMap(group=>group.options);
/** The stored value, or the short label within the row's own company ("Cash in Bank - BPI"). */
const fundSource=(value,company)=>{
 const wanted=key(value);
 return (sources.find(option=>key(option.value)===wanted)||
  sources.find(option=>key(option.label)===wanted&&(!option.sourceCompanyCode||option.sourceCompanyCode===company)))?.value||'';
};
function isoDate(value){
 const text=String(value||'').trim();
 const us=/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text),iso=/^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
 const [year,month,day]=us?[us[3],us[1],us[2]]:iso?[iso[1],iso[2],iso[3]]:[];
 if(!year)return '';
 const result=[year,month.padStart(2,'0'),day.padStart(2,'0')].join('-'),parsed=new Date(result+'T00:00:00Z');
 return !Number.isNaN(parsed.getTime())&&parsed.toISOString().slice(0,10)===result?result:'';
}
const amountValue=value=>{
 const text=String(value||'').trim().replace(/^(?:₱|PHP)\s*/i,'');
 const plain=/^\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?$/.test(text)?text.replace(/,/g,''):text;
 return /^\d{1,12}(?:\.\d{1,2})?$/.test(plain)&&Number(plain)>0?plain:'';
};
export function validateFRTImport(text,{companies=[],requestDate=''}={}){
 const failed=error=>({error,rows:[],payloads:[],invalid:0});
 const parsed=parseCsv(text);
 if(parsed.error)return failed(parsed.error);
 const [header,...records]=parsed.records;
 if(!header)return failed('This file is empty.');
 while(header.fields.length>FRT_IMPORT_COLUMNS.length&&!header.fields.at(-1).trim())header.fields.pop();
 if(header.fields.length!==FRT_IMPORT_COLUMNS.length||FRT_IMPORT_COLUMNS.some((name,index)=>key(header.fields[index])!==key(name)))
  return failed('The columns do not match the template. Download the template and keep its header row unchanged.');
 if(!records.length)return failed('There are no requests under the header row.');
 if(records.length>FRT_IMPORT_LIMIT)return failed('Import up to '+FRT_IMPORT_LIMIT+' requests at a time. This file has '+records.length+'.');
 const codes=new Map(companies.map(company=>[key(company.code),company.code]));
 const rows=records.map(({line,fields})=>{
  const v=FRT_IMPORT_COLUMNS.map((_,index)=>String(fields[index]??'').trim()),errors=[];
  const need=(ok,message)=>{if(!ok)errors.push(message);};
  if(fields.slice(FRT_IMPORT_COLUMNS.length).some(item=>item.trim()))errors.push('Too many columns');
  if(fields.join('').includes('\uFFFD'))errors.push('Unreadable characters: save the file as CSV UTF-8');
  const company=codes.get(key(v[0]))||'',source=fundSource(v[1],company),category=categories.get(key(v[2]))||'';
  const amount=amountValue(v[3]),dateNeeded=isoDate(v[4]),department=departmentFor(v[5]);
  need(company,v[0]?'Company "'+v[0]+'" is not available':'Company is required');
  need(source,v[1]?'Fund Source "'+v[1]+'" is not in the list'+(company?' for '+company:''):'Fund Source is required');
  need(category,v[2]?'Category "'+v[2]+'" is not in the list':'Category is required');
  need(amount,v[3]?'Amount must be a positive number with up to 2 decimals':'Amount is required');
  need(dateNeeded,v[4]?'Date Needed must be MM/DD/YYYY':'Date Needed is required');
  need(department,v[5]?'Department "'+v[5]+'" is not in the list':'Department is required');
  if(v[6].toUpperCase().startsWith(SAMPLE))errors.push('Template sample: replace or delete this row');
  else need(v[6].length>=3&&v[6].length<=2500,v[6]?'Description must be 3 to 2,500 characters':'Description is required');
  if(/^\d+(?:\.\d+)?e\+?\d+$/i.test(v[9]))errors.push('Excel shortened the Account Number. Format that column as Text and enter it again');
  else need(v[9].length>=3&&v[9].length<=180,v[9]?'Account Number is too short or too long':'Account Number is required');
  need(v[7].length<=180,'Recipient Bank is too long');
  need(!v[8]||v[8].length>=2&&v[8].length<=180,'Account Name must be 2 to 180 characters');
  need(v[10].length<=180,'Order Intake No is too long');
  return {line,company:company||v[0],category:category||v[2],amount:amount||v[3],payee:v[8],errors,payload:errors.length?null:{
   company,fundSource:source,department,description:v[6],requestDate,dateNeeded,recipientBank:v[7],recipientName:v[8],recipientAccount:v[9],
   orderIntakeNo:v[10],items:[{category,amount}]}};
 });
 const invalid=rows.filter(row=>row.errors.length).length;
 return {error:'',rows,invalid,payloads:invalid?[]:rows.map(row=>row.payload)};
}
export async function readFRTImportFile(file){
 if(!file)throw Error('Choose a CSV file.');
 if(!/\.csv$/i.test(file.name||''))throw Error('Choose a .csv file. In Excel, use Save As and pick CSV UTF-8.');
 if(file.size>MAX_BYTES)throw Error('This file is larger than 1 MB.');
 return await file.text();
}
const e=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const icon=(name,size=18)=>'<svg viewBox="0 0 24 24" width="'+size+'" height="'+size+'" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+lucideMarkup(name)+'</svg>';
const total=rows=>{
 const cents=rows.reduce((sum,row)=>{const [whole,fraction='']=row.amount.split('.');return sum+BigInt(whole)*100n+BigInt(fraction.padEnd(2,'0'));},0n);
 return '₱'+(cents/100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g,',')+'.'+(cents%100n).toString().padStart(2,'0');
};
export const renderFRTBulkImport=()=>'<div class="frt-import" data-frt-import><p class="frt-import-lead">Upload CSV file to create multiple requests at once</p>'+
 '<div class="frt-import-help">'+icon('info')+'<div><strong>Need a template?</strong><span>Download the CSV template to see the required format</span></div>'+
 '<button type="button" data-frt-import-template>'+icon('download',16)+'Download Template</button></div>'+
 '<label class="frt-import-drop" data-frt-import-drop><input id="frt-import-file" name="importFile" type="file" accept=".csv,text/csv" data-frt-import-file>'+icon('upload',22)+'<span data-frt-import-name>Click to select CSV file</span></label>'+
 '<p class="frt-import-tip">In Excel, format Account Number as Text first so long numbers and leading zeros are kept.</p>'+
 '<div data-frt-import-result role="status" aria-live="polite"></div></div>';
export function renderFRTImportResult(result,{fileName='',server=null}={}){
 if(result.error)return '<p class="frt-import-message is-error">'+e(result.error)+'</p>';
 const serverErrors=new Map((server?.errors||[]).map(item=>[item.row,item.message])),duplicates=new Set(server?.duplicates||[]);
 const problems=result.rows.map((row,index)=>({row,notes:[...row.errors,...(serverErrors.has(index+1)?[serverErrors.get(index+1)]:[])],duplicate:duplicates.has(index+1)}));
 const failing=problems.filter(item=>item.notes.length).length;
 const summary=failing?'<p class="frt-import-message is-error"><strong>'+failing+' of '+result.rows.length+' rows need fixing.</strong> Nothing is imported until every row is valid.</p>':
  duplicates.size?'<p class="frt-import-message is-warning"><strong>'+duplicates.size+' possible '+(duplicates.size===1?'duplicate':'duplicates')+'.</strong> The same company, payee and amount was already filed in the last 10 minutes or appears twice in this file. Choose Import again to file them anyway.</p>':
  '<p class="frt-import-message is-ready"><strong>'+result.rows.length+' '+(result.rows.length===1?'request':'requests')+' ready, '+total(result.rows)+' in total.</strong> Each one is filed under your name and needs approval.</p>';
 const ordered=[...problems].sort((a,b)=>Number(b.notes.length>0||b.duplicate)-Number(a.notes.length>0||a.duplicate));
 return summary+'<div class="frt-import-table" role="region" tabindex="0" aria-label="Rows in '+e(fileName||'the file')+'"><table><thead><tr><th scope="col">Row</th><th scope="col">Company</th><th scope="col">Category</th><th scope="col">Amount</th><th scope="col">Account name</th><th scope="col">Check</th></tr></thead><tbody>'+
  ordered.map(({row,notes,duplicate})=>'<tr class="'+(notes.length?'is-error':duplicate?'is-warning':'')+'"><td>'+row.line+'</td><td>'+e(row.company)+'</td><td>'+e(row.category)+'</td><td>'+e(row.amount)+'</td><td>'+e(row.payee||'—')+'</td><td>'+
   (notes.length?e(notes.join('. ')):duplicate?'Possible duplicate':'Ready')+'</td></tr>').join('')+'</tbody></table></div>';
}
/** Wire the dialog. onImport(payloads, allowDuplicates) resolves to the server receipt. */
export function bindFRTBulkImport(view,{companies,requestDate,onImport}){
 const input=view.querySelector('[data-frt-import-file]'),output=view.querySelector('[data-frt-import-result]');
 const submit=view.querySelector('[type="submit"]'),name=view.querySelector('[data-frt-import-name]'),drop=view.querySelector('[data-frt-import-drop]');
 let current=null,warned=false,read=0,fileName='';
 const label=()=>{const n=current?.payloads.length||0;submit.disabled=!n;submit.textContent=warned?'Import anyway':'Import '+n+(n===1?' Request':' Requests');};
 const load=async file=>{
  const run=++read;current=null;warned=false;label();
  if(!file)return;
  fileName=file.name;name.textContent=file.name;
  let result;
  try{result=validateFRTImport(await readFRTImportFile(file),{companies,requestDate});}
  catch(error){result={error:error?.message||'This file could not be read.',rows:[],payloads:[]};}
  if(run!==read)return;
  current=result;output.innerHTML=renderFRTImportResult(result,{fileName});label();
 };
 // Clearing the value lets a corrected file with the same name be chosen again.
 input.addEventListener('change',()=>{const file=input.files?.[0];input.value='';void load(file);});
 for(const type of ['dragover','dragleave','drop'])drop.addEventListener(type,event=>{
  event.preventDefault();drop.classList.toggle('is-over',type==='dragover');
  if(type==='drop')void load(event.dataTransfer?.files?.[0]);
 });
 view.querySelector('[data-frt-import-template]').addEventListener('click',()=>{
  const url=URL.createObjectURL(new Blob([frtImportTemplateCsv()],{type:'text/csv;charset=utf-8'})),link=document.createElement('a');
  link.href=url;link.download='fund_request_template.csv';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),0);
 });
 label();
 return async()=>{
  const selected=current;
  if(!selected?.payloads.length)throw Error('Choose a file with valid requests first.');
  const receipt=await onImport(selected.payloads,warned);
  if(receipt.ok)return receipt;
  if(current===selected){
   if(receipt.errors.length)current={...selected,payloads:[]};else warned=true;
   output.innerHTML=renderFRTImportResult(selected,{fileName,server:receipt});
   queueMicrotask(()=>setTimeout(label,0));
  }
  throw Error(receipt.errors.length?'Some rows need fixing. Nothing was imported.':'Possible duplicates found. Review them, then choose Import anyway.');
 };
}
