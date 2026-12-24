// CP-NOTIFY-02: minimal panel, one wording for every application, exact navigation.
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {aggregateNotificationSources,describeNotification,filterNotificationItems,notificationTab} from "../notification-inbox.js";
import {notificationAge,renderNotificationInbox} from "../notification-inbox-ui.js";
import {startNotificationHost} from "../notification-host.js";
import {createNotificationSources} from "../notification-sources.js";

const USER="11111111-1111-4111-8111-111111111111",WS="22222222-2222-4222-8222-222222222222";
const BOARD="33333333-3333-4333-8333-333333333333",ITEM="55555555-5555-4555-8555-555555555555",MID="66666666-6666-4666-8666-666666666666";
const AUTHOR="77777777-7777-4777-8777-777777777777";
const now=new Date("2026-12-25T04:00:00.000Z");
const item=(over)=>({id:"x:"+Math.random(),source:"order-intake",sourceId:"1",kind:"update",title:"T",message:"",createdAt:"2026-12-24T04:00:00.000Z",
 href:"",isUnread:false,requiresAction:false,metadata:{},...over});
const mention=item({id:"boards:"+MID,source:"boards",sourceId:MID,kind:"mention",title:"Mentioned in a Board update",message:"Kindly check the <memo>",isUnread:true,
 metadata:{boardId:BOARD,itemId:ITEM,updateId:"12",boardName:"WAO 0024",itemTitle:"Holiday memo",actorName:"Ma. Elizabeth Cataytay",actorId:AUTHOR}});
const approval=item({id:"timetracker:ot-1",source:"timetracker",sourceId:"ot-1",kind:"ot",title:"Overtime approval",message:"Dale Rusiana · 120 minutes",
 requiresAction:true,createdAt:"2026-12-25T03:55:00.000Z",metadata:{view:"ot",actorName:"Dale Rusiana"}});
const old=item({id:"order-intake:9",title:"PO-2026-001",message:"Approved",createdAt:"2026-11-20T04:00:00.000Z"});
const snapshot=()=>aggregateNotificationSources({workspaceId:WS,userId:USER,sources:[
 {source:"boards",status:"success",unreadCount:1,pendingCount:0,items:[mention]},
 {source:"timetracker",status:"success",unreadCount:0,pendingCount:1,items:[approval]},
 {source:"order-intake",status:"success",unreadCount:0,pendingCount:0,items:[old]}]});

