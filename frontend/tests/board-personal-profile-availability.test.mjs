import test from 'node:test';
import assert from 'node:assert/strict';
import {validWeek,weekCapacity,validPtoRange,validAvailability,statuses,tones,detailChange,activeStatusOf,crmRoleLabel,verifiedCreatorPresence,statusRangeValid,orderedRange,effectiveStatus,statusScheduleSupported} from '../board/presentation/board-personal-profile.js';
import {lucideNodes} from '../lucide-icons.js';
const week=[{start:'08:00',end:'17:30'},null,{start:'09:00',end:'12:00'},null,null,null,null];
test('working hours use explicit configured days, without inferred company hours',()=>{
 assert.equal(validWeek(week),true);assert.equal(weekCapacity(week),750);
 assert.equal(weekCapacity(Array(7).fill(null)),0);
 assert.equal(validWeek([{start:'17:00',end:'08:00'},...Array(6).fill(null)]),false);
 assert.equal(validWeek([{start:'08:00',end:'24:00'},...Array(6).fill(null)]),false);
 assert.equal(validWeek([null]),false);
 assert.equal(validWeek([{start:'08:00',end:'09:00',extra:true},...Array(6).fill(null)]),false);
});
test('PTO validates leap days, chronological dates and maximum inclusive duration',()=>{
 assert.equal(validPtoRange('2028-02-29','2028-02-29'),true);
 assert.equal(validPtoRange('2027-02-29','2027-03-01'),false);
 assert.equal(validPtoRange('2026-12-31','2027-01-01'),true);
 assert.equal(validPtoRange('2027-01-02','2027-01-01'),false);
 assert.equal(validPtoRange('2028-01-01','2028-12-31'),true);
 assert.equal(validPtoRange('2028-01-01','2029-01-01'),false);
});
test('signed snapshots fail closed on mismatched actor, workspace, year, unknown settings and malformed PTO',()=>{
 const r={contract:'apsyntra-profile-availability-v1',actorId:'a',workspaceId:'w',year:2026,revision:0,status:'working_from_home',theme:'forest',week,pto:[{id:'d895216a-2ef3-40e2-9ed9-04af227916bd',name:'Personal time off',start:'2026-12-31',end:'2027-01-01',days:2,type:'personal'}]};
 assert.equal(validAvailability(r,'a','w',2026),true);
 for(const change of [{actorId:'b'},{workspaceId:'z'},{year:2027},{status:'forged'},{theme:'toString'},{revision:-1},{pto:[{...r.pto[0],days:99}]},{pto:[{...r.pto[0],type:'approved'}]}])assert.equal(validAvailability({...r,...change},'a','w',2026),false);
});
test('status options include all seven requested indicators and an explicit reset; DND never promises a mute',()=>{
 assert.equal(statuses.length,8);
 assert.match(statuses.find(s=>s[0]==='do_not_disturb')[3],/preferences are unchanged/);
 assert.equal(Object.keys(tones).length,21);
});

test('inline editing preserves other signed values and saves birthday without storing a year',()=>{
 const detail={phone:'555',mobile:'123',location:'Office',birthMonth:2,birthDay:29,workAnniversary:'2020-01-31'};
 assert.deepEqual(detailChange(detail,'location','Remote'),{...detail,location:'Remote'});
 assert.deepEqual(detailChange(detail,'birthday','2024-02-29'),detail);
 assert.deepEqual(detailChange(detail,'birthday',''),{...detail,birthMonth:null,birthDay:null});
 assert.deepEqual(detailChange(detail,'anniversary','2026-12-31'),{...detail,workAnniversary:'2026-12-31'});
 assert.equal(detailChange(detail,'birthday','2025-02-29'),null);
 assert.equal(detailChange(detail,'anniversary','invalid'),null);
 assert.equal(detailChange(detail,'phone','x'.repeat(161)),null);
 assert.equal(detailChange(detail,'role','admin'),null);
 assert.equal(detail.phone,'555');
});

