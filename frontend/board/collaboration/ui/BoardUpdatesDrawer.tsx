import {BOARD_UPDATE_TEXT_LIMIT} from "../board-update-limits.js";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Activity, Archive, ArrowLeft, ArrowRightLeft, AtSign, CalendarClock, ChevronDown, ChevronUp, FileSpreadsheet, Files, Info, LayoutPanelLeft, Link2, MessageCircle, MoreHorizontal, Trash2, UserPlus, Users, X } from "lucide-react";
import {AvatarContext,BoardAvatar,shareAvatars,type AvatarLoader} from "./BoardAvatar";
import {BoardReminderMenu,Foldable,ItemMembersDialog,UpdateTime,useDismiss,type ToastHost} from "./BoardUpdateChrome";
import type {EditedMark} from "./BoardUpdateHover";
import {BoardAttachmentPreviews} from "./BoardAttachmentPreview";
import type {MentionSource} from "./BoardUpdateMentionInput";
import {mentionRecipients} from "../board-update-mentions.js";

import {BoardUpdateRichContent} from "./BoardUpdateRichContent";
import {inlineMediaDraft,InlineImageControls,resolveSignedImage,type InlineImageAttrs} from "./BoardInlineImageDisplay";
import {inlineImageKeys,mentionTargets} from "./board-update-document";
import {normalizeBoardUpdateDocument,type BoardUpdateDocument,type BoardUpdateNode} from "./board-update-document";
import type {BoardUpdateRichEditorProps} from "./BoardUpdateRichEditor";
import {BoardUpdateAttachmentPicker,BoardSelectedFileLinks,BoardUpdateAttachmentList,type SelectedUpdateFile,type SignedUpdateAttachment} from "./BoardUpdateAttachments";
import {BoardUpdateEmojiPicker} from "./BoardUpdateEmojiPicker";
import {BoardUpdateSocial,type SocialSummary,type SocialCallbacks,type UpdateReply} from "./BoardUpdateSocial";
import {BoardUpdateManagement,type ManagementCallbacks,type ManagementState,type ManagementReceipt,type ManagementAction} from "./BoardUpdateManagement";
import {BoardItemWorkspaceTabs,type ItemWorkspaceFile,type ItemWorkspaceSnapshot} from "./BoardItemWorkspaceTabs";
import type {ActivityBoard} from "./board-item-activity-log";
import type {FileCommentsCallbacks} from "./BoardFileComments";
import type {WorkspaceUpload} from "./BoardItemFiles";
import type {WorkspaceFileBytes} from "./board-item-file-archive";
import {BoardScheduleCreate,BoardScheduleList,type ScheduleCallbacks} from "./BoardUpdateSchedule";
import {BoardMentionPicker,MentionLabels,type MentionPerson,type MentionDirectory} from "./BoardUpdateMentions";
type RichHost = {setDisabled(disabled: boolean): void; dispose(): void; openMentions?(): void; insertText?(text: string): void};
export type UpdateEntry = { id: string; body: string; createdAt: string; authorId: string; updatedAt?: string; edited?: EditedMark|null; richContent?: {version: 1; document: BoardUpdateNode} | null; attachments?: SignedUpdateAttachment[]; social?:SocialSummary;mentions?:MentionPerson[];focusReply?:UpdateReply|null; management?:ManagementState;fileAnnotation?:{fileId:string;commentId:string;fileName:string} };
export type UpdateSnapshot = {
  status: "VERIFIED_READ" | "LOCKED";
  updates: UpdateEntry[];
  canPost: boolean;
  hasMore?: boolean;
  totalCount?: string;
  paged?: boolean;
  richEnabled?: boolean;
  attachmentsEnabled?: boolean;
  socialEnabled?: boolean;
  mentionsEnabled?: boolean;
  managementEnabled?: boolean;
  pinnedUpdate?: UpdateEntry|null;
  itemSubscription?: boolean;
};

/** Row actions offered from the item menu. The host confirms and performs them. */
export type ItemActions = {
  noun?: string;
  exportUpdates?: () => Promise<void>;
  moveTo?: (anchor: HTMLElement) => void;
  copyLink?: () => Promise<void>;
  archive?: () => void;
  remove?: () => void;
  /** The rows above and below, in the order the board shows them. */
  previous?: ((view: StepView) => void) | null;
  next?: ((view: StepView) => void) | null;
};
/** What stays the same while going through rows: panel or modal, and its width. */
export type StepView = {expanded: boolean; width: number | null};
export type BoardUpdatesProps = {
  loadDirectory?: () => Promise<(MentionSource & {canEdit: boolean}) | null>;
  setItemMember?: (userId: string, member: boolean) => Promise<string[]>;
  loadAvatar?: AvatarLoader;
  toast?: ToastHost;
  item?: ItemActions;
  startExpanded?: boolean;
  startWidth?: number | null;
  /** The arrow that opened this row keeps the focus, so it can be pressed again. */
  startFocus?: "previous" | "next" | null;
  /** Text typed for this item earlier and not posted yet. */
  initialDraft?: BoardUpdateNode | null;
  keepDraft?: (document: BoardUpdateNode | null) => void;
  onChecklist?: () => void;
  /** Board Discussion: the same panel for a whole board, without item tabs, files or members. */
  discussion?: boolean;
  title: string;
  details: { label: string; value: string }[];
  notes: string;
  authorNames: Record<string, string>;
  actorId: string;
  social?:SocialCallbacks;
  mentionDirectory?:MentionDirectory;
  loadMentionTarget?:()=>Promise<UpdateEntry>;
  postMention?:(body:string,draft:BoardUpdateDocument|null,requestId:string,ids:string[])=>Promise<UpdateEntry>;
  management?: ManagementCallbacks;
  scheduling?:ScheduleCallbacks;
  subscribeItem?:(desired:boolean)=>Promise<boolean>;
  boardId?:string;
  itemId?:string;
  openUpdate?:(boardId:string,itemId:string,id:string)=>void;
  activityBoard?:ActivityBoard;
  loadWorkspace?: ()=>Promise<ItemWorkspaceSnapshot>;
  readWorkspaceFiles?: (files:ItemWorkspaceFile[])=>Promise<WorkspaceFileBytes[]>;
  uploadWorkspaceFiles?: WorkspaceUpload;
  fileComments?: FileCommentsCallbacks;
  load: (savedOnly?:boolean) => Promise<UpdateSnapshot>;
  loadMore: (before: UpdateEntry,savedOnly?:boolean) => Promise<UpdateSnapshot>;
  post: (body: string) => Promise<UpdateEntry>;
  postRich: (draft: BoardUpdateDocument) => Promise<UpdateEntry>;
  toggleChecklist: (entry: UpdateEntry, path: number[], checked: boolean) => Promise<UpdateEntry>;
  prepareRichStyle: () => void;
  prepareAttachmentStyle: () => void;
  selectAttachments: (files: File[]) => SelectedUpdateFile[];
  postFiles: (body:string,draft:BoardUpdateDocument|null,requestId:string,files:SelectedUpdateFile[],progress:(done:number,total:number)=>void,mentions?:string[])=>Promise<UpdateEntry>;
  cleanupAttachments: (requestId:string,ids?:string[]|null)=>Promise<void>;
  downloadAttachment: (file:SignedUpdateAttachment)=>Promise<void>;
  loadRichEditor: () => Promise<{mountBoardUpdateRichEditor(container: HTMLElement, options: BoardUpdateRichEditorProps): RichHost}>;
  current: () => boolean;
  canEdit: () => boolean;
  onCount: (count: string, latestCreatedAt?: string | null) => void;
  close: () => void;
  expand: (expanded: boolean) => void;
  resize: (width:number)=>void;
};

