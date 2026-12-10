import test from 'node:test';
import assert from 'node:assert/strict';
import {createChatroomSearchAdapters,readChatroomSearchRecordDetail} from '../global-search-auxiliary-chatroom.js';
import {createNativeSearchRegistry} from '../global-search-adapters.js';
import {WORK_MANAGEMENT_WORKSPACE_ID as workspaceId} from '../workspace-identity.js';

const user='50000000-0000-4000-8000-000000000001';
const conversationId='50000000-0000-4000-8000-000000000002';
const messageId='50000000-0000-4000-8000-000000000003';
const sender='50000000-0000-4000-8000-000000000004';
const participant='50000000-0000-4000-8000-000000000005';
const createdAt='2026-12-10T10:00:00.000Z';
const message={id:messageId,sequence:1,senderId:sender,senderName:'Alex Engineer',
 body:'Pump maintenance is scheduled.',media:null,createdAt,editedAt:null,deletedAt:null,
 revision:null,recipientCount:2,deliveredCount:2,readCount:1};
const conversation={id:conversationId,kind:'group',title:'Pump Team',displayName:'Pump Team',
 participants:[{id:sender,name:'Alex Engineer',lastReadSequence:1,lastDeliveredSequence:1},
  {id:participant,name:'Sam Operator',lastReadSequence:0,lastDeliveredSequence:1}],
 lastMessage:message,lastMessageAt:createdAt,unreadCount:1,createdAt,
 managementVersion:1,canManageMembers:false,batchAddSupported:false,mediaSupported:false,lastSequence:1};
function fixture(){
 const calls=[];
 const auth={isSignedIn:true,userId:user,async getVerifiedUser(){return {id:user};}};
 const api={
  async context(){return {user_id:user,workspace_id:workspaceId};},
  async rpc(name,args){
   calls.push({name,args});
   if(name==='chatroom_list_conversations_v1')return {workspaceId,conversations:[structuredClone(conversation)]};
   if(name==='chatroom_list_messages_v1')return {workspaceId,conversationId:args.p_conversation_id,
    messages:[structuredClone(message)],hasMore:false};
   throw new Error('Unexpected RPC '+name);
  }
 };
 return {auth,api,calls};
}

test('Chatroom global search uses the existing signed conversation projection',async()=>{
 const {auth,api,calls}=fixture();
 const adapters=createChatroomSearchAdapters({auth,api});
 assert.equal(adapters.length,1);
 const registry=createNativeSearchRegistry(adapters,{limit:20});
 const result=await registry.search('pump',{userId:user,workspaceId});
 assert.equal(result.errors.length,0,JSON.stringify(result.errors));
 assert.equal(result.results.length,1);
 assert.equal(result.results[0].applicationId,'chatroom');
 assert.equal(result.results[0].recordId,conversationId);
 assert.equal(result.results[0].href,'#/chatroom');
 assert.ok(calls.some(call=>call.name==='chatroom_list_conversations_v1'));
 assert.equal(calls.some(call=>/send|edit|delete|mark_.*read/i.test(call.name)),false);
});

test('Chatroom detail reader resolves the selected conversation and its persisted messages',async()=>{
 const {auth,api,calls}=fixture();
 const result=await readChatroomSearchRecordDetail({
  applicationId:'chatroom',recordId:conversationId,auth,api,workspaceId
 });
 assert.equal(result.id,conversationId);
 assert.equal(result.displayName,'Pump Team');
 assert.equal(result.messages.length,1);
 assert.equal(result.messages[0].id,messageId);
 assert.ok(calls.some(call=>call.name==='chatroom_list_messages_v1'&&call.args.p_conversation_id===conversationId&&call.args.p_limit===50&&call.args.p_before_sequence===null));
});

test('Chatroom search rejects a changed signed workspace',async()=>{
 const {auth,api}=fixture();
 const adapter=createChatroomSearchAdapters({auth,api})[0];
 api.context=async()=>({user_id:user,workspace_id:'50000000-0000-4000-8000-000000000099'});
 await assert.rejects(adapter.read('pump',{userId:user,workspaceId}),/context changed/);
});

test('Chatroom search requires every query term and respects the requested limit',async()=>{
 const {auth,api}=fixture();
 const adapter=createChatroomSearchAdapters({auth,api})[0];
 const result=await adapter.read('pump team',{userId:user,workspaceId,limit:1});
 assert.equal(result.length,1);
 assert.equal(result[0].id,conversationId);
 assert.deepEqual(await adapter.read('pump unrelated',{userId:user,workspaceId}),[]);
});
