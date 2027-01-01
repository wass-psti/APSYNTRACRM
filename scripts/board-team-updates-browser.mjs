/** CP-BOARD-UPDATES-01A actual entry/lazy React host; synthetic transport, no production writes. */
import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {unzipSync,strFromU8} from 'fflate';
const root='http://127.0.0.1:9780';
const board='11111111-1111-4111-8111-111111111111',item='22222222-2222-4222-8222-222222222222',actor='33333333-3333-4333-8333-333333333333';
const app=await readFile('frontend/app.js','utf8');
const countSource=app.slice(app.indexOf('const boardUpdateCounts=new WeakMap()'),app.indexOf('function groupRows('));
const drawerSource=app.slice(app.indexOf('let boardUpdatesScope=null;'),app.indexOf('async function openBoardItemDetails(')).replace("throw Object.assign(new Error(error?.message||'Attachment upload could not be verified.')","window.stageError=error?.message;throw Object.assign(new Error(error?.message||'Attachment upload could not be verified.')");
const fixture=`
import {recallUpdateCounts,keepUpdateCounts} from './board/presentation/update-count-cache.js';
import {validUuid} from './data.js';
import {FORM_DISMISS_EVENT} from './form-dismissal.js';
import {ApiError} from './session.js';
import {boardUpdateLinkHash,boardItemLinkHash,parseBoardItemLink} from './board/collaboration/board-update-link.js';
import {rowUpdatesTip,teamBoardChecklistRing} from './board/presentation/team-board-controls.js';
const profileAvatarClient={signedUrl:async()=>{throw Error('No fixture picture');}};
const rowActions=[];let toastText='';
const showUndoToast=message=>{toastText=message;document.querySelectorAll('.fixture-toast').forEach(node=>node.remove());const node=document.createElement('output');node.className='fixture-toast';node.textContent=message;document.body.append(node);};
const e=value=>String(value??'');
const toast=showUndoToast,notice=error=>showUndoToast(error.message);
const rowsBoardEligible=()=>true,rowsCanEdit=()=>state.edit,rowsItemLabel=()=>'Board name';let rowsBusy=false;
const runRowsBarAction=async(action,_anchor,id)=>{rowActions.push([action,id]);};
const boardRowsExportExtras=async()=>({updates:[]}),workbookXlsx=()=>new Uint8Array();
const boardId='${board}',itemId='${item}',actorId='${actor}',workspaceId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const root=document.querySelector('#app');
const auth={userId:actorId,isSignedIn:true,token:async()=> 'fixture-token'};
const state={boardId,tab:'items',view:'board',context:{workspace_id:workspaceId,user_id:actorId},edit:true,
 board:{board:{id:boardId,workspace_id:workspaceId},items:[{id:itemId,title:'Original item',status:'Planned',notes:'Existing notes'}],groups:[],members:[{user_id:actorId,display_name:'Fixture Owner'}]}};
let modal=null,routeSerial=0;
function hideModal(){if(modal){modal.dispatchEvent(new Event(FORM_DISMISS_EVENT));modal.remove();modal=null;}}
function activeBoardLayout(){return state.view==='board'?{}:null;}
function usesTeamBoardDesign(){return true;}
function boardHistoryAuthorized(s){return state.view==='board'&&state.boardId===s.boardId&&auth.userId===s.userId;}
function canManuallyEditBoard(){return state.edit;}
function prepareBoardInlineReact(){return import('./board/inline/ui/generated/board-inline-react-host.js');}
let directFiles=[],directWrites=0,directCommits=0,directReceipts=new Map();
let workspaceReads=0,scheduleCalls=0,scheduleCommits=0,scheduleRows=[],feedReads=0,feedSubscribed=true,m9Enabled=false,itemFollowing=true,itemFollowWrites=0,marked=new Set(),mediaLost=true,cleanedSchedules=new Set();
let reads=0,writes=0,batches=0,allowed=true,failRead=false,failWrite=false,paged=false,failEarlier=false,richMode=false,richWrites=0,toggles=0,filesMode=false,filePostWrites=0,filePostCommits=0,requestReceipt=null;
let managementReads=[];
let directoryMode=false,directoryReads=0;const members=new Set([actorId]);
let mentionMode=false,mentionCalls=0,mentionPosts=0,managementMode=false,managementCalls=0,managementCommits=0,pinId=null,bookmarks=new Set(),loseManagement=false;
const mentionPerson={id:"88888888-8888-4888-8888-888888888888",label:"Fixture Recipient"};
let richReplyMode=false,richReplyReceipt=null,richReplyWrites=0,richReplyCommits=0;
let socialMode=false,threadReads=0,replyWrites=0,replyCommits=0,replyReceipt=null,reactWrites=0,seenBatches=[];
const summary={replyCount:0,reactions:{},myReaction:null,seenCount:0,seenByMe:false};
let history=[{boardId,itemId,id:'1',authorId:actorId,body:'Existing <b>literal</b> update',createdAt:new Date().toISOString()}];
const db={allowed:async(_id,capability)=>{await new Promise(r=>setTimeout(r,180));return allowed&&(capability==='view'||state.edit);},
 rpc:async(name,args)=>{
 if(name==='wm_board_update_schedule_list_v2'||name==='wm_board_update_schedule_list_v1')return {workspaceId,userId:actorId,items:scheduleRows.filter(x=>x.status!=='cancelled'),hasMore:false};
 if(name==='wm_board_schedule_pending_files_v1'){
  const prior=scheduleRows.find(x=>x.id===args.p_request_id);
  if(!prior||prior.status!=='cancelled'||cleanedSchedules.has(prior.id))return [];
  cleanedSchedules.add(prior.id);return (prior.attachments||[]).map(x=>x.storagePath);
 }
 if(name==='wm_board_update_schedule_v1'||name==='wm_board_update_schedule_media_v1'||name==='wm_board_update_reply_schedule_v1'){
  scheduleCalls++;const prior=scheduleRows.find(x=>x.id===args.p_id);
  if(args.p_action==='create'){
   if(prior)return prior;
   const row={id:args.p_id,workspaceId,actorId,boardId,itemId,kind:args.p_kind,targetUpdateId:args.p_update_id,body:args.p_body,richContent:args.p_rich_content,recipients:args.p_recipients,dueAt:args.p_due_at,status:'pending',revision:'1',deliveredAt:null,postedUpdateId:null,readAt:null,failure:null,boardName:'Fixture board',itemTitle:'Original item'};
   if(name==='wm_board_update_reply_schedule_v1'){row.teamIds=args.p_teams;row.postedReplyId=null;}
   if(name==='wm_board_update_schedule_media_v1'||name==='wm_board_update_reply_schedule_v1')row.attachments=args.p_files.map(file=>({...file,id:file.storagePath.slice(-36)}));
   scheduleRows.push(row);scheduleCommits++;if(scheduleCommits===1)throw Error('Lost schedule response');
   if(name==='wm_board_update_schedule_media_v1'&&mediaLost){mediaLost=false;throw Error('Lost media schedule response');}return row;
  }
  if(!prior)throw Error('Missing schedule');
  if(args.p_action==='cancel'){if(prior.status!=='cancelled'){prior.status='cancelled';prior.revision=String(Number(prior.revision)+1);scheduleCommits++;}return prior;}
  if(args.p_action==='edit'){prior.dueAt=args.p_due_at;prior.body=args.p_body;prior.richContent=args.p_rich_content;if(name==='wm_board_update_schedule_media_v1')prior.attachments=args.p_files.map(file=>({...file,id:file.storagePath.slice(-36)}));prior.revision=String(Number(prior.revision)+1);scheduleCommits++;return prior;}
 }
 if(name==='wm_board_update_feed_v2'){
  feedReads++;const all=history.map(x=>({...x,boardId,itemId,authorId:actorId,boardName:'Fixture board',itemTitle:'Original item',
   authorName:'Fixture Owner',updatedAt:x.updatedAt||x.createdAt,richContent:x.richContent||null,attachments:x.attachments||[],mentions:x.mentions||[],
   social:{...summary},canPost:state.edit,read:marked.has(x.id),mentioned:false,bookmarked:bookmarks.has(x.id),...(m9Enabled?{itemSubscription:itemFollowing}:{})}));
  const unreadCount=String(all.filter(x=>!x.read).length),filtered=all.filter(x=>args.p_filter==='unread'?!x.read:args.p_filter==='subscribed'?(m9Enabled?itemFollowing:feedSubscribed):args.p_filter==='bookmarked'?x.bookmarked:args.p_filter==='mentioned'?x.mentioned:true);
  const rows=filtered.filter(x=>!args.p_before_id||BigInt(x.id)<BigInt(args.p_before_id));
  return {workspaceId,userId:actorId,filter:args.p_filter,boardId:args.p_board_id,items:rows.slice(0,50),hasMore:rows.length>50,
   ...(m9Enabled?{feedBadge:{workspaceId,userId:actorId,unreadCount:itemFollowing?unreadCount:'0',asOf:new Date().toISOString()}}:{}),boardAuthors:{[boardId]:{[actorId]:'Fixture Owner'}},boards:[{id:boardId,name:'Fixture board',subscribed:feedSubscribed,unreadCount}],unreadCount,filterUnreadCount:String(filtered.filter(x=>!x.read).length),cutoffAt:new Date().toISOString(),cutoffId:all.reduce((max,row)=>BigInt(row.id)>max?BigInt(row.id):max,0n).toString()};
 }
 if(name==='wm_board_item_feed_subscription_v1'){itemFollowWrites++;itemFollowing=args.p_subscribed;return {workspaceId,userId:actorId,boardId,itemId,subscribed:itemFollowing,feedBadge:{workspaceId,userId:actorId,unreadCount:itemFollowing?String(history.filter(x=>!marked.has(x.id)).length):'0',asOf:new Date().toISOString()}};}
 if(name==='wm_board_feed_subscription_v1'){feedSubscribed=args.p_subscribed;return {workspaceId,userId:actorId,boardId,subscribed:feedSubscribed};}
 if(name==='wm_board_feed_mark_all_v1'){const eligible=history.filter(x=>!marked.has(x.id)&&(!args.p_board_id||args.p_board_id===boardId)&&Date.parse(x.createdAt)<=Date.parse(args.p_cutoff_at)&&BigInt(x.id)<=BigInt(args.p_cutoff_id)&&(args.p_filter==='subscribed'?(m9Enabled?itemFollowing:feedSubscribed):args.p_filter==='bookmarked'?bookmarks.has(x.id):args.p_filter==='mentioned'?false:true));eligible.forEach(x=>marked.add(x.id));return {workspaceId,userId:actorId,filter:args.p_filter,boardId:args.p_board_id,markedCount:String(eligible.length)};}
 if(name==='wm_board_update_feed_v1'){
  feedReads++;let rows=history.map(x=>({id:x.id,boardId,itemId,authorId:actorId,boardName:'Fixture board',itemTitle:'Original item',body:x.body,authorName:'Fixture Owner',createdAt:x.createdAt,read:marked.has(x.id),mentioned:false,bookmarked:false}));
  if(args.p_filter==='unread')rows=rows.filter(x=>!x.read);return {workspaceId,userId:actorId,filter:args.p_filter,items:rows.slice(0,50),hasMore:rows.length>50};
 }
 if(name==='wm_board_update_feed_mark_v1'){if(args.p_read)marked.add(args.p_update_id);else marked.delete(args.p_update_id);return {workspaceId,userId:actorId,id:args.p_update_id,read:args.p_read};}
 if(name==='wm_board_item_workspace_v2'){
  if(args.p_board_id!==boardId||args.p_item_id!==itemId||!allowed)throw Error('Invalid item workspace');
  workspaceReads++;return {boardId,itemId,canAttach:state.edit,files:[{id:'99999999-9999-4999-8999-999999999999',file_name:'legacy-proof.txt',storage_path:boardId+'/'+itemId+'/legacy-proof.txt',size_bytes:12,mime_type:'text/plain',author_name:'Fixture Owner',created_at:'2026-12-23T01:00:00Z'},...directFiles],activity:[{id:'1',event_type:'item.cell_updated',column_name:'Status',message:'Updated fixture status',actor_id:actorId,actor_name:'Fixture Owner',created_at:'2026-12-23T01:00:00Z'},{id:'2',event_type:'item.created',message:'Fixture created',actor_name:'Fixture Reviewer',created_at:'2026-12-23T00:00:00Z'}]};
 }
 if(name==='wm_board_item_upload_files_v1'){
  directWrites++;if(!state.edit)throw Error('Denied');
  if(directReceipts.has(args.p_request_id))return directReceipts.get(args.p_request_id);
  const files=args.p_files.map(file=>({...file,id:crypto.randomUUID()}));
  for(const file of files)directFiles.push({id:file.id,file_name:file.fileName,storage_path:file.storagePath,size_bytes:file.sizeBytes,mime_type:file.mimeType,sha256:file.sha256,author_name:'Fixture Owner',created_at:'2026-12-24T01:00:00Z'});
  const receipt={boardId,itemId,files};directReceipts.set(args.p_request_id,receipt);directCommits++;throw Error('Lost direct upload receipt');
 }
 if(name==='wm_board_mention_directory_v2'){
  if(!directoryMode)throw Object.assign(Error('rolling directory'),{code:'PGRST202'});
  directoryReads++;return {boardId,itemId,canEdit:state.edit,itemMembers:[...members],people:[{id:actorId,label:'Fixture Owner',title:'Admin',avatarPath:null,self:true},{...mentionPerson,title:'Accountant',avatarPath:null,self:false}]};
 }
 if(name==='wm_board_item_member_set_v1'){if(args.p_member)members.add(args.p_user_id);else members.delete(args.p_user_id);return {boardId,itemId,userId:args.p_user_id,member:args.p_member,itemMembers:[...members]};}
 if(name==='wm_board_item_update_counts_v1'){batches++;let done=0,total=0;const walk=node=>{if(node?.type==='taskItem'){total++;if(node.attrs.checked)done++;}node?.content?.forEach(walk);};history.forEach(row=>walk(row.richContent?.document));
  return {boardId,counts:args.p_item_ids.map(itemId=>({itemId,count:String(history.length),latestCreatedAt:history[0]?.createdAt??null,checklist:{done,total}}))};}
 if(name==='wm_board_item_updates_page_v6'){
  if(!managementMode)throw Object.assign(Error('rolling M4 migration'),{code:'PGRST202'});
  managementReads.push(args.p_saved_only);
  const decorate=row=>({...row,management:{pinned:row.id===pinId,bookmarked:bookmarks.has(row.id),canEdit:state.edit&&row.authorId===actorId,canDelete:state.edit,canPin:state.edit},mentions:row.mentions||[],social:summary});
  const eligible=history.filter(row=>(!args.p_saved_only||bookmarks.has(row.id))&&(!args.p_before_id||Number(row.id)<Number(args.p_before_id)));
  return {boardId,itemId,richEnabled:true,attachmentsEnabled:true,socialEnabled:true,mentionsEnabled:true,managementEnabled:true,...(m9Enabled?{itemSubscription:itemFollowing}:{}),savedOnly:args.p_saved_only,canPost:state.edit,hasMore:eligible.length>50,totalCount:String(history.length),updates:eligible.slice(0,50).map(decorate),pinnedUpdate:!args.p_saved_only&&!args.p_before_id&&pinId?decorate(history.find(row=>row.id===pinId)):null};
 }
 if(name==='wm_board_update_manage_v1'){
  managementCalls++;const row=history.find(row=>row.id===args.p_update_id);
  if(!row&&args.p_action==='delete')return {boardId,itemId,id:args.p_update_id,deleted:true};
  if(args.p_action==='edit'&&row.body!==args.p_body){row.body=args.p_body;row.richContent=args.p_rich_content;row.updatedAt='2026-12-23T08:01:00Z';managementCommits++;}
  if(args.p_action==='pin'&&((pinId===row.id)!==args.p_desired)){pinId=args.p_desired?row.id:null;managementCommits++;}
  if(args.p_action==='bookmark'&&(bookmarks.has(row.id)!==args.p_desired)){if(args.p_desired)bookmarks.add(row.id);else bookmarks.delete(row.id);managementCommits++;}
  if(args.p_action==='delete'){history=history.filter(x=>x!==row);bookmarks.delete(row.id);if(pinId===row.id)pinId=null;managementCommits++;return {boardId,itemId,id:row.id,deleted:true};}
  if(loseManagement){loseManagement=false;throw Error('Lost management response');}
  return {...row,mentions:row.mentions||[],social:summary,management:{pinned:pinId===row.id,bookmarked:bookmarks.has(row.id),canEdit:state.edit,canDelete:state.edit,canPin:state.edit}};
 }
 if(name==='wm_board_item_updates_page_v5'){
  if(!mentionMode)throw Object.assign(Error('rolling mentions migration'),{code:'PGRST202'});
  reads++;return {boardId,itemId,richEnabled:true,attachmentsEnabled:true,socialEnabled:true,mentionsEnabled:true,canPost:state.edit,hasMore:history.length>50,totalCount:String(history.length),updates:history.slice(0,50).map(row=>({...row,mentions:row.mentions||[],social:row.id===history[0].id?summary:{replyCount:0,reactions:{},myReaction:null,seenCount:0,seenByMe:false}}))};
 }
 if(name==='wm_board_update_thread_page_v3'){
  if(!richReplyMode)throw Object.assign(Error('rolling rich reply migration'),{code:'PGRST202'});
  return {boardId,itemId,updateId:args.p_update_id,replies:richReplyReceipt?[richReplyReceipt.reply]:[],hasMore:false,social:{...summary,replyCount:richReplyReceipt?1:0},richRepliesEnabled:true,scheduledRepliesEnabled:true};
 }
 if(name==='wm_board_reply_mention_directory_v1')return {boardId,itemId,people:[mentionPerson],teams:[{id:'99999999-9999-4999-8999-999999999998',label:'Fixture Team'}]};
 if(name==='wm_board_update_reply_rich_v1'){
  richReplyWrites++;if(richReplyReceipt){if(richReplyReceipt.request!==args.p_request_id)throw Error('Reply identity changed');return richReplyReceipt.result;}
  const reply={id:'77777777-7777-4777-8777-777777777779',authorId:actorId,body:args.p_body,createdAt:'2026-12-23T05:00:00Z',richContent:args.p_rich_content,attachments:args.p_files.map((file,index)=>({...file,id:'77777777-7777-4777-8777-'+String(8+index).padStart(12,'0')})),mentions:[mentionPerson],teams:[{id:args.p_teams[0],label:'Fixture Team'}]};
  const result={boardId,itemId,updateId:args.p_update_id,reply,social:{...summary,replyCount:1}};
  richReplyReceipt={request:args.p_request_id,reply,result};richReplyCommits++;throw Error('Lost rich reply receipt');
 }
 if(name==='wm_board_update_thread_page_v2')throw Object.assign(Error('rolling mention thread'),{code:'PGRST202'});
 if(name==='wm_board_update_mention_directory_v1'){mentionCalls++;return {boardId,itemId,people:[mentionPerson]};}
 if(name==='wm_board_update_post_mentions_v1'){mentionPosts++;if(args.p_recipients.length!==1||args.p_recipients[0]!==mentionPerson.id)throw Error('Wrong recipient');
  const row={boardId,itemId,id:'105',authorId:actorId,body:args.p_body,richContent:args.p_rich_content,createdAt:'2026-12-23T06:00:00Z',updatedAt:'2026-12-23T06:00:00Z',attachments:[],mentions:[mentionPerson],social:summary};
  history=[row,...history];return row;
 }
 if(name==='wm_board_item_updates_page_v4'){
  if(!socialMode)throw Object.assign(Error('rolling M3 migration'),{code:'PGRST202'});
  reads++;return {boardId,itemId,richEnabled:true,attachmentsEnabled:true,socialEnabled:true,canPost:state.edit,hasMore:history.length>50,totalCount:String(history.length),updates:history.slice(0,50).map(row=>({...row,social:row.id===history[0].id?summary:{replyCount:0,reactions:{},myReaction:null,seenCount:0,seenByMe:false}}))};
 }
 if(name==='wm_board_update_thread_page_v1'){threadReads++;return {boardId,itemId,updateId:args.p_update_id,replies:replyReceipt?[replyReceipt.reply]:[],hasMore:false,social:summary};}
 if(name==='wm_board_update_reply_post_v1'){
  replyWrites++;if(replyReceipt){if(replyReceipt.request!==args.p_request_id)throw Error('Reply identity changed');return {boardId,itemId,updateId:args.p_update_id,reply:replyReceipt.reply,social:summary};}
  replyReceipt={request:args.p_request_id,reply:{id:'77777777-7777-4777-8777-777777777777',authorId:actorId,body:args.p_body,createdAt:'2026-12-23T05:00:00Z'}};replyCommits++;summary.replyCount=1;throw Error('Lost reply response');
 }
 if(name==='wm_board_update_reaction_set_v1'){reactWrites++;summary.myReaction=args.p_reaction;summary.reactions=args.p_reaction?{[args.p_reaction]:1}:{};return {boardId,itemId,updateId:args.p_update_id,social:summary};}
 if(name==='wm_board_update_seen_batch_v2'){seenBatches.push(args.p_update_ids);summary.seenByMe=true;summary.seenCount=1;return {boardId,itemId,updates:args.p_update_ids.map(id=>({id,social:{...summary}}))};}
 if(name==='wm_board_item_updates_page_v3'){
  if(!filesMode)throw Object.assign(Error('rolling M2B migration'),{code:'PGRST202'});
  reads++;const eligible=history.filter(row=>!args.p_before_id||Number(row.id)<Number(args.p_before_id));
  return {boardId,itemId,richEnabled:true,attachmentsEnabled:true,canPost:state.edit,hasMore:eligible.length>50,totalCount:String(history.length),updates:eligible.slice(0,50)};
 }
 if(name==='wm_board_item_update_post_files_v1'){
  filePostWrites++;
  if(requestReceipt){if(args.p_request_id!==requestReceipt.requestId)throw Error('Request identity changed');return requestReceipt.result;}
  const result={boardId,itemId,id:'104',authorId:actorId,body:args.p_body||'Attached files ('+args.p_files.length+')',richContent:args.p_rich_content,
   createdAt:'2026-12-23T04:00:00Z',updatedAt:'2026-12-23T04:00:00Z',
   attachments:args.p_files.map((file,index)=>({...file,id:'55555555-5555-4555-8555-55555555555'+index}))};
  history=[result,...history];filePostCommits++;requestReceipt={requestId:args.p_request_id,result};throw Error('fixture committed response lost');
 }
 if(name==='wm_board_item_updates_page_v2'){
  if(!richMode)throw Object.assign(Error('rolling M2 migration'),{code:'PGRST202'});
  reads++;
  const eligible=history.filter(row=>!args.p_before_id||Number(row.id)<Number(args.p_before_id));
  return {boardId,itemId,richEnabled:true,canPost:state.edit,hasMore:eligible.length>50,totalCount:String(history.length),updates:eligible.slice(0,50)};
 }
 if(name==='wm_board_item_rich_update_post_v1'){
  richWrites++;if(failWrite)throw Error('uncertain');
  const result={boardId,itemId,id:'103',authorId:actorId,body:args.p_body,richContent:args.p_rich_content,createdAt:'2026-12-23T02:00:00Z',updatedAt:'2026-12-23T02:00:00Z'};
  history=[result,...history];return result;
 }
 if(name==='wm_board_item_update_checklist_v1'){
  toggles++;const original=history.find(row=>row.id===args.p_update_id);
  const next=structuredClone(original);let task=next.richContent.document;for(const index of args.p_path)task=task.content[index];task.attrs.checked=args.p_checked;next.updatedAt='2026-12-23T03:00:00Z';
  history=history.map(row=>row.id===next.id?next:row);return next;
 }
 if(name==='wm_board_item_updates_page_v1'){
  if(!paged)throw Object.assign(Error('rolling migration'),{code:'PGRST202'});
  reads++;if(args.p_before_id&&failEarlier)throw Error('history network failure');
  const bound=args.p_before_id?Number(args.p_before_id):Infinity;
  const eligible=history.filter(row=>Number(row.id)<bound);
  return {boardId,itemId,canPost:state.edit,hasMore:eligible.length>50,totalCount:String(history.length),updates:eligible.slice(0,50)};
 }
 if(name==='wm_r142_item_updates_read_v1'){reads++;if(failRead)throw Error('read');await new Promise(r=>setTimeout(r,150));return {boardId,itemId,canPost:state.edit,hasMore:false,updates:history};}
 if(name==='wm_r142_item_update_post_v1'){writes++;if(failWrite)throw Error('uncertain');const result={boardId,itemId,id:String(writes+1),authorId:actorId,body:args.p_body,createdAt:'2026-12-23T02:00:00Z'};history=[result,...history];return result;}
 throw Error('Unexpected RPC '+name);}};
${countSource}
${drawerSource}
window.fixture={state,rowActions,toast:()=>toastText,directory:()=>{directoryMode=true;},directoryReads:()=>directoryReads,seedPerformance:(count,paragraphs)=>{managementMode=true;richMode=true;history=Array.from({length:count},(_,index)=>{
 const texts=Array.from({length:paragraphs},(_,p)=>"Historical performance fixture "+index+" paragraph "+p+" with formatted persisted details.");
 const body=texts.join("\\n"),richContent={version:1,document:{type:"doc",content:texts.map(text=>({type:"paragraph",content:[{type:"text",text,marks:[{type:"bold"}]}]}))}};
 const at=new Date(Date.now()-index*60000).toISOString();return {boardId,itemId,id:String(count-index),authorId:actorId,body,richContent,attachments:[],createdAt:at,updatedAt:at};
 });},enableM9:()=>{m9Enabled=true;itemFollowing=true;marked.delete(history[0].id);},itemFollowWrites:()=>itemFollowWrites,scheduleStats:()=>({scheduleCalls,scheduleCommits,feedReads}),workspaceReads:()=>workspaceReads,directStats:()=>({directWrites,directCommits,files:directFiles.length}),counts:()=>({reads,writes}),batchCount:()=>batches,refreshCounts:mountBoardUpdateCounts,
 paged:()=>{allowed=true;state.view='board';routeSerial++;paged=true;failEarlier=true;history=Array.from({length:102},(_,index)=>({boardId,itemId,id:String(102-index),authorId:actorId,body:'Historical entry '+(102-index),createdAt:new Date(Date.now()-8*86400000).toISOString()}));mountBoardUpdateCounts();},
 allowEarlier:()=>{failEarlier=false;},rich:()=>{richMode=true;failWrite=false;state.edit=true;history=history.map(row=>({...row,updatedAt:row.createdAt,richContent:null}));},richStats:()=>({richWrites,toggles}),files:()=>{filesMode=true;failWrite=false;history=history.map(row=>({...row,attachments:[]}));},fileStats:()=>({filePostWrites,filePostCommits}),social:()=>{socialMode=true;},richReplies:()=>{richReplyMode=true;mentionMode=true;},richReplyStats:()=>({richReplyWrites,richReplyCommits}),mentions:()=>{mentionMode=true;},mentionStats:()=>({mentionCalls,mentionPosts}),manageMode:()=>{managementMode=true;},loseManagement:()=>{loseManagement=true;},managementStats:()=>({managementCalls,managementCommits}),managementReads:()=>managementReads,prepareRecentAfterDelete:()=>{const remaining=history.find(row=>!bookmarks.has(row.id));remaining.createdAt=new Date().toISOString();remaining.updatedAt=remaining.createdAt;return String(history.length-1);},socialStats:()=>({threadReads,replyWrites,replyCommits,reactWrites,seenBatches}),empty:()=>{history=[];},denied:()=>{allowed=false;},failRead:value=>failRead=value,failWrite:value=>failWrite=value,leave:()=>{state.view='overview';if(boardUpdatesScope&&!boardUpdatesScope.current())hideModal();}};
window.fixture.setupPerformance=async(rows=250)=>{
 const {startPresentationScopes}=await import("./presentation-scope.js");startPresentationScopes(document);
 const nav=document.createElement("nav"),sidebar=document.createElement("aside");sidebar.className="aps-sidebar";sidebar.dataset.boardNavScope=actorId+":"+workspaceId;nav.className="sidebar-recent-list";sidebar.append(nav);
 for(let i=0;i<316;i++){const a=document.createElement("a");a.className="nav-link sidebar-recent-link";a.href="#/boards/77777777-7777-4777-8777-"+String(i+1).padStart(12,"0");a.textContent="Synthetic board "+i;nav.append(a);}
 root.prepend(sidebar);
 const tbody=root.querySelector("tbody"),fragment=document.createDocumentFragment();
 for(let i=0;i<rows;i++){const row=document.createElement("tr");row.innerHTML="<td><button class='board-item-open' type='button'>Item "+i+"</button></td>"+Array.from({length:12},(_,j)=>"<td><button class='board-inline-cell'>Existing value "+j+"</button></td>").join("");fragment.append(row);}
 tbody.append(fragment);
 const {mountBoardNavigationSections}=await import("./board-navigation-sections.js");const {startInputExperience}=await import("./input-experience.js");const {startSearchExperience}=await import("./search-experience.js");const {startActionMenuExperience}=await import("./action-menu-experience.js");const {startSelectExperience}=await import("./select-experience.js");const {startMetricsExperience}=await import("./metrics-experience.js");
 startInputExperience(document.body);startSearchExperience(document.body);startActionMenuExperience(document.body);startSelectExperience(document.body);startMetricsExperience(document.body);
 const mounted=mountBoardNavigationSections(root);await mounted.ready();
 };
mountBoardUpdateCounts();
document.querySelector('[data-action="board-item-detail"]').addEventListener('click',()=>{const start=performance.now();openOrdinaryBoardUpdates(itemId);window.activationMs=performance.now()-start;window.activationTitle=document.querySelector('#board-updates-title')?.textContent;window.activationLoading=document.querySelector('.board-updates-drawer [role=status]')?.textContent;});
`;
const html=`<!doctype html><html data-aps-monday-theme="light"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/frontend/apsyntra-styles.bundle.css"><link rel="stylesheet" href="/frontend/board/presentation/monday-board.css"></head><body><div id="app"><div class="aps-board-shell mb-board-live"><div class="board-draggable-tabs"></div><table class="board-table-custom"><tbody><tr><td class="board-frozen-column"><button class="board-item-open" type="button" data-action="board-item-detail" data-id="${item}" aria-label="Open Original item updates">✉<span class="bu-row-count" data-board-update-count="${item}" hidden></span></button><span class="board-wrap-cell">Original item</span></td></tr></tbody></table></div></div><script type="module" src="/frontend/updates-fixture.js"></script></body></html>`;
export {root,fixture,html};
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined});
try{
 for(const width of process.env.BOARD_UPDATES_WIDTH?[Number(process.env.BOARD_UPDATES_WIDTH)]:[1440,768,390,320])for(const theme of ['light','dark']){
  const page=await browser.newPage({viewport:{width,height:800}}),errors=[],objects=new Map();
  objects.set('/storage/v1/object/work-board-files/'+board+'/'+item+'/legacy-proof.txt',Buffer.from('legacy bytes'));
  page.on('pageerror',error=>errors.push(error.message));
  await page.route(root+'/**',async route=>{
   const path=new URL(route.request().url()).pathname;
   if(path==='/')return route.fulfill({contentType:'text/html',body:html});
   if(path==='/frontend/updates-fixture.js')return route.fulfill({contentType:'text/javascript',body:fixture});
   if(path==='/frontend/config.js')return route.fulfill({contentType:'text/javascript',body:'export const SUPABASE_URL='+JSON.stringify(root)+';export const SUPABASE_PUBLISHABLE_KEY="fixture";export const APP_NAME="APSYNTRA CRM";'});
   if(path==='/storage/v1/object/work-board-files'&&route.request().method()==='DELETE'){
    for(const prefix of JSON.parse(route.request().postData()).prefixes)objects.delete('/storage/v1/object/work-board-files/'+prefix);
    return route.fulfill({status:200,contentType:'application/json',body:'[]'});
   }
   if(path.startsWith('/storage/v1/object/')){
    const key=path.replace('/storage/v1/object/authenticated/','/storage/v1/object/');
    if(route.request().method()==='POST'){if(objects.has(key))return route.fulfill({status:409,contentType:'application/json',body:'{"message":"Resource already exists"}'});
     objects.set(key,route.request().postDataBuffer());return route.fulfill({status:200,contentType:'application/json',body:'{}'});}
    if(route.request().method()==='GET'){const bytes=objects.get(key);return bytes?route.fulfill({status:200,body:bytes,contentType:'application/octet-stream'}):route.fulfill({status:404,body:'missing'});}
   }
   if(!path.startsWith('/frontend/')||path.includes('..'))return route.abort();
   const bytes=await readFile(path.slice(1)).catch(()=>null);
   return bytes?route.fulfill({contentType:path.endsWith('.css')?'text/css':path.endsWith('.js')?'text/javascript':'application/octet-stream',body:bytes}):route.fulfill({status:404});
  });
  await page.goto(root+'/');await page.waitForFunction(()=>window.fixture);
  await page.evaluate(theme=>document.documentElement.dataset.apsMondayTheme=theme,theme);
  const trigger=page.getByRole('button',{name:'Open Original item updates'}),badge=page.locator('[data-board-update-count]');
  await page.waitForFunction(()=>document.querySelector('[data-board-update-count]').textContent==='1');
  assert.ok(await trigger.evaluate(el=>el.classList.contains('has-updates')));
  assert.equal(await trigger.getAttribute('data-aps-board-tip'),'1 update');
  await page.evaluate(()=>{window.fixture.refreshCounts();window.fixture.refreshCounts();});
  assert.equal(await page.evaluate(()=>window.fixture.batchCount()),1);
  const before=await trigger.boundingBox();
  assert.deepEqual(await page.evaluate(()=>window.fixture.counts()),{reads:0,writes:0});
  await trigger.click();
  const dialog=page.getByRole('dialog');
  assert.match(await page.evaluate(()=>window.activationLoading),/Checking signed item access/);
  const activation=await page.evaluate(()=>window.activationMs);
  assert.ok(activation<=50,'Drawer activation '+activation+'ms');
  assert.equal(await page.evaluate(()=>window.activationTitle),'Updates','Item title exposed before signed view verification');
  await dialog.getByText('Existing <b>literal</b> update',{exact:true}).waitFor();
  assert.equal(await dialog.locator('.bu-body b').count(),0);
  assert.equal(await dialog.getByText('Fixture Owner',{exact:true}).count(),1);
  assert.equal(await badge.innerText(),'1');
  if(process.env.BOARD_PARITY_SCREENSHOT_DIR){await mkdir(process.env.BOARD_PARITY_SCREENSHOT_DIR,{recursive:true});await dialog.screenshot({path:process.env.BOARD_PARITY_SCREENSHOT_DIR+'/m4b-updates-'+width+'-'+theme+'.png'});}
  assert.deepEqual(await page.evaluate(()=>window.fixture.counts()),{reads:1,writes:0});
  const layout=await dialog.evaluate(node=>({outer:node.getBoundingClientRect().width,overflow:node.scrollWidth-node.clientWidth,
    background:getComputedStyle(node).backgroundColor}));
  assert.ok(layout.outer<=width&&layout.overflow<=1);
  assert.equal(layout.background,theme==='dark'?'rgb(23, 26, 33)':'rgb(255, 255, 255)');
  assert.equal(await page.evaluate(()=>window.fixture.workspaceReads()),0,'No eager workspace read');
  const plain=dialog.getByRole('textbox',{name:'Write an update'});
  await plain.fill('Draft across tabs');
  await dialog.getByRole('button',{name:'Files',exact:true}).click();
  await dialog.getByText('legacy-proof.txt',{exact:true}).waitFor();
  if(process.env.BOARD_PARITY_SCREENSHOT_DIR)await dialog.screenshot({path:process.env.BOARD_PARITY_SCREENSHOT_DIR+'/m4b-files-'+width+'-'+theme+'.png'});
  assert.equal(await page.evaluate(()=>window.fixture.workspaceReads()),1);
  await dialog.getByRole('searchbox',{name:'Search files'}).fill('not-found');
  await dialog.getByText('No matching files',{exact:true}).waitFor();
  await dialog.getByRole('searchbox',{name:'Search files'}).fill('');
  const legacyDownload=page.waitForEvent('download');
  await dialog.getByRole('button',{name:'Download legacy-proof.txt'}).click();
  const legacyResult=await legacyDownload;
  assert.equal(legacyResult.suggestedFilename(),'legacy-proof.txt');
  assert.deepEqual(await readFile(await legacyResult.path()),Buffer.from('legacy bytes'));
  assert.equal(await page.evaluate(()=>window.fixture.workspaceReads()),2,'Registered file rechecked before download');
  await dialog.getByRole('button',{name:'Activity Log',exact:true}).click();
  await dialog.locator('.bu-log-event[title="Updated fixture status"]').waitFor();
  if(process.env.BOARD_PARITY_SCREENSHOT_DIR)await dialog.screenshot({path:process.env.BOARD_PARITY_SCREENSHOT_DIR+'/m4b-activity-'+width+'-'+theme+'.png'});
  assert.equal(await page.evaluate(()=>window.fixture.workspaceReads()),2,'Shared Files/Activity snapshot');
  await dialog.getByRole('button',{name:/^Filter log/}).click();
  await dialog.getByRole('region',{name:'Column'}).getByRole('button',{name:/^Status/}).click();
  await page.keyboard.press('Escape');
  assert.equal(await dialog.getByText('Created',{exact:true}).count(),0);
  const excelDownload=page.waitForEvent('download');await dialog.getByRole('button',{name:'Export to Excel'}).click();
  const excel=unzipSync(new Uint8Array(await readFile(await (await excelDownload).path())));
  assert.match(strFromU8(excel['xl/worksheets/sheet1.xml']),/Updated fixture status/);
  assert.doesNotMatch(strFromU8(excel['xl/worksheets/sheet1.xml']),/Fixture created/);
  await dialog.getByRole('button',{name:'Files',exact:true}).click();
  await dialog.getByRole('button',{name:'List view',exact:true}).click();
  await dialog.getByRole('button',{name:'Grid view',exact:true}).click();
  assert.equal(await page.evaluate(()=>window.fixture.workspaceReads()),2,'Views do not fan out');
  await dialog.getByRole('button',{name:'Preview legacy-proof.txt'}).click();
  await dialog.getByText('legacy bytes',{exact:true}).waitFor();
  await dialog.getByRole('button',{name:'Close preview'}).click();
  const directBytes=Buffer.from('M10B direct file bytes');
  await dialog.getByLabel('Choose item files',{exact:true}).setInputFiles({name:'direct-proof.txt',mimeType:'text/plain',buffer:directBytes});
  await dialog.getByRole('button',{name:'Upload files',exact:true}).click();
  await dialog.getByRole('button',{name:'Retry same upload'}).click();
  await dialog.getByText('Files uploaded and verified.',{exact:true}).waitFor();
  await dialog.getByRole('button',{name:'Download direct-proof.txt',exact:true}).waitFor();
  assert.deepEqual(await page.evaluate(()=>window.fixture.directStats()),{directWrites:2,directCommits:1,files:1});
  const zipReadBefore=await page.evaluate(()=>window.fixture.workspaceReads());
  const zipDownload=page.waitForEvent('download');await dialog.getByRole('button',{name:'Download all as ZIP'}).click();
  const zip=unzipSync(new Uint8Array(await readFile(await (await zipDownload).path())));
  assert.deepEqual(Buffer.from(zip['legacy-proof.txt']),Buffer.from('legacy bytes'));assert.deepEqual(Buffer.from(zip['direct-proof.txt']),directBytes);
  assert.equal(await page.evaluate(()=>window.fixture.workspaceReads()),zipReadBefore+1,'One metadata read for ZIP');
  assert.ok(await dialog.evaluate(node=>node.scrollWidth<=node.clientWidth+1));
  console.log('BOARD_FILES_ACTIVITY_M10B_BROWSER_PASS '+JSON.stringify({width,theme,exactZip:true,preview:true,excel:true,oneCommit:true,sharedSnapshot:true}));
  await dialog.getByRole('button',{name:'Item options',exact:true}).click();
  await dialog.getByRole('button',{name:'Item details',exact:true}).click();
  await dialog.getByText('Existing notes',{exact:true}).waitFor();
  await dialog.getByRole('button',{name:'Back to updates',exact:true}).click();
  if(width===1440){await dialog.getByRole('button',{name:'Open as modal'}).click();assert.equal(await page.locator('.bu-expanded').count(),1);await dialog.getByRole('button',{name:'Open as side panel'}).click();}
  const editor=dialog.getByRole('textbox',{name:'Write an update'});
  assert.equal(await editor.inputValue(),'Draft across tabs');await editor.fill('');
  if(width===1440){const edge=dialog.getByRole('separator',{name:'Resize item workspace'});const old=(await dialog.boundingBox()).width;await edge.focus();await edge.press('ArrowLeft');assert.equal((await dialog.boundingBox()).width,old+40);await edge.press('ArrowRight');}
  const post=dialog.getByRole('button',{name:'Update',exact:true});
  assert.equal(await post.count(),0,'Update button appears with a draft');
  await editor.fill('Signed draft');await post.click();
  await dialog.locator('.bu-card .bu-body').filter({hasText:'Signed draft'}).waitFor();
  assert.equal(await badge.innerText(),'2');
  assert.deepEqual(await page.evaluate(()=>window.fixture.counts()),{reads:1,writes:1});
  await dialog.getByRole('button',{name:'Close item updates'}).click();
  assert.equal(await trigger.evaluate(el=>document.activeElement===el),true);
  assert.deepEqual(await trigger.boundingBox(),before,'Message slot geometry changed');
  await page.evaluate(()=>window.fixture.state.edit=false);
  await trigger.click();await dialog.locator('.bu-card .bu-body').filter({hasText:'Signed draft'}).waitFor();
  assert.equal(await dialog.getByRole('textbox',{name:'Write an update'}).count(),0);
  assert.equal(await dialog.getByText('You can view updates in this board.').count(),1);
  await dialog.getByRole('button',{name:'Close item updates'}).click();
  await page.evaluate(()=>{window.fixture.state.edit=true;window.fixture.empty();window.fixture.failWrite(true);});
  await trigger.click();await dialog.getByText('No updates yet',{exact:true}).waitFor();
  await editor.fill('Keep draft');await post.click();
  await dialog.getByText(/Update not confirmed/).waitFor();
  assert.equal(await editor.inputValue(),'Keep draft');assert.equal(await post.isDisabled(),true);
  assert.deepEqual(await page.evaluate(()=>window.fixture.counts()),{reads:3,writes:2});
  await editor.press('Escape');await dialog.waitFor({state:'hidden'});
  await page.evaluate(()=>window.fixture.failRead(true));
  await trigger.click();await dialog.getByRole('button',{name:'Retry',exact:true}).waitFor();
  await page.evaluate(()=>window.fixture.failRead(false));
  await dialog.getByRole('button',{name:'Retry',exact:true}).click();
  await dialog.getByText('No updates yet',{exact:true}).waitFor();
  assert.deepEqual(await page.evaluate(()=>window.fixture.counts()),{reads:5,writes:2});
  await dialog.getByRole('button',{name:'Close item updates'}).click();
  await page.evaluate(()=>window.fixture.denied());
  await trigger.click();await dialog.getByText(/unavailable in the current signed Board session/).waitFor();
  assert.equal(await dialog.getByText('Original item',{exact:true}).count(),0);
  assert.deepEqual(await page.evaluate(()=>window.fixture.counts()),{reads:5,writes:2});
  await page.evaluate(()=>window.fixture.leave());await dialog.waitFor({state:'hidden'});
  await page.evaluate(()=>window.fixture.paged());
  await page.waitForFunction(()=>document.querySelector('[data-board-update-count]').textContent==='102');
  await trigger.click();await dialog.locator('.bu-card').first().waitFor();
  assert.equal(await dialog.locator('.bu-card').count(),50);
  await editor.fill('Keep this draft while paging');
  await dialog.getByRole('button',{name:'Load earlier updates',exact:true}).click();
  await dialog.getByText(/Earlier updates could not be loaded/).waitFor();
  assert.equal(await editor.inputValue(),'Keep this draft while paging');
  assert.equal(await dialog.locator('.bu-card').count(),50);
  await page.evaluate(()=>window.fixture.allowEarlier());
  await dialog.getByRole('button',{name:'Retry earlier updates',exact:true}).click();
  await page.waitForFunction(()=>document.querySelectorAll('.bu-card').length===100);
  await dialog.getByRole('button',{name:'Load earlier updates',exact:true}).click();
  await page.waitForFunction(()=>document.querySelectorAll('.bu-card').length===102);
  assert.equal(await dialog.getByRole('button',{name:'Load earlier updates',exact:true}).count(),0);
  assert.equal(await editor.inputValue(),'Keep this draft while paging');
  assert.equal(new Set(await dialog.locator('.bu-body').allTextContents()).size,102);
  assert.equal(await badge.innerText(),'102');
  await editor.press('Escape');await dialog.waitFor({state:'hidden'});
  await page.evaluate(()=>window.fixture.rich());
  await trigger.click();await editor.waitFor();
  const loads=[];page.on('request',request=>{if(new URL(request.url()).pathname.endsWith('/board-update-rich-host.js'))loads.push(request.url());});
  await editor.click();
  const richEditor=dialog.locator('.bu-composer .tiptap');
  await richEditor.waitFor();await richEditor.pressSequentially('Rich draft');assert.equal(await richEditor.innerText(),'Rich draft');
  await richEditor.press('Control+a');await dialog.getByRole('button',{name:'Bold',exact:true}).click();
  await richEditor.press('End');await richEditor.press('Enter');
  await dialog.getByRole('button',{name:'Checklist',exact:true}).click();await richEditor.pressSequentially('Check task');
  await post.click();
  const richCard=dialog.locator('.bu-card').first();
  await richCard.locator('.bu-rich-content strong').getByText('Rich draft',{exact:true}).waitFor();
  assert.equal(loads.length,1);assert.deepEqual(await page.evaluate(()=>window.fixture.richStats()),{richWrites:1,toggles:0});
  await richCard.getByRole('checkbox',{name:'Incomplete task'}).click();
  await richCard.getByRole('checkbox',{name:'Completed task'}).waitFor();
  assert.deepEqual(await page.evaluate(()=>window.fixture.richStats()),{richWrites:1,toggles:1});
  await editor.click();await richEditor.waitFor();
  await richEditor.fill('Preserve rich draft after failure');
  await page.evaluate(()=>window.fixture.failWrite(true));
  await post.click();await dialog.getByText(/Update not confirmed/).waitFor();
  assert.equal(await richEditor.innerText(),'Preserve rich draft after failure');
  assert.equal(await post.isDisabled(),true);
  await dialog.getByRole('button',{name:'Close item updates'}).click();await dialog.waitFor({state:'hidden'});
  await page.evaluate(()=>window.fixture.files());
  await trigger.click();await dialog.getByRole('button',{name:/^(Attach files|Add file)$/}).waitFor();
  const proof=Buffer.from('Byte exact attachment test');
  await dialog.getByLabel('Choose update attachments').setInputFiles({name:'proof.txt',mimeType:'text/plain',buffer:proof});
  await dialog.getByRole('button',{name:'Remove proof.txt'}).waitFor();
  await post.click();
  try{await dialog.getByText(/Retry the same request safely/).waitFor({timeout:8000});}catch(error){throw new Error('File retry feedback missing: '+JSON.stringify({text:(await dialog.innerText()).slice(0,2500),errors,objects:[...objects.keys()],fileStats:await page.evaluate(()=>window.fixture.fileStats()),stageError:await page.evaluate(()=>window.stageError)}),{cause:error});}
  await dialog.getByRole('button',{name:'Retry same post'}).click();
  const fileCard=dialog.locator('.bu-card').first();
  await fileCard.getByRole('button',{name:'Download proof.txt'}).waitFor();
  assert.deepEqual(await page.evaluate(()=>window.fixture.fileStats()),{filePostWrites:2,filePostCommits:1});
  const download=page.waitForEvent('download');await fileCard.getByRole('button',{name:'Download proof.txt'}).click();
  const downloaded=await download;assert.equal(downloaded.suggestedFilename(),'proof.txt');assert.deepEqual(await readFile(await downloaded.path()),proof);
  await dialog.getByRole('button',{name:'Close item updates'}).click();
  await page.evaluate(()=>window.fixture.social());
  await trigger.click();const socialCard=dialog.locator('.bu-card').first();
  await socialCard.getByRole('button',{name:/^Write a reply/}).waitFor();
  await socialCard.locator('.bu-card-header').scrollIntoViewIfNeeded();
  await page.waitForFunction(()=>window.fixture.socialStats().seenBatches.length>0);
  assert.equal((await page.evaluate(()=>window.fixture.socialStats())).threadReads,0);
  await socialCard.getByRole('button',{name:/^Write a reply/}).click();
  const replyEditor=socialCard.locator('.bu-reply-composer .tiptap');
  await replyEditor.waitFor();await replyEditor.pressSequentially('Retain reply draft');
  const replyForm=socialCard.getByRole('form',{name:'Write a reply'});
  await replyForm.getByRole('button',{name:'Reply',exact:true}).click();
  await socialCard.getByText(/Reply not confirmed/).waitFor();
  assert.equal(await replyEditor.innerText(),'Retain reply draft');
  await socialCard.getByRole('button',{name:'Retry same reply'}).click();
  await socialCard.getByText('Retain reply draft',{exact:true}).waitFor();
  await socialCard.getByLabel('Choose reaction').click();
  await socialCard.getByRole('button',{name:'Love',exact:true}).click();
  await socialCard.getByRole('group',{name:'Choose an update reaction'}).waitFor({state:'hidden'});
  const socialStats=await page.evaluate(()=>window.fixture.socialStats());
  assert.equal(socialStats.replyWrites,2);assert.equal(socialStats.replyCommits,1);assert.equal(socialStats.reactWrites,1);
  assert.ok(socialStats.seenBatches.length>0&&socialStats.seenBatches.every(batch=>batch.length<50));
  assert.ok(await socialCard.evaluate(node=>node.scrollWidth<=node.clientWidth+1));
  console.log('BOARD_WORKSPACE_INTEGRATED_BROWSER_PASS '+JSON.stringify({width,theme,fileBytes:true,lazyRead:true,sharedSnapshot:true,preservedDraft:true}));
  console.log('BOARD_SOCIAL_INTEGRATED_BROWSER_PASS '+JSON.stringify({width,theme,oneReplyOnReplay:true,reaction:true,seenBatched:true}));
  await dialog.getByRole('button',{name:'Close item updates'}).click();
  await page.evaluate(()=>window.fixture.richReplies());
  await trigger.click();const richReplyCard=dialog.locator('.bu-card').first();
  await richReplyCard.getByRole('button',{name:/^Write a reply/}).click();
  const richReplyInput=richReplyCard.locator('.bu-reply-composer .tiptap');
  await richReplyInput.waitFor();await richReplyCard.getByRole('button',{name:'Bold',exact:true}).click();await richReplyInput.pressSequentially('Rich reply proof');
  await richReplyCard.getByRole('button',{name:'Emoji',exact:true}).click();
  await richReplyCard.getByRole('dialog',{name:'Reply emojis',exact:true}).getByRole('button',{name:'grinning face',exact:true}).click();
  await richReplyCard.getByRole('button',{name:'Mention',exact:true}).click();
  await richReplyCard.getByRole('button',{name:'@Fixture Team (team)'}).click();
  const replyProof=Buffer.from('reply proof');
  const replyImage=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aM9sAAAAASUVORK5CYII=','base64');
  await richReplyCard.getByLabel('Choose update attachments').setInputFiles([{name:'reply-proof.txt',mimeType:'text/plain',buffer:replyProof},{name:'reply-image.png',mimeType:'image/png',buffer:replyImage}]);
  await richReplyInput.press('End');
  await richReplyCard.getByLabel('Choose inline images').setInputFiles({name:'inline-proof.png',mimeType:'image/png',buffer:replyImage});
  await richReplyCard.locator('.bu-inline-image-editor img').waitFor();
  await richReplyCard.getByRole('button',{name:'Shrink inline image'}).click();
  assert.equal(await richReplyCard.locator('.bu-inline-image-editor').evaluate(el=>el.style.width),'65%');
  await richReplyCard.getByRole('button',{name:'Move image earlier'}).click();
  await richReplyCard.getByRole('form',{name:'Write a reply'}).getByRole('button',{name:'Reply',exact:true}).click();
  await richReplyCard.getByText(/Reply not confirmed/).waitFor();
  await richReplyCard.getByRole('button',{name:'Retry same reply'}).click();
  await page.waitForFunction(()=>window.fixture.toast()==='Reply was posted successfully');
  await richReplyCard.locator('.bu-reply-list .bu-rich-content strong').first().waitFor();
  assert.ok((await richReplyCard.locator('.bu-rich-content strong').allTextContents()).join('').includes('Rich reply proof'));
  await richReplyCard.getByText(/😀/).first().waitFor();
  await richReplyCard.getByRole('button',{name:'Preview reply-image.png'}).scrollIntoViewIfNeeded();
  const previewImage=richReplyCard.locator('.bu-preview.is-image img[alt="reply-image.png"]');await previewImage.waitFor();
  await previewImage.evaluate(img=>img.decode());
  await richReplyCard.locator('.bu-rich-content .bu-inline-image').scrollIntoViewIfNeeded();
  const inlineImage=richReplyCard.locator('.bu-rich-content .bu-inline-image img');await inlineImage.waitFor();await inlineImage.evaluate(img=>img.decode());
  assert.equal(await inlineImage.locator('xpath=ancestor::*[@data-inline-image]').evaluate(el=>el.style.width),'65%');
  await richReplyCard.getByRole('button',{name:'Preview inline-proof.png'}).click();const viewer=page.locator('.bu-viewer');await viewer.locator('.bu-viewer-body img').waitFor();
  const inlineDownload=page.waitForEvent('download');await viewer.getByRole('button',{name:'Download inline-proof.png'}).click();assert.deepEqual(await readFile(await (await inlineDownload).path()),replyImage);await page.keyboard.press('Escape');await viewer.waitFor({state:'detached'});assert.equal(await dialog.count(),1);
  const richReplyDownload=page.waitForEvent('download');await richReplyCard.getByRole('button',{name:'Download reply-proof.txt'}).click();
  assert.deepEqual(await readFile(await (await richReplyDownload).path()),replyProof);
  assert.deepEqual(await page.evaluate(()=>window.fixture.richReplyStats()),{richReplyWrites:2,richReplyCommits:1});
  assert.ok(await richReplyCard.evaluate(node=>node.scrollWidth<=node.clientWidth+1));
  console.log('BOARD_RICH_REPLY_INTEGRATED_BROWSER_PASS '+JSON.stringify({width,theme,oneReplyOnReplay:true,teamMention:true,byteExact:true,imagePreview:true,emoji:true}));
  await dialog.getByRole('button',{name:'Close item updates'}).click();

  await page.evaluate(()=>window.fixture.mentions());
  await trigger.click();await dialog.getByRole('form',{name:'New update'}).getByRole('button',{name:'Mention',exact:true}).waitFor();
  assert.equal((await page.evaluate(()=>window.fixture.mentionStats())).mentionCalls,0);
  await editor.click();
  await richEditor.waitFor();await richEditor.pressSequentially('Hello @');
  await dialog.locator('.bu-mention-picker').getByRole('button',{name:'@Fixture Recipient'}).click();
  await dialog.getByLabel('Selected mentions').getByText('@Fixture Recipient').waitFor();
  await post.click();
  await dialog.locator('.bu-card').first().getByLabel('Mentioned people').getByText('@Fixture Recipient').first().waitFor();
  assert.deepEqual(await page.evaluate(()=>window.fixture.mentionStats()),{mentionCalls:1,mentionPosts:1});
  console.log('BOARD_MENTIONS_INTEGRATED_BROWSER_PASS '+JSON.stringify({width,theme,explicitRecipient:true,oneDirectory:true,onePost:true}));
  await dialog.getByRole('button',{name:'Close item updates'}).click();
  await page.evaluate(()=>window.fixture.manageMode());
  await trigger.click();
  // Rich mention is now genuinely formatted; choose a distinct plain card for the plain edit/replay case.
  await dialog.locator('.bu-card .bu-body').first().waitFor();
  const plainIndex=await dialog.locator('.bu-card').evaluateAll(cards=>cards.findIndex(card=>card.querySelector('.bu-body')));
  assert.ok(plainIndex>=0);
  const managedCard=dialog.locator('.bu-card').nth(plainIndex);
  await managedCard.getByLabel('Update actions',{exact:true}).click();
  await managedCard.getByRole('button',{name:'Edit update',exact:true}).click();
  const editBox=managedCard.getByRole('textbox',{name:'Edit update text'});
  await editBox.fill('Edited in '+width+' '+theme);
  await page.evaluate(()=>window.fixture.loseManagement());
  await managedCard.getByRole('button',{name:'Save',exact:true}).click();
  await managedCard.getByText(/Change not confirmed/).waitFor();
  assert.equal(await editBox.inputValue(),'Edited in '+width+' '+theme);
  await managedCard.getByRole('button',{name:'Save',exact:true}).click();
  const edited=dialog.locator('.bu-card').filter({has:page.getByText('Edited in '+width+' '+theme,{exact:true})});
  const toasted=text=>page.waitForFunction(expected=>window.fixture.toast()===expected,text);
  await toasted('Update was saved successfully');
  await edited.getByLabel('Update actions',{exact:true}).click();await edited.getByRole('button',{name:'Pin to top',exact:true}).click();
  await toasted('Update pinned to top successfully');
  await edited.getByLabel('Update actions',{exact:true}).click();await edited.getByRole('button',{name:'Bookmark to update feed',exact:true}).click();
  await toasted('Update added to inbox bookmarks');
  // The signed Board loads essential-monday.css after the base skin. Include
  // it here: without these absolute menu rules, this fixture missed clipping.
  const realMenuStyles=await page.addStyleTag({content:await readFile('frontend/board/presentation/essential-monday.css','utf8')});
  await dialog.getByRole('button',{name:'Activity Log',exact:true}).click();
  await dialog.getByRole('region',{name:'Item activity log',exact:true}).waitFor();
  await dialog.getByRole('button',{name:'Updates view options',exact:true}).click();
  const viewMenu=dialog.getByRole('menu',{name:'Show updates',exact:true});
  await viewMenu.waitFor({state:'visible'});
  // Hit-testing, not just bounding boxes or z-index, proves pointer reachability.
  const layer=await viewMenu.evaluate(menu=>{
    const nav=menu.closest('.bu-tabs'),strip=document.querySelector('.bu-scroll');
    const items=[...menu.querySelectorAll('[role^=menuitem]')];
    const points=items.map(item=>{
      const r=item.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
      return {hit:item.contains(document.elementFromPoint(x,y)),inViewport:r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight};
    });
    const r=menu.getBoundingClientRect(),n=nav.getBoundingClientRect(),t=strip.getBoundingClientRect();
    return {position:getComputedStyle(menu).position,overflow:getComputedStyle(nav).overflowY,
      extendsRail:r.bottom>n.bottom,overlapsStrip:r.top<t.bottom&&r.bottom>t.top,points};
  });
  assert.equal(layer.position,'absolute');
  assert.equal(layer.overflow,'visible');
  assert.equal(layer.extendsRail,true);
  assert.equal(layer.overlapsStrip,true);
  assert.equal(layer.points.length,3);
  assert.ok(layer.points.every(point=>point.hit&&point.inViewport),JSON.stringify(layer));
  await dialog.getByRole('menuitemradio',{name:'Bookmarked updates',exact:true}).click();
  assert.equal(await dialog.locator('.bu-tabs').evaluate(nav=>getComputedStyle(nav).overflowX),'auto');
  await realMenuStyles.evaluate(node=>node.remove());
  console.log('BOARD_UPDATES_MENU_LAYER_PASS '+JSON.stringify({width,theme,...layer}));
  await edited.getByLabel('Update actions',{exact:true}).waitFor();
  assert.equal(await dialog.locator('.bu-card').count(),1);
  await edited.getByLabel('Update actions',{exact:true}).click();await edited.getByRole('button',{name:'Delete update',exact:true}).click();
  const confirmDelete=page.getByRole('alertdialog',{name:'Delete this update?'});
  await confirmDelete.getByRole('button',{name:'Cancel',exact:true}).click();
  assert.equal(await edited.count(),1);
  await edited.getByLabel('Update actions',{exact:true}).click();await edited.getByRole('button',{name:'Delete update',exact:true}).click();
  const readsBeforeDelete=await page.evaluate(()=>window.fixture.managementReads());
  const remainingCount=await page.evaluate(()=>window.fixture.prepareRecentAfterDelete());
  await confirmDelete.getByRole('button',{name:'Delete',exact:true}).click();
  await toasted('Update was deleted successfully');
  await dialog.getByText('No bookmarked updates').waitFor();
  await page.waitForFunction(count=>document.querySelector('.board-item-open.has-updates .bu-row-count')?.textContent===count,remainingCount);
  assert.deepEqual(await page.evaluate(()=>window.fixture.managementReads()),[...readsBeforeDelete,false]);
  assert.equal(await dialog.locator('.bu-card').count(),0);
  assert.equal(await dialog.getByRole('button',{name:'Load earlier updates',exact:true}).count(),0);
  assert.deepEqual(await page.evaluate(()=>window.fixture.managementStats()),{managementCalls:5,managementCommits:4});
  assert.ok(await dialog.evaluate(n=>n.scrollWidth<=n.clientWidth+1));
  await dialog.getByRole('button',{name:'Updates view options',exact:true}).click();
  await dialog.getByRole('menuitemradio',{name:'All updates',exact:true}).click();
  await editor.click();await richEditor.waitFor();await richEditor.fill('Scheduled test '+width+' '+theme);
  await dialog.getByRole('button',{name:'Schedule update',exact:true}).click();
  const createSchedule=dialog.getByRole('group',{name:'Schedule update',exact:true});
  await createSchedule.getByRole('button',{name:'Schedule update',exact:true}).click();
  await dialog.getByText(/Schedule not confirmed/).waitFor();
  await dialog.getByRole('button',{name:'Retry same schedule',exact:true}).click();
  await toasted('Update scheduled');
  assert.equal((await page.evaluate(()=>window.fixture.scheduleStats())).scheduleCommits,1);
  const openScheduled=async()=>{await dialog.getByRole('button',{name:'Updates view options',exact:true}).click();await dialog.getByRole('menuitem',{name:'Scheduled and reminders',exact:true}).click();};
  await openScheduled();
  const scheduled=dialog.locator('.bu-schedule-list li').filter({hasText:'Scheduled test '+width+' '+theme});await scheduled.waitFor();
  await scheduled.getByRole('button',{name:'Edit schedule'}).click();
  await scheduled.locator('.tiptap').fill('Revised schedule proof');
  await scheduled.getByRole('button',{name:'Save schedule'}).click();
  const revised=dialog.locator('.bu-schedule-list li').filter({hasText:'Revised schedule proof'});
  await revised.getByRole('button',{name:'Cancel schedule'}).click();
  await revised.getByText('cancelled',{exact:true}).waitFor();
  await dialog.getByRole('button',{name:'Back to updates',exact:true}).click();
  const reminderCard=dialog.locator('.bu-card').first();
  await reminderCard.getByRole('button',{name:'Remind me',exact:true}).click();
  await reminderCard.getByRole('menuitem',{name:'In 1 hour',exact:true}).click();
  await page.waitForFunction(()=>window.fixture.toast().startsWith('Reminder set for'));
  await openScheduled();
  await dialog.locator('.bu-schedule-list li').filter({hasText:'Update reminder'}).getByText('pending',{exact:true}).waitFor();
  assert.equal((await page.evaluate(()=>window.fixture.scheduleStats())).scheduleCommits,4);
  await dialog.getByRole('button',{name:'Close item updates'}).click();
  await page.evaluate(()=>document.dispatchEvent(new CustomEvent('apsyntra:boards:feed')));
  const feed=page.locator('.bu-feed-overlay');await feed.getByRole('heading',{name:'Update feed',exact:true}).waitFor();
  const showAll=async()=>{await feed.locator('.bu-feed-show>button').click();await feed.getByRole('menuitemradio',{name:'Read and Unread updates'}).click();};
  await feed.locator('.bu-workspace-feed-card').first().waitFor();await showAll();
  const card=feed.locator('.bu-workspace-feed-card').first();await card.getByRole('button',{name:'Mark read',exact:true}).click();
  await card.getByRole('button',{name:'Mark unread',exact:true}).waitFor();
  await feed.getByRole('button',{name:'Undo last read'}).click();
  await card.getByRole('button',{name:'Mark read',exact:true}).waitFor();
  assert.equal(await feed.getByRole('button',{name:'Undo last read'}).count(),0);
  const boardList=async()=>{if(width<=800&&!await feed.locator('.bu-feed-boards').isVisible())await feed.locator('.bu-feed-current').click();};
  const boardBox=async checked=>{
   await feed.getByRole('button',{name:'Feed settings'}).click();
   const settings=feed.getByRole('dialog',{name:'Feed settings'}),box=settings.getByRole('checkbox',{name:'Fixture board'});
   if(await box.isChecked()!==checked){await box.click();await page.waitForFunction(value=>document.querySelector('.bu-feed-settings input')?.checked===value&&!document.querySelector('.bu-feed-settings input').disabled,checked);}
   assert.equal(await box.isChecked(),checked);await settings.getByRole('button',{name:'Close',exact:true}).click();
  };
  await boardBox(false);await feed.getByRole('heading',{name:'No updates yet'}).waitFor();
  await boardBox(true);await feed.locator('.bu-workspace-feed-card').first().waitFor();
  await boardList();
  await feed.locator('.bu-feed-row').filter({hasText:'Fixture board'}).hover();
  await feed.getByRole('button',{name:'Board actions for Fixture board'}).click();
  await feed.getByRole('menuitem',{name:'Mark all as read'}).click();
  await boardList();await feed.locator('.bu-feed-row.is-selected [aria-label="0 unread updates"]').waitFor({state:'attached'});
  assert.ok(await feed.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  if(width<=800)await feed.locator('.bu-feed-current').click();
  await feed.locator('.bu-workspace-feed-card').first().getByRole('button',{name:'Mark unread',exact:true}).click();
  await feed.locator('.bu-feed-row.is-selected [aria-label="1 unread updates"]').waitFor({state:'attached'});
  await feed.getByRole('button',{name:'Mark all as read',exact:true}).click();
  await feed.locator('.bu-feed-row.is-selected [aria-label="0 unread updates"]').waitFor({state:'attached'});
  await feed.getByRole('button',{name:'Close Update Feed'}).click();
  console.log('BOARD_FEED_INTEGRATED_BROWSER_PASS '+JSON.stringify({width,theme,subscription:true,batchRead:true}));
  console.log('BOARD_SCHEDULE_INTEGRATED_BROWSER_PASS '+JSON.stringify({width,theme,oneCommitOnReplay:true,edit:true,cancel:true,feed:true}));
  await trigger.click();
  await editor.click();
  const scheduleEditor=richEditor;await scheduleEditor.waitFor();
  await scheduleEditor.fill('Scheduled rich media fixture');
  const scheduleBytes=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aM9sAAAAASUVORK5CYII=','base64');
  await dialog.getByLabel('Choose inline images').setInputFiles({name:'schedule-fixture.png',mimeType:'image/png',buffer:scheduleBytes});
  await dialog.locator('.bu-inline-image-editor img').waitFor();
  await dialog.getByRole('button',{name:'Shrink inline image'}).click();
  await dialog.getByRole('button',{name:'Schedule update',exact:true}).click();
  const mediaForm=dialog.getByRole('group',{name:'Schedule update',exact:true});
  await mediaForm.getByRole('button',{name:'Schedule update',exact:true}).click();
  await dialog.getByText(/Schedule not confirmed/).waitFor();
  await mediaForm.getByRole('button',{name:'Retry same schedule'}).click();
  await toasted('Update scheduled');
  assert.equal((await page.evaluate(()=>window.fixture.scheduleStats())).scheduleCommits,5);
  assert.equal([...objects.keys()].filter(path=>path.includes('/schedule-')).length,1);
  await openScheduled();
  const mediaRow=dialog.locator('.bu-schedule-list > ul > li').filter({hasText:'Scheduled rich media fixture'});
  await mediaRow.locator('.bu-inline-image').scrollIntoViewIfNeeded();
  await mediaRow.locator('img[alt="schedule-fixture.png"]').waitFor();
  assert.equal(await mediaRow.locator('.bu-inline-image').evaluate(el=>el.style.width),'65%');
  const scheduledDownload=page.waitForEvent('download');await mediaRow.getByRole('button',{name:'Download schedule-fixture.png'}).click();
  assert.deepEqual(await readFile(await (await scheduledDownload).path()),scheduleBytes);
  await mediaRow.getByRole('button',{name:'Edit schedule'}).click();
  await mediaRow.locator('[contenteditable=true]').waitFor();
  await mediaRow.getByRole('button',{name:'Enlarge inline image'}).click();
  await mediaRow.getByRole('button',{name:'Save schedule'}).click();
  await mediaRow.getByRole('button',{name:'Edit schedule'}).waitFor();
  assert.equal(await mediaRow.locator('.bu-inline-image').evaluate(el=>el.style.width),'75%');
  await mediaRow.getByRole('button',{name:'Cancel schedule'}).click();
  await mediaRow.getByText('cancelled',{exact:true}).waitFor();
  assert.equal([...objects.keys()].filter(path=>path.includes('/schedule-')).length,0);
  console.log('BOARD_SCHEDULE_MEDIA_INTEGRATED_PASS '+JSON.stringify({width,theme,oneSchedule:true,exactBytes:true,resize:true,cleanup:true}));
  await dialog.getByRole('button',{name:'Close item updates'}).click();
  await page.evaluate(()=>{window.fixture.enableM9();window.addEventListener('apsyntra:boards:feed-badge',event=>window.m9Badge=event.detail);});
  await trigger.click();
  await dialog.getByLabel('Update actions',{exact:true}).first().click();
  await dialog.getByRole('button',{name:'Notify me only when mentioned',exact:true}).click();
  await toasted('You will be notified only when mentioned');
  assert.equal(await page.evaluate(()=>window.m9Badge.unreadCount),'0');
  await dialog.getByRole('button',{name:'Close item updates'}).click();
  await page.evaluate(()=>document.dispatchEvent(new CustomEvent('apsyntra:boards:feed')));
  const m9Feed=page.locator('.bu-feed-overlay'),m9Card=m9Feed.locator('.bu-workspace-feed-card').first();
  await m9Feed.locator('.bu-feed-tabs').getByRole('button',{name:'All account'}).click();await m9Card.waitFor();
  await m9Card.getByRole('button',{name:'Update options'}).click();await m9Feed.getByRole('menuitem',{name:'Follow item',exact:true}).click();
  await m9Feed.getByText('You follow this item',{exact:true}).waitFor();
  await m9Card.getByRole('button',{name:'Update options'}).click();await m9Feed.getByRole('menuitem',{name:'Unfollow item',exact:true}).waitFor();await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(()=>window.fixture.itemFollowWrites()),2);
  assert.equal(await page.evaluate(()=>window.m9Badge.unreadCount),'1');
  await m9Feed.getByRole('button',{name:'Close Update Feed'}).click();
  console.log('BOARD_ITEM_SUBSCRIPTION_INTEGRATED_PASS '+JSON.stringify({width,theme,drawer:true,feed:true,oneWriteEach:true,badge:true}));
  // CP-BOARD-UPDATES-11: people with access to the board, mentioned inline.
  await page.evaluate(()=>window.fixture.directory());
  await trigger.click();await dialog.getByRole('button',{name:/^Item members, 1$/}).waitFor();
  await editor.click();await richEditor.waitFor();await richEditor.pressSequentially('Please check @fix');
  const people=page.getByRole('listbox',{name:'Mention people'});
  await people.getByRole('option',{name:/Fixture Recipient.*Accountant/}).waitFor();
  assert.equal(await people.getByRole('option').count(),1,'The author is not offered');
  if(process.env.BOARD_PARITY_SCREENSHOT_DIR)await page.screenshot({path:process.env.BOARD_PARITY_SCREENSHOT_DIR+'/m11-mention-'+width+'-'+theme+'.png'});
  const listBox=await people.boundingBox();assert.ok(listBox.x>=0&&listBox.x+listBox.width<=width+1);
  await richEditor.press('Enter');await people.waitFor({state:'hidden'});
  assert.equal((await richEditor.innerText()).trim(),'Please check @Fixture Recipient');
  await richEditor.press('Enter');await dialog.getByRole('button',{name:'Checklist',exact:true}).click();await richEditor.pressSequentially('First task');
  const postsBefore=(await page.evaluate(()=>window.fixture.mentionStats())).mentionPosts;
  await post.click();
  const inline=dialog.locator('.bu-card').first();
  await inline.locator('.bu-mention').getByText('@Fixture Recipient',{exact:true}).waitFor();
  assert.equal((await page.evaluate(()=>window.fixture.mentionStats())).mentionPosts,postsBefore+1);
  await editor.waitFor();
  await editor.click();await richEditor.waitFor();await richEditor.pressSequentially('@every');
  await people.getByRole('option',{name:'Everyone on this board'}).waitFor();
  await richEditor.press('Escape');await people.waitFor({state:'hidden'});assert.equal(await dialog.count(),1,'Escape closes only the list');
  await richEditor.fill('');await dialog.locator('.bu-header h2').click();await editor.waitFor();
  await dialog.getByRole('button',{name:/^Item members/}).click();
  const memberDialog=page.getByRole('dialog',{name:'Item members'});
  await memberDialog.getByRole('searchbox',{name:'Search people'}).fill('recipient');
  await memberDialog.getByRole('button',{name:'Add Fixture Recipient',exact:true}).click();
  await memberDialog.getByRole('button',{name:'Close',exact:true}).click();
  await dialog.getByRole('button',{name:/^Item members, 2$/}).waitFor();
  if(process.env.BOARD_PARITY_SCREENSHOT_DIR)await page.screenshot({path:process.env.BOARD_PARITY_SCREENSHOT_DIR+'/m11-panel-'+width+'-'+theme+'.png'});
  await dialog.getByRole('button',{name:'Item options',exact:true}).click();
  await dialog.getByRole('button',{name:'Archive',exact:true}).click();await dialog.waitFor({state:'hidden'});
  assert.deepEqual(await page.evaluate(()=>window.fixture.rowActions),[['archive',item]]);
  console.log('BOARD_INLINE_MENTION_PASS '+JSON.stringify({width,theme,accessOnly:true,keyboard:true,members:true}));
  console.log('BOARD_MANAGEMENT_INTEGRATED_BROWSER_PASS '+JSON.stringify({width,theme,editReplay:true,pin:true,bookmark:true,delete:true}));
  assert.deepEqual(errors,[]);
  console.log('BOARD_FILE_INTEGRATED_BROWSER_PASS '+JSON.stringify({width,theme,attachmentOnly:true,oneCommitOnReplay:true,byteExact:true}));
  console.log('BOARD_RICH_INTEGRATED_BROWSER_PASS '+JSON.stringify({width,theme,oneLazyModule:true,checklist:true,failedDraft:true}));
  console.log('BOARD_UPDATES_PAGINATION_BROWSER_PASS '+JSON.stringify({width,theme,history:102,retainedDraft:true,failedReadRecovered:true}));
  console.log('BOARD_UPDATES_BROWSER_PASS '+JSON.stringify({width,theme,activationMs:activation,reads:5,writes:2}));
  await page.close();
 }
}finally{await browser.close();}
}
