import {rejectRequestControls} from './support-frt-request-controls.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {loadFRTArchive,restoreFRTRequest} from '../frt-archive.js';
import {renderFRTArchive,bindFRTArchiveRestore,bindFRTArchiveControls} from '../frt-archive-ui.js';
import {frtActionSpec} from '../frt-board-domain-actions.js';
import {renderFRTFinanceReadOnly} from '../frt-finance-ui.js';

const workspace='22222222-2222-4222-8222-222222222222';
const user='11111111-1111-4111-8111-111111111111';
const request='33333333-3333-4333-8333-333333333333';
const companies=[{code:'WASS',name:'WASS'}];
const now=()=>new Date().toISOString();
function fixture(role='GENERAL_MANAGER'){
 let archived=true;
 const auth={userId:user,async getVerifiedUser(){return {id:user}}};
 const api={
  async context(){return {user_id:user,workspace_id:workspace,profile:{status:'active'}}},
  async rpc(name,args){rejectRequestControls(name);
   if(name==='frt_bootstrap')return {membership:{user_id:user,workspace_id:workspace,
    status:'active',enabled:true,role},companies};
   if(name==='frt_archive_list')return archived?[{
    request_id:request,voucher_no:'DV-WASS-202611-001',title:'Office supplies',
    status:'DONE',liquidation_status:'NOT_SUBMITTED',date_needed:'2026-11-20',
    created_at:now(),archived_at:now()
   }]:[];
   if(name==='frt_restore_request'){archived=false;return {ok:true,requestId:request,archivedAt:null};}
   throw new Error('Unexpected RPC '+name);
  }
 };
 return {auth,api,get archived(){return archived}};
}
const scope={workspaceId:workspace,companyCode:'WASS',expectedRole:'GENERAL_MANAGER'};
test('archive retrieval reads only the selected signed company and projects bounded metadata',async()=>{
 const f=fixture(),result=await loadFRTArchive({...f,...scope});
 assert.equal(result.status,'PASS');assert.equal(result.requests.length,1);
 assert.equal(result.requests[0].voucher,'DV-WASS-202611-001');
 const html=renderFRTArchive({...result,canRestore:true});
 assert.match(html,/Office supplies/);assert.match(html,/Restore/);
 assert.doesNotMatch(renderFRTArchive({requests:[]}),/Office supplies/);
});
test('archive workspace exposes searchable retained metadata and only renders restore for the existing eligible action',()=>{
 const row={requestId:request,title:'<Office supplies>',voucher:'DV-WASS-001',status:'DONE',liquidationStatus:'NOT_SUBMITTED',dateNeeded:'2026-11-20',archivedAt:now()};
 const html=renderFRTArchive({requests:[row],companyCode:'WASS',canRestore:true});
 assert.match(html,/frt-archive-workspace/);assert.match(html,/id="frt-archive-search"/);assert.match(html,/id="frt-archive-status"/);assert.match(html,/data-frt-archive-search/);assert.match(html,/data-frt-archive-status/);assert.match(html,/data-search=/);
 assert.match(html,/data-action="frt-archive-restore"/);assert.match(html,/&lt;Office supplies&gt;/);assert.doesNotMatch(html,/<Office supplies>/);
 const readOnly=renderFRTArchive({requests:[row],companyCode:'WASS',canRestore:false});assert.match(readOnly,/View only/);assert.doesNotMatch(readOnly,/data-action="frt-archive-restore"/);
});
test('archive filters search loaded metadata, combine status and search, and expose a clear empty state',()=>{
 const listeners={};const search={value:'',addEventListener:(name,fn)=>{listeners['search:'+name]=fn;},removeEventListener:(name)=>{delete listeners['search:'+name];}};
 const status={value:'',addEventListener:(name,fn)=>{listeners['status:'+name]=fn;},removeEventListener:(name)=>{delete listeners['status:'+name];}};
 const rows=[{dataset:{search:'office supplies dv-wass-001 done',status:'DONE'},hidden:false},{dataset:{search:'travel advance dv-wass-002 in progress',status:'IN_PROGRESS'},hidden:false}];
 const results={textContent:''},empty={hidden:true,textContent:''};
 const view={querySelector:selector=>selector==='[data-frt-archive-search]'?search:selector==='[data-frt-archive-status]'?status:selector==='[data-frt-archive-results]'?results:selector==='[data-frt-archive-empty]'?empty:null,querySelectorAll:selector=>selector==='[data-frt-archive-row]'?rows:[]};
 const dispose=bindFRTArchiveControls(view);assert.equal(results.textContent,'Showing 2 of 2 archived requests');
 search.value='travel';listeners['search:input']();assert.equal(rows[0].hidden,true);assert.equal(rows[1].hidden,false);
 status.value='DONE';listeners['status:change']();assert.equal(rows[1].hidden,true);assert.equal(empty.hidden,false);assert.equal(results.textContent,'Showing 0 of 2 archived requests');
 search.value='office';listeners['search:input']();assert.equal(rows[0].hidden,false);assert.equal(empty.hidden,true);
 dispose();assert.equal(listeners['search:input'],undefined);assert.equal(listeners['status:change'],undefined);
});

