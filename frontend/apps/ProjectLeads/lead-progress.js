export const progressSections=["checklist","history","timeline","calendar_export"];
export const checklistStatuses=["OPEN","IN_PROGRESS","BLOCKED","DONE","CANCELLED"];
const uuid=value=>typeof value==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const day=value=>typeof value==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(value);
const instant=value=>typeof value==="string"&&Number.isFinite(Date.parse(value));
const positive=value=>Number.isSafeInteger(value)&&value>0;
function validateLead(lead,id){
 if(lead?.id!==id||!positive(lead.version)||!Array.isArray(lead.assignees)||!Number.isSafeInteger(lead.checklistCount)||!Number.isSafeInteger(lead.checklistDoneCount)||lead.checklistDoneCount<0||lead.checklistDoneCount>lead.checklistCount)throw Error("Invalid lead progress overview.");
}
function validTask(row,id){
 return uuid(row?.id)&&row.leadId===id&&typeof row.title==="string"&&positive(row.version)&&checklistStatuses.includes(row.status)&&[row.startDate,row.dueDate].every(v=>v===null||day(v))&&(row.completedAt===null||instant(row.completedAt));
}
function validEvent(row){
 return typeof row?.id==="string"&&/^(task|visit|tender|follow|calendar)-[0-9a-f-]{36}$/i.test(row.id)&&typeof row.title==="string"&&typeof row.type==="string"&&instant(row.start)&&(row.end===null||instant(row.end))&&typeof row.allDay==="boolean";
}
export function validateProgress(result,id,section,offset,limit){
 validateLead(result.lead,id);
 if(result.section!==section||result.offset!==offset||result.limit!==limit||!Number.isSafeInteger(result.count)||result.count<0||!Array.isArray(result.items)||result.items.length!==(section==="calendar_export"?result.count:Math.min(limit,Math.max(0,result.count-offset))))throw Error("Invalid lead progress page.");
 const valid=section==="checklist"?row=>validTask(row,id):section==="history"?row=>uuid(row?.id)&&instant(row.changedAt)&&["stage","assignment"].includes(row.kind):validEvent;
 if(result.items.some(row=>!valid(row))||new Set(result.items.map(row=>row.kind+":"+row.id)).size!==result.items.length)throw Error("Invalid lead progress records.");
 if(section==="checklist"&&result.count!==result.lead.checklistCount)throw Error("Invalid checklist count.");
 return result;
}
export function validateChecklistReceipt(result,id,taskId,version,status){
 validateLead(result.lead,id);
 const t=result.task;
 if(t?.id!==taskId||t.leadId!==id||t.version!==version+1||t.status!==status||(status==="DONE"?!instant(t.completedAt):t.completedAt!==null))throw Error("Invalid checklist receipt. Refresh before retrying.");
 return result;
}
export function manilaDay(value){
 return new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Manila",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(value));
}
export function eventDay(event){return event.allDay?event.start.slice(0,10):manilaDay(event.start);}
export function dateAfter(value){
 const date=new Date(value.slice(0,10)+"T00:00:00Z");date.setUTCDate(date.getUTCDate()+1);return date.toISOString().slice(0,10);
}
const escapeText=value=>String(value).replace(/\\/g,"\\\\").replace(/\r\n|\r|\n/g,"\\n").replace(/;/g,"\\;").replace(/,/g,"\\,");
const stamp=value=>new Date(value).toISOString().replace(/[-:]/g,"").replace(/\.\d{3}Z$/,"Z");
const compact=value=>value.slice(0,10).replace(/-/g,"");
function fold(line){
 const encoder=new TextEncoder();let result="",part="",size=0;
 for(const char of line){
  const length=encoder.encode(char).length;
  if(size+length>75){result+=part+"\r\n";part=" ";size=1;}
  part+=char;size+=length;
 }
 return result+part;
}
export function calendarFile(events,now=new Date()){
 const lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//APSYNTRA//Project Leads//EN","CALSCALE:GREGORIAN"];
 for(const e of events){
  lines.push("BEGIN:VEVENT","UID:"+e.id+"@apsyntra","DTSTAMP:"+stamp(now),"SUMMARY:"+escapeText(e.title),"CATEGORIES:"+escapeText(e.type));
  if(e.allDay)lines.push("DTSTART;VALUE=DATE:"+compact(e.start),"DTEND;VALUE=DATE:"+compact(dateAfter(e.end&&e.end>=e.start?e.end:e.start)));
  else{lines.push("DTSTART:"+stamp(e.start));if(e.end&&e.end>e.start)lines.push("DTEND:"+stamp(e.end));}
  lines.push("END:VEVENT");
 }
 return [...lines,"END:VCALENDAR"].map(fold).join("\r\n")+"\r\n";
}
