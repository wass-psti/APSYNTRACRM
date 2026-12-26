import {BOARD_UPDATE_TEXT_LIMIT} from "../board-update-limits.js";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Activity, ArrowUpRight, Bell, BellOff, Files, Maximize2, Minimize2, MessageCircle, MoreHorizontal, TextCursorInput, X } from "lucide-react";

import {BoardUpdateRichContent} from "./BoardUpdateRichContent";
import {inlineMediaDraft,resolveSignedImage,type InlineImageAttrs} from "./BoardInlineImageDisplay";
import {inlineImageKeys} from "./board-update-document";
import {normalizeBoardUpdateDocument,type BoardUpdateDocument,type BoardUpdateNode} from "./board-update-document";
import type {BoardUpdateRichEditorProps} from "./BoardUpdateRichEditor";
import {BoardUpdateAttachmentPicker,BoardUpdateAttachmentList,type SelectedUpdateFile,type SignedUpdateAttachment} from "./BoardUpdateAttachments";
import {BoardUpdateEmojiPicker} from "./BoardUpdateEmojiPicker";
import {BoardUpdateSocial,type SocialSummary,type SocialCallbacks,type UpdateReply} from "./BoardUpdateSocial";
import {BoardUpdateManagement,type ManagementCallbacks,type ManagementState,type ManagementReceipt,type ManagementAction} from "./BoardUpdateManagement";
import {BoardItemWorkspaceTabs,type ItemWorkspaceFile,type ItemWorkspaceSnapshot} from "./BoardItemWorkspaceTabs";
import type {FileCommentsCallbacks} from "./BoardFileComments";
import type {WorkspaceUpload} from "./BoardItemFiles";
import type {WorkspaceFileBytes} from "./board-item-file-archive";
import {BoardScheduleCreate,BoardScheduleList,type ScheduleCallbacks} from "./BoardUpdateSchedule";
import {BoardMentionPicker,MentionLabels,type MentionPerson,type MentionDirectory} from "./BoardUpdateMentions";
type RichHost = {setDisabled(disabled: boolean): void; dispose(): void};
export type UpdateEntry = { id: string; body: string; createdAt: string; authorId: string; updatedAt?: string; richContent?: {version: 1; document: BoardUpdateNode} | null; attachments?: SignedUpdateAttachment[]; social?:SocialSummary;mentions?:MentionPerson[];focusReply?:UpdateReply|null; management?:ManagementState;fileAnnotation?:{fileId:string;commentId:string;fileName:string} };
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

export type BoardUpdatesProps = {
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
  loadWorkspace: ()=>Promise<ItemWorkspaceSnapshot>;
  readWorkspaceFiles: (files:ItemWorkspaceFile[])=>Promise<WorkspaceFileBytes[]>;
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

const dateTime = new Intl.DateTimeFormat("en-PH", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila"
});

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase();
}

function countLabel(snapshot: UpdateSnapshot) {
  return snapshot.totalCount ?? (snapshot.paged ? "…" : String(snapshot.updates.length) + (snapshot.hasMore ? "+" : ""));
}

