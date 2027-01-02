import {BOARD_UPDATE_TEXT_LIMIT} from "../board-update-limits.js";
import {useEffect,useRef,useState,type ReactNode} from "react";
import {AtSign,Bell,Bookmark,Ellipsis,Link2,Pencil,Pin,PinOff,Trash2} from "lucide-react";
import {normalizeBoardUpdateDocument,type BoardUpdateDocument} from "./board-update-document";
import type {BoardUpdateRichEditorProps} from "./BoardUpdateRichEditor";
import type {UpdateEntry} from "./BoardUpdatesDrawer";
import type {MentionSource} from "./BoardUpdateMentionInput";
import {BoardDialog,useDismiss,type ToastHost} from "./BoardUpdateChrome";

export type ManagementState={pinned:boolean;bookmarked:boolean;canEdit:boolean;canDelete:boolean;canPin:boolean};
export type ManagementAction="edit"|"delete"|"pin"|"bookmark";
export type ManagementOptions={body?:string|null;draft?:BoardUpdateDocument|null;desired?:boolean|null};
export type ManagementReceipt=UpdateEntry|{id:string;deleted:true};
export type ManagementCallbacks={
 manage:(entry:UpdateEntry,action:ManagementAction,options?:ManagementOptions)=>Promise<ManagementReceipt>;
 link:(id:string)=>string;
 /** Bookmarks belong to the item update feed, so Board Discussion has none. */
 noBookmarks?:boolean;
};
type RichHost={setDisabled(disabled:boolean):void;dispose():void};
import type {InlineImageResolver} from "./BoardInlineImageDisplay";
type Props={
 entry:UpdateEntry; callbacks:ManagementCallbacks;current:()=>boolean;canEdit:boolean;locked:boolean;
 loadRichEditor:()=>Promise<{mountBoardUpdateRichEditor:(container:HTMLElement,options:BoardUpdateRichEditorProps)=>RichHost}>;
 resolveImage?:InlineImageResolver;
 onReceipt:(result:ManagementReceipt,action:ManagementAction)=>void;
 children:ReactNode;
 loadMentions?:()=>Promise<MentionSource>;
 toast?:ToastHost;
 /** Following the item notifies about every update; otherwise only mentions do. */
 following?:boolean;follow?:(desired:boolean)=>void;
 /** Shown beside the menu, such as the reminder bell. */
 extra?:ReactNode;
 /** In the Update feed: edit and delete are always listed, greyed out when they are not yours,
  * and the card's own entries (open, follow) stand before delete. */
 feed?:(closeMenu:()=>void)=>ReactNode;
};
const editBaseContent=(entry:UpdateEntry)=>entry.richContent;
export function BoardUpdateManagement({entry,callbacks,current,canEdit,locked,loadRichEditor,resolveImage,onReceipt,children,loadMentions,toast,following,follow,extra,feed}:Props){
 const state=entry.management!;
 const [menu,setMenu]=useState(false),[mode,setMode]=useState<"edit"|"delete"|null>(null);
 const [draft,setDraft]=useState(entry.body),[rich,setRich]=useState<BoardUpdateDocument|null>(null);
 const [richLoading,setRichLoading]=useState(false),[richError,setRichError]=useState("");
 const [busy,setBusy]=useState(false),[feedback,setFeedback]=useState(""),[manualLink,setManualLink]=useState("");
 const [linkApply,setLinkApply]=useState<((href:string)=>boolean)|null>(null),[linkUrl,setLinkUrl]=useState("");
 const anchor=useDismiss(menu,()=>setMenu(false)),trigger=useRef<HTMLButtonElement>(null),host=useRef<RichHost|null>(null),container=useRef<HTMLDivElement>(null);
 // Plain text written before formatting existed becomes formatted text on edit.
 const richEdit=!!editBaseContent(entry)||!!loadMentions;
 const inFlight=useRef(false),mounted=useRef(true),editBase=useRef<UpdateEntry>(entry);
 const alive=()=>mounted.current&&current();
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 useEffect(()=>{
  if(mode!=="edit"||!richEdit)return;
  let active=true;setRichLoading(true);
  void loadRichEditor().then(module=>{
   if(!active||!alive()||!container.current)return;
   host.current=module.mountBoardUpdateRichEditor(container.current,{
    initialDocument:editBase.current.richContent?.document??{type:"doc",content:editBase.current.body.split("\n").map(text=>({type:"paragraph",...(text?{content:[{type:"text",text}]}:{})}))},disabled:inFlight.current,autoFocus:true,resolveInlineImage:resolveImage,loadMentions,
    onChange:(value,error)=>{if(active&&alive()){setRich(value);setRichError(error);}},
    onRequestLink:apply=>{setLinkApply(()=>apply);setLinkUrl("");}
   });setRichLoading(false);
  }).catch(()=>{if(active&&alive()){setRichError("The formatting editor could not load. Your original update is unchanged.");setRichLoading(false);}});
  return()=>{active=false;host.current?.dispose();host.current=null;};
 },[mode,loadRichEditor]);
 useEffect(()=>host.current?.setDisabled(busy||locked||!canEdit),[busy,locked,canEdit]);
 function beginEdit(){
  editBase.current=entry;setDraft(entry.body);setRichError("");setLinkApply(null);
  setRich(entry.richContent?normalizeBoardUpdateDocument(entry.richContent.document):richEdit?normalizeBoardUpdateDocument({type:"doc",content:entry.body.split("\n").map(text=>({type:"paragraph",...(text?{content:[{type:"text",text}]}:{})}))}):null);
  setMenu(false);setMode("edit");setFeedback("");
 }
 function cancel(){if(inFlight.current)return;setMode(null);setLinkApply(null);setFeedback("");trigger.current?.focus();}
 async function change(action:ManagementAction,options:ManagementOptions={}){
  if(inFlight.current||locked||!current()||(action!=="bookmark"&&!canEdit))return;
  inFlight.current=true;setBusy(true);setMenu(false);setFeedback("");
  try{
   const result=await callbacks.manage(action==="edit"?editBase.current:entry,action,options);
   if(!alive())return;
   setMode(null);setLinkApply(null);
   announce(action==="edit"?"Update was saved successfully":action==="delete"?"Update was deleted successfully":action==="pin"?(options.desired?"Update pinned to top successfully":"Update unpinned successfully"):(options.desired?"Update added to inbox bookmarks":"Update removed from inbox bookmarks"));
   onReceipt(result,action);
  }catch(e){if(alive())setFeedback(action==="delete"?(e as {code?:string})?.code==="40001"?"This update was changed a moment ago. Reload it to see the latest version, then delete it.":"The update was not deleted. Try again.":(e as {code?:string})?.code==="40001"?"This update changed. Your draft is retained; reopen the item to review the latest version.":"Change not confirmed. Retry the same action; your draft is retained.");}
  finally{inFlight.current=false;if(alive())setBusy(false);}
 }
 function announce(message:string){if(toast)toast(message);else setFeedback(message+".");}
 async function copyLink(){
  const url=callbacks.link(entry.id);setMenu(false);setManualLink("");setFeedback("");
  try{await navigator.clipboard.writeText(url);if(alive())announce("Update link copied successfully");}
  catch{if(alive()){setManualLink(url);setFeedback("Select and copy the link below.");}}
 }
 const entryRole=feed?"menuitem":undefined,mayEdit=state.canEdit&&canEdit,mayDelete=state.canDelete&&canEdit;
 const refusal=!canEdit?"You can view this board but not change it":"Only the person who wrote this update can do this";
 const body=richEdit?rich?.plainText??"":draft.trim();
 const valid=!!body&&Array.from(body).length<=BOARD_UPDATE_TEXT_LIMIT&&!richError&&!richLoading;
 return <>
  <div className="bu-management" ref={anchor} onKeyDown={e=>{if(e.key==="Escape"&&(menu||mode)&&!busy){e.stopPropagation();e.preventDefault();if(menu){setMenu(false);trigger.current?.focus();}else cancel();}}}>
   <div className="bu-management-meta">
    {state.pinned&&<span title="Pinned update"><Pin size={14} aria-hidden="true"/> Pinned</span>}
    {state.bookmarked&&<span title="Bookmarked by you"><Bookmark size={15} aria-hidden="true"/></span>}
   </div>
   {extra}
   <button ref={trigger} type="button" className="bu-icon bu-management-trigger" aria-label={feed?"Update options":"Update actions"} title="Options" aria-haspopup={feed?"menu":"true"} aria-expanded={menu} disabled={busy||locked} onClick={()=>setMenu(v=>!v)}><Ellipsis size={20} aria-hidden="true"/></button>
   {menu&&<div className={"bu-management-menu"+(feed?" is-feed":"")} role={feed?"menu":"group"} aria-label={feed?"Update options":"Update actions"} data-aps-dark-skip="">
    {(mayEdit||feed)&&<button type="button" role={entryRole} disabled={!mayEdit} title={mayEdit?undefined:refusal} onClick={beginEdit}><Pencil size={16} aria-hidden="true"/> Edit update</button>}
    {follow&&typeof following==="boolean"&&<button type="button" onClick={()=>{setMenu(false);follow(!following);}}>{following?<AtSign size={16} aria-hidden="true"/>:<Bell size={16} aria-hidden="true"/>}{following?"Notify me only when mentioned":"Notify me about every update"}</button>}
    {state.canPin&&canEdit&&<button type="button" onClick={()=>void change("pin",{desired:!state.pinned})}>{state.pinned?<PinOff size={16} aria-hidden="true"/>:<Pin size={16} aria-hidden="true"/>}{state.pinned?"Unpin from top":"Pin to top"}</button>}
    {!callbacks.noBookmarks&&<button type="button" role={entryRole} onClick={()=>void change("bookmark",{desired:!state.bookmarked})}><Bookmark size={16} aria-hidden="true"/>{state.bookmarked?"Remove bookmark from inbox":"Bookmark to update feed"}</button>}
    <button type="button" role={entryRole} onClick={()=>void copyLink()}><Link2 size={16} aria-hidden="true"/> Copy link to update</button>
    {feed?.(()=>setMenu(false))}
    {(mayDelete||feed)&&<button type="button" role={entryRole} className="bu-management-danger" disabled={!mayDelete} title={mayDelete?undefined:refusal} onClick={()=>{setMenu(false);setFeedback("");setMode("delete");}}><Trash2 size={16} aria-hidden="true"/> Delete update</button>}
   </div>}
  </div>
  {mode==="edit"?<form className="bu-edit-form" aria-label="Edit update" onSubmit={e=>{e.preventDefault();e.stopPropagation();if(valid)void change("edit",{body,draft:richEdit?rich:null});}}>
   {richEdit?<>{richLoading&&<p role="status">Loading formatting editor…</p>}<div ref={container}/>{richError&&<p role="alert">{richError}</p>}
    {linkApply&&<div className="bu-rich-link"><label>Link address <input type="url" value={linkUrl} onChange={e=>setLinkUrl(e.target.value)}/></label>
     <button type="button" className="bu-secondary" onClick={()=>{if(linkApply(linkUrl.trim()))setLinkApply(null);else setFeedback("Enter a valid link.");}}>Apply link</button><button type="button" className="bu-secondary" onClick={()=>setLinkApply(null)}>Cancel link</button></div>}</>:
    <textarea aria-label="Edit update text" value={draft} onChange={e=>setDraft(e.target.value)} readOnly={busy||locked} maxLength={BOARD_UPDATE_TEXT_LIMIT*2} autoFocus/>}
   <div className="bu-management-footer"><button type="button" className="bu-secondary" disabled={busy} onClick={cancel}>Cancel</button><button type="submit" className="bu-primary" disabled={!valid||busy||locked||!canEdit}>{busy?"Saving…":"Save"}</button></div>
  </form>:children}
  {mode==="delete"&&<BoardDialog title="Delete this update?" role="alertdialog" close={cancel}>
   <p>You are about to delete this update. Do you wish to continue?</p>{(entry.social?.replyCount??0)>0&&<p className="bu-dialog-note">Its replies are deleted too.{!callbacks.noBookmarks&&" Attached files stay on the item."}</p>}
   {feedback&&<p role="alert" className="bu-dialog-error">{feedback}</p>}
   <div className="bu-management-footer"><button type="button" className="bu-secondary" data-autofocus="" disabled={busy} onClick={cancel}>Cancel</button><button type="button" className="bu-primary" disabled={busy||locked||!canEdit} onClick={()=>void change("delete")}>{busy?"Deleting…":"Delete"}</button></div></BoardDialog>}
  {manualLink&&<input className="bu-copy-link" aria-label="Update link" readOnly value={manualLink} onFocus={e=>e.target.select()}/>}
  {feedback&&mode!=="delete"&&<p className="bu-feedback" role="status">{feedback}</p>}
 </>;
}
