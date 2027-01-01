import {useCallback,useEffect,useRef,useState} from "react";
import {Ellipsis,FileText,Trash2,X} from "lucide-react";
import type {BoardUpdateRichEditorProps} from "./BoardUpdateRichEditor";
import {inlineImageKeys,type BoardUpdateNode} from "./board-update-document";

type Doc={id:string;title:string;content:BoardUpdateNode;images:Record<string,string>;revision:number;updatedAt:string;updatedBy:string};
type Save={id:string;revision:number;title:string;content:BoardUpdateNode;images:Record<string,string>};
type RichHost={setDisabled(value:boolean):void;focus?():void;dispose():void};
export type DocViewerProps={
 boardName:string;itemTitle:string;columnName:string;
 load():Promise<{canEdit:boolean;doc:Doc|null}>;
 save(value:Save):Promise<{revision:number;title:string;updatedAt:string}>;
 remove(id:string):Promise<void>;
 uploadImage(key:string,file:File):Promise<string>;readImage(path:string):Promise<Blob|null>;
 tools:{loadRichEditor:()=>Promise<{mountBoardUpdateRichEditor(container:HTMLElement,props:BoardUpdateRichEditorProps):RichHost}>;prepareRichStyle:()=>void};
 current():boolean;close():void;toast(message:string,options?:{error?:boolean}):void;
};
const EMPTY:BoardUpdateNode={type:"doc",content:[{type:"paragraph"}]};
const time=(value:string)=>new Date(value).toLocaleString("en-US",{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"});

/** CP-BOARD-COLUMN-TYPES-16: one document of a Doc column. It saves by itself a moment after typing. */
export function BoardDocViewer(props:DocViewerProps){
 const [phase,setPhase]=useState<"loading"|"ready"|"failed">("loading"),[reason,setReason]=useState(""),[canEdit,setCanEdit]=useState(false);
 const [title,setTitle]=useState(""),[state,setState]=useState(""),[problem,setProblem]=useState(""),[theirs,setTheirs]=useState<Doc|null>(null),[menu,setMenu]=useState(false),[confirm,setConfirm]=useState(false),[round,setRound]=useState(0);
 const holder=useRef<HTMLDivElement>(null),host=useRef<RichHost|null>(null),menuBox=useRef<HTMLSpanElement>(null),alive=useRef(true);
 // What is on screen, and what the server has. Typing never waits for a save.
 const work=useRef({id:"",revision:0,title:"",content:EMPTY,images:{} as Record<string,string>,dirty:false,stopped:false}),timer=useRef(0),running=useRef<Promise<void>|null>(null),pending=useRef(new Map<string,File>());
 const show=useCallback((doc:Doc|null,editable:boolean)=>{
  work.current={id:doc?.id??crypto.randomUUID(),revision:doc?.revision??0,title:doc?.title??(props.itemTitle.trim().slice(0,240)||"Untitled"),content:doc?.content??EMPTY,images:{...doc?.images},dirty:false,stopped:false};
  setTitle(work.current.title);setCanEdit(editable);setTheirs(null);setProblem("");setState(doc?"Edited "+time(doc.updatedAt)+" by "+doc.updatedBy:"");setPhase("ready");setRound(n=>n+1);
 },[]);
 const open=useCallback(async()=>{
  setPhase("loading");
  try{const r=await props.load();if(alive.current&&props.current())show(r.doc,r.canEdit);}
  catch(error){if(alive.current&&props.current()){setReason(error instanceof Error&&(error as {friendly?:boolean}).friendly?error.message:"Check the connection and try again.");setPhase("failed");}}
 },[]);
 const flush=useCallback(async():Promise<void>=>{
  clearTimeout(timer.current);
  if(running.current){await running.current;if(work.current.dirty&&!work.current.stopped)return flush();return;}
  const now=work.current;if(!now.dirty||now.stopped||!now.title.trim())return;
  now.dirty=false;if(alive.current)setState("Saving…");
  const used=new Set(inlineImageKeys(now.content)),content=now.content,images=Object.fromEntries(Object.entries(now.images).filter(([key])=>used.has(key)));
  // An image whose upload failed is not on the server; the save would be refused.
  if([...used].some(key=>!images[key])){now.dirty=true;if(alive.current)setState("Waiting for an image…");return;}
  running.current=(async()=>{
   try{const r=await props.save({id:now.id,revision:now.revision,title:now.title.trim(),content,images});now.revision=r.revision;if(alive.current){setProblem("");setState(now.dirty?"Saving…":"Saved");}}
   catch(error){
    now.dirty=true;
    const e=error as {status?:number;code?:string;message?:string};
    if(e.code==="PT409"||Number(e.status)===409){
     now.stopped=true;
     if(alive.current){setState("Not saved");try{const r=await props.load();if(alive.current){if(r.doc)setTheirs(r.doc);else setProblem("This document was removed by someone else. Copy your text before closing.");}}catch{setProblem("This document was changed by someone else. Copy your text, then open it again.");}}
    }else if(alive.current){setState("Not saved");setProblem((e.message&&(error as {friendly?:boolean}).friendly||Number(e.status)>=400&&Number(e.status)<500)?String(e.message):"The last changes are not saved yet. They are tried again as you type.");}
   }
  })();
  await running.current;running.current=null;
  if(work.current.dirty&&!work.current.stopped&&alive.current&&work.current===now)timer.current=window.setTimeout(()=>void flush(),4000);
 },[]);
 const change=()=>{work.current.dirty=true;clearTimeout(timer.current);timer.current=window.setTimeout(()=>void flush(),1100);};
 useEffect(()=>{
  alive.current=true;props.tools.prepareRichStyle();void open();
  const leaving=(event:BeforeUnloadEvent)=>{if(work.current.dirty||running.current){event.preventDefault();void flush();}};
  window.addEventListener("beforeunload",leaving);
  return()=>{alive.current=false;window.removeEventListener("beforeunload",leaving);void flush();};
 },[]);
 useEffect(()=>{
  if(phase!=="ready"||!holder.current)return;
  let active=true;const box=holder.current,now=work.current;
  void props.tools.loadRichEditor().then(module=>{
   if(!active)return;
   host.current=module.mountBoardUpdateRichEditor(box,{doc:true,initialDocument:now.content as BoardUpdateRichEditorProps["initialDocument"],disabled:!canEdit,autoFocus:canEdit&&now.revision===0,
    onChange:(value,feedback)=>{if(!active||work.current!==now||!canEdit)return;if(!value){setProblem(feedback);return;}setProblem("");now.content=value.document;change();},
    onInsertImages:canEdit?files=>files.map(file=>{
     const key=crypto.randomUUID();pending.current.set(key,file);
     void props.uploadImage(key,file).then(path=>{now.images[key]=path;if(now.dirty)change();}).catch(error=>{if(alive.current)setProblem((error as Error).message||"An image could not be uploaded. Remove it and try again.");});
     return {fileKey:key,width:75,alt:file.name};
    }):undefined,
    resolveInlineImage:async key=>pending.current.get(key)??(now.images[key]?props.readImage(now.images[key]):null)});
  }).catch(()=>{if(active){setReason("The editor could not load.");setPhase("failed");}});
  return()=>{active=false;const mounted=host.current;host.current=null;queueMicrotask(()=>mounted?.dispose());};
 },[phase,round]);
 useEffect(()=>{
  if(!menu)return;const away=(event:PointerEvent)=>{if(!menuBox.current?.contains(event.target as Node)){setMenu(false);setConfirm(false);}};
  document.addEventListener("pointerdown",away,true);return()=>document.removeEventListener("pointerdown",away,true);
 },[menu]);
 const keepMine=()=>{const mine=work.current;mine.revision=theirs!.revision;mine.images={...theirs!.images,...mine.images};mine.stopped=false;mine.dirty=true;setTheirs(null);void flush();};
 const remove=async()=>{
  const now=work.current;now.stopped=true;clearTimeout(timer.current);await running.current;
  try{if(now.revision)await props.remove(now.id);now.dirty=false;props.toast("Document deleted");props.close();}
  catch(error){now.stopped=false;setMenu(false);setConfirm(false);setProblem((error as Error).message||"The document could not be deleted.");}
 };
 return <>
  <header className="bd-header">
   <FileText size={20} aria-hidden="true"/>
   <div><p id="board-updates-title"><span>{props.boardName}</span> › <span>{props.itemTitle}</span> › <span>{props.columnName}</span></p></div>
   <span className="bd-state" role="status">{state}</span>
   {canEdit&&phase==="ready"&&<span className="bd-menu" ref={menuBox}><button type="button" className="bd-icon" aria-label="Document options" aria-expanded={menu} onClick={()=>setMenu(!menu)}><Ellipsis size={18} aria-hidden="true"/></button>
    {menu&&<div role="group" aria-label="Document options">{confirm?<><p>Delete this document? This cannot be undone.</p><button type="button" className="is-danger" onClick={()=>void remove()}>Delete</button><button type="button" onClick={()=>{setMenu(false);setConfirm(false);}}>Keep it</button></>:
     <button type="button" onClick={()=>setConfirm(true)}><Trash2 size={16} aria-hidden="true"/>Delete document</button>}</div>}</span>}
   <button type="button" className="bd-icon" data-bu-close aria-label="Close document"><X size={20} aria-hidden="true"/></button>
  </header>
  {theirs&&<div className="bd-notice" role="alert"><span>{theirs.updatedBy} changed this document while you were writing.</span><button type="button" onClick={()=>show(theirs,true)}>Show their version</button><button type="button" onClick={keepMine}>Keep mine</button></div>}
  {problem&&<div className="bd-notice is-wrong" role="alert"><span>{problem}</span></div>}
  <div className="bd-scroll">
   {phase==="loading"?<p className="bd-wait" role="status">Opening document…</p>:phase==="failed"?<div className="bd-wait" role="status"><h3>The document could not be opened</h3><p>{reason}</p><button type="button" className="bu-secondary" onClick={()=>void open()}>Try again</button></div>:
   <div className={"bd-page"+(canEdit?"":" is-reading")}>
    <input className="bd-title" aria-label="Document title" placeholder="Untitled" maxLength={240} readOnly={!canEdit} value={title} onChange={event=>{setTitle(event.target.value);work.current.title=event.target.value;change();}}
     onBlur={()=>{if(!title.trim()){const back=props.itemTitle.trim().slice(0,240)||"Untitled";setTitle(back);work.current.title=back;change();}}}
     onKeyDown={event=>{if(event.key==="Enter"){event.preventDefault();host.current?.focus?.();}}}/>
    <div className="bd-body" key={round} ref={holder}/>
   </div>}
  </div>
 </>;
}
