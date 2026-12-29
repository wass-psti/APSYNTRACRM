import assert from 'node:assert/strict';
import test from 'node:test';
import { DomainApi } from '../data.js';
import { TradeLinkDomainClient } from '../tradelink-domain-client.js';
import { TRADELINK_BOARD_ID as tlBoard } from '../tradelink-board-items.js';
import { createProjectLeadsRepository } from '../apps/ProjectLeads/native-repository.js';
import { createIntracomRepository } from '../apps/Intracom/native-repository.js';
import { readMaterialSourcingEntry } from '../apps/MaterialSourcing/native-entry.js';
import { MATERIAL_SOURCING_BOARD_ID as mrhBoard, MATERIAL_SOURCING_GROUP as mrhGroup } from '../material-sourcing-schema-plan.js';
import { WORK_MANAGEMENT_WORKSPACE_ID as workspace } from '../workspace-identity.js';
import { readChatroomReactions } from '../apps/Chatroom/ui/reaction-service.ts';
import { readChatroomPolls } from '../apps/Chatroom/ui/poll-service.ts';
import { loadUnreadMentions } from '../apps/Chatroom/ui/mention-inbox-service.ts';

const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
const user=id(1), board=id(2), actor=id(3), conversationId=id(4);
const roles=['engineer','sales_estimator','viewer','admin'];
const watched=['tl03_quotation_configuration','project_leads_context_v1','project_leads_configuration_v1','project_leads_registry_filtered_v1','intracom_directory_v1','mrh_native_ordinary_page','chatroom_read_reactions_v1','chatroom_read_polls_v1','chatroom_list_mentions_v1'];
const staff={contract:'intracom-directory-v1',workspaceId:workspace,actor:{id:user},departments:[{id:'ENG'}],people:[{id:actor}],officeAvailable:false};
const mrhPage={contract:'mrh-native-ordinary-v1',workspaceId:workspace,userId:user,role:'VIEWER',boardView:false,board:{id:mrhBoard,workspace_id:workspace,name:'Material Request Hub',status:'active'},groups:[{id:mrhGroup.id,board_id:mrhBoard,title:mrhGroup.title}],columns:[],items:[],values:[],counts:{total_count:0,active_count:0,archived_count:0},has_more:false,next_cursor:null};

function setup(){
 const log=[];
 let boardLoads=0, role='engineer', creatorIsGm=false, hasChatAccess=true;
 const auth={userId:user,accessToken:'fixture-token',isSignedIn:true,getVerifiedUser:async()=>({id:user}),authorized:async(path,opts)=>{
   const name=path.split('/').at(-1),args=opts.body;
   log.push({name,args,requestKind:opts.requestKind,retryableRead:opts.retryableRead,preflightCacheEligible:opts.preflightCacheEligible});
   const envelope={workspaceId:workspace,conversationId};
   const project={workspaceId:workspace,crmUserId:user,actor:{id:actor,role,commercial:['admin','sales_estimator'].includes(role)}};
   switch(name){
    case 'wm_auth_access_context':return {user_id:user,workspace_id:workspace,profile:{status:'active'}};
    case 'work_board_access':return true;
    case 'tl03_quotation_configuration':return {enabled:true,documentId:args.p_document_id,creatorIsGm};
    case 'project_leads_context_v1':return {contract:'project-leads-context-v1',...project};
    case 'project_leads_configuration_v1':return {contract:'project-leads-configuration-v1',...project,stages:[],types:[],sources:[],lostReasons:[],currencies:[],assignees:[]};
    case 'project_leads_registry_filtered_v1':return {contract:'project-leads-registry-v1',...project,items:[],nextCursor:null};
    case 'intracom_directory_v1':return structuredClone(staff);
    case 'mrh_native_ordinary_page':return structuredClone(mrhPage);
    case 'material_request_hub_bootstrap':return {workspaceId:workspace,role:'VIEWER',capabilities:['view']};
    case 'chatroom_read_reactions_v1':case 'chatroom_read_polls_v1':if(!hasChatAccess)throw Object.assign(Error('Access denied'),{status:403}); return {...envelope,items:[]};
    case 'chatroom_list_mentions_v1':if(!hasChatAccess)throw Object.assign(Error('Access denied'),{status:403}); return {...envelope,mentions:[],hasMore:false};
    default: throw new Error('Unexpected RPC '+name);
   }
 }};
 const api=new DomainApi(auth);
 // Actual app methods and DomainApi.boardCached are used. Only network and
 // board response producer are substituted to avoid production writes/reads.
 api.board=async(boardId)=>{
  boardLoads++;
  return {board:{id:boardId,workspace_id:workspace,name:boardId===tlBoard?'TradeLink':'Fixture Board',status:'active',description:boardId===tlBoard?'[APSYNTRA:MODULE:tradelink:v1]':''},items:[],columns:[],values:[],groups:[],members:[]};
 };
 const scope={userId:user,workspaceId:workspace,maxAgeMs:8000};
 const tl=new TradeLinkDomainClient({api,auth});
 const pl=createProjectLeadsRepository({auth,api,workspaceId:workspace});
 const ic=createIntracomRepository({auth,api,workspaceId:workspace});
 return {auth,api,log,scope,tl,pl,ic,readBoard:()=>api.boardCached(board,scope),
  readMrh:()=>readMaterialSourcingEntry({api,auth,userId:user,workspaceId:workspace,readFullBoard:async()=>{throw Error('ordinary must not load full board');}}),
  setRole:x=>{assert.ok(roles.includes(x));role=x},setCreator:x=>creatorIsGm=x,revokeChat:()=>hasChatAccess=false,getBoardLoads:()=>boardLoads};
}