export function BoardUpdatesDrawer(props: BoardUpdatesProps) {
  const [snapshot, setSnapshot] = useState<UpdateSnapshot | null>(null);
  const [subscriptionBusy,setSubscriptionBusy]=useState(false),[subscriptionFeedback,setSubscriptionFeedback]=useState("");
  const subscriptionWrite=useRef(false);
  async function changeSubscription(desired:boolean){
    if(subscriptionWrite.current||!props.current()||!props.subscribeItem)return;
    subscriptionWrite.current=true;setSubscriptionBusy(true);setSubscriptionFeedback("");
    try{const confirmed=await props.subscribeItem(desired);if(props.current()){setSnapshot(prior=>prior?{...prior,itemSubscription:confirmed}:prior);setSubscriptionFeedback(confirmed?"Item followed.":"Item unfollowed.");}}
    catch{if(props.current())setSubscriptionFeedback("Subscription not confirmed. Retry.");}
    finally{subscriptionWrite.current=false;if(props.current())setSubscriptionBusy(false);}
  }
  const [readError, setReadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [draft, setDraft] = useState("");
  const [mentions,setMentions]=useState<MentionPerson[]>([]),[mentionTrigger,setMentionTrigger]=useState(0);
  const [focusEntry,setFocusEntry]=useState<UpdateEntry|null>(null);
  const [focusError,setFocusError]=useState(false);
  const [savedOnly,setSavedOnly]=useState(false);
  const [historyMenu,setHistoryMenu]=useState(false);
  const [managementAvailable,setManagementAvailable]=useState(false);
  const [managementBusy,setManagementBusy]=useState(false);
  const savedFilterRef=useRef(savedOnly);savedFilterRef.current=savedOnly;
  const managementInFlight=useRef(false);
  const [formatMode, setFormatMode] = useState(false);
  const [richDraft, setRichDraft] = useState<BoardUpdateDocument | null>(null);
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
  const initialRichDocument = useRef<BoardUpdateNode | undefined>(undefined);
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
  const [expanded, setExpanded] = useState(false);
  const [drawerWidth,setDrawerWidth]=useState<number|null>(null);
  const drag=useRef<{x:number;width:number}|null>(null);
  const resize=(width:number)=>{
    const upper=Math.max(420,Math.floor(Math.min(window.innerWidth-48,1100)/20)*20);
    const next=Math.max(420,Math.min(upper,Math.round(width/20)*20));
    setDrawerWidth(next);props.resize(next);
  };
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
  const visibleEntries=useMemo(()=>snapshot?[
    ...(!savedOnly&&focusEntry?[{...(snapshot.updates.find(row=>row.id===focusEntry.id)||focusEntry),focusReply:focusEntry.focusReply}]:[]),
    ...(!savedOnly&&pinnedEntry&&pinnedEntry.id!==focusEntry?.id?[snapshot.updates.find(row=>row.id===pinnedEntry.id)||pinnedEntry]:[]),
    ...snapshot.updates.filter(row=>savedOnly||(row.id!==focusEntry?.id&&row.id!==pinnedEntry?.id))
  ]:[],[snapshot,savedOnly,focusEntry,pinnedEntry]);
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
      }).catch(()=>{if(props.current())setFeedback("Update deleted. The total could not be refreshed.");});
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
    if (!formatMode || !canPost || savedOnly) return;
    let current = true;
    setRichLoading(true);
    void props.loadRichEditor().then(module=>{
      if (!current || !props.current() || !richContainer.current) return;
      richHost.current=module.mountBoardUpdateRichEditor(richContainer.current,{
        initialDocument: initialRichDocument.current,
        autoFocus: true,
        onInsertImages:snapshot?.attachmentsEnabled?(files)=>chooseAttachments(files).map(file=>({fileKey:file.id,width:75,alt:file.fileName} as InlineImageAttrs)):undefined,
        resolveInlineImage:key=>inlineMediaDraft(selectedRef.current,key),
        onMentionTrigger: snapshot?.mentionsEnabled?()=>setMentionTrigger(n=>n+1):undefined,
        disabled: composerLocked.current,
        onChange: (value,reason)=>{if (!current || !props.current())return;setRichDraft(value);setRichError(reason);if(value||!reason)setDraft(value?.plainText??"");},
        onRequestLink: apply=>{setLinkUrl("");setLinkApply(()=>apply);}
      });
      setRichLoading(false);
    }).catch(()=>{if(current&&props.current()){setRichLoading(false);setFormatMode(false);setFeedback("The formatting editor could not load. Your text is still here.");}});
    return ()=>{current=false;richHost.current?.dispose();richHost.current=null;};
  },[formatMode,canPost,savedOnly,props]);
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
      setCheckFeedback({id:entry.id,message:"Checklist updated."});
    } catch {
      if (props.current()) {setCheckUncertain(current=>new Set(current).add(entry.id));setCheckFeedback({id:entry.id,message:"Checklist change not confirmed. Reopen the item to verify the saved state."});}
    } finally { checkInFlight.current=false;if(props.current())setCheckBusy(null); }
  },[props,canPost,checkUncertain]);

  useEffect(() => {
    if (!props.current()) return;
    closeButton.current?.focus({ preventScroll: true });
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
    if (!canPost || scheduleLocked || !props.current() || inFlight.current || historyInFlight.current || managementInFlight.current || savedOnly || (uncertain&&!selectedFiles.length&&!mentions.length) || attachmentCleanupBusy ||
        !canSubmit || checkInFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setFeedback("Posting update…");
    try {
      let receipt:UpdateEntry;
      if((selectedFiles.length||mentions.length)&&!requestId.current)requestId.current=crypto.randomUUID();
      if(selectedFiles.length&&requestId.current){
        stagedMayExist.current=true;safeToClean.current=false;
        setUploadProgress({done:0,total:selectedFiles.length});
        receipt=await props.postFiles(draft,formatMode?richDraft:null,requestId.current,selectedFiles,(done,total)=>{
          if(props.current())setUploadProgress({done,total});
        },mentions.map(person=>person.id));
      }else if(mentions.length&&requestId.current&&props.postMention)receipt=await props.postMention(draft,formatMode?richDraft:null,requestId.current,mentions.map(person=>person.id));
      else if(mentions.length)throw Error("Mention posting unavailable");
      else receipt=await (formatMode && richDraft ? props.postRich(richDraft) : props.post(draft));
      if (!props.current()) return;
      if (receipt.authorId !== props.actorId) throw new Error("Unexpected update author");
      const entries = [receipt, ...snapshot.updates.filter(entry => entry.id !== receipt.id)];
      const next: UpdateSnapshot = {
        ...snapshot, updates: entries, totalCount: undefined
      };
      setSnapshot(next);
      setDraft("");setFormatMode(false);setRichDraft(null);setRichError("");setLinkApply(null);setSelectedFiles([]);setMentions([]);setUploadProgress(undefined);requestId.current=null;stagedMayExist.current=false;safeToClean.current=false;setUncertain(false);
      setFeedback("Update posted.");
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
          if (props.current()) setFeedback("Update posted. The total could not be refreshed.");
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
          setFeedback(selectedFiles.length||mentions.length?"Update not confirmed. Retry the same request safely or reopen the item to verify. Your draft is retained.":"Update not confirmed. Your draft is still here. Reopen this item and review the signed updates before trying again.");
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
    <ol className="bu-feed">{visibleEntries.map(entry => {
                const name = props.authorNames[entry.authorId] || (entry.authorId === props.actorId ? "You" : "Board member");
                const when = new Date(entry.createdAt);
                const content=entry.richContent ? <BoardUpdateRichContent document={entry.richContent.document} body={entry.body} resolveImage={key=>resolveSignedImage(entry.attachments,key,props.social?.previewAttachment)}
                    toggle={canPost&&!busy&&!historyBusy&&!managementBusy&&!checkBusy&&!checkUncertain.has(entry.id)&&entry.updatedAt?(path,checked)=>void toggle(entry,path,checked):undefined}/>
                    : <p className="bu-body">{entry.body}</p>;
                return <li className={"bu-card"+(focusEntry?.id===entry.id?" bu-mention-focus":"")} key={entry.id}>
                  <div className="bu-card-header" data-bu-seen-id={entry.social&&!entry.social.seenByMe?entry.id:undefined}><span className="bu-avatar" aria-hidden="true">{initials(name)}</span><div><strong>{name}</strong><time dateTime={entry.createdAt} title={dateTime.format(when)}>{dateTime.format(when)}</time>{entry.updatedAt&&Date.parse(entry.updatedAt)>Date.parse(entry.createdAt)&&<small className="bu-updated-label" title={dateTime.format(new Date(entry.updatedAt))}>Updated</small>}</div></div>
                  {entry.management&&props.management&&snapshot.managementEnabled?<BoardUpdateManagement entry={entry} callbacks={{...props.management,manage}} current={props.current} canEdit={canPost} locked={busy||historyBusy||managementBusy||!!checkBusy} loadRichEditor={props.loadRichEditor} resolveImage={key=>resolveSignedImage(entry.attachments,key,props.social?.previewAttachment)} onReceipt={applyManagement}>{content}</BoardUpdateManagement>:content}
                  {entry.fileAnnotation&&<button type="button" className="bu-secondary" onClick={()=>openAnnotatedFile(entry.fileAnnotation!)}><Files size={16}/> Open annotated file: {entry.fileAnnotation.fileName}</button>}
                  <MentionLabels people={entry.mentions}/>
                  {!!entry.attachments?.length&&<BoardUpdateAttachmentList files={entry.attachments} onDownload={props.downloadAttachment}/>}
                  {entry.social&&props.social&&<BoardUpdateSocial id={entry.id} summary={entry.social} callbacks={{...props.social,mentionDirectory:snapshot.mentionsEnabled?props.social.mentionDirectory:undefined}} focusReply={entry.focusReply} scheduling={props.scheduling} boardId={props.boardId} itemId={props.itemId} loadRichEditor={props.loadRichEditor} downloadAttachment={props.downloadAttachment} canPost={canPost} authorNames={props.authorNames} actorId={props.actorId} current={props.current} onSummary={(result,fields)=>mergeSocial(entry.id,result,fields)}/>}
                  {props.scheduling&&props.boardId&&props.itemId&&<div className="bu-card-reminder"><BoardScheduleCreate kind="reminder" callbacks={props.scheduling} build={(id,dueAt)=>({id,dueAt,boardId:props.boardId!,itemId:props.itemId!,kind:"reminder",targetUpdateId:entry.id,body:null,richContent:null,recipients:[]})} onReceipt={()=>setScheduleRevision(n=>n+1)}/></div>}
                  {checkFeedback?.id===entry.id&&<p role="status" className="bu-feedback">{checkFeedback.message}</p>}
                </li>;
              })}</ol>
  ):null,[snapshot,visibleEntries,props,focusEntry?.id,canPost,busy,historyBusy,managementBusy,checkBusy,checkUncertain,checkFeedback,toggle,manage,applyManagement,mergeSocial,openAnnotatedFile]);

  return <>
    {!expanded&&<div role="separator" className="bu-resize-handle" aria-label="Resize item workspace" aria-orientation="vertical" tabIndex={0}
      aria-valuemin={420} aria-valuemax={Math.max(420,Math.min(1100,window.innerWidth-48))} aria-valuenow={drawerWidth??Math.min(700,Math.max(540,Math.round(window.innerWidth*.52)))}
      onPointerDown={event=>{event.preventDefault();event.currentTarget.focus();event.currentTarget.setPointerCapture(event.pointerId);drag.current={x:event.clientX,width:event.currentTarget.parentElement!.getBoundingClientRect().width};}}
      onPointerMove={event=>{if(drag.current)resize(drag.current.width+drag.current.x-event.clientX);}}
      onPointerUp={()=>{drag.current=null;}} onPointerCancel={()=>{drag.current=null;}} onLostPointerCapture={()=>{drag.current=null;}}
      onKeyDown={event=>{if(event.key==="ArrowLeft"||event.key==="ArrowRight"){event.preventDefault();resize(event.currentTarget.parentElement!.getBoundingClientRect().width+(event.key==="ArrowLeft"?40:-40));}}}/>}
    <header className="bu-header">
      <button ref={closeButton} type="button" className="bu-icon" aria-label="Close item updates" onClick={props.close}><X size={20} aria-hidden="true" /></button>
      <h2 id="board-updates-title">{props.title}</h2>
      <button type="button" className="bu-icon bu-expand" aria-label={expanded ? "Restore side panel" : "Expand updates"} aria-pressed={expanded} onClick={() => {
        props.expand(!expanded); setExpanded(!expanded);
      }}>{expanded ? <Minimize2 size={19} aria-hidden="true" /> : <Maximize2 size={19} aria-hidden="true" />}</button>
    </header>
    <nav className="bu-tabs" aria-label="Item views">
      <span className="bu-tab-with-menu">
       <button type="button" aria-pressed={tab === "updates"} onClick={() => setTab("updates")}><MessageCircle size={17} aria-hidden="true" /> Updates{verified && <span className="bu-tab-count">{countLabel(snapshot)}</span>}</button>
       {managementAvailable&&<button type="button" className="bu-tab-menu-button" aria-label="Updates view options" aria-haspopup="menu" aria-expanded={historyMenu}
        onClick={()=>setHistoryMenu(open=>!open)}><MoreHorizontal size={16} aria-hidden="true"/></button>}
       {managementAvailable&&historyMenu&&<div className="bu-tab-menu" data-aps-dark-skip="" role="menu" aria-label="Show updates">
        <button type="button" role="menuitemradio" aria-checked={!savedOnly} disabled={busy||scheduleLocked||historyBusy||managementBusy||!!checkBusy||uncertain}
         onClick={()=>{setHistoryMenu(false);setTab("updates");setSavedOnly(false);}}>All updates</button>
        <button type="button" role="menuitemradio" aria-checked={savedOnly} disabled={busy||scheduleLocked||historyBusy||managementBusy||!!checkBusy||uncertain}
         onClick={()=>{setHistoryMenu(false);setTab("updates");if(richDraft)initialRichDocument.current=richDraft.document;setSavedOnly(true);}}>Bookmarked updates</button>
       </div>}
      </span>
      <button type="button" aria-pressed={tab === "files"} onClick={() => {setWorkspaceTab("files");setTab("files");}}><Files size={17} aria-hidden="true"/> Files</button>
      <button type="button" aria-pressed={tab === "activity"} onClick={() => {setWorkspaceTab("activity");setTab("activity");}}><Activity size={17} aria-hidden="true"/> Activity Log</button>
      <button type="button" aria-pressed={tab === "details"} onClick={() => setTab("details")}><ArrowUpRight size={17} aria-hidden="true" /> Item details</button>
    </nav>
    {(props.scheduling||props.subscribeItem&&typeof snapshot?.itemSubscription==="boolean")&&<div className="bu-schedule-strip">
      {props.scheduling&&<button type="button" className="bu-secondary" aria-pressed={tab==="scheduled"} disabled={scheduleLocked} onClick={()=>setTab(tab==="scheduled"?"updates":"scheduled")}>Scheduled &amp; reminders</button>}
      {props.subscribeItem&&typeof snapshot?.itemSubscription==="boolean"&&<button type="button" className="bu-secondary" aria-pressed={snapshot.itemSubscription} disabled={subscriptionBusy||busy||historyBusy||managementBusy} onClick={()=>void changeSubscription(!snapshot.itemSubscription)}>{snapshot.itemSubscription?<BellOff size={16}/>:<Bell size={16}/>} {snapshot.itemSubscription?"Unfollow item":"Follow item"}</button>}
      {subscriptionFeedback&&<span className="bu-feedback" role="status">{subscriptionFeedback}</span>}
    </div>}
    <div className="bu-scroll" ref={scrollRef} data-board-updates-scroll>
      {tab==="scheduled"&&props.scheduling&&<BoardScheduleList callbacks={props.scheduling} openUpdate={props.openUpdate} refreshKey={scheduleRevision}/>}
      {workspaceTab&&<BoardItemWorkspaceTabs target={fileTarget} tab={workspaceTab} visible={tab==="files"||tab==="activity"} load={props.loadWorkspace} upload={props.uploadWorkspaceFiles} comments={props.fileComments?{...props.fileComments,onChanged:()=>setAttempt(value=>value+1)}:undefined}
       read={files=>props.readWorkspaceFiles(files.map(file=>{const known=visibleEntries.flatMap(row=>row.attachments??[]).find(row=>row.id===file.id&&row.storagePath===file.storagePath&&row.sizeBytes===file.sizeBytes);return known&&!file.sha256?{...file,sha256:known.sha256}:file;}))}
       current={props.current} canEdit={props.canEdit} openUpdate={props.openUpdate&&props.boardId&&props.itemId?id=>props.openUpdate!(props.boardId!,props.itemId!,id):undefined}/>}
      <section aria-label="Item details" hidden={tab !== "details"}>
        <dl className="bu-details">{props.details.map(detail => <div key={detail.label}><dt>{detail.label}</dt><dd>{detail.value}</dd></div>)}</dl>
        {props.notes && <div className="bu-notes"><h3>Notes</h3><p>{props.notes}</p></div>}
      </section>
      <section aria-label="Item updates" hidden={tab !== "updates"}>
        {readError ? <div className="bu-state" role="status"><h3>Updates could not be loaded</h3><p>Check the connection and retry.</p><button className="bu-secondary" type="button" onClick={() => setAttempt(value => value + 1)}>Retry</button></div>
          : !snapshot ? <div className="bu-state" role="status" aria-live="polite"><span className="bu-skeleton" aria-hidden="true"/><p>Loading signed updates…</p></div>
          : !verified ? <div className="bu-state"><h3>Updates unavailable</h3><p>Signed updates are not available for this item.</p></div>
          : <>
            {canPost && !savedOnly ? <form className="bu-composer" onSubmit={submit} aria-label="New update">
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
                <textarea ref={plainEditor} onClick={()=>{if(snapshot.richEnabled)enableFormatting();}} id="board-update-body" name="body" value={draft} placeholder="Write an update and mention others with @" readOnly={busy || uncertain || scheduleLocked} onChange={event=>{const value=event.target.value;if(snapshot.mentionsEnabled&&/(^|\s)@$/.test(value)&&!draft.endsWith("@")){setDraft(value.slice(0,-1));setMentionTrigger(n=>n+1);}else setDraft(value);}} maxLength={BOARD_UPDATE_TEXT_LIMIT*2}/>
              </>}
              {(!formatMode||snapshot.mentionsEnabled&&props.mentionDirectory||snapshot.attachmentsEnabled)&&<div className="bu-composer-tools" role="group" aria-label="Update composer tools">
              {!formatMode&&snapshot.richEnabled&&<button type="button" className="bu-secondary bu-format-trigger" title="Format update" onClick={enableFormatting} disabled={busy||uncertain||scheduleLocked}><TextCursorInput size={16} aria-hidden="true"/><span className="bu-tool-label">Format update</span></button>}
              {!formatMode&&<BoardUpdateEmojiPicker disabled={busy||uncertain||scheduleLocked} label="Update emojis" choose={emoji=>{
                const start=plainEditor.current?.selectionStart??draft.length,end=plainEditor.current?.selectionEnd??start;
                setDraft(draft.slice(0,start)+emoji+draft.slice(end));
                requestAnimationFrame(()=>{plainEditor.current?.focus();plainEditor.current?.setSelectionRange(start+emoji.length,start+emoji.length);});
              }}/>}
              {snapshot.mentionsEnabled&&props.mentionDirectory&&<BoardMentionPicker people={mentions} onChange={setMentions} find={props.mentionDirectory} disabled={busy||uncertain||scheduleLocked} trigger={mentionTrigger}/>}
              {snapshot.attachmentsEnabled&&<BoardUpdateAttachmentPicker files={selectedFiles} busy={busy||uncertain||scheduleLocked||attachmentCleanupBusy} progress={uploadProgress} onChoose={chooseAttachments} onRemove={id=>void removeAttachment(id)}/>}
              </div>}
              {attachmentError&&<p role="alert" className="bu-feedback">{attachmentError}</p>}
              <div className="bu-composer-footer">
                {draftLength>42000&&<span className="bu-counter" role={draftLength > BOARD_UPDATE_TEXT_LIMIT ? "alert" : undefined}>{draftLength.toLocaleString("en-PH")} / 46,000{draftLength > BOARD_UPDATE_TEXT_LIMIT ? " — reduce to 46,000 characters" : ""}</span>}
                <button className="bu-primary" type="submit" disabled={busy || scheduleLocked || historyBusy || managementBusy || (uncertain&&!selectedFiles.length&&!mentions.length) || attachmentCleanupBusy || !!checkBusy || !canSubmit}>{busy ? "Posting…" : uncertain&&(selectedFiles.length||mentions.length) ? "Retry same post" : "Update"}</button>
                {props.scheduling&&props.boardId&&props.itemId&&<div className="bu-composer-scheduling">
                <BoardScheduleCreate kind="post" callbacks={props.scheduling} disabled={busy||uncertain||attachmentCleanupBusy||(!props.scheduling.mediaEnabled&&!!selectedFiles.length)||(!canSubmit&&!scheduleLocked)}
                  onLock={setScheduleLocked} build={(id,dueAt)=>({id,dueAt,boardId:props.boardId!,itemId:props.itemId!,kind:"post",targetUpdateId:null,body:formatMode&&richDraft?richDraft.plainText:draft.trim()||"Attached files ("+selectedFiles.length+")",richContent:formatMode&&richDraft?{version:1,document:richDraft.document}:null,recipients:mentions.map(person=>person.id),...(selectedFiles.length?{selectedFiles:[...selectedFiles]}:{})})}
                  onReceipt={()=>{const abandoned=requestId.current;if(abandoned&&stagedMayExist.current&&safeToClean.current)void props.cleanupAttachments(abandoned).catch(()=>{if(props.current())setFeedback("Update scheduled; previous abandoned upload cleanup could not be verified.");});setDraft("");setFormatMode(false);setRichDraft(null);setRichError("");setMentions([]);setLinkApply(null);setSelectedFiles([]);selectedRef.current=[];setUploadProgress(undefined);requestId.current=null;stagedMayExist.current=false;safeToClean.current=false;setFeedback("Update scheduled.");setScheduleRevision(n=>n+1);}}/>
                {!!selectedFiles.length&&!props.scheduling.mediaEnabled&&<small>Post attachments now; scheduled media is not available.</small>}
              </div>}
              </div>
              {feedback && <p className="bu-feedback" role="status" aria-live="polite">{feedback}</p>}
            </form> : !canPost?<p className="bu-view-only">You can view updates in this board.</p>:null}
            {snapshot.hasMore && !snapshot.paged && <p className="bu-window">Showing the latest 50 updates. Earlier history is not available yet.</p>}
            {focusError&&!savedOnly&&<p role="status" className="bu-feedback">Linked update could not be opened. The signed item history is available below.</p>}
            {focusEntry&&!savedOnly&&<p className="bu-view-only">Linked update is highlighted first.</p>}
            {visibleEntries.length === 0 ? <div className="bu-state bu-empty"><div className="bu-empty-icon"><MessageCircle size={34} aria-hidden="true"/></div><h3>{savedOnly?"No bookmarked updates":"No updates yet"}</h3><p>{savedOnly?"Bookmark an update to find it here.":canPost ? "Share progress, mention a teammate, or upload a file to get things moving" : "No updates have been posted on this item."}</p></div> :
              historyCards}
            {snapshot.paged && snapshot.hasMore && <div className="bu-state">
              <button className="bu-secondary" type="button" disabled={historyBusy || busy || managementBusy || !!checkBusy} onClick={loadEarlier}>{historyBusy ? "Loading earlier updates…" : historyError ? "Retry earlier updates" : "Load earlier updates"}</button>
              {historyError && <p role="status">Earlier updates could not be loaded. Your current history and draft are unchanged.</p>}
            </div>}
          </>}
      </section>
    </div>
  </>;
}
