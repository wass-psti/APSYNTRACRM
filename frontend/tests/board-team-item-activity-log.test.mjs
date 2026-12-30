import test from "node:test";
import assert from "node:assert/strict";
import {unzipSync,strFromU8} from "fflate";
import {
 activityDetails,activityEventLabel,activityDatePresetKey,activityDatePresets,activityDaysValid,activityDisplayValue,activityFacets,activityPeople,activityValues,columnChanges,emptyActivityFilters,filteredActivity,recordedActivityValues
} from "../board/collaboration/ui/board-item-activity-log.ts";
import {activityExportRows,activityWorkbook,activityXlsxMime} from "../board/collaboration/ui/board-item-activity-export.ts";

const events=[
 {id:"3",eventType:"item.cell_updated",message:"Column updated",actorName:"Same Person",actorId:"11111111-1111-4111-8111-111111111111",createdAt:"2026-12-23T16:00:00.123456Z",columnName:"Status",change:{before:null,after:""}},
 {id:"9",eventType:"item.created",message:"Item added",actorName:"Different Person",createdAt:"2026-12-23T15:59:59Z"},
 {id:"9999999999999999999",eventType:"item.cell_updated",message:"=HYPERLINK('example') & <sent>",actorName:"Same Person",actorId:"22222222-2222-4222-8222-222222222222",createdAt:"2026-12-23T16:00:00.123457Z",columnName:"Notes _x000A_",change:{before:"=SUM(1,2)",after:[false,0,{label:"<script>example</script>"}]}},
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
 assert.match(sheet,/autoFilter ref="A1:H4"/);
 assert.match(sheet,/r="F2" t="inlineStr"><is><t xml:space="preserve">&quot;=SUM\(1,2\)&quot;/);
 assert.match(sheet,/r="G2" t="inlineStr"><is><t xml:space="preserve">\[false,0,\{&quot;label&quot;:&quot;&lt;script&gt;example&lt;\/script&gt;&quot;\}\]/);
 assert.match(sheet,/r="H2" t="inlineStr"><is><t xml:space="preserve">Recorded/);
 assert.match(sheet,/r="H3" t="inlineStr"><is><t xml:space="preserve">Not recorded/);
 assert.match(sheet,/r="F4" t="inlineStr"><is><t xml:space="preserve">null/);
 assert.match(sheet,/r="G4" t="inlineStr"><is><t xml:space="preserve">&quot;&quot;/);
 assert.ok(!sheet.includes("Item moved"));
 assert.ok(!sheet.includes("Item added"));
 assert.deepEqual(activityExportRows(filteredActivity(events,filters({eventType:"item.created"}))).length,1);
 assert.throws(()=>activityWorkbook([{...events[0],message:"a".repeat(32768)}]),/cell character limit/);
});

