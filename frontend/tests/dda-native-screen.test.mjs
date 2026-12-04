import {test} from 'node:test';
import assert from 'node:assert/strict';
import {renderActivityScreen} from '../apps/DailyDepartmentActivity/activity-screen.js';
const snapshot={workspaceId:'w',revision:1,directory:{departments:[{id:'d',name:'Operations'}],people:[{id:'p',name:'Person',departmentId:'d'}]},categories:[{id:'c',name:'Reporting'}],records:[]};
const filters={date:'2026-11-26',departmentId:'',personId:'',status:'',categoryId:'',query:''};
const base={snapshot,records:[],filters,editor:null,fields:{},busy:false,notice:'',error:'',requiresReload:false};
test('DDA screen empty and loading states distinguish missing data from empty records',()=>{
  assert.match(renderActivityScreen({...base,snapshot:null,busy:true}),/Loading tasks/);
  assert.match(renderActivityScreen({...base,snapshot:null}),/service unavailable/);
  assert.match(renderActivityScreen(base),/No matching tasks/);
  assert.match(renderActivityScreen({...base,snapshot:{...snapshot,directory:{departments:[],people:[]}}}),/No personnel available/);
});
test('DDA screen renders historical department and escapes all record strings',()=>{
  const row={id:'" onclick="bad',title:'<img src=x>',details:'<script>bad</script>',date:filters.date,personId:'p',departmentId:'d',categoryId:'c',status:'Completed'};
  const html=renderActivityScreen({...base,records:[row]});
  assert.match(html,/Operations/);
  assert.match(html,/&lt;img src=x&gt;/);
  assert.match(html,/&lt;script&gt;bad&lt;\/script&gt;/);
  assert.doesNotMatch(html,/<img|<script| onclick="bad/);
});
test('DDA editor retains field values and blocks writes during uncertain persistence',()=>{
  const html=renderActivityScreen({...base,editor:{activityId:'a',personId:'p',date:filters.date},fields:{title:'draft',details:'notes',status:'Pending',categoryId:'c'},requiresReload:true});
  assert.match(html,/Edit task/);
  assert.match(html,/value="draft"/);
  assert.match(html,/<fieldset disabled>/);
  assert.match(html,/value="Pending" selected/);
  assert.match(html,/value="c" selected/);
});

test('DDA reporting overview and directory filtering include historical contributors and escape directory text',()=>{
 const directory={departments:[{id:'d',name:'Operations'},{id:'e',name:'Engineering'}],people:[{id:'p',name:'<Former>',departmentId:'e',employeeId:'E-100'}],unassigned:[]};
 const record={id:'a',personId:'p',departmentId:'d',date:filters.date,title:'Prior work',details:'',status:'Completed',categoryId:null};
 const html=renderActivityScreen({...base,snapshot:{...snapshot,directory,records:[record]},records:[record],filters:{...filters,departmentId:'d'},directoryFilters:{query:'E-100',departmentId:''}});
 assert.match(html,/Former contributor/);assert.match(html,/&lt;Former&gt;/);assert.doesNotMatch(html,/<Former>/);
 assert.match(html,/1 matching personnel of 1/);assert.match(html,/Personnel task overview \(1\)/);
});

test('DDA dashboard separates activity work from organization settings and shows semantic totals',()=>{
 const html=renderActivityScreen(base);
 assert.match(html,/class="dda-stats" role="group" aria-label="Activity totals"/);
 for(const key of ['activities','pending','progress','completed'])assert.match(html,new RegExp('dda-metric-'+key));
 assert.match(html,/class="dda-empty dda-activity-empty"/);
 assert.ok(html.indexOf('dda-stats')<html.indexOf('dda-records'));
 assert.ok(html.indexOf('dda-records')<html.indexOf('class="dda-management"'));
 assert.match(html,/Employee Setup/);
});

test('DDA dedicated views expose only their intended sections and retain shared filters',()=>{
 const main=renderActivityScreen(base);
 const organization=renderActivityScreen({...base,view:'organization'});
 const insights=renderActivityScreen({...base,view:'insights'});
 for(const [html,active] of [[main,'activities'],[organization,'organization'],[insights,'insights']]){
   assert.match(html,new RegExp('data-view="'+active+'" aria-pressed="true"'));
   for(const inactive of ['activities','organization','insights'].filter(id=>id!==active)){
     assert.match(html,new RegExp('data-view="'+inactive+'" aria-pressed="false"'));
     assert.match(html,new RegExp('data-dda-views="'+inactive+'" hidden'));
   }
   assert.doesNotMatch(html,new RegExp('data-dda-views="'+active+'" hidden'));
 }
 assert.match(organization,/data-dda-views="activities insights" hidden/);
 assert.doesNotMatch(insights,/data-dda-views="activities insights" hidden/);
 assert.match(main,/aria-label="Task Traceability views"/);
});

test('organization workspace separates personnel, departments and category tasks',()=>{
 const data={...snapshot,directory:{...snapshot.directory,unassigned:[{id:'x',name:'<Unassigned>'}]}};
 for(const active of ['personnel','departments','categories']){
   const html=renderActivityScreen({...base,snapshot:data,view:'organization',organizationView:active});
   assert.match(html,new RegExp('data-org-view="'+active+'" aria-pressed="true"'));
   assert.doesNotMatch(html,new RegExp('data-dda-org-panel="'+active+'" hidden'));
   for(const inactive of ['personnel','departments','categories'].filter(x=>x!==active))assert.match(html,new RegExp('data-dda-org-panel="'+inactive+'" hidden'));
   assert.match(html,/aria-label="Employee Setup sections"/);
   assert.match(html,/data-dda-action="setup-edit" data-kind="person" data-id="x"[^>]*><svg[\s\S]*?<span>Assign<\/span>/);
   assert.match(html,/&lt;Unassigned&gt;/);
   assert.doesNotMatch(html,/<Unassigned>/);
 }
});

test('team insights reports real filtered counts and completion without inventing percentages',()=>{
 const records=[{id:'a',personId:'p',departmentId:'d',date:filters.date,title:'Done',details:'',status:'Completed',categoryId:null},{id:'b',personId:'p',departmentId:'d',date:filters.date,title:'Open',details:'',status:'Pending',categoryId:null}];
 const html=renderActivityScreen({...base,view:'insights',snapshot:{...snapshot,records},records});
 assert.match(html,/Team reporting totals/);
 assert.match(html,/Completion rate<\/span><strong>50%/);
 assert.match(html,/data-insight-department="d"/);
 assert.match(html,/Personnel activity table/);
 assert.match(html,/<td>2<\/td><td>1<\/td><td>0<\/td><td>1<\/td>/);
 const empty=renderActivityScreen({...base,view:'insights'});
 assert.match(empty,/Completion rate<\/span><strong>&mdash;<\/strong>/);
 assert.doesNotMatch(empty,/NaN|Infinity/);
});

test('activity workspace shows reporting scope, quick recording and escaped register cards',()=>{
 const row={id:'a',title:'<Work>',details:'<Notes>',date:filters.date,personId:'p',departmentId:'d',categoryId:'c',status:'Completed'};
 const html=renderActivityScreen({...base,records:[row],filters:{...filters,departmentId:'d'}});
 assert.match(html,/class="dda-scope"/);
 assert.match(html,/<h2>Operations<\/h2>/);
 assert.match(html,/name="date" value="2026-11-26"/);
 assert.match(html,/data-dda-action="clear-filters"/);
 assert.match(html,/dda-quick-record/);
 assert.match(html,/dda-register-list/);
 assert.match(html,/&lt;Work&gt;/);
 assert.match(html,/&lt;Notes&gt;/);
 assert.doesNotMatch(html,/<Work>|<Notes>/);
});

test('task traceability rail lists departments and units with status-coloured counts',()=>{
 const departments=[{id:'d',name:'Operations',short:'OPS'},{id:'u',name:'Dispatch',parentId:'d'},{id:'e',name:'<Eng>'}];
 const people=[{id:'p',name:'Ana',departmentId:'u'},{id:'q',name:'Ben',departmentId:'e'}];
 const records=[{id:'a',personId:'p',departmentId:'u',date:filters.date,title:'Load',details:'',status:'Pending',categoryId:null},{id:'b',personId:'q',departmentId:'e',date:filters.date,title:'Fix',details:'',status:'Completed',categoryId:null}];
 const html=renderActivityScreen({...base,snapshot:{...snapshot,directory:{departments,people},records},records,filters:{...filters,departmentId:'d'}});
 assert.match(html,/class="dda-rail"/);
 assert.match(html,/data-dda-action="department" data-id="d" aria-pressed="true"/);
 assert.match(html,/class="dda-rail-item is-unit" data-dda-action="department" data-id="u"/);
 assert.match(html,/&lt;Eng&gt;/);assert.doesNotMatch(html,/<Eng>/);
 assert.match(html,/<i class="is-pending" style="flex-grow:1">/);
 assert.match(html,/1 employee</);
});
test('status tiles act as filters and the register groups by employee or status',()=>{
 const records=[{id:'a',personId:'p',departmentId:'d',date:filters.date,title:'One',details:'',status:'In Progress',categoryId:null}];
 const html=renderActivityScreen({...base,snapshot:{...snapshot,records},records,filters:{...filters,status:'In Progress'}});
 assert.match(html,/data-status="In Progress" aria-pressed="true"/);
 assert.match(html,/class="dda-person-group"/);
 assert.match(html,/data-dda-quick-status data-id="a"/);
 const board=renderActivityScreen({...base,snapshot:{...snapshot,records},records,groupBy:'status'});
 assert.match(board,/dda-register-list dda-board/);
 for(const status of ['Pending','In Progress','Completed'])assert.match(board,new RegExp('dda-board-column" data-status="'+status+'"'));
 const editing=renderActivityScreen({...base,snapshot:{...snapshot,records},records,editor:{activityId:'a',personId:'p',date:filters.date},fields:{title:'One',details:'',status:'In Progress',categoryId:''}});
 assert.match(editing,/data-dda-quick-status data-id="a" data-status="In Progress" aria-label="Change status of One" disabled/);
});
test('employees in scope without a task on the selected date are listed for follow-up',()=>{
 const html=renderActivityScreen(base);
 assert.match(html,/class="dda-unreported" open/);
 assert.match(html,/data-dda-action="new-task" data-person="p"/);
 const searching=renderActivityScreen({...base,filters:{...filters,query:'x'}});
 assert.doesNotMatch(searching,/dda-unreported/);
 const allDates=renderActivityScreen({...base,filters:{...filters,date:''}});
 assert.doesNotMatch(allDates,/dda-unreported/);
});
test('new task composer lets the owner and date be chosen within the department scope',()=>{
 const html=renderActivityScreen({...base,editor:{activityId:'',personId:'p',date:filters.date},fields:{title:'',details:'',status:'Pending',categoryId:''}});
 assert.match(html,/<dialog class="dda-modal" data-dda-modal aria-labelledby="dda-modal-title">/);
 assert.match(html,/id="dda-modal-title">New task<\/h2>/);
 assert.match(html,/Assigned to<select name="personId"><option value="p" selected>Person<\/option>/);
 assert.match(html,/name="date" required value="2026-11-26"/);
 const edit=renderActivityScreen({...base,editor:{activityId:'a',personId:'p',date:filters.date},fields:{title:'x',details:'',status:'Pending',categoryId:''}});
 assert.doesNotMatch(edit,/Assigned to<select/);
 assert.match(edit,/Owner and date stay fixed/);
});
test('task pop-up shows save errors inside the dialog with a recovery action',()=>{
 const html=renderActivityScreen({...base,editor:{activityId:'',personId:'p',date:filters.date},fields:{title:'x',details:'',status:'Pending',categoryId:''},error:'<Connection lost>',requiresReload:true});
 assert.match(html,/class="dda-modal-alert" role="alert"><p>&lt;Connection lost&gt;<\/p>/);
 assert.match(html,/data-dda-action="refresh">Reload latest data/);
 assert.ok(html.indexOf('<dialog')>html.indexOf('dda-records'));
});

test('layout reads left to right: search first, each filter once, no apply step',()=>{
 const full=renderActivityScreen({...base,filters:{...filters,departmentId:'d'}});
 // Employee Setup has its own search and scope; check the Tasks surfaces only.
 const html=full.replace(/<aside class="dda-side dda-setup-side"[\s\S]*?<\/aside>/,'').replace(/<div class="dda-management"[\s\S]*$/,'');
 const body=html.slice(html.indexOf('class="dda-body"'));
 const first=body.search(/<(input|select|button)\b/);
 assert.match(body.slice(first,first+120),/^<input type="search" name="query"/);
 assert.ok(body.indexOf('data-dda-form="search"')<body.indexOf('class="dda-rail"'));
 assert.ok(body.indexOf('class="dda-rail"')<body.indexOf('class="dda-main"'));
 for(const name of ['query','date','personId','categoryId'])assert.equal((html.match(new RegExp('name="'+name+'"','g'))||[]).length,1,name);
 assert.doesNotMatch(html,/name="departmentId"|name="status"|Apply filters/);
 assert.match(full,/<header class="dda-heading dda-appbar"><h1 class="dda-title"[^>]*>Task Traceability<\/h1><div class="dda-header-actions">/);
 assert.doesNotMatch(full,/class="(primary|secondary)[ "]/);
 assert.match(html,/data-dda-action="clear-filters"/);
 assert.doesNotMatch(renderActivityScreen(base),/data-dda-action="clear-filters"/);
});

