import {useEffect,useRef,useState} from "react";
import {Eye,MessageCircle,SmilePlus,ThumbsUp,Heart,PartyPopper,HandHeart,Lightbulb,Send} from "lucide-react";
import {BoardMentionPicker,MentionLabels,type MentionPerson,type MentionDirectory} from "./BoardUpdateMentions";
export type Reaction="like"|"love"|"celebrate"|"support"|"insightful"|"eyes";
export type SocialSummary={replyCount:number;reactions:Partial<Record<Reaction,number>>;myReaction:Reaction|null;seenCount:number;seenByMe:boolean};
export type UpdateReply={id:string;authorId:string;body:string;createdAt:string;mentions?:MentionPerson[]};
export type ThreadPage={replies:UpdateReply[];hasMore:boolean;social:SocialSummary};
export type SocialCallbacks={
 loadThread:(id:string,after?:UpdateReply)=>Promise<ThreadPage>;
 reply:(id:string,requestId:string,body:string,mentions?:string[])=>Promise<{reply:UpdateReply;social:SocialSummary}>;
 react:(id:string,reaction:Reaction|null)=>Promise<SocialSummary>;
 markSeen:(ids:string[])=>Promise<{id:string;social:SocialSummary}[]>;
 mentionDirectory?:MentionDirectory;
};
const choices=[
 {key:"like",label:"Like",icon:ThumbsUp},{key:"love",label:"Love",icon:Heart},
 {key:"celebrate",label:"Celebrate",icon:PartyPopper},{key:"support",label:"Support",icon:HandHeart},
 {key:"insightful",label:"Insightful",icon:Lightbulb},{key:"eyes",label:"Eyes",icon:Eye}
] as const;
const dateTime=new Intl.DateTimeFormat("en-PH",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Manila"});
export function BoardUpdateSocial({id,summary,callbacks,canPost,authorNames,actorId,current,onSummary,focusReply}:{
 id:string;summary:SocialSummary;callbacks:SocialCallbacks;canPost:boolean;authorNames:Record<string,string>;actorId:string;current:()=>boolean;
 onSummary:(summary:SocialSummary,fields:"reaction"|"reply")=>void;
 focusReply?:UpdateReply|null;
}){
 const [open,setOpen]=useState(!!focusReply),[picker,setPicker]=useState(false),[page,setPage]=useState<ThreadPage|null>(null);
 const [mentions,setMentions]=useState<MentionPerson[]>([]),[mentionTrigger,setMentionTrigger]=useState(0);
 const [draft,setDraft]=useState(""),[feedback,setFeedback]=useState(""),[loading,setLoading]=useState(false),[busy,setBusy]=useState(false),[reacting,setReacting]=useState(false),[uncertain,setUncertain]=useState(false);
 const write=useRef(false),read=useRef(false),reactWrite=useRef(false),request=useRef<string|null>(null),mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 const alive=()=>mounted.current&&current();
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
  if(!canPost||!current()||write.current||read.current||!draft.trim()||Array.from(draft.trim()).length>5000)return;
  write.current=true;setBusy(true);setFeedback("");
  if(!request.current)request.current=crypto.randomUUID();
  try{
   const result=await callbacks.reply(id,request.current,draft,mentions.map(person=>person.id));
   if(!alive())return;
   // A thread may have more pages. Do not skip an unrendered page just to
   // append a new receipt; reload the first page when pagination is active.
   if(page&&!page.hasMore)setPage({...page,replies:[...page.replies.filter(x=>x.id!==result.reply.id),result.reply],social:result.social});
   else setPage(null);
   onSummary(result.social,"reply");setDraft("");setMentions([]);request.current=null;setUncertain(false);setFeedback("Reply posted.");
  }catch{if(alive()){setUncertain(true);setFeedback("Reply not confirmed. Retry the same reply; your draft is retained.");}}
  finally{write.current=false;if(alive())setBusy(false);}
 }
 return <div className="bu-social">
  <div className="bu-social-bar">
   {canPost&&<><button className="bu-secondary bu-social-action" type="button" aria-label={summary.myReaction==="like"?"Remove like":"Like update"} aria-pressed={summary.myReaction==="like"} disabled={reacting} onClick={()=>void changeReaction(summary.myReaction==="like"?null:"like")}><ThumbsUp size={16} aria-hidden="true"/> Like{summary.reactions.like? " "+summary.reactions.like:""}</button>
   <button className="bu-secondary bu-social-action" type="button" aria-label="Choose reaction" aria-expanded={picker} disabled={reacting} onClick={()=>setPicker(v=>!v)}><SmilePlus size={18} aria-hidden="true"/></button></>}
   <button className="bu-secondary bu-social-action" type="button" aria-expanded={open} aria-label={open?"Hide replies":"Show replies"} onClick={()=>{setOpen(!open);if(!open&&!page)void load();}}><MessageCircle size={16} aria-hidden="true"/> Reply{summary.replyCount>0&&<span className="bu-reply-count">{summary.replyCount}</span>}</button>
   <span className="bu-seen" title={summary.seenByMe?"You have seen this update":"Read receipts from signed viewers"}><Eye size={16} aria-hidden="true"/> Seen by {summary.seenCount}</span>
  </div>
  {picker&&canPost&&<div className="bu-reaction-picker" role="group" aria-label="Choose an update reaction">{choices.map(({key,label,icon:Icon})=><button key={key} className="bu-secondary bu-social-action" type="button" aria-pressed={summary.myReaction===key} disabled={reacting} onClick={()=>void changeReaction(summary.myReaction===key?null:key)}><Icon size={18} aria-hidden="true"/>{label}</button>)}</div>}
  {choices.some(c=>summary.reactions[c.key])&&<div className="bu-reaction-summary" aria-label="Update reactions">{choices.filter(c=>summary.reactions[c.key]).map(({key,label,icon:Icon})=><span key={key} title={label}><Icon size={14} aria-hidden="true"/>{summary.reactions[key]}</span>)}</div>}
  {open&&<section aria-label="Update replies" className="bu-thread">
   {focusReply&& !page?.replies.some(row=>row.id===focusReply.id)&&<div className="bu-mention-focus"><strong>Mentioned reply</strong><p>{focusReply.body}</p><MentionLabels people={focusReply.mentions}/></div>}
   {loading&&!page&&<p role="status">Loading replies…</p>}
   {page&&<ol className="bu-reply-list">{page.replies.map(row=><li key={row.id}><div><span className="bu-reply-avatar" aria-hidden="true">{(authorNames[row.authorId]||(row.authorId===actorId?"You":"Board member")).split(/\s+/).slice(0,2).map(part=>part[0]).join("").toUpperCase()}</span><strong>{authorNames[row.authorId]||(row.authorId===actorId?"You":"Board member")}</strong><time dateTime={row.createdAt}>{dateTime.format(new Date(row.createdAt))}</time></div><p>{row.body}</p><MentionLabels people={row.mentions}/></li>)}</ol>}
   {page&&!page.replies.length&&<p className="bu-view-only">No replies yet.</p>}
   {page?.hasMore&&<button className="bu-secondary" type="button" disabled={loading||busy} onClick={()=>void load(true)}>Load more replies</button>}
   {!page&&!loading&&<button className="bu-secondary" type="button" onClick={()=>void load()}>Load replies</button>}
   {canPost&&<form className="bu-reply-composer" onSubmit={submit}>
    <label className="bu-sr" htmlFor={"bu-reply-"+id}>Write a reply</label>
    <textarea id={"bu-reply-"+id} placeholder="Write a reply…" value={draft} readOnly={busy||uncertain} maxLength={10000} onChange={e=>{const value=e.target.value;if(callbacks.mentionDirectory&&/(^|\s)@$/.test(value)&&!draft.endsWith("@")){setDraft(value.slice(0,-1));setMentionTrigger(n=>n+1);}else setDraft(value);}}/>
    {callbacks.mentionDirectory&&<BoardMentionPicker people={mentions} onChange={setMentions} find={callbacks.mentionDirectory} disabled={busy||uncertain} trigger={mentionTrigger}/>}
    <button className="bu-primary" type="submit" disabled={busy||loading||!draft.trim()||Array.from(draft.trim()).length>5000}><Send size={15} aria-hidden="true"/>{busy?"Posting…":uncertain?"Retry same reply":"Reply"}</button>
   </form>}
  </section>}
  {feedback&&<p className="bu-feedback" role="status">{feedback}</p>}
 </div>;
}
