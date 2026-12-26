import {BOARD_UPDATE_TEXT_LIMIT} from "../board-update-limits.js";
import {useEffect,useRef,useState,type ReactNode} from "react";
import {Bookmark,Ellipsis,Link2,Pencil,Pin,PinOff,Trash2} from "lucide-react";
import {normalizeBoardUpdateDocument,type BoardUpdateDocument} from "./board-update-document";
import type {BoardUpdateRichEditorProps} from "./BoardUpdateRichEditor";
import type {UpdateEntry} from "./BoardUpdatesDrawer";

export type ManagementState={pinned:boolean;bookmarked:boolean;canEdit:boolean;canDelete:boolean;canPin:boolean};
export type ManagementAction="edit"|"delete"|"pin"|"bookmark";
export type ManagementOptions={body?:string|null;draft?:BoardUpdateDocument|null;desired?:boolean|null};
export type ManagementReceipt=UpdateEntry|{id:string;deleted:true};
export type ManagementCallbacks={
 manage:(entry:UpdateEntry,action:ManagementAction,options?:ManagementOptions)=>Promise<ManagementReceipt>;
 link:(id:string)=>string;
};
type RichHost={setDisabled(disabled:boolean):void;dispose():void};
import type {InlineImageResolver} from "./BoardInlineImageDisplay";
type Props={
 entry:UpdateEntry; callbacks:ManagementCallbacks;current:()=>boolean;canEdit:boolean;locked:boolean;
 loadRichEditor:()=>Promise<{mountBoardUpdateRichEditor:(container:HTMLElement,options:BoardUpdateRichEditorProps)=>RichHost}>;
 resolveImage?:InlineImageResolver;
 onReceipt:(result:ManagementReceipt,action:ManagementAction)=>void;
 children:ReactNode;
};
export function BoardUpdateManagement({entry,callbacks,current,canEdit,locked,loadRichEditor,resolveImage,onReceipt,children}:Props){
 const state=entry.management!;
 const [menu,setMenu]=useState(false),[mode,setMode]=useState<"edit"|"delete"|null>(null);
 const [draft,setDraft]=useState(entry.body),[rich,setRich]=useState<BoardUpdateDocument|null>(null);
 const [richLoading,setRichLoading]=useState(false),[richError,setRichError]=useState("");
 const [busy,setBusy]=useState(false),[feedback,setFeedback]=useState(""),[manualLink,setManualLink]=useState("");
 const [linkApply,setLinkApply]=useState<((href:string)=>boolean)|null>(null),[linkUrl,setLinkUrl]=useState("");
 const anchor=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null),host=useRef<RichHost|null>(null),container=useRef<HTMLDivElement>(null);
 const inFlight=useRef(false),mounted=useRef(true),editBase=useRef<UpdateEntry>(entry);
 const alive=()=>mounted.current&&current();
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 useEffect(()=>{
  if(!menu)return;
  const close=(e:PointerEvent)=>{if(!anchor.current?.contains(e.target as Node))setMenu(false);};
  document.addEventListener("pointerdown",close);
  return()=>document.removeEventListener("pointerdown",close);
 },[menu]);
 useEffect(()=>{
  if(mode!=="edit"||!editBase.current.richContent)return;
  let active=true;setRichLoading(true);
  void loadRichEditor().then(module=>{
   if(!active||!alive()||!container.current)return;
   host.current=module.mountBoardUpdateRichEditor(container.current,{
    initialDocument:editBase.current.richContent!.document,disabled:inFlight.current,resolveInlineImage:resolveImage,
    onChange:(value,error)=>{if(active&&alive()){setRich(value);setRichError(error);}},
    onRequestLink:apply=>{setLinkApply(()=>apply);setLinkUrl("");}
   });setRichLoading(false);
  }).catch(()=>{if(active&&alive()){setRichError("The formatting editor could not load. Your original update is unchanged.");setRichLoading(false);}});
  return()=>{active=false;host.current?.dispose();host.current=null;};
 },[mode,loadRichEditor]);
 useEffect(()=>host.current?.setDisabled(busy||locked||!canEdit),[busy,locked,canEdit]);
 function beginEdit(){
  editBase.current=entry;setDraft(entry.body);setRichError("");setLinkApply(null);
  setRich(entry.richContent?normalizeBoardUpdateDocument(entry.richContent.document):null);
  setMenu(false);setMode("edit");setFeedback("");
 }
 function cancel(){if(inFlight.current)return;setMode(null);setLinkApply(null);setFeedback("");trigger.current?.focus();}
 async function change(action:ManagementAction,options:ManagementOptions={}){
  if(inFlight.current||locked||!current()||(action!=="bookmark"&&!canEdit))return;
  inFlight.current=true;setBusy(true);setMenu(false);setFeedback("");
  try{
   const result=await callbacks.manage(action==="edit"?editBase.current:entry,action,options);
   if(!alive())return;
   setMode(null);setLinkApply(null);setFeedback(action==="edit"?"Update saved.":action==="delete"?"Update deleted.":action==="pin"?(options.desired?"Update pinned.":"Update unpinned."):(options.desired?"Update bookmarked.":"Bookmark removed."));
   onReceipt(result,action);
  }catch(e){if(alive())setFeedback((e as {code?:string})?.code==="40001"?"This update changed. Your draft is retained; reopen the item to review the latest version.":"Change not confirmed. Retry the same action; your draft is retained.");}
  finally{inFlight.current=false;if(alive())setBusy(false);}
 }
 async function copyLink(){
  const url=callbacks.link(entry.id);setMenu(false);setManualLink("");setFeedback("");
  try{await navigator.clipboard.writeText(url);if(alive())setFeedback("Update link copied.");}
  catch{if(alive()){setManualLink(url);setFeedback("Select and copy the link below.");}}
 }
 const body=editBase.current.richContent?rich?.plainText??"":draft.trim();
 const valid=!!body&&Array.from(body).length<=BOARD_UPDATE_TEXT_LIMIT&&!richError&&!richLoading;
 return <>
  <div className="bu-management" ref={anchor} onKeyDown={e=>{if(e.key==="Escape"&&(menu||mode)&&!busy){e.stopPropagation();e.preventDefault();if(menu){setMenu(false);trigger.current?.focus();}else cancel();}}}>
   <div className="bu-management-meta">
    {state.pinned&&<span title="Pinned update"><Pin size={15} aria-hidden="true"/> Pinned</span>}
    {state.bookmarked&&<span title="Bookmarked by you"><Bookmark size={15} aria-hidden="true"/></span>}
   </div>
   <button ref={trigger} type="button" className="bu-icon bu-management-trigger" aria-label="Update actions" aria-expanded={menu} disabled={busy||locked} onClick={()=>setMenu(v=>!v)}><Ellipsis size={20} aria-hidden="true"/></button>
   {menu&&<div className="bu-management-menu" role="group" aria-label="Update actions">
    {state.canEdit&&canEdit&&<button type="button" onClick={beginEdit}><Pencil size={16} aria-hidden="true"/> Edit update</button>}
    {state.canPin&&canEdit&&<button type="button" onClick={()=>void change("pin",{desired:!state.pinned})}>{state.pinned?<PinOff size={16} aria-hidden="true"/>:<Pin size={16} aria-hidden="true"/>}{state.pinned?"Unpin update":"Pin update"}</button>}
    <button type="button" onClick={()=>void change("bookmark",{desired:!state.bookmarked})}><Bookmark size={16} aria-hidden="true"/>{state.bookmarked?"Remove bookmark":"Bookmark update"}</button>
    <button type="button" onClick={()=>void copyLink()}><Link2 size={16} aria-hidden="true"/> Copy update link</button>
    {state.canDelete&&canEdit&&<button type="button" className="bu-management-danger" onClick={()=>{setMenu(false);setFeedback("");setMode("delete");}}><Trash2 size={16} aria-hidden="true"/> Delete update</button>}
   </div>}
  </div>
  {mode==="edit"?<form className="bu-edit-form" aria-label="Edit update" onSubmit={e=>{e.preventDefault();e.stopPropagation();if(valid)void change("edit",{body,draft:editBase.current.richContent?rich:null});}}>
   {editBase.current.richContent?<>{richLoading&&<p role="status">Loading formatting editor…</p>}<div ref={container}/>{richError&&<p role="alert">{richError}</p>}
    {linkApply&&<div className="bu-rich-link"><label>Link address <input type="url" value={linkUrl} onChange={e=>setLinkUrl(e.target.value)}/></label>
     <button type="button" className="bu-secondary" onClick={()=>{if(linkApply(linkUrl.trim()))setLinkApply(null);else setFeedback("Enter a valid link.");}}>Apply link</button><button type="button" className="bu-secondary" onClick={()=>setLinkApply(null)}>Cancel link</button></div>}</>:
    <textarea aria-label="Edit update text" value={draft} onChange={e=>setDraft(e.target.value)} readOnly={busy||locked} maxLength={BOARD_UPDATE_TEXT_LIMIT*2} autoFocus/>}
   <p className="bu-view-only">Existing mentions, attachments and replies are preserved.</p>
   <div className="bu-management-footer"><button type="button" className="bu-secondary" disabled={busy} onClick={cancel}>Cancel</button><button type="submit" className="bu-primary" disabled={!valid||busy||locked||!canEdit}>{busy?"Saving…":"Save update"}</button></div>
  </form>:children}
  {mode==="delete"&&<div className="bu-delete-confirm" role="group" aria-label="Confirm delete update"><strong>Delete this update and its replies?</strong><p>Attached files remain on the Board item. This removes the discussion from Updates.</p>
   <div className="bu-management-footer"><button type="button" className="bu-secondary" disabled={busy} onClick={cancel}>Cancel</button><button type="button" className="bu-secondary bu-management-danger" disabled={busy||locked||!canEdit} onClick={()=>void change("delete")}>{busy?"Deleting…":"Delete permanently"}</button></div></div>}
  {manualLink&&<input className="bu-copy-link" aria-label="Update link" readOnly value={manualLink} onFocus={e=>e.target.select()}/>}
  {feedback&&<p className="bu-feedback" role="status">{feedback}</p>}
 </>;
}
