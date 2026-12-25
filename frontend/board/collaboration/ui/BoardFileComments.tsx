import {useEffect,useRef,useState,type KeyboardEvent,type MouseEvent} from 'react';
import {Check,Eye,EyeOff,MessageCircle,MessageCirclePlus,Pencil,Reply,ThumbsUp,Trash2,X,RefreshCw,Link2,Play,Pause,Clock} from 'lucide-react';
import {BoardFileCommentComposer,type FileCommentDraft,type FileCommentTools} from './BoardFileCommentComposer';
import {BoardUpdateRichContent} from './BoardUpdateRichContent';
import {MentionLabels,type MentionPerson} from './BoardUpdateMentions';
import {BoardUpdateAttachmentList,type SignedUpdateAttachment,type SelectedUpdateFile} from './BoardUpdateAttachments';
import type {BoardUpdateNode} from './board-update-document';
import {BoardPdfViewer,type PdfRenderState} from './BoardPdfViewer';
import type {ItemWorkspaceFile} from './BoardItemFiles';

export type FileComment={id:string;parentId:string|null;authorId:string;authorName:string;body:string;x:number|null;y:number|null;pin:number|null;timestampMs?:number;pageNumber?:number;resolved:boolean;revision:number;createdAt:string;likes:number;liked:boolean;updateId?:string;updatedAt?:string;richContent?:{version:1;document:BoardUpdateNode}|null;mentions?:MentionPerson[];attachments?:SignedUpdateAttachment[]};
export type FileCommentsSnapshot={boardId:string;itemId:string;fileId:string;actorId:string;canComment:boolean;richEnabled?:boolean;videoAnnotations?:boolean;pdfAnnotations?:boolean;comments:FileComment[]};
type Action='post'|'reply'|'edit'|'delete'|'like'|'resolve';
type Command={type:Action;data:Record<string,unknown>;request:string;selected?:SelectedUpdateFile[];rich?:boolean;done?:()=>void};
export type FileCommentsCallbacks={pdfAssetBase?:string;load:(fileId:string)=>Promise<FileCommentsSnapshot>;mutate:(fileId:string,request:string,action:Action,data:Record<string,unknown>,rich?:boolean,selected?:SelectedUpdateFile[])=>Promise<FileCommentsSnapshot>;tools?:FileCommentTools;download?:(file:SignedUpdateAttachment)=>Promise<void>;cleanup?:(request:string)=>Promise<void>;onChanged?:()=>void;link?:(updateId:string)=>string};
const date=new Intl.DateTimeFormat('en-PH',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Manila'});
const imageTypes=new Set(['image/png','image/jpeg','image/gif','image/webp']);
const videoTypes=new Set(['video/mp4','video/webm']);
type Point={x:number;y:number;timestampMs?:number;pageNumber?:number};
const timeLabel=(ms:number)=>{const seconds=Math.floor(ms/1000);return Math.floor(seconds/60).toString().padStart(2,'0')+':'+(seconds%60).toString().padStart(2,'0');};

/** File preview uses the verified byte source from BoardItemFiles. Pins are
 * normalized to the image bounds and never modify the stored attachment. */
export function BoardFileComments({file,url,text,pdfBlob,current,close,callbacks,canEdit,focusId}:{file:ItemWorkspaceFile;url?:string;text?:string;pdfBlob?:Blob;current:()=>boolean;close:()=>void;callbacks:FileCommentsCallbacks;canEdit:boolean;focusId?:string}){
 const [copied,setCopied]=useState('');
 const [pdfPage,setPdfPage]=useState(1),[pdfCount,setPdfCount]=useState(0),[pdfZoom,setPdfZoom]=useState(100),[pdfReady,setPdfReady]=useState<PdfRenderState|null>(null);
 const [duration,setDuration]=useState(0),[videoTime,setVideoTime]=useState(0),[playing,setPlaying]=useState(false);
 const [snapshot,setSnapshot]=useState<FileCommentsSnapshot|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState('');
 const [busy,setBusy]=useState(false),[retry,setRetry]=useState<Command|null>(null),[composerKey,setComposerKey]=useState(0),[anchor,setAnchor]=useState<Point|null>(null);
 const [annotate,setAnnotate]=useState(false),[showPins,setShowPins]=useState(true),[activeThread,setActiveThread]=useState<string|null>(null);
 const [replyTo,setReplyTo]=useState<string|null>(null),[edit,setEdit]=useState<FileComment|null>(null),[remove,setRemove]=useState<FileComment|null>(null);
 const modal=useRef<HTMLElement>(null),closeButton=useRef<HTMLButtonElement>(null),image=useRef<HTMLImageElement>(null),video=useRef<HTMLVideoElement>(null),composer=useRef<HTMLTextAreaElement>(null),alive=useRef(true),inFlight=useRef(false),changed=useRef(false);
 const currentRef=useRef(current);currentRef.current=current;
 const callbacksRef=useRef(callbacks);callbacksRef.current=callbacks;
 const live=()=>alive.current&&currentRef.current();
 const editable=canEdit&&snapshot?.canComment===true&&!loading&&!busy&&!retry;
 const locked=loading||busy||!!retry;const tools=snapshot?.richEnabled?callbacks.tools:undefined;
 const imageFile=imageTypes.has(file.mimeType)&&!!url;
 const videoFile=videoTypes.has(file.mimeType)&&!!url;
 const pdfFile=file.mimeType==='application/pdf';
 const nativePdf=pdfFile&&!!callbacks.pdfAssetBase&&!!pdfBlob&&snapshot?.pdfAnnotations===true;
 const canPageAnnotate=nativePdf&&pdfReady?.page===pdfPage&&pdfReady?.zoom===pdfZoom;
 
 const canTimeAnnotate=videoFile&&snapshot?.videoAnnotations===true&&duration>0;
 const roots=(snapshot?.comments??[]).filter(c=>c.parentId===null).slice().reverse();
 const filesReady=!!snapshot;
 async function load(){setLoading(true);setError('');try{const result=await callbacksRef.current.load(file.id);if(live())setSnapshot(result);}catch{if(live())setError('File comments could not be loaded. Retry.');}finally{if(live())setLoading(false);}}
 useEffect(()=>{alive.current=true;const prior=document.activeElement as HTMLElement|null;closeButton.current?.focus();void load();return()=>{alive.current=false;if(prior?.isConnected)prior.focus();};},[file.id]);
 function seek(ms:number){const player=video.current;if(!player||!duration)return;player.pause();player.currentTime=Math.min(duration,Math.max(0,ms))/1000;setVideoTime(Math.min(duration,Math.max(0,ms)));}
 function focusThread(id:string){setActiveThread(id);const selected=snapshot?.comments.find(c=>c.id===id);if(selected?.timestampMs!==undefined)seek(selected.timestampMs);if(selected?.pageNumber!==undefined)setPdfPage(selected.pageNumber);document.getElementById('bu-file-comment-'+id)?.scrollIntoView({block:'nearest'});}
 useEffect(()=>{if(focusId&&snapshot?.comments.some(c=>c.id===focusId&&c.parentId===null))focusThread(focusId);},[focusId,snapshot,duration,pdfCount]);
 async function copyComment(c:FileComment){if(!c.updateId||!callbacks.link)return;try{await navigator.clipboard.writeText(callbacks.link(c.updateId));setCopied(c.id);}catch{setError('Could not copy the comment link.');}}
 async function execute(command:Command){if(inFlight.current||!live())return;inFlight.current=true;setBusy(true);setError('');try{
  const result=await callbacksRef.current.mutate(file.id,command.request,command.type,command.data,command.rich,command.selected);if(!live())return;setSnapshot(result);setRetry(null);command.done?.();if(command.rich)changed.current=true;
 }catch{if(live()){setRetry(command);setError('The signed change was not confirmed. Retry the same request; your draft is retained.');}}finally{inFlight.current=false;if(live())setBusy(false);}}
 function mutate(type:Action,data:Record<string,unknown>,done?:()=>void,selected?:SelectedUpdateFile[]){if(!editable)return;void execute({type,data,request:crypto.randomUUID(),rich:snapshot?.richEnabled===true,selected,done});}
 function addPoint(event:MouseEvent<HTMLDivElement>){if(!editable||!annotate)return;const media=imageFile?image.current:video.current;if(!media)return;const r=media.getBoundingClientRect();if(!r.width||!r.height)return;
 const x=(event.clientX-r.left)/r.width,y=(event.clientY-r.top)/r.height;if(x<0||x>1||y<0||y>1)return;if(videoFile){video.current?.pause();setAnchor({x,y,timestampMs:Math.round((video.current?.currentTime??0)*1000)});}else setAnchor({x,y});composer.current?.focus();}
 function addPdfPoint(event:MouseEvent<HTMLDivElement>){
  if(!editable||!annotate||!canPageAnnotate)return;
  const rendered=event.currentTarget.querySelector('canvas[data-rendered-page]');if(!rendered)return;
  const r=rendered.getBoundingClientRect();if(!r.width||!r.height)return;
  const x=(event.clientX-r.left)/r.width,y=(event.clientY-r.top)/r.height;
  if(x<0||x>1||y<0||y>1)return;
  setAnchor({x,y,pageNumber:pdfPage});composer.current?.focus();
 }
 function beginAnnotation(){if(!editable||(!imageFile&&!canTimeAnnotate&&!canPageAnnotate))return;setAnnotate(v=>!v);if(!annotate){if(videoFile)video.current?.pause();setAnchor({x:.5,y:.5,...(videoFile?{timestampMs:Math.round((video.current?.currentTime??0)*1000)}:pdfFile?{pageNumber:pdfPage}:{})});setShowPins(true);composer.current?.focus();}else setAnchor(null);}
 function closeSafely(){if(busy)return;if(retry?.selected?.length&&callbacksRef.current.cleanup)void callbacksRef.current.cleanup(retry.request).catch(()=>{});if(changed.current)callbacksRef.current.onChanged?.();close();}
 function handleKey(event:KeyboardEvent<HTMLElement>){if(event.key==='Escape'){event.preventDefault();event.stopPropagation();if(!busy)closeSafely();return;}if(event.key!=='Tab')return;
 const controls=[...(modal.current?.querySelectorAll<HTMLElement>('button:not([disabled]),textarea:not([disabled]),[contenteditable="true"],input:not([disabled]),[tabindex="0"]')??[])].filter(e=>e.getClientRects().length);if(controls.length&&(event.shiftKey?document.activeElement===controls[0]:document.activeElement===controls.at(-1))){event.preventDefault();event.stopPropagation();(event.shiftKey?controls.at(-1):controls[0])?.focus();}}
 function sendComment(draft:FileCommentDraft){const {selected,...data}=draft;mutate('post',{...data,x:anchor?.x??null,y:anchor?.y??null,...(anchor?.timestampMs!==undefined?{timestampMs:anchor.timestampMs}:{}),...(anchor?.pageNumber!==undefined?{pageNumber:anchor.pageNumber}:{})},()=>{setComposerKey(n=>n+1);setAnchor(null);setAnnotate(false);},selected);}
 function sendReply(draft:FileCommentDraft){if(!replyTo)return;const {selected,...data}=draft;mutate('reply',{id:replyTo,...data},()=>setReplyTo(null),selected);}
 function sendEdit(draft:FileCommentDraft){if(!edit)return;const {selected,...data}=draft;mutate('edit',{id:edit.id,revision:edit.revision,...(edit.updatedAt?{updatedAt:edit.updatedAt}:{}),...data},()=>setEdit(null),selected);}
 const actions=(c:FileComment,root:FileComment)=> <div className="bu-file-comment-actions">
  <button className="bu-secondary" type="button" disabled={!editable} aria-pressed={c.liked} onClick={()=>mutate('like',{id:c.id,desired:!c.liked})}><ThumbsUp size={16}/> {c.likes||'Like'}</button>
  <button className="bu-secondary" type="button" disabled={!editable} onClick={()=>{setReplyTo(root.id);}}><Reply size={16}/> Reply</button>
  {c.parentId===null&&<button className="bu-secondary" type="button" disabled={!editable} aria-pressed={c.resolved} onClick={()=>mutate('resolve',{id:c.id,desired:!c.resolved})}><Check size={16}/> {c.resolved?'Resolved':'Resolve'}</button>}
  {c.parentId===null&&c.updateId&&callbacks.link&&<button type="button" className="bu-icon" aria-label="Copy link to comment" onClick={()=>void copyComment(c)}><Link2 size={16}/></button>}{copied===c.id&&<span role="status">Link copied.</span>}
  {c.authorId===snapshot?.actorId&&<><button className="bu-icon" aria-label="Edit comment" type="button" disabled={!editable} onClick={()=>{setEdit(c);}}><Pencil size={16}/></button><button className="bu-icon" aria-label="Delete comment" type="button" disabled={!editable} onClick={()=>setRemove(c)}><Trash2 size={16}/></button></>}
 </div>;
 const content=(c:FileComment,root:FileComment)=><div key={c.id} className="bu-file-comment-content"><header><strong>{c.authorName}</strong><time dateTime={c.createdAt}>{date.format(new Date(c.createdAt))}</time></header>
  {c.pin!==null&&<button className="bu-file-comment-number" type="button" onClick={()=>{setShowPins(true);focusThread(c.id);}} aria-label={'Select annotation '+c.pin}>{c.pin}</button>}
  {c.timestampMs!==undefined&&<button type="button" className="bu-secondary bu-file-time" onClick={()=>{setShowPins(true);focusThread(c.id);}} aria-label={'Seek to '+timeLabel(c.timestampMs)}><Clock size={14}/> {timeLabel(c.timestampMs)}</button>}
  {c.pageNumber!==undefined&&<button type="button" className="bu-secondary bu-file-time" onClick={()=>{setShowPins(true);focusThread(c.id);}} aria-label={'Go to PDF page '+c.pageNumber}>Page {c.pageNumber}</button>}
  {edit?.id===c.id?<BoardFileCommentComposer label="Edit file comment" submitLabel="Update" initialBody={c.body} initialDocument={c.richContent?.document} locked={locked} tools={c.updateId?tools:undefined} allowFiles={false} allowMentions={false} submit={sendEdit} cancel={()=>setEdit(null)}/>:<>{c.richContent?<BoardUpdateRichContent document={c.richContent.document} body={c.body}/>:<p>{c.body}</p>}<MentionLabels people={c.mentions}/>{callbacks.download&&c.attachments?.length?<BoardUpdateAttachmentList files={c.attachments} onDownload={callbacks.download}/>:null}</>}

  {actions(c,root)}</div>;
 return <section ref={modal} className="bu-file-annotation-modal" role="dialog" aria-modal="true" aria-label="File preview" onKeyDown={handleKey}>
  <header className="bu-file-annotation-header"><strong>{file.fileName}</strong><button ref={closeButton} className="bu-icon" type="button" aria-label="Close preview" disabled={busy} onClick={closeSafely}><X size={20}/></button></header>
  <div className="bu-file-annotation-layout"><div className="bu-file-annotation-viewer">
   {text!==undefined?<pre>{text}</pre>:pdfFile?(nativePdf&&pdfBlob&&callbacks.pdfAssetBase?<BoardPdfViewer fileName={file.fileName} blob={pdfBlob} assetsBase={callbacks.pdfAssetBase} url={url} page={pdfPage} zoom={pdfZoom} count={pdfCount} onCount={setPdfCount} onPage={setPdfPage} onZoom={setPdfZoom} onReady={setPdfReady} onPoint={addPdfPoint} annotate={annotate}>
     {canPageAnnotate&&showPins&&roots.filter(c=>c.pin!==null&&c.pageNumber===pdfPage).map(c=><button key={c.id} type="button" aria-label={'Annotation '+c.pin} aria-pressed={activeThread===c.id} className={'bu-file-pin'+(c.resolved?' is-resolved':'')} style={{left:(c.x??0)*100+'%',top:(c.y??0)*100+'%'}} onClick={event=>{event.stopPropagation();focusThread(c.id);}}>{c.pin}</button>)}
     {canPageAnnotate&&showPins&&anchor?.pageNumber===pdfPage&&<span className="bu-file-pin bu-file-pending-pin" style={{left:anchor.x*100+'%',top:anchor.y*100+'%'}} aria-label="Draft annotation point">+</span>}
    </BoardPdfViewer>:<iframe src={url} title={file.fileName} sandbox=""/>):<div className={'bu-file-annotation-image'+(videoFile?' bu-file-annotation-video':'')+(annotate?' bu-file-annotating':'')} onClick={addPoint}>
    {videoFile?<video ref={video} src={url} playsInline preload="metadata" aria-label="Video preview" onLoadedMetadata={event=>{const value=event.currentTarget.duration;if(Number.isFinite(value)&&value>0)setDuration(Math.round(value*1000));}} onTimeUpdate={event=>setVideoTime(Math.round(event.currentTarget.currentTime*1000))} onPlay={()=>setPlaying(true)} onPause={()=>setPlaying(false)} onEnded={()=>setPlaying(false)} onError={()=>setError('This video cannot be played. Download the original file.')}/>:<img ref={image} src={url} alt={file.fileName}/>}
    {showPins&&roots.filter(c=>c.pin!==null&&(!videoFile||c.timestampMs!==undefined&&Math.abs(c.timestampMs-videoTime)<500)).map(c=><button type="button" key={c.id} aria-label={'Annotation '+c.pin} aria-pressed={activeThread===c.id} className={'bu-file-pin'+(c.resolved?' is-resolved':'')} style={{left:(c.x??0)*100+'%',top:(c.y??0)*100+'%'}} onClick={event=>{event.stopPropagation();focusThread(c.id);}}>{c.pin}</button>)}
    {anchor&&showPins&&(!videoFile||Math.abs((anchor.timestampMs??0)-videoTime)<500)&&<span className="bu-file-pin bu-file-pending-pin" style={{left:anchor.x*100+'%',top:anchor.y*100+'%'}} aria-label="Draft annotation point">+</span>}
   </div>}
   {videoFile&&<div className="bu-video-controls" aria-label="Video controls">
    <div><button className="bu-icon" type="button" disabled={!duration} aria-label={playing?'Pause video':'Play video'} onClick={()=>{const player=video.current;if(!player)return;if(playing)player.pause();else void player.play().catch(()=>setError('Video playback unavailable.'));}}>{playing?<Pause size={18}/>:<Play size={18}/>}</button><span>{timeLabel(videoTime)} / {timeLabel(duration)}</span><input aria-label="Seek video" type="range" min={0} max={duration||1} step={1} value={Math.min(videoTime,duration)} disabled={!duration} onChange={event=>seek(Number(event.target.value))}/></div>
    {duration>0&&showPins&&roots.some(c=>c.timestampMs!==undefined)&&<div className="bu-video-markers" aria-label="Video annotation timeline">{roots.filter(c=>c.timestampMs!==undefined).map(c=><button type="button" key={c.id} className="bu-video-marker" style={{left:Math.min(100,(c.timestampMs??0)/duration*100)+'%'}} aria-label={'Annotation '+c.pin+' at '+timeLabel(c.timestampMs??0)} title={timeLabel(c.timestampMs??0)} onClick={()=>focusThread(c.id)}>{c.pin}</button>)}</div>}
   </div>}
   {(imageFile||canTimeAnnotate||canPageAnnotate)&&<div className="bu-file-annotation-toolbar"><button className="bu-secondary" type="button" disabled={!editable} aria-pressed={annotate} onClick={beginAnnotation}><MessageCirclePlus size={18}/> Comment</button><button className="bu-icon" type="button" aria-label={showPins?'Hide annotations':'Show annotations'} aria-pressed={showPins} onClick={()=>setShowPins(v=>!v)}>{showPins?<EyeOff size={18}/>:<Eye size={18}/>}</button></div>}
  </div><aside className="bu-file-comment-sidebar" aria-label="File comments"><header><h3><MessageCircle size={20}/> Comments {roots.length?`(${roots.length})`:''}</h3><button className="bu-icon" type="button" aria-label="Refresh comments" disabled={locked} onClick={()=>void load()}><RefreshCw size={17}/></button></header>
   {loading&&<p role="status">Loading signed comments…</p>}{error&&<p role="alert">{error}</p>}{retry&&<button className="bu-primary" type="button" disabled={busy} onClick={()=>void execute(retry)}>Retry same change</button>}
   {filesReady&&snapshot.canComment&&canEdit&&<BoardFileCommentComposer key={composerKey} focusRef={composer} label={anchor?(videoFile?'Write video annotation':pdfFile?'Write PDF annotation':'Write image annotation'):'Write a file comment'} submitLabel="Update" locked={locked} tools={tools} submit={sendComment}>{anchor?.pageNumber!==undefined&&<span>Page {anchor.pageNumber}</span>}{anchor?.timestampMs!==undefined&&<span>At {timeLabel(anchor.timestampMs)}</span>}{anchor&&<button className="bu-secondary" type="button" disabled={locked} onClick={()=>{setAnchor(null);setAnnotate(false);}}>Remove point</button>}</BoardFileCommentComposer>}

   <div className="bu-file-comment-list">{filesReady&&!roots.length&&<p>No comments yet on this asset.</p>}{roots.map(root=><article key={root.id} id={'bu-file-comment-'+root.id} className={activeThread===root.id?'bu-file-thread is-active':'bu-file-thread'}>{content(root,root)}{(snapshot?.comments??[]).filter(c=>c.parentId===root.id).map(c=>content(c,root))}
    {replyTo===root.id&&<BoardFileCommentComposer label="Write a file reply" submitLabel="Reply" locked={locked} tools={root.updateId?tools:undefined} submit={sendReply} cancel={()=>setReplyTo(null)}/>}

   </article>)}</div>
   {remove&&<div role="alertdialog" aria-label="Delete file comment" className="bu-file-comment-confirm"><p>{remove.parentId?'Delete this reply?':'Delete this entire comment thread?'}</p><button className="bu-secondary" type="button" disabled={locked} onClick={()=>setRemove(null)}>Cancel</button><button className="bu-primary" type="button" disabled={!editable} onClick={()=>mutate('delete',{id:remove.id,revision:remove.revision,...(remove.updatedAt?{updatedAt:remove.updatedAt}:{})},()=>setRemove(null))}>Delete</button></div>}
  </aside></div>
 </section>;
}
