import {useCallback,useEffect,useMemo,useRef,useState,type ReactNode} from "react";
import {ChevronDown,ChevronLeft,ChevronRight,Download,Eye,EyeOff,History,Images,Info,LayoutDashboard,LayoutGrid,List,Maximize,MessageCircle,MessageCirclePlus,Minus,Plus,Printer,RotateCw,Search,Trash2,Upload,X,Columns3,StretchHorizontal,File as FileIcon} from "lucide-react";
import {AvatarContext,BoardAvatar,shareAvatars,type AvatarLoader} from "./BoardAvatar";
import {BoardFileStage,EMPTY_STAGE,FileThumb,type DocxLoader,type StageHandle,type StageInfo} from "./BoardFileStage";
import {BoardFileThreads,useFileThreads,type FilePoint,type FileThreadCallbacks} from "./BoardFileThreads";
import type {FileComposerTools} from "./BoardFileComposer";
import type {FileComment} from "./BoardFileComments";
import type {MentionSource} from "./BoardUpdateMentionInput";
import {saveWorkspaceBlob,workspaceArchiveLimit,workspaceFileArchive} from "./board-item-file-archive";

export type FileVersion={id:string;path:string;name:string;size:number;mime:string;uploadedAt:string|null;uploadedBy:string|null;version:number;comments:number};
export type ColumnFile=FileVersion&{columnId:string;columnName:string;description:string;versions:FileVersion[]};
export type FilePerson={id:string;name:string;avatarPath:string|null};
export type ColumnFileSnapshot={canEdit:boolean;files:ColumnFile[];people:FilePerson[]};
type Panel="comments"|"versions"|"gallery"|"info";
export type FileViewerProps={
 boardName:string;itemTitle:string;startId:string;startPanel?:Panel|null;files:ColumnFile[];people:FilePerson[];
 /** null when the database does not offer versions, comments and descriptions yet. */
 load:()=>Promise<ColumnFileSnapshot|null>;read:(file:FileVersion)=>Promise<Blob>;canEdit:(columnId:string)=>boolean;
 addVersion:(file:ColumnFile,picked:File,progress:(text:string)=>void)=>Promise<void>;remove:(file:ColumnFile)=>Promise<void>;describe:(file:ColumnFile,text:string)=>Promise<string>;
 comments:(file:FileVersion)=>FileThreadCallbacks;tools:FileComposerTools;loadDirectory:()=>Promise<MentionSource|null>;loadAvatar:AvatarLoader;
 loadDocx?:DocxLoader;pdfAssetBase?:string;current:()=>boolean;close:()=>void;toast:(message:string,options?:{error?:boolean})=>void;
};
const ZOOMS=[25,50,75,100,125,150,200,300,400];
const day=new Intl.DateTimeFormat("en-US",{month:"short",day:"numeric",year:"numeric",timeZone:"Asia/Manila"});
const when=(value:string|null)=>value?day.format(new Date(value)):"Unknown date";
const size=(bytes:number)=>bytes<1024?bytes+" B":bytes<1048576?Math.round(bytes/1024)+" KB":(bytes/1048576).toFixed(1)+" MB";
export const extensionOf=(name:string)=>/\.([A-Za-z0-9]{1,8})$/.exec(name)?.[1]?.toLowerCase()??"";
const PAINTS:[RegExp,string][]=[[/^(png|jpe?g|gif|webp|bmp|svg|heic|avif)$/,"image"],[/^pdf$/,"pdf"],[/^(docx?|odt|rtf|txt|md)$/,"doc"],[/^(xlsx?|ods|csv|tsv)$/,"sheet"],[/^(pptx?|odp|key)$/,"slides"],[/^(zip|rar|7z|gz|tar)$/,"archive"]];
export function FileChip({name,large}:{name:string;large?:boolean}){const ext=extensionOf(name);return <span className={"fv-chip"+(large?" is-large":"")} data-paint={PAINTS.find(([test])=>test.test(ext))?.[1]??"file"} aria-hidden="true">{(ext||"file").slice(0,4).toUpperCase()}</span>;}

