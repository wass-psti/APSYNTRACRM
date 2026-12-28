import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
 FUELTRACK_V3_ID,FUELTRACK_TABS,isFuelTrackV3ApplicationBoard,
 fuelTrackDashboardModel,fuelTrackHref,normalizeFuelTrackSection,renderFuelTrackV3Application,
 fuelTrackV3ApplicationView
} from '../fueltrack-v3-application.js';
import {workspaceApplicationsForNavigation} from '../workspace-application-routing.js';
import {WORK_MANAGEMENT_WORKSPACE_ID} from '../workspace-identity.js';

const BOARD=FUELTRACK_V3_ID;
const W='00000000-0000-4000-8000-000000000001';
const DATE='11111111-1111-4111-8111-111111111111';
const VOLUME='22222222-2222-4222-8222-222222222222';
const ITEM_A='33333333-3333-4333-8333-333333333333';
const ITEM_B='44444444-4444-4444-8444-444444444444';
function fixture(items=[]){
 return {
  board:{id:BOARD,name:'FuelTrack+ v3',status:'active',workspace_id:W,
   description:'[APSYNTRA:MODULE:fueltrack:v1] Fuel operations and reconciliation records.'},
  items,columns:[
   {id:DATE,name:'Event Date',data_type:'date',system_key:null,visible:true},
   {id:VOLUME,name:'Quantity Liters',data_type:'number',system_key:null,visible:true}
  ],values:[]
 };
}
const item=(id,title,status)=>({id,board_id:BOARD,title,status,created_at:'2026-11-01T00:00:00Z'});

test('only the canonical FuelTrack board in an active signed snapshot is eligible',()=>{
 const source=fixture();
 assert.equal(isFuelTrackV3ApplicationBoard(source.board),true);
 assert.equal(fuelTrackDashboardModel({...source,board:{...source.board,id:ITEM_A}}),null);
 assert.equal(fuelTrackDashboardModel({...source,board:{...source.board,status:'archived'}}),null);
 assert.equal(fuelTrackDashboardModel({...source,board:{...source.board,description:'unverified'}}),null);
 assert.equal(renderFuelTrackV3Application({detail:{board:{name:'FuelTrack+ v3'}}}).includes('unavailable'),true);
});

test('exact seven tabs and canonical application deep links',()=>{
 assert.deepEqual(FUELTRACK_TABS.map(t=>t.label),[
  'Dashboard','Analytics','All Requests','New Fuel Request','Approvals','LightFuels','Activity'
 ]);
 assert.equal(normalizeFuelTrackSection('untrusted'),'dashboard');
 assert.equal(fuelTrackHref('dashboard'),'#/fueltrack');
 assert.equal(fuelTrackHref('new-request'),'#/fueltrack/new-request');
 const markup=renderFuelTrackV3Application({detail:fixture(),section:'dashboard'});
 assert.equal((markup.match(/class="ft3-app-tab(?: is-active)?"/g)||[]).length,7);
 assert.equal((markup.match(/aria-current="page"/g)||[]).length,1);
 assert.match(markup,/FuelTrack\+/);
 assert.match(markup,/Board-only fallback · FuelTrack transaction access unverified/);
});

test('React screen projection preserves all seven routes and the legacy fallback',()=>{
 const screen=fuelTrackV3ApplicationView({detail:fixture(),section:'approvals',actorName:'FuelTrack Operator'});
 assert.equal(screen.available,true);
 assert.equal(screen.tabs.length,7);
 assert.equal(screen.tabs.filter(tab=>tab.active).length,1);
 assert.equal(screen.tabs.find(tab=>tab.active).href,'#/fueltrack/approvals');
 assert.match(screen.fallbackHtml,/aria-label="FuelTrack\+ v3 application"/);
 assert.match(screen.contentHtml,/Approval statistics and pending requests are unavailable/);
});

