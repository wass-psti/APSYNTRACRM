import test from 'node:test';
import assert from 'node:assert/strict';
import {validWeek,weekCapacity,validPtoRange,validAvailability,statuses,tones,detailChange} from '../board/presentation/board-personal-profile.js';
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