function Menu({label,trigger,children,className=""}:{label:string;trigger:ReactNode;children:(close:()=>void)=>ReactNode;className?:string}){
 const [open,setOpen]=useState(false),holder=useRef<HTMLSpanElement>(null);
 useEffect(()=>{
  if(!open)return;
  const away=(event:Event)=>{if(!holder.current?.contains(event.target as Node))setOpen(false);},keys=(event:KeyboardEvent)=>{if(event.key==="Escape"){event.preventDefault();event.stopPropagation();setOpen(false);holder.current?.querySelector("button")?.focus();}};
  document.addEventListener("pointerdown",away,true);document.addEventListener("keydown",keys,true);
  return()=>{document.removeEventListener("pointerdown",away,true);document.removeEventListener("keydown",keys,true);};
 },[open]);
 return <span className={"fv-menu "+className} ref={holder}><button type="button" aria-label={label} title={label} aria-haspopup="menu" aria-expanded={open} onClick={()=>setOpen(!open)}>{trigger}</button>
  {open&&<div className="fv-menu-list" role="menu" data-aps-dark-skip="">{children(()=>setOpen(false))}</div>}</span>;
}

export function BoardFileViewer(props:FileViewerProps){
 const {current,read,toast}=props;
 const [files,setFiles]=useState(props.files),[people,setPeople]=useState(props.people),[supported,setSupported]=useState<boolean|null>(null),[offline,setOffline]=useState(false),[editable,setEditable]=useState(true);
 const [openId,setOpenId]=useState(props.startId),[versionId,setVersionId]=useState<string|null>(null),[panel,setPanel]=useState<Panel|null>(props.startPanel??null);
 const [info,setInfo]=useState<StageInfo>(EMPTY_STAGE),[zoom,setZoom]=useState(100),[fit,setFit]=useState<"width"|"page">("width"),[rotate,setRotate]=useState(0),[section,setSection]=useState(0);
 const [pointing,setPointing]=useState(false),[pins,setPins]=useState(true),[point,setPoint]=useState<FilePoint|null>(null),[active,setActive]=useState<string|null>(null),[openKey,setOpenKey]=useState(0);
 const [directory,setDirectory]=useState<MentionSource|null>(null),[directoryReady,setDirectoryReady]=useState(false),[working,setWorking]=useState(""),[confirm,setConfirm]=useState(false);
 const stage=useRef<StageHandle>(null),root=useRef<HTMLDivElement>(null),dirty=useRef(false),upload=useRef<HTMLInputElement>(null),alive=useRef(true),blobs=useRef(new Map<string,Promise<Blob>>());
 const index=Math.max(0,files.findIndex(row=>row.id===openId)),file=files[index],shown:FileVersion=file?.versions.find(row=>row.id===versionId)??file;
 const live=()=>alive.current&&current(),mayEdit=!!file&&editable&&props.canEdit(file.columnId);
 const refresh=useCallback(async()=>{
  setOffline(false);
  try{
   const next=await props.load();if(!alive.current||!current())return;
   if(!next){setSupported(false);return;}
   setSupported(true);setEditable(next.canEdit);setPeople(next.people);if(next.files.length)setFiles(next.files);
  }catch{if(alive.current&&current())setOffline(true);}
 },[]);
 useEffect(()=>{alive.current=true;void refresh();
  void props.loadDirectory().then(value=>{if(alive.current)setDirectory(value);}).catch(()=>{}).finally(()=>{if(alive.current)setDirectoryReady(true);});
  return()=>{alive.current=false;blobs.current.clear();};},[]);
 // Bytes are read once while the viewer is open.
 const bytes=useCallback((row:{id:string;path:string;name:string;size:number;mime:string})=>{
  let known=blobs.current.get(row.path);
  if(!known){known=read(row as FileVersion);blobs.current.set(row.path,known);known.catch(()=>blobs.current.delete(row.path));if(blobs.current.size>24)blobs.current.delete(blobs.current.keys().next().value!);}
  return known;
 },[read]);
 const [blob,setBlob]=useState<{path:string;value:Blob|null;failed:boolean}>({path:"",value:null,failed:false});
 useEffect(()=>{
  if(!shown)return;let mine=true;const path=shown.path;
  setZoom(100);setRotate(0);setSection(0);setPointing(false);setPoint(null);setActive(null);setConfirm(false);setOpenKey(0);setBlob({path,value:null,failed:false});dirty.current=false;
  void bytes(shown).then(value=>{if(mine)setBlob({path,value,failed:false});}).catch(()=>{if(mine)setBlob({path,value:null,failed:true});});
  return()=>{mine=false;};
 },[shown?.path]);
 const callbacks=useMemo(()=>shown?props.comments(shown):null,[shown?.path]);
 const threads=useFileThreads(shown?.id??"",supported?callbacks:null,current);
 const count=threads.snapshot?threads.roots.length:shown?.comments??0;
 useEffect(()=>{if(threads.snapshot&&shown)setFiles(rows=>rows.map(row=>row.id===shown.id&&row.comments!==threads.roots.length?{...row,comments:threads.roots.length}:row));},[threads.snapshot]);
 const names=useMemo(()=>new Map([...(directory?.people??[]).map(row=>[row.id,{name:row.label,path:row.avatarPath??null}] as const),...people.map(row=>[row.id,{name:row.name,path:row.avatarPath}] as const)]),[directory,people]);
 const avatars=useMemo(()=>{const value={load:props.loadAvatar,paths:Object.fromEntries([...names].map(([id,row])=>[id,row.path]))};shareAvatars(value);return value;},[names]);
 const who=(id:string|null)=>(id&&names.get(id)?.name)||"Board member";
 const leave=()=>!dirty.current||window.confirm("Your comment is not posted yet. Leave it?");
 function show(id:string,version:string|null=null){if(!live()||!leave())return;setOpenId(id);setVersionId(version);}
 function step(by:number){const next=files[index+by];if(next)show(next.id);}
 function pick(next:Panel){setOpenKey(0);setPanel(panel===next?null:next);}
 function select(comment:FileComment){setActive(comment.id);setPins(true);setPanel("comments");if(comment.pageNumber)stage.current?.goTo(comment.pageNumber);}
 function comment(){
  setPanel("comments");
  if(info.canPoint&&rotate%360===0&&mayEdit){setPins(true);setPointing(!pointing);if(pointing)setPoint(null);}else setOpenKey(n=>n+1);
 }
 async function work(label:string,task:()=>Promise<void>,failure:string){
  if(working||!live())return;setWorking(label);
  try{await task();}catch(error){if(live())toast((error as {friendly?:boolean})?.friendly?(error as Error).message:failure,{error:true});}finally{if(alive.current)setWorking("");}
 }
 const download=(row:FileVersion)=>void work("Downloading "+row.name,async()=>saveWorkspaceBlob(await bytes(row),row.name),"The file could not be downloaded. Try again.");
 const total=files.reduce((sum,row)=>sum+row.size,0);
 const downloadAll=()=>void work("Preparing the zip file",async()=>{
  if(total>workspaceArchiveLimit)throw Object.assign(Error("These files are over 100 MB together. Download them one by one."),{friendly:true});
  const list=[];for(const row of files)list.push({fileName:row.name,blob:await bytes(row)});
  saveWorkspaceBlob(new Blob([new Uint8Array(await workspaceFileArchive(list))],{type:"application/zip"}),(props.itemTitle||"files")+".zip");
 },"The files could not be downloaded. Try again.");
 const print=()=>void work("Preparing to print",()=>stage.current!.print(),"This file could not be printed. Download it and print it from your computer.");
 function newVersion(list:FileList|null){
  const picked=list?.[0];if(!picked||!leave())return;
  void work("Uploading "+picked.name,async()=>{await props.addVersion(file,picked,text=>{if(alive.current)setWorking(text);});if(!live())return;
   const next=await props.load();if(!live()||!next)return;
   const at=next.files[index]&&next.files[index].columnId===file.columnId?next.files[index]:next.files.find(row=>row.versions.some(old=>old.id===file.id));
   setFiles(next.files);setPeople(next.people);if(at)setOpenId(at.id);setVersionId(null);toast("Version "+(at?.version??"")+" uploaded");
  },"The new version could not be saved. Try again.");
 }
 function removeFile(){
  void work("Deleting "+file.name,async()=>{await props.remove(file);if(!live())return;
   const rest=files.filter(row=>row.id!==file.id);toast("File deleted");dirty.current=false;
   if(!rest.length){props.close();return;}
   setFiles(rest);setOpenId(rest[Math.min(index,rest.length-1)].id);setVersionId(null);
  },"The file could not be deleted. Try again.");
 }
 useEffect(()=>{
  const node=root.current;if(!node)return;
  const keys=(event:KeyboardEvent)=>{
   const target=event.target as HTMLElement;
   if(event.key==="Escape"){
    if(confirm||pointing||point){event.preventDefault();event.stopPropagation();setConfirm(false);setPointing(false);setPoint(null);return;}
    if(!leave()){event.preventDefault();event.stopPropagation();}
    return;
   }
   if((event.key==="ArrowLeft"||event.key==="ArrowRight")&&!event.altKey&&!target.closest("input,textarea,select,video,[contenteditable=true],[role=menu],.is-sheet")){event.preventDefault();step(event.key==="ArrowLeft"?-1:1);}
  };
  node.addEventListener("keydown",keys);return()=>node.removeEventListener("keydown",keys);
 });
 if(!file)return null;
 const old=shown.id!==file.id,update=<p className="fv-note">This needs a database update first (cp_board_file_viewer_15). Please ask your administrator to apply it.</p>;
 const retry=<p className="fv-note" role="alert">This could not be loaded. <button type="button" className="fv-text-button" onClick={()=>void refresh()}>Try again</button></p>;
 const chooseZoom=(by:number)=>setZoom(ZOOMS[Math.max(0,Math.min(ZOOMS.length-1,ZOOMS.findIndex(value=>value>=zoom)+by))]);
 const paged=info.pages>0,rail:[Panel,string,typeof Info][]=[["comments","Comments",MessageCircle],["versions","Versions",History],["gallery","Gallery",Images],["info","Info",Info]];
 return <AvatarContext.Provider value={avatars}><div ref={root} className="fv-root" data-aps-dark-skip="">
  <header className="fv-header"><FileChip name={shown.name}/><div><h2 id="board-updates-title">{shown.name}</h2>
   <p aria-label="Location"><LayoutDashboard size={13} aria-hidden="true"/><span>{props.boardName}</span><ChevronRight size={13} aria-hidden="true"/><List size={13} aria-hidden="true"/><span>{props.itemTitle}</span><ChevronRight size={13} aria-hidden="true"/><Columns3 size={13} aria-hidden="true"/><span>{file.columnName} column</span></p></div>
   <button type="button" className="fv-icon" aria-label="Close file" title="Close" onClick={()=>{if(leave())props.close();}}><X size={21} aria-hidden="true"/></button></header>
  <div className={"fv-body"+(panel?" has-panel":"")}>
   <div className="fv-stage">
    {old&&<p className="fv-old" role="status">You are viewing version {shown.version}. <button type="button" className="fv-text-button" onClick={()=>show(file.id)}>Go to the current version</button></p>}
    {info.sections.length>1&&<nav className="fv-sections" aria-label="Pages in this file">{info.sections.map((title,at)=><button type="button" key={at} aria-pressed={at===section} onClick={()=>setSection(at)}>{title}</button>)}</nav>}
    {info.textOnly&&<p className="fv-old">Showing the text only. Download the file to see its layout.</p>}
    <BoardFileStage handle={stage} file={shown} blob={blob.path===shown.path?blob.value:null} failed={blob.path===shown.path&&blob.failed} zoom={zoom} fit={fit} rotate={rotate} section={section} pointing={pointing} showPins={pins} comments={threads.roots} active={active} draft={point} select={select}
     place={value=>{setPoint(value);setPointing(false);setPanel("comments");setOpenKey(n=>n+1);}} onInfo={next=>setInfo(prior=>({...prior,...next}))} pdfAssetBase={props.pdfAssetBase} loadDocx={props.loadDocx}/>
    {files.length>1&&<><button type="button" className="fv-step is-previous" disabled={!index} aria-label="Previous file" title="Previous file" onClick={()=>step(-1)}><ChevronLeft size={26} aria-hidden="true"/></button><button type="button" className="fv-step is-next" disabled={index===files.length-1} aria-label="Next file" title="Next file" onClick={()=>step(1)}><ChevronRight size={26} aria-hidden="true"/></button></>}
    {pointing&&<p className="fv-hint" role="status">Select the place you want to comment on</p>}
    <div className="fv-toolbar" role="toolbar" aria-label="File tools">
     <button type="button" className="has-label" aria-pressed={pointing} disabled={supported===false||rotate%360!==0&&info.canPoint} title="Comment" onClick={comment}><MessageCirclePlus size={17} aria-hidden="true"/><span>Comment</span></button>
     {info.canPoint&&<button type="button" aria-pressed={!pins} disabled={!threads.roots.some(row=>row.pin!==null)} aria-label={pins?"Hide comments on the file":"Show comments on the file"} title={threads.roots.some(row=>row.pin!==null)?(pins?"Hide comments on the file":"Show comments on the file"):"There are no comments to display"} onClick={()=>setPins(!pins)}>{pins?<Eye size={17} aria-hidden="true"/>:<EyeOff size={17} aria-hidden="true"/>}</button>}<i/>
     {info.canZoom&&<><button type="button" aria-label="Zoom out" title="Zoom out" disabled={zoom<=ZOOMS[0]} onClick={()=>chooseZoom(-1)}><Minus size={17} aria-hidden="true"/></button><button type="button" aria-label="Zoom in" title="Zoom in" disabled={zoom>=ZOOMS.at(-1)!} onClick={()=>chooseZoom(1)}><Plus size={17} aria-hidden="true"/></button>
      <Menu label="Zoom" trigger={<><span className="fv-zoom">{zoom}%</span><ChevronDown size={14} aria-hidden="true"/></>}>{close=>ZOOMS.map(value=><button type="button" role="menuitemradio" aria-checked={value===zoom} key={value} onClick={()=>{setZoom(value);close();}}>{value}%</button>)}</Menu></>}
     {paged&&<><button type="button" aria-label="Previous page" title="Previous page" disabled={info.page<=1} onClick={()=>stage.current?.goTo(info.page-1)}><ChevronLeft size={17} aria-hidden="true"/></button><span className="fv-page" aria-live="polite">{info.page} / {info.pages}</span><button type="button" aria-label="Next page" title="Next page" disabled={info.page>=info.pages} onClick={()=>stage.current?.goTo(info.page+1)}><ChevronRight size={17} aria-hidden="true"/></button>
      <button type="button" aria-label={fit==="width"?"Show the whole page":"Fit the width"} title={fit==="width"?"Show the whole page":"Fit the width"} onClick={()=>{setFit(fit==="width"?"page":"width");setZoom(100);}}>{fit==="width"?<FileIcon size={17} aria-hidden="true"/>:<StretchHorizontal size={17} aria-hidden="true"/>}</button></>}
     {info.canRotate&&<button type="button" aria-label="Rotate" title="Rotate" onClick={()=>{setRotate(value=>value+90);setPointing(false);setPoint(null);}}><RotateCw size={17} aria-hidden="true"/></button>}
     <button type="button" aria-label="Full screen" title="Full screen" onClick={()=>{if(document.fullscreenElement)void document.exitFullscreen();else void root.current?.requestFullscreen?.().catch(()=>{});}}><Maximize size={16} aria-hidden="true"/></button><i/>
     <button type="button" aria-label={"Download "+shown.name} title="Download" disabled={!!working} onClick={()=>download(shown)}><Download size={17} aria-hidden="true"/></button>
     <Menu label="More downloads" className="is-caret" trigger={<ChevronDown size={14} aria-hidden="true"/>}>{close=><><button type="button" role="menuitem" onClick={()=>{close();download(shown);}}>Download file</button><button type="button" role="menuitem" onClick={()=>{close();downloadAll();}}>Download all as zip ({files.length} {files.length===1?"file":"files"})</button></>}</Menu>
     <button type="button" aria-label="Print" title="Print" disabled={!!working||["loading","none","video"].includes(info.kind)} onClick={print}><Printer size={17} aria-hidden="true"/></button>
     {mayEdit&&!old&&<button type="button" aria-label="Delete file" title="Delete" disabled={!!working} onClick={()=>setConfirm(true)}><Trash2 size={17} aria-hidden="true"/></button>}
    </div>
    {confirm&&<div className="fv-confirm is-stage" role="alertdialog" aria-label="Delete file"><p>Delete “{file.name}”{file.versions.length?" and its "+file.versions.length+" earlier "+(file.versions.length===1?"version":"versions"):""}? This cannot be undone.</p><button type="button" className="bu-secondary" autoFocus onClick={()=>setConfirm(false)}>Cancel</button><button type="button" className="fv-danger" disabled={!!working} onClick={()=>{setConfirm(false);removeFile();}}>Delete</button></div>}
    {working&&<p className="fv-working" role="status"><span className="fv-spinner" aria-hidden="true"/>{working}…</p>}
   </div>
   {panel&&<aside className="fv-panel" aria-label={rail.find(([key])=>key===panel)![1]}><header><h3>{rail.find(([key])=>key===panel)![1]}{panel==="comments"&&count>0&&<small>{count}</small>}</h3><button type="button" className="fv-icon" aria-label="Close panel" title="Close panel" onClick={()=>{if(panel!=="comments"||leave()){dirty.current=false;setPanel(null);}}}><ChevronRight size={19} aria-hidden="true"/></button></header>
    <div className="fv-panel-body">
     {panel==="comments"&&(supported===false?update:callbacks&&directoryReady&&supported?<BoardFileThreads key={shown.id} threads={threads} tools={props.tools} directory={directory} canEdit={editable} point={point} clearPoint={()=>setPoint(null)} openKey={openKey} active={active} select={select} callbacks={callbacks} avatarOf={id=>names.get(id)?.path} pdfAssetBase={props.pdfAssetBase} toast={(message,error)=>toast(message,{error})} onDirty={value=>{dirty.current=value;}}/>:offline&&!supported?retry:<p className="fv-note" role="status">Loading comments…</p>)}
     {panel==="versions"&&<><div className="fv-panel-bar"><span>Current</span>{mayEdit&&supported&&<button type="button" className="bu-secondary" disabled={!!working} onClick={()=>upload.current?.click()}><Upload size={15} aria-hidden="true"/>Upload version</button>}</div>
      <input ref={upload} type="file" className="bu-sr" tabIndex={-1} aria-label="Choose a new version" onChange={event=>{newVersion(event.target.files);event.target.value="";}}/>
      <VersionCard row={file} column={file.columnName} selected={!old} who={who} read={bytes} pdfAssetBase={props.pdfAssetBase} open={()=>show(file.id)} download={download}/>
      {offline&&!supported?retry:supported===false?update:file.versions.length>0?<><p className="fv-panel-label">Earlier versions</p>{file.versions.map(row=><VersionCard key={row.id} row={row} column={file.columnName} selected={row.id===shown.id} who={who} read={bytes} pdfAssetBase={props.pdfAssetBase} open={()=>show(file.id,row.id)} download={download}/>)}</>:supported&&<p className="fv-note">Upload a version to replace this file and keep the earlier one here.</p>}</>}
     {panel==="gallery"&&<Gallery files={files} openId={file.id} read={bytes} pdfAssetBase={props.pdfAssetBase} open={id=>show(id)} downloadAll={downloadAll} busy={!!working}/>}
     {panel==="info"&&<><Description key={file.id} file={file} may={mayEdit&&supported===true} save={async text=>{const saved=await props.describe(file,text);if(alive.current)setFiles(rows=>rows.map(row=>row.id===file.id?{...row,description:saved}:row));}} toast={toast}/>
      <dl className="fv-info"><dt>File name</dt><dd>{shown.name}</dd><dt>File type</dt><dd><FileChip name={shown.name}/>{extensionOf(shown.name)||shown.mime}</dd><dt>Upload date</dt><dd>{when(shown.uploadedAt)}</dd><dt>Size</dt><dd>{size(shown.size)}</dd><dt>Version</dt><dd>{shown.version}</dd><dt>Uploaded by</dt><dd>{shown.uploadedBy?<span className="fv-person" data-person-id={shown.uploadedBy} tabIndex={0} role="button"><BoardAvatar id={shown.uploadedBy} name={who(shown.uploadedBy)} path={names.get(shown.uploadedBy)?.path} size="small"/>{who(shown.uploadedBy)}</span>:"Unknown"}</dd></dl></>}
    </div></aside>}
   <nav className="fv-rail" aria-label="File panels">{rail.map(([key,label,Icon])=><button type="button" key={key} aria-pressed={panel===key} onClick={()=>{if(panel==="comments"&&!leave())return;if(panel==="comments")dirty.current=false;pick(key);}}><Icon size={21} aria-hidden="true"/><span>{label}</span>{key==="comments"&&count>0&&<b>{count}</b>}</button>)}</nav>
  </div>
 </div></AvatarContext.Provider>;
}

