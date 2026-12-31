import {useEffect,useRef,useState,type ReactNode} from "react";
import {AtSign} from "lucide-react";
import {mentionRecipients} from "../board-update-mentions.js";
import {BoardSelectedFileLinks,BoardUpdateAttachmentPicker,type SelectedUpdateFile} from "./BoardUpdateAttachments";
import {BoardUpdateEmojiPicker} from "./BoardUpdateEmojiPicker";
import type {BoardUpdateRichEditorProps} from "./BoardUpdateRichEditor";
import type {MentionSource} from "./BoardUpdateMentionInput";
import {mentionTargets,type BoardUpdateDocument,type BoardUpdateNode} from "./board-update-document";

type RichHost={setDisabled(value:boolean):void;openMentions?():void;insertText?(text:string):void;focus?():void;dispose():void};
export type FileComposerTools={loadRichEditor:()=>Promise<{mountBoardUpdateRichEditor(container:HTMLElement,props:BoardUpdateRichEditorProps):RichHost}>;prepareRichStyle:()=>void;selectAttachments:(files:File[])=>SelectedUpdateFile[]};
export type FileDraft={body:string;richContent:{version:1;document:BoardUpdateNode}|null;mentions:string[];selected:SelectedUpdateFile[]};

/** The same writing box as Updates, for a comment on a file. It opens when it is used. */
export function BoardFileComposer({placeholder,submitLabel,label,locked,tools,directory,initial,startOpen=false,openKey=0,edit=false,submit,cancel,onDirty,children}:{
 placeholder:string;submitLabel:string;label:string;locked:boolean;tools:FileComposerTools;directory:MentionSource|null;initial?:BoardUpdateNode;startOpen?:boolean;
 /** Changes when something outside asks for the box, such as a point placed on the page. */
 openKey?:number;edit?:boolean;submit:(draft:FileDraft)=>void;cancel?:()=>void;onDirty?:(dirty:boolean)=>void;children?:ReactNode;
}){
 const [open,setOpen]=useState(startOpen||!!initial),[draft,setDraft]=useState<BoardUpdateDocument|null>(null),[error,setError]=useState(""),[loading,setLoading]=useState(false);
 const [files,setFiles]=useState<SelectedUpdateFile[]>([]),[link,setLink]=useState<((href:string)=>boolean)|null>(null),[url,setUrl]=useState("");
 const holder=useRef<HTMLDivElement>(null),host=useRef<RichHost|null>(null),form=useRef<HTMLFormElement>(null),people=useRef(directory),lockedRef=useRef(locked),mentionNext=useRef(false),state=useRef({draft,files});
 people.current=directory;lockedRef.current=locked;state.current={draft,files};
 useEffect(()=>{
  if(!open)return;
  let active=true;setLoading(true);tools.prepareRichStyle();
  void tools.loadRichEditor().then(module=>{
   if(!active||!holder.current)return;
   host.current=module.mountBoardUpdateRichEditor(holder.current,{initialDocument:initial,disabled:lockedRef.current,autoFocus:true,textLimit:5000,replyMode:submitLabel==="Reply",externalTools:true,
    loadMentions:people.current?()=>Promise.resolve(people.current!):undefined,
    onChange:(value,reason)=>{if(active){setDraft(value);setError(reason);}},onRequestLink:apply=>{setUrl("");setLink(()=>apply);}});
   setLoading(false);
   if(mentionNext.current){mentionNext.current=false;requestAnimationFrame(()=>{if(active)host.current?.openMentions?.();});}
  }).catch(()=>{if(active){setLoading(false);setOpen(false);setError("The writing box could not load. Try again.");}});
  return()=>{active=false;const mounted=host.current;host.current=null;queueMicrotask(()=>mounted?.dispose());};
 },[open]);
 useEffect(()=>host.current?.setDisabled(locked),[locked]);
 useEffect(()=>{if(!openKey)return;if(open)host.current?.focus?.();else setOpen(true);},[openKey]);
 useEffect(()=>{onDirty?.(!!draft||!!files.length);return()=>onDirty?.(false);},[!!draft,!!files.length]);
 useEffect(()=>{
  if(!open||initial||cancel)return;
  // An empty box folds back when the person clicks elsewhere.
  const away=(event:PointerEvent)=>{if(form.current?.contains(event.target as Node)||(event.target as Element).closest?.("[data-fv-point]")||state.current.draft||state.current.files.length||lockedRef.current)return;setOpen(false);setError("");setLink(null);};
  document.addEventListener("pointerdown",away,true);return()=>document.removeEventListener("pointerdown",away,true);
 },[open]);
 const choose=(chosen:File[])=>{if(locked)return;try{const next=[...files,...tools.selectAttachments(chosen)];if(next.length>20)throw Error("Choose up to 20 files.");setFiles(next);setError("");setOpen(true);}catch(reason){setError(reason instanceof Error?reason.message:"Files could not be selected.");}};
 const ready=!locked&&!loading&&!error&&(!!draft||files.length>0);
 function send(){
  if(!ready)return;
  const mentions=directory&&draft?mentionRecipients(mentionTargets(draft.document),directory):[];
  if(mentions.length>50){setError("Mention up to 50 people in one comment.");return;}
  submit({body:draft?.plainText??"",richContent:draft?{version:1,document:draft.document}:null,mentions,selected:files});
 }
 return <form ref={form} className={"bu-composer fv-composer"+(open?" is-open":"")} aria-label={label} onSubmit={event=>{event.preventDefault();send();}}>
  {children}
  {open?<><div ref={holder} data-fv-editor=""/>{loading&&<p className="fv-note" role="status">Opening…</p>}</>
   :<textarea rows={1} className="fv-open-box" aria-label={label} placeholder={placeholder} value="" readOnly={locked} onFocus={()=>{if(!locked)setOpen(true);}} onChange={()=>{}}/>}
  {link&&<div className="bu-rich-link"><label>Link address <input type="url" value={url} onChange={event=>setUrl(event.target.value)}/></label><button type="button" className="bu-secondary" disabled={!url.trim()} onClick={()=>{if(link(url.trim()))setLink(null);else setError("Enter a valid http, https or mailto link.");}}>Apply link</button><button type="button" className="bu-secondary" onClick={()=>setLink(null)}>Cancel</button></div>}
  {!edit&&<BoardSelectedFileLinks files={files} busy={locked} onRemove={id=>setFiles(rows=>rows.filter(row=>row.id!==id))}/>}
  <div className="bu-composer-footer"><div className="bu-composer-tools" role="group" aria-label={label+" tools"}>
   {directory&&!edit&&<button type="button" className="bu-social-action" aria-label="Mention" title="Mention" disabled={locked} onMouseDown={event=>event.preventDefault()} onClick={()=>{if(open)host.current?.openMentions?.();else{mentionNext.current=true;setOpen(true);}}}><AtSign size={17} aria-hidden="true"/></button>}
   {!edit&&<BoardUpdateAttachmentPicker list={false} files={files} busy={locked} onChoose={choose} onRemove={()=>{}} inputLabel={"Attach files to "+label.toLowerCase()} buttonLabel="Attach files"/>}
   <BoardUpdateEmojiPicker label={label+" emojis"} disabled={locked} choose={emoji=>{if(open)host.current?.insertText?.(emoji);else setOpen(true);}}/></div>
   {(open||!!files.length)&&<>{cancel&&<button type="button" className="bu-secondary" disabled={locked} onClick={cancel}>Cancel</button>}<button type="submit" className="bu-primary" disabled={!ready}>{submitLabel}</button></>}</div>
  {error&&<p role="alert" className="bu-feedback">{error}</p>}
 </form>;
}