test('FuelTrack header distinguishes verified signed, loading, denial and Board fallback',()=>{
 const detail=fixture();
 const base=renderFuelTrackV3Application({detail});
 assert.match(base,/Board-only fallback · FuelTrack transaction access unverified/);
 const loading=renderFuelTrackV3Application({detail,backend:{busy:true}});
 assert.match(loading,/Checking signed FuelTrack access/);
 const denied=renderFuelTrackV3Application({detail,backend:{error:'Access denied'}});
 assert.match(denied,/Signed FuelTrack service unavailable/);
 assert.doesNotMatch(denied,/Verified signed FuelTrack operations/);
 const snapshot={status:'VERIFIED_READ',boardId:BOARD,workspaceId:W,
  role:'Admin',rows:[],summary:{total:0,submitted:0,approved:0,rejected:0,
   refuelingDone:0,completed:0}};
 const verified=renderFuelTrackV3Application({detail,backend:{snapshot}});
 assert.match(verified,/Verified signed FuelTrack operations · Admin/);
 assert.doesNotMatch(verified,/Board-only fallback/);
});
test('empty database stays empty and never borrows the 271 screenshot requests',()=>{
 const model=fuelTrackDashboardModel(fixture());
 assert.equal(model.count,0);
 assert.equal(model.volume,0);
 assert.deepEqual(model.status,{done:0,approved:0,pending:0,rejected:0,other:0});
 assert.deepEqual(model.recent,[]);
 const html=renderFuelTrackV3Application({detail:fixture()});
 assert.match(html,/No transactions on this board yet/);
 assert.match(html,/Vehicle rankings unavailable/);
 assert.match(html,/Financial ledger not connected/);
 assert.doesNotMatch(html,/41,074\.46|457\.08|271 total requests|257 total/i);
});

test('summary and recents use authorized rows, typed numeric quantities and date values',()=>{
 const d=fixture([item(ITEM_A,'AFA 2382','Done'),item(ITEM_B,'GAN 8289','Rejected')]);
 d.values=[
  {item_id:ITEM_A,column_id:DATE,value:'2026-11-08'},
  {item_id:ITEM_B,column_id:DATE,value:{date:'2026-11-09'}},
  {item_id:ITEM_A,column_id:VOLUME,value:'18.5'},
  {item_id:ITEM_B,column_id:VOLUME,value:{number:2}},
  {item_id:'55555555-5555-4555-8555-555555555555',column_id:VOLUME,value:99999}
 ];
 const model=fuelTrackDashboardModel(d);
 assert.equal(model.count,2);
 assert.equal(model.volume,20.5);
 assert.equal(model.status.done,1);
 assert.equal(model.status.rejected,1);
 assert.equal(model.recent[0].title,'GAN 8289');
 const html=renderFuelTrackV3Application({detail:d});
 assert.match(html,/20\.5 L/);
 assert.match(html,/AFA 2382/);
 assert.match(html,/GAN 8289/);
 assert.doesNotMatch(html,/99999/);
});

test('invalid or incomplete quantities must not produce fabricated aggregate totals',()=>{
 const d=fixture([item(ITEM_A,'One','Working'),item(ITEM_B,'Two','Approved')]);
 d.values=[{item_id:ITEM_A,column_id:VOLUME,value:'8.3'}];
 assert.equal(fuelTrackDashboardModel(d).volume,null);
 d.values.push({item_id:ITEM_B,column_id:VOLUME,value:'not-a-number'});
 assert.equal(fuelTrackDashboardModel(d).volume,null);
 assert.equal(fuelTrackDashboardModel(d).status.pending,1);
 assert.equal(fuelTrackDashboardModel(d).status.approved,1);
});

test('HTML and status from untrusted board records are escaped',()=>{
 const d=fixture([item(ITEM_A,'<img src=x onerror=alert(1)>','<script>')]);
 const html=renderFuelTrackV3Application({detail:d,actorName:'<Admin>'});
 assert.doesNotMatch(html,/<script>|<img src=x|<Admin>/);
 assert.match(html,/&lt;script&gt;/);
 assert.match(html,/&lt;Admin&gt;/);
});