type Reader=(row:{id:string;path:string;name:string;size:number;mime:string})=>Promise<Blob>;
function VersionCard({row,column,selected,who,read,pdfAssetBase,open,download}:{row:FileVersion;column:string;selected:boolean;who:(id:string|null)=>string;read:Reader;pdfAssetBase?:string;open:()=>void;download:(row:FileVersion)=>void}){
 return <div className={"fv-version"+(selected?" is-selected":"")}><button type="button" aria-pressed={selected} aria-label={"Open version "+row.version+", "+row.name} onClick={open}><FileThumb file={row} read={read} pdfAssetBase={pdfAssetBase} chip={<FileChip name={row.name} large/>}/>
  <span className="fv-version-text"><strong>{row.name}</strong><small><Columns3 size={13} aria-hidden="true"/>{column} column</small><small>{row.uploadedBy&&<BoardAvatar id={row.uploadedBy} name={who(row.uploadedBy)} size="small"/>}{when(row.uploadedAt)}</small></span></button>
  <button type="button" className="fv-icon" aria-label={"Download version "+row.version} title="Download" onClick={()=>download(row)}><Download size={16} aria-hidden="true"/></button><span className="fv-badge">V{row.version}</span></div>;
}
function Gallery({files,openId,read,pdfAssetBase,open,downloadAll,busy}:{files:ColumnFile[];openId:string;read:Reader;pdfAssetBase?:string;open:(id:string)=>void;downloadAll:()=>void;busy:boolean}){
 const [query,setQuery]=useState(""),[view,setView]=useState<"grid"|"list">("grid"),shown=files.filter(row=>row.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
 return <><div className="fv-panel-bar"><label className="fv-search"><Search size={15} aria-hidden="true"/><input type="search" aria-label="Search for files" placeholder="Search for files" value={query} onChange={event=>setQuery(event.target.value)}/></label>
   <button type="button" className="fv-icon" aria-label="Grid view" title="Grid view" aria-pressed={view==="grid"} onClick={()=>setView("grid")}><LayoutGrid size={16} aria-hidden="true"/></button><button type="button" className="fv-icon" aria-label="List view" title="List view" aria-pressed={view==="list"} onClick={()=>setView("list")}><List size={16} aria-hidden="true"/></button>
   <button type="button" className="fv-icon" aria-label="Download all as zip" title="Download all as zip" disabled={busy} onClick={downloadAll}><Download size={16} aria-hidden="true"/></button></div>
  <p className="fv-note">Showing {shown.length} out of {files.length} {files.length===1?"file":"files"}</p>
  {shown.length?<ul className={"fv-gallery is-"+view}>{shown.map(row=><li key={row.id}><button type="button" aria-pressed={row.id===openId} aria-label={"Open "+row.name} onClick={()=>open(row.id)}><FileThumb file={row} read={read} pdfAssetBase={pdfAssetBase} chip={<FileChip name={row.name} large/>}/>
   <span className="fv-gallery-text"><strong title={row.name}>{row.name}</strong><small><Columns3 size={13} aria-hidden="true"/>{row.columnName} column</small></span><span className="fv-marks">{row.comments>0&&<span title={row.comments+(row.comments===1?" comment":" comments")}><MessageCircle size={14} aria-hidden="true"/>{row.comments}</span>}<span>V{row.version}</span></span></button></li>)}</ul>:<p className="fv-note">No file matches this search.</p>}</>;
}
function Description({file,may,save,toast}:{file:ColumnFile;may:boolean;save:(text:string)=>Promise<void>;toast:FileViewerProps["toast"]}){
 const [text,setText]=useState(file.description),[busy,setBusy]=useState(false),typed=useRef(false);
 useEffect(()=>{if(!typed.current)setText(file.description);},[file.description]);
 if(!may)return file.description?<p className="fv-description">{file.description}</p>:null;
 async function commit(){
  const next=text.trim();if(busy||next===file.description){typed.current=false;return;}
  setBusy(true);try{await save(next);typed.current=false;toast("Description saved");}catch{toast("The description could not be saved. Try again.",{error:true});}finally{setBusy(false);}
 }
 return <textarea className="fv-description" rows={text.includes("\n")||text.length>38?3:1} maxLength={2000} aria-label="File description" placeholder="Add file description" value={text} readOnly={busy} onChange={event=>{typed.current=true;setText(event.target.value);}} onBlur={()=>void commit()}
  onKeyDown={event=>{if(event.key==="Enter"&&!event.shiftKey){event.preventDefault();event.currentTarget.blur();}else if(event.key==="Escape"){event.stopPropagation();typed.current=false;setText(file.description);}}}/>;
}

/** The small card shown when pointing at a file in a cell. */
export function BoardFileCard({file,read,pdfAssetBase,open,comments,download,remove}:{file:ColumnFile;read:Reader;pdfAssetBase?:string;open:()=>void;comments:()=>void;download:()=>void;remove?:()=>void}){
 return <div className="fv-card" data-aps-dark-skip=""><button type="button" className="fv-card-picture" aria-label={"Open "+file.name} onClick={open}><FileThumb file={file} read={read} pdfAssetBase={pdfAssetBase} chip={<FileChip name={file.name} large/>}/></button>
  <span className="fv-card-marks"><button type="button" aria-label="Comments" title="Comments" onClick={comments}><MessageCirclePlus size={16} aria-hidden="true"/>{file.comments||""}</button><span title={"Version "+file.version}>V{file.version}</span></span>
  <footer><strong title={file.name}>{file.name}</strong><button type="button" className="fv-icon" aria-label={"Download "+file.name} title="Download" onClick={download}><Download size={16} aria-hidden="true"/></button>{remove&&<button type="button" className="fv-icon" aria-label={"Delete "+file.name} title="Delete" onClick={remove}><Trash2 size={16} aria-hidden="true"/></button>}</footer></div>;
}