test('reviewed application reads never invalidate unrelated Board caches or cache authorization results',async()=>{
 const s=setup();
 const expected=await s.readBoard();
 const outputs=[];
 for(let i=0;i<20;i++){
  outputs.push([await s.tl.quotationConfiguration(),await s.pl.context(),await s.pl.configuration(),await s.pl.registry({filters:{typeKey:'project'}}),
   await s.ic.loadDirectory(),await s.readMrh(),
   await readChatroomReactions(s.api,workspace,conversationId,[1]),
   await readChatroomPolls(s.api,workspace,conversationId,[1]),
   await loadUnreadMentions(s.api,workspace,conversationId)]);
  assert.deepEqual(await s.readBoard(),expected);
 }
 for(const x of outputs)assert.deepEqual(x,outputs[0]);
 assert.equal(s.log.length,240);
 const calls=s.log.filter(x=>watched.includes(x.name));
 assert.equal(calls.length,180);
 for(const name of watched)assert.equal(calls.filter(x=>x.name===name).length,20);
 for(const c of calls){
  assert.equal(c.requestKind,'unknown');
  assert.equal(c.retryableRead,false);
  assert.equal(c.preflightCacheEligible,false);
 }
 assert.equal(s.api.contextReadGeneration,0);
 assert.equal(s.getBoardLoads(),2);
 s.setCreator(true);
 assert.equal((await s.tl.quotationConfiguration()).creatorIsGm,true);
 s.setRole('viewer');
 await assert.rejects(s.pl.context(),/access changed/);
 s.revokeChat();
 await assert.rejects(loadUnreadMentions(s.api,workspace,conversationId),/Access denied/);
 s.auth.accessToken='new-fixture-token';
 const before=s.getBoardLoads();
 await s.readBoard();
 assert.equal(s.getBoardLoads(),before+1);
});

test('simultaneous application checks still use separate signed reads',async()=>{
 const s=setup();
 await s.readBoard();
 await Promise.all(Array.from({length:6},()=>s.ic.loadDirectory()));
 assert.equal(s.log.filter(c=>c.name==='intracom_directory_v1').length,6);
 await Promise.all(Array.from({length:6},()=>s.pl.context()));
 assert.equal(s.log.filter(c=>c.name==='project_leads_context_v1').length,6);
 await Promise.all(Array.from({length:6},()=>loadUnreadMentions(s.api,workspace,conversationId)));
 assert.equal(s.log.filter(c=>c.name==='chatroom_list_mentions_v1').length,6);
 assert.equal(s.api.contextReadGeneration,0);
 await s.readBoard();
 assert.equal(s.getBoardLoads(),1);
});
