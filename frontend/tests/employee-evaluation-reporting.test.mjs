import test from 'node:test';
import assert from 'node:assert/strict';
import {individualReport,rosterReport,hasIndividualReport} from '../apps/EmployeeEvaluation/domain/reporting.js';
import {buildEvaluationReportDefinition} from '../apps/EmployeeEvaluation/services/report-pdf.js';
const supervisor={id:'s',name:'Supervisor',role:'supervisor',active:true};
const employee={id:'e',name:'Current employee',active:true,supervisor_id:'s',department:'Engineering',organizationalTeams:[{id:'t',name:'Current team'}]};
const row={id:'1',employee_id:'e',status:'Finalized',period:'2026',created_at:'2026-11-01T00:00:00Z',framework_key:'staff-v3',criteria_version:'v3-a',scoring_model:'unweighted-v3',overall_score:4,employee_snapshot:{name:'Historical employee'},department_snapshot:{name:'Historical department'},evaluator_snapshot:{name:'Historical evaluator'},criteria_snapshot:[{id:'q',title:'Historical criterion'}],ratings:{q:4}};
const snapshot={scope:'management',actor:{id:'a'},employees:[supervisor,employee],evaluations:[row,{...row,id:'2',framework_key:'leadership-v3',overall_score:5},{...row,id:'3',status:'Draft',overall_score:1}],settings:{active_period:'2026'}};
test('individual reports separate frameworks and retain historical identity and criteria',()=>{
 const report=individualReport(snapshot,'e');
 assert.equal(report.groups.length,2);assert.equal(report.excluded,1);assert.equal(report.groups[0].average,4);
 assert.equal(report.groups[0].records[0].department,'Historical department');
 assert.equal(report.groups[0].records[0].criteria[0].rating,4);
 assert.match(report.employee.organization,/Current team/);
 assert.equal(buildEvaluationReportDefinition(report).pageSize,'A4');
 assert.equal(hasIndividualReport(snapshot,'s'),false);
 assert.throws(()=>individualReport(snapshot,'unknown'));
});
test('roster reports retain direct reports and reject out-of-scope selections',()=>{
 const report=rosterReport(snapshot,['e'],'staff-v3',{supervisorId:'s'});
 assert.equal(report.active,1);assert.equal(report.evaluated,1);assert.equal(report.average,4);
 assert.throws(()=>rosterReport(snapshot,['s'],'staff-v3',{supervisorId:'s'}));
 assert.throws(()=>rosterReport({...snapshot,scope:'personal'},['e']));
 assert.throws(()=>rosterReport(snapshot,['e','e']));
});
test('pending records are not scored as zero and incompatible versions do not aggregate',()=>{
 const pending=rosterReport({...snapshot,evaluations:[]},['e']);
 assert.equal(pending.pending,1);assert.equal(pending.average,null);
 const second={...employee,id:'e2'};
 const mixed=rosterReport({...snapshot,employees:[...snapshot.employees,second],evaluations:[...snapshot.evaluations,{...row,id:'4',employee_id:'e2',criteria_version:'v3-b'}]},['e','e2']);
 assert.equal(mixed.mixedVersions,true);assert.equal(mixed.average,null);
});
