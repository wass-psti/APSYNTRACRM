import {createElement as h,Fragment,useLayoutEffect} from 'react';
import {RegistryMetrics,fmt} from './components/RegistryMetrics.js';
import {RegistryTable,registryDate} from './components/RegistryTable.js';
import {materialNavigation} from '../presentation.js';
import {MaterialIcon} from './components/MaterialIcon.tsx';
import {Button} from '../../../react/ui/Button.tsx';
import {ControllerText} from './components/ControllerText.js';

const button=(action,label,attrs={})=>h(Button,{type:'button',variant:'outline','data-action':action,...attrs},label);
function Header(){
 return h('header',{className:'ms-native-header'},h('div',{className:'ms-native-brand'},
  h('span',{className:'ms-native-logo'},h(MaterialIcon,{name:'clipboard-list'})),h('div',null,h('span',{className:'ms-native-eyebrow'},'PROCUREMENT WORKSPACE'),h('h2',null,'Material Sourcing'),h('p',null,'Track materials, requests and procurement in one place.'))),
  h('div',{className:'ms-native-header-actions'},button('refresh-board',[h(MaterialIcon,{key:'icon',name:'refresh-cw'}),' Refresh'],{className:'secondary','aria-label':'Refresh Material Sourcing'})));
}
function Tabs({model}){
 const {views,tools}=materialNavigation({features:model.features,count:fmt(model.all.length)});
 const control=({label,icon,badge,current,primary,attributes})=>{
  const body=[h(MaterialIcon,{key:'icon',name:icon}),h('span',{key:'label'},label)];
  if(badge!==undefined)body.push(h('span',{key:'badge',className:'ms-native-view-count'},badge));
  return current?h('span',{key:label,className:'mrh-active-view','aria-current':'page'},body):
   h(Button,{key:label,type:'button',variant:primary?'default':'ghost',className:primary?'ms-ui-primary':undefined,...attributes},body);
 };
 return h('div',{className:'ms-native-tabs mrh-tracker-viewtabs',role:'group','aria-label':'Material actions'},
  h('div',{className:'ms-ui-view-group',role:'group','aria-label':'Material views'},views.map(control)),
  tools.length?h('div',{className:'ms-ui-tool-group',role:'group','aria-label':'Register tools'},tools.map(control)):null);
}
function Toolbar({model,filters}){
 return h('div',{className:'mrh-tracker-controls ms-native-list-toolbar'},
  h('label',{className:'mrh-search-field'},h('span',{className:'sr-only'},'Search materials'),h(MaterialIcon,{name:'search'}),h('input',{type:'search',id:'mrh-tracker-search',placeholder:'Search materials, part numbers, brands or RFQs…',maxLength:120,defaultValue:filters.search||''})),
  h('label',{className:'mrh-source-filter'},h('span',{className:'sr-only'},'Source Type'),h('select',{id:'mrh-tracker-source',defaultValue:filters.source||'all'},model.filterOptions.map(([value,label])=>h('option',{key:value,value},label)))),
  h('label',{className:'mrh-tracker-overdue'},h('input',{type:'checkbox',id:'mrh-tracker-overdue',defaultChecked:!!filters.overdue}),' ',h('span',null,'Overdue only')),
  button('mrh-export-csv',[h(MaterialIcon,{key:'icon',name:'download'}),' Export CSV'],{className:'mrh-export-csv',title:'Export only loaded public fields'}),
  h('span',{className:'mrh-loaded-count',role:'status'},model.records.length+' of '+model.all.length+' loaded'));
}
function Archive({model}){
 const {archivedRows,projection,features}=model;
 return h('details',{className:'ms-native-surface ms-native-archived','aria-label':'Archived materials'},
  h('summary',null,h('span',null,'Archived materials ('+fmt(archivedRows.length)+(projection.itemsComplete?'':' loaded')+')'),h('span',{className:'ms-native-archived-count'},'View archive')),
  archivedRows.length?h('ul',null,archivedRows.map(row=>h('li',{key:row.id},h('span',null,h('strong',null,row.title),h('small',null,'Archived '+registryDate(row.archived_at))),features.canArchiveRestore===true?button('mrh-native-restore','Restore',{className:'secondary','data-id':row.id,'aria-label':'Restore material '+row.title}):null))):h('p',null,'No archived Main group materials in the loaded records.'));
}
function RegistryList({model,filters}){
 const {ordinaryOnly,records,all}=model;
 return h('section',{className:'ms-native-list-panel','aria-label':'All items'},
  h('div',{className:'ms-native-list-header'},h('div',null,h('span',{className:'ms-native-eyebrow'},'MATERIAL REGISTER'),h('h3',null,'All items'),h('p',null,ordinaryOnly?'Review material details, sourcing information and delivery requirements.':'Review material details, sourcing information, commercial values and delivery requirements.')),
   h('div',{className:'ms-native-list-summary'},h('strong',null,fmt(records.length)),h('span',null,'shown of '+fmt(all.length)+' items'))),
  // Native workflows own the descendants of these empty panels.
  h('section',{className:'ms-native-surface ms-procurement-workflow','aria-label':'RFQ and procurement workflow','data-ms-procurement-workflow':'',hidden:true}),
  h('div',{className:'ms-native-surface ms-native-list-surface'},h(Toolbar,{model,filters}),
   h('div',{className:'ms-native-table-caption'},h('span',{className:'ms-native-table-caption-title'},'MAIN GROUP ',h('b',null,fmt(all.length))),h('small',null,ordinaryOnly?'Scroll horizontally to view material columns':'Scroll horizontally to view all sourcing and commercial columns')),
   h(RegistryTable,{model})),
  h(Archive,{model}));
}
const warning=message=>h('p',{className:'mrh-data-warning ms-native-warning',role:'status'},message);
export function MaterialRegistry({model,filters,onReady}){
 useLayoutEffect(()=>{onReady();},[onReady]);
 const {features,projection,ordinaryOnly}=model;
 return h(Fragment,null,h(Header),
  h('div',{className:'ms-native-body'},h(Tabs,{model}),
   h('section',{className:'ms-request-lifecycle','data-ms-request-lifecycle':'','aria-label':'Material requests',hidden:true}),
   h('section',{id:'ms-procurement-references',className:'ms-native-surface','aria-label':'Procurement references','data-ms-procurement-references':'',hidden:true}),
   h(RegistryMetrics,{model,filters}),
   features.canViewCommercial?h('div',{className:'ms-native-rates'},h('span',{className:'ms-native-rates-label'},'⇄ FOREX reference'),h(ControllerText,{as:'small','data-ms-fx-summary':'',initial:'Latest FOREX board rates have not loaded.'})):null,
   !projection.itemsComplete?warning('Partial board page: counts, filters and exports apply to loaded records only.'):null,
   projection.deferred.length?warning('Other-group or archived records are outside the current sourcing projection; their identities remain unchanged.'):null,
   projection.missingPublicFields.length?warning('Some sourcing fields are not available in this board projection.'):null,
   h(RegistryList,{model,filters}),
   h('p',{className:'ms-native-note'},ordinaryOnly?'Ordinary material records. Commercial data and editing retain their existing independent access requirements.':'Totals reflect saved pricing. Stored USD/EUR rate columns show current Key Metrics FOREX references; the actual saved exchange rates remain in pricing history. Commercial values are not included in public CSV.')));
}
