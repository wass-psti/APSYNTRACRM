import assert from 'node:assert/strict';
import {test} from 'node:test';
import {projectMaterialSourcingFeatures} from '../apps/MaterialSourcing/feature-capabilities.js';
import {renderMaterialSourcingAddMaterial} from '../material-sourcing-add-material.js';
import {createRequestorRegisterEntry,recoverRequestorRegisterCreation} from '../material-sourcing-atomic-create.js';
import {WORK_MANAGEMENT_WORKSPACE_ID as ws} from '../workspace-identity.js';
import {MATERIAL_SOURCING_BOARD_ID as board,MATERIAL_SOURCING_GROUP as group} from '../material-sourcing-schema-plan.js';

const actor='10000000-0000-4000-8000-000000000001';
const rid='20000000-0000-4000-8000-000000000001';
const entry='30000000-0000-4000-8000-000000000001';
const ordinary=[{name:'Quantity',columnId:'915dea1d-1020-4145-b92b-2d3e6c9e8d9d',value:3}];
const plan={partNumber:'Fixture part',ordinary,protectedValues:[]};
function fixture(){
 const auth={isSignedIn:true,userId:actor,getVerifiedUser:async()=>({id:actor})};
 const calls=[],map=new Map();
 const storage={getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value),removeItem:key=>map.delete(key)};
 const receipt={request_id:rid,item_id:entry,part_number:'Fixture part',status:'committed',created:true};
 const api={context:async()=>({workspace_id:ws,user_id:actor,profile:{status:'active'}}),
  rpc:async(name,args)=>{calls.push({name,args});return receipt;}};
 return {api,auth,calls,map,storage,locks:null,workspaceId:ws,form:{},newRequestId:rid,plan};
}
test('signed opt-in allows only Requestor register creation, without granting admin actions',()=>{
 const params={role:'REQUESTOR',capabilities:['view','create'],boardView:false,boardEdit:false};
 assert.equal(projectMaterialSourcingFeatures(params).canCreateRegisterAsRequestor,false);
 const projected=projectMaterialSourcingFeatures({...params,requestorRegisterCreate:true});
 assert.equal(projected.canCreateRegisterAsRequestor,true);
 for(const key of ['canCreateMaterial','canImportMaterials','canBatchOperations','canArchiveRestore','canViewCommercial'])
  assert.equal(projected[key],false,key);
 assert.equal(projectMaterialSourcingFeatures({...params,role:'VIEWER',requestorRegisterCreate:true}).canCreateRegisterAsRequestor,false);
});
test('Requestor Add Material form excludes pricing and vendor controls',()=>{
 const detail={board:{id:board,name:'Material Request Hub',status:'active'},groups:[group],columns:[]};
 const html=renderMaterialSourcingAddMaterial(detail,{requestorMode:true,showSetup:false});
 assert.match(html,/id="mrh-add-material-form"/);
 assert.match(html,/name="partNumber"/);
 assert.doesNotMatch(html,/name="(?:buying|currency|shipping|shippingCurrency|vendor)"/);
 assert.doesNotMatch(html,/data-action="mrh-activate-public"/);
 assert.match(renderMaterialSourcingAddMaterial(detail,{canCreate:true}),/name="buying"/);
});
test('create uses signed narrow RPC, never an admin edit or protected data write',async()=>{
 const f=fixture();
 const result=await createRequestorRegisterEntry(f);
 assert.equal(result.itemId,entry);
 assert.equal(result.recovered,false);
 assert.deepEqual(f.calls,[{name:'mrh_requestor_register_create_v1',
  args:{p_request_id:rid,p_part_number:'Fixture part',p_public_fields:[{name:'Quantity',value:3}]}}]);
 assert.equal(f.map.size,0);
});
test('lost response retains opaque request ID and can read back before submitting again',async()=>{
 const f=fixture(),normal=f.api.rpc;
 f.api.rpc=async()=>{throw Error('temporary');};
 await assert.rejects(createRequestorRegisterEntry(f),/temporary/);
 assert.deepEqual([...f.map.values()],[rid]);
 f.api.rpc=async (...args)=>({...await normal(...args),created:false});
 const result=await recoverRequestorRegisterCreation(f);
 assert.equal(result.recovered,true);
 assert.equal(result.itemId,entry);
 assert.deepEqual(f.calls,[{name:'mrh_requestor_register_create_v1',args:{p_request_id:rid}}]);
 assert.equal(f.map.size,0);
});
test('protected payload or foreign session is rejected before issuing a write',async()=>{
 const f=fixture();
 await assert.rejects(createRequestorRegisterEntry({...f,plan:{...plan,protectedValues:[{name:'Buying Price',value:1}]}}),/ordinary/);
 f.api.context=async()=>({workspace_id:'wrong',user_id:actor,profile:{status:'active'}});
 await assert.rejects(createRequestorRegisterEntry(f),/workspace or session/);
 assert.equal(f.calls.length,0);
});