function countLabel(snapshot: UpdateSnapshot) {
  return snapshot.totalCount ?? (snapshot.paged ? "…" : String(snapshot.updates.length) + (snapshot.hasMore ? "+" : ""));
}

export function BoardUpdatesDrawer(props: BoardUpdatesProps) {
  const [snapshot, setSnapshot] = useState<UpdateSnapshot | null>(null);
  const [directory,setDirectory]=useState<(MentionSource&{canEdit:boolean})|null>(null),[directoryReady,setDirectoryReady]=useState(!props.loadDirectory);
  const [itemMenu,setItemMenu]=useState(false),[membersOpen,setMembersOpen]=useState(false);
  const itemMenuHolder=useDismiss(itemMenu,()=>setItemMenu(false)),tabMenuButton=useRef<HTMLButtonElement>(null);
  const notify=useCallback((message:string,error=false)=>{if(props.toast)props.toast(message,{error});else setFeedback(message);},[props]);
  useEffect(()=>{
    if(!props.loadDirectory)return;
    let alive=true;
    void props.loadDirectory().then(value=>{if(alive&&props.current()&&value)setDirectory({...value,itemNoun:props.item?.noun||"item"});}).catch(()=>{/* The earlier people search stays available. */}).finally(()=>{if(alive&&props.current())setDirectoryReady(true);});
    return()=>{alive=false;};
  },[props]);
  const people=useMemo(()=>{
    const names={...props.authorNames},paths:Record<string,string|null>={};
    for(const person of directory?.people??[]){names[person.id]=person.label;paths[person.id]=person.avatarPath??null;}
    const avatars={load:props.loadAvatar,paths};shareAvatars(avatars);
    return {names,avatars};
  },[directory,props]);
  const members=directory?directory.people.filter(person=>directory.itemMembers.includes(person.id)):[];
  async function changeMember(userId:string,member:boolean){
    if(!props.setItemMember)return;
    const itemMembers=await props.setItemMember(userId,member);
    if(!props.current())return;
    setDirectory(prior=>prior?{...prior,itemMembers}:prior);
    if(userId===props.actorId)setSnapshot(prior=>prior?{...prior,itemSubscription:member}:prior);
  }
  const subscriptionWrite=useRef(false);
  async function changeSubscription(desired:boolean){
    if(subscriptionWrite.current||!props.current()||!props.subscribeItem)return;
    subscriptionWrite.current=true;
    try{const confirmed=await props.subscribeItem(desired);if(props.current()){setSnapshot(prior=>prior?{...prior,itemSubscription:confirmed}:prior);notify(confirmed?"You will be notified about every update":"You will be notified only when mentioned");}}
    catch{if(props.current())notify("Notifications could not be changed. Try again.",true);}
    finally{subscriptionWrite.current=false;}
  }
  const [readError, setReadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [kept]=useState<BoardUpdateDocument|null>(()=>{try{return props.initialDraft?normalizeBoardUpdateDocument(props.initialDraft):null;}catch{return null;}});
  const [draft, setDraft] = useState(kept?.plainText??"");
  const [mentions,setMentions]=useState<MentionPerson[]>([]),[mentionTrigger,setMentionTrigger]=useState(0);
  const [focusEntry,setFocusEntry]=useState<UpdateEntry|null>(null);
  const [focusError,setFocusError]=useState(false);
  // An update link opens that update alone until "See all updates" is chosen.
  const [solo,setSolo]=useState(!!props.loadMentionTarget);
  const [savedOnly,setSavedOnly]=useState(false);
  const [historyMenu,setHistoryMenu]=useState(false);
  const [managementAvailable,setManagementAvailable]=useState(false);
  const [managementBusy,setManagementBusy]=useState(false);
  const savedFilterRef=useRef(savedOnly);savedFilterRef.current=savedOnly;
  const managementInFlight=useRef(false);
  const [formatMode, setFormatMode] = useState(!!kept);
  const [richDraft, setRichDraft] = useState<BoardUpdateDocument | null>(kept);
  const richDraftRef=useRef(richDraft);richDraftRef.current=richDraft;
  const [selectedFiles,setSelectedFiles]=useState<SelectedUpdateFile[]>([]);
  const selectedRef=useRef(selectedFiles);selectedRef.current=selectedFiles;
  const [attachmentError,setAttachmentError]=useState("");
  const [attachmentCleanupBusy,setAttachmentCleanupBusy]=useState(false);
  const [uploadProgress,setUploadProgress]=useState<{done:number;total:number}|undefined>(undefined);
  const requestId=useRef<string|null>(null);
  const stagedMayExist=useRef(false);
  const safeToClean=useRef(false);
  const [richError, setRichError] = useState("");
  const [richLoading, setRichLoading] = useState(false);
  const [checkBusy, setCheckBusy] = useState<string | null>(null);
  const [checkFeedback, setCheckFeedback] = useState<{id:string;message:string}|null>(null);
  const [checkUncertain,setCheckUncertain]=useState<Set<string>>(()=>new Set());
  const [linkApply, setLinkApply] = useState<((href: string) => boolean) | null>(null);
  const [linkUrl, setLinkUrl] = useState("");
  const richContainer = useRef<HTMLDivElement>(null);
  const plainEditor=useRef<HTMLTextAreaElement>(null);
  const richHost = useRef<RichHost | null>(null);
  const composer=useRef<HTMLFormElement>(null);
  const directoryRef=useRef(directory);directoryRef.current=directory;
  const initialRichDocument = useRef<BoardUpdateNode | undefined>(kept?.document);
  const openMentionsNext=useRef(false);
  const checkInFlight = useRef(false);
  const composerLocked = useRef(false);
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [historyBusy, setHistoryBusy] = useState(false);
  const [historyError, setHistoryError] = useState(false);
  const [tab, setTab] = useState<"updates" | "details" | "files" | "activity" | "scheduled">("updates");
  const [workspaceTab,setWorkspaceTab]=useState<"files"|"activity"|null>(null);
  const [fileTarget,setFileTarget]=useState<{fileId:string;commentId:string;serial:number}|undefined>();
  const openAnnotatedFile=useCallback((target:NonNullable<UpdateEntry['fileAnnotation']>)=>{setFileTarget(previous=>({...target,serial:(previous?.serial??0)+1}));setWorkspaceTab('files');setTab('files');},[]);
  const [scheduleLocked,setScheduleLocked]=useState(false),[scheduleRevision,setScheduleRevision]=useState(0);
  const [expanded, setExpanded] = useState(!!props.startExpanded);
  useEffect(()=>{if(props.startExpanded)props.expand(true);},[]);
  const [drawerWidth,setDrawerWidth]=useState<number|null>(props.startWidth??null);
  const drag=useRef<{x:number;width:number}|null>(null);
  const resize=(width:number)=>{
    const upper=Math.max(420,Math.floor(Math.min(window.innerWidth-48,1100)/20)*20);
    const next=Math.max(420,Math.min(upper,Math.round(width/20)*20));
    setDrawerWidth(next);props.resize(next);
  };
  // "Next task": the board's own word for a row, without its capital ("PO" stays "PO").
  const rowWord=(props.item?.noun||"item").replace(/\b\p{Lu}(?=\p{Ll}+\b)/gu,letter=>letter.toLowerCase());
  function step(direction:"previous"|"next"){
    const go=props.item?.[direction];
    if(!go||busy||!props.current())return;
    const files=selectedRef.current.length>0;
    if(files&&!window.confirm("The files you added are not posted yet. Leave them and open the other "+rowWord+"?"))return;
    props.keepDraft?.(files?null:richDraftRef.current?.document??null);
    go({expanded,width:drawerWidth});
  }
  const inFlight = useRef(false);
  const historyInFlight = useRef(false);
  const closeButton = useRef<HTMLButtonElement>(null);
  const scrollRef=useRef<HTMLDivElement>(null);
  const seenAttempted=useRef(new Set<string>());
  const draftLength = Array.from(draft).length;
  const verified = snapshot?.status === "VERIFIED_READ";
  const canPost = verified && snapshot.canPost && props.canEdit();
  composerLocked.current = busy || uncertain || scheduleLocked || !canPost;
  const validDraft = formatMode ? !!richDraft && !richError && !richLoading : !!draft.trim() && draftLength <= BOARD_UPDATE_TEXT_LIMIT;
  const validAttachmentOnly=selectedFiles.length>0&&(formatMode?!richDraft&&!richError&&!richLoading:!draft.trim());
  const canSubmit=validDraft||validAttachmentOnly;
  const pinnedEntry=snapshot?.pinnedUpdate;
  const soloEntry=solo&&!savedOnly&&!focusError?focusEntry:null;
  const visibleEntries=useMemo(()=>snapshot?soloEntry?[{...(snapshot.updates.find(row=>row.id===soloEntry.id)||soloEntry),focusReply:soloEntry.focusReply}]:[
    ...(!savedOnly&&focusEntry?[{...(snapshot.updates.find(row=>row.id===focusEntry.id)||focusEntry),focusReply:focusEntry.focusReply}]:[]),
    ...(!savedOnly&&pinnedEntry&&pinnedEntry.id!==focusEntry?.id?[snapshot.updates.find(row=>row.id===pinnedEntry.id)||pinnedEntry]:[]),
    ...snapshot.updates.filter(row=>savedOnly||(row.id!==focusEntry?.id&&row.id!==pinnedEntry?.id))
  ]:[],[snapshot,savedOnly,focusEntry,pinnedEntry,soloEntry]);
  const recipientsOf=(document?:BoardUpdateNode|null)=>[...new Set([...(directory?mentionRecipients(mentionTargets(document),directory):[]),...mentions.map(person=>person.id)])];
  const manage=useCallback(async(entry:UpdateEntry,action:ManagementAction,options?:Parameters<ManagementCallbacks["manage"]>[2])=>{
    if(!props.management||managementInFlight.current||historyInFlight.current||inFlight.current||checkInFlight.current||!props.current())throw Error("Another update action is in progress.");
    managementInFlight.current=true;setManagementBusy(true);
    try{return await props.management.manage(entry,action,options);}
    finally{managementInFlight.current=false;if(props.current())setManagementBusy(false);}
  },[props]);
  const applyManagement=useCallback((result:ManagementReceipt,action:ManagementAction)=>{
    const deleted="deleted" in result;
    const patch=(row:UpdateEntry)=>row.id===result.id&&!deleted?{...row,...result,focusReply:row.focusReply}:
      action==="pin"&&!deleted&&result.management?.pinned&&row.management?{...row,management:{...row.management,pinned:false}}:row;
    setSnapshot(current=>{
      if(!current)return current;
      const updates=current.updates.filter(row=>!(row.id===result.id&&(deleted||savedOnly&&!deleted&&result.management?.bookmarked===false))).map(patch);
      const pinnedUpdate=action==="pin"&&!deleted&&result.management?.pinned?result:
        current.pinnedUpdate?.id===result.id?(deleted||(!deleted&&!result.management?.pinned)?null:patch(current.pinnedUpdate)):current.pinnedUpdate;
      return {...current,updates,pinnedUpdate,totalCount:deleted?undefined:current.totalCount};
    });
    setFocusEntry(row=>row?(deleted&&row.id===result.id?null:patch(row)):row);
    if(deleted){
      props.onCount("",null);
      // The global count and latest update need an unfiltered signed page,
      // even when deleting a bookmark. Keep the filtered rows and cursor.
      void props.load(false).then(fresh=>{
        if(!props.current()||savedFilterRef.current!==savedOnly||fresh.status!=="VERIFIED_READ")return;
        setSnapshot(current=>current?{...current,totalCount:fresh.totalCount,
          pinnedUpdate:savedOnly?current.pinnedUpdate:fresh.pinnedUpdate,
          updates:savedOnly||current.updates.length?current.updates:fresh.updates,
          hasMore:savedOnly||current.updates.length?current.hasMore:fresh.hasMore}:current);
        props.onCount(countLabel(fresh),fresh.updates[0]?.createdAt??null);
      }).catch(()=>{if(props.current())notify("The update total could not be refreshed.",true);});
    }
  },[props,savedOnly]);
  useEffect(()=>{if(snapshot?.attachmentsEnabled)props.prepareAttachmentStyle();},[snapshot?.attachmentsEnabled,props]);
  useEffect(()=>()=>{if(requestId.current&&stagedMayExist.current&&!inFlight.current)
    void props.cleanupAttachments(requestId.current).catch(()=>{/* Pending objects remain scoped for later reconciliation. */});
  },[props]);
  function chooseAttachments(chosen:File[]):SelectedUpdateFile[]{
    if(!canPost||composerLocked.current||attachmentCleanupBusy)return [];
    setAttachmentError("");
    try {
      const added=props.selectAttachments(chosen);
      const combined=[...selectedRef.current,...added];
      if(combined.length>20)throw new Error("Choose up to 20 files for this update.");
      if(!requestId.current)requestId.current=crypto.randomUUID();
      selectedRef.current=combined;setSelectedFiles(combined);return added;
    }catch(error){setAttachmentError(error instanceof Error?error.message:"Files could not be selected.");return [];}
  }
  async function removeAttachment(id:string){
    if(busy||uncertain||scheduleLocked||attachmentCleanupBusy)return;
    setAttachmentError("");
    if(inlineImageKeys(richDraft?.document).includes(id)){setAttachmentError("Remove the inline image in the editor before removing the file.");return;}
    if(requestId.current&&stagedMayExist.current){
      if(!safeToClean.current)return;
      setAttachmentCleanupBusy(true);
      try{await props.cleanupAttachments(requestId.current,[id]);}
      catch{if(props.current())setAttachmentError("Pending upload could not be removed. Retry before changing the draft.");return;}
      finally{if(props.current())setAttachmentCleanupBusy(false);}
    }
    if(props.current())setSelectedFiles(current=>current.filter(file=>file.id!==id));
  }
  useEffect(()=>{
    if (snapshot?.richEnabled) props.prepareRichStyle();
  },[snapshot?.richEnabled,props]);
  useEffect(()=>{
    if (!formatMode || !canPost || savedOnly || !directoryReady) return;
    let current = true;
    setRichLoading(true);
    void props.loadRichEditor().then(module=>{
      if (!current || !props.current() || !richContainer.current) return;
      richHost.current=module.mountBoardUpdateRichEditor(richContainer.current,{
        initialDocument: initialRichDocument.current,
        autoFocus: true,
        externalTools: true,
        loadMentions: directoryRef.current?()=>Promise.resolve(directoryRef.current!):undefined,
        onInsertImages:snapshot?.attachmentsEnabled?(files)=>chooseAttachments(files).map(file=>({fileKey:file.id,width:75,alt:file.fileName} as InlineImageAttrs)):undefined,
        resolveInlineImage:key=>inlineMediaDraft(selectedRef.current,key),
        onMentionTrigger: !directoryRef.current&&snapshot?.mentionsEnabled?()=>setMentionTrigger(n=>n+1):undefined,
        disabled: composerLocked.current,
        onChange: (value,reason)=>{if (!current || !props.current())return;setRichDraft(value);setRichError(reason);if(value||!reason)setDraft(value?.plainText??"");},
        onRequestLink: apply=>{setLinkUrl("");setLinkApply(()=>apply);}
      });
      setRichLoading(false);
      if(openMentionsNext.current){openMentionsNext.current=false;requestAnimationFrame(()=>{if(current)richHost.current?.openMentions?.();});}
    }).catch(()=>{if(current&&props.current()){setRichLoading(false);setFormatMode(false);setFeedback("The formatting editor could not load. Your text is still here.");}});
    return ()=>{current=false;richHost.current?.dispose();richHost.current=null;};
  },[formatMode,canPost,savedOnly,directoryReady,props]);
  // An empty composer folds back when the person clicks elsewhere.
  useEffect(()=>{
    if(!formatMode)return;
    const away=(event:PointerEvent)=>{
      if(composer.current?.contains(event.target as Node)||richDraftRef.current||selectedRef.current.length||composerLocked.current)return;
      setFormatMode(false);setDraft("");setRichError("");setLinkApply(null);
    };
    document.addEventListener("pointerdown",away,true);return()=>document.removeEventListener("pointerdown",away,true);
  },[formatMode]);
  useEffect(()=>richHost.current?.setDisabled(busy||uncertain||scheduleLocked||!canPost),[busy,uncertain,scheduleLocked,canPost]);

  // Only visible update headings are marked seen. Coalesce intersections over
  // one drawer scroll frame; a failed receipt is retried on reopening, not spun.
  useEffect(()=>{
    if(!snapshot?.socialEnabled||!props.social||tab!=="updates"||!scrollRef.current||!props.current())return;
    const pending=new Set<string>();
    let timer:ReturnType<typeof setTimeout>|undefined,alive=true;
    const flush=()=>{
      if(!alive||!props.current()||document.visibilityState!=="visible")return;
      const ids=[...pending].filter(id=>!seenAttempted.current.has(id)).slice(0,50);
      pending.clear();if(!ids.length)return;
      ids.forEach(id=>seenAttempted.current.add(id));
      void props.social!.markSeen(ids).then(receipts=>{
        if(!alive||!props.current())return;
        const map=new Map(receipts.map(row=>[row.id,row.social]));
        setFocusEntry(row=>{const result=row&&map.get(row.id);return row?.social&&result?{...row,social:{...row.social,seenCount:result.seenCount,seenByMe:result.seenByMe}}:row;});
        setSnapshot(current=>{
          const patch=(row:UpdateEntry)=>{const result=map.get(row.id);return result&&row.social?{...row,social:{...row.social,seenCount:result.seenCount,seenByMe:result.seenByMe}}:row;};
          return current?{...current,pinnedUpdate:current.pinnedUpdate?patch(current.pinnedUpdate):current.pinnedUpdate,updates:current.updates.map(row=>{
          const result=map.get(row.id);return result&&row.social?{...row,social:{...row.social,seenCount:result.seenCount,seenByMe:result.seenByMe}}:row;
        })}:current;});
      }).catch(()=>{/* A failed read receipt is never represented as seen. */});
    };
    const observer=new IntersectionObserver(entries=>{
      for(const entry of entries)if(entry.isIntersecting){
        const id=(entry.target as HTMLElement).dataset.buSeenId;
        if(id&&!seenAttempted.current.has(id))pending.add(id);
      }
      if(pending.size){if(timer)clearTimeout(timer);timer=setTimeout(flush,250);}
    },{root:scrollRef.current,threshold:0.5});
    scrollRef.current.querySelectorAll("[data-bu-seen-id]").forEach(node=>observer.observe(node));
    return()=>{alive=false;observer.disconnect();if(timer)clearTimeout(timer);};
  },[snapshot?.updates.filter(row=>row.social&&!row.social.seenByMe).map(row=>row.id).join(","),focusEntry?.id,pinnedEntry?.id,snapshot?.socialEnabled,tab,savedOnly,props]);
  const mergeSocial=useCallback((id:string,result:SocialSummary,fields:"reaction"|"reply")=>{
    setFocusEntry(row=>row?.id===id&&row.social?{...row,social:fields==="reply"?{...row.social,replyCount:result.replyCount}:{...row.social,reactions:result.reactions,myReaction:result.myReaction}}:row);
    setSnapshot(current=>current?{...current,pinnedUpdate:current.pinnedUpdate?.id===id&&current.pinnedUpdate.social?{...current.pinnedUpdate,social:fields==="reply"?{...current.pinnedUpdate.social,replyCount:result.replyCount}:{...current.pinnedUpdate.social,reactions:result.reactions,myReaction:result.myReaction}}:current.pinnedUpdate,updates:current.updates.map(row=>row.id===id&&row.social?
      {...row,social:fields==="reply"?{...row.social,replyCount:result.replyCount}:{...row.social,reactions:result.reactions,myReaction:result.myReaction}}:row)}:current);
  },[]);

  useEffect(()=>{
    if(!props.loadMentionTarget)return;
    let alive=true;
    void props.loadMentionTarget().then(row=>{if(alive&&props.current()){setFocusEntry(row);if(row.fileAnnotation)openAnnotatedFile(row.fileAnnotation);}}).catch(()=>{if(alive&&props.current())setFocusError(true);});
    return()=>{alive=false;};
  },[props]);

  function enableFormatting(){
    if (!canPost || busy || uncertain || scheduleLocked || formatMode || !snapshot?.richEnabled) return;
    const document:BoardUpdateNode={type:"doc",content:draft.split(/\r?\n/).map(text=>({type:"paragraph",content:text?[{type:"text",text}]:[]}))};
    initialRichDocument.current=document;
    try{setRichDraft(normalizeBoardUpdateDocument(document));setRichError("");}
    catch{setRichDraft(null);setRichError(draft.trim()?"Update must contain 1–46000 characters.":"");}
    setFormatMode(true);
  }

  const toggle=useCallback(async(entry:UpdateEntry,path:number[],checked:boolean)=>{
    if (!canPost||!props.current()||checkInFlight.current||inFlight.current||historyInFlight.current||managementInFlight.current||checkUncertain.has(entry.id)||!entry.updatedAt) return;
    checkInFlight.current=true;setCheckBusy(entry.id);setCheckFeedback(null);
    try {
      const receipt=await props.toggleChecklist(entry,path,checked);
      if (!props.current()) return;
      setSnapshot(current=>current?{...current,pinnedUpdate:current.pinnedUpdate?.id===receipt.id?{...current.pinnedUpdate,...receipt}:current.pinnedUpdate,updates:current.updates.map(row=>row.id===receipt.id?{...row,...receipt}:row)}:current);
      setFocusEntry(row=>row?.id===receipt.id?{...row,...receipt}:row);
      props.onChecklist?.();
    } catch {
      if (props.current()) {setCheckUncertain(current=>new Set(current).add(entry.id));setCheckFeedback({id:entry.id,message:"Checklist change not confirmed. Reopen the item to verify the saved state."});}
    } finally { checkInFlight.current=false;if(props.current())setCheckBusy(null); }
  },[props,canPost,checkUncertain]);

  useEffect(() => {
    if (!props.current()) return;
    const arrow=props.startFocus&&closeButton.current?.parentElement?.querySelector<HTMLButtonElement>('[data-bu-step="'+props.startFocus+'"]:not(:disabled)');
    (arrow||closeButton.current)?.focus({ preventScroll: true });
  }, [props]);
  useEffect(() => {
    let alive = true;
    setReadError(false);
    setHistoryError(false);
    setSnapshot(null);
    void props.load(savedOnly).then(result => {
      if (!alive || !props.current()) return;
      setSnapshot(result);
      if(result.managementEnabled)setManagementAvailable(true);
      if (result.status === "VERIFIED_READ") props.onCount(countLabel(result),savedOnly?undefined:result.updates[0]?.createdAt??null);
    }).catch(() => {
      if (alive && props.current()) setReadError(true);
    });
    return () => { alive = false; };
  }, [attempt, savedOnly, props]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();
    if (!canPost || scheduleLocked || !props.current() || inFlight.current || historyInFlight.current || managementInFlight.current || savedOnly || (uncertain&&!requestId.current) || attachmentCleanupBusy ||
        !canSubmit || checkInFlight.current) return;
    const recipients=recipientsOf(formatMode?richDraft?.document:null);
    inFlight.current = true;
    setBusy(true);
    setFeedback("");
    try {
      let receipt:UpdateEntry;
      if((selectedFiles.length||recipients.length)&&!requestId.current)requestId.current=crypto.randomUUID();
      if(selectedFiles.length&&requestId.current){
        stagedMayExist.current=true;safeToClean.current=false;
        setUploadProgress({done:0,total:selectedFiles.length});
        receipt=await props.postFiles(draft,formatMode?richDraft:null,requestId.current,selectedFiles,(done,total)=>{
          if(props.current())setUploadProgress({done,total});
        },recipients);
      }else if(recipients.length&&requestId.current&&props.postMention)receipt=await props.postMention(draft,formatMode?richDraft:null,requestId.current,recipients);
      else if(recipients.length)throw Error("Mention posting unavailable");
      else receipt=await (formatMode && richDraft ? props.postRich(richDraft) : props.post(draft));
      if (!props.current()) return;
      if (receipt.authorId !== props.actorId) throw new Error("Unexpected update author");
      const entries = [receipt, ...snapshot.updates.filter(entry => entry.id !== receipt.id)];
      const next: UpdateSnapshot = {
        ...snapshot, updates: entries, totalCount: undefined
      };
      setSnapshot(next);
      props.keepDraft?.(null);setDraft("");setFormatMode(false);setRichDraft(null);setRichError("");setLinkApply(null);setSelectedFiles([]);setMentions([]);setUploadProgress(undefined);requestId.current=null;stagedMayExist.current=false;safeToClean.current=false;setUncertain(false);
      setFeedback("");setTab("updates");props.onChecklist?.();
      // A write receipt proves the new update, not the total under concurrency.
      // Refresh the count from a signed read, without discarding loaded history.
      if (snapshot.paged) {
        props.onCount("",receipt.createdAt);
        try {
          const fresh = await props.load(false);
          if (!props.current()) return;
          if (fresh.status === "VERIFIED_READ" && fresh.totalCount !== undefined) {
            setSnapshot(current => current ? { ...current, totalCount: fresh.totalCount, canPost: fresh.canPost, pinnedUpdate:fresh.pinnedUpdate, updates:current.updates.map(row=>{const newRow=fresh.updates.find(x=>x.id===row.id);return newRow?{...row,...newRow}:row;}) } : current);
            props.onCount(fresh.totalCount,fresh.updates[0]?.createdAt??null);
          }
        } catch {
          if (props.current()) notify("Update posted. The total could not be refreshed.");
        }
      } else {
        props.onCount(countLabel(next),savedOnly?undefined:next.updates[0]?.createdAt??null);
      }
    } catch (error) {
      if (props.current()) {
        if(selectedFiles.length&&(error as {attachmentStage?:boolean})?.attachmentStage===true){
          safeToClean.current=true;setUncertain(false);
          setFeedback("Files could not be verified. Your draft and selected files are retained; retry to continue.");
        }else{
          setUncertain(true);
          setFeedback(requestId.current?"Update not confirmed. Retry the same request safely or reopen the item to verify. Your draft is retained.":"Update not confirmed. Your draft is still here. Reopen this item and review the signed updates before trying again.");
        }
      }
    } finally {
      inFlight.current = false;
      if (props.current()) setBusy(false);
    }
  }

  async function loadEarlier() {
    if (!snapshot?.paged || !snapshot.hasMore || !snapshot.updates.length ||
        !props.current() || historyInFlight.current || inFlight.current || checkInFlight.current || managementInFlight.current) return;
    historyInFlight.current = true;
    setHistoryBusy(true);
    setHistoryError(false);
    try {
      const page = await props.loadMore(snapshot.updates[snapshot.updates.length - 1],savedOnly);
      if (!props.current()) return;
      if (page.status !== "VERIFIED_READ" || !page.paged) throw new Error("History unavailable");
      const seen = new Set(snapshot.updates.map(entry => entry.id));
      if (page.updates.some(entry => seen.has(entry.id))) throw new Error("Overlapping history page");
      const next = { ...page, pinnedUpdate:snapshot.pinnedUpdate, updates: [...snapshot.updates, ...page.updates] };
      setSnapshot(next);
      props.onCount(countLabel(next),savedOnly?undefined:next.updates[0]?.createdAt??null);
    } catch {
      if (props.current()) setHistoryError(true);
    } finally {
      historyInFlight.current = false;
      if (props.current()) setHistoryBusy(false);
    }
  }

  // Keep the verified history tree stable while the composer changes on every
  // keystroke. Only receipts, filters, access or history action state invalidate it.
  const historyCards=useMemo(()=>snapshot?(
    <ol className="bu-feed">{visibleEntries.map((entry,index) => {
                const name = people.names[entry.authorId] || (entry.authorId === props.actorId ? "You" : "Board member");
                const reminder=props.scheduling&&props.boardId&&props.itemId?<BoardReminderMenu callbacks={props.scheduling} boardId={props.boardId} itemId={props.itemId} updateId={entry.id} toast={(message,options)=>notify(message,options?.error)} changed={()=>setScheduleRevision(n=>n+1)}/>:null;
                const text=entry.richContent ? <InlineImageControls.Provider value={true}><BoardUpdateRichContent document={entry.richContent.document} body={entry.body} resolveImage={key=>resolveSignedImage(entry.attachments,key,props.social?.previewAttachment)}
                    toggle={canPost&&!busy&&!historyBusy&&!managementBusy&&!checkBusy&&!checkUncertain.has(entry.id)&&entry.updatedAt?(path,checked)=>void toggle(entry,path,checked):undefined}/></InlineImageControls.Provider>
                    : <p className="bu-body">{entry.body}</p>;
                const preview=props.social?.previewAttachment;
                const content=<Foldable limit={entry.attachments?.length?320:560}>{text}
                  {!mentionTargets(entry.richContent?.document).length&&<MentionLabels people={entry.mentions}/>}
                  {!!entry.attachments?.length&&(preview?<BoardAttachmentPreviews files={entry.attachments} inlineKeys={inlineImageKeys(entry.richContent?.document)} source={{load:preview,download:props.downloadAttachment,pdfAssetBase:props.social?.pdfAssetBase}}/>
                    :<BoardUpdateAttachmentList files={entry.attachments} onDownload={props.downloadAttachment}/>)}</Foldable>;
                return <li className={"bu-card"+(focusEntry?.id===entry.id?" bu-mention-focus":"")} key={entry.id}>
                  <div className="bu-card-header" data-bu-seen-id={entry.social&&!entry.social.seenByMe?entry.id:undefined}><BoardAvatar id={entry.authorId} name={name}/><div className="bu-card-by"><strong>{name}</strong><UpdateTime value={entry.createdAt}/></div></div>
                  {entry.management&&props.management&&snapshot.managementEnabled?<BoardUpdateManagement entry={entry} callbacks={{...props.management,manage}} current={props.current} canEdit={canPost} locked={busy||historyBusy||managementBusy||!!checkBusy} loadRichEditor={props.loadRichEditor} resolveImage={key=>resolveSignedImage(entry.attachments,key,props.social?.previewAttachment)} onReceipt={applyManagement} toast={props.toast} loadMentions={directory?()=>Promise.resolve(directory):undefined} following={props.subscribeItem?snapshot.itemSubscription:undefined} follow={props.subscribeItem?desired=>void changeSubscription(desired):undefined} extra={reminder}>{content}</BoardUpdateManagement>:content}
                  {entry.fileAnnotation&&<button type="button" className="bu-secondary" onClick={()=>openAnnotatedFile(entry.fileAnnotation!)}><Files size={16}/> Open annotated file: {entry.fileAnnotation.fileName}</button>}
                  {entry.social&&props.social&&<BoardUpdateSocial id={entry.id} edited={entry.edited} summary={entry.social} callbacks={{...props.social,mentionDirectory:snapshot.mentionsEnabled?props.social.mentionDirectory:undefined}} focusReply={entry.focusReply} scheduling={props.scheduling} boardId={props.boardId} itemId={props.itemId} loadRichEditor={props.loadRichEditor} downloadAttachment={props.downloadAttachment} canPost={canPost} authorNames={people.names} actorId={props.actorId} directory={directory} toast={props.toast} autoOpen={index<8} current={props.current} onSummary={(result,fields)=>mergeSocial(entry.id,result,fields)}/>}
                  {checkFeedback?.id===entry.id&&<p role="status" className="bu-feedback">{checkFeedback.message}</p>}
                </li>;
              })}</ol>
  ):null,[snapshot,visibleEntries,props,focusEntry?.id,canPost,busy,historyBusy,managementBusy,checkBusy,checkUncertain,checkFeedback,toggle,manage,applyManagement,mergeSocial,openAnnotatedFile,people,directory,notify]);

  return <AvatarContext.Provider value={people.avatars}>
    {!expanded&&<div role="separator" className="bu-resize-handle" aria-label="Resize item workspace" aria-orientation="vertical" tabIndex={0}
      aria-valuemin={420} aria-valuemax={Math.max(420,Math.min(1100,window.innerWidth-48))} aria-valuenow={drawerWidth??Math.min(700,Math.max(540,Math.round(window.innerWidth*.52)))}
      onPointerDown={event=>{event.preventDefault();event.currentTarget.focus();event.currentTarget.setPointerCapture(event.pointerId);drag.current={x:event.clientX,width:event.currentTarget.parentElement!.getBoundingClientRect().width};}}
      onPointerMove={event=>{if(drag.current)resize(drag.current.width+drag.current.x-event.clientX);}}
      onPointerUp={()=>{drag.current=null;}} onPointerCancel={()=>{drag.current=null;}} onLostPointerCapture={()=>{drag.current=null;}}
      onKeyDown={event=>{if(event.key==="ArrowLeft"||event.key==="ArrowRight"){event.preventDefault();resize(event.currentTarget.parentElement!.getBoundingClientRect().width+(event.key==="ArrowLeft"?40:-40));}}}/>}
    <header className={"bu-header"+(expanded?" is-modal":"")}>
      <button ref={closeButton} type="button" className="bu-icon" aria-label={props.discussion?"Close discussion":"Close item updates"} title="Close" onClick={props.close}><X size={20} aria-hidden="true" /></button>
      <h2 id="board-updates-title">{props.title}</h2>
      {!props.discussion&&(props.item?.previous!==undefined||props.item?.next!==undefined)&&<span className="bu-item-steps">
        <button type="button" className="bu-icon" data-bu-step="previous" aria-label={"Previous "+rowWord} title={"Previous "+rowWord} disabled={!props.item?.previous||busy} onClick={()=>step("previous")}><ChevronUp size={19} aria-hidden="true"/></button>
        <button type="button" className="bu-icon" data-bu-step="next" aria-label={"Next "+rowWord} title={"Next "+rowWord} disabled={!props.item?.next||busy} onClick={()=>step("next")}><ChevronDown size={19} aria-hidden="true"/></button></span>}
      {directory&&!props.discussion&&<button type="button" className="bu-members" aria-label={"Item members, "+members.length} title="Item members" onClick={()=>setMembersOpen(true)}>
        {members.length?<>{members.slice(0,3).map(person=><BoardAvatar key={person.id} id={person.id} name={person.label} path={person.avatarPath} size="small"/>)}{members.length>3&&<span className="bu-avatar bu-avatar-small bu-avatar-more">+{members.length-3}</span>}</>:<UserPlus size={18} aria-hidden="true"/>}</button>}
      {!props.discussion&&<div className="bu-item-menu" ref={itemMenuHolder}>
        <button type="button" className="bu-icon" aria-label="Item options" title="Options" aria-haspopup="true" aria-expanded={itemMenu} onClick={()=>setItemMenu(open=>!open)}><MoreHorizontal size={20} aria-hidden="true"/></button>
        {itemMenu&&<div className="bu-menu" role="group" aria-label="Item options" data-aps-dark-skip="">
          {directory&&<button type="button" onClick={()=>{setItemMenu(false);setMembersOpen(true);}}><Users size={16} aria-hidden="true"/>Manage subscribers</button>}
          {props.item?.exportUpdates&&<button type="button" onClick={()=>{setItemMenu(false);void props.item!.exportUpdates!().catch(()=>{if(props.current())notify("The updates could not be exported. Try again.",true);});}}><FileSpreadsheet size={16} aria-hidden="true"/>Export updates to Excel</button>}
          {props.item?.moveTo&&<button type="button" onClick={()=>{setItemMenu(false);props.item!.moveTo!(itemMenuHolder.current!.querySelector("button")!);}}><ArrowRightLeft size={16} aria-hidden="true"/>Move to</button>}
          {props.item?.copyLink&&<button type="button" onClick={()=>{setItemMenu(false);void props.item!.copyLink!().catch(()=>{if(props.current())notify("The link could not be copied.",true);});}}><Link2 size={16} aria-hidden="true"/>Copy {props.item.noun||"item"} link</button>}
          <button type="button" onClick={()=>{setItemMenu(false);setTab("details");}}><Info size={16} aria-hidden="true"/>Item details</button>
          {props.item?.archive&&<button type="button" className="bu-menu-divided" onClick={()=>{setItemMenu(false);props.item!.archive!();}}><Archive size={16} aria-hidden="true"/>Archive</button>}
          {props.item?.remove&&<button type="button" className="bu-management-danger" onClick={()=>{setItemMenu(false);props.item!.remove!();}}><Trash2 size={16} aria-hidden="true"/>Delete</button>}
        </div>}
      </div>}
      <button type="button" className="bu-icon bu-expand" aria-label={expanded ? "Open as side panel" : "Open as modal"} title={expanded ? "Open as side panel" : "Open as modal"} aria-pressed={expanded} onClick={() => {
        props.expand(!expanded); setExpanded(!expanded);
      }}><LayoutPanelLeft size={19} aria-hidden="true"/></button>
    </header>
    {membersOpen&&directory&&<ItemMembersDialog source={directory} canEdit={directory.canEdit&&canPost} change={changeMember} close={()=>setMembersOpen(false)}/>}
    {!props.discussion&&<nav className="bu-tabs" aria-label="Item views">
      <span className="bu-tab-with-menu">
       <button type="button" aria-pressed={tab === "updates"} onClick={() => setTab("updates")}>Updates{verified && countLabel(snapshot)!=="0" && <span className="bu-tab-count"> / {countLabel(snapshot)}</span>}</button>
       {(managementAvailable||props.scheduling)&&<button ref={tabMenuButton} type="button" className="bu-tab-menu-button" aria-label="Updates view options" aria-haspopup="menu" aria-expanded={historyMenu}
        onClick={()=>setHistoryMenu(open=>!open)}><MoreHorizontal size={16} aria-hidden="true"/></button>}
       {historyMenu&&<div className="bu-tab-menu" data-aps-dark-skip="" role="menu" aria-label="Show updates">
        {managementAvailable&&<><button type="button" role="menuitemradio" aria-checked={!savedOnly} disabled={busy||scheduleLocked||historyBusy||managementBusy||!!checkBusy||uncertain}
         onClick={()=>{setHistoryMenu(false);setTab("updates");setSavedOnly(false);}}>All updates</button>
        <button type="button" role="menuitemradio" aria-checked={savedOnly} disabled={busy||scheduleLocked||historyBusy||managementBusy||!!checkBusy||uncertain}
         onClick={()=>{setHistoryMenu(false);setTab("updates");if(richDraft)initialRichDocument.current=richDraft.document;setSavedOnly(true);}}>Bookmarked updates</button></>}
        {props.scheduling&&<button type="button" role="menuitem" disabled={scheduleLocked} onClick={()=>{setHistoryMenu(false);setTab("scheduled");}}><CalendarClock size={15} aria-hidden="true"/>Scheduled and reminders</button>}
       </div>}
      </span>
      <button type="button" aria-pressed={tab === "files"} onClick={() => {setWorkspaceTab("files");setTab("files");}}>Files</button>
      <button type="button" aria-pressed={tab === "activity"} onClick={() => {setWorkspaceTab("activity");setTab("activity");}}>Activity Log</button>
    </nav>}
    <div className="bu-scroll" ref={scrollRef} data-board-updates-scroll>
      {tab==="scheduled"&&props.scheduling&&<BoardScheduleList callbacks={props.scheduling} openUpdate={props.openUpdate} refreshKey={scheduleRevision}/>}
      {workspaceTab&&props.loadWorkspace&&props.readWorkspaceFiles&&<BoardItemWorkspaceTabs activityBoard={props.activityBoard} target={fileTarget} tab={workspaceTab} visible={tab==="files"||tab==="activity"} load={props.loadWorkspace} upload={props.uploadWorkspaceFiles} comments={props.fileComments?{...props.fileComments,onChanged:()=>setAttempt(value=>value+1)}:undefined}
       read={files=>props.readWorkspaceFiles!(files.map(file=>{const known=visibleEntries.flatMap(row=>row.attachments??[]).find(row=>row.id===file.id&&row.storagePath===file.storagePath&&row.sizeBytes===file.sizeBytes);return known&&!file.sha256?{...file,sha256:known.sha256}:file;}))}
       current={props.current} canEdit={props.canEdit} openUpdate={props.openUpdate&&props.boardId&&props.itemId?id=>props.openUpdate!(props.boardId!,props.itemId!,id):undefined}/>}
      {(tab==="details"||tab==="scheduled")&&<button type="button" className="bu-back" onClick={()=>setTab("updates")}><ArrowLeft size={16} aria-hidden="true"/>Back to updates</button>}
      <section aria-label="Item details" hidden={tab !== "details"}>
        <dl className="bu-details">{props.details.map(detail => <div key={detail.label}><dt>{detail.label}</dt><dd>{detail.value}</dd></div>)}</dl>
        {props.notes && <div className="bu-notes"><h3>Notes</h3><p>{props.notes}</p></div>}
      </section>
      <section aria-label={props.discussion?"Board Discussion":"Item updates"} hidden={tab !== "updates"}>
        {readError ? <div className="bu-state" role="status"><h3>Updates could not be loaded</h3><p>Check the connection and retry.</p><button className="bu-secondary" type="button" onClick={() => setAttempt(value => value + 1)}>Retry</button></div>
          : !snapshot ? <div className="bu-loading" role="status" aria-live="polite"><span className="bu-sr">Loading updates</span>{[0,1,2].map(n=><div className="bu-skeleton-card" key={n} aria-hidden="true"><i/><b/><b/><b/></div>)}</div>
          : !verified ? <div className="bu-state"><h3>Updates unavailable</h3><p>{props.discussion?"Board Discussion is not available for this board.":"Signed updates are not available for this item."}</p></div>
          : <>
            {soloEntry&&<button type="button" className="bu-back" onClick={()=>setSolo(false)}><ArrowLeft size={16} aria-hidden="true"/>See all updates</button>}
            {canPost && !savedOnly && !soloEntry ? <form ref={composer} className={"bu-composer"+(formatMode?" is-open":"")} onSubmit={submit} aria-label="New update">
              {formatMode ? <>
                {richLoading && <p role="status">Loading formatting editor…</p>}
                <div ref={richContainer}/>
                {richError && <p role="alert" className="bu-feedback">{richError}</p>}
                {linkApply && <div className="bu-rich-link"><label>Link address <input type="url" value={linkUrl} onChange={event=>setLinkUrl(event.target.value)}/></label>
                  <button type="button" className="bu-secondary" disabled={!linkUrl.trim()} onClick={()=>{
                    if(linkApply(linkUrl.trim())){setLinkApply(null);setLinkUrl("");}else setFeedback("Enter a valid http, https or mailto link.");
                  }}>Apply link</button><button type="button" className="bu-secondary" onClick={()=>setLinkApply(null)}>Cancel</button></div>}
              </>:<>
                <label htmlFor="board-update-body" className="bu-sr">Write an update</label>
                <textarea ref={plainEditor} rows={1} onFocus={()=>{if(snapshot.richEnabled)enableFormatting();}} id="board-update-body" name="body" value={draft} placeholder="Write an update and mention others with @" readOnly={busy || uncertain || scheduleLocked} onChange={event=>{const value=event.target.value;if(snapshot.mentionsEnabled&&/(^|\s)@$/.test(value)&&!draft.endsWith("@")){setDraft(value.slice(0,-1));setMentionTrigger(n=>n+1);}else setDraft(value);}} maxLength={BOARD_UPDATE_TEXT_LIMIT*2}/>
              </>}
              {snapshot.attachmentsEnabled&&<BoardSelectedFileLinks files={selectedFiles.filter(file=>!inlineImageKeys(richDraft?.document).includes(file.id))} busy={busy||uncertain||scheduleLocked||attachmentCleanupBusy} progress={uploadProgress} onRemove={id=>void removeAttachment(id)}/>}
              <div className="bu-composer-footer"><div className="bu-composer-tools" role="group" aria-label="Update composer tools">
              {directory?<button type="button" className="bu-social-action" aria-label="Mention" title="Mention" disabled={busy||uncertain||scheduleLocked} onMouseDown={event=>event.preventDefault()} onClick={()=>{if(formatMode)richHost.current?.openMentions?.();else{openMentionsNext.current=true;enableFormatting();}}}><AtSign size={17} aria-hidden="true"/></button>
                :snapshot.mentionsEnabled&&props.mentionDirectory&&<BoardMentionPicker people={mentions} onChange={setMentions} find={props.mentionDirectory} disabled={busy||uncertain||scheduleLocked} trigger={mentionTrigger}/>}
              {snapshot.attachmentsEnabled&&<BoardUpdateAttachmentPicker list={false} files={selectedFiles} busy={busy||uncertain||scheduleLocked||attachmentCleanupBusy} progress={uploadProgress} onChoose={chooseAttachments} onRemove={id=>void removeAttachment(id)}/>}
              <BoardUpdateEmojiPicker disabled={busy||uncertain||scheduleLocked} label="Update emojis" choose={emoji=>{
                if(formatMode){richHost.current?.insertText?.(emoji);return;}
                const start=plainEditor.current?.selectionStart??draft.length,end=plainEditor.current?.selectionEnd??start;
                setDraft(draft.slice(0,start)+emoji+draft.slice(end));
              }}/>
              </div>
                {draftLength>42000&&<span className="bu-counter" role={draftLength > BOARD_UPDATE_TEXT_LIMIT ? "alert" : undefined}>{draftLength.toLocaleString("en-PH")} / 46,000{draftLength > BOARD_UPDATE_TEXT_LIMIT ? " — reduce to 46,000 characters" : ""}</span>}
                {(formatMode||!!draft||!!selectedFiles.length)&&<><button className="bu-primary" type="submit" disabled={busy || scheduleLocked || historyBusy || managementBusy || (uncertain&&!requestId.current) || attachmentCleanupBusy || !!checkBusy || !canSubmit}>{busy ? "Posting…" : uncertain&&requestId.current ? "Retry same post" : "Update"}</button>
                {props.scheduling&&props.boardId&&props.itemId&&<div className="bu-composer-scheduling">
                <BoardScheduleCreate kind="post" callbacks={props.scheduling} disabled={busy||uncertain||attachmentCleanupBusy||(!props.scheduling.mediaEnabled&&!!selectedFiles.length)||(!canSubmit&&!scheduleLocked)}
                  onLock={setScheduleLocked} build={(id,dueAt)=>({id,dueAt,boardId:props.boardId!,itemId:props.itemId!,kind:"post",targetUpdateId:null,body:formatMode&&richDraft?richDraft.plainText:draft.trim()||"Attached files ("+selectedFiles.length+")",richContent:formatMode&&richDraft?{version:1,document:richDraft.document}:null,recipients:recipientsOf(formatMode?richDraft?.document:null),...(selectedFiles.length?{selectedFiles:[...selectedFiles]}:{})})}
                  onReceipt={()=>{const abandoned=requestId.current;if(abandoned&&stagedMayExist.current&&safeToClean.current)void props.cleanupAttachments(abandoned).catch(()=>{if(props.current())setFeedback("Update scheduled; previous abandoned upload cleanup could not be verified.");});setDraft("");setFormatMode(false);setRichDraft(null);setRichError("");setMentions([]);setLinkApply(null);setSelectedFiles([]);selectedRef.current=[];setUploadProgress(undefined);requestId.current=null;stagedMayExist.current=false;safeToClean.current=false;setFeedback("");notify("Update scheduled");setScheduleRevision(n=>n+1);}}/>
                {!!selectedFiles.length&&!props.scheduling.mediaEnabled&&<small>Post attachments now; scheduled media is not available.</small>}
              </div>}</>}
              </div>
              {attachmentError&&<p role="alert" className="bu-feedback">{attachmentError}</p>}
              {feedback && <p className="bu-feedback" role="status" aria-live="polite">{feedback}</p>}
            </form> : !canPost&&!soloEntry?<p className="bu-view-only">You can view updates in this board.</p>:null}
            {snapshot.hasMore && !snapshot.paged && <p className="bu-window">Showing the latest 50 updates. Earlier history is not available yet.</p>}
            {focusError&&!savedOnly&&<p role="status" className="bu-feedback">Linked update could not be opened. The signed item history is available below.</p>}
            {visibleEntries.length === 0 ? <div className="bu-state bu-empty"><div className="bu-empty-icon"><MessageCircle size={34} aria-hidden="true"/></div><h3>{savedOnly?"No bookmarked updates":props.discussion?"No posts yet":"No updates yet"}</h3><p>{savedOnly?"Bookmark an update to find it here.":canPost ? props.discussion?"Start a discussion about this board. Mention people with @ to notify them.":"Share progress, mention a teammate, or upload a file to get things moving" : props.discussion?"Nothing has been posted in this discussion.":"No updates have been posted on this item."}</p></div> :
              historyCards}
            {!soloEntry && snapshot.paged && snapshot.hasMore && <div className="bu-state">
              <button className="bu-secondary" type="button" disabled={historyBusy || busy || managementBusy || !!checkBusy} onClick={loadEarlier}>{historyBusy ? "Loading earlier updates…" : historyError ? "Retry earlier updates" : "Load earlier updates"}</button>
              {historyError && <p role="status">Earlier updates could not be loaded. Your current history and draft are unchanged.</p>}
            </div>}
          </>}
      </section>
    </div>
  </AvatarContext.Provider>;
}
