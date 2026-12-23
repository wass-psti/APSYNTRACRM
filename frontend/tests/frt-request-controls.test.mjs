import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {loadFRTFinanceReadOnly} from '../frt-finance-readonly.js';
import {deleteFRTRequest,archiveFRTRequest,importFRTRequests,readFRTOpex,readFRTRegisterRows} from '../frt-request-controls.js';
import {createSignedFRTRequest} from '../frt-filing-workflow.js';
import {loadFRTArchive,restoreFRTRequest} from '../frt-archive.js';
import {renderFRTArchive} from '../frt-archive-ui.js';
import {hydrateFRTAttachmentCounts} from '../frt-attachment-metadata.js';
import {FRT_IMPORT_COLUMNS,frtImportTemplateCsv,parseCsv,renderFRTImportResult,validateFRTImport} from '../frt-bulk-import.js';
import {frtReferenceActions,frtInitials,registryAmountLabel,projectFundTrackerRegistry} from '../apps/FundTracker/registry-model.js';
import {renderFRTFinanceReadOnly} from '../frt-finance-ui.js';
import {rejectRequestControls} from './support-frt-request-controls.mjs';

const user='11111111-1111-4111-8111-111111111111',ws='22222222-2222-4222-8222-222222222222';
const id=n=>'33333333-3333-4333-8333-'+String(n).padStart(12,'0');
const row=(n,extra={})=>({id:id(n),workspace_id:ws,company_code:'WASS',voucher_no:'DV-WASS-202612-'+n,title:'Fuel - WASS - 1.00',date_needed:'2026-12-20',
 status:'PENDING_APPROVAL',liquidation_status:'NOT_SUBMITTED',filing_status:'NOT_FILED',approval_stage:'pending_finance_approval',can_edit_own:false,
 amount:'1250.50',requestor_name:'Ana Maria Cruz',on_behalf_of:null,is_own:false,attachment_count:2,deadline_at:null,delete_block:null,can_archive:true,...extra});
const totals={requested:'1250.50',completed:'0',in_progress:'0.00',blocked:'0',pending_liquidation:'0',blocked_count:0,archived_count:7};
const opex={company_code:'WASS',from:null,to:null,request_count:1,requested_total:'10.00',spent_total:'4.00',top_categories:[{category:'Fuel',requested_amount:'10.00'}],
 monthly_trend:[{month:'2026-12',requested_amount:'10.00',spent_amount:'4.00'}],departments:[{department:'Engineering',request_count:1,requested_amount:'10.00',spent_amount:'4.00'}]};
function fixture({role='FINANCE_APPROVER',rows=[row(1)],matching,reply={}}={}){
 const calls=[],auth={userId:user,getVerifiedUser:async()=>({id:user})};
 const api={context:async()=>({user_id:user,workspace_id:ws,profile:{status:'active'}}),rpc:async(name,args)=>{
  calls.push([name,args]);
  if(reply[name])return reply[name](args);
  if(name==='frt_bootstrap')return {membership:{user_id:user,workspace_id:ws,enabled:true,status:'active',role},companies:[{code:'WASS',name:'Watchdog'}]};
  if(name==='frt_board_dashboard_safe')return {total_requests:1,pending:1,in_progress:0,completed:0,pending_liquidation_count:0};
  if(name==='frt_register_page')return {company_code:'WASS',matching:matching??rows.length,rows,totals};
  if(name==='frt_opex_analytics')return opex;
  if(name==='frt_liquidation_aging_company')throw Object.assign(Error('missing'),{code:'PGRST202',status:404});
  throw Error('Unexpected RPC '+name);
 }};
 return {auth,api,calls};
}
const header=FRT_IMPORT_COLUMNS.join(',');
const csv=(...rows)=>[header,...rows].join('\r\n');
const good='WASS,Cash in Bank - BPI,Office Supplies Expense,"5,000.50",12/15/2026,Finance & Accounting,Printer ink,BPI,John Doe,0012345678,OI-1';
const companies=[{code:'WASS'},{code:'PSTI'}],options={companies,requestDate:'2026-12-17'};