test('all active working statuses have an icon and neutral reset has no badge',()=>{
 assert.equal(activeStatusOf('in_office'),null);
 assert.equal(activeStatusOf('unknown'),null);
 assert.equal(statuses[0][1],'Clear status');
 for(const row of statuses.slice(1)){assert.equal(activeStatusOf(row[0]),row);assert.ok(lucideNodes(row[2]).length>0,row[2]);}
});
test('board creator presence validates scoped subject and uses only recognized CRM roles',()=>{
 const data={subjectId:'a',workspaceId:'w',status:'family_time',theme:'forest',crmRole:'employee'};
 assert.deepEqual(verifiedCreatorPresence(data,'a','w'),{status:'family_time',theme:'forest',crmRole:'employee'});
 assert.equal(verifiedCreatorPresence(data,'b','w'),null);
 assert.equal(verifiedCreatorPresence(data,'a','z'),null);
 assert.equal(verifiedCreatorPresence(null,'a','w'),null);
 assert.equal(verifiedCreatorPresence({...data,status:'bogus'},'a','w'),null);
 assert.equal(verifiedCreatorPresence({...data,theme:'toString'},'a','w'),null);
 assert.equal(verifiedCreatorPresence({...data,crmRole:'owner'},'a','w').crmRole,null);
 assert.equal(verifiedCreatorPresence({...data,crmRole:undefined},'a','w').crmRole,null);
 for(const [role,label] of Object.entries({admin:'CRM Admin',supervisor:'CRM Supervisor',employee:'CRM Employee',viewer:'CRM Viewer'}))assert.equal(crmRoleLabel(role),label);
 for(const invalid of ['owner','member','toString',null])assert.equal(crmRoleLabel(invalid),null);
});

test('optional signed display headline is validated independently of CRM role',()=>{
 const base={subjectId:'a',workspaceId:'w',status:'family_time',theme:'forest',crmRole:'employee'};
 const good=verifiedCreatorPresence({...base,headline:'Personal headline',headlineRevision:2},'a','w');
 assert.equal(good.headline,'Personal headline');assert.equal(good.headlineRevision,2);assert.equal(good.crmRole,'employee');
 for(const change of [{headline:'<bad>',headlineRevision:1},{headline:'x'.repeat(81),headlineRevision:1},{headline:'ok',headlineRevision:-1},{headline:'ok'}]){
  assert.equal(verifiedCreatorPresence({...base,...change},'a','w').headlineRevision,undefined);
 }
 assert.equal(verifiedCreatorPresence({...base,headline:null,headlineRevision:0},'a','w').headline,null);
 assert.ok(lucideNodes('smartphone').length);assert.ok(lucideNodes('gift').length);
 assert.equal(detailChange({},'mobile','x'.repeat(41)),null);
 assert.equal(detailChange({},'location','x'.repeat(121)),null);
});

test('status schedules validate dates and use inclusive ranges without changing the configured status',()=>{
 assert.deepEqual(orderedRange('2027-01-16','2027-01-01'),['2027-01-01','2027-01-16']);
 assert.equal(statusRangeValid(null,null),true);assert.equal(statusRangeValid('2027-01-01',null),false);
 assert.equal(statusRangeValid('2027-01-02','2027-01-01'),false);
 assert.equal(statusRangeValid('2027-01-01','2027-01-16'),true);
 assert.equal(statusRangeValid('2027-02-29','2027-03-01'),false);
 for(const [date,status] of [['2026-12-31','in_office'],['2027-01-01','out_of_office'],['2027-01-16','out_of_office'],['2027-01-17','in_office']])assert.equal(effectiveStatus('out_of_office','2027-01-01','2027-01-16',date),status);
 const r={contract:'apsyntra-profile-availability-v1',actorId:'a',workspaceId:'w',year:2027,revision:1,status:'out_of_office',theme:'forest',week,pto:[],statusStart:'2027-01-01',statusEnd:'2027-01-16',hideOnline:false};
 assert.equal(statusScheduleSupported(r),true);assert.equal(validAvailability(r,'a','w',2027),true);
 for(const change of [{status:'in_office'},{statusEnd:null},{hideOnline:'false'},{statusStart:'bad'}])assert.equal(validAvailability({...r,...change},'a','w',2027),false);
});
test('online activity exposes only a verified boolean, never a timestamp or hidden signal',()=>{
 const data={subjectId:'a',workspaceId:'w',status:'family_time',theme:'forest',crmRole:'employee'};
 assert.equal(verifiedCreatorPresence({...data,online:true},'a','w').online,true);
 assert.equal(verifiedCreatorPresence({...data,online:null},'a','w').online,undefined);
 assert.equal(verifiedCreatorPresence({...data,online:'true',lastSeen:'secret'},'a','w').online,undefined);
});
