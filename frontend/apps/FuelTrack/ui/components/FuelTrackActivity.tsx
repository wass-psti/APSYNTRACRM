import { Input } from "../../../../react/ui/Input";
import { FuelTrackIcon, type FuelTrackIconName } from "./FuelTrackIcon";
import { Button } from "../../../../react/ui/Button";
import { cn } from "../../../../react/ui/utils";
import type {FuelTrackActivityEvent,FuelTrackActivityModel} from "../types";
type Props={model:FuelTrackActivityModel|null;busy:boolean;error:string};
const dateFormat=new Intl.DateTimeFormat("en-PH",{timeZone:"Asia/Manila",month:"short",day:"numeric",hour:"numeric",minute:"2-digit"});
function symbol(type:string){return ({submitted:"file-text",approved:"check",rejected:"x",completed:"circle-check",other:"circle-dot"} as Record<string,FuelTrackIconName>)[type]||"circle-dot";}
function initials(actor:string){return actor.trim().split(/\s+/).filter(Boolean).slice(0,2).map(p=>Array.from(p)[0]||"").join("").toUpperCase()||"A";}
function EventCard({event:e,model}:{event:FuelTrackActivityEvent;model:FuelTrackActivityModel}){
 const expanded=model.expandedId===e.id,search=[e.actor,e.title,e.message,e.requestId,e.eventType].join(" ").toLocaleLowerCase();
 const hidden=!!model.query&&!search.includes(model.query),kind=e.type==="other"?e.eventType:e.type;
 const description=e.message||(e.requestId?"Request "+e.requestId:"Open this event to review its audit details");
 return <li className="ft3-activity-entry" data-search-text={search} hidden={hidden}><article className="ft3-activity-card">
  <button type="button" className="ft3-activity-event" data-action="ft3-activity-expand" data-id={e.id} aria-expanded={expanded} aria-label={(expanded?"Hide":"Show")+" details for "+e.title}>
   <span className={"ft3-activity-event-marker ft3-activity-marker-"+e.type} aria-hidden="true"><FuelTrackIcon name={symbol(e.type)} /></span><span className="ft3-activity-avatar" aria-hidden="true">{initials(e.actor)}</span>
   <span className="ft3-activity-summary"><span className="ft3-activity-title-row"><strong>{e.title}</strong><span className={"ft3-activity-kind ft3-activity-kind-"+e.type}>{kind}</span></span><small><b>{e.actor}</b><span aria-hidden="true"> · </span>{description}</small></span>
   <time dateTime={e.at}>{dateFormat.format(new Date(e.at))}</time><span className="ft3-activity-event-chevron" aria-hidden="true"><FuelTrackIcon name={expanded?"chevron-left":"chevron-right"} /></span>
  </button>
  {expanded?<div className="ft3-activity-detail"><div className="ft3-activity-detail-heading"><span>EVENT RECORD</span><strong>Audit details</strong></div><dl>
   <div><dt>Actor</dt><dd>{e.actor}</dd></div><div><dt>Event type</dt><dd>{e.eventType}</dd></div><div><dt>Details</dt><dd>{e.message||"—"}</dd></div><div><dt>Request reference</dt><dd>{e.requestId||"—"}</dd></div><div><dt>Timestamp</dt><dd>{e.at}</dd></div><div><dt>Event ID</dt><dd><code>{e.id}</code></dd></div>
  </dl></div>:null}
 </article></li>;
}
function Group({title,events,model}:{title:string;events:FuelTrackActivityEvent[];model:FuelTrackActivityModel}){
 return !events.length?null:<section className="ft3-activity-group" data-ft3-activity-group=""><header className="ft3-activity-group-head"><h3>{title}</h3><span>{events.length} {events.length===1?"event":"events"}</span></header><ol>{events.map(e=><EventCard key={e.id} event={e} model={model}/>)}</ol></section>;
}
function HourChart({model}:{model:FuelTrackActivityModel}){
 const max=Math.max(...model.hours,1),label="Hourly activity for today in Manila time: "+model.hours.map((v,h)=>h+":00 "+v+" events").join(", ");
 return <div className="ft3-activity-hour-bars" role="img" aria-label={label}>{model.hours.map((value,hour)=>{const bucket=Math.max(0,Math.min(10,Math.round(value/max*10)));return <span key={hour} title={String(hour).padStart(2,"0")+":00 · "+value+" "+(value===1?"event":"events")} className={"ft3-hour-height-"+bucket}/>;})}</div>;
}
function Pulse({label,value,icon}:{label:string;value:string|number;icon: FuelTrackIconName}){return <div className="ft3-activity-pulse-card"><span className="ft3-activity-pulse-icon" aria-hidden="true"><FuelTrackIcon name={icon} /></span><div className="ft3-activity-pulse-copy"><span>{label}</span><strong>{value}</strong><small>Today · Manila time</small></div></div>;}
function Filter({type,label,count,active}:{type:string;label:string;count:string|number;active:string|undefined}){return <button type="button" data-action="ft3-activity-filter" data-type={type} aria-pressed={active===type} className={cn(active===type && "is-active")}>{label} <span>{count}</span></button>;}
export function FuelTrackActivity({model,busy,error}:Props){
 const disabled=!model||busy,rows=model?.searchGroups;
 return <section className="ft3-activity ft3-activity-command ft3-react-section" aria-labelledby="ft3-activity-title">
  <header className="ft3-activity-hero"><div className="ft3-activity-hero-copy"><span className="ft3-activity-eyebrow">FUELTRACK+ / OPERATIONS</span><h2 id="ft3-activity-title">Activity Center</h2><p>Review operational events, decisions and transaction history in one place.</p><div className="ft3-activity-hero-meta"><span className="ft3-activity-live-dot" aria-hidden="true"/>{model?model.events.length+" authorized events loaded":"Authorized audit stream"}<span aria-hidden="true">·</span> Manila time</div></div>
   <div className="ft3-activity-actions"><Button variant="outline" size="sm" type="button" className="ft3-activity-export" data-action="ft3-activity-export" disabled={disabled} title="Export matching events from the current authorized page"><FuelTrackIcon name="download" /> Audit Export</Button><Button variant="outline" size="sm" type="button" className="ft3-activity-refresh" data-action="ft3-activity-refresh" disabled={busy} aria-label="Refresh activity"><FuelTrackIcon name="refresh-cw" /> Refresh</Button></div>
  </header>
  {busy?<p className="ft3-activity-loading" role="status"><span aria-hidden="true">◌</span> Loading authorized activity…</p>:null}
  {error?<p className="ft3-activity-error" role="alert">{error}</p>:null}
  <section className="ft3-activity-pulse" aria-labelledby="ft3-activity-pulse-title"><div className="ft3-activity-section-heading"><div><span>DAILY SNAPSHOT</span><h3 id="ft3-activity-pulse-title">Today’s Pulse</h3></div><small>Counts from the loaded authorized event page</small></div>
   <div className="ft3-activity-pulse-grid"><Pulse label="Submitted" value={model?model.daily.submitted:"—"} icon="file-text"/><Pulse label="Approved" value={model?model.daily.approved:"—"} icon="check"/><Pulse label="Rejected" value={model?model.daily.rejected:"—"} icon="x"/><Pulse label="Completed" value={model?model.daily.completed:"—"} icon="circle-check"/></div>
  </section>
  <div className="ft3-activity-layout"><main className="ft3-activity-feed">
   <section className="ft3-activity-explorer" aria-label="Search and filter audit events"><div className="ft3-activity-section-heading"><div><span>EVENT REGISTER</span><h3>Audit timeline</h3></div><small>{model?model.visible.length+" matching events":"Awaiting event data"}</small></div>
    <label className="ft3-activity-search-label" htmlFor="ft3-activity-search">Search activity</label><div className="ft3-activity-search-wrap"><FuelTrackIcon name="search" /><Input id="ft3-activity-search" type="search" placeholder="Search actor, event, vehicle or request reference…" maxLength={120} defaultValue={model?.query??""} disabled={!model}/></div>
    <div className="ft3-activity-filter-heading"><span>FILTER BY EVENT</span><small>Choose a status to narrow the timeline</small></div>
    <div className="ft3-activity-filters" aria-label="Activity type filters"><Filter type="all" label="All" count={model?model.counts.all:"—"} active={model?.type}/><Filter type="submitted" label="Submitted" count={model?model.counts.submitted:"—"} active={model?.type}/><Filter type="approved" label="Approved" count={model?model.counts.approved:"—"} active={model?.type}/><Filter type="rejected" label="Rejected" count={model?model.counts.rejected:"—"} active={model?.type}/><Filter type="completed" label="Completed" count={model?model.counts.completed:"—"} active={model?.type}/></div>
   </section>
   <div className="ft3-activity-results">{model&&rows?<><Group title="Today" events={rows.today} model={model}/><Group title="THIS WEEK" events={rows.week} model={model}/><Group title="Earlier" events={rows.earlier} model={model}/><p className="ft3-activity-unavailable" data-ft3-activity-empty="" role="status" hidden={model.visible.length>0}>No matching events in the loaded authorized history. Try a different search term or event filter.</p></>:<p className="ft3-activity-unavailable" role="status">A signed FuelTrack module Admin session is required to load its authoritative activity stream. No audit records or totals are inferred from Board items.</p>}</div>
  </main>
  <aside className="ft3-activity-insights" aria-label="Activity insights"><section className="ft3-activity-hours"><div className="ft3-activity-section-heading"><div><span>DAILY DISTRIBUTION</span><h3>Hourly Activity</h3></div><span className="ft3-activity-today-tag">TODAY</span></div>
   {model?<HourChart model={model}/>:<div className="ft3-activity-chart-empty">No verified activity data</div>}<div className="ft3-activity-hour-labels"><span>12 AM</span><span>6 AM</span><span>12 PM</span><span>6 PM</span><span>11 PM</span></div><p>Events are grouped by the hour they were recorded in Philippine time.</p>
  </section><section className="ft3-activity-integrity"><span className="ft3-activity-integrity-icon" aria-hidden="true"><FuelTrackIcon name="shield-check" /></span><div><strong>Audit data integrity</strong><p>Events are read from the signed FuelTrack audit stream. Historical records are not reconstructed from Board items.</p></div></section></aside></div>
  <footer className="ft3-activity-footnote">This view reflects the latest authorized event page returned by the server. Older events may exist. Audit Export includes only the matching records from the currently loaded page.</footer>
 </section>;
}