test('one register read supplies amounts, requestors, attachment counts, deadlines and totals',async()=>{
 const f=fixture({role:'REQUESTOR',rows:[row(1,{on_behalf_of:'Ben Go',deadline_at:'2026-12-20T00:00:00Z',delete_block:'DENIED',can_archive:false})]});
 const result=await loadFRTFinanceReadOnly({...f,includeAllCompanies:true});
 assert.equal(result.status,'PASS');
 const [r]=result.register.requests;
 assert.equal(registryAmountLabel(r,'REQUESTOR'),'₱1,250.50');
 assert.equal(r.requestor,'Ana Maria Cruz');assert.equal(r.onBehalfOf,'Ben Go');assert.equal(r.deadlineAt,'2026-12-20T00:00:00Z');
 assert.equal(result.totals.archivedCount,7);
 assert.equal(projectFundTrackerRegistry({result}).archiveCount,7);
 const before=f.calls.length;
 assert.deepEqual((await hydrateFRTAttachmentCounts({api:f.api,workspaceId:ws,result})).attachmentCounts,{[id(1)]:2});
 assert.equal(f.calls.length,before,'attachment counts need no extra read');
 assert.equal(f.calls.filter(([name])=>name==='frt_register_page').length,1);
 assert.ok(!f.calls.some(([name])=>name==='frt_board_list_safe'));
});
test('Load More is offered only while the database holds more matching requests',async()=>{
 const rows=Array.from({length:100},(_,n)=>row(n+1));
 const more=await loadFRTFinanceReadOnly({...fixture({rows,matching:240}),includeAllCompanies:true});
 assert.equal(more.register.canLoadMore,true);assert.equal(more.register.matching,240);
 const f=fixture({rows:[...rows,row(101)],matching:101}),all=await loadFRTFinanceReadOnly({...f,includeAllCompanies:true,registerLimit:200});
 assert.equal(all.register.canLoadMore,false);assert.equal(all.requests.length,101);
 assert.equal(f.calls.find(([name])=>name==='frt_register_page')[1].p_limit,200);
 const html=renderFRTFinanceReadOnly({result:more});
 assert.match(html,/data-action="frt-register-more"[^>]*>Load More/);assert.match(html,/100 of 240 loaded/);
});
test('a database without the update keeps the previous register and is asked once a minute',async()=>{
 let probes=0;
 const f=fixture({reply:{frt_register_page:()=>{probes++;rejectRequestControls('frt_register_page');},
  frt_board_list_safe:()=>[{...row(1),amount:undefined}]}});
 for(let n=0;n<3;n++){
  const result=await loadFRTFinanceReadOnly({...f,includeAllCompanies:true});
  assert.equal(result.status,'PASS');assert.equal(result.totals,null);assert.equal(result.register.canLoadMore,false);
  const action=frtReferenceActions(result.requests[0],'GENERAL_MANAGER').menu.at(-1);
  assert.equal(action.disabled,true);assert.match(action.title,/database update/);
 }
 assert.equal(probes,1);
});
test('a denied or malformed register never falls back to the older read',async()=>{
 for(const reply of [()=>{throw Object.assign(Error('denied'),{status:403,code:'42501'});},()=>({company_code:'PSTI',matching:0,rows:[],totals}),
  ()=>({company_code:'WASS',matching:1,rows:[row(1,{amount:'12'})],totals}),()=>({company_code:'WASS',matching:0,rows:[row(1)],totals})]){
  const f=fixture({reply:{frt_register_page:reply}});
  assert.equal((await loadFRTFinanceReadOnly({...f})).status,'BLOCKED');
  assert.ok(!f.calls.some(([name])=>name==='frt_board_list_safe'));
 }
});
test('delete and archive follow the database answer, not the browser role',()=>{
 const menu=(extra,role)=>frtReferenceActions({requestId:id(1),title:'x',...extra},role).menu.slice(-2).map(item=>!item.disabled);
 assert.deepEqual(menu({deleteBlock:null,canArchive:true},'FINANCE_MANAGER'),[true,true]);
 assert.deepEqual(menu({deleteBlock:null,canArchive:false},'REQUESTOR'),[false,true]);
 assert.deepEqual(menu({deleteBlock:'APPROVED',canArchive:false},'REQUESTOR'),[false,false]);
 assert.deepEqual(menu({deleteBlock:'FUNDS_RELEASED',canArchive:true},'GENERAL_MANAGER'),[true,false]);
});
test('deletion needs a reason, verifies the receipt and reports files it could not remove',async()=>{
 const calls=[],removed=[];
 const api={rpc:async(...args)=>{calls.push(args);return {ok:true,requestId:id(1),voucher:'DV-1',objectPaths:[ws+'/a b.pdf',ws+'/c.pdf']};}};
 const transport={storageRequest:async(path,init)=>{removed.push([path,init.method]);if(path.endsWith('c.pdf'))throw Error('offline');}};
 await assert.rejects(deleteFRTRequest({api,transport,workspaceId:ws,requestId:id(1),reason:' a '}),/3 to 500/);
 assert.equal(calls.length,0);
 const result=await deleteFRTRequest({api,transport,workspaceId:ws,requestId:id(1),reason:' Wrong amount '});
 assert.equal(calls[0][1].p_reason,'Wrong amount');assert.equal(result.filesLeft,1);
 assert.deepEqual(removed[0],['/storage/v1/object/frt-attachments/'+ws+'/a%20b.pdf','DELETE']);
 const dropped={rpc:async()=>{throw Error('network');}};
 await assert.rejects(deleteFRTRequest({api:dropped,transport,workspaceId:ws,requestId:id(1),reason:'Wrong amount'}),error=>error.schemaOutcomeUncertain===true);
 await assert.rejects(archiveFRTRequest({api:{rpc:async name=>rejectRequestControls(name)},workspaceId:ws,requestId:id(1)}),/database update/);
});
test('On Behalf Of uses the new filing call only when a name is entered',async()=>{
 const data={department:'Engineering',fundSource:'CASH ON HAND',description:'Fuel for site',requestDate:'2026-12-17',dateNeeded:'2026-12-20',
  recipientAccount:'0917',recipientName:'',items:[{category:'Fuel',amount:'1.00'}]};
 const saved={id:id(1),workspace_id:ws,requestor_id:user,title:'Fuel - WASS - 1.00',filing_status:'NOT_FILED'};
 const run=async(onBehalfOf,reply)=>{const f=fixture({reply:{frt_board_list_safe:()=>[row(1)],frt_create_request:()=>saved,frt_file_request:()=>saved,...reply}});
  const result=await createSignedFRTRequest({...f,workspaceId:ws,companyCode:'WASS',role:'FINANCE_APPROVER',data:{...data,onBehalfOf}});
  return [result.status,f.calls.find(([name])=>/create|file_request/.test(name))];};
 assert.equal((await run(''))[1][0],'frt_create_request');
 const [status,call]=await run(' Ben Go ');
 assert.equal(status,'SAVED');assert.equal(call[0],'frt_file_request');assert.equal(call[1].p_payload.onBehalfOf,'Ben Go');
 await assert.rejects(run('B'),/2 to 120/);
 await assert.rejects(run('Ben Go',{frt_file_request:()=>rejectRequestControls('frt_file_request')}),/Clear that field/);
});
test('Archive Storage shows amount and archiver, and lets Finance recover or remove',async()=>{
 const archived={request_id:id(1),voucher_no:'DV-1',title:'Fuel',status:'CLOSED',liquidation_status:'APPROVED',date_needed:'2026-12-01',
  created_at:'2026-12-01T00:00:00Z',archived_at:'2026-12-02T00:00:00Z',amount:'12500.00',archived_by:'Jon T',delete_block:'FUNDS_RELEASED'};
 let gone=false;
 const f=fixture({role:'FINANCE_MANAGER',reply:{frt_archive_page:()=>gone?[]:[archived,{...archived,request_id:id(2),delete_block:null}],
  frt_restore_request:()=>{gone=true;return {ok:true,requestId:id(1),archivedAt:null};}}});
 const archive=await loadFRTArchive({...f,workspaceId:ws,companyCode:'WASS'});
 const html=renderFRTArchive({...archive,canRestore:true});
 assert.match(html,/₱12,500\.00/);assert.match(html,/Jon T/);
 assert.equal((html.match(/data-action="frt-request-delete"/g)||[]).length,2);
 assert.equal((html.match(/data-action="frt-request-delete"[^>]* disabled/g)||[]).length,1,'released requests cannot be removed');
 assert.equal((await restoreFRTRequest({...f,workspaceId:ws,companyCode:'WASS',requestId:id(1)})).status,'RESTORED');
});
test('OPEX sends a range only for Finance and reads department totals',async()=>{
 const range={from:'2026-12-01',to:'2026-12-31'},f=fixture();
 const finance=await readFRTOpex({api:f.api,workspaceId:ws,companyCode:'WASS',role:'FINANCE_APPROVER',range});
 assert.equal(finance.departments[0].department,'Engineering');assert.equal(f.calls[0][1].p_from,'2026-12-01');
 await readFRTOpex({api:f.api,workspaceId:ws,companyCode:'WASS',role:'REQUESTOR',range});
 assert.equal(f.calls[1][1].p_from,null);
 const failed=await loadFRTFinanceReadOnly({...fixture({reply:{frt_opex_analytics:()=>{throw Object.assign(Error('x'),{status:500});}}}),includeOpex:true,opexRange:range});
 assert.equal(failed.status,'PASS');assert.equal(failed.analytics,null,'all-time figures must not appear under a failed range');
});
test('the template matches the required columns and its samples cannot be filed by accident',()=>{
 const template=frtImportTemplateCsv();
 assert.equal(template.charCodeAt(0),0xFEFF);
 assert.deepEqual(parseCsv(template).records[0].fields,['Company','Fund Source','Category','Amount','Date Needed','Department','Description','Recipient Bank','Account Name','Account Number','Order Intake No']);
 const result=validateFRTImport(template,options);
 assert.equal(result.invalid,2);assert.equal(result.payloads.length,0);
 for(const item of result.rows)assert.deepEqual(item.errors,['Template sample: replace or delete this row']);
});
test('a valid file becomes canonical requests and keeps leading zeros',()=>{
 const result=validateFRTImport(csv(good,'psti,CASH ON HAND,travel & subsistence,3000,2026-12-20,Engineering,"Trip, two days",,,09171234567,'),options);
 assert.equal(result.invalid,0);
 assert.deepEqual(result.payloads[0],{company:'WASS',fundSource:'CASH IN BANK – WASS – BPI',department:'Finance & Accounting',description:'Printer ink',requestDate:'2026-12-17',
  dateNeeded:'2026-12-15',recipientBank:'BPI',recipientName:'John Doe',recipientAccount:'0012345678',orderIntakeNo:'OI-1',items:[{category:'Office Supplies Expense',amount:'5000.50'}]});
 assert.equal(result.payloads[1].description,'Trip, two days');assert.equal(result.payloads[1].company,'PSTI');
});
test('files that do not follow the template are rejected whole, with every problem named',()=>{
 for(const [text,pattern] of [['',/empty/],[header,/no requests/],[header.replace('Amount','Total')+'\r\n'+good,/do not match the template/],[header+',Extra\r\n'+good,/do not match the template/],
  [csv('"open'),/not closed/],[csv(...Array(201).fill(good)),/up to 200/]])assert.match(validateFRTImport(text,options).error,pattern);
 const bad=validateFRTImport(csv(good,'NOPE,Petty Cash Fund,Snacks,-5,31/12/2026,Ops,,,,1.23E+09,','WASS,Cash in Bank - RCBC,Freight In,1.234,02/30/2026,Engineering,ok now,,,12,'),options);
 assert.equal(bad.payloads.length,0,'one bad row blocks the import');assert.equal(bad.invalid,2);
 const text=bad.rows[1].errors.join('|');
 for(const pattern of [/Company "NOPE"/,/Fund Source "Petty Cash Fund"/,/Category "Snacks"/,/positive number/,/MM\/DD\/YYYY/,/Department "Ops"/,/Description is required/,/Excel shortened/])assert.match(text,pattern);
 assert.match(bad.rows[2].errors.join('|'),/not in the list for WASS/);
 const html=renderFRTImportResult(validateFRTImport(csv(good.replace('John Doe','<img src=x>')),options));
 assert.doesNotMatch(html,/<img/);
});
test('the server has the last word on imports: errors, duplicates and unclear outcomes',async()=>{
 const rows=[{}],send=reply=>importFRTRequests({api:{rpc:async()=>reply},workspaceId:ws,importKey:id(9),rows});
 assert.deepEqual(await send({ok:true,imported:1}),{ok:true,imported:1});
 assert.deepEqual(await send({ok:false,imported:0,errors:[{row:1,message:'Bad'}],duplicates:[]}),{ok:false,errors:[{row:1,message:'Bad'}],duplicates:[]});
 await assert.rejects(send({ok:true,imported:0}),/could not be confirmed/);
 const result=validateFRTImport(csv(good),options);
 assert.match(renderFRTImportResult(result,{server:{errors:[],duplicates:[1]}}),/1 possible duplicate/);
 assert.match(renderFRTImportResult(result,{server:{errors:[{row:1,message:'Bad'}],duplicates:[]}}),/1 of 1 rows need fixing/);
});
test('names shorten to initials without guessing',()=>{
 assert.equal(frtInitials('Ana Maria Cruz'),'AC');assert.equal(frtInitials('Melanie P. Señagan'),'MS');assert.equal(frtInitials('Ñino'),'Ñ');assert.equal(frtInitials(''),'');
});
test('reads coalesce and writes invalidate through the reviewed RPC lists',()=>{
 const data=readFileSync(new URL('../data.js',import.meta.url),'utf8');
 const [reads,writes]=[data.split('BOARD_MUTATION_RPC=')[0],data.split('BOARD_MUTATION_RPC=')[1]];
 for(const name of ['frt_register_page','frt_archive_page','frt_opex_analytics'])assert.ok(reads.includes("'"+name+"'"));
 for(const name of ['frt_file_request','frt_revise_request','frt_delete_request','frt_archive_request','frt_bulk_import_requests'])assert.ok(writes.includes("'"+name+"'"));
});