test('unfinished tabs are navigation-ready without offering unauthorized writes',()=>{
 for(const section of FUELTRACK_TABS.filter(section=>!['dashboard','analytics','requests','new-request','approvals','lightfuels','activity'].includes(section.key))){
  const html=renderFuelTrackV3Application({detail:fixture(),section:section.key});
  assert.match(html,/not enabled|not yet integrated|will be connected|require|need verified/i);
  assert.doesNotMatch(html,/<form\b|type="submit"/i);
  assert.match(html,/Return to Dashboard/);
 }
});
test('FuelTrack opens from its standalone route while preserving its existing Board and data source',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 const index=readFileSync(new URL('../../index.html',import.meta.url),'utf8');
 assert.match(app,/workspaceApplicationsForNavigation\(state\.context\?\.workspace_id,state\.boards\)/);
 assert.equal(workspaceApplicationsForNavigation(WORK_MANAGEMENT_WORKSPACE_ID,[]).find(application=>application.id==='fueltrack')?.href,'#/fueltrack');
 assert.match(app,/if\(parts\[0\]==='fueltrack'\)/);
 assert.match(app,/db\.nativeApplicationBoardContext\('fueltrack-plus'\)/);
 assert.match(app,/loadBoard\(FUELTRACK_V3_ID,'fueltrack',null,null,fuelTrackContext\)/);
 assert.match(app,/fuelTrackV3ApplicationView\(options\)/);
 assert.match(app,/fuelTrackReactMarkup=fuelTrackReactScreen\.fallbackHtml/);
 assert.match(app,/if\(parts\[1\]===FUELTRACK_V3_ID\)/);
 assert.doesNotMatch(app,/key:'fueltrack',href:/);
 assert.match(app,/boardGrid\(state\.board/);
 assert.match(index,/fueltrack-v3-application\.css/);
});

test('Analytics is rendered by the signed application integration, not fabricated fallback data',async()=>{
 const {renderFuelTrackAnalytics}=await import('../fueltrack-v3-analytics.js');
 const html=renderFuelTrackV3Application({
  detail:fixture(),section:'analytics',analyticsRenderer:renderFuelTrackAnalytics,
  analyticsView:'odometer',analyticsRange:'week',analyticsMetric:'volume'
 });
 assert.match(html,/Odometer Monitoring/);
 assert.match(html,/No verified vehicle rankings/);
 assert.doesNotMatch(html,/NEXT FRONTEND MILESTONE/);
});

test('All Requests is mounted inside the signed FuelTrack application shell',async()=>{
 const {renderFuelTrackRequests}=await import('../fueltrack-v3-requests.js');
 const html=renderFuelTrackV3Application({
  detail:fixture(),section:'requests',
  requestsRenderer:renderFuelTrackRequests,requestsFilters:{status:'done'}
 });
 assert.match(html,/All Requests/);
 assert.match(html,/Request Log/);
 assert.match(html,/ft3-request-filter/);
 assert.doesNotMatch(html,/NEXT FRONTEND MILESTONE/);
 assert.equal((html.match(/class="ft3-app-tab(?: is-active)?"/g)||[]).length,7);
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 assert.match(app,/requestsRenderer:renderFuelTrackRequests/);
 assert.match(app,/fuelTrackRequestReady\(\)/);
 assert.match(app,/case 'ft3-request-expand'/);
 assert.match(app,/db\.allowed\(boardId,'view'\)/);
});

