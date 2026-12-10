import test from "node:test";
import assert from "node:assert/strict";
import {calendarFile,manilaDay,validateProgress,validateChecklistReceipt} from "../apps/ProjectLeads/lead-progress.js";
const id="60000000-0000-4000-8000-000000000001",taskId="a0100000-0000-4000-8000-000000000001";
const lead={id,version:1,assignees:[],checklistCount:1,checklistDoneCount:0};
const item={id:taskId,leadId:id,title:"Task",status:"OPEN",version:1,startDate:"2026-12-11",dueDate:"2026-12-14",completedAt:null};
test("progress validates signed record identity, counts and revisions",()=>{
 const result={lead,section:"checklist",offset:0,limit:50,count:1,items:[item]};
 assert.equal(validateProgress(result,id,"checklist",0,50),result);
 assert.throws(()=>validateProgress({...result,items:[{...item,leadId:taskId}]},id,"checklist",0,50),/Invalid/);
 assert.throws(()=>validateProgress({...result,count:2},id,"checklist",0,50),/Invalid/);
 const receipt={lead:{...lead,checklistDoneCount:1},task:{...item,status:"DONE",version:2,completedAt:"2026-12-11T00:00:00Z"}};
 assert.equal(validateChecklistReceipt(receipt,id,taskId,1,"DONE"),receipt);
 assert.throws(()=>validateChecklistReceipt(receipt,id,taskId,2,"DONE"),/Invalid/);
});
test("calendar uses inclusive source dates, stable UIDs, escaped text and Manila day",()=>{
 const result=calendarFile([{id:"task-"+taskId,title:"A,B;C\\D\n"+"é".repeat(80),type:"TASK",start:"2026-12-11T00:00:00Z",end:"2026-12-14T00:00:00Z",allDay:true}],new Date("2026-12-10T00:00:00Z"));
 assert.match(result,/DTSTART;VALUE=DATE:20261211\r\nDTEND;VALUE=DATE:20261215/);
 assert.ok(result.includes("UID:task-"+taskId+"@apsyntra"));
 assert.ok(result.includes("A\\,B\\;C\\\\D\\n"));
 assert.ok(result.split("\r\n").every(line=>Buffer.byteLength(line)<=75));
 assert.equal(manilaDay("2026-12-10T17:00:00Z"),"2026-12-11");
});
