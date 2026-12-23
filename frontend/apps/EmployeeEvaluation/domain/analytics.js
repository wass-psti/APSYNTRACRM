import {describeStoredEvaluation} from './historical-scoring.js';
import {classifyScore} from './scoring.js';
import {activeEmployees,departmentKey,departmentLabel} from './directory.js';
import {organizationMatches} from './organization.js';

const completed=new Set(['Submitted','Reviewed','Finalized']);
const rounded=value=>Math.round(value*100)/100;
const mean=values=>values.length?values.reduce((sum,value)=>sum+value,0)/values.length:null;
const compare=(a,b)=>a.name.localeCompare(b.name)||a.key.localeCompare(b.key);
function addScore(map,id,score){
 const scores=map.get(id)||[];
 scores.push(score);map.set(id,scores);
}
export function scoringSelections(snapshot){
 const options=new Map();
 for(const row of snapshot.evaluations){
  const score=describeStoredEvaluation(row);
  if(!completed.has(row.status)||score.score===null||!score.criteriaVersion)continue;
  const key=JSON.stringify([score.framework,score.criteriaVersion]);
  options.set(key,{key,name:score.framework+' · '+score.criteriaVersion,framework:score.framework,version:score.criteriaVersion});
 }
 return [...options.values()].sort(compare);
}
/** Employee-weighted averages from a single persisted scoring generation.
 * Headcount is current; historical department comparisons use saved department snapshots.
 */
export function evaluationAnalytics(snapshot,{framework,version,period='',team='',department=''}={}){
 const roster=activeEmployees(snapshot).filter(row=>organizationMatches(row,team,department));
 const ids=new Set(roster.map(row=>row.id)),headcounts=new Map(),byEmployee=new Map(),historicalDepartments=new Map();
 for(const row of roster){
  const key=departmentKey(row.department);
  const group=headcounts.get(key)||{key,name:departmentLabel(row.department),count:0};
  group.count++;headcounts.set(key,group);
 }
 for(const row of snapshot.evaluations){
  if(!ids.has(row.employee_id)||!completed.has(row.status)||(period&&row.period!==period))continue;
  const score=describeStoredEvaluation(row);
  if(score.score===null||!score.criteriaVersion||score.framework!==framework||score.criteriaVersion!==version)continue;
  addScore(byEmployee,row.employee_id,score.score);
  const name=row.department_snapshot?.name||'Historical department unavailable';
  const key=JSON.stringify([row.department_snapshot?.id??null,name]);
  if(!historicalDepartments.has(key))historicalDepartments.set(key,{key,name,employees:new Map()});
  addScore(historicalDepartments.get(key).employees,row.employee_id,score.score);
 }
 const averages=[...byEmployee.values()].map(mean);
 const classifications=['Excellent','Good','Fair','Needs Improvement','Not Evaluated'].map(name=>({name,count:0}));
 for(const value of averages)classifications.find(item=>item.name===classifyScore(rounded(value))).count++;
 // A missing evaluation is not a numeric score of zero.
 const pending=roster.length-byEmployee.size;
 classifications.find(item=>item.name==='Not Evaluated').count+=pending;
 return {active:roster.length,evaluated:byEmployee.size,pending,average:averages.length?rounded(mean(averages)):null,
  departments:[...headcounts.values()].sort((a,b)=>a.name.localeCompare(b.name)).map(group=>({...group,percentage:roster.length?rounded(group.count/roster.length*100):0})),
  classifications,departmentScores:[...historicalDepartments.values()].map(group=>({key:group.key,name:group.name,count:group.employees.size,
   average:rounded(mean([...group.employees.values()].map(mean)))})).sort(compare)};
}