test('New Fuel Request exposes two distinct reference modes without fabricated catalogs or writes',()=>{
 const html=renderFuelTrackV3Application({detail:fixture(),section:'new-request'});
 assert.match(html,/Select Refuel Type/);
 assert.match(html,/Vehicle Fuel/);
 assert.match(html,/Container Refill/);
 for(const field of ['Plate Number','Vehicle Owner','Odometer Reading',
  'Origin','Destination','Distance (km)','Number of Containers','Responsible Person',
  'Purpose','Receipt Photo'])assert.ok(html.includes(field),field);
 assert.match(html,/id="ft3-mode-vehicle" value="vehicle" checked/);
 assert.match(html,/id="ft3-mode-container" value="container"/);
 for(const id of ['ft3-plate','ft3-owner','ft3-quantity','ft3-responsible']){
  assert.match(html,new RegExp('<select id="'+id+'"[^>]*aria-required="true"'));
  assert.doesNotMatch(html,new RegExp('<select id="'+id+'"[^>]* disabled'));
 }
 assert.match(html,/id="ft3-custom-count"/);
 assert.match(html,/value="custom">Custom number of containers/);
 assert.match(html,/<button[^>]*disabled[^>]*>Submit for Approval — connect signed service first<\/button>/);
 assert.match(html,/Requests cannot be saved until the connection succeeds/i);
 assert.match(html,/data-action="ft3-retry-backend"/);
 assert.doesNotMatch(html,/<form\b|data-action="[^"]*submit|\bfetch\(/i);
});

test('FuelTrack module roles enable domain workflows without generic Board edit permission',()=>{
 const summary={total:1,submitted:1,approved:0,rejected:0,refuelingDone:0,completed:0,
  approvedToday:0,rejectedToday:0,decisionsToday:0,pendingCount:1,
  activeQueue:1,completedToday:0,overdueCount:0};
 const request={id:'55555555-5555-4555-8555-555555555555',kind:'vehicle',
  details:{plate:'GAN 8289'},state:'submitted',revision:1,
  requestor_name:'Requester',created_at:'2026-11-10T00:00:00Z'};
 const userSnapshot={status:'VERIFIED_READ',boardId:BOARD,workspaceId:W,
  role:'User',rows:[request],summary};
 const userForm=renderFuelTrackV3Application({detail:fixture(),section:'new-request',
  backend:{snapshot:userSnapshot,editable:false}});
 assert.match(userForm,/id="ft3-new-request-form"/);
 assert.match(userForm,/<button type="submit" class="ft3-new-submit" aria-describedby/);
 assert.doesNotMatch(userForm,/Submit for Approval — unavailable/);
 const adminSnapshot={...userSnapshot,role:'Admin',rows:[{...request,state:'submitted'}]};
 const approvals=renderFuelTrackV3Application({detail:fixture(),section:'approvals',
  backend:{snapshot:adminSnapshot,editable:false}});
 assert.match(approvals,/data-action="ft3-approve"/);
 assert.match(approvals,/data-action="ft3-reject"/);
 const refueled={...adminSnapshot,rows:[{...request,state:'approved'}],
  summary:{...summary,submitted:0,approved:1,pendingCount:0}};
 const light=renderFuelTrackV3Application({detail:fixture(),section:'lightfuels',
  backend:{snapshot:refueled,editable:false}});
 assert.match(light,/data-action="ft3-mark-refueled"/);
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 assert.doesNotMatch(app,/state\.edit!==true\|\|state\.fuelTrackBackendBusy/);
 assert.doesNotMatch(app,/state\.edit!==true\|\|snapshot\?\.role/);
 assert.match(app,/case 'ft3-retry-backend'/);
});
test('supplied FuelTrack reference options preserve exact distinct labels and reuse personnel options',async()=>{
 const {FUELTRACK_PLATE_OPTIONS,FUELTRACK_PERSON_OPTIONS,FUELTRACK_CONTAINER_OPTIONS}=
  await import('../fueltrack-v3-reference-options.js');
 assert.equal(FUELTRACK_PLATE_OPTIONS.length,38);
 assert.equal(FUELTRACK_PERSON_OPTIONS.length,38);
 assert.equal(new Set(FUELTRACK_PLATE_OPTIONS).size,38);
 assert.equal(new Set(FUELTRACK_PERSON_OPTIONS).size,38);
 assert.ok(FUELTRACK_PLATE_OPTIONS.includes('G41 000'));
 assert.ok(FUELTRACK_PLATE_OPTIONS.includes('G41 OOO'));
 assert.ok(FUELTRACK_PERSON_OPTIONS.includes('Lex Mariun B. Señagan'));
 assert.deepEqual(FUELTRACK_CONTAINER_OPTIONS,[1,2,3,4,5,6,7,8,9,10]);
 const html=renderFuelTrackV3Application({detail:fixture(),section:'new-request'});
 for(const person of FUELTRACK_PERSON_OPTIONS){
  const safe=person.replaceAll('&','&amp;').replaceAll('<','&lt;')
   .replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
  assert.equal(html.split('>'+safe+'</option>').length-1,2);
 }
 for(const plate of FUELTRACK_PLATE_OPTIONS)assert.ok(html.includes('>'+plate+'</option>'));
});

