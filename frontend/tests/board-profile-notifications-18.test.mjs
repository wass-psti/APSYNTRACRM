import test from 'node:test';
import assert from 'node:assert/strict';
import {createBoardDesktopDelivery} from '../notification-host.js';

test('desktop delivery is opt-in, signed-receipt scoped, never replays historical events and ignores unrelated notifications',()=>{
 const shown=[];
 class Notification {
  static permission='granted';
  constructor(title,options){shown.push({title,options});}
 }
 const delivery=createBoardDesktopDelivery({Notification});
 const row=(id,minute,extra={})=>({id,source:'boards',kind:'mention',isUnread:true,createdAt:`2027-01-01T00:${minute}:00Z`,...extra});
 const receipt=(minute,enabled,items=[])=>({status:'success',desktopEnabled:enabled,desktopObservedAt:`2027-01-01T00:${minute}:00Z`,items});
 delivery.observe(receipt('02',false,[row('history','01')]));
 delivery.observe(receipt('03',true,[row('old','02')]));
 assert.equal(shown.length,0);
 assert.equal(delivery.shouldPoll(),true);
 delivery.observe(receipt('05',true,[row('new','04'),row('old','02'),row('other','04',{source:'timetracker'}),row('read','04',{isUnread:false})]));
 assert.equal(shown.length,1);
 assert.equal(shown[0].title,'New Boards activity');
 assert.equal(shown[0].options.body,'Open APSYNTRA to view your notifications.');
 delivery.observe(receipt('05',true,[row('new','04')]));
 delivery.observe(receipt('04',true,[row('stale','03')]));
 assert.equal(shown.length,1);
 Notification.permission='denied';
 assert.equal(delivery.shouldPoll(),false);
 delivery.observe(receipt('07',true,[row('blocked','06')]));
 assert.equal(shown.length,1);
 Notification.permission='granted';
 delivery.observe(receipt('08',false,[row('disabled','08')]));
 assert.equal(delivery.shouldPoll(),false);
 delivery.reset();
 delivery.observe(receipt('09',true,[row('foreign-history','08')]));
 assert.equal(shown.length,1);
 delivery.observe(receipt('11',true,[row('reminder','10',{kind:'reminder'})]));
 assert.equal(shown.length,2);
});

import {createNotificationSources} from '../notification-sources.js';
test('native reply and reaction inbox uses signed projection and correct read receipt',async()=>{
 const userId='00000000-0000-4000-8000-000000000003',workspaceId='00000000-0000-4000-8000-000000000002',boardId='00000000-0000-4000-8000-000000000001',itemId='00000000-0000-4000-8000-000000000041',id='00000000-0000-4000-8000-000000000061';
 const auth={isSignedIn:true,userId,accessToken:'fixture'};
 const empty={workspaceId,userId,items:[],unread:0};
 const activity={...empty,unread:1,items:[{id,kind:'own_reply',boardId,itemId,updateId:'1',replyId:null,boardName:'Fixture',itemTitle:'Item',createdAt:'2027-01-01T00:00:00Z',readAt:null}]};
 const calls=[];
 const api={rpc:async(name,args)=>{calls.push(name);if(name==='wm_board_update_inbox_v4')return {mentions:empty,reminders:empty,activities:activity,desktopEnabled:true,desktopObservedAt:'2027-01-01T00:01:00Z'};if(name==='wm_board_activity_notification_read_v1')return args.p_id;throw Error('Unexpected RPC '+name);}};
 const client=createNotificationSources({auth,api,workspaceId,orderIntakeClient:{}});
 const receipt=await client.loadBoardMentions();
 assert.equal(receipt.unreadCount,1);assert.equal(receipt.desktopEnabled,true);assert.equal(receipt.items[0].kind,'own_reply');
 assert.equal(await client.markRead(receipt.items[0]),id);
 assert.deepEqual(calls,['wm_board_update_inbox_v4','wm_board_activity_notification_read_v1']);
 activity.userId='foreign';await assert.rejects(()=>client.loadBoardMentions(),/scope is invalid/);
});

test('v4 delivers owned, followed and primary-assignment events with correct scope and read receipts',async()=>{
 const userId='00000000-0000-4000-8000-000000000003',workspaceId='00000000-0000-4000-8000-000000000002',boardId='00000000-0000-4000-8000-000000000001',itemId='00000000-0000-4000-8000-000000000041';
 const auth={isSignedIn:true,userId,accessToken:'fixture'};
 const empty={workspaceId,userId,items:[],unread:0};
 const items=['owned','subscribed','assigned'].map((kind,i)=>({id:'00000000-0000-4000-8000-00000000006'+i,kind,boardId,itemId,updateId:kind==='assigned'?null:'1',replyId:null,boardName:'Fixture',itemTitle:'Item',createdAt:'2027-01-01T00:00:00Z',readAt:null}));
 const calls=[];const activities={...empty,items,unread:3};
 const api={rpc:async(name,args)=>{calls.push(name);if(name==='wm_board_update_inbox_v4')return {mentions:empty,reminders:empty,activities};if(name==='wm_board_activity_notification_read_v1')return args.p_id;throw Error(name);}};
 const client=createNotificationSources({auth,api,workspaceId,orderIntakeClient:{}});
 const receipt=await client.loadBoardMentions();
 assert.equal(receipt.unreadCount,3);
 for(const row of receipt.items){assert.equal(await client.markRead(row),row.sourceId);assert.match(row.href,/updateItem=/);if(row.kind==='assigned')assert.doesNotMatch(row.href,/&update=/);}
 items[2].updateId='123';await assert.rejects(()=>client.loadBoardMentions(),/Invalid Board activity/);
});