test("Recorded value pairs preserve genuine null, empty text, scalar and structured values, never invent missing data",()=>{
 assert.deepEqual(recordedActivityValues(events[0]),{before:"null",after:'""'});
 assert.deepEqual(recordedActivityValues({...events[0],change:{before:false,after:0}}),{before:"false",after:"0"});
 assert.deepEqual(recordedActivityValues(events[2]),{before:'"=SUM(1,2)"',after:'[false,0,{"label":"<script>example</script>"}]'});
 assert.match(recordedActivityValues(events[2],true).after,/\n  false,/);
 assert.equal(recordedActivityValues(events[4]),null);
 assert.equal(recordedActivityValues({...events[0],change:{before:null}}),null);
 assert.equal(recordedActivityValues({...events[0],change:{before:undefined,after:0}}),null);
 assert.equal(recordedActivityValues({...events[0],change:{before:{bad:NaN},after:false}}),null);
 const itemEdit={...events[0],eventType:"item.updated",change:{before:{title:"Old"},after:{title:"New"}}};
 assert.deepEqual(recordedActivityValues(itemEdit),{before:'{"title":"Old"}',after:'{"title":"New"}'});
 assert.equal(activityExportRows([itemEdit]).length,1);
 assert.deepEqual(filteredActivity(events,filters({query:"<script>example</script>"})).map(event=>event.id),["9999999999999999999"]);
 const workbookRows=activityExportRows(events);
 assert.deepEqual(workbookRows[1].slice(5),['"=SUM(1,2)"','[false,0,{"label":"<script>example</script>"}]',"Recorded"]);
 assert.deepEqual(workbookRows[2].slice(5),["","","Not recorded"]);
 assert.deepEqual(workbookRows[3].slice(5),["null",'""',"Recorded"]);
});
test("Each facet counts the whole signed snapshot under all other filters, retaining selected zero-count values",()=>{
 const selection=filters({person:"id:11111111-1111-4111-8111-111111111111",eventType:"item.cell_updated",column:"Notes _x000A_"});
 const options=activityFacets(events,selection,Date.parse("2026-12-23T16:00:00Z"));
 const number=(facet,key)=>facet.options.find(option=>option.key===key).count;
 assert.equal(filteredActivity(events,selection).length,0);
 assert.equal(options.person.all,1);
 assert.equal(number(options.person,selection.person),0);
 assert.equal(number(options.person,"id:22222222-2222-4222-8222-222222222222"),1);
 assert.equal(options.column.all,2);
 assert.equal(number(options.column,"Status"),2);
 assert.equal(number(options.column,selection.column),0);
 assert.equal(options.eventType.all,0);
 const noIdentity=activityFacets(events,filters({person:"id:77777777-7777-4777-8777-777777777777"}));
 const selected=noIdentity.person.options.find(option=>option.key==="id:77777777-7777-4777-8777-777777777777");
 assert.deepEqual(selected,{key:"id:77777777-7777-4777-8777-777777777777",label:"Selected person (unavailable)",count:0});
 assert.equal(noIdentity.person.all,5);
 const searchAndDate=activityFacets(events,filters({query:"column",from:"2026-12-24",through:"2026-12-24"}));
 assert.equal(searchAndDate.person.all,2);
 assert.equal(number(searchAndDate.eventType,"item.cell_updated"),2);
 const withGroup=activityFacets(events,filters({group:"Group A",eventType:"item.cell_updated"}));
 assert.equal(withGroup.group.all,3);
 assert.equal(number(withGroup.group,"Group A"),0);
});
test("Date presets count inclusive Manila calendar days across the full snapshot ignoring manual dates only",()=>{
 const now=Date.parse("2026-12-23T16:00:00Z");
 const periods=activityDatePresets(now);
 assert.deepEqual(periods.slice(1).map(({from,through})=>[from,through]),[
  ["2026-12-24","2026-12-24"],["2026-12-21","2026-12-24"],["2026-12-01","2026-12-24"],["2026-01-01","2026-12-24"]
 ]);
 const result=activityFacets(events,filters({from:"2026-12-25",through:"2026-12-25"}),now);
 assert.deepEqual(result.periods.map(option=>option.count),[5,3,4,4,4]);
 assert.equal(activityDatePresetKey(periods[1],now),"today");
 assert.equal(activityDatePresetKey({from:"2026-12-22",through:"2026-12-23"},now),"custom");
 const owner=activityFacets(events,filters({person:"id:11111111-1111-4111-8111-111111111111",from:"2026-12-25"}),now);
 assert.deepEqual(owner.periods.map(option=>option.count),[2,2,2,2,2]);
 assert.equal(owner.person.all,1);
 const larger=Array.from({length:105},(_,i)=>({...events[0],id:String(i+1)}));
 const all=activityFacets(larger,filters({}),now);
 assert.equal(all.eventType.options[0].count,105);
 assert.equal(all.periods.find(period=>period.key==="today").count,105);
});

