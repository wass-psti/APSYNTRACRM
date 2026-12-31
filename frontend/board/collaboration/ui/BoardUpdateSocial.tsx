import {BOARD_UPDATE_TEXT_LIMIT} from "../board-update-limits.js";
import {useEffect,useRef,useState} from "react";
import {BoardScheduleCreate,type ScheduleCallbacks} from "./BoardUpdateSchedule";
import {AtSign,Eye,Reply,SmilePlus,ThumbsUp,Heart,PartyPopper,HandHeart,Lightbulb} from "lucide-react";
import {BoardAvatar} from "./BoardAvatar";
import {UpdateTime,type ToastHost} from "./BoardUpdateChrome";
import {BoardEditedMark,BoardSeenBy,type EditedMark,type SeenBy} from "./BoardUpdateHover";
import {BoardAttachmentPreviews} from "./BoardAttachmentPreview";
import {BoardUpdateEmojiPicker} from "./BoardUpdateEmojiPicker";
import type {MentionSource} from "./BoardUpdateMentionInput";
import {mentionRecipients} from "../board-update-mentions.js";
import {BoardMentionPicker,MentionLabels,type MentionPerson,type MentionDirectory} from "./BoardUpdateMentions";
import {BoardUpdateRichContent} from "./BoardUpdateRichContent";
import {inlineMediaDraft,InlineImageControls,resolveSignedImage,type InlineImageAttrs} from "./BoardInlineImageDisplay";
import {BoardUpdateAttachmentPicker,BoardSelectedFileLinks,BoardUpdateAttachmentList,type SelectedUpdateFile,type SignedUpdateAttachment} from "./BoardUpdateAttachments";
import type {BoardUpdateRichEditorProps} from "./BoardUpdateRichEditor";
import {normalizeBoardUpdateDocument,inlineImageKeys,mentionTargets,type BoardUpdateDocument,type BoardUpdateNode} from "./board-update-document";
type RichHost={setDisabled(value:boolean):void;dispose():void;openMentions?():void;insertText?(text:string):void};
type RichLoader=()=>Promise<{mountBoardUpdateRichEditor(container:HTMLElement,props:BoardUpdateRichEditorProps):RichHost}>;
export type Reaction="like"|"love"|"celebrate"|"support"|"insightful"|"eyes";
export type SocialSummary={replyCount:number;reactions:Partial<Record<Reaction,number>>;myReaction:Reaction|null;seenCount:number;seenByMe:boolean};
export type UpdateReply={id:string;authorId:string;body:string;createdAt:string;mentions?:MentionPerson[];richContent?:{version:1;document:BoardUpdateNode}|null;attachments?:SignedUpdateAttachment[];teams?:MentionPerson[]};
export type ThreadPage={replies:UpdateReply[];hasMore:boolean;social:SocialSummary;richRepliesEnabled?:boolean;scheduledRepliesEnabled?:boolean};
export type SocialCallbacks={
 loadThread:(id:string,after?:UpdateReply)=>Promise<ThreadPage>;
 reply:(id:string,requestId:string,body:string,mentions?:string[])=>Promise<{reply:UpdateReply;social:SocialSummary}>;
 react:(id:string,reaction:Reaction|null)=>Promise<SocialSummary>;
 markSeen:(ids:string[])=>Promise<{id:string;social:SocialSummary}[]>;
 mentionDirectory?:MentionDirectory;
 richReply?:(id:string,requestId:string,body:string,draft:BoardUpdateDocument|null,files:SelectedUpdateFile[],mentions:string[],teams:string[],progress:(done:number,total:number)=>void)=>Promise<{reply:UpdateReply;social:SocialSummary}>;
 teamDirectory?:MentionDirectory;
 selectAttachments?:(chosen:File[])=>SelectedUpdateFile[];
 cleanupAttachments?:(request:string)=>Promise<void>;
 previewAttachment?:(file:SignedUpdateAttachment)=>Promise<Blob>;
 pdfAssetBase?:string;
 /** Who has seen an update, read when the eye is hovered. */
 seenBy?:(id:string)=>Promise<SeenBy>;
};
const choices=[
 {key:"like",label:"Like",icon:ThumbsUp},{key:"love",label:"Love",icon:Heart},
 {key:"celebrate",label:"Celebrate",icon:PartyPopper},{key:"support",label:"Support",icon:HandHeart},
 {key:"insightful",label:"Insightful",icon:Lightbulb},{key:"eyes",label:"Eyes",icon:Eye}
] as const;
function ReplyContent({row,download,preview,pdfAssetBase}:{row:UpdateReply;download:(file:SignedUpdateAttachment)=>Promise<void>;preview?:SocialCallbacks["previewAttachment"];pdfAssetBase?:string}){
 return <>{row.richContent?<InlineImageControls.Provider value={true}><BoardUpdateRichContent document={row.richContent.document} body={row.body} resolveImage={key=>resolveSignedImage(row.attachments,key,preview)}/></InlineImageControls.Provider>:<p>{row.body}</p>}<MentionLabels people={row.teams?.map(team=>({...team,kind:"team"}))}/>{!mentionTargets(row.richContent?.document).length&&<MentionLabels people={row.mentions}/>}
  {!!row.attachments?.length&&(preview?<BoardAttachmentPreviews files={row.attachments} inlineKeys={inlineImageKeys(row.richContent?.document)} source={{load:preview,download,pdfAssetBase}}/>:<BoardUpdateAttachmentList files={row.attachments} onDownload={download}/>)}
 </>;
}
export function BoardUpdateSocial({id,summary,callbacks,canPost,authorNames,actorId,current,onSummary,focusReply,loadRichEditor,downloadAttachment,scheduling,boardId,itemId,directory,toast,autoOpen,edited}:{
 id:string;edited?:EditedMark|null;summary:SocialSummary;callbacks:SocialCallbacks;canPost:boolean;authorNames:Record<string,string>;actorId:string;current:()=>boolean;
 onSummary:(summary:SocialSummary,fields:"reaction"|"reply")=>void;
 /** People with access to this board; replies then mention them inline. */
 directory?:MentionSource|null;toast?:ToastHost;autoOpen?:boolean;
 scheduling?:ScheduleCallbacks;boardId?:string;itemId?:string;focusReply?:UpdateReply|null;loadRichEditor:RichLoader;downloadAttachment:(file:SignedUpdateAttachment)=>Promise<void>;
}){
 const [open,setOpen]=useState(!!focusReply||!!autoOpen&&summary.replyCount>0),[writing,setWriting]=useState(false),[picker,setPicker]=useState(false),[page,setPage]=useState<ThreadPage|null>(null);
 const [mentions,setMentions]=useState<MentionPerson[]>([]),[mentionTrigger,setMentionTrigger]=useState(0);
 const [draft,setDraft]=useState(""),[feedback,setFeedback]=useState(""),[loading,setLoading]=useState(false),[busy,setBusy]=useState(false),[reacting,setReacting]=useState(false),[uncertain,setUncertain]=useState(false);
 const [scheduleLocked,setScheduleLocked]=useState(false);
 const [formatMode,setFormatMode]=useState(false),[richDraft,setRichDraft]=useState<BoardUpdateDocument|null>(null),[richError,setRichError]=useState(""),[richLoading,setRichLoading]=useState(false);
 const [selectedFiles,setSelectedFiles]=useState<SelectedUpdateFile[]>([]),[progress,setProgress]=useState<{done:number;total:number}|undefined>(undefined);
 const selectedRef=useRef(selectedFiles);selectedRef.current=selectedFiles;
 const [linkApply,setLinkApply]=useState<((href:string)=>boolean)|null>(null),[linkUrl,setLinkUrl]=useState("");
 const richContainer=useRef<HTMLDivElement>(null),richHost=useRef<RichHost|null>(null),initialDocument=useRef<BoardUpdateNode|undefined>(undefined),staged=useRef(false);
 // Keep the authoritative page and in-flight read synchronous. React's
 // render can lag behind a completed async read (e.g. opening the reply
 // composer while the initially expanded thread is loading).
 const pageRef=useRef<ThreadPage|null>(null);
 const write=useRef(false),read=useRef<Promise<void>|null>(null),reactWrite=useRef(false),request=useRef<string|null>(null),mounted=useRef(true);
 const commitPage=(next:ThreadPage|null)=>{pageRef.current=next;setPage(next);};
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 useEffect(()=>{if(open&&!page)void load();},[]);
 const alive=()=>mounted.current&&current();
 const richEnabled=page?.richRepliesEnabled===true&&!!callbacks.richReply;
 const locked=busy||uncertain||scheduleLocked;
 const recipientIds=()=>[...new Set([...(directory?mentionRecipients(formatMode?mentionTargets(richDraft?.document):[],directory):[]),...mentions.filter(person=>person.kind!=="team").map(person=>person.id)])];
 const lockedRef=useRef(locked);lockedRef.current=locked;
 const box=useRef<HTMLFormElement>(null),richDraftRef=useRef(richDraft);richDraftRef.current=richDraft;
 const validReply=(formatMode?!!richDraft&&!richError&&!richLoading:!!draft.trim()&&Array.from(draft.trim()).length<=BOARD_UPDATE_TEXT_LIMIT)||(!richError&&!richLoading&&!draft.trim()&&selectedFiles.length>0);
 // Load the same rich editor only on request. Keep drafts during thread collapse.
 useEffect(()=>{
  if(!writing||!formatMode||!canPost)return;
  let active=true;setRichLoading(true);
  void loadRichEditor().then(module=>{
    if(!active||!alive()||!richContainer.current)return;
    richHost.current=module.mountBoardUpdateRichEditor(richContainer.current,{initialDocument:initialDocument.current,disabled:locked,autoFocus:true,replyMode:true,externalTools:true,loadMentions:directory?()=>Promise.resolve(directory):undefined,
      onInsertImages:richEnabled&&callbacks.selectAttachments?files=>chooseFiles(files).map(file=>({fileKey:file.id,width:75,alt:file.fileName} as InlineImageAttrs)):undefined,
      resolveInlineImage:key=>inlineMediaDraft(selectedRef.current,key),
      onMentionTrigger:!directory&&callbacks.mentionDirectory?()=>setMentionTrigger(n=>n+1):undefined,
      onChange:(value,reason)=>{if(active&&alive()){setRichDraft(value);setRichError(reason);if(value||!reason)setDraft(value?.plainText??"");}},
      onRequestLink:apply=>{setLinkUrl("");setLinkApply(()=>apply);}});
    setRichLoading(false);
  }).catch(()=>{if(active&&alive()){setRichLoading(false);setFormatMode(false);setFeedback("Formatting could not be loaded. Your text is retained.");}});
  return()=>{active=false;richHost.current?.dispose();richHost.current=null;};
 },[writing,formatMode,canPost,loadRichEditor]);
 useEffect(()=>richHost.current?.setDisabled(locked||!canPost),[locked,canPost]);
 useEffect(()=>()=>{if(staged.current&&request.current&&!write.current)void callbacks.cleanupAttachments?.(request.current).catch(()=>{});},[]);
 function chooseFiles(files:File[]):SelectedUpdateFile[]{
  if(!richEnabled||lockedRef.current||!callbacks.selectAttachments)return [];
  try{const added=callbacks.selectAttachments(files),next=[...selectedRef.current,...added];if(next.length>20)throw Error("Choose up to 20 files.");selectedRef.current=next;setSelectedFiles(next);return added;}
  catch(error){setFeedback(error instanceof Error?error.message:"Files could not be selected.");return [];}
 }
 function enableFormatting(){
  const paragraphs=draft.split("\n").map(text=>({type:"paragraph",...(text?{content:[{type:"text",text}]}:{})}));
  initialDocument.current={type:"doc",content:paragraphs};
  if(draft.trim())try{setRichDraft(normalizeBoardUpdateDocument(initialDocument.current));}catch(error){setRichError(error instanceof Error?error.message:"Invalid reply.");}
  setFormatMode(true);
 }

 function load(earlier=false):Promise<void>{
  // Auto-open, the thread toggle and the composer must share a pending
  // read, even when the initial result has not reached React state yet.
  if(read.current)return read.current;
  if(write.current||!alive())return Promise.resolve();
  const previous=pageRef.current;
  if(!earlier&&previous)return Promise.resolve();
  const after=earlier?previous?.replies.at(-1):undefined;
  if(earlier&&(!previous?.hasMore||!after))return Promise.resolve();
  setLoading(true);setFeedback("");
  const pending=Promise.resolve().then(async()=>{
   try{
    const next=await callbacks.loadThread(id,after);
    if(!alive())return;
    if(earlier&&previous){
     const existing=new Set(previous.replies.map(row=>row.id));
     if(next.replies.some(row=>existing.has(row.id)))throw Error("Overlapping reply page");
     commitPage({...next,replies:[...previous.replies,...next.replies]});
    }else commitPage(next);
    onSummary(next.social,"reply");
   }catch{if(alive())setFeedback("Replies could not be loaded. Try again.");}
  }).finally(()=>{if(read.current===pending)read.current=null;if(alive())setLoading(false);});
  read.current=pending;
  return pending;
 }
 async function changeReaction(reaction:Reaction|null){
  if(!canPost||!current()||reactWrite.current)return;
  reactWrite.current=true;setReacting(true);setFeedback("");
  try{const result=await callbacks.react(id,reaction);if(alive()){onSummary(result,"reaction");setPicker(false);}}
  catch{if(alive())setFeedback("Reaction not confirmed. Try the same selection again.");}
  finally{reactWrite.current=false;if(alive())setReacting(false);}
 }
 async function submit(event:React.FormEvent){
  event.preventDefault();event.stopPropagation();
  if(!canPost||!current()||write.current||read.current||scheduleLocked||!validReply)return;
  write.current=true;setBusy(true);setFeedback("");
  if(!request.current)request.current=crypto.randomUUID();
  try{
   const ids=recipientIds();
   const teams=mentions.filter(person=>person.kind==="team").map(person=>person.id);
   let result;
   if(richEnabled&&(formatMode||selectedFiles.length||teams.length)){
    staged.current=selectedFiles.length>0;
    result=await callbacks.richReply!(id,request.current,draft,formatMode?richDraft:null,selectedFiles,ids,teams,(done,total)=>{if(alive())setProgress({done,total});});
   }else if(formatMode&&richDraft?.document.content?.some(node=>node.type!=="paragraph"))throw Error("Formatted replies are unavailable");
   else result=await callbacks.reply(id,request.current,draft,ids);
   if(!alive())return;
   // A thread may have more pages. Do not skip an unrendered page just to
   // append a new receipt; reload the first page when pagination is active.
   const loadedPage=pageRef.current;
   if(loadedPage&&!loadedPage.hasMore)commitPage({...loadedPage,replies:[...loadedPage.replies.filter(x=>x.id!==result.reply.id),result.reply],social:result.social});
   else commitPage(null);
   onSummary(result.social,"reply");setDraft("");setMentions([]);setSelectedFiles([]);setRichDraft(null);setFormatMode(false);setProgress(undefined);setLinkApply(null);request.current=null;staged.current=false;setUncertain(false);setWriting(false);setOpen(true);if(toast){setFeedback("");toast("Reply was posted successfully");}else setFeedback("Reply posted.");
  }catch{if(alive()){setUncertain(true);setFeedback("Reply not confirmed. Retry the same reply; your draft is retained.");}}
  finally{write.current=false;if(alive())setBusy(false);}
 }
 async function startReply(){
  if(!canPost||locked)return;
  setOpen(true);setWriting(true);
  if(!pageRef.current)await load();
  if(alive()&&!formatMode)enableFormatting();
 }
 /** Leaving an empty box folds it back, as in the reference. */
 useEffect(()=>{
  if(!writing)return;
  const away=(event:PointerEvent)=>{
   const target=event.target as Element;
   if(box.current?.contains(target)||target.closest?.(".bu-dialog-layer")||lockedRef.current||richDraftRef.current||selectedRef.current.length)return;
   setWriting(false);setFormatMode(false);setDraft("");setRichError("");
  };
  document.addEventListener("pointerdown",away,true);return()=>document.removeEventListener("pointerdown",away,true);
 },[writing]);
 const reacted=choices.filter(c=>summary.reactions[c.key]);
 const reactionCount=reacted.reduce((total,c)=>total+(summary.reactions[c.key]??0),0);
 const nameOf=(id:string)=>authorNames[id]||(id===actorId?"You":"Board member");
 return <div className="bu-social">
  <div className="bu-social-counts">
   {!!reacted.length&&<div className="bu-reaction-summary" aria-label="Update reactions">{reacted.map(({key,label,icon:Icon})=><span key={key} data-reaction={key} title={label+": "+summary.reactions[key]}><Icon size={12} aria-hidden="true"/></span>)}<b>{reactionCount}</b></div>}
   {summary.replyCount>0&&<button className="bu-reply-toggle" type="button" aria-expanded={open} onClick={()=>{setOpen(!open);if(!open&&!page)void load();}}>{summary.replyCount} {summary.replyCount===1?"reply":"replies"}</button>}
   <span className="bu-social-facts"><BoardEditedMark edited={edited}/><BoardSeenBy count={summary.seenCount} load={callbacks.seenBy?()=>callbacks.seenBy!(id):undefined} current={alive}/></span>
  </div>
  <div className="bu-social-bar">
   {canPost&&<div className="bu-like"><button className="bu-social-action" type="button" aria-label={summary.myReaction?"Remove "+summary.myReaction+" reaction":"Like update"} aria-pressed={!!summary.myReaction} disabled={reacting} onClick={()=>void changeReaction(summary.myReaction?null:"like")}><ThumbsUp size={17} aria-hidden="true"/> {summary.myReaction&&summary.myReaction!=="like"?choices.find(c=>c.key===summary.myReaction)?.label:"Like"}</button>
    <button className="bu-social-action bu-like-more" type="button" aria-label="Choose reaction" title="More reactions" aria-expanded={picker} disabled={reacting} onClick={()=>setPicker(v=>!v)}><SmilePlus size={16} aria-hidden="true"/></button>
    {picker&&<div className="bu-reaction-picker" role="group" aria-label="Choose an update reaction" data-aps-dark-skip="">{choices.map(({key,label,icon:Icon})=><button key={key} type="button" title={label} aria-label={label} data-reaction={key} aria-pressed={summary.myReaction===key} disabled={reacting} onClick={()=>void changeReaction(summary.myReaction===key?null:key)}><Icon size={18} aria-hidden="true"/></button>)}</div>}</div>}
   <button className="bu-social-action" type="button" aria-expanded={canPost?writing:open} disabled={scheduleLocked} onClick={()=>{if(canPost)void startReply();else{setOpen(!open);if(!open&&!page)void load();}}}><Reply size={17} aria-hidden="true"/> {canPost?"Reply":"Replies"}</button>
  </div>
  {(open||canPost)&&<section aria-label="Update replies" className="bu-thread">
   {open&&<>
   {focusReply&& !page?.replies.some(row=>row.id===focusReply.id)&&<div className="bu-mention-focus"><strong>Mentioned reply</strong><ReplyContent row={focusReply} download={downloadAttachment} preview={callbacks.previewAttachment} pdfAssetBase={callbacks.pdfAssetBase}/></div>}
   {loading&&!page&&<p role="status" className="bu-thread-note">Loading replies…</p>}
   {page&&!!page.replies.length&&<ol className="bu-reply-list">{page.replies.map(row=><li key={row.id}><BoardAvatar id={row.authorId} name={nameOf(row.authorId)} size="small"/>
     <div className="bu-reply-bubble"><div className="bu-reply-head"><strong>{nameOf(row.authorId)}</strong><UpdateTime value={row.createdAt}/></div><ReplyContent row={row} download={downloadAttachment} preview={callbacks.previewAttachment} pdfAssetBase={callbacks.pdfAssetBase}/></div></li>)}</ol>}
   {page?.hasMore&&<button className="bu-secondary" type="button" disabled={loading||busy} onClick={()=>void load(true)}>Load more replies</button>}
   {!page&&!loading&&!!feedback&&<button className="bu-secondary" type="button" onClick={()=>void load()}>Load replies</button>}</>}
   {canPost&&<div className="bu-reply-row"><BoardAvatar id={actorId} name={nameOf(actorId)} size="small"/>
   {!writing?<button type="button" className="bu-reply-collapsed" onClick={()=>void startReply()}>Write a reply and mention others with @</button>
   :<form ref={box} className="bu-reply-composer" aria-label="Write a reply" onSubmit={submit} onPaste={event=>{const files=Array.from(event.clipboardData.files);if(!event.defaultPrevented&&!formatMode&&richEnabled&&files.length){event.preventDefault();chooseFiles(files);}}}>
    {formatMode?<div ref={richContainer} className="bu-reply-rich-host"/>:<>
    <label className="bu-sr" htmlFor={"bu-reply-"+id}>Write a reply</label>
    <textarea id={"bu-reply-"+id} placeholder="Write a reply and mention others with @" value={draft} readOnly={locked} maxLength={BOARD_UPDATE_TEXT_LIMIT*2} onChange={e=>{const value=e.target.value;if(callbacks.mentionDirectory&&/(^|\s)@$/.test(value)&&!draft.endsWith("@")){setDraft(value.slice(0,-1));setMentionTrigger(n=>n+1);}else setDraft(value);}}/>
    </>}
    {linkApply&&<div className="bu-reply-tools"><input aria-label="Reply link URL" value={linkUrl} onChange={e=>setLinkUrl(e.target.value)} disabled={locked}/><button className="bu-secondary" type="button" disabled={locked} onClick={()=>{if(linkApply(linkUrl)){setLinkApply(null);}else setFeedback("Enter a valid link.");}}>Add link</button><button className="bu-secondary" type="button" onClick={()=>setLinkApply(null)}>Cancel link</button></div>}
    {richError&&<p role="status">{richError}</p>}
    {richEnabled&&callbacks.selectAttachments&&<BoardSelectedFileLinks files={selectedFiles.filter(file=>!inlineImageKeys(richDraft?.document).includes(file.id))} busy={locked} progress={progress} onRemove={id=>{if(inlineImageKeys(richDraft?.document).includes(id)){setFeedback("Remove the inline image in the editor before removing the file.");return;}setSelectedFiles(rows=>rows.filter(row=>row.id!==id));}}/>}
    <div className="bu-composer-footer"><div className="bu-composer-tools" role="group" aria-label="Reply tools">
     {directory&&formatMode?<button type="button" className="bu-social-action" aria-label="Mention" title="Mention" disabled={locked} onMouseDown={event=>event.preventDefault()} onClick={()=>richHost.current?.openMentions?.()}><AtSign size={17} aria-hidden="true"/></button>
      :callbacks.mentionDirectory&&<BoardMentionPicker people={mentions} onChange={setMentions} find={richEnabled&&callbacks.teamDirectory?callbacks.teamDirectory:callbacks.mentionDirectory} disabled={locked} trigger={mentionTrigger}/>}
     {richEnabled&&callbacks.selectAttachments&&<BoardUpdateAttachmentPicker list={false} files={selectedFiles} busy={locked} progress={progress} onChoose={chooseFiles} onRemove={id=>{if(inlineImageKeys(richDraft?.document).includes(id)){setFeedback("Remove the inline image in the editor before removing the file.");return;}setSelectedFiles(rows=>rows.filter(row=>row.id!==id));}}/>}
     <BoardUpdateEmojiPicker disabled={locked} label="Reply emojis" choose={emoji=>{if(formatMode)richHost.current?.insertText?.(emoji);else setDraft(value=>value+emoji);}}/>
    </div>
    <div className="bu-composer-scheduling">{page?.scheduledRepliesEnabled&&scheduling&&boardId&&itemId&&<BoardScheduleCreate kind="reply" callbacks={scheduling}
      disabled={busy||uncertain||loading||(!validReply&&!scheduleLocked)}
      onLock={setScheduleLocked}
      build={(scheduleId,dueAt)=>{if(!validReply)throw Error("Enter a valid reply or attach a file.");return {id:scheduleId,dueAt,boardId,itemId,kind:"reply",targetUpdateId:id,
       body:formatMode&&richDraft?richDraft.plainText:draft.trim()||"Attached files ("+selectedFiles.length+")",
       richContent:formatMode&&richDraft?{version:1,document:richDraft.document}:null,
       recipients:recipientIds(),
       teamIds:mentions.filter(person=>person.kind==="team").map(person=>person.id),selectedFiles:[...selectedFiles]};}}
      onReceipt={()=>{if(staged.current&&request.current)void callbacks.cleanupAttachments?.(request.current).catch(()=>{});setDraft("");setMentions([]);setSelectedFiles([]);selectedRef.current=[];setRichDraft(null);setFormatMode(false);setWriting(false);setRichError("");setProgress(undefined);setLinkApply(null);request.current=null;staged.current=false;setUncertain(false);setFeedback("Reply scheduled.");}}/>}
    <button className="bu-primary" type="submit" disabled={busy||scheduleLocked||loading||!validReply}>{busy?"Posting…":uncertain?"Retry same reply":"Reply"}</button></div></div>
   </form>}</div>}
  </section>}
  {feedback&&<p className="bu-feedback" role="status">{feedback}</p>}
 </div>;
}