test('Approvals reference is mounted while decision statistics fail closed',()=>{
 const html=renderFuelTrackV3Application({detail:fixture(),section:'approvals'});
 for(const label of ['Approved today','Rejected today','Decisions today','Approval rate',
  'Newest submissions first','Refresh'])
  assert.ok(html.includes(label),label);
 assert.doesNotMatch(html,/Queue options|>Newest<|>Oldest<|>Urgency<|>Name</);
 assert.equal((html.match(/<button[^>]*disabled/g)||[]).length,0);
 assert.match(html,/Approval statistics and pending requests are unavailable/);
 assert.doesNotMatch(html,/All clear!|100%|0 pending review/);
 assert.match(html,/data-action="refresh-board"/);
 assert.doesNotMatch(html,/Delegate|Delegation/);
 assert.doesNotMatch(html,/data-action="ft3-approve"|data-action="ft3-reject"/);
});

test('LightFuels route has reference sections but never infers transactional queue from board items',()=>{
 const html=renderFuelTrackV3Application({detail:fixture(),section:'lightfuels'});
 for(const title of ['LightFuels','Fuel attendant reminder','Active Queue',
  'Completed Today','Total Processed','Recently Completed','Refueling workflow requirements',
  'Mark as Refueling Done','Enter Refueling & Receipt Details'])
  assert.ok(html.includes(title),title);
 assert.match(html,/data-action="refresh-board"/);
 assert.match(html,/signed LightFuels queue and refueling workflow are not connected/);
 assert.doesNotMatch(html,/8 in queue|257 processed|All clear!|data-action="ft3-refuel/);
});

test('Activity route renders signed audit reference and no fabricated Monday event totals',()=>{
 const html=renderFuelTrackV3Application({detail:fixture(),section:'activity'});
 for(const field of ['Today’s Pulse','Hourly Activity','Submitted','Approved',
   'Rejected','Completed','Search activity','Audit Export'])
  assert.ok(html.includes(field),field);
 assert.match(html,/ft3-activity-refresh/);
 assert.match(html,/signed FuelTrack module Admin session is required/i);
 assert.doesNotMatch(html,/30 events tracked|5 approved|25 completed|3 events today/);
 assert.match(html,/data-action="ft3-activity-export" disabled/);
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 assert.match(app,/if\(native\.role!=='Admin'\)/);
 assert.match(app,/fuelTrackActivityError='';/);
 assert.match(app,/\.audit\(\{limit:200\}\)/);
 assert.doesNotMatch(app,/db\.rpc\('list_module_activity'/);
 assert.match(app,/case 'ft3-activity-export'/);
});

test('signed LightFuels mounts two-step refueling dialog for Admin and request owners',()=>{
 const id='55555555-5555-4555-8555-555555555555';
 const summary={total:1,submitted:0,approved:1,rejected:0,refuelingDone:0,completed:0,
  approvedToday:0,rejectedToday:0,decisionsToday:0,pendingCount:0,
  activeQueue:1,completedToday:0,overdueCount:0};
 const record={id,kind:'vehicle',details:{plate:'GAN 8289'},requested_by:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',state:'approved',
  revision:3,requestor_name:'Requester',created_at:'2026-11-10T16:50:14Z'};
 const snapshot={status:'VERIFIED_READ',boardId:BOARD,workspaceId:W,role:'Admin',
  rows:[record],summary};
 const dialog={id,stage:'confirm'};
 const confirm=renderFuelTrackV3Application({detail:fixture(),section:'lightfuels',
  backend:{snapshot,refuelingDialog:dialog}});
 assert.match(confirm,/role="dialog" aria-modal="true"/);
 assert.match(confirm,/data-action="ft3-refuel-confirm"/);
 assert.doesNotMatch(confirm,/data-ft3-receipt=/);
 const next={...snapshot,rows:[{...record,state:'refueling_done',revision:4}],
  summary:{...summary,approved:0,refuelingDone:1}};
 const detail=renderFuelTrackV3Application({detail:fixture(),section:'lightfuels',
  backend:{snapshot:next,refuelingDialog:{id,stage:'details'}}});
 assert.match(detail,/id="ft3-refuel-details-form"/);
 assert.match(detail,/Receipt \/ Photo/);
 assert.match(detail,/Save & Complete/);
 const userSnapshot={...snapshot,role:'User',rows:[{...record,is_mine:true}],
  myRows:[{...record,is_mine:true}],personalSummary:summary,
  sharedSummaryStatus:'VERIFIED_SHARED_SUMMARY_READ'};
 const user=renderFuelTrackV3Application({detail:fixture(),section:'lightfuels',
  backend:{snapshot:userSnapshot,refuelingDialog:dialog}});
 assert.match(user,/role="dialog" aria-modal="true"/);
 assert.match(user,/data-action="ft3-refuel-confirm"/);
 assert.match(user,/My refueling requests/);
 const userScreen=fuelTrackV3ApplicationView({detail:fixture(),section:'lightfuels',
  backend:{snapshot:userSnapshot,refuelingDialog:dialog}});
 assert.equal(userScreen.lightFuelsActionsEnabled,true);
 assert.equal(userScreen.lightFuelsDeleteEnabled,false);
 const userDeleteState=fuelTrackV3ApplicationView({detail:fixture(),section:'lightfuels',backend:{snapshot:userSnapshot,
  deleteSelectedIds:[record.id],deleteConfirm:{ids:[record.id]},deleteCleanupPaths:['fueltrack/receipts/test.png']}});
 assert.deepEqual(userDeleteState.deleteSelectedIds,[]);
 assert.equal(userDeleteState.deleteConfirm,null);
 assert.deepEqual(userDeleteState.deleteCleanupPaths,[]);
 const adminScreen=fuelTrackV3ApplicationView({detail:fixture(),section:'lightfuels',backend:{snapshot}});
 assert.equal(adminScreen.lightFuelsDeleteEnabled,true);
});

test('legacy FuelTrack board renderer remains bound to the existing application module', async () => {
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 const binding=app.match(/import\s*\{([^}]+)\}\s*from\s*['"]\.\/fueltrack-v3-ui\.js[^'"]*['"]/);
 assert.ok(binding,'FuelTrack facade import missing');
 assert.ok(binding[1].split(',').map(name=>name.trim()).includes('renderFuelTrackV3Application'),
  'retained board rendering branch must have a lexical renderer binding');
 const facade=await import('../fueltrack-v3-ui.js');
 assert.equal(typeof facade.renderFuelTrackV3Application,'function');
 assert.equal(facade.renderFuelTrackV3Application({detail:fixture(),section:'dashboard'}),
  renderFuelTrackV3Application({detail:fixture(),section:'dashboard'}));
});
