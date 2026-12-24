import {useEffect,useRef,useState,type KeyboardEvent,type MouseEvent} from 'react';
import {Check,Eye,EyeOff,MessageCircle,MessageCirclePlus,Pencil,Reply,ThumbsUp,Trash2,X,RefreshCw} from 'lucide-react';
import {BoardUpdateEmojiPicker} from './BoardUpdateEmojiPicker';
import type {ItemWorkspaceFile} from './BoardItemFiles';

export type FileComment={id:string;parentId:string|null;authorId:string;authorName:string;body:string;x:number|null;y:number|null;pin:number|null;resolved:boolean;revision:number;createdAt:string;likes:number;liked:boolean};
export type FileCommentsSnapshot={boardId:string;itemId:string;fileId:string;actorId:string;canComment:boolean;comments:FileComment[]};
type Action='post'|'reply'|'edit'|'delete'|'like'|'resolve';
type Command={type:Action;data:Record<string,unknown>;request:string;done?:()=>void};
export type FileCommentsCallbacks={load:(fileId:string)=>Promise<FileCommentsSnapshot>;mutate:(fileId:string,request:string,action:Action,data:Record<string,unknown>)=>Promise<FileCommentsSnapshot>};
const date=new Intl.DateTimeFormat('en-PH',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Manila'});
const imageTypes=new Set(['image/png','image/jpeg','image/gif','image/webp']);
type Point={x:number;y:number};

/** File preview uses the verified byte source from BoardItemFiles. Pins are
 * normalized to the image bounds and never modify the stored attachment. */
export function BoardFileComments({file,url,text,current,close,callbacks,canEdit}:{file:ItemWorkspaceFile;url?:string;text?:string;current:()=>boolean;close:()=>void;callbacks:FileCommentsCallbacks;canEdit:boolean}){
 const [snapshot,setSnapshot]=useState<FileCommentsSnapshot|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState('');
 const [busy,setBusy]=useState(false),[retry,setRetry]=useState<Command|null>(null),[body,setBody]=useState(''),[anchor,setAnchor]=useState<Point|null>(null);
 const [annotate,setAnnotate]=useState(false),[showPins,setShowPins]=useState(true),[activeThread,setActiveThread]=useState<string|null>(null);
 const [replyTo,setReplyTo]=useState<string|null>(null),[replyBody,setReplyBody]=useState(''),[edit,setEdit]=useState<FileComment|null>(null),[editBody,setEditBody]=useState(''),[remove,setRemove]=useState<FileComment|null>(null);
 const modal=useRef<HTMLElement>(null),closeButton=useRef<HTMLButtonElement>(null),image=useRef<HTMLImageElement>(null),composer=useRef<HTMLTextAreaElement>(null),alive=useRef(true),inFlight=useRef(false);
 const currentRef=useRef(current);currentRef.current=current;
 const callbacksRef=useRef(callbacks);callbacksRef.current=callbacks;
 const live=()=>alive.current&&currentRef.current();
 const editable=canEdit&&snapshot?.canComment===true&&!loading&&!busy&&!retry;
 const locked=loading||busy||!!retry;
 const imageFile=imageTypes.has(file.mimeType)&&!!url;
 const roots=(snapshot?.comments??[]).filter(c=>c.parentId===null).slice().reverse();
 const filesReady=!!snapshot;
 async function load(){setLoading(true);setError('');try{const result=await callbacksRef.current.load(file.id);if(live())setSnapshot(result);}catch{if(live())setError('File comments could not be loaded. Retry.');}finally{if(live())setLoading(false);}}
 useEffect(()=>{alive.current=true;const prior=document.activeElement as HTMLElement|null;closeButton.current?.focus();void load();return()=>{alive.current=false;if(prior?.isConnected)prior.focus();};},[file.id]);
 function focusThread(id:string){setActiveThread(id);document.getElementById('bu-file-comment-'+id)?.scrollIntoView({block:'nearest'});}
 async function execute(command:Command){if(inFlight.current||!live())return;inFlight.current=true;setBusy(true);setError('');try{
  const result=await callbacksRef.current.mutate(file.id,command.request,command.type,command.data);if(!live())return;setSnapshot(result);setRetry(null);command.done?.();
 }catch{if(live()){setRetry(command);setError('The signed change was not confirmed. Retry the same request; your draft is retained.');}}finally{inFlight.current=false;if(live())setBusy(false);}}
 function mutate(type:Action,data:Record<string,unknown>,done?:()=>void){if(!editable)return;void execute({type,data,request:crypto.randomUUID(),done});}
 function addPoint(event:MouseEvent<HTMLDivElement>){if(!editable||!annotate||!image.current)return;const r=image.current.getBoundingClientRect();if(!r.width||!r.height)return;
 const x=(event.clientX-r.left)/r.width,y=(event.clientY-r.top)/r.height;if(x<0||x>1||y<0||y>1)return;setAnchor({x,y});composer.current?.focus();}
 function beginAnnotation(){if(!editable||!imageFile)return;setAnnotate(v=>!v);if(!annotate){setAnchor({x:.5,y:.5});setShowPins(true);composer.current?.focus();}else setAnchor(null);}
 function handleKey(event:KeyboardEvent<HTMLElement>){if(event.key==='Escape'){event.preventDefault();event.stopPropagation();if(!busy)close();return;}if(event.key!=='Tab')return;
 const controls=[...(modal.current?.querySelectorAll<HTMLElement>('button:not([disabled]),textarea:not([disabled]),[tabindex="0"]')??[])].filter(e=>e.getClientRects().length);if(controls.length&&(event.shiftKey?document.activeElement===controls[0]:document.activeElement===controls.at(-1))){event.preventDefault();event.stopPropagation();(event.shiftKey?controls.at(-1):controls[0])?.focus();}}
 function sendComment(){if(!body.trim())return;mutate('post',{body:body.trim(),x:anchor?.x??null,y:anchor?.y??null},()=>{setBody('');setAnchor(null);});}
 function sendReply(){if(replyTo&&replyBody.trim())mutate('reply',{id:replyTo,body:replyBody.trim()},()=>{setReplyTo(null);setReplyBody('');});}
 function sendEdit(){if(edit&&editBody.trim())mutate('edit',{id:edit.id,revision:edit.revision,body:editBody.trim()},()=>{setEdit(null);setEditBody('');});}
 const actions=(c:FileComment,root:FileComment)=> <div className="bu-file-comment-actions">
  <button className="bu-secondary" type="button" disabled={!editable} aria-pressed={c.liked} onClick={()=>mutate('like',{id:c.id,desired:!c.liked})}><ThumbsUp size={16}/> {c.likes||'Like'}</button>
  <button className="bu-secondary" type="button" disabled={!editable} onClick={()=>{setReplyTo(root.id);setReplyBody('');}}><Reply size={16}/> Reply</button>
  {c.parentId===null&&<button className="bu-secondary" type="button" disabled={!editable} aria-pressed={c.resolved} onClick={()=>mutate('resolve',{id:c.id,desired:!c.resolved})}><Check size={16}/> {c.resolved?'Resolved':'Resolve'}</button>}
  {c.authorId===snapshot?.actorId&&<><button className="bu-icon" aria-label="Edit comment" type="button" disabled={!editable} onClick={()=>{setEdit(c);setEditBody(c.body);}}><Pencil size={16}/></button><button className="bu-icon" aria-label="Delete comment" type="button" disabled={!editable} onClick={()=>setRemove(c)}><Trash2 size={16}/></button></>}
 </div>;
 const content=(c:FileComment,root:FileComment)=><div key={c.id} className="bu-file-comment-content"><header><strong>{c.authorName}</strong><time dateTime={c.createdAt}>{date.format(new Date(c.createdAt))}</time></header>
  {c.pin!==null&&<button className="bu-file-comment-number" type="button" onClick={()=>{setShowPins(true);focusThread(c.id);}} aria-label={'Select annotation '+c.pin}>{c.pin}</button>}
  {edit?.id===c.id?<div className="bu-file-comment-composer"><textarea aria-label="Edit file comment" value={editBody} maxLength={5000} disabled={locked} onChange={e=>setEditBody(e.target.value)}/><div><button className="bu-primary" disabled={!editable||!editBody.trim()} type="button" onClick={sendEdit}>Update</button><button className="bu-secondary" type="button" disabled={locked} onClick={()=>{setEdit(null);setEditBody('');}}>Cancel</button></div></div>:<p>{c.body}</p>}
  {actions(c,root)}</div>;
 return <section ref={modal} className="bu-file-annotation-modal" role="dialog" aria-modal="true" aria-label="File preview" onKeyDown={handleKey}>
  <header className="bu-file-annotation-header"><strong>{file.fileName}</strong><button ref={closeButton} className="bu-icon" type="button" aria-label="Close preview" disabled={busy} onClick={close}><X size={20}/></button></header>
  <div className="bu-file-annotation-layout"><div className="bu-file-annotation-viewer">
   {text!==undefined?<pre>{text}</pre>:file.mimeType==='application/pdf'?<iframe src={url} title={file.fileName} sandbox=""/>:<div className={'bu-file-annotation-image'+(annotate?' bu-file-annotating':'')} onClick={addPoint}>
    <img ref={image} src={url} alt={file.fileName}/>{showPins&&roots.filter(c=>c.pin!==null).map(c=><button type="button" key={c.id} aria-label={'Annotation '+c.pin} aria-pressed={activeThread===c.id} className={'bu-file-pin'+(c.resolved?' is-resolved':'')} style={{left:(c.x??0)*100+'%',top:(c.y??0)*100+'%'}} onClick={event=>{event.stopPropagation();focusThread(c.id);}}>{c.pin}</button>)}
    {anchor&&showPins&&<span className="bu-file-pin bu-file-pending-pin" style={{left:anchor.x*100+'%',top:anchor.y*100+'%'}} aria-label="Draft annotation point">+</span>}
   </div>}
   {imageFile&&<div className="bu-file-annotation-toolbar"><button className="bu-secondary" type="button" disabled={!editable} aria-pressed={annotate} onClick={beginAnnotation}><MessageCirclePlus size={18}/> Comment</button><button className="bu-icon" type="button" aria-label={showPins?'Hide annotations':'Show annotations'} aria-pressed={showPins} onClick={()=>setShowPins(v=>!v)}>{showPins?<EyeOff size={18}/>:<Eye size={18}/>}</button></div>}
  </div><aside className="bu-file-comment-sidebar" aria-label="File comments"><header><h3><MessageCircle size={20}/> Comments {roots.length?`(${roots.length})`:''}</h3><button className="bu-icon" type="button" aria-label="Refresh comments" disabled={locked} onClick={()=>void load()}><RefreshCw size={17}/></button></header>
   {loading&&<p role="status">Loading signed comments…</p>}{error&&<p role="alert">{error}</p>}{retry&&<button className="bu-primary" type="button" disabled={busy} onClick={()=>void execute(retry)}>Retry same change</button>}
   {filesReady&&snapshot.canComment&&canEdit&&<div className="bu-file-comment-composer"><textarea ref={composer} value={body} maxLength={5000} aria-label={anchor?'Write image annotation':'Write a file comment'} placeholder={anchor?'Write an annotation…':'Write a comment…'} disabled={locked} onChange={e=>setBody(e.target.value)}/><div><BoardUpdateEmojiPicker label="Update emojis" disabled={locked} choose={emoji=>setBody(b=>b+emoji)}/><button className="bu-primary" type="button" disabled={!editable||!body.trim()} onClick={sendComment}>Update</button>{anchor&&<button className="bu-secondary" type="button" disabled={locked} onClick={()=>{setAnchor(null);setAnnotate(false);}}>Remove point</button>}</div></div>}
   <div className="bu-file-comment-list">{filesReady&&!roots.length&&<p>No comments yet on this asset.</p>}{roots.map(root=><article key={root.id} id={'bu-file-comment-'+root.id} className={activeThread===root.id?'bu-file-thread is-active':'bu-file-thread'}>{content(root,root)}{(snapshot?.comments??[]).filter(c=>c.parentId===root.id).map(c=>content(c,root))}
    {replyTo===root.id&&<div className="bu-file-comment-composer"><textarea aria-label="Write a file reply" value={replyBody} maxLength={5000} disabled={locked} onChange={e=>setReplyBody(e.target.value)}/><div><BoardUpdateEmojiPicker label="Reply emojis" disabled={locked} choose={emoji=>setReplyBody(b=>b+emoji)}/><button className="bu-primary" type="button" disabled={!editable||!replyBody.trim()} onClick={sendReply}>Reply</button><button className="bu-secondary" type="button" disabled={locked} onClick={()=>{setReplyTo(null);setReplyBody('');}}>Cancel</button></div></div>}
   </article>)}</div>
   {remove&&<div role="alertdialog" aria-label="Delete file comment" className="bu-file-comment-confirm"><p>{remove.parentId?'Delete this reply?':'Delete this entire comment thread?'}</p><button className="bu-secondary" type="button" disabled={locked} onClick={()=>setRemove(null)}>Cancel</button><button className="bu-primary" type="button" disabled={!editable} onClick={()=>mutate('delete',{id:remove.id,revision:remove.revision},()=>setRemove(null))}>Delete</button></div>}
  </aside></div>
 </section>;
}
