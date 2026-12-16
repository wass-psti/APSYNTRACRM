import {createElement as h,useLayoutEffect,useRef,useState} from 'react';
import {flushSync} from 'react-dom';
import {publicCell,sortMaterialRegistryRows} from '../../registry-model.js';
import {ControllerText} from './ControllerText.js';
import {fmt} from './RegistryMetrics.js';

export const registryDate=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))?
 new Date(value).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}):'—';

function IdentityCell({record,model}){
 const {features,ordinaryOnly}=model;
 return h('td',{'data-ms-col':'name',className:'ms-native-item-cell','data-ms-sort':record.name},
  h('div',{className:'ms-native-item-main'},h('span',{className:'ms-native-item-marker','aria-hidden':true}),
   h('div',{className:'ms-native-item-copy'},h('button',{type:'button',className:'mrh-part-link','data-action':'board-item-detail','data-id':record.id},record.name),h('small',null,'Material record'))),
  h('div',{className:'ms-native-item-actions'},
   features.canViewCommercial===true?h('span',{hidden:true,'data-ms-auto-commercial':'','data-id':record.id}):null,
   features.canViewProcurement===true?h('button',{type:'button',className:'ms-native-read','data-action':'mrh-native-procurement','data-id':record.id,'data-material':record.name,'aria-label':'Open procurement for '+record.name},'RFQ & procurement'):null,
   features.canArchiveRestore===true?h('button',{type:'button',className:'ms-native-read','data-action':'mrh-native-archive','data-id':record.id,'aria-label':'Archive material '+record.name},'Archive'):null),
  h(ControllerText,{className:'ms-native-row-status','data-ms-row-status':'',role:'status',initial:''}),
  ordinaryOnly?null:h(ControllerText,{as:'small',className:'ms-native-row-status ms-native-pricing-state','data-ms-pricing-state':'',initial:'Pricing not loaded'}));
}
function RegistryCell({row,column,model}){
 const [key,,kind]=column,{record,overdue,creatorId,creatorName}=row;
 if(key==='name')return h(IdentityCell,{record,model});
 if(key==='created')return h('td',{'data-ms-col':key,className:'ms-native-created-cell','data-ms-sort':record.createdAt||''},registryDate(record.createdAt));
 if(kind==='creator')return h(ControllerText,{as:'td','data-ms-col':'requestor',className:'ms-native-requestor-cell','data-ms-requestor-id':creatorId&&!creatorName?creatorId:undefined,title:'Original item creator account name',initial:creatorName||(creatorId?'Account name unavailable':'—')});
 if(kind==='reference-rate')return h(ControllerText,{as:'td','data-ms-col':key,'data-ms-reference-rate':key,title:'Current FOREX reference rate; saved rates remain in pricing history'});
 if(kind==='commercial')return h(ControllerText,{as:'td','data-ms-col':key,'data-ms-commercial':key,title:'Stored material cost'});
 if(kind==='derived')return h(ControllerText,{as:'td','data-ms-col':key,'data-ms-derived':key,title:'Saved authoritative pricing'});
 const value=publicCell(record,key);
 const body=key==='source'&&['Local','Import'].includes(value.display)?h('span',{className:'mrh-source '+value.display.toLowerCase()},value.display):value.display;
 return h('td',{'data-ms-col':key,'data-ms-sort':value.sort,title:value.title},body,key==='requiredDate'&&overdue?' ':null,key==='requiredDate'&&overdue?h('span',{className:'mrh-overdue-label'},'Overdue'):null);
}
export function RegistryTable({model}){
 const table=useRef(null);
 const [sort,setSort]=useState(()=>({rows:model.records,key:null,ascending:false}));
 useLayoutEffect(()=>{
  const element=table.current;
  const handle=event=>{
   const key=event.detail?.key;
   if(!model.columns.some(([name,,kind])=>name===key&&['identity','public'].includes(kind)))return;
   event.preventDefault();
   flushSync(()=>setSort(previous=>{
    const ascending=previous.key!==key||!previous.ascending;
    return {rows:sortMaterialRegistryRows(previous.rows,key,ascending),key,ascending};
   }));
  };
  element.addEventListener('ms-registry-sort',handle);
  return ()=>element.removeEventListener('ms-registry-sort',handle);
 },[model]);
 return h('div',{className:'ms-native-table-scroll mrh-tracker-table-scroll',role:'region','aria-label':'Horizontally scrollable materials table',tabIndex:0},
  h('table',{ref:table,className:'ms-native-table mrh-tracker-table','data-ms-react-table':''},
   h('thead',null,h('tr',null,model.columns.map(([key,label,kind])=>h('th',{key,scope:'col','data-ms-col':key,'aria-sort':sort.key===key?(sort.ascending?'ascending':'descending'):undefined},
    ['identity','public'].includes(kind)?h('button',{type:'button','data-action':'mrh-native-sort','data-column':key,'aria-label':'Sort by '+label},label,' ',h('span',{'aria-hidden':true},'↕')):label)))),
   h('tbody',null,
    h('tr',{className:'mrh-group-row'},h('th',{scope:'rowgroup',colSpan:model.columns.length},h('span',{className:'ms-native-group-label'},'◇ '+(model.projection.records[0]?.group||'Main group')),h('span',{className:'mrh-group-count'},fmt(model.all.length)+' materials'))),
    sort.rows.length?sort.rows.map(row=>h('tr',{key:row.record.id,'data-ms-item':row.record.id},model.columns.map(column=>h(RegistryCell,{key:column[0],row,column,model})))):h('tr',null,h('td',{className:'ms-native-empty-state',colSpan:model.columns.length},h('strong',null,'No matching materials'),h('span',null,'Adjust the search or filters to see more records.'))))));
}
