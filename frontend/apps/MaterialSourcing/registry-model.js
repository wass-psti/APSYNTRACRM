/** Read-only presentation model shared by the native registry and future React UI.
 * Reuses signed projections and existing feature decisions. No reads or writes.
 */
import {reconcileBoard} from './reconcile.js';
import {materialTrackerRows,filterMaterialTrackerRows} from '../../material-sourcing-tracker.js';
import {MATERIAL_SOURCING_GROUP} from '../../material-sourcing-schema-plan.js';

export const nativeColumns=Object.freeze([
 ['name','Part number','identity'],['created','Created','identity'],
 ['legacySelling','Selling price (VAT-ex, stored)','commercial'],['requestor','Requestor ID','commercial'],
 ['source','Source type','public'],['rfq','RFQ ref no','public'],['description','Description','public'],['brand','Brand','public'],
 ['vendor','Vendor','commercial'],['account','Account','commercial'],['supplierPo','Supplier PO','commercial'],
 ['quantity','Qty','public'],['buyingPrice','Buying price','commercial'],['currency','Currency','commercial'],
 ['php','PHP equiv','derived'],['usd','Ex. USD','commercial'],['eur','Ex. EUR','commercial'],
 ['shipping','Shipping','commercial'],['shipCurrency','Ship. cur','commercial'],['shipPhp','Ship. PHP/unit','derived'],
 ['landed','Landed cost','derived'],['totalLanded','Total landed','derived'],
 ['leadWeeks','Lead (wks)','public'],['requiredDate','Date required','public']
]);
// Production columns: saved calculated prices, not legacy manual selling values.
export const operationalColumns=Object.freeze(nativeColumns.filter(([key])=>key!=='legacySelling').flatMap(column=>{
 const [key]=column;
 if(key==='created')return [column,['selling','Selling VAT-ex/unit','derived']];
 if(key==='requestor')return [[key,'Requestor Account Name','creator']];
 if(key==='shipping')return [[key,'Shipping/unit','commercial']];
 if(key==='usd')return [[key,'Stored USD rate','reference-rate']];
 if(key==='eur')return [[key,'Stored EUR rate','reference-rate']];
 if(key==='totalLanded')return [column,['vatIn','Total selling VAT-in','derived']];
 return [column];
}));
export function publicCell(record,key){
 const value=record.publicValues[key];
 if(value?.state!=='present')return {display:'—',sort:'',title:value?.state==='unsupported'?'Historical value requires reconciliation':value?.state==='unavailable'?'Field unavailable':'Not recorded'};
 return {display:value.value,sort:value.value,title:'Stored board value'};
}
// Account labels are presentation only; the persisted creator ID is never replaced.
export const accountName=value=>typeof value==='string'&&value.trim()?value.trim():null;

export function projectMaterialRegistry(detail,filters={},now=new Date(),options={}){
 let projection;
 try{projection=reconcileBoard(detail,{workspaceId:options.workspaceId});}
 catch{return null;}
 const ordinaryOnly=options.ordinaryOnly===true;
 const automatic=options.automatic===true;
 const features=options.featureCapabilities||{
  canViewMaterials:true,canOpenAddMaterial:true,canCreateMaterial:!ordinaryOnly&&options.canCreate===true,
  canImportMaterials:!ordinaryOnly&&options.canCreate===true,
  canBatchOperations:!ordinaryOnly&&options.canCreate===true,
  canArchiveRestore:!ordinaryOnly&&(options.canArchiveRestore??options.canCreate)===true,
  canViewCommercial:!ordinaryOnly,canViewProcurement:!ordinaryOnly,
  canViewSupplierReferences:!ordinaryOnly
 };
 const adding=options.view==='add'&&features.canOpenAddMaterial===true;
 const archivedIds=new Set(projection.deferred.filter(row=>row.reason==='archived'&&row.groupId===MATERIAL_SOURCING_GROUP.id).map(row=>row.id));
 const archivedRows=detail.items.filter(row=>archivedIds.has(row.id));
 const all=materialTrackerRows(detail,{today:now}),shown=filterMaterialTrackerRows(all,filters);
 const byId=new Map(projection.records.map(record=>[record.id,record]));
 const creatorById=new Map(detail.items.map(item=>[item.id,item.created_by]));
 const accountNames=new Map((detail.members||[]).map(member=>[member.user_id,accountName(member.display_name)]));
 const records=shown.map(row=>{
  const creatorId=creatorById.get(row.id);
  return {record:byId.get(row.id),overdue:row.overdue,creatorId,creatorName:accountNames.get(creatorId)};
 }).filter(row=>row.record);
 const local=all.filter(row=>row.source==='Local').length,imported=all.filter(row=>row.source==='Import').length,unknown=all.length-local-imported;
 const heading=projection.itemsComplete?'Total items':'Loaded items';
 const filterOptions=[['all','All sources'],['Local','Local'],['Import','Import'],['Unknown','Unspecified']];
 const columns=ordinaryOnly?nativeColumns.filter(([,,kind])=>kind==='identity'||kind==='public'):automatic?operationalColumns:nativeColumns;
 return {projection,ordinaryOnly,automatic,features,adding,overviewOpen:options.overviewOpen===true,fullTable:options.fullTable===true,archivedRows,all,records,
  local,imported,unknown,heading,filterOptions,columns};
}

// Keep native and React sorting identical, including missing values last.
export function compareMaterialSortValues(key,x,y,ascending,collator){
 if(!x||!y)return x?-1:y?1:0;
 const cmp=['quantity','leadWeeks'].includes(key)?Number(x)-Number(y):collator.compare(x,y);
 return ascending?cmp:-cmp;
}
export function sortMaterialRegistryRows(rows,key,ascending){
 const collator=new Intl.Collator('en',{numeric:true,sensitivity:'base'});
 const value=({record})=>String(key==='name'?record.name:key==='created'?record.createdAt||'':publicCell(record,key).sort??'');
 return [...rows].sort((a,b)=>compareMaterialSortValues(key,value(a),value(b),ascending,collator));
}
