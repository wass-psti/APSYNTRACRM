import {useEffect,useRef,useState,type RefObject} from 'react';
import {Type} from 'lucide-react';
import {BoardMentionPicker,type MentionPerson,type MentionDirectory} from './BoardUpdateMentions';
import {BoardUpdateAttachmentPicker,type SelectedUpdateFile} from './BoardUpdateAttachments';
import {BoardUpdateEmojiPicker} from './BoardUpdateEmojiPicker';
import type {BoardUpdateRichEditorProps} from './BoardUpdateRichEditor';
import type {BoardUpdateDocument,BoardUpdateNode} from './board-update-document';

type RichHost={setDisabled(value:boolean):void;dispose():void};
export type FileCommentDraft={body:string;richContent?:{version:1;document:BoardUpdateNode}|null;mentions?:string[];selected?:SelectedUpdateFile[]};
export type FileCommentTools={loadRichEditor:()=>Promise<{mountBoardUpdateRichEditor(container:HTMLElement,props:BoardUpdateRichEditorProps):RichHost}>;prepareRichStyle:()=>void;findMentions: MentionDirectory;selectAttachments:(files:File[])=>SelectedUpdateFile[]};
/** Same bounded lazy editor / private file chooser as Board Updates. A plain
 * composer remains available for previously saved legacy file threads. */
export function BoardFileCommentComposer({label,submitLabel,initialBody='',initialDocument,locked,tools,allowFiles=true,allowMentions=true,submit,cancel,focusRef,children}:{
 label:string;submitLabel:string;initialBody?:string;initialDocument?:BoardUpdateNode;locked:boolean;tools?:FileCommentTools;
 allowFiles?:boolean;allowMentions?:boolean;submit:(draft:FileCommentDraft)=>void;cancel?:()=>void;focusRef?:RefObject<HTMLTextAreaElement|null>;children?:React.ReactNode;
}){
 const [body,setBody]=useState(initialBody),[formatted,setFormatted]=useState(!!initialDocument&&!!tools);
 const [draft,setDraft]=useState<BoardUpdateDocument|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(false);
 const [files,setFiles]=useState<SelectedUpdateFile[]>([]),[people,setPeople]=useState<MentionPerson[]>([]),[mentionTrigger,setMentionTrigger]=useState(0);
 const [applyLink,setApplyLink]=useState<((url:string)=>boolean)|null>(null),[link,setLink]=useState('');
 const container=useRef<HTMLDivElement>(null),host=useRef<RichHost|null>(null),initial=useRef<BoardUpdateNode|undefined>(initialDocument),lockedRef=useRef(locked);lockedRef.current=locked;
 const toolsRef=useRef(tools);toolsRef.current=tools;
 useEffect(()=>{if(!formatted||!toolsRef.current)return;let active=true;setLoading(true);toolsRef.current.prepareRichStyle();
  void toolsRef.current.loadRichEditor().then(module=>{if(!active||!container.current)return;host.current=module.mountBoardUpdateRichEditor(container.current,{initialDocument:initial.current,disabled:lockedRef.current,autoFocus:true,textLimit:5000,replyMode:submitLabel==='Reply',
   onChange:(value,reason)=>{if(active){setDraft(value);setError(reason);if(value)setBody(value.plainText);else if(!reason)setBody('');}},
   onMentionTrigger:allowMentions?()=>setMentionTrigger(n=>n+1):undefined,onRequestLink:apply=>{setLink('');setApplyLink(()=>apply);}});setLoading(false);
  }).catch(()=>{if(active){setLoading(false);setFormatted(false);setError('Formatting could not load. Your text is retained.');}});
  return()=>{active=false;const mountedHost=host.current;host.current=null;queueMicrotask(()=>mountedHost?.dispose());};
 },[formatted,allowMentions,submitLabel]);
 useEffect(()=>host.current?.setDisabled(locked),[locked]);
 const choose=(chosen:File[])=>{if(!tools||locked)return;try{const next=[...files,...tools.selectAttachments(chosen)];if(next.length>20)throw Error('Choose up to 20 files.');setFiles(next);setError('');}catch(e){setError(e instanceof Error?e.message:'Files could not be selected.');}};
 const enable=()=>{initial.current={type:'doc',content:body.split('\n').map(text=>({type:'paragraph',...(text?{content:[{type:'text',text}]}:{})}))};setError('');setFormatted(true);};
 const valid=!loading&&(formatted?!!draft&&!error:(!!body.trim()&&Array.from(body.trim()).length<=5000)||(!body.trim()&&files.length>0));
 return <div className="bu-file-comment-composer">
  {formatted?<div ref={container}/>:<textarea ref={focusRef} aria-label={label} placeholder={label+'…'} value={body} maxLength={5000} disabled={locked} onChange={e=>setBody(e.target.value)}/>}
  {loading&&<p role="status">Loading formatting…</p>}{error&&<p role="alert">{error}</p>}
  {applyLink&&<div><input aria-label="Link URL" value={link} onChange={e=>setLink(e.target.value)} disabled={locked}/><button type="button" disabled={locked} onClick={()=>{if(applyLink(link))setApplyLink(null);else setError('Enter a valid link.');}}>Apply link</button><button type="button" onClick={()=>setApplyLink(null)}>Cancel link</button></div>}
  {tools&&allowMentions&&<BoardMentionPicker people={people} onChange={setPeople} find={tools.findMentions} disabled={locked} trigger={mentionTrigger}/>}
  {tools&&allowFiles&&<BoardUpdateAttachmentPicker files={files} busy={locked} onChoose={choose} onRemove={id=>setFiles(rows=>rows.filter(f=>f.id!==id))} inputLabel="Choose file comment attachments" buttonLabel="Add file"/>}
  <div className="bu-file-comment-compose-actions">
   {tools&&!formatted&&<button type="button" className="bu-secondary" aria-label="Format file comment" disabled={locked} onClick={enable}><Type size={16}/> Format</button>}
   {!formatted&&<BoardUpdateEmojiPicker label={submitLabel==='Reply'?'Reply emojis':'Update emojis'} disabled={locked} choose={emoji=>setBody(v=>v+emoji)}/>}
   <button type="button" className="bu-primary" disabled={locked||!valid} onClick={()=>submit({body:formatted&&draft?draft.plainText:body.trim(),...(tools?{richContent:formatted&&draft?{version:1,document:draft.document}:null,mentions:people.map(p=>p.id),selected:files}:{})})}>{submitLabel}</button>
   {cancel&&<button type="button" className="bu-secondary" disabled={locked} onClick={cancel}>Cancel</button>}{children}
  </div>
 </div>;
}
