import test from 'node:test';
import assert from 'node:assert/strict';
import {projectMaterialRegistry,publicCell,nativeColumns,operationalColumns,sortMaterialRegistryRows} from '../apps/MaterialSourcing/registry-model.js';
import {renderNativeMaterialSourcing} from '../apps/MaterialSourcing/native-screen.js';
import {projectMaterialSourcingFeatures} from '../apps/MaterialSourcing/feature-capabilities.js';
import {materialTrackerRows,filterMaterialTrackerRows,materialTrackerPublicCsv} from '../material-sourcing-tracker.js';
import {fixture,workspaceId,id} from '../../scripts/fixtures/cp-ms-crm-03-fixture.mjs';

const now=new Date('2026-11-27T12:00:00Z');
const roles={
 ADMIN:['view','create','edit','approve','reject','release','comment','attach','admin'],
 REQUESTOR:['view','create','edit','comment','attach'],
 APPROVER:['view','approve','reject','comment','attach'],
 WAREHOUSE:['view','release','comment','attach'],
 VIEWER:['view']
};
const project=(detail=fixture(),filters={},options={})=>projectMaterialRegistry(detail,filters,now,{workspaceId,...options});

test('registry model retains all public row identities, filter counts and zero values',()=>{
 const detail=fixture();
 for(const filters of [{},{source:'Local'},{source:'Import'},{source:'Unknown'},{search:'Synthetic Brand'},{overdue:true},{search:'no-match'}]){
  const expected=filterMaterialTrackerRows(materialTrackerRows(detail,{today:now}),filters);
  const model=project(detail,filters);
  assert.deepEqual(model.records.map(row=>row.record.id),expected.map(row=>row.id));
  assert.deepEqual(model.records.map(row=>row.overdue),expected.map(row=>row.overdue));
  assert.deepEqual([model.local,model.imported,model.unknown],[1,1,1]);
  assert.equal(model.all.length,3);
  assert.equal(materialTrackerPublicCsv(filterMaterialTrackerRows(model.all,filters)),materialTrackerPublicCsv(expected));
 }
 assert.equal(publicCell(project().records[0].record,'quantity').display,0);
 assert.equal(publicCell(project().records[2].record,'quantity').display,'—');
});

test('registry preserves all five role projections and independent board capabilities',()=>{
 for(const [role,capabilities] of Object.entries(roles)){
  for(const [boardView,boardEdit] of [[false,false],[true,false],[true,true]]){
   const features=projectMaterialSourcingFeatures({role,capabilities,boardView,boardEdit});
   const opts={workspaceId,ordinaryOnly:!boardView,automatic:true,featureCapabilities:features};
   const model=projectMaterialRegistry(fixture(),{},now,opts);
   assert.equal(model.features,features);
   assert.equal(model.columns.length,boardView?25:9);
   assert.deepEqual(model.columns,boardView?operationalColumns:nativeColumns.filter(([,,kind])=>kind==='public'||kind==='identity'));
   const html=renderNativeMaterialSourcing(fixture(),{},now,opts);
   assert.equal((html.match(/scope="col"/g)||[]).length,model.columns.length);
   assert.equal(html.includes('data-ms-auto-commercial'),features.canViewCommercial);
   assert.equal(html.includes('data-action="mrh-native-procurement"'),features.canViewProcurement);
   assert.equal(html.includes('data-action="mrh-native-import"'),features.canImportMaterials);
   assert.equal(html.includes('data-action="mrh-native-batch"'),features.canBatchOperations);
   assert.equal(html.includes('data-action="mrh-native-archive"'),features.canArchiveRestore);
  }
 }
});

test('registry keeps creator identity and trimmed account name separate',()=>{
 const detail=fixture();
 detail.items[0].created_by=id(777);
 detail.items[1].created_by=id(778);
 detail.members=[{user_id:id(777),display_name:'  Fixture creator  '}];
 const model=project(detail,{}, {automatic:true});
 assert.equal(model.records[0].creatorId,id(777));
 assert.equal(model.records[0].creatorName,'Fixture creator');
 assert.equal(model.records[1].creatorId,id(778));
 assert.equal(model.records[1].creatorName,undefined);
});

test('partial, archived and invalid scopes retain existing reconciliation semantics',()=>{
 const detail=fixture();
 detail.items[2].archived_at='2026-11-26T00:00:00Z';
 detail.pagination={has_more:true,total_count:100,next_cursor:'fixture'};
 const model=project(detail);
 assert.equal(model.heading,'Loaded items');
 assert.equal(model.records.length,2);
 assert.equal(model.archivedRows[0].id,detail.items[2].id);
 assert.equal(project(detail,{}, {workspaceId:id(999)}),null);
 assert.match(renderNativeMaterialSourcing(detail,{},now,{workspaceId:id(999)}),/data is unavailable/);
});

test('commercial values are not supplied by the registry projection',()=>{
 const detail=fixture();
 detail.values.push({item_id:detail.items[0].id,column_id:id(999),value:'SYNTHETIC_PRIVATE'});
 const model=project(detail,{}, {automatic:true});
 assert.equal(model.records[0].record.savedCosts,null);
 assert.equal(model.records[0].record.commercial.buyingPrice.state,'unavailable');
 assert.ok(!JSON.stringify(model).includes('SYNTHETIC_PRIVATE'));
});

test('React sort uses native numeric, identity, missing-last and stable ordering semantics',()=>{
 const rows=project().records;
 const names=rows=>rows.map(row=>row.record.name);
 assert.deepEqual(names(sortMaterialRegistryRows(rows,'name',true)),['SYNTHETIC-A','SYNTHETIC-B','SYNTHETIC-C']);
 assert.deepEqual(names(sortMaterialRegistryRows(rows,'quantity',true)),['SYNTHETIC-B','SYNTHETIC-A','SYNTHETIC-C']);
 assert.deepEqual(names(sortMaterialRegistryRows(rows,'quantity',false)),['SYNTHETIC-A','SYNTHETIC-B','SYNTHETIC-C']);
 assert.deepEqual(names(rows),['SYNTHETIC-B','SYNTHETIC-A','SYNTHETIC-C']);
});
