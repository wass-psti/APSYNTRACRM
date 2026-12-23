import test from 'node:test';
import assert from 'node:assert/strict';
import {readEvaluationActivity,addEvaluationNotice,shouldRefreshEvaluation,evaluationSnapshotChanges} from '../apps/EmployeeEvaluation/domain/notices.js';
test('persisted activity projection keeps only authorized workspace records and excludes raw metadata',()=>{
 const row={id:'a',workspace_id:'work',action:'UPDATE',entity_type:'evaluation',entity_id:'record',summary:'Updated',created_at:'2026-12-01T00:00:00Z',metadata:{private:true},actor_user_id:'account'};
 const actual=readEvaluationActivity([row,{...row,id:'foreign',workspace_id:'other'},{...row,id:'bad',created_at:'bad'},row],'work');
 assert.deepEqual(actual,[{id:'a',action:'UPDATE',entity:'evaluation',reference:'record',summary:'Updated',createdAt:'2026-12-01T00:00:00Z'}]);
});
test('session notices are bounded, timestamped and do not turn failed writes into successes',()=>{
 let list=[];for(let i=0;i<25;i++)list=addEvaluationNotice(list,{message:'Operation '+i,confirmed:i%2===1,at:'2026-12-01T00:00:00Z'});
 assert.equal(list.length,20);assert.equal(list[0].message,'Operation 24');assert.equal(list[0].confirmed,false);
 assert.equal(addEvaluationNotice(list,{message:''}),list);
});
test('idle synchronization never interrupts active work or hidden sessions',()=>{
 const state={visible:true,idleMs:30000,view:'directory',editing:false,detailsOpen:false,saving:false,exporting:false,loading:false,focusedField:false};
 assert.equal(shouldRefreshEvaluation(state),true);
 for(const field of ['editing','detailsOpen','saving','exporting','loading','focusedField'])assert.equal(shouldRefreshEvaluation({...state,[field]:true}),false);
 assert.equal(shouldRefreshEvaluation({...state,visible:false}),false);
 assert.equal(shouldRefreshEvaluation({...state,idleMs:29999}),false);
 assert.equal(shouldRefreshEvaluation({...state,view:'analytics'}),false);
});

test('snapshot notices detect authorized changes once, ignore row ordering and cache, and distinguish scope change',()=>{
 const prior={scope:'management',actor:{id:'a'},employees:[{id:'a',revision:1},{id:'b',revision:1,organizationalTeams:[]}],evaluations:[],settings:{revision:1}};
 const same={...prior,employees:[...prior.employees].reverse(),personnelDirectory:{cache:true}};
 assert.equal(evaluationSnapshotChanges(prior,same).changed,false);
 const next={...prior,employees:[prior.employees[0],{...prior.employees[1],organizationalTeams:[{id:'t',name:'Team'}]}],settings:{revision:2}};
 const change=evaluationSnapshotChanges(prior,next);
 assert.equal(change.changed,true);assert.match(change.message,/1 employee record/);assert.match(change.message,/period settings changed/);
 assert.equal(evaluationSnapshotChanges(next,next).changed,false);
 assert.equal(evaluationSnapshotChanges(prior,{...prior,scope:'personal'}).scopeChanged,true);
});
