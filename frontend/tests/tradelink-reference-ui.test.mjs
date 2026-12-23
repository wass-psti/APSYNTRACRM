/** CP-TL-03D reference-led UI acceptance: presentation-only, never API activation. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {TRADELINK_BOARD_ID} from '../tradelink-board-items.js';
import {renderTradeLinkApplication,TRADELINK_SOURCE_MODULES} from '../tradelink-application.js';
import {renderTradeLinkDraftWorkspace,initialTradeLinkDraftView,parseTradeLinkDraftForm} from '../tradelink-draft-workspace.js';
import {TL03_DOMAIN_READS_ENABLED,TL03_DOMAIN_WRITES_ENABLED} from '../tradelink-domain-client.js';
const signedWorkspace='00000000-0000-4000-8000-000000000001';
const detail={board:{id:TRADELINK_BOARD_ID,workspace_id:signedWorkspace,
 name:'TradeLink',status:'active',description:'[APSYNTRA:MODULE:tradelink:v1]'},
 groups:[],items:[],columns:[]};
const draft=(type,values=null)=>renderTradeLinkDraftWorkspace({
 detail,workspaceId:signedWorkspace,canManage:true,
 view:{...initialTradeLinkDraftView(type),
  ...(values?{formValues:{documentType:type,...values}}:{})}
});

test('reference portal is scoped to the genuine signed TradeLink board and uses working routes',()=>{
 const html=renderTradeLinkApplication({
  detail,workspaceId:signedWorkspace,section:'drafts',
  draftView:initialTradeLinkDraftView('quotation'),canManage:true
 });
 assert.match(html,/class="aps-tradelink-app tl-reference-portal"/);
 assert.match(html,/class="tl-reference-topbar"/);
 assert.match(html,/TradeLink<\/strong><small>PORTAL<\/small>/);
 assert.match(html,/aria-label="TradeLink actions"/);
 assert.match(html,/Create New/);
 assert.match(html,/All Documents/);
 assert.match(html,/href="#\/tradelink\/documents"/);
 assert.match(html,/<a data-tl-tab="manual" href="#\/tradelink\/manual"/);
 assert.doesNotMatch(html,/<details class="tl-reference-manual">/);
 assert.doesNotMatch(html,/Disaster Recovery|tl-reference-unavailable/);
 assert.doesNotMatch(html,/Signed workspace<\/div>|tl-reference-workspace/);
 assert.doesNotMatch(html,/(?:Save successful|Draft saved \d|PDF generated)/);
 const foreign=renderTradeLinkApplication({detail,
  workspaceId:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',section:'drafts'});
 assert.match(foreign,/signed workspace access is unavailable/);
 assert.doesNotMatch(foreign,/data-tradelink-draft-form/);
});

test('all six modules use screenshot-led document cards, accessible tabs and no false write actions',()=>{
 assert.equal(TRADELINK_SOURCE_MODULES.length,6);
 const titles={
  esi:'Electronic Sales Invoice',packing:'Packing List',
  delivery:'Delivery Receipt',
  payment:'Electronic Payment Acknowledgement Receipt',
  quotation:'Quotation',po:'Purchase Order to Suppliers'
 };
 for(const module of TRADELINK_SOURCE_MODULES){
  const html=draft(module.key);
  assert.ok(html.includes(titles[module.key]),module.key);
  assert.ok(html.includes('<option value="'+module.key+'" selected>'),module.key);
  assert.match(html,/class="tl-reference-document-topcard"/);
  assert.match(html,/class="tl-reference-document-tabs"/);
  assert.equal((html.match(/href="#\/tradelink\/drafts\//g)||[]).length,6);
  assert.match(html,/aria-current="page"/);
  assert.match(html,/<select name="documentType" tabindex="-1" aria-hidden="true"/);
  assert.match(html,/Document Information/);
  assert.match(html,module.key==='po'?/Supplier Information/:/Client Information/);
  assert.match(html,/Terms &amp; Conditions/);
  assert.match(html,/name="documentNumber"/);
  assert.match(html,/data-action="tradelink-draft-submit"/);
  assert.match(html,/data-action="tradelink-draft-clear"/);
  assert.match(html,/Print PDF<\/button>/);
  assert.match(html,/title="PDF printing is available only after all required reviewers approve"/);
  assert.match(html,/data-action="tradelink-draft-submit"/);
  assert.match(html,/No PDF, approval or document is generated/);
  assert.equal(TL03_DOMAIN_READS_ENABLED,true);
  assert.equal(TL03_DOMAIN_WRITES_ENABLED,true);
 }
});

test('reference items, financial previews and workflow fields preserve module-specific requirements',()=>{
 const expected={
  esi:['lineDescription','customerTin','verifiedBy','approvedBy'],
  packing:['lineDescription','referenceNumber','lineQuantity'],
  delivery:['lineSerialNumber','checkedBy','deliveredBy'],
  payment:['cashAmount','chequeAmount','receivedBy','verifiedBy'],
  quotation:['validity','deliveryCommitment','paymentTerms','approvedBy'],
  po:['targetDeliveryDate','paymentTerms','verifiedBy','approvedBy']
 };
 for(const [type,fields] of Object.entries(expected)){
  const html=draft(type);
  for(const key of fields)assert.ok(html.includes('name="'+key+'"'),type+':'+key);
  assert.equal(html.includes('data-tradelink-draft-finance'),['esi','quotation','po'].includes(type));
  assert.equal(html.includes('class="tl-draft-lines tl-reference-items"'),type!=='payment');
 }
});

test('disabled signed listing follows main editor and must not display synthetic rows',()=>{
 const html=draft('quotation');
 assert.match(html,/tl-reference-document-topcard/);
 assert.doesNotMatch(html,/tl-reference-list-details/);
 assert.match(html,/data-action="tradelink-draft-submit"/);
 assert.doesNotMatch(html,/data-action="tradelink-draft-refresh"/);
 assert.doesNotMatch(html,/No authorized TradeLink Draft records have been loaded/);
 assert.doesNotMatch(html,/current signed, authorized response \(maximum 50 records\)/);
});

test('untrusted local fields are escaped and existing draft parser remains authoritative',()=>{
 const html=draft('quotation',{customerName:'"><img src=x onerror=alert(1)>',
  remarks:'<script>alert(1)</script>'});
 assert.doesNotMatch(html,/<img src=x|<script>alert/);
 assert.match(html,/&lt;img/);
 assert.match(html,/&lt;script&gt;/);
 const fields=new Map([
  ['documentType','packing'],['documentNumber','PL-LOCAL-01'],
  ['customerName','Consignee'],['referenceNumber','REF-12'],
  ['verifiedBy','msenagan@watchdogautomation.com.ph'],['approvedBy','asenagan@watchdogautomation.com.ph'],
  ['lineDescription','Packed equipment'],['lineQuantity','2']
 ]);
 const envelope=parseTradeLinkDraftForm({get:key=>fields.get(key)||''},{lineId:()=> 'line1'});
 assert.equal(envelope.documentType,'packing');
 assert.equal(envelope.items.length,1);
 assert.equal(envelope.customerName,'Consignee');
});

test('CSS scope, responsive rules and reduced-motion behavior are bounded to TradeLink',()=>{
 const css=readFileSync('frontend/tradelink-reference-ui.css','utf8');
 const index=readFileSync('index.html','utf8');
 const app=readFileSync('frontend/tradelink-application.js','utf8');
 const draftSource=readFileSync('frontend/tradelink-draft-workspace.js','utf8');
 const manifest=readFileSync('scripts/priority5-style-manifest.mjs','utf8');
 assert.ok(index.includes('frontend/apsyntra-styles.bundle.css'));
 assert.ok(manifest.indexOf('frontend/tradelink-application.css')<
  manifest.indexOf('frontend/tradelink-reference-ui.css'));
 assert.match(css,/\.aps-tradelink-app\.tl-reference-portal/);
 assert.match(css,/\.tl-reference-portal \.tl-reference-topbar/);
 assert.match(css,/\.tl-reference-portal \.tl-app-nav\{\s*display:flex;flex-direction:row/);
 assert.match(css,/\.tl-reference-portal \.tl-reference-document-tabs a\.active/);
 assert.match(css,/@media\(max-width:1200px\)/);
 assert.match(css,/@media\(max-width:850px\)/);
 assert.match(css,/@media\(max-width:850px\)\{\s*\.tl-reference-portal \.tl-reference-overview,\s*\.tl-reference-portal \.tl-app-layout\{\s*width:calc\(100% - var\(--tl-shell-space\) - var\(--tl-shell-space\)\);\s*min-width:0;\s*box-sizing:border-box;/);
 assert.match(css,/@media\(max-width:620px\)/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
 assert.match(css,/summary:focus-visible/);
 assert.ok(css.includes('width:min(310px,calc(100vw - 24px))'));
 assert.ok(css.includes('max-height:min(560px,78vh)'));
 assert.ok(css.includes('grid-template-columns:minmax(0,1fr);align-content:start'));
 assert.match(css,/@media\(pointer:coarse\), \(max-width:520px\)\{[\s\S]*?min-height:44px;/);
 assert.ok(draftSource.includes('Revision history &amp; details'));
 assert.ok(draftSource.includes('Status updates require existing document management access'));
 assert.doesNotMatch(draftSource,/tl-reviewer-menu-actions/);

 assert.doesNotMatch(app,/Disaster Recovery|tl-reference-unavailable/);
 const shell=readFileSync('frontend/app.js','utf8');
 assert.match(shell,/root\.querySelector\('\.tl-reference-document-tabs a\.active'\)\?\.focus/);
 assert.doesNotMatch(draftSource,/localStorage|sessionStorage|indexedDB|service_role|sb_secret|fetch\(/);
 assert.doesNotMatch(app,/TL03_DOMAIN_(?:READS|WRITES)_ENABLED\s*=\s*true/);
});

test('reference split workspace omits duplicate board table and technical draft listing',()=>{
 const base={detail,workspaceId:signedWorkspace,canManage:true};
 const documents=renderTradeLinkApplication({...base,section:'documents',
  draftView:initialTradeLinkDraftView()});
 const draft=renderTradeLinkApplication({...base,section:'drafts',
  draftView:initialTradeLinkDraftView('quotation')});
 for(const html of [documents,draft]){
  assert.match(html,/<main class="tl-app-main">/);
  assert.doesNotMatch(html,/Authorized board projection|Signed Draft operations\. Uses/);
  assert.doesNotMatch(html,/tl-reference-workspace|Save enabled/);
  assert.match(html,/aria-label="TradeLink actions"/);
 }
 assert.match(documents,/<h2 id="tl-domain-repository-title">All Documents/);
 assert.doesNotMatch(documents,/Board updated|Document updated|Search board item titles/);
 assert.doesNotMatch(draft,/tl-reference-list-details|data-action="tradelink-draft-refresh"/);
 assert.match(draft,/data-action="tradelink-draft-submit"/);
 assert.match(draft,/data-action="tradelink-draft-submit"/);
 assert.doesNotMatch(draft,/Validate locally|Save enabled/);
 const source=readFileSync('frontend/app.js','utf8');
 assert.match(source,/if\(parts\[0\]==='tradelink'\)/);
 assert.match(source,/state\.tradeLinkSection=tradeLinkRoute\.section/);
 assert.match(source,/loadBoard\(TRADELINK_BOARD_ID,'tradelink',tradeLinkRoute\.draftType,tradeLinkRoute\.editId,tradeLinkContext\)/);
});

test('mobile portal navigation scrolls inside the TradeLink shell without widening the page',()=>{
 const css=readFileSync('frontend/tradelink-reference-ui.css','utf8');
 assert.match(css,/@media\(max-width:850px\)\{\s*\.tl-reference-portal\{overflow-x:clip;\}/);
 assert.match(css,/\.tl-reference-portal \.tl-reference-portal-links\{min-width:0;max-width:100%;\}/);
 assert.match(css,/\.tl-reference-portal \.tl-reference-portal-links\{overflow-x:auto;flex-wrap:nowrap;max-width:100%\}/);
});
