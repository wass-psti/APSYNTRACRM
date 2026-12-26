import {BOARD_UPDATE_TEXT_LIMIT} from "../board-update-limits.js";
import {useEffect,useRef,useState} from "react";
import {BoardScheduleCreate,type ScheduleCallbacks} from "./BoardUpdateSchedule";
import {Eye,MessageCircle,SmilePlus,ThumbsUp,Heart,PartyPopper,HandHeart,Lightbulb,Send,Type} from "lucide-react";
import {BoardMentionPicker,MentionLabels,type MentionPerson,type MentionDirectory} from "./BoardUpdateMentions";
import {BoardUpdateRichContent} from "./BoardUpdateRichContent";
import {inlineMediaDraft,resolveSignedImage,type InlineImageAttrs} from "./BoardInlineImageDisplay";
import {BoardUpdateAttachmentPicker,BoardUpdateAttachmentList,type SelectedUpdateFile,type SignedUpdateAttachment} from "./BoardUpdateAttachments";
import type {BoardUpdateRichEditorProps} from "./BoardUpdateRichEditor";
import {normalizeBoardUpdateDocument,inlineImageKeys,type BoardUpdateDocument,type BoardUpdateNode} from "./board-update-document";
type RichHost={setDisabled(value:boolean):void;dispose():void};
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
};
const choices=[
 {key:"like",label:"Like",icon:ThumbsUp},{key:"love",label:"Love",icon:Heart},
 {key:"celebrate",label:"Celebrate",icon:PartyPopper},{key:"support",label:"Support",icon:HandHeart},
 {key:"insightful",label:"Insightful",icon:Lightbulb},{key:"eyes",label:"Eyes",icon:Eye}
] as const;
const dateTime=new Intl.DateTimeFormat("en-PH",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Manila"});
function ReplyContent({row,download,preview,current}:{row:UpdateReply;download:(file:SignedUpdateAttachment)=>Promise<void>;preview?:SocialCallbacks["previewAttachment"];current:()=>boolean}){
 const [image,setImage]=useState<{id:string;url:string}|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const urlRef=useRef<string|null>(null),mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;if(urlRef.current)URL.revokeObjectURL(urlRef.current);};},[]);
 async function show(file:SignedUpdateAttachment){
  if(!preview||busy||!current())return;
  setBusy(true);setError("");
  try{const blob=await preview(file);if(!mounted.current||!current())return;
   if(urlRef.current)URL.revokeObjectURL(urlRef.current);
   const url=URL.createObjectURL(new Blob([blob],{type:file.mimeType}));urlRef.current=url;setImage({id:file.id,url});
  }catch{if(mounted.current&&current())setError("Image could not be verified. Retry or download the file.");}
  finally{if(mounted.current&&current())setBusy(false);}
 }
 return <>{row.richContent?<BoardUpdateRichContent document={row.richContent.document} body={row.body} resolveImage={key=>resolveSignedImage(row.attachments,key,preview)}/>:<p>{row.body}</p>}<MentionLabels people={row.teams?.map(team=>({...team,kind:"team"}))}/><MentionLabels people={row.mentions}/>
  {!!row.attachments?.length&&<><BoardUpdateAttachmentList files={row.attachments} onDownload={download}/>
   {preview&&row.attachments.filter(file=>["image/png","image/jpeg","image/webp","image/gif"].includes(file.mimeType)&&!inlineImageKeys(row.richContent?.document).some(key=>file.storagePath.endsWith("-"+key))).map(file=><div className="bu-reply-image" key={file.id}>
    {image?.id===file.id?<img src={image.url} alt={file.fileName} onError={()=>{setError("This image could not be displayed.");setImage(null);}}/>:<button className="bu-secondary" type="button" disabled={busy} onClick={()=>void show(file)}>Preview {file.fileName}</button>}
   </div>)}{error&&<p role="status">{error}</p>}</>}
 </>;
}
export function BoardUpdateSocial({id,summary,callbacks,canPost,authorNames,actorId,current,onSummary,focusReply,loadRichEditor,downloadAttachment,scheduling,boardId,itemId}:{
 id:string;summary:SocialSummary;callbacks:SocialCallbacks;canPost:boolean;authorNames:Record<string,string>;actorId:string;current:()=>boolean;
 onSummary:(summary:SocialSummary,fields:"reaction"|"reply")=>void;
 scheduling?:ScheduleCallbacks;boardId?:string;itemId?:string;focusReply?:UpdateReply|null;loadRichEditor:RichLoader;downloadAttachment:(file:SignedUpdateAttachment)=>Promise<void>;
}){
 const [open,setOpen]=useState(!!focusReply),[picker,setPicker]=useState(false),[page,setPage]=useState<ThreadPage|null>(null);
 const [mentions,setMentions]=useState<MentionPerson[]>([]),[mentionTrigger,setMentionTrigger]=useState(0);
 const [draft,setDraft]=useState(""),[feedback,setFeedback]=useState(""),[loading,setLoading]=useState(false),[busy,setBusy]=useState(false),[reacting,setReacting]=useState(false),[uncertain,setUncertain]=useState(false);
 const [scheduleLocked,setScheduleLocked]=useState(false);
 const [formatMode,setFormatMode]=useState(false),[richDraft,setRichDraft]=useState<BoardUpdateDocument|null>(null),[richError,setRichError]=useState(""),[richLoading,setRichLoading]=useState(false);
 const [selectedFiles,setSelectedFiles]=useState<SelectedUpdateFile[]>([]),[progress,setProgress]=useState<{done:number;total:number}|undefined>(undefined),[emojiOpen,setEmojiOpen]=useState(false);
 const selectedRef=useRef(selectedFiles);selectedRef.current=selectedFiles;
 const [linkApply,setLinkApply]=useState<((href:string)=>boolean)|null>(null),[linkUrl,setLinkUrl]=useState("");
 const richContainer=useRef<HTMLDivElement>(null),richHost=useRef<RichHost|null>(null),initialDocument=useRef<BoardUpdateNode|undefined>(undefined),staged=useRef(false);
 const write=useRef(false),read=useRef(false),reactWrite=useRef(false),request=useRef<string|null>(null),mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 const alive=()=>mounted.current&&current();
 const richEnabled=page?.richRepliesEnabled===true&&!!callbacks.richReply;
 const locked=busy||uncertain||scheduleLocked;
 const lockedRef=useRef(locked);lockedRef.current=locked;
 const validReply=(formatMode?!!richDraft&&!richError&&!richLoading:!!draft.trim()&&Array.from(draft.trim()).length<=BOARD_UPDATE_TEXT_LIMIT)||(!richError&&!richLoading&&!draft.trim()&&selectedFiles.length>0);
 // Load the same rich editor only on request. Keep drafts during thread collapse.
 useEffect(()=>{
  if(!open||!formatMode||!canPost)return;
  let active=true;setRichLoading(true);
  void loadRichEditor().then(module=>{
    if(!active||!alive()||!richContainer.current)return;
    richHost.current=module.mountBoardUpdateRichEditor(richContainer.current,{initialDocument:initialDocument.current,disabled:locked,autoFocus:true,replyMode:true,
      onInsertImages:richEnabled?files=>chooseFiles(files).map(file=>({fileKey:file.id,width:75,alt:file.fileName} as InlineImageAttrs)):undefined,
      resolveInlineImage:key=>inlineMediaDraft(selectedRef.current,key),
      onMentionTrigger:callbacks.mentionDirectory?()=>setMentionTrigger(n=>n+1):undefined,
      onChange:(value,reason)=>{if(active&&alive()){setRichDraft(value);setRichError(reason);if(value||!reason)setDraft(value?.plainText??"");}},
      onRequestLink:apply=>{setLinkUrl("");setLinkApply(()=>apply);}});
    setRichLoading(false);
  }).catch(()=>{if(active&&alive()){setRichLoading(false);setFormatMode(false);setFeedback("Formatting could not be loaded. Your text is retained.");}});
  return()=>{active=false;richHost.current?.dispose();richHost.current=null;};
 },[open,formatMode,canPost,loadRichEditor]);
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

 async function load(earlier=false){
  if(read.current||write.current)return;
  read.current=true;setLoading(true);setFeedback("");
  try{
   const next=await callbacks.loadThread(id,earlier?page?.replies.at(-1):undefined);
   if(!alive())return;
   if(earlier&&page){
    const existing=new Set(page.replies.map(row=>row.id));
    if(next.replies.some(row=>existing.has(row.id)))throw Error("Overlapping reply page");
    setPage({...next,replies:[...page.replies,...next.replies]});
   }else setPage(next);
   onSummary(next.social,"reply");
  }catch{if(alive())setFeedback("Replies could not be loaded. Try again.");}
  finally{read.current=false;if(alive())setLoading(false);}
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
   const ids=mentions.filter(person=>person.kind!=="team").map(person=>person.id);
   const teams=mentions.filter(person=>person.kind==="team").map(person=>person.id);
   let result;
   if(richEnabled&&(formatMode||selectedFiles.length||teams.length)){
    staged.current=selectedFiles.length>0;
    result=await callbacks.richReply!(id,request.current,draft,formatMode?richDraft:null,selectedFiles,ids,teams,(done,total)=>{if(alive())setProgress({done,total});});
   }else result=await callbacks.reply(id,request.current,draft,ids);
   if(!alive())return;
   // A thread may have more pages. Do not skip an unrendered page just to
   // append a new receipt; reload the first page when pagination is active.
   if(page&&!page.hasMore)setPage({...page,replies:[...page.replies.filter(x=>x.id!==result.reply.id),result.reply],social:result.social});
   else setPage(null);
   onSummary(result.social,"reply");setDraft("");setMentions([]);setSelectedFiles([]);setRichDraft(null);setFormatMode(false);setProgress(undefined);setLinkApply(null);request.current=null;staged.current=false;setUncertain(false);setFeedback("Reply posted.");
  }catch{if(alive()){setUncertain(true);setFeedback("Reply not confirmed. Retry the same reply; your draft is retained.");}}
  finally{write.current=false;if(alive())setBusy(false);}
 }
 return <div className="bu-social">
  <div className="bu-social-bar">
   {canPost&&<><button className="bu-secondary bu-social-action" type="button" aria-label={summary.myReaction==="like"?"Remove like":"Like update"} aria-pressed={summary.myReaction==="like"} disabled={reacting} onClick={()=>void changeReaction(summary.myReaction==="like"?null:"like")}><ThumbsUp size={16} aria-hidden="true"/> Like{summary.reactions.like? " "+summary.reactions.like:""}</button>
   <button className="bu-secondary bu-social-action" type="button" aria-label="Choose reaction" aria-expanded={picker} disabled={reacting} onClick={()=>setPicker(v=>!v)}><SmilePlus size={18} aria-hidden="true"/></button></>}
   <button className="bu-secondary bu-social-action" type="button" aria-expanded={open} aria-label={open?"Hide replies":"Show replies"} disabled={scheduleLocked} onClick={()=>{if(open&&richDraft)initialDocument.current=richDraft.document;setOpen(!open);if(!open&&!page)void load();}}><MessageCircle size={16} aria-hidden="true"/> Reply{summary.replyCount>0&&<span className="bu-reply-count">{summary.replyCount}</span>}</button>
   <span className="bu-seen" title={summary.seenByMe?"You have seen this update":"Read receipts from signed viewers"}><Eye size={16} aria-hidden="true"/> Seen by {summary.seenCount}</span>
  </div>
  {picker&&canPost&&<div className="bu-reaction-picker" role="group" aria-label="Choose an update reaction">{choices.map(({key,label,icon:Icon})=><button key={key} className="bu-secondary bu-social-action" type="button" aria-pressed={summary.myReaction===key} disabled={reacting} onClick={()=>void changeReaction(summary.myReaction===key?null:key)}><Icon size={18} aria-hidden="true"/>{label}</button>)}</div>}
  {choices.some(c=>summary.reactions[c.key])&&<div className="bu-reaction-summary" aria-label="Update reactions">{choices.filter(c=>summary.reactions[c.key]).map(({key,label,icon:Icon})=><span key={key} title={label}><Icon size={14} aria-hidden="true"/>{summary.reactions[key]}</span>)}</div>}
  {open&&<section aria-label="Update replies" className="bu-thread">
   {focusReply&& !page?.replies.some(row=>row.id===focusReply.id)&&<div className="bu-mention-focus"><strong>Mentioned reply</strong><ReplyContent row={focusReply} download={downloadAttachment} preview={callbacks.previewAttachment} current={current}/></div>}
   {loading&&!page&&<p role="status">Loading replies…</p>}
   {page&&<ol className="bu-reply-list">{page.replies.map(row=><li key={row.id}><div><span className="bu-reply-avatar" aria-hidden="true">{(authorNames[row.authorId]||(row.authorId===actorId?"You":"Board member")).split(/\s+/).slice(0,2).map(part=>part[0]).join("").toUpperCase()}</span><strong>{authorNames[row.authorId]||(row.authorId===actorId?"You":"Board member")}</strong><time dateTime={row.createdAt}>{dateTime.format(new Date(row.createdAt))}</time></div><ReplyContent row={row} download={downloadAttachment} preview={callbacks.previewAttachment} current={current}/></li>)}</ol>}
   {page&&!page.replies.length&&<p className="bu-view-only">No replies yet.</p>}
   {page?.hasMore&&<button className="bu-secondary" type="button" disabled={loading||busy} onClick={()=>void load(true)}>Load more replies</button>}
   {!page&&!loading&&<button className="bu-secondary" type="button" onClick={()=>void load()}>Load replies</button>}
   {canPost&&<form className="bu-reply-composer" onSubmit={submit} onPaste={event=>{const files=Array.from(event.clipboardData.files);if(!event.defaultPrevented&&!formatMode&&richEnabled&&files.length){event.preventDefault();chooseFiles(files);}}}>
    {formatMode?<div ref={richContainer} className="bu-reply-rich-host"/>:<>

    <label className="bu-sr" htmlFor={"bu-reply-"+id}>Write a reply</label>
    <textarea id={"bu-reply-"+id} placeholder="Write a reply…" value={draft} readOnly={locked} maxLength={BOARD_UPDATE_TEXT_LIMIT*2} onChange={e=>{const value=e.target.value;if(callbacks.mentionDirectory&&/(^|\s)@$/.test(value)&&!draft.endsWith("@")){setDraft(value.slice(0,-1));setMentionTrigger(n=>n+1);}else setDraft(value);}}/>
    </>}
    {richEnabled&&!formatMode&&<div className="bu-reply-tools"><button className="bu-secondary" type="button" disabled={locked} onClick={enableFormatting}><Type size={16}/> Format reply</button><button className="bu-secondary" type="button" aria-expanded={emojiOpen} disabled={locked} onClick={()=>setEmojiOpen(v=>!v)}><SmilePlus size={16}/> Emoji</button>
      {emojiOpen&&<div role="group" aria-label="Reply emojis">{["😀","👍","❤️","🎉","🙏","✅","😊","👀"].map(emoji=><button className="bu-secondary" type="button" disabled={locked} key={emoji} onClick={()=>{setDraft(value=>value+emoji);setEmojiOpen(false);}}>{emoji}</button>)}</div>}</div>}
    {linkApply&&<div className="bu-reply-tools"><input aria-label="Reply link URL" value={linkUrl} onChange={e=>setLinkUrl(e.target.value)} disabled={locked}/><button className="bu-secondary" type="button" disabled={locked} onClick={()=>{if(linkApply(linkUrl)){setLinkApply(null);}else setFeedback("Enter a valid link.");}}>Add link</button><button className="bu-secondary" type="button" onClick={()=>setLinkApply(null)}>Cancel link</button></div>}
    {richEnabled&&<BoardUpdateAttachmentPicker files={selectedFiles} busy={locked} progress={progress} onChoose={chooseFiles} onRemove={id=>{if(inlineImageKeys(richDraft?.document).includes(id)){setFeedback("Remove the inline image in the editor before removing the file.");return;}setSelectedFiles(rows=>rows.filter(row=>row.id!==id));}}/>}
    {richError&&<p role="status">{richError}</p>}
    {callbacks.mentionDirectory&&<BoardMentionPicker people={mentions} onChange={setMentions} find={richEnabled&&callbacks.teamDirectory?callbacks.teamDirectory:callbacks.mentionDirectory} disabled={locked} trigger={mentionTrigger}/>}
    {page?.scheduledRepliesEnabled&&scheduling&&boardId&&itemId&&<BoardScheduleCreate kind="reply" callbacks={scheduling}
      disabled={busy||uncertain||loading||(!validReply&&!scheduleLocked)}
      onLock={setScheduleLocked}
      build={(scheduleId,dueAt)=>{if(!validReply)throw Error("Enter a valid reply or attach a file.");return {id:scheduleId,dueAt,boardId,itemId,kind:"reply",targetUpdateId:id,
       body:formatMode&&richDraft?richDraft.plainText:draft.trim()||"Attached files ("+selectedFiles.length+")",
       richContent:formatMode&&richDraft?{version:1,document:richDraft.document}:null,
       recipients:mentions.filter(person=>person.kind!=="team").map(person=>person.id),
       teamIds:mentions.filter(person=>person.kind==="team").map(person=>person.id),selectedFiles:[...selectedFiles]};}}
      onReceipt={()=>{if(staged.current&&request.current)void callbacks.cleanupAttachments?.(request.current).catch(()=>{});setDraft("");setMentions([]);setSelectedFiles([]);selectedRef.current=[];setRichDraft(null);setFormatMode(false);setRichError("");setProgress(undefined);setLinkApply(null);request.current=null;staged.current=false;setUncertain(false);setFeedback("");}}/>}
    <button className="bu-primary" type="submit" disabled={busy||scheduleLocked||loading||!validReply}><Send size={15} aria-hidden="true"/>{busy?"Posting…":uncertain?"Retry same reply":"Reply"}</button>
   </form>}
  </section>}
  {feedback&&<p className="bu-feedback" role="status">{feedback}</p>}
 </div>;
}
