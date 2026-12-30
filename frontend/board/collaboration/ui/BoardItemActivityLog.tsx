import {useEffect,useMemo,useRef,useState,type ReactNode} from "react";
import {Archive,ArrowRight,CalendarDays,Check,ChevronDown,CircleChevronDown,CirclePlus,CircleUserRound,Clock,Copy,FileSpreadsheet,Hash,ListChecks,MessageCircle,MoveRight,
  Paperclip,Pencil,Pin,RefreshCw,Rows3,RotateCcw,Trash2,Type,UserMinus,UserPlus,type LucideIcon} from "lucide-react";
import {
  activityDetails,activityEventLabel,activityFacets,columnChanges,emptyActivityFilters,filteredActivity,personKey,
  type ActivityBoard,type ActivityFacetOption,type ActivityFilters,type ActivityValue,type ItemWorkspaceEvent
} from "./board-item-activity-log";
import {activityWorkbook,activityXlsxMime} from "./board-item-activity-export";
import {BoardAvatar} from "./BoardAvatar";
import {UpdateTime,useDismiss} from "./BoardUpdateChrome";
export type {ItemWorkspaceEvent} from "./board-item-activity-log";

type Props = {
  events: ItemWorkspaceEvent[];
  board?: ActivityBoard;
  loading?: boolean;
  refresh?: ()=>void;
  current: ()=>boolean;
};
const EVENT_ICONS:Record<string,LucideIcon> = {
  "item.created":CirclePlus,"item.updated":Pencil,"item.moved":MoveRight,"item.transferred_in":MoveRight,"item.transferred_out":MoveRight,
  "item.duplicated":Copy,"item.archived":Archive,"item.trashed":Trash2,"item.deleted":Trash2,"item.restored":RotateCcw,
  "item.update_checklist_changed":ListChecks,"item.update_pin_changed":Pin,"item.file_added":Paperclip,"item.file_deleted":Paperclip,
  "item.member_added":UserPlus,"item.member_removed":UserMinus,
};
const COLUMN_ICONS:Record<string,LucideIcon> = {
  status:Rows3,dropdown:CircleChevronDown,date:CalendarDays,timeline:CalendarDays,people:CircleUserRound,number:Hash,checkbox:Check,
};
function eventIcon(event:ItemWorkspaceEvent,board:ActivityBoard):LucideIcon {
  if(event.eventType==="item.cell_updated") return COLUMN_ICONS[board.columns?.find(row=>row.name===event.columnName)?.type??""]??Type;
  return EVENT_ICONS[event.eventType]??(event.eventType.startsWith("item.update")?MessageCircle:Pencil);
}
type Period = "" | "today" | "week" | "month" | "year";