test('employee setup lists people by department and edits everything in one pop-up',()=>{
 const directory={departments:[{id:'d',name:'Operations',short:'OPS'},{id:'u',name:'Dispatch',parentId:'d'}],people:[{id:'p',name:'Ana',departmentId:'d',isHead:true,employeeId:'E-1'},{id:'q',name:'Ben',departmentId:'u'}],unassigned:[{id:'x',name:'<New>'}]};
 const data={...snapshot,directory,records:[{id:'a',personId:'p',departmentId:'d',date:filters.date,title:'t',details:'',status:'Pending',categoryId:'c'}]};
 const html=renderActivityScreen({...base,snapshot:data,view:'organization'});
 assert.match(html,/class="dda-side dda-setup-side" data-dda-views="organization">/);
 assert.match(html,/Waiting for assignment/);
 assert.ok(html.indexOf('Waiting for assignment')<html.lastIndexOf('<h3>Operations</h3>'));
 assert.match(html,/<h3>Operations \/ Dispatch<\/h3>/);
 assert.match(html,/Supervisor: Ana/);
 assert.match(html,/<strong>1<\/strong><span>person is waiting to be assigned/);
 assert.doesNotMatch(html,/data-dda-modal/);
 const person=renderActivityScreen({...base,snapshot:data,view:'organization',setupEditor:{kind:'person',id:'x'}});
 assert.match(person,/<h2 id="dda-setup-title">Assign employee<\/h2>/);
 assert.match(person,/name="name" required maxlength="160" value="&lt;New&gt;" readonly/);
 const head=renderActivityScreen({...base,snapshot:data,view:'organization',setupEditor:{kind:'department',id:'d'}});
 assert.match(head,/It has units, so it stays top level/);
 assert.doesNotMatch(head,/name="parentId"/);
 const unit=renderActivityScreen({...base,snapshot:data,view:'organization',setupEditor:{kind:'department',id:'u'}});
 assert.match(unit,/<select name="parentId"><option value="">None \(top level\)<\/option><option value="d" selected>Operations/);
 const category=renderActivityScreen({...base,snapshot:data,view:'organization',organizationView:'categories',setupEditor:{kind:'category',id:''}});
 assert.match(category,/<h2 id="dda-setup-title">New category<\/h2>/);
 assert.match(category,/Used by 1 task/);
 const filtered=renderActivityScreen({...base,snapshot:data,view:'organization',directoryFilters:{query:'ben',departmentId:''}});
 assert.match(filtered,/1 matching personnel of 3/);
 assert.doesNotMatch(filtered.slice(filtered.indexOf('dda-setup-panel')),/<strong>Ana<\/strong>/);
});
