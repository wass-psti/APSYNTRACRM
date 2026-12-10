import test from "node:test";
import assert from "node:assert/strict";
import {summarizeThread,threadDepth,taskFields,validateCollaboration,validateCollaborationReceipt} from "../apps/ProjectLeads/lead-collaboration.js";
const id="60000000-0000-4000-8000-000000000001",post="60000000-0000-4000-8000-000000000002",reply="60000000-0000-4000-8000-000000000003";
test("deterministic summary only includes thread descendants",()=>{
 const rows=[{id:post,kind:"UPDATE",body:"Design pending",parentPostId:null},{id:reply,kind:"REPLY",body:"Waiting for drawings",parentPostId:post},{id:id,kind:"UPDATE",body:"Other discussion",parentPostId:null}];
 assert.deepEqual(summarizeThread(rows,post).status,["Design pending","Waiting for drawings"]);
 assert.deepEqual(summarizeThread(rows,post).blockers,["Design pending","Waiting for drawings"]);
 assert.equal(threadDepth(rows,reply),1);
 assert.equal(threadDepth([{id:post,parentPostId:reply},{id:reply,parentPostId:post}],post),1);
});
test("task payload uses same lead task fields and null links",()=>{
 assert.deepEqual(taskFields({title:" A ",description:"",status:"OPEN",assignedToId:"",startDate:"2026-12-11",dueDate:"2026-12-14",parentTaskId:"",dependsOnTaskId:""}),{title:"A",description:null,status:"OPEN",assignedToId:null,startDate:"2026-12-11",dueDate:"2026-12-14",parentTaskId:null,dependsOnTaskId:null});
});
test("collaboration rejects cross-lead and invalid receipt identity",()=>{
 const row={id:post,leadId:id,title:"Task",status:"OPEN",version:1,assignedToId:null,parentTaskId:null,dependsOnTaskId:null,sourcePostId:null};
 const data={lead:{id,version:1},section:"tasks",items:[row],people:[]};
 assert.equal(validateCollaboration(data,id,"tasks"),data);
 assert.throws(()=>validateCollaboration({...data,items:[{...row,leadId:post}]},id,"tasks"),/scope/);
 assert.throws(()=>validateCollaboration({...data,items:[row,row]},id,"tasks"),/Invalid/);
 assert.throws(()=>validateCollaborationReceipt({lead:{id,version:1},operation:"task_update",recordId:reply},id,"task_update",post),/Invalid/);
});
