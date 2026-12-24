import test from "node:test";
import assert from "node:assert/strict";
import {unzipSync,strFromU8} from "fflate";
import {
 activityDaysValid,activityPeople,activityValues,columnChanges,emptyActivityFilters,filteredActivity
} from "../board/collaboration/ui/board-item-activity-log.ts";
import {activityExportRows,activityWorkbook,activityXlsxMime} from "../board/collaboration/ui/board-item-activity-export.ts";

const events=[
 {id:"3",eventType:"item.cell_updated",message:"Column updated",actorName:"Same Person",actorId:"11111111-1111-4111-8111-111111111111",createdAt:"2026-12-23T16:00:00.123456Z",columnName:"Status"},
 {id:"9",eventType:"item.created",message:"Item added",actorName:"Different Person",createdAt:"2026-12-23T15:59:59Z"},
 {id:"9999999999999999999",eventType:"item.cell_updated",message:"=HYPERLINK('example') & <sent>",actorName:"Same Person",actorId:"22222222-2222-4222-8222-222222222222",createdAt:"2026-12-23T16:00:00.123457Z",columnName:"Notes _x000A_"},
 {id:"4",eventType:"item.moved",message:"Item moved",actorName:"Different Person",createdAt:"2026-12-24T16:00:00Z",groupName:"Group A"},
 {id:"5",eventType:"item.cell_updated",message:"Column updated",actorName:"Same Person",actorId:"11111111-1111-4111-8111-111111111111",createdAt:"2026-12-23T16:00:00.123457Z",columnName:"Status"}
];
const filters=changes=>({...emptyActivityFilters,...changes});
test("Activity chronology uses timestamp precision and exact event IDs without mutating the signed snapshot",()=>{
 assert.deepEqual(filteredActivity(events,filters({})).map(event=>event.id),["4","9999999999999999999","5","3","9"]);
 assert.deepEqual(events.map(event=>event.id),["3","9","9999999999999999999","4","5"]);
});
test("Activity person filter distinguishes duplicate display names and combines with event, column, group and search",()=>{
 const people=activityPeople(events);
 assert.equal(people.length,3);
 assert.notEqual(people[1].label,people[2].label);
 assert.deepEqual(filteredActivity(events,filters({person:"id:11111111-1111-4111-8111-111111111111",eventType:"item.cell_updated",column:"Status",query:"column"})).map(event=>event.id),["5","3"]);
 assert.deepEqual(filteredActivity(events,filters({group:"Group A",query:"MOVED"})).map(event=>event.id),["4"]);
 assert.deepEqual(activityValues(events,"columnName"),["Notes _x000A_","Status"]);
});
test("Date range uses inclusive Manila calendar days, not local browser time",()=>{
 assert.deepEqual(filteredActivity(events,filters({from:"2026-12-24",through:"2026-12-24"})).map(event=>event.id),["9999999999999999999","5","3"]);
 assert.deepEqual(filteredActivity(events,filters({through:"2026-12-23"})).map(event=>event.id),["9"]);
 assert.deepEqual(filteredActivity(events,filters({from:"2026-12-25"})).map(event=>event.id),["4"]);
 assert.equal(activityDaysValid(filters({from:"2026-02-30"})),false);
 assert.equal(activityDaysValid(filters({from:"2026-12-25",through:"2026-12-24"})),false);
 assert.deepEqual(filteredActivity(events,filters({from:"2026-02-30"})),[]);
});
test("Excel contains only matching column changes and preserves exact IDs, original timestamps, and literal text",()=>{
 const selected=filteredActivity(events,filters({eventType:"item.cell_updated",through:"2026-12-24"}));
 assert.equal(columnChanges(events).length,3);
 const matrix=activityExportRows(events);
 assert.deepEqual(matrix.slice(1).map(row=>row[4]),["9999999999999999999","5","3"]);
 assert.equal(matrix[1][0],"2026-12-23T16:00:00.123457Z");
 assert.equal(matrix[1][2],"Notes _x000A_");
 const archive=unzipSync(activityWorkbook(selected));
 assert.equal(Object.keys(archive).length,5);
 assert.ok(activityXlsxMime.includes("spreadsheetml.sheet"));
 const sheet=strFromU8(archive["xl/worksheets/sheet1.xml"]);
 assert.match(sheet,/r="E2" t="inlineStr"><is><t xml:space="preserve">9999999999999999999/);
 assert.match(sheet,/=HYPERLINK\(&apos;example&apos;\) &amp; &lt;sent&gt;/);
 assert.match(sheet,/Notes _x005F_x000A_/);
 assert.ok(!sheet.includes("<f>"));
 assert.match(sheet,/autoFilter ref="A1:E4"/);
 assert.ok(!sheet.includes("Item moved"));
 assert.ok(!sheet.includes("Item added"));
 assert.deepEqual(activityExportRows(filteredActivity(events,filters({eventType:"item.created"}))).length,1);
 assert.throws(()=>activityWorkbook([{...events[0],message:"a".repeat(32768)}]),/cell character limit/);
});
