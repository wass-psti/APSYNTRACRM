/** Read-only helpers for the signed item Activity Log. */
export type ItemWorkspaceEvent = {
  id: string;
  eventType: string;
  message: string;
  actorName: string;
  createdAt: string;
  actorId?: string;
  columnName?: string;
  groupName?: string;
  change?: {before: unknown; after: unknown; beforeJson?: string; afterJson?: string};
};
export type ActivityFilters = {
  query: string;
  person: string;
  eventType: string;
  column: string;
  group: string;
  from: string;
  through: string;
};
export const emptyActivityFilters: ActivityFilters = {
  query: "", person: "", eventType: "", column: "", group: "", from: "", through: "",
};

export function personKey(event: ItemWorkspaceEvent): string {
  // The signed actor identifier distinguishes two people with the same name.
  return event.actorId ? "id:" + event.actorId : "name:" + event.actorName;
}

export function activityPeople(events: ItemWorkspaceEvent[]) {
  const people = new Map<string, string>();
  for (const event of events) if (!people.has(personKey(event))) people.set(personKey(event), event.actorName);
  const names = new Map<string, number>();
  for (const name of people.values()) names.set(name, (names.get(name) ?? 0) + 1);
  return [...people].map(([key, name]) => ({
    key,
    label: (names.get(name) ?? 0) > 1
      ? name + (key.startsWith("id:") ? " · " + key.slice(-8) : " · identity unavailable")
      : name,
  })).sort((a,b) => a.label.localeCompare(b.label) || a.key.localeCompare(b.key));
}
export function activityValues(events: ItemWorkspaceEvent[], field: "columnName" | "groupName" | "eventType") {
  return [...new Set(events.map(event => event[field] ?? "").filter(Boolean))].sort((a,b) => a.localeCompare(b));
}

function activityDayStart(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
  const utcDate = Date.parse(value + "T00:00:00Z");
  if (!Number.isFinite(utcDate) || new Date(utcDate).toISOString().slice(0,10) !== value) return NaN;
  // Asia/Manila is UTC+08:00; the date inputs represent local calendar days.
  return Date.parse(value + "T00:00:00+08:00");
}
export function activityDaysValid(filters: Pick<ActivityFilters, "from"|"through">) {
  const start = filters.from ? activityDayStart(filters.from) : -Infinity;
  const end = filters.through ? activityDayStart(filters.through) : Infinity;
  return !Number.isNaN(start) && !Number.isNaN(end) && start <= end;
}
function subMillisecond(value:string) {
  // PostgREST can include more precision than Date.parse's milliseconds.
  return (value.match(/:\d{2}\.(\d+)/)?.[1] ?? "").padEnd(9,"0").slice(3,9);
}
export function newestActivityFirst(a: ItemWorkspaceEvent,b: ItemWorkspaceEvent) {
  return Date.parse(b.createdAt) - Date.parse(a.createdAt)
    || subMillisecond(b.createdAt).localeCompare(subMillisecond(a.createdAt))
    || b.id.length - a.id.length
    || b.id.localeCompare(a.id);
}
/** Both signed keys must exist. JSON null and empty text are genuine values. */
export function recordedActivityValues(event: ItemWorkspaceEvent, pretty = false): {before: string; after: string} | null {
  if (!event.change ||
      !Object.hasOwn(event.change,"before") || !Object.hasOwn(event.change,"after")) return null;
  // The signed canonical JSON text preserves numeric precision beyond the JS
  // Number range. Validate syntax but never reserialize it. An incomplete
  // canonical pair is unavailable, rather than falling back to rounded values.
  if(Object.hasOwn(event.change,"beforeJson")||Object.hasOwn(event.change,"afterJson")) {
    const before=event.change.beforeJson,after=event.change.afterJson;
    if(typeof before!=="string"||typeof after!=="string") return null;
    try {JSON.parse(before);JSON.parse(after);} catch {return null;}
    return {before,after};
  }
  try {
    const encode = (value:unknown) => JSON.stringify(value,(_key,entry:unknown)=>{
      if (entry === undefined || typeof entry === "function" || typeof entry === "symbol" ||
          typeof entry === "bigint" || typeof entry === "number" && !Number.isFinite(entry)) {
        throw Error("Invalid recorded JSON value.");
      }
      return entry;
    },pretty?2:undefined);
    const before=encode(event.change.before), after=encode(event.change.after);
    return typeof before === "string" && typeof after === "string" ? {before,after} : null;
  } catch { return null; }
}
/** Keep JSON types distinct in the UI. Only strings are decoded for display;
 * canonical number and structured text are shown verbatim, without rounding.
 */
