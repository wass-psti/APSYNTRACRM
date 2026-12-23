import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ACTIVE_STATUSES,applyStatusTab,restrictToClaimant,countQuery,buildListQuery,buildActiveBadgeQuery,badgeTone,canViewClaimed,defaultListFilters,ticketViewModel,activityTimeline,remoteAccessOf,groupDigits,clientLogo} from '../fueltrans/queue-view26.js';
import {buildTicketQuery,TICKET_SEARCH_FIELDS} from '../fueltrans/ticket-domain.js';
import {buildWorkflowQuery} from '../fueltrans/queue-domain.js';
import {AUTO_ROUTES25} from '../fueltrans/refresh-policy25.js';

const WS='11111111-1111-4111-8111-111111111111';
const ME='22222222-2222-4222-8222-222222222222';
const member=(role='global_l1_support',extra={})=>({workspace_id:WS,user_id:ME,role,enabled:true,status:'active',...extra});
const params=q=>new URLSearchParams(q);

test('Active and Resolved tabs filter on the server by workflow status',()=>{
 assert.deepEqual(ACTIVE_STATUSES,['Open','Under L1 Review','Escalated to L2','Under L2 Review']);
 const base=buildTicketQuery({workspaceId:WS});
 assert.equal(params(applyStatusTab(base,'active')).get('status'),'in.("Open","Under L1 Review","Escalated to L2","Under L2 Review")');
 assert.equal(params(applyStatusTab(base,'resolved')).get('status'),'eq.Resolved');
 assert.equal(params(applyStatusTab(base,'completed')).get('status'),'eq.Resolved');
 assert.throws(()=>applyStatusTab(base,'everything'));
});

test('keyword search covers ticket ID, station and issue text without PostgREST control characters',()=>{
 const q=params(buildTicketQuery({workspaceId:WS,search:'San Pablo, (x).'}));
 const or=q.get('or');
 for(const field of TICKET_SEARCH_FIELDS)assert.ok(or.includes(`${field}.ilike.*San Pablo x*`),field);
 assert.ok(TICKET_SEARCH_FIELDS.includes('payload->>stationName'));
 assert.ok(TICKET_SEARCH_FIELDS.includes('payload->>issueDetails'));
});

test('My Claimed Tickets is restricted to L1 or L2 ownership and keeps keyword search',()=>{
 const plain=params(restrictToClaimant(buildTicketQuery({workspaceId:WS}),ME));
 assert.equal(plain.get('or'),`(assigned_l1.eq.${ME},assigned_l2.eq.${ME})`);
 const searched=params(restrictToClaimant(buildTicketQuery({workspaceId:WS,search:'POS'}),ME));
 assert.equal(searched.get('or'),null);
 assert.match(searched.get('and'),new RegExp(`^\\(or\\(assigned_l1\\.eq\\.${ME},assigned_l2\\.eq\\.${ME}\\),or\\(ticket_number\\.ilike\\.\\*POS\\*`));
 assert.throws(()=>restrictToClaimant(buildTicketQuery({workspaceId:WS}),'not-a-user'));
});

test('list queries apply filters, tab and claimant before pagination',()=>{
 const filters={...defaultListFilters(),priority:'High',client:'UNIOIL',system:'POS',page:2};
 const queue=params(buildListQuery({kind:'queue',filters,member:member('admin'),userId:ME}));
 assert.equal(queue.get('payload->>priorityLevel'),'eq.High');
 assert.equal(queue.get('client_code'),'eq.UNIOIL');
 assert.equal(queue.get('payload->>systemType'),'eq.POS');
 assert.equal(queue.get('offset'),'50');
 assert.equal(queue.get('archived'),'eq.false');
 assert.equal(queue.get('or'),null);
 const done=params(buildListQuery({kind:'claimed',filters:{...defaultListFilters(),tab:'completed'},member:member(),userId:ME}));
 assert.equal(done.get('status'),'eq.Resolved');
 assert.equal(done.get('archived'),null,'archived resolved tickets stay credited to the engineer');
 assert.match(done.get('or'),/assigned_l2\.eq\./);
 assert.throws(()=>buildListQuery({kind:'queue',filters:{...defaultListFilters(),tab:'completed'},member:member(),userId:ME}));
 assert.throws(()=>buildListQuery({kind:'claimed',filters:{...defaultListFilters(),tab:'resolved'},member:member(),userId:ME}));
});

test('count queries keep filters but transfer only one id',()=>{
 const q=params(countQuery(buildListQuery({kind:'queue',filters:{...defaultListFilters(),page:3},member:member('admin'),userId:ME})));
 assert.equal(q.get('select'),'id');
 assert.equal(q.get('limit'),'1');
 assert.equal(q.get('offset'),'0');
});

test('sidebar badge counts active tickets in the member client scope and is red only above zero',()=>{
 const admin=params(buildActiveBadgeQuery(member('admin')));
 assert.equal(admin.get('status'),'in.("Open","Under L1 Review","Escalated to L2","Under L2 Review")');
 assert.equal(admin.get('client_code'),null);
 assert.equal(admin.get('select'),'id');
 assert.equal(params(buildActiveBadgeQuery(member('petron'))).get('client_code'),'eq.PETRON');
 assert.equal(badgeTone(0),'idle');
 assert.equal(badgeTone(4),'alert');
});

test('My Claimed Tickets is limited to claiming roles assigned through Role Configuration',()=>{
 assert.equal(canViewClaimed(member('global_l1_support')),true);
 assert.equal(canViewClaimed(member('local_l2_support')),true);
 assert.equal(canViewClaimed(member('admin')),true);
 for(const role of ['viewer','call_center_specialist','fueltrans','watchdog_employee','unioil'])
  assert.equal(canViewClaimed(member(role)),false,role);
 assert.equal(canViewClaimed(member('global_l1_support',{enabled:false})),false);
});

