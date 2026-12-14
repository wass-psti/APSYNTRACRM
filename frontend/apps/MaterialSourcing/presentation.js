// Presentation shared by the React register and its native fallback.
// Eligibility stays with the existing registry model; no writes are owned here.
import {lucideMarkup} from '../../lucide-icons.js';

export function materialIcon(name){
 return '<svg class="ms-ui-icon" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">'+lucideMarkup(name)+'</svg>';
}

export function materialNavigation({features,adding,count}){
 const action=(label,icon,value,props={})=>({label,icon,attributes:{'data-action':value,...props}});
 const view=(label,icon,value)=>({label,icon,attributes:{'data-ms-request-view':value,'aria-pressed':'false'}});
 const active=(label,icon,badge)=>({label,icon,badge,current:true});
 const views=[adding?action('All items','list','mrh-show-items'):active('All items','list',count)];
 if(adding)views.push(active('Add Material','plus'));
 if(!adding&&features.role&&features.canViewMaterials===true){
  views.push(view('My Requests','clipboard-list','mine'));
  views.push(view(features.role==='WAREHOUSE'?'Release Queue':'Request Queue','list-checks','queue'));
 }
 if(!adding&&features.canViewSupplierReferences){
  views.push(action('Supplier & PO references','link','mrh-native-procurement-references',{'aria-expanded':'false','aria-controls':'ms-procurement-references'}));
 }
 const tools=[];
 if(!adding){
  if(features.canOpenAddMaterial)tools.push({...action('Add Material','plus','mrh-add-view'),primary:true});
  if(features.canImportMaterials===true)tools.push(action('Bulk Import','upload','mrh-native-import'));
  if(features.canBatchOperations===true)tools.push(action('Batch operations','square-check','mrh-native-batch'));
 }
 return {views,tools};
}

// Keep the collapsed overview meaningful without exposing role-scoped financial data.
export function materialOverview({all,local,imported,projection}){
 return {
  title:'Sourcing overview',
  headline:projection.itemsComplete===false?'Loaded materials':'Materials in register',
  total:all.length,
  local,imported,
 };
}