export function activityDisplayValue(json:string) {
  const value=json.trim();
  if(value.startsWith('"')) {
    const text=JSON.parse(value) as string;
    return {text:text===""?'""':text,kind:text===""?"Empty text":"Text"};
  }
  if(value==="null") return {text:json,kind:"Null"};
  if(value==="true"||value==="false") return {text:json,kind:"Boolean"};
  if(value.startsWith("[")) return {text:json,kind:"Array"};
  if(value.startsWith("{")) return {text:json,kind:"Object"};
  return {text:json,kind:"Number"};
}
type FacetKey = "person" | "eventType" | "column" | "group";
const facetKeys:FacetKey[] = ["person","eventType","column","group"];
const facetValue = (event:ItemWorkspaceEvent,key:FacetKey) => {
  if (key === "person") return personKey(event);
  if (key === "eventType") return event.eventType;
  return (key==="column"?event.columnName:event.groupName)??"";
};
function matchesQuery(event:ItemWorkspaceEvent,query:string) {
  if (!query) return true;
  const recorded=recordedActivityValues(event);
  return [event.message,event.eventType,event.actorName,event.columnName,event.groupName,recorded?.before,recorded?.after]
    .join(" ").toLocaleLowerCase().includes(query);
}
function dateBounds(filters:Pick<ActivityFilters,"from"|"through">) {
  return {
    from:filters.from?activityDayStart(filters.from):-Infinity,
    through:filters.through?activityDayStart(filters.through)+86400000:Infinity,
    valid:activityDaysValid(filters),
  };
}
function withinBounds(time:number,bounds:ReturnType<typeof dateBounds>) {
  return bounds.valid && time>=bounds.from && time<bounds.through;
}
export function filteredActivity(events: ItemWorkspaceEvent[], filters: ActivityFilters) {
  const bounds=dateBounds(filters);
  const query=filters.query.trim().toLocaleLowerCase();
  return events.filter(event => withinBounds(Date.parse(event.createdAt),bounds) && matchesQuery(event,query) &&
    facetKeys.every(key=>!filters[key] || facetValue(event,key)===filters[key])).sort(newestActivityFirst);
}
export type ActivityFacetOption = {key:string;label:string;count:number};
export type ActivityFacet = {all:number;options:ActivityFacetOption[]};

function manilaDay(now:number) {
  return new Date(now+8*3600000).toISOString().slice(0,10);
}
/** Calendar periods in Manila time, as in the reference: this week starts on Monday. */
export function activityDatePresets(now=Date.now()) {
  const through=manilaDay(now);
  const weekday=(new Date(now+8*3600000).getUTCDay()+6)%7;
  return [
    {key:"all",label:"All dates",from:"",through:""},
    {key:"today",label:"Today",from:through,through},
    {key:"week",label:"This Week",from:manilaDay(now-weekday*86400000),through},
    {key:"month",label:"This Month",from:through.slice(0,8)+"01",through},
    {key:"year",label:"This Year",from:through.slice(0,5)+"01-01",through},
  ];
}
export function activityDatePresetKey(filters:Pick<ActivityFilters,"from"|"through">,now=Date.now()) {
  return activityDatePresets(now).find(range=>range.from===filters.from&&range.through===filters.through)?.key??"custom";
}

/** Complete-snapshot, disjunctive facets: ignore only the option's own filter.
 * All zero-count choices stay available, including selected values removed by a refresh.
 */
export function activityFacets(events:ItemWorkspaceEvent[],filters:ActivityFilters,now=Date.now()) {
  const choices:Record<FacetKey,{key:string;label:string}[]> = {
    person:activityPeople(events),
    eventType:activityValues(events,"eventType").map(key=>({key,label:key})),
    column:activityValues(events,"columnName").map(key=>({key,label:key})),
    group:activityValues(events,"groupName").map(key=>({key,label:key})),
  };
  const facets={} as Record<FacetKey,ActivityFacet>;
  const counters={} as Record<FacetKey,Map<string,ActivityFacetOption>>;
  for(const key of facetKeys) {
    const selected=filters[key];
    if(selected&&!choices[key].some(option=>option.key===selected)) {
      // A removed identity has no current signed display name. Never show its raw UUID.
      choices[key].push({key:selected,label:key==="person"?"Selected person (unavailable)":selected});
    }
    const options=choices[key].map(option=>({...option,count:0}));
    facets[key]={all:0,options};
    counters[key]=new Map(options.map(option=>[option.key,option]));
  }
  const periods=activityDatePresets(now).map(option=>({...option,count:0}));
  const periodBounds=periods.map(dateBounds);
  const bounds=dateBounds(filters),query=filters.query.trim().toLocaleLowerCase();
  for(const event of events) {
    if(!matchesQuery(event,query)) continue;
    const time=Date.parse(event.createdAt);
    const values=facetKeys.map(key=>facetValue(event,key));
    const matches=facetKeys.map((key,index)=>!filters[key]||values[index]===filters[key]);
    if(matches.every(Boolean)) {
      periods.forEach((period,index)=>{if(withinBounds(time,periodBounds[index]))period.count++;});
    }
    if(!withinBounds(time,bounds)) continue;
    facetKeys.forEach((key,index)=>{
      if(!matches.every((match,other)=>other===index||match)) return;
      facets[key].all++;
      const option=counters[key].get(values[index]);
      if(option) option.count++;
    });
  }
  return {...facets,periods};
}
export function columnChanges(events: ItemWorkspaceEvent[]) {
  // The signed backend explicitly identifies cell updates. Do not infer them
  // from unrelated item or update events, even if their messages mention a column.
  return events.filter(event => event.eventType === "item.cell_updated");
}

