import {useEffect,useMemo,useRef,useState} from "react";
import {Activity,ArrowRight,FileSpreadsheet,SlidersHorizontal} from "lucide-react";
import {
  activityDatePresetKey,activityDaysValid,activityDisplayValue,activityFacets,columnChanges,emptyActivityFilters,filteredActivity,recordedActivityValues,
  type ActivityFilters,type ItemWorkspaceEvent
} from "./board-item-activity-log";
import {activityWorkbook,activityXlsxMime} from "./board-item-activity-export";
export type {ItemWorkspaceEvent} from "./board-item-activity-log";

type Props = {
  events: ItemWorkspaceEvent[];
  query: string;
  current: ()=>boolean;
};
const dateTime = new Intl.DateTimeFormat("en-PH",{
  dateStyle:"medium",timeStyle:"medium",timeZone:"Asia/Manila"
});

/** Signed item activity: local filters, no extra per-event request or write. */
export function BoardItemActivityLog({events,query,current}:Props) {
  const [filters,setFilters] = useState<ActivityFilters>(emptyActivityFilters);
  const [feedback,setFeedback] = useState("");
  const [limit,setLimit] = useState(50);
  const active = useRef(true);
  useEffect(()=>{active.current=true;return ()=>{active.current=false;};},[]);
  const appliedFilters = {...filters,query};
  // Use today's Manila midnight so the memo remains stable during interaction.
  const now=Math.floor((Date.now()+8*3600000)/86400000)*86400000-8*3600000;
  const facets=useMemo(()=>activityFacets(events,{...filters,query},now),[events,filters,query,now]);
  const periodKey=activityDatePresetKey(filters,now);
  const validDays = activityDaysValid(appliedFilters);
  const visibleEvents = useMemo(()=>filteredActivity(events,{...filters,query}),[events,filters,query]);
  useEffect(()=>setLimit(50),[filters,query,events]);
  const exportCount = columnChanges(visibleEvents).length;
  const hasFilters = Object.entries(filters).some(([key,value])=>key!=="query"&&value!=="");
  function changeFilter(key:keyof ActivityFilters,value:string) {
    setFeedback("");setFilters(prior=>({...prior,[key]:value}));
  }
  function selectPeriod(value:string) {
    const period=facets.periods.find(option=>option.key===value);
    if(period) {setFeedback("");setFilters(prior=>({...prior,from:period.from,through:period.through}));}
  }
  function resetFilters() {setFilters(emptyActivityFilters);setFeedback("");}
  function exportChanges() {
    if (!active.current||!current()||!exportCount) return;
    setFeedback("");
    try {
      const workbook = activityWorkbook(visibleEvents);
      if (!active.current||!current()) return;
      const blob = new Blob([new Uint8Array(workbook)],{type:activityXlsxMime});
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href=url;link.download="board-item-column-changes.xlsx";
      try {document.body.append(link);link.click();}
      finally {link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
    } catch {
      if (active.current&&current()) setFeedback("The activity workbook could not be created. Try again after narrowing the filters.");
    }
  }

  const countLabel=(label:string,count:number)=>label+" ("+count.toLocaleString("en-PH")+")";
  return <>
    <fieldset className="bu-activity-filters">
      <legend><SlidersHorizontal size={15} aria-hidden="true"/> Filter activity</legend>
      <div className="bu-activity-filter-grid">
        <label>Person<select aria-label="Person" value={filters.person} onChange={event=>changeFilter("person",event.target.value)}>
          <option value="">{countLabel("Everyone",facets.person.all)}</option>{facets.person.options.map(option=><option key={option.key} value={option.key}>{countLabel(option.label,option.count)}</option>)}
        </select></label>
        <label>Event<select aria-label="Event" value={filters.eventType} onChange={event=>changeFilter("eventType",event.target.value)}>
          <option value="">{countLabel("All events",facets.eventType.all)}</option>{facets.eventType.options.map(option=><option key={option.key} value={option.key}>{countLabel(option.label,option.count)}</option>)}
        </select></label>
        {facets.column.options.length>0&&<label>Column<select aria-label="Column" value={filters.column} onChange={event=>changeFilter("column",event.target.value)}>
          <option value="">{countLabel("All columns",facets.column.all)}</option>{facets.column.options.map(option=><option key={option.key} value={option.key}>{countLabel(option.label,option.count)}</option>)}
        </select></label>}
        {facets.group.options.length>0&&<label>Group<select aria-label="Group" value={filters.group} onChange={event=>changeFilter("group",event.target.value)}>
          <option value="">{countLabel("All groups",facets.group.all)}</option>{facets.group.options.map(option=><option key={option.key} value={option.key}>{countLabel(option.label,option.count)}</option>)}
        </select></label>}
        <label>Date range<select aria-label="Date range" value={periodKey} onChange={event=>selectPeriod(event.target.value)}>
          {facets.periods.map(period=><option key={period.key} value={period.key}>{countLabel(period.label,period.count)}</option>)}
          {periodKey==="custom"&&<option value="custom">{countLabel("Custom range",visibleEvents.length)}</option>}
        </select></label>
        <label>From (Manila)<input aria-label="From (Manila)" type="date" value={filters.from} max={filters.through||undefined} onChange={event=>changeFilter("from",event.target.value)}/></label>
        <label>Through (Manila)<input aria-label="Through (Manila)" type="date" value={filters.through} min={filters.from||undefined} onChange={event=>changeFilter("through",event.target.value)}/></label>
      </div>
      <div className="bu-activity-tools">
        <button className="bu-secondary" type="button" disabled={!hasFilters} onClick={resetFilters}>Reset filters</button>
        <button className="bu-secondary" type="button" disabled={!exportCount||!validDays} onClick={exportChanges}>
          <FileSpreadsheet size={17} aria-hidden="true"/> Export to Excel
        </button>
      </div>
      <small>Excel includes column changes only ({exportCount.toLocaleString("en-PH")} matching).</small>
      {!validDays&&<p role="alert" className="bu-feedback">Choose a valid date range.</p>}
    </fieldset>
    <p className="bu-activity-count" role="status">{visibleEvents.length.toLocaleString("en-PH")} of {events.length.toLocaleString("en-PH")} recorded events · Newest first</p>
    {visibleEvents.length>0
      ?<ol className="bu-workspace-list bu-activity-list">{visibleEvents.slice(0,limit).map(event=>
        <li key={event.id}>
          <Activity size={18} aria-hidden="true"/>
          <div className="bu-workspace-meta">
            <strong>{event.actorName}</strong>
            <p>{event.message||event.eventType}</p>
            <ActivityChange event={event}/>
            <small>{[event.eventType,event.columnName,event.groupName].filter(Boolean).join(" · ")}</small>
            <small><time dateTime={event.createdAt} title={event.createdAt}>{dateTime.format(new Date(event.createdAt))} PHT</time></small>
          </div>
        </li>
      )}</ol>
      :<div className="bu-state bu-empty"><Activity size={32} aria-hidden="true"/>
        <h3>{hasFilters||query.trim()?"No matching activity":"No recorded item activity"}</h3>
        <p>{hasFilters||query.trim()?"Try different filters or search.":"Signed item changes appear here."}</p>
      </div>}
    {visibleEvents.length>limit&&<div className="bu-state"><button className="bu-secondary" type="button" onClick={()=>setLimit(value=>value+50)}>Load earlier activity</button></div>}
    {feedback&&<p className="bu-feedback" role="status">{feedback}</p>}
  </>;
}

function ActivityChange({event}:{event:ItemWorkspaceEvent}) {
  const change=recordedActivityValues(event,true);
  if(!change) return event.eventType==="item.cell_updated"||event.eventType==="item.updated"
    ? <small className="bu-activity-unrecorded">Previous/new value not recorded</small> : null;
  const before=activityDisplayValue(change.before),after=activityDisplayValue(change.after);
  return <div className="bu-activity-change" role="group" aria-label="Recorded value change">
    <div><span>Previous · {before.kind}</span><code>{before.text}</code></div>
    <ArrowRight size={16} aria-hidden="true"/>
    <div><span>New · {after.kind}</span><code>{after.text}</code></div>
  </div>;
}
