import {useEffect,useRef,useState} from "react";
import {AtSign,X,Search} from "lucide-react";
export type MentionPerson={id:string;label:string;kind?:"person"|"team"};
export type MentionDirectory=(query:string)=>Promise<MentionPerson[]>;
export function MentionLabels({people}:{people?:MentionPerson[]}){
 if(!people?.length)return null;
 return <div className="bu-mention-labels" aria-label="Mentioned people">{people.map(person=><span key={(person.kind??"person")+person.id}>@{person.label}</span>)}</div>;
}
export function BoardMentionPicker({people,onChange,find,disabled,trigger=0}:{
 people:MentionPerson[];onChange:(people:MentionPerson[])=>void;find:MentionDirectory;disabled:boolean;trigger?:number;
}){
 const [open,setOpen]=useState(false),[query,setQuery]=useState(""),[results,setResults]=useState<MentionPerson[]>([]),[loading,setLoading]=useState(false),[error,setError]=useState(false);
 const input=useRef<HTMLInputElement>(null),previousTrigger=useRef(trigger),ticket=useRef(0);
 useEffect(()=>{if(previousTrigger.current!==trigger&&!disabled){previousTrigger.current=trigger;setOpen(true);setQuery("");}},[trigger,disabled]);
 useEffect(()=>{if(open)input.current?.focus();},[open]);
 useEffect(()=>{
  if(!open||disabled)return;
  const seq=++ticket.current;setLoading(true);setError(false);
  const timer=setTimeout(()=>void find(query).then(rows=>{if(ticket.current===seq){setResults(rows);setLoading(false);}}).catch(()=>{if(ticket.current===seq){setError(true);setResults([]);setLoading(false);}}),180);
  return()=>{clearTimeout(timer);ticket.current++;};
 },[open,query,disabled,find]);
 return <div className="bu-mentions">
  <button type="button" className="bu-secondary bu-social-action" aria-expanded={open} disabled={disabled} onClick={()=>{setOpen(v=>!v);setQuery("");}}><AtSign size={16} aria-hidden="true"/> Mention someone</button>
  {!!people.length&&<div className="bu-mention-labels" aria-label="Selected mentions">{people.map(person=><span key={(person.kind??"person")+person.id}>@{person.label}<button type="button" aria-label={"Remove mention "+person.label} disabled={disabled} onClick={()=>onChange(people.filter(p=>p.id!==person.id||p.kind!==person.kind))}><X size={14} aria-hidden="true"/></button></span>)}</div>}
  {open&&!disabled&&<div className="bu-mention-picker" role="group" aria-label="Mention Board member">
   <label><Search size={16} aria-hidden="true"/><input ref={input} type="search" placeholder="Search Board members" aria-label="Search Board members" value={query} maxLength={100} onChange={e=>setQuery(e.target.value)}/></label>
   {loading?<p role="status">Finding Board members…</p>:error?<p role="status">Member directory unavailable. Close and retry.</p>:results.length===0?<p>No matching Board members.</p>:<ul>{results.map(person=><li key={(person.kind??"person")+person.id}><button type="button" disabled={people.some(p=>p.id===person.id&&p.kind===person.kind)||people.length>=50} onClick={()=>{onChange([...people,person]);setQuery("");setOpen(false);}}>@{person.label}{person.kind==="team"?" (team)":""}</button></li>)}</ul>}
   <button type="button" className="bu-secondary" onClick={()=>setOpen(false)}>Close mentions</button>
  </div>}
 </div>;
}