/** What the board knows about its columns and groups, to show names and colours instead of stored ids. */
export type ActivityBoard = {
  title?: string;
  columns?: {name:string;type:string;labels?:{id:string;name:string;color:string}[]}[];
  groups?: {title:string;color:string}[];
  people?: Record<string,string>;
};
export type ActivityValue = {text:string;color?:string;empty?:boolean};
export type ActivityDetail = {name?:string;before:ActivityValue;after:ActivityValue};

const EVENT_LABELS:Record<string,string> = {
  "item.created":"Created","item.updated":"Updated","item.moved":"Moved","item.duplicated":"Duplicated",
  "item.archived":"Archived","item.trashed":"Deleted","item.deleted":"Deleted","item.restored":"Restored",
  "item.transferred_in":"Moved here","item.transferred_out":"Moved to another board",
  "item.update_added":"Update posted","item.update_edited":"Update edited","item.update_deleted":"Update deleted",
  "item.update_reply_added":"Reply posted","item.update_reply_edited":"Reply edited","item.update_reply_deleted":"Reply deleted",
  "item.update_checklist_changed":"Checklist","item.update_pin_changed":"Update pin",
  "item.file_added":"File added","item.file_deleted":"File deleted",
  "item.member_added":"Member added","item.member_removed":"Member removed",
};
export function activityEventLabel(event:ItemWorkspaceEvent) {
  if(event.eventType==="item.cell_updated") return event.columnName||"Column";
  return EVENT_LABELS[event.eventType]??(event.message||event.eventType.replace(/^\w+\./,"").replace(/_/g," "));
}
const EMPTY:ActivityValue = {text:"\u2013",empty:true};
const ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const shortDate=(value:string)=>new Date(value+"T12:00:00Z").toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric",timeZone:"UTC"});
function readable(value:unknown,json:string,column:NonNullable<ActivityBoard["columns"]>[number]|undefined,board:ActivityBoard):ActivityValue {
  if(value===null||value===""||Array.isArray(value)&&!value.length) return EMPTY;
  const label=(entry:unknown)=>typeof entry==="string"?column?.labels?.find(row=>row.id===entry):undefined;
  const plain=(entry:unknown):string|null=>typeof entry==="string"
    ? label(entry)?.name??(ID.test(entry)?board.people?.[entry]??"Someone":entry)
    : typeof entry==="boolean"?(entry?"Checked":"Not checked"):null;
  if(typeof value==="string") {
    const found=label(value);
    // The stored empty label is an empty cell, never a value of its own.
    if(value==="mb107_default") return EMPTY;
    if(found&&column?.type==="status") return {text:found.name,color:found.color};
    if(/^\d{4}-\d{2}-\d{2}$/.test(value)&&(!column||["date","timeline"].includes(column.type))) return {text:shortDate(value)};
    return {text:plain(value)!};
  }
  if(typeof value==="boolean") return {text:plain(value)!};
  if(Array.isArray(value)&&value.every(entry=>typeof entry==="string")) return {text:value.map(plain).join(", ")};
  if(value&&typeof value==="object"&&!Array.isArray(value)) {
    const row=value as Record<string,unknown>,start=row.start??row.from,end=row.end??row.to;
    if(typeof start==="string"&&typeof end==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(start)&&/^\d{4}-\d{2}-\d{2}$/.test(end)) return {text:shortDate(start)+" \u2013 "+shortDate(end)};
  }
  // Numbers and structured values keep the exact signed text.
  return {text:json};
}
/** Old and new values in words. Null when the change was not recorded. */
export function activityDetails(event:ItemWorkspaceEvent,board:ActivityBoard={}):ActivityDetail[]|null {
  const recorded=recordedActivityValues(event);
  if(!recorded) return null;
  const before=JSON.parse(recorded.before) as unknown,after=JSON.parse(recorded.after) as unknown;
  const isRow=(value:unknown):value is Record<string,unknown>=>value!==null&&typeof value==="object"&&!Array.isArray(value);
  if(event.eventType!=="item.cell_updated"&&isRow(before)&&isRow(after)) {
    return [...new Set([...Object.keys(before),...Object.keys(after)])]
      .filter(key=>JSON.stringify(before[key]??null)!==JSON.stringify(after[key]??null))
      .map(key=>({name:key.replace(/_/g," ").replace(/^./,first=>first.toUpperCase()),
        before:readable(before[key]??null,JSON.stringify(before[key]??null),undefined,board),after:readable(after[key]??null,JSON.stringify(after[key]??null),undefined,board)}));
  }
  const column=board.columns?.find(row=>row.name===event.columnName);
  return [{before:readable(before,recorded.before,column,board),after:readable(after,recorded.after,column,board)}];
}