test("every application reads as who · what happened · where",()=>{
 assert.deepEqual(describeNotification(mention),{actor:"Ma. Elizabeth Cataytay",headline:"Ma. Elizabeth Cataytay",
  action:"mentioned you in an update",context:"WAO 0024 › Holiday memo",message:"Kindly check the <memo>"});
 assert.deepEqual(describeNotification(approval),{actor:"Dale Rusiana",headline:"Dale Rusiana",action:"filed overtime · needs your approval",context:"Overtime requests",message:"120 minutes"});
 const anonymous=describeNotification({...mention,metadata:{boardName:"IT",itemTitle:"Task"}});
 assert.equal(anonymous.headline,"Board update");assert.equal(anonymous.action,"You were mentioned in an update");
 const intracom=describeNotification(item({source:"intracom",kind:"assignment",title:"Router swap",message:"Ana · assignment",metadata:{actorName:"Ana",threadTitle:"Router swap"}}));
 assert.equal(intracom.action,"assigned you");assert.equal(intracom.context,"Router swap");assert.equal(intracom.message,"");
 assert.equal(describeNotification(item({source:"chatroom",metadata:{conversationName:"Ops"}})).headline,"Ops");
});
test("tabs: Mentioned holds mentions; Assigned to me holds approvals and assignments; Unread only keeps what needs attention",()=>{
 assert.equal(notificationTab(mention),"mentioned");
 assert.equal(notificationTab(approval),"assigned");
 assert.equal(notificationTab(item({source:"intracom",kind:"assignment"})),"assigned");
 assert.equal(notificationTab(old),"other");
 const s=snapshot(),ids=(f)=>filterNotificationItems(s,f).map(i=>i.id);
 assert.deepEqual(ids({filter:"mentioned"}),[mention.id]);
 assert.deepEqual(ids({filter:"assigned"}),[approval.id]);
 assert.deepEqual(ids({filter:"all",unreadOnly:true}),[approval.id,mention.id]);
 assert.equal(ids({filter:"all"}).length,3);
});
test("ages read like Monday and fall back to the date after a month",()=>{
 assert.equal(notificationAge("2026-12-25T03:59:40.000Z",now),"now");
 assert.equal(notificationAge("2026-12-25T03:55:00.000Z",now),"5m");
 assert.equal(notificationAge("2026-12-25T01:00:00.000Z",now),"3h");
 assert.equal(notificationAge("2026-12-24T04:00:00.000Z",now),"1 day");
 assert.equal(notificationAge("2026-12-22T04:00:00.000Z",now),"3 days");
 assert.match(notificationAge("2026-10-01T04:00:00.000Z",now),/^Oct 1$/);
});
test("cards: avatar, escaped who/what/where, unread dot and tint, mark read, groups, status last",()=>{
 const html=renderNotificationInbox(snapshot(),{now});
 assert.match(html,/<li [^>]*class="aps-notify-row is-unread"[\s\S]*?data-notification-open="boards:66666666/);
 assert.match(html,/aps-notify-avatar is-person[^>]*>ME</);
 assert.match(html,/<strong>Ma\. Elizabeth Cataytay<\/strong> <span class="aps-notify-action">mentioned you in an update<\/span>/);
 assert.match(html,/Kindly check the &lt;memo&gt;/);
 assert.match(html,/Boards · WAO 0024 › Holiday memo/);
 assert.match(html,/data-notification-read="boards:66666666/);
 assert.doesNotMatch(html,/data-notification-read="timetracker:ot-1"/);
 assert.match(html,/<span class="aps-notify-flag">Needs action<\/span>/);
 assert.match(html,/aria-label="Today"[\s\S]*aria-label="Yesterday"[\s\S]*aria-label="Older"/);
 assert.ok(html.indexOf("aps-source-health")>html.indexOf('aria-label="Older"'));
 assert.match(renderNotificationInbox(snapshot(),{now,filter:"mentioned",unreadOnly:true}),/Ma\. Elizabeth/);
 const none=aggregateNotificationSources({workspaceId:WS,userId:USER,sources:[{source:"order-intake",status:"success",unreadCount:0,pendingCount:0,items:[]}]});
 assert.match(renderNotificationInbox(none,{filter:"mentioned"}),/No one has mentioned you yet/);
 assert.match(renderNotificationInbox(none,{filter:"assigned"}),/Nothing is waiting on you/);
});
test("board mentions show who and what from the details call, and fail open without it",async()=>{
 const inbox={workspaceId:WS,userId:USER,unread:1,items:[{id:MID,createdAt:"2026-12-24T04:00:00.000Z",readAt:null,updateId:"12",replyId:null,boardId:BOARD,itemId:ITEM,boardName:"WAO",itemTitle:"Memo"}]};
 const run=async(details)=>{
  const calls=[];
  const api={async rpc(name,args){calls.push(name);
   if(name==="wm_board_update_inbox_v2")return {mentions:inbox,reminders:null};
   if(name==="wm_board_update_mention_details_v1"){assert.deepEqual(args,{p_workspace_id:WS,p_ids:[MID]});return details();}
   throw Object.assign(new Error("Not installed"),{code:"PGRST202"});}};
  const sources=createNotificationSources({auth:{isSignedIn:true,userId:USER},api,workspaceId:WS,userId:USER});
  return {result:await sources.loadBoardMentions(),calls};
 };
 const {result}=await run(()=>({workspaceId:WS,userId:USER,items:[{id:MID,authorId:AUTHOR,authorName:"Ma. Elizabeth Cataytay",snippet:"Good day   @Everyone, kindly  check"}]}));
 const m=result.items[0];
 assert.equal(m.metadata.actorName,"Ma. Elizabeth Cataytay");assert.equal(m.metadata.actorId,AUTHOR);
 assert.equal(m.message,"Good day @Everyone, kindly check");
 assert.equal(m.href,"#/boards/"+BOARD+"/items?updateItem="+ITEM+"&update=12");
 for(const bad of [()=>{throw Object.assign(new Error("missing"),{code:"PGRST202"});},()=>({workspaceId:BOARD,userId:USER,items:[]}),()=>null]){
  const fallback=(await run(bad)).result.items[0];
  assert.equal(fallback.metadata.actorName,null);assert.equal(fallback.message,"WAO · Memo");
 }
});
test("Mark all as read reads every unread non-action item once, then refreshes once",async()=>{
 const target=new EventTarget(),marked=[];let loads=0;
 const host=startNotificationHost({auth:{isSignedIn:true,userId:USER},api:{},getContext:()=>({user_id:USER,workspace_id:WS}),eventTarget:target,
  createSources:()=>({async loadAll(){loads++;const read=i=>({...i,isUnread:i.isUnread&&!marked.includes(i.id)});
   return {workspaceId:WS,userId:USER,sources:[{source:"boards",status:"success",unreadCount:marked.length?0:1,pendingCount:0,items:[read(mention)]},
    {source:"timetracker",status:"success",unreadCount:0,pendingCount:1,items:[approval]}]};},async markRead(i){marked.push(i.id);}})});
 await host.refresh();const before=loads;
 assert.equal(await host.markAllRead(),1);
 assert.deepEqual(marked,[mention.id]);assert.equal(loads,before+1);
 assert.equal(host.getSnapshot().items.find(i=>i.id===mention.id).isUnread,false);
 host.dispose();
});
test("the panel: three tabs, Unread only, menu with Mark all as read; opening reads the item",()=>{
 const shell=readFileSync(new URL("../monday-inspired-ui.js",import.meta.url),"utf8");
 for(const f of ["all","mentioned","assigned"])assert.match(shell,new RegExp('data-aps-monday-filter="'+f+'"'));
 assert.match(shell,/>Assigned to me</);assert.match(shell,/data-notify-unread-only/);assert.match(shell,/data-notify-mark-all/);
 assert.match(shell,/Search notifications by people, boards, and more/);
 assert.match(shell,/if \(item\.isUnread && !item\.requiresAction\) window\.dispatchEvent\(new CustomEvent\('apsyntra:notifications:mark-read'/);
 assert.doesNotMatch(shell,/mountNotificationTools|data-aps-monday-filter="unread"/);
 const sql=readFileSync(new URL("../../supabase/migrations/20261225130000_cp_notify_02_mention_details.sql",import.meta.url),"utf8");
 assert.match(sql,/m\.recipient_id=auth\.uid\(\)/);assert.match(sql,/wm_board_update_social_scope_v1\(u\.board_id,u\.item_id,u\.id,'view'\)/);
 assert.match(readFileSync(new URL("../data.js",import.meta.url),"utf8"),/'wm_board_update_mention_details_v1'/);
});
