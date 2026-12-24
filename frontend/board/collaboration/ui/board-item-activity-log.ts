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
/** Presets are inclusive Manila calendar days, exactly like the manual date fields. */
export function activityDatePresets(now=Date.now()) {
  const through=manilaDay(now);
  const from=(days:number)=>manilaDay(now-(days-1)*86400000);
  return [
    {key:"all",label:"All dates",from:"",through:""},
    {key:"today",label:"Today",from:through,through},
    {key:"week",label:"Last 7 days",from:from(7),through},
    {key:"month",label:"Last 30 days",from:from(30),through},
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
