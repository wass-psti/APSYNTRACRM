import test from 'node:test';
import assert from 'node:assert/strict';
import {createAuxiliaryNativeSearchAdapters,readNativeSearchRecordDetail} from '../global-search-native-apps.js';
import {createNativeSearchRegistry} from '../global-search-adapters.js';
import {WORK_MANAGEMENT_WORKSPACE_ID as workspaceId} from '../workspace-identity.js';

const user='70000000-0000-4000-8000-000000000001';
const threadId='70000000-0000-4000-8000-000000000002';
const replyId='70000000-0000-4000-8000-000000000003';
const createdAt='2026-12-11T08:00:00.000Z';
const otherWorkspace='70000000-0000-4000-8000-000000000099';
const listRow={
 id:threadId,reference:'IC-0042',departmentId:'ENG',publicationDepartmentId:'ENG',
 type:'Request',title:'Pump seal issue',status:'Open',priority:'High',ownerId:user,
 createdAt,lastActivity:createdAt,version:3,pinned:false,targetDate:null,nextAction:null,
 waitingOn:null,waitingFor:null,waitingSince:null,tags:['pump','maintenance'],
 match:{label:'Description',target:null,excerpt:'Pump seal is leaking.'}
};
const thread={
 id:threadId,version:3,reference:'IC-0042',department_id:'ENG',publication_department_id:'ENG',
 thread_type:'Request',title:'Pump seal issue',status:'Open',priority:'High',owner_id:user,
 created_at:createdAt,last_activity:createdAt,body:'Pump seal is leaking.',tags:['pump','maintenance'],
 target_date:null,next_action:null,waiting_on:null,waiting_for:null,waiting_since:null,pinned:false
};
function fixture(){
 const calls=[];
 const auth={isSignedIn:true,userId:user};
 const api={async rpc(name,args){
  calls.push({name,args});
  if(name==='intracom_list_v1')return {contract:'intracom-list-v1',workspaceId,items:[structuredClone(listRow)],nextCursor:null};
  if(name==='intracom_detail_v1')return {contract:'intracom-detail-v1',workspaceId,thread:structuredClone(thread),
   replies:[{id:replyId,authorId:user,author:{name:'Alex'},publicationDepartmentId:'ENG',createdAt,hidden:false,
    body:'Pump seal is leaking.',quotedReplyId:null,mentions:[]},
    {id:'70000000-0000-4000-8000-000000000004',authorId:user,author:{name:'Casey'},publicationDepartmentId:'ENG',createdAt,hidden:true,
     body:'SHOULD_NOT_SHOW',quotedReplyId:null,mentions:[]}],events:[],resolutions:[{id:'70000000-0000-4000-8000-000000000005',outcome:'Approved',summary:'Replace seal'}],revisionCount:2};
  throw new Error('Unexpected IntraCom RPC '+name);
 }};
 return {auth,api,calls};
}

function intracomAdapter(auth,api){
 return createAuxiliaryNativeSearchAdapters({auth,api}).find(adapter=>adapter.id==='intracom-discussions');
}

test('IntraCom global search uses the existing signed list contract and exact result route',async()=>{
 const {auth,api,calls}=fixture();
 const adapter=intracomAdapter(auth,api);
 assert.ok(adapter);
 const registry=createNativeSearchRegistry([adapter],{limit:20});
 const result=await registry.search('pump seal',{userId:user,workspaceId});
 assert.equal(result.errors.length,0,JSON.stringify(result.errors));
 assert.equal(result.results.length,1);
 assert.equal(result.results[0].applicationId,'intracom');
 assert.equal(result.results[0].recordType,'Discussion');
 assert.equal(result.results[0].recordId,threadId);
 assert.equal(result.results[0].href,'#/intracom');
 assert.equal(result.results[0].excerpt,'Pump seal is leaking.');
 assert.deepEqual(calls,[{name:'intracom_list_v1',args:{p_workspace_id:workspaceId,
  p_filter:{query:'pump seal',sort:'relevance'},p_limit:20,p_cursor:null}}]);
});

test('IntraCom search remains bounded and makes no RPC outside Work Management or for short queries',async()=>{
 const {auth,api,calls}=fixture();
 const adapter=intracomAdapter(auth,api);
 assert.deepEqual(await adapter.read('p',{userId:user,workspaceId,limit:20}),[]);
 assert.deepEqual(await adapter.read('pump',{userId:user,workspaceId:otherWorkspace,limit:20}),[]);
 assert.deepEqual(calls,[]);
 const longQuery='pump '.repeat(40);
 const rows=await adapter.read(longQuery,{userId:user,workspaceId,limit:99});
 assert.equal(rows.length,1);
 assert.equal(calls[0].name,'intracom_list_v1');
 assert.equal(calls[0].args.p_filter.query.length,120);
 assert.equal(calls[0].args.p_limit,20);
});

test('IntraCom selected-record detail uses intracom_detail_v1 without marking the thread read',async()=>{
 const {auth,api,calls}=fixture();
 const detail=await readNativeSearchRecordDetail({applicationId:'intracom',recordId:threadId,auth,api,workspaceId});
 assert.equal(detail.id,threadId);
 assert.equal(detail.reference,'IC-0042');
 assert.equal(detail.title,'Pump seal issue');
 assert.equal(detail.replyCount,2);
 assert.match(detail.replySummaries,/Alex: Pump seal is leaking/);
 assert.match(detail.replySummaries,/Hidden reply/);
 assert.equal(detail.replySummaries.includes('SHOULD_NOT_SHOW'),false);
 assert.equal(detail.resolutionCount,1);
 assert.match(detail.resolutionSummaries,/Approved: Replace seal/);
 assert.equal(detail.revisionCount,2);
 assert.deepEqual(calls.map(call=>call.name),['intracom_detail_v1']);
 assert.equal(calls.some(call=>/submit|mark.*read|notification.*read/i.test(call.name)),false);
});

test('IntraCom detail rejects an unrelated workspace and malformed thread ID before reading',async()=>{
 const {auth,api,calls}=fixture();
 await assert.rejects(readNativeSearchRecordDetail({applicationId:'intracom',recordId:threadId,auth,api,workspaceId:otherWorkspace}),/Work Management/);
 await assert.rejects(readNativeSearchRecordDetail({applicationId:'intracom',recordId:'not-a-uuid',auth,api,workspaceId}),/discussion identifier/);
 assert.deepEqual(calls,[]);
});
