import test from 'node:test';
import assert from 'node:assert/strict';
import {projectMaterialSourcingFeatures} from '../apps/MaterialSourcing/feature-capabilities.js';

const roleCapabilities={
 ADMIN:['view','create','edit','approve','reject','release','comment','attach','admin'],
 REQUESTOR:['view','create','edit','comment','attach'],
 APPROVER:['view','approve','reject','comment','attach'],
 WAREHOUSE:['view','release','comment','attach'],
 VIEWER:['view']
};

test('all five MRH roles preserve request capabilities without treating request creation as material creation',()=>{
 for(const [role,capabilities] of Object.entries(roleCapabilities)){
  const features=projectMaterialSourcingFeatures({role,capabilities,boardView:true,boardEdit:true});
  assert.equal(features.role,role);
  assert.equal(features.canViewMaterials,true);
  assert.equal(features.canOpenAddMaterial,true);
  assert.equal(features.canViewCommercial,true);
  assert.equal(features.canViewProcurement,true);
  assert.equal(features.canCreateMaterial,role==='ADMIN');
  assert.equal(features.canImportMaterials,role==='ADMIN');
  assert.equal(features.canBatchOperations,true);
  assert.equal(features.canArchiveRestore,true);
  assert.equal(features.canCreateRequests,capabilities.includes('create'));
  assert.equal(features.canEditRequests,capabilities.includes('edit'));
  assert.equal(features.canApproveRequests,capabilities.includes('approve'));
  assert.equal(features.canRejectRequests,capabilities.includes('reject'));
  assert.equal(features.canReleaseRequests,capabilities.includes('release'));
  assert.equal(features.canComment,capabilities.includes('comment'));
  assert.equal(features.canAttach,capabilities.includes('attach'));
  assert.equal(features.canAdministerMRH,capabilities.includes('admin'));
  assert.deepEqual(features.capabilities,capabilities);
 }
});

test('ordinary entry keeps Add Material discoverable without fabricating board editing or commercial access',()=>{
 for(const [role,capabilities] of Object.entries(roleCapabilities)){
  const features=projectMaterialSourcingFeatures({role,capabilities,boardView:false,boardEdit:false});
  assert.equal(features.canViewMaterials,true);
  assert.equal(features.canOpenAddMaterial,true);
  assert.equal(features.canCreateMaterial,false);
  assert.equal(features.canImportMaterials,false);
  assert.equal(features.canBatchOperations,false);
  assert.equal(features.canArchiveRestore,false);
  assert.equal(features.canViewCommercial,false);
  assert.equal(features.canViewProcurement,false);
  assert.equal(features.canViewSupplierReferences,false);
 }
});

test('material creation remains ADMIN plus existing board EDIT, independently of request-level create',()=>{
 const admin=projectMaterialSourcingFeatures({role:'ADMIN',capabilities:roleCapabilities.ADMIN,boardView:true,boardEdit:false});
 const requestor=projectMaterialSourcingFeatures({role:'REQUESTOR',capabilities:roleCapabilities.REQUESTOR,boardView:true,boardEdit:true});
 assert.equal(admin.canCreateMaterial,false);
 assert.equal(requestor.capabilities.includes('create'),true);
 assert.equal(requestor.canCreateMaterial,false);
 assert.equal(requestor.canArchiveRestore,true);
});

test('board-only viewers retain existing board VIEW/EDIT features without an invented MRH role',()=>{
 const features=projectMaterialSourcingFeatures({role:null,capabilities:[],boardView:true,boardEdit:true});
 assert.equal(features.role,null);
 assert.equal(features.canViewMaterials,true);
 assert.equal(features.canOpenAddMaterial,true);
 assert.equal(features.canCreateMaterial,false);
 assert.equal(features.canImportMaterials,false);
 assert.equal(features.canBatchOperations,true);
 assert.equal(features.canArchiveRestore,true);
 assert.equal(features.canViewCommercial,true);
 assert.equal(features.canViewProcurement,true);
 assert.equal(features.canViewSupplierReferences,true);
});
test('invalid or incomplete role projections do not expose optional actions',()=>{
 for(const input of [
  {role:'UNKNOWN',capabilities:['view'],boardView:true,boardEdit:true},
  {role:'ADMIN',capabilities:['view','invented'],boardView:true,boardEdit:true},
  {role:'ADMIN',capabilities:['view','view'],boardView:true,boardEdit:true},
  {role:'ADMIN',capabilities:['view'],boardView:'yes',boardEdit:true},
  {role:'ADMIN',capabilities:['view'],boardView:false,boardEdit:true},
  {role:'ADMIN',capabilities:null,boardView:true,boardEdit:true}
 ]){
  const features=projectMaterialSourcingFeatures(input);
  assert.equal(features.canViewMaterials,false);
  assert.equal(features.canCreateMaterial,false);
  assert.equal(features.canImportMaterials,false);
 }
});
