/** CP-TL-LIST-TOTAL-01: actual disposable GoTrue and PostgREST, existing
 * repository client and renderer with signed data, and Chromium layout.
 * No production endpoint, credentials, record, or service is used. */
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {chromium} from 'playwright';
import {TradeLinkDomainClient} from '../frontend/tradelink-domain-client.js';
import {initialTradeLinkDraftView,initialTradeLinkDraftListFilters} from '../frontend/tradelink-draft-workspace.js';
import {renderTradeLinkApplication} from '../frontend/tradelink-application.js';
import {renderTradeLinkSavedDocumentOutput} from '../frontend/tradelink-saved-document-output.js';
import {formatTradeLinkAmount,calculateTradeLinkAmounts,formatTradeLinkCommercialTotal} from '../frontend/tradelink-finance.js';
import {TRADELINK_BOARD_ID} from '../frontend/tradelink-board-items.js';

const status=JSON.parse(readFileSync(process.argv[2],'utf8'));
function loopback(value){
 const u=new URL(value);
 assert.ok(['127.0.0.1','localhost'].includes(u.hostname),'Disposable endpoint must use loopback');
 return u;
}
const api=loopback(status.API_URL).origin;
const db=loopback(status.DB_URL).toString();
const anon=status.ANON_KEY, service=status.SERVICE_ROLE_KEY;
assert.ok(anon&&service,'Disposable Auth keys unavailable');
const workspace='00000000-0000-4000-8000-000000000001';
const foreignWorkspace='00000000-0000-4000-8000-000000000002';
const board=TRADELINK_BOARD_ID;
const detail={board:{id:board,workspace_id:workspace,name:'TradeLink',status:'active',description:'[APSYNTRA:MODULE:tradelink:v1]'},groups:[],items:[],columns:[]};
const sql=path=>readFileSync(path,'utf8');
function psql(input){
 try{return execFileSync('psql',[db,'-X','-v','ON_ERROR_STOP=1','-q'],{input,encoding:'utf8',maxBuffer:8*1024*1024,stdio:['pipe','pipe','pipe']});}
 catch(error){throw new Error('Disposable SQL failed: '+String(error.stderr??'').slice(-1500));}
}
async function post(path,key,body,token=key){
 const response=await fetch(api+path,{method:'POST',headers:{apikey:key,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)});
 return {status:response.status,ok:response.ok,body:await response.json().catch(()=>null)};
}
async function rpc(token,name,params){
 const result=await post('/rest/v1/rpc/'+name,anon,params,token);
 assert.ok(result.ok,`Signed RPC ${name} failed HTTP ${result.status}: ${result.body?.code??''}`);
 return result.body;
}
async function verified(token){
 const response=await fetch(api+'/auth/v1/user',{headers:{apikey:anon,Authorization:'Bearer '+token}});
 assert.equal(response.status,200,'GoTrue failed to verify session');
 return response.json();
}
async function account(label,ws,role,manager=false,boardRole=null){
 const email=label.toLowerCase().replace(/[^a-z0-9]+/g,'-')+'-'+randomUUID()+'@example.test';
 const password=randomBytes(24).toString('hex');
 const made=await post('/auth/v1/admin/users',service,{email,password,email_confirm:true});
 assert.ok(made.ok&&/^[0-9a-f-]{36}$/.test(made.body?.id),'Disposable GoTrue account creation failed');
 const actor=made.body.id;
 const literal=v=>"'"+String(v).replaceAll("'","''")+"'";
 psql(`INSERT INTO public.profiles(id,status,display_name,email) VALUES (${literal(actor)},'active',${literal(label)},${literal(email)});
 INSERT INTO public.workspace_members(workspace_id,user_id) VALUES (${literal(ws)},${literal(actor)});
 INSERT INTO public.module_role_assignments(user_id,module_id,role) VALUES (${literal(actor)},'tradelink',${literal(role)});
 ${manager||boardRole?`INSERT INTO public.work_board_members(board_id,user_id,role) VALUES (${literal(board)},${literal(actor)},${literal(manager?'owner':boardRole)});`:''}`);
 const signed=await post('/auth/v1/token?grant_type=password',anon,{email,password});
 assert.equal(signed.status,200,'GoTrue password login failed');
 assert.equal(signed.body.user.id,actor);
 const token=signed.body.access_token;
 assert.equal((await verified(token)).id,actor);
 return {actor,token,ws,role,manager,email};
}
function client(account){
 const calls=[];
 const c=new TradeLinkDomainClient({
  auth:{userId:account.actor,getVerifiedUser:()=>verified(account.token)},
  // These QA host identity/board adapters match the roles seeded above.
  // The record data/permission decisions themselves are real signed RPCs.
  api:{context:async()=>({user_id:account.actor,workspace_id:account.ws,profile:{status:'active'}}),
   allowed:async()=>account.manager,board:async()=>detail,
   nativeApplicationBoardContext:async()=>({moduleId:'tradelink',role:account.role,userId:account.actor,workspaceId:account.ws,board:detail.board}),
   rpc:async(name,args)=>{calls.push(name);return rpc(account.token,name,args);}}
 });
 return {c,calls};
}
const item=(quantity,unitPrice,id='line')=>({id,kind:'item',quantity,unitPrice,description:'Disposable QA item'});
const fixtures=[
 {type:'quotation',content:{currency:'PHP',vatType:'12',discountType:'percentage',discountValue:10,items:[item(2,99.95),item(3,.05,'line2')]},expected:{currency:'PHP',amount:'201.65'}},
 {type:'esi',content:{currency:'USD',vatType:'15_ksa',discountType:'fixed',discountValue:6.2,items:[item(3,125.4)]},expected:{currency:'USD',amount:'425.50'}},
 {type:'quotation',content:{currency:'EUR',vatType:'zero',items:[item(3,0)]},expected:{currency:'EUR',amount:'0.00'}},
 {type:'esi',content:{currency:'SGD',vatType:'exempt',exchangeRate:47,items:[item(.5,200.24)]},expected:{currency:'SGD',amount:'100.12'}},
 {type:'po',content:{currency:'PHP',vatType:'12',items:[item(2,10)]},expected:null},
 {type:'quotation',content:{currency:'PHP',items:[item(1,10)]},expected:null},
 {type:'esi',content:{currency:'AUD',vatType:'15_tkm',discountType:'percentage',discountValue:100,items:[item(1,100)]},expected:{currency:'AUD',amount:'0.00'}},
 {type:'quotation',content:{currency:'JPY',vatType:'zero',items:[item(1,101.005)]},expected:{currency:'JPY',amount:'101.01'}},
 {type:'quotation',content:{currency:'PHP',vatType:'zero',items:[item(.1,.35)]},expected:null}
];
const docs=new Map();
const queryArgs={query:'TOTAL-SIGNED-',sortBy:'updatedAt',sortDirection:'desc',archiveMode:'all',visibilityMode:'all'};
const saved=(id,content,revision)=>({p_board_id:board,p_document_id:id,p_expected_revision:revision,p_operation:revision?'update':'create',p_data:content,p_initial_state:'draft'});
const strip=page=>({...page,rows:page.rows.map(({commercialTotal:_ignored,...row})=>row)});
let browser;
try{
 // Reuse the existing source-aligned isolated TradeLink fixture, but not its
 // mock Auth tables/functions. Real GoTrue creates and verifies the accounts.
 let setup=sql('sql/tests/cp-tl03-disposable-setup.sql');
 const start=setup.indexOf('CREATE SCHEMA auth;'),end=setup.indexOf('-- Mirror the production profile columns');
 assert.ok(start>=0&&end>start);
 setup=setup.slice(0,start)+'CREATE SCHEMA IF NOT EXISTS private;\nGRANT USAGE ON SCHEMA private TO authenticated;\n'+setup.slice(end);
 psql(setup);
 for(const path of [
  'sql/cp-tl03-staged-domain.sql','sql/tradelink-documents-page-candidate.sql',
  'supabase/migrations/20261112091535_tradelink_for_approval_dual_review.sql',
  'sql/tests/cp-tl-document-identity-order-01b-preflight.sql',
  'supabase/migrations/20261123080322_cp_tl_document_identity_order_01.sql',
  'supabase/migrations/20261117020000_tradelink_immutable_revision_snapshots.sql',
  'supabase/migrations/20261123103806_cp_tl_document_bulk_actions.sql',
  'sql/tests/cp-tl-opt-01-disposable-setup.sql',
  'supabase/migrations/20261127013157_cp_tl_opt_01_unified_server_document_repository.sql',
  'supabase/migrations/20261127024948_cp_tl_opt_01_cursor_validation_fix.sql',
  'supabase/migrations/20261210041500_cp_tl_shared_visibility_02.sql'
 ])psql(sql(path));
 // Align the older fixture's source read scope with the actual deployed shared RLS.
 psql("ALTER POLICY tl03_docs_read ON public.tradelink_documents USING (private.tl03_can_view_documents(board_id) IS TRUE); NOTIFY pgrst,'reload schema';");
 const manager=await account('Disposable Manager',workspace,'General Manager',true);
 const viewer=await account('Disposable User',workspace,'User');
 const reviewer=await account('Disposable Reviewer',workspace,'User',false,'editor');
 const foreign=await account('Disposable Foreign',foreignWorkspace,'General Manager');
 // Readiness is established by the actual signed RPC, never a write retry.
 const probe={p_board_id:board,p_search:'',p_document_type:'all',p_workflow_state:'all',p_archive_mode:'all',p_visibility_mode:'all',p_updated_from:null,p_updated_to:null,p_sort_by:'updatedAt',p_sort_direction:'desc',p_cursor:null,p_limit:1};
 let ready=false;
 for(let attempt=0;attempt<20;attempt++){
  const response=await post('/rest/v1/rpc/tl03_documents_query',anon,probe,manager.token);
  if(response.ok){ready=true;break;}
  assert.equal(response.body?.code,'PGRST202','Signed RPC readiness failed: '+response.status+' '+response.body?.code);
  await new Promise(r=>setTimeout(r,500));
 }
 assert.ok(ready,'PostgREST did not reload the isolated schema');
 for(let i=1;i<=54;i++){
  const fixture=fixtures[(i-1)%fixtures.length],id=randomUUID();
  const number='TOTAL-SIGNED-'+String(i).padStart(3,'0');
  const content={documentType:fixture.type,documentNumber:number,customerName:'Disposable QA',
   date:'2026-12-31',verifiedBy:reviewer.email,verifiedByEmail:reviewer.email,
   approvedBy:'qa-reviewer-two@example.test',approvedByEmail:'qa-reviewer-two@example.test',...fixture.content};
  const receipt=await rpc(manager.token,'tl03_document_save',saved(id,content,0));
  assert.equal(receipt.documentId,id);assert.equal(receipt.revision,1);
  docs.set(id,{content,expected:fixture.expected});
 }
 psql(`UPDATE public.tradelink_documents SET created_at=timestamptz '2026-11-01 00:00:00+00',
  updated_at=timestamptz '2026-11-01 00:00:00+00'+substr(document_number,14)::integer*interval '1 minute'
 WHERE document_number LIKE 'TOTAL-SIGNED-%';
 UPDATE public.tradelink_documents SET hidden_at=now(),hidden_by='${manager.actor}' WHERE document_number='TOTAL-SIGNED-054';`);
 const fingerprints=()=>psql("select md5(jsonb_agg(to_jsonb(d) order by d.id)::text) from public.tradelink_documents d; select md5(jsonb_agg(to_jsonb(e) order by e.event_id)::text) from public.tradelink_document_events e; select md5(jsonb_agg(to_jsonb(h) order by h.document_id,h.revision)::text) from private.tradelink_document_revision_snapshots h; select md5(pg_get_functiondef('private.tl03_guard_document_visibility()'::regprocedure)); select md5(pg_get_functiondef('private.tl03_save(uuid,uuid,bigint,text,jsonb,text)'::regprocedure)); select md5(jsonb_agg(to_jsonb(p) order by p.polname)::text) from pg_policy p where polrelid='public.tradelink_documents'::regclass;");
 const beforeFingerprint=fingerprints();
 const mgr=client(manager),peer=client(viewer),assigned=client(reviewer);
 const baseline=new Map();
 for(const lane of [mgr,peer,assigned]){
  const first=await lane.c.searchPage(queryArgs);
  const next=await lane.c.searchPage({...queryArgs,cursor:first.nextCursor});
  baseline.set(lane,[first,next]);
 }
 psql(sql('supabase/migrations/20261231060941_cp_tl_list_total_01.sql'));
 assert.equal(fingerprints(),beforeFingerprint,'Migration modified disposable operational data');
 let firstManager,firstViewer,firstReviewer;
 for(const lane of [mgr,peer,assigned]){
  lane.calls.length=0;
  const first=await lane.c.searchPage(queryArgs);
  const next=await lane.c.searchPage({...queryArgs,cursor:first.nextCursor});
  assert.deepEqual(lane.calls,['tl03_documents_query','tl03_documents_query']);
  assert.deepEqual(strip(first),baseline.get(lane)[0]);
  assert.deepEqual(strip(next),baseline.get(lane)[1]);
  assert.equal(new Set([...first.rows,...next.rows].map(r=>r.documentId)).size,lane===mgr?54:53);
  for(const row of [...first.rows,...next.rows])assert.deepEqual(row.commercialTotal,docs.get(row.documentId).expected);
  if(lane===mgr)firstManager=first;else if(lane===peer)firstViewer=first;else firstReviewer=first;
 }
 assert.ok(firstManager.rows.some(r=>r.hidden)&&!firstViewer.rows.some(r=>r.hidden));
 assert.ok(firstReviewer.rows.some(r=>r.assignedStage==='primary')&&!firstReviewer.rows.some(r=>r.hidden),'Signed assigned reviewer fixture incorrect');
 const filtered=await mgr.c.searchPage({...queryArgs,documentType:'esi'});
 assert.ok(filtered.rows.length>0&&filtered.rows.every(r=>r.documentType==='esi'));
 for(const row of filtered.rows)assert.deepEqual(row.commercialTotal,docs.get(row.documentId).expected);
 // Ensure actual printable quotation/ESI totals match the new signed text.
 browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 const outputPage=await browser.newPage();
 const printable=[...docs].filter(([,d])=>d.expected&&d.content.documentType!=='po').slice(0,7);
 for(const [id,fixture] of printable){
  const record=await rpc(manager.token,'tl03_document_read',{p_board_id:board,p_document_id:id});
  assert.deepEqual(record.commercialTotal,fixture.expected);
  const amount=formatTradeLinkAmount(calculateTradeLinkAmounts(record.content).total);
  assert.equal(amount.replaceAll(',',''),fixture.expected.amount);
  await outputPage.setContent(renderTradeLinkSavedDocumentOutput(record,workspace,id));
  const printed=(await outputPage.locator('.tl-official-grand dd').last().textContent()).replace(/\s/g,'');
  assert.equal(printed,record.document_type==='quotation'&&fixture.expected.currency==='PHP'?'₱'+amount:amount+fixture.expected.currency);
 }
 await outputPage.close();
 // Existing user-facing list markup and CSS are tested with actual signed rows.
 const css=sql('frontend/apsyntra-styles.bundle.css');
 for(const [lane,canManage,canReview] of [[mgr,true,false],[peer,false,false],[assigned,false,true]]){
  for(const [width,height] of [[1440,900],[390,844]]){
   const context=await browser.newContext({viewport:{width,height},hasTouch:width<500,isMobile:width<500});
   const page=await context.newPage();
   for(const theme of ['light','dark']){
    lane.calls.length=0;
    const result=await lane.c.searchPage(queryArgs);
    assert.deepEqual(lane.calls,['tl03_documents_query']);
    const filters={...initialTradeLinkDraftListFilters(),...queryArgs};
    const view={...initialTradeLinkDraftView(),status:'AUTHORIZED_READ',sharedVisibility:true,rows:result.rows,listFilters:filters,
     listPage:{server:true,appliedFilters:filters,pageIndex:0,totalCount:result.totalCount,history:[],limit:50,cursor:null,nextCursor:result.nextCursor,hasMore:result.hasMore}};
    await page.setContent('<html data-aps-monday-theme="'+theme+'"><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><div id="app">'+renderTradeLinkApplication({detail,section:'documents',workspaceId:workspace,draftView:view,canManage,canReview,canCreate:canManage})+'</div></body></html>');
    await page.addStyleTag({content:css});
    assert.equal(await page.evaluate(()=>window.innerWidth),width,'Rendered layout viewport must match the configured desktop/mobile width');
    const header=page.locator('th.tl-ref-total-amount');
    assert.equal(await header.textContent(),'Total Amount');
    assert.equal(await header.evaluate(el=>el.previousElementSibling.textContent),'Last updated');
    const rows=page.locator('[data-tradelink-domain-record]');
    assert.equal(await rows.count(),result.rows.length);
    for(let i=0;i<result.rows.length;i++){
     const row=result.rows[i],cell=rows.nth(i).locator('td.tl-ref-total-amount');
     assert.equal(await cell.textContent(),formatTradeLinkCommercialTotal(row.documentType,row.commercialTotal));
     assert.ok(await cell.evaluate(el=>el.previousElementSibling.classList.contains('tl-ref-updated-at')));
    }
    const geometry=await page.locator('.tl-records-scroll').evaluate(el=>({width:el.clientWidth,total:el.scrollWidth}));
    assert.ok(geometry.width>0&&geometry.total>=geometry.width);
    if(width<500)assert.ok(geometry.total>geometry.width,'Mobile table must remain horizontally scrollable');
    // Test the actual fixed-table geometry, not just the DOM label. A stale
    // stylesheet must also retain the width hint on the header during rollout.
    async function checkAmountGeometry(expectedWidth,{maxWidth=expectedWidth+20,rightAligned=true,large=true}={}){
     const layout=await page.locator('.tl-records-scroll').evaluate((scroll,{expectedWidth,maxWidth,rightAligned,large})=>{
      const table=scroll.querySelector('table'),head=table.querySelector('th.tl-ref-total-amount');
      scroll.scrollLeft+=head.getBoundingClientRect().left-scroll.getBoundingClientRect().left-Math.max(0,(scroll.clientWidth-head.getBoundingClientRect().width)/2);
      const rect=el=>el.getBoundingClientRect();
      const ranges=el=>{const range=document.createRange();range.selectNodeContents(el);return [...range.getClientRects()];};
      const inside=cell=>ranges(cell).every(r=>r.left>=rect(cell).left-1&&r.right<=rect(cell).right+1);
      const rightEdge=cell=>rect(cell).right-parseFloat(getComputedStyle(cell).paddingRight);
      const aligned=cell=>getComputedStyle(cell).textAlign==='right'&&Math.abs(Math.max(...ranges(cell).map(r=>r.right))-rightEdge(cell))<=2;
      const h=rect(head),prev=rect(head.previousElementSibling),next=rect(head.nextElementSibling),clip=rect(scroll);
      const rowChecks=[...table.querySelectorAll('tbody tr:not([hidden])')].map(row=>{
       const cell=row.querySelector('.tl-ref-total-amount'),status=cell.nextElementSibling;
       const c=rect(cell),s=rect(status);
       const allHeaderCells=[...head.closest('tr').cells],allBodyCells=[...row.cells];
       const columnsAligned=allHeaderCells.length===allBodyCells.length&&allBodyCells.every((item,index)=>{const a=rect(item),b=rect(allHeaderCells[index]);return Math.abs(a.left-b.left)<1&&Math.abs(a.right-b.right)<1&&(!allBodyCells[index+1]||a.right<=rect(allBodyCells[index+1]).left+1);});
       return {width:c.width,columnsAligned,headerAligned:Math.abs(c.left-h.left)<1&&Math.abs(c.right-h.right)<1,contained:inside(cell)&&c.right<=s.left+1,aligned:!rightAligned||aligned(cell)};
      });
      const sample=table.querySelector('tbody tr:not([hidden]) .tl-ref-total-amount');
      const original=sample.textContent;
      sample.textContent='9,999,999.99\u00a0PHP';
      const typicalFits=inside(sample)&&ranges(sample).length===1&&(!rightAligned||aligned(sample));
      sample.textContent='999,999,999,999,999,999,999.99\u00a0USD';
      const largeFits=!large||(inside(sample)&&(!rightAligned||aligned(sample)));sample.textContent=original;
      return {scrolled:scroll.scrollLeft,headerWidth:h.width,prevRight:prev.right,headLeft:h.left,
       headRight:h.right,nextLeft:next.left,headerVisible:h.left>=clip.left-1&&h.right<=clip.right+1,
       titleFits:inside(head),headingAligned:!rightAligned||aligned(head),rows:rowChecks.every(r=>r.width>=expectedWidth&&(maxWidth===null||r.width<=maxWidth)&&r.columnsAligned&&r.headerAligned&&r.contained&&r.aligned),rowFailure:rowChecks.find(r=>!r.columnsAligned||!r.headerAligned||!r.contained||!r.aligned),typicalFits,largeFits};
     },{expectedWidth,maxWidth,rightAligned,large});
     assert.ok(layout.headerWidth>=expectedWidth&&(maxWidth===null||layout.headerWidth<=maxWidth)&&layout.prevRight<=layout.headLeft+1&&layout.headRight<=layout.nextLeft+1,JSON.stringify(layout));
     assert.ok(layout.titleFits&&layout.headingAligned&&layout.rows&&layout.typicalFits&&layout.largeFits,JSON.stringify(layout));
     if(width<500)assert.ok(layout.scrolled>0&&layout.headerVisible,JSON.stringify(layout));
     return layout.headerWidth;
    }
    const compactWidth=await checkAmountGeometry(160);
    // The previous live stylesheet remains safe while a tab refreshes. Verify
    // real geometry on the same mounted table before and after the CSS swap.
    const previousCSS=css.replace(/ min-width:1620px;\s*table-layout:fixed;/,' min-width:1708px; table-layout:fixed;').replace(/(\.tl-reference-portal \.tl-document-repository \.tl-records-table \.tl-ref-total-amount\{\s*width:)160px;(\s*min-width:)160px;/,(_match,first,second)=>first+'248px;'+second+'248px;').replace(/\.tl-reference-portal \.tl-document-repository \.tl-records-table\[data-tl-repository-no-(?:selection|visibility)\](?:\[data-tl-repository-no-visibility\])?\{[^}]*\}\s*/g,'').replace(/\.tl-reference-portal \.tl-document-repository \.tl-records-table thead th\.tl-ref-total-amount,\s*\.tl-reference-portal \.tl-document-repository \.tl-records-table tbody td\.tl-ref-total-amount\{[^}]*\}/,'');
    const oldStyle=await page.addStyleTag({content:previousCSS});
    await page.locator('head style').first().evaluate(el=>el.disabled=true);
    const previousWidth=await checkAmountGeometry(248,{maxWidth:null,rightAligned:false});
    await oldStyle.evaluate(el=>el.remove());
    await page.locator('head style').first().evaluate(el=>el.disabled=false);
    await checkAmountGeometry(160);
    console.log('TL compact column geometry',JSON.stringify({role:canManage?'manager':canReview?'reviewer':'user',width,theme,previousWidth,compactWidth}));
    assert.deepEqual(lane.calls,['tl03_documents_query'],'Rendering must not add per-row signed reads');
   }
   await context.close();
  }
 }
 const [oldId,old]=[...docs][0];
 const beforeRead=await rpc(manager.token,'tl03_document_read',{p_board_id:board,p_document_id:oldId});
 const beforeHistory=await rpc(manager.token,'tl03_document_revision_bundle',{p_board_id:board,p_document_id:oldId,p_revision:1});
 const revised={...old.content,currency:'USD',vatType:'exempt',discountType:'fixed',discountValue:0,items:[item(2,123.45)]};
 const receipt=await rpc(manager.token,'tl03_document_save',saved(oldId,revised,1));
 assert.equal(receipt.revision,2);
 const refreshed=await mgr.c.searchPage(queryArgs);
 assert.equal(refreshed.rows[0].documentId,oldId);
 assert.deepEqual(refreshed.rows[0].commercialTotal,{currency:'USD',amount:'246.90'});
 const afterRead=await rpc(manager.token,'tl03_document_read',{p_board_id:board,p_document_id:oldId});
 assert.equal(afterRead.created_at,beforeRead.created_at);
 assert.equal(afterRead.revision,2);
 assert.deepEqual(afterRead.commercialTotal,refreshed.rows[0].commercialTotal);
 const retry=await rpc(manager.token,'tl03_document_save',saved(oldId,revised,2));
 assert.equal(retry.idempotent,true);
 assert.deepEqual(await mgr.c.searchPage(queryArgs),refreshed);
 const racePayloads=[{...revised,items:[item(2,100)]},{...revised,items:[item(2,111)]}];
 const outcomes=await Promise.all(racePayloads.map(content=>post('/rest/v1/rpc/tl03_document_save',anon,saved(oldId,content,2),manager.token)));
 const winner=outcomes.findIndex(result=>result.ok);
 assert.equal(outcomes.filter(result=>result.ok).length,1,'Exactly one signed competing revision must succeed');
 assert.equal(outcomes[1-winner].body?.code,'PT409','Competing stale signed revision must be rejected');
 const raceRead=await rpc(manager.token,'tl03_document_read',{p_board_id:board,p_document_id:oldId});
 assert.equal(raceRead.revision,3);
 assert.deepEqual(raceRead.content,racePayloads[winner]);
 assert.deepEqual(raceRead.commercialTotal,{currency:'USD',amount:winner===0?'200.00':'222.00'});
 const latest=await mgr.c.searchPage(queryArgs);
 assert.equal(latest.rows[0].documentId,oldId);
 assert.deepEqual(latest.rows[0].commercialTotal,raceRead.commercialTotal);
 const afterHistory=await rpc(manager.token,'tl03_document_revision_bundle',{p_board_id:board,p_document_id:oldId,p_revision:1});
 assert.deepEqual(afterHistory.selected,beforeHistory.selected,'Old stored revision was overwritten by derived projection');
 assert.equal(afterHistory.currentRevision,3);
 const state=psql(`SELECT jsonb_build_object('derived',(SELECT count(*) FROM private.tl03_document_commercial_totals WHERE document_id='${oldId}' AND document_revision=3),'history',(SELECT count(*) FROM private.tradelink_document_revision_snapshots WHERE document_id='${oldId}'),'events',(SELECT count(*) FROM public.tradelink_document_events WHERE document_id='${oldId}'));`);
 assert.match(state,/"derived": 1/);assert.match(state,/"history": 3/);assert.match(state,/"events": 3/);
 const direct=await fetch(api+'/rest/v1/tl03_document_commercial_totals?select=*',{headers:{apikey:anon,Authorization:'Bearer '+viewer.token,'Accept-Profile':'private'}});
 assert.ok(!direct.ok,'Private derived table unexpectedly exposed as a REST API');
 const request={p_board_id:board,p_search:'TOTAL-SIGNED-',p_document_type:'all',p_workflow_state:'all',p_archive_mode:'all',p_visibility_mode:'all',p_updated_from:null,p_updated_to:null,p_sort_by:'updatedAt',p_sort_direction:'desc',p_cursor:null,p_limit:50};
 const foreignDenied=await post('/rest/v1/rpc/tl03_documents_query',anon,request,foreign.token);
 assert.ok([401,403].includes(foreignDenied.status),'Foreign signed actor was not denied');
 const anonymous=await post('/rest/v1/rpc/tl03_documents_query',anon,request);
 assert.ok(!anonymous.ok,'Anonymous query unexpectedly passed');
 // revoke the disposable session, then retry its still-signed bearer.
 const claims=JSON.parse(Buffer.from(viewer.token.split('.')[1],'base64url').toString('utf8'));
 assert.ok(/^[0-9a-f-]{36}$/.test(claims.session_id));
 psql("DELETE FROM auth.sessions WHERE id='"+claims.session_id+"';");
 const revoked=await post('/rest/v1/rpc/tl03_documents_query',anon,request,viewer.token);
 assert.ok([401,403].includes(revoked.status),'Revoked signed session unexpectedly passed');
 console.log('SIGNED PASS: real GoTrue manager, ordinary User and assigned reviewer; 54/53 visible results, exact old envelope plus totals, one signed read/page, printed totals, 12 desktop/mobile-size light/dark layouts with exact viewport, revised No.1, no-op and concurrent stale write; immutable history and foreign/anonymous/revoked denials.');
}finally{await browser?.close();}
