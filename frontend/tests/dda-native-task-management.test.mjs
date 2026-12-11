import {test} from 'node:test';
import assert from 'node:assert/strict';
import {saveActivity,filterActivities,taskDeadlineState,manilaCalendarDate} from '../apps/DailyDepartmentActivity/activity-model.js';
import {matchesActivityDraft} from '../apps/DailyDepartmentActivity/activity-repository.js';
import {renderActivityScreen} from '../apps/DailyDepartmentActivity/activity-screen.js';
const directory={departments:[{id:'d',name:'Operations'},{id:'e',name:'Engineering'}],people:[{id:'a',name:'Reporter',departmentId:'d'},{id:'b',name:'Owner',departmentId:'e'}]};
const input={personId:'a',date:'2026-12-09',title:'Task',details:'',status:'Pending',categoryId:null};
const create=()=>saveActivity([],directory,[],{...input,ownerId:'b',dueDate:'2026-12-10'},'',()=> 'task')[0];
test('task metadata preserves reporter and reporting date; legacy edit retains metadata',()=>{
 const row=create();const [updated]=saveActivity([row],directory,[],{...input,status:'Completed'},row.id);
 assert.equal(updated.ownerId,'b');assert.equal(updated.dueDate,'2026-12-10');assert.equal(updated.personId,'a');assert.equal(updated.departmentId,'d');assert.equal(updated.date,input.date);
 const [cleared]=saveActivity([updated],directory,[],{...input,ownerId:'',dueDate:''},row.id);
 assert.equal(cleared.ownerId,null);assert.equal(cleared.dueDate,null);
 assert.throws(()=>saveActivity([row],directory,[],{...input,ownerId:'unknown'},row.id),/owner/);
 assert.throws(()=>saveActivity([row],directory,[],{...input,dueDate:'2026-02-30'},row.id),/deadline/);
});
test('deadline classification uses Manila day boundaries and independent owner filters',()=>{
 const row=create();
 assert.equal(manilaCalendarDate(new Date('2026-12-09T16:00:00Z')),'2026-12-10');
 assert.equal(taskDeadlineState(row,'2026-12-09'),'upcoming');
 assert.equal(taskDeadlineState(row,'2026-12-10'),'today');
 assert.equal(taskDeadlineState(row,'2026-12-11'),'overdue');
 assert.equal(taskDeadlineState({...row,status:'Completed'},'2026-12-11'),'completed');
 assert.equal(taskDeadlineState({...row,dueDate:null},'2026-12-11'),'none');
 assert.deepEqual(filterActivities([row],{ownerId:'b',deadline:'overdue',today:'2026-12-11'}),[row]);
 assert.deepEqual(filterActivities([row],{ownerId:'a'}),[]);
});
test('task draft recovery distinguishes changed ownership and dates',()=>{
 const row=create();
 assert.equal(matchesActivityDraft(row,row),true);
 assert.equal(matchesActivityDraft({...row,ownerId:'a'},row),false);
 assert.equal(matchesActivityDraft({...row,dueDate:'2026-12-12'},row),false);
});
test('task UI exposes metadata only on activated snapshot and preserves attribution',()=>{
 const row={...create(),assignmentHistory:[{fromOwnerId:'a',toOwnerId:'b',recordedAt:'2026-12-10T00:00:00Z'}]};
 const snapshot={directory,categories:[],records:[row],taskManagementEnabled:true};
 const props={snapshot,records:[row],filters:{date:'',personId:'',departmentId:'',status:'',categoryId:'',query:''},editor:{activityId:row.id,personId:'a',date:row.date},fields:row,today:'2026-12-11'};
 const html=renderActivityScreen(props);
 assert.match(html,/Owner: Owner/);assert.match(html,/Overdue/);assert.match(html,/Assignment history/);assert.match(html,/name="dueDate"/);assert.match(html,/Reporting employee/);assert.match(html,/name="deadline"/);assert.match(html,/name="status" aria-label="Status"/);assert.match(html,/name="ownerId" aria-label="Task owner"/);
 assert.doesNotMatch(renderActivityScreen({...props,snapshot:{...snapshot,taskManagementEnabled:false}}),/name="dueDate"/);
});

test('multiple owners persist in the model, match either owner and survive status changes',()=>{
 const [row]=saveActivity([],directory,[],{...input,ownerIds:['b','a'],dueDate:'2026-12-10'},'',()=> 'multi');
 assert.deepEqual(row.ownerIds,['a','b']);assert.equal(row.ownerId,'a');
 assert.deepEqual(filterActivities([row],{ownerId:'a'}),[row]);
 assert.deepEqual(filterActivities([row],{ownerId:'b'}),[row]);
 const [updated]=saveActivity([row],directory,[],{...input,status:'Completed'},row.id);
 assert.deepEqual(updated.ownerIds,['a','b']);assert.equal(updated.personId,'a');
 assert.deepEqual(saveActivity([row],directory,[],{...input,ownerId:'a'},row.id)[0].ownerIds,['a','b']);
 assert.throws(()=>saveActivity([row],directory,[],{...input,ownerIds:['a','a']},row.id),/owners/);
 assert.throws(()=>saveActivity([row],directory,[],{...input,ownerIds:['unknown']},row.id),/owners/);
 const [cleared]=saveActivity([row],directory,[],{...input,ownerIds:[]},row.id);
 assert.equal(cleared.ownerId,null);assert.deepEqual(filterActivities([cleared],{ownerId:'a'}),[cleared]);
 assert.deepEqual(filterActivities([cleared],{ownerId:'b'}),[]);
 assert.equal(matchesActivityDraft({...row,ownerIds:['b','a']},row),true);
 assert.equal(matchesActivityDraft({...row,ownerIds:['a']},row),false);
 const props={snapshot:{directory,categories:[],records:[row],taskManagementEnabled:true,multiTaskOwnersEnabled:true},
 records:[row],filters:{date:'',personId:'',departmentId:'',status:'',categoryId:'',query:''},
 editor:{activityId:row.id,personId:'a',date:row.date},fields:row,today:'2026-12-11'};
 assert.match(renderActivityScreen(props),/Owner: Reporter, Owner/);
 assert.equal((renderActivityScreen(props).match(/name="ownerIds"[^>]* checked/g)||[]).length,2);
 assert.doesNotMatch(renderActivityScreen({...props,snapshot:{...props.snapshot,multiTaskOwnersEnabled:false}}),/name="ownerIds"/);
});
