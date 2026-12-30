import {MessageCircle,RefreshCw,Send} from 'lucide-react';
type Comment={id:string;author_name:string;body:string;created_at:string};
export type DiscussionModel={rows:Comment[];hasMore:boolean;draft:string;busy:boolean;posting:boolean;loaded:boolean;error:string;retry:boolean};
export type DiscussionProps={model:DiscussionModel;setDraft:(value:string)=>void;read:(more?:boolean)=>void;post:()=>void};
const dateFormatter=new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'});
export function OrderDiscussion({model,setDraft,read,post}:DiscussionProps){
 const count=Array.from(model.draft).length;
 return <div className="oi-discussion-thread">
  <div className="oi-discussion-toolbar">
   <p>Share updates with colleagues who have access to this PO.</p>
   <button type="button" className="secondary" onClick={()=>read()} disabled={model.busy||model.posting}><RefreshCw size={16} aria-hidden="true"/>Refresh</button>
  </div>
  <form onSubmit={event=>{event.preventDefault();post();}}>
   <label htmlFor="oi-discussion-comment">Add a comment</label>
   <textarea id="oi-discussion-comment" rows={3} placeholder="Share an update…" value={model.draft} onChange={event=>setDraft(event.target.value)} disabled={model.posting}/>
   <div className="oi-discussion-toolbar">
    <small aria-live="polite">{count.toLocaleString()} / 5,000</small>
    <button className="primary" type="submit" disabled={!model.loaded||model.busy||model.posting||!model.draft.trim()||count>5000}><Send size={16} aria-hidden="true"/>{model.posting?'Posting…':model.retry?'Retry comment':'Post comment'}</button>
   </div>
  </form>
  {model.error&&<p role="alert">{model.error}</p>}
  {model.busy&&<p role="status">Loading discussion…</p>}
  {model.loaded&&!model.rows.length&&<p className="oi-discussion-empty"><MessageCircle size={20} aria-hidden="true"/>No comments yet. Start the conversation.</p>}
  <ol className="oi-discussion-history">{model.rows.map(row=><li key={row.id}>
   <div><strong>{row.author_name}</strong><time dateTime={row.created_at}>{dateFormatter.format(new Date(row.created_at))}</time></div>
   <p>{row.body}</p>
  </li>)}</ol>
  {model.hasMore&&<button type="button" className="secondary" onClick={()=>read(true)} disabled={model.busy||model.posting}>Load earlier comments</button>}
 </div>;
}