/** Signed item activity: local filters, no extra per-event request or write. */
export function BoardItemActivityLog({events,board={},loading=false,refresh,current}:Props) {
  const [chosen,setChosen] = useState<ActivityFilters>(emptyActivityFilters);
  const [period,setPeriod] = useState<Period>("");
  const [open,setOpen] = useState<""|"filter"|"person">("");
  const [feedback,setFeedback] = useState("");
  const [limit,setLimit] = useState(50);
  const active = useRef(true);
  useEffect(()=>{active.current=true;return ()=>{active.current=false;};},[]);
  const filterHolder=useDismiss(open==="filter",()=>setOpen("")),personHolder=useDismiss(open==="person",()=>setOpen(""));
  // Today's Manila midnight keeps the memo stable during interaction.
  const now=Math.floor((Date.now()+8*3600000)/86400000)*86400000-8*3600000;
  const facets=useMemo(()=>activityFacets(events,chosen,now),[events,chosen,now]);
  const visible=useMemo(()=>filteredActivity(events,chosen),[events,chosen]);
  useEffect(()=>setLimit(50),[chosen,events]);
  const exportCount=columnChanges(visible).length;
  const applied=[period,chosen.group,chosen.column].filter(Boolean).length;
  const people=useMemo(()=>new Map(events.map(event=>[personKey(event),event])),[events]);
  const count=(n:number)=>n.toLocaleString("en-PH");
  function toggle(key:"person"|"group"|"column",value:string) {
    setFeedback("");setChosen(prior=>({...prior,[key]:prior[key]===value?"":value}));
  }
  function choosePeriod(key:Period) {
    const next=key===period?"":key,range=facets.periods.find(option=>option.key===(next||"all"))!;
    setFeedback("");setPeriod(next);setChosen(prior=>({...prior,from:range.from,through:range.through}));
  }
  function clear() {setPeriod("");setChosen(prior=>({...emptyActivityFilters,person:prior.person}));setFeedback("");}
  function exportChanges() {
    if (!active.current||!current()||!exportCount) return;
    setFeedback("");
    try {
      const workbook = activityWorkbook(visible);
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
  const groupColor=(title?:string)=>board.groups?.find(row=>row.title===title)?.color;
  const chip=(option:ActivityFacetOption,selected:boolean,choose:()=>void,color?:string)=>
    <button type="button" key={option.key} className="bu-log-chip" aria-pressed={selected} title={option.label} onClick={choose}>
      <span style={color?{color}:undefined}>{option.label}</span><small>{count(option.count)}</small></button>;

  return <>
    <div className="bu-log-bar">
      <div className="bu-log-holder" ref={filterHolder}>
        <button type="button" className="bu-primary bu-log-filter" aria-haspopup="dialog" aria-expanded={open==="filter"} onClick={()=>setOpen(open==="filter"?"":"filter")}>
          Filter log{applied>0&&" / "+applied}<ChevronDown size={16} aria-hidden="true"/></button>
        {open==="filter"&&<div className="bu-log-popover" role="dialog" aria-label="Filter log" data-aps-dark-skip="">
          <header><strong>Filter log</strong><span role="status">Showing {count(visible.length)} {visible.length===1?"activity":"activities"}</span>
            {applied>0&&<button type="button" className="bu-log-clear" onClick={clear}>Clear all</button>}</header>
          <div className="bu-log-columns">
            <section aria-label="Time"><h4>Time</h4>{facets.periods.slice(1).map(option=>chip(option,period===option.key,()=>choosePeriod(option.key as Period)))}</section>
            <section aria-label="Group"><h4>Group</h4>{facets.group.options.map(option=>chip(option,chosen.group===option.key,()=>toggle("group",option.key),groupColor(option.label)))}</section>
            <section aria-label="Column"><h4>Column</h4>{facets.column.options.map(option=>chip(option,chosen.column===option.key,()=>toggle("column",option.key)))}</section>
          </div>
        </div>}
      </div>
      <div className="bu-log-holder" ref={personHolder}>
        <button type="button" className="bu-log-tool" aria-haspopup="dialog" aria-expanded={open==="person"} aria-pressed={!!chosen.person} onClick={()=>setOpen(open==="person"?"":"person")}>
          <CircleUserRound size={18} aria-hidden="true"/>Person</button>
        {open==="person"&&<div className="bu-log-popover bu-log-people" role="dialog" aria-label="Filter by person" data-aps-dark-skip="">
          <header><strong>Filter by person</strong>{chosen.person&&<button type="button" className="bu-log-clear" onClick={()=>toggle("person",chosen.person)}>Clear</button>}</header>
          {facets.person.options.map(option=><button type="button" key={option.key} className="bu-log-person" aria-pressed={chosen.person===option.key} onClick={()=>toggle("person",option.key)}>
            <BoardAvatar id={people.get(option.key)?.actorId??""} name={option.label} size="small"/><span>{option.label}</span><small>{count(option.count)}</small></button>)}
        </div>}
      </div>
      <span className="bu-log-space"/>
      {refresh&&<button type="button" className="bu-icon" aria-label="Refresh activity" title="Refresh" disabled={loading} onClick={refresh}><RefreshCw size={17} aria-hidden="true"/></button>}
      <button type="button" className="bu-icon" aria-label="Export to Excel" title={exportCount?"Export "+count(exportCount)+(exportCount===1?" column change":" column changes")+" to Excel":"No column changes to export"} disabled={!exportCount} onClick={exportChanges}><FileSpreadsheet size={17} aria-hidden="true"/></button>
    </div>
    {visible.length>0
      ?<ol className="bu-log-list">{visible.slice(0,limit).map(event=>{
        const Icon=eventIcon(event,board);
        return <li key={event.id}>
          <span className="bu-log-time"><Clock size={14} aria-hidden="true"/><UpdateTime value={event.createdAt}/></span>
          <span className="bu-log-who" title={event.actorName}><BoardAvatar id={event.actorId??""} name={event.actorName} size="small"/><span className="bu-sr">{event.actorName}</span>
            <span className="bu-log-title">{board.title||event.actorName}</span></span>
          <span className="bu-log-event" title={event.message||undefined}><Icon size={16} aria-hidden="true"/><span>{activityEventLabel(event)}</span></span>
          <span className="bu-log-detail"><EventDetail event={event} board={board} color={groupColor(event.groupName)}/></span>
        </li>;
      })}</ol>
      :<div className="bu-state bu-empty">
        <h3>{applied||chosen.person?"No matching activity":"No recorded item activity"}</h3>
        <p>{applied||chosen.person?"Try different filters.":"Changes to this item appear here."}</p>
      </div>}
    {visible.length>limit&&<div className="bu-state"><button className="bu-secondary" type="button" onClick={()=>setLimit(value=>value+50)}>Load earlier activity</button></div>}
    {feedback&&<p className="bu-feedback" role="status">{feedback}</p>}
  </>;
}

const Value=({value}:{value:ActivityValue})=>value.color
  ?<b className="bu-log-label" style={{backgroundColor:value.color}}>{value.text}</b>
  :<span className={value.empty?"bu-log-none":undefined} title={value.empty?"Empty":value.text}>{value.text}</span>;

function EventDetail({event,board,color}:{event:ItemWorkspaceEvent;board:ActivityBoard;color?:string}):ReactNode {
  const changes=activityDetails(event,board);
  if(changes?.length) return changes.map((change,index)=><span className="bu-log-change" role="group" aria-label="Recorded value change" key={change.name??index}>
    {change.name&&<em>{change.name}:</em>}<Value value={change.before}/><ArrowRight size={14} aria-label="changed to"/><Value value={change.after}/></span>);
  if(event.eventType==="item.cell_updated"||event.eventType==="item.updated") return <span className="bu-log-none">Values not recorded</span>;
  if(event.groupName) return <span>Group: <span style={color?{color}:undefined}>{event.groupName}</span></span>;
  const label=activityEventLabel(event);
  return event.message&&event.message!==label&&event.message!==event.eventType&&!/^(update|reply) posted$/i.test(event.message)?<span title={event.message}>{event.message}</span>:null;
}
