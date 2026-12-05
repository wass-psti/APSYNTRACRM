import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluationAnalytics,scoringSelections} from '../apps/EmployeeEvaluation/domain/analytics.js';
import {filterHistory,historyDay,historyOptions} from '../apps/EmployeeEvaluation/domain/history.js';
import {duplicateCandidates} from '../apps/EmployeeEvaluation/domain/duplicates.js';
const employees=[{id:'a',name:'First',active:true,department:'Engineering',organizationalTeams:[{id:'t1',name:'Project'}]},{id:'b',name:'Second',active:true,department:'Finance',organizationalTeams:[{id:'t1',name:'Project'},{id:'t2',name:'Other'}]},{id:'c',name:'Pending',active:true,department:'Finance',organizationalTeams:[]},{id:'d',name:'Inactive',active:false,department:'Finance'}];
const record=(id,employee_id,overall_score,other={})=>({id,employee_id,overall_score,status:'Finalized',framework_key:'staff-v3',criteria_version:'v3-a',scoring_model:'unweighted-v3',period:'FY2026',department_snapshot:{id:'old',name:'Historical'},evaluator_snapshot:{id:'reviewer',name:'Reviewer'},created_at:'2026-12-01T16:30:00Z',...other});
const evaluations=[record('1','a',5),record('2','a',3),record('3','b',2),record('4','c',5,{status:'Draft'}),record('5','d',5),record('6','b',5,{framework_key:'leadership-v3'}),record('7','b',5,{criteria_version:'v3-other'})];
const snapshot={scope:'management',actor:{id:'admin'},employees,evaluations};
test('analytics weight each employee equally, exclude drafts/inactive records and separate frameworks and versions',()=>{
 const result=evaluationAnalytics(snapshot,{framework:'staff-v3',version:'v3-a'});
 assert.equal(result.active,3);assert.equal(result.evaluated,2);assert.equal(result.pending,1);assert.equal(result.average,3);
 assert.equal(result.departmentScores[0].name,'Historical');assert.equal(result.departmentScores[0].average,3);
 assert.equal(result.classifications.find(row=>row.name==='Not Evaluated').count,1);
 assert.equal(result.departments.reduce((sum,row)=>sum+row.count,0),3);
 assert.equal(scoringSelections(snapshot).length,3);
});
test('team filtering does not double count multi-membership or rewrite historical department',()=>{
 const result=evaluationAnalytics(snapshot,{framework:'staff-v3',version:'v3-a',team:'team:t2'});
 assert.equal(result.active,1);assert.equal(result.average,2);assert.equal(result.departmentScores[0].name,'Historical');
 const none=evaluationAnalytics(snapshot,{framework:'staff-v3',version:'v3-a',team:'none'});
 assert.equal(none.active,1);assert.equal(none.average,null);assert.equal(none.pending,1);
});
test('history filters use stored metadata and local calendar boundaries, preserving every record',()=>{
 assert.equal(historyDay(evaluations[0].created_at),'2026-12-02');
 assert.equal(filterHistory(evaluations,{type:'staff-v3',department:'Historical',evaluator:'reviewer',from:'2026-12-02',to:'2026-12-02'}).length,6);
 assert.equal(filterHistory(evaluations,{department:'Finance'}).length,0);
 assert.equal(filterHistory(evaluations,{to:'2026-12-01'}).length,0);
 assert.equal(historyOptions(evaluations).evaluators.length,1);
 assert.equal(evaluations.length,7);
 const sorted=filterHistory([record('old','a',4,{created_at:'2026-01-01T00:00:00Z'}),record('new','a',5)],{sort:'oldest'});
 assert.equal(sorted[0].id,'old');
});
test('duplicate review identifies normalized names and email without merging identities',()=>{
 const rows=[{id:'one',name:' Same  Name ',email:'A@EXAMPLE.INVALID'},{id:'two',name:'same name',email:'a@example.invalid'},{id:'three',name:'Other',email:''}];
 const groups=duplicateCandidates(rows);
 assert.deepEqual(groups.map(row=>row.field),['email','name']);assert.equal(rows.length,3);
 assert.equal(groups[0].rows.length,2);
});
