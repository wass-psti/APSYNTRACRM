import {Extension,Node,type Editor} from "@tiptap/core";
import {Plugin,PluginKey} from "@tiptap/pm/state";
import {useEffect,useLayoutEffect,useMemo,useRef,useState} from "react";
import {Users} from "lucide-react";
import {BoardAvatar} from "./BoardAvatar";
import {MENTION_ID} from "./board-update-document";

/** Someone who can be mentioned here. The list only ever holds people with
 * access to the same board; the server checks every recipient again. */
export type MentionOption={id:string;label:string;title?:string;avatarPath?:string|null;self?:boolean};
export type MentionTeam={id:string;label:string;members:string[]};
export type MentionSource={people:MentionOption[];itemMembers:string[];itemNoun?:string;teams?:MentionTeam[]};
export type MentionMatch={query:string;from:number;to:number};

export const mentionNode=Node.create({
 name:"mention",group:"inline",inline:true,atom:true,selectable:false,
 addAttributes(){return {
  id:{default:null,parseHTML:el=>el.getAttribute("data-bu-mention"),renderHTML:attrs=>({"data-bu-mention":attrs.id})},
  label:{default:null,parseHTML:el=>el.getAttribute("data-bu-mention-label"),renderHTML:attrs=>({"data-bu-mention-label":attrs.label})}
 };},
 parseHTML(){return [{tag:"span[data-bu-mention]",getAttrs:el=>MENTION_ID.test(el.getAttribute("data-bu-mention")??"")&&!!el.getAttribute("data-bu-mention-label")?null:false}];},
 renderHTML({node,HTMLAttributes}){return ["span",{...HTMLAttributes,class:"bu-mention"},"@"+String(node.attrs.label??"")];},
 renderText({node}){return "@"+String(node.attrs.label??"");}
});