test('ticket view model mirrors the reference card fields',()=>{
 const now=Date.parse('2026-12-04T03:00:00Z');
 const ticket={id:'t1',ticket_number:'UNI-2026-090',client_code:'UNIOIL',status:'Open',assigned_l1:null,assigned_l2:null,created_at:'2026-12-02T01:33:00Z',
  payload:{name:'offline POS',stationName:'UNIOIL SAN PABLO',stationId:'2092',impactLevel:'Partial Service Interruption',systemType:'POS',priorityLevel:'High',issueDetails:'Line one\nLine two',createdAt:'2026-12-02T01:33:00Z'}};
 const v=ticketViewModel(ticket,now);
 assert.equal(v.number,'UNI-2026-090');
 assert.equal(v.stationId,'2092');
 assert.equal(v.priority,'High');
 assert.equal(v.client.code,'UNIOIL');
 assert.match(v.client.src,/assets\/clients\/unioil\.png$/);
 assert.equal(v.responseWaiting,true);
 assert.equal(v.responseLabel,'Waiting for claim');
 assert.equal(v.summary,'Line one Line two');
 assert.equal(v.remoteAccess,null);
 assert.equal(clientLogo('rephil').code,'REPHIL');
 assert.equal(clientLogo('OTHER').src,null);
});

test('AnyDesk details are shown only from recorded ticket data',()=>{
 assert.equal(remoteAccessOf({}),null);
 assert.deepEqual(remoteAccessOf({remoteAccess:{posAnydeskId:'1763736202',bosAnydeskId:'1155271347'}}),{pos:'1763736202',bos:'1155271347',password:''});
 assert.equal(groupDigits('1763736202'),'176 373 6202');
 assert.equal(groupDigits('abc'),'abc');
});

test('activity timeline is newest first with origin/latest markers and merged messages',()=>{
 const payload={activity:[
  {type:'ticket_created',title:'Ticket Created',message:'Reported via Email',actor:{name:'Lex'},timestamp:'2026-12-02T01:33:28Z'},
  {type:'comment_added',title:'Work update added',message:'Operator recorded a work update',actor:{name:'Lucky'},timestamp:'2026-12-02T02:00:00Z'}],
  updates:[{message:'Restarted the POS service',author:{name:'Lucky'},timestamp:'2026-12-02T02:00:00Z'}]};
 const items=activityTimeline(payload);
 assert.equal(items.length,2);
 assert.equal(items[0].message,'Restarted the POS service');
 assert.equal(items[0].latest,true);
 assert.equal(items[1].origin,true);
 assert.equal(items[1].actor,'Lex');
 assert.deepEqual(activityTimeline({}),[]);
});

test('L1 Workspace, L2 Dispatch and My Claimed Tickets are retired; the queue carries the claim scope',()=>{
 const app=readFileSync('frontend/fueltrans/app.js','utf8');
 assert.doesNotMatch(app,/l1-workspace|l2-dispatch|Global L1 Workspace|Local L2 Dispatch/);
 // CP-FT-QUEUE-CLAIMED-28 retired the separate page; the queue carries the scope.
 assert.doesNotMatch(app,/\['my-claimed','My Claimed Tickets'/);
 assert.match(app,/if\(route==='my-claimed'\)\{state\.lists\.queue\.claim=\{scope:'mine'/);
 assert.match(app,/queueBadgeMarkup\(\)/);
 assert.ok(!AUTO_ROUTES25.includes('my-claimed'));
 assert.ok(AUTO_ROUTES25.includes('tickets'));
 assert.ok(!AUTO_ROUTES25.includes('l1-workspace'));
 assert.throws(()=>buildWorkflowQuery({workspaceId:WS,route:'l1-workspace'}));
 assert.equal(params(buildWorkflowQuery({workspaceId:WS,route:'handover'})).get('payload->>handoverFlag'),'eq.true');
});

test('ticket view keeps the selectors used by the signed two-session browser acceptance',()=>{
 const app=readFileSync('frontend/fueltrans/app.js','utf8');
 for(const marker of ['ft-detail-columns','data-ticket-action','workflow-reason-dialog','workflow-reason-text','workflow-reason-submit','id="refresh"','trusted-history','Resolution Details'])
  assert.ok(app.includes(marker),marker);
});

test('portal fills the CRM main area and role tabs collapse into the topbar on desktop',()=>{
 const host=readFileSync('frontend/fueltrans-native.css','utf8');
 assert.match(host,/\.main:has\(> \.main-content > #fueltrans-native-host\) > \.main-content\{/);
 assert.match(host,/max-width:none!important/);
 assert.match(host,/padding:0!important/);
 const shadow=readFileSync('frontend/fueltrans/queue-reference26.css','utf8');
 assert.match(shadow,/\.ft-application \{[^}]*border-radius:0/);
 const tabs=readFileSync('frontend/application-role-tabs.css','utf8');
 assert.match(tabs,/#app \.topbar \.application-role-tabs \{/);
 const crm=readFileSync('frontend/app.js','utf8');
 assert.match(crm,/function placeApplicationRoleTabs\(main,nav,content\)/);
 assert.match(crm,/APPLICATION_ROLE_TABS_TOPBAR_QUERY='\(min-width: 811px\)'/);
 const native=readFileSync('frontend/fueltrans-native.js','utf8');
 assert.match(native,/fueltrans\/queue-reference26\.css/);
});