test("Canonical signed JSON text preserves arbitrary numeric precision through display and export",()=>{
 const change={before:9007199254740992,after:{value:1.1234567890123457},beforeJson:"9007199254740993",afterJson:'{"value": 1.12345678901234567890123456789}'};
 const event={...events[0],change};
 assert.deepEqual(recordedActivityValues(event,true),{before:change.beforeJson,after:change.afterJson});
 assert.deepEqual(activityDisplayValue(change.beforeJson),{text:"9007199254740993",kind:"Number"});
 assert.deepEqual(activityDisplayValue(change.afterJson),{text:change.afterJson,kind:"Object"});
 assert.deepEqual(activityDisplayValue('"null"'),{text:"null",kind:"Text"});
 assert.deepEqual(activityDisplayValue('null'),{text:"null",kind:"Null"});
 assert.deepEqual(activityDisplayValue('""'),{text:'""',kind:"Empty text"});
 assert.deepEqual(activityDisplayValue('false'),{text:"false",kind:"Boolean"});
 assert.deepEqual(activityDisplayValue('"=SUM(1,2)"'),{text:"=SUM(1,2)",kind:"Text"});
 assert.deepEqual(activityExportRows([event])[1].slice(5),[change.beforeJson,change.afterJson,"Recorded"]);
 assert.equal(recordedActivityValues({...event,change:{...change,afterJson:undefined}}),null);
 assert.equal(recordedActivityValues({...event,change:{...change,beforeJson:"not JSON"}}),null);
 assert.deepEqual(filteredActivity([event],filters({query:"9007199254740993"})),[event]);
 const sheet=strFromU8(unzipSync(activityWorkbook([event]))["xl/worksheets/sheet1.xml"]);
 assert.match(sheet,/9007199254740993/);
 assert.match(sheet,/1\.12345678901234567890123456789/);
});

test("Calendar periods start on Monday, the 1st and 1 January, in Manila time",()=>{
 // Monday 1 March 2027, 00:30 in Manila; still Sunday in UTC.
 const ranges=Object.fromEntries(activityDatePresets(Date.parse("2027-02-28T16:30:00Z")).map(row=>[row.key,row.from]));
 assert.deepEqual(ranges,{all:"",today:"2027-03-01",week:"2027-03-01",month:"2027-03-01",year:"2027-01-01"});
 assert.equal(activityDatePresets(Date.parse("2027-01-03T04:00:00Z"))[2].from,"2026-12-28","a Sunday belongs to the week before");
});
test("Activity rows show names and colours, never stored ids or raw JSON for ordinary values",()=>{
 const board={people:{"11111111-1111-4111-8111-111111111111":"Ana Cruz"},columns:[
  {name:"Status",type:"status",labels:[{id:"done",name:"Done",color:"#00c875"},{id:"mb107_default",name:"Default Label",color:"#c4c4c4"}]},
  {name:"Date",type:"date"},{name:"Tags",type:"dropdown",labels:[{id:"a",name:"Alpha",color:"#000"}]},{name:"Owner",type:"people"},{name:"Notes",type:"text"}]};
 const pair=(columnName,before,after)=>activityDetails({...events[0],columnName,change:{before,after}},board)[0];
 assert.deepEqual(pair("Status","mb107_default","done"),{before:{text:"\u2013",empty:true},after:{text:"Done",color:"#00c875"}});
 assert.equal(pair("Date",null,"2026-12-30").after.text,"Dec 30, 2026");
 assert.equal(pair("Tags",[],["a","gone"]).after.text,"Alpha, gone");
 assert.equal(pair("Owner",null,["11111111-1111-4111-8111-111111111111"]).after.text,"Ana Cruz");
 assert.equal(pair("Notes","2026-12-30","x").before.text,"2026-12-30","text that looks like a date stays text");
 assert.equal(activityDetails({...events[0],change:undefined}),null);
 assert.equal(activityDetails({...events[0],columnName:"Budget",change:{before:1,after:2,beforeJson:"9007199254740993",afterJson:"2"}}).at(0).before.text,"9007199254740993");
 assert.deepEqual(activityDetails({...events[0],eventType:"item.updated",change:{before:{title:"A",notes:"n"},after:{title:"B",notes:"n"}}}),
  [{name:"Title",before:{text:"A"},after:{text:"B"}}]);
 assert.equal(activityEventLabel({...events[0],eventType:"item.created"}),"Created");
 assert.equal(activityEventLabel(events[0]),"Status");
 assert.equal(activityEventLabel({...events[0],eventType:"item.something_new",message:""}),"something new");
});