/** "@" plus the words typed after it, when the caret is right behind them. */
export function mentionMatch(editor:Editor):MentionMatch|null{
 const {selection}=editor.state;
 if(!selection.empty||!editor.isEditable)return null;
 const {$from}=selection;
 if(!$from.parent.isTextblock||$from.parent.type.spec.code)return null;
 const before=$from.parent.textBetween(0,$from.parentOffset,undefined,"\ufffc");
 const found=/(^|[\s(\ufffc])@([^@\n\ufffc]{0,60})$/.exec(before);
 if(!found||/\s{2}/.test(found[2])||/^\s/.test(found[2]))return null;
 return {query:found[2],from:selection.from-found[2].length-1,to:selection.from};
}

const fold=(text:string)=>text.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
export function matchingPeople(people:MentionOption[],query:string,limit=50):MentionOption[]{
 const words=fold(query).split(/\s+/).filter(Boolean);
 const scored=people.filter(person=>!person.self).map(person=>{
  const name=fold(person.label),parts=name.split(/\s+/);
  if(!words.every(word=>name.includes(word)||fold(person.title??"").includes(word)))return null;
  const starts=words.length?name.startsWith(words[0])?0:parts.some(part=>part.startsWith(words[0]))?1:2:0;
  return {person,starts};
 }).filter((row):row is {person:MentionOption;starts:number}=>!!row);
 scored.sort((a,b)=>a.starts-b.starts||a.person.label.localeCompare(b.person.label));
 return scored.slice(0,limit).map(row=>row.person);
}

type Row={id:string;label:string;title?:string;avatarPath?:string|null;team?:boolean};
/** Keys go to the open list before ProseMirror handles them. */
export const mentionKeys=(handler:{current:((event:KeyboardEvent)=>boolean)|null})=>Extension.create({
 name:"boardMentionKeys",priority:1000,
 addProseMirrorPlugins(){return [new Plugin({key:new PluginKey("boardMentionKeys"),props:{handleKeyDown:(_view,event)=>handler.current?.(event)??false}})];}
});

export function BoardMentionList({editor,match,source,handler,close}:{
 editor:Editor;match:MentionMatch;source:MentionSource|null|"error";handler:{current:((event:KeyboardEvent)=>boolean)|null};close:()=>void;
}){
 const [active,setActive]=useState(0),[position,setPosition]=useState<{left:number;top:number}|null>(null);
 const panel=useRef<HTMLDivElement>(null);
 const data=source&&source!=="error"?source:null;
 const {people,teams}=useMemo(()=>{
  if(!data)return {people:[] as Row[],teams:[] as Row[]};
  const words=fold(match.query);
  const everyone:Row[]=[{id:"board",label:"Everyone on this board",team:true},{id:"item",label:"Everyone on this "+(data.itemNoun||"item"),team:true}];
  return {people:matchingPeople(data.people,match.query) as Row[],teams:everyone.filter(team=>
   (!words||fold(team.label).includes(words))&&(team.id==="board"?data.people.some(p=>!p.self):data.people.some(p=>!p.self&&data.itemMembers.includes(p.id)))).concat(
   (data.teams??[]).filter(team=>matchingPeople([{id:team.id,label:team.label}],match.query).length&&data.people.some(p=>!p.self&&team.members.includes(p.id))).map(team=>({id:team.id,label:team.label,team:true})))};
 },[data,match.query]);
 const rows=useMemo(()=>[...people,...teams],[people,teams]);
 useEffect(()=>setActive(0),[match.query,data]);
 function choose(row:Row){
  const at=editor.state.doc.resolve(match.to);
  const spaced=/^\s/.test(at.parent.textBetween(at.parentOffset,Math.min(at.parentOffset+1,at.parent.content.size),undefined,"\ufffc"));
  editor.chain().focus().insertContentAt({from:match.from,to:match.to},[{type:"mention",attrs:{id:row.id,label:row.label}},...(spaced?[]:[{type:"text",text:" "}])]).run();
  close();
 }
 handler.current=event=>{
  if(event.key==="Escape"){event.preventDefault();event.stopPropagation();close();return true;}
  if(!rows.length)return false;
  if(event.key==="ArrowDown"||event.key==="ArrowUp"){setActive(index=>(index+(event.key==="ArrowDown"?1:rows.length-1))%rows.length);return true;}
  if(event.key==="Enter"||event.key==="Tab"){event.preventDefault();event.stopPropagation();choose(rows[Math.min(active,rows.length-1)]);return true;}
  return false;
 };
 useEffect(()=>()=>{handler.current=null;},[handler]);
 useLayoutEffect(()=>{
  const place=()=>{
   let caret;try{caret=editor.view.coordsAtPos(match.from);}catch{return;}
   const box=panel.current?.getBoundingClientRect(),width=box?.width||320,height=box?.height||280;
   const below=window.innerHeight-caret.bottom-12;
   setPosition({left:Math.max(8,Math.min(caret.left,window.innerWidth-width-8)),top:below>=height||below>=caret.top?caret.bottom+6:Math.max(8,caret.top-height-6)});
  };
  place();window.addEventListener("resize",place);document.addEventListener("scroll",place,true);
  return()=>{window.removeEventListener("resize",place);document.removeEventListener("scroll",place,true);};
 },[editor,match.from,rows.length,data]);
 useEffect(()=>{panel.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({block:"nearest"});},[active]);
 const option=(row:Row,index:number)=><li key={row.id} role="option" id={"bu-mention-option-"+index} aria-selected={index===active}
  onMouseEnter={()=>setActive(index)} onMouseDown={event=>{event.preventDefault();choose(row);}}>
  {row.team?<span className="bu-avatar bu-mention-team" aria-hidden="true"><Users size={16}/></span>:<BoardAvatar id={row.id} name={row.label} path={row.avatarPath}/>}
  <span className="bu-mention-name">{row.label}</span>{row.title&&<span className="bu-mention-title">{row.title}</span>}
 </li>;
 return <div ref={panel} className="bu-mention-list" style={position??{left:-9999,top:0}} data-aps-dark-skip="">
  {source==="error"?<p role="status">People could not be loaded. Close this panel and try again.</p>
   :!data?<p role="status">Loading people…</p>
   :!rows.length?<p role="status">No one with access to this board matches “{match.query}”.</p>
   :<div role="listbox" aria-label="Mention people">
    {!!people.length&&<><h4 id="bu-mention-people">People</h4><ul role="group" aria-labelledby="bu-mention-people">{people.map((row,index)=>option(row,index))}</ul></>}
    {!!teams.length&&<><h4 id="bu-mention-teams">Teams</h4><ul role="group" aria-labelledby="bu-mention-teams">{teams.map((row,index)=>option(row,people.length+index))}</ul></>}
   </div>}
 </div>;
}