test('General Manager restores an archived request and verifies it disappears from archive',async()=>{
 const f=fixture();
 const result=await restoreFRTRequest({...f,...scope,requestId:request});
 assert.equal(result.status,'RESTORED');assert.equal(f.archived,false);
 assert.equal((await loadFRTArchive({...f,...scope})).requests.length,0);
});
test('a requestor cannot restore an archived request',async()=>{
 const f=fixture('REQUESTOR');
 await assert.rejects(()=>restoreFRTRequest({...f,workspaceId:workspace,
  companyCode:'WASS',expectedRole:'REQUESTOR',requestId:request}),
  /Only Finance or an administrator/);
 assert.equal(f.archived,true);
});
test('signed role or company changes reject archive reads',async()=>{
 const f=fixture('SITE_STAFF');
 await assert.rejects(()=>loadFRTArchive({...f,workspaceId:workspace,companyCode:'WASS'}),
  /signed FRT membership/);
});
test('archive lifecycle action is exposed through the existing request-action contract',()=>{
 assert.deepEqual(frtActionSpec('archive'),{label:'Archive request',payload:'none'});
});

test('archive action is reachable through the existing signed request detail workflow',()=>{
 const codes=['approve','approve/revoke','reject','transfer','transfer/revoke','close','archive','liquidation/approve'];
 const workflow=codes.map(code=>({code,label:code==='archive'?'Archive request':code,
  candidate:code==='archive'}));
 const detail={voucher:'DV-WASS-202611-001',title:'Office supplies',
  dateNeeded:'2026-11-20',status:'DONE',liquidationStatus:'NOT_SUBMITTED',
  financeApproved:true,transferConfirmed:true,closed:false,workflow};
 const html=renderFRTFinanceReadOnly({
  result:{status:'PASS',companies:[{code:'WASS',name:'WASS'}],companyCode:'WASS',
   role:'GENERAL_MANAGER',summary:{total_requests:1,completed:1,in_progress:0,pending:0,
    pending_liquidation_count:0},requests:[{requestId:request,title:'Office supplies',
    voucher:'DV-WASS-202611-001',status:'DONE',dateNeeded:'2026-11-20',filingStatus:'NOT_FILED'}]},
  detailResult:{status:'PASS',detail,bankRelease:null,bankReleaseError:'No bank evidence'},
  selectedRequestId:request
 });
 assert.match(html,/data-action="frt-finance-action"/);
 assert.match(html,/data-frt-action="archive"/);
 assert.match(html,/Review Archive request/);
 assert.doesNotMatch(html,/Review Archive Action/);
});


test('archive modal delegates only its enabled recover and remove buttons',()=>{
 const view=new EventTarget(),calls=[];
 view.querySelector=selector=>selector==='.frt-archive-panel'?{}:null;
 const button={dataset:{requestId:request},disabled:false};
 const outside={dataset:{requestId:request},disabled:false};
 view.contains=element=>element===button;
 bindFRTArchiveRestore(view,element=>calls.push(element));
 const click=element=>{
  const event=new Event('click',{cancelable:true});
  Object.defineProperty(event,'target',{value:{closest:selector=>
   selector==='.frt-archive-panel :is([data-action="frt-archive-restore"],[data-action="frt-request-delete"])'?element:null}});
  view.dispatchEvent(event);
  return event.defaultPrevented;
 };
 assert.equal(click(null),false);
 assert.equal(click(outside),false);
 button.disabled=true;assert.equal(click(button),false);
 button.disabled=false;button.dataset.requestId='';assert.equal(click(button),false);
 button.dataset.requestId=request;assert.equal(click(button),true);
 assert.deepEqual(calls,[button]);
});
