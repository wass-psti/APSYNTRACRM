import test from 'node:test';
import assert from 'node:assert/strict';
import {parsePersonnelImport,planPersonnelImport,executePersonnelImport} from '../apps/EmployeeEvaluation/domain/personnel-import.js';
const available={personId:'p-one',name:'One'},available2={personId:'p-two',name:'Two'};
const directory={personnel:[available,available2,{personId:'p-linked',name:'Linked',linkedEmployeeId:'e1'},{personId:'p-conflict',name:'Conflict',conflictingEmailEmployeeId:'e1'}]};
test('exact-ID file preview handles exclusions without creating records',()=>{
 const plan=planPersonnelImport('\uFEFFperson_id\r\n"p-one"\r\np-one\r\np-linked\r\np-conflict\r\nmissing',directory,[]);
 assert.deepEqual(plan.map(row=>row.status),['Eligible','Duplicate file row','Already enrolled','Identity conflict','Unknown personnel ID']);
 for(const input of ['name\nOne','person_id\nname,email','person_id','person_id\n=cmd()'])assert.throws(()=>parsePersonnelImport(input));
});
function fixture(fail=false){
 const people=structuredClone(directory.personnel),employees=[],calls=[];
 const repository={
  async load(){return {scope:'management',employees:structuredClone(employees)};},
  async loadPersonnel(){return {personnel:structuredClone(people)};},
  async linkPersonnel(id){
   calls.push(id);if(fail&&id==='p-two')throw Error('Uncertain response');
   const row={id:'e-'+id,revision:2,active:true};
   employees.push(row);people.find(p=>p.personId===id).linkedEmployeeId=row.id;return row;
  }
 };
 return {repository,calls};
}
test('import reuses existing link operation and confirms persisted canonical identity before advancing',async()=>{
 const plan=planPersonnelImport('person_id\np-one\np-two',directory,[]);
 const {repository,calls}=fixture();
 const result=await executePersonnelImport(repository,plan);
 assert.deepEqual(calls,['p-one','p-two']);assert.equal(result.confirmed,2);
 assert.equal(result.receipts[1].employeeId,'e-p-two');
});
test('uncertain response stops the batch without retrying or fabricating a confirmation',async()=>{
 const plan=planPersonnelImport('person_id\np-one\np-two',directory,[]);
 const {repository,calls}=fixture(true);
 const result=await executePersonnelImport(repository,plan);
 assert.equal(result.confirmed,1);assert.match(result.receipts[1].status,/Unconfirmed/);assert.deepEqual(calls,['p-one','p-two']);
 const aborted=fixture();
 const stopped=await executePersonnelImport(aborted.repository,plan,{isCurrent:()=>false});
 assert.equal(stopped.confirmed,0);assert.equal(aborted.calls.length,0);assert.equal(stopped.receipts[1].status,'Not attempted');
});
