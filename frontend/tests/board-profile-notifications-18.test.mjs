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
