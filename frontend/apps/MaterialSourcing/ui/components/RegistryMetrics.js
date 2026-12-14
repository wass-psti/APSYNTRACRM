import {createElement as h} from 'react';
import {materialOverview} from '../../presentation.js';
import {MaterialIcon} from './MaterialIcon.tsx';
import {ControllerText} from './ControllerText.js';

export const fmt=n=>new Intl.NumberFormat('en-PH').format(n);
function Metric({label,value,icon,symbol,note='',sourceFilter,financialKey}){
 const tag=sourceFilter?'button':'article';
 const attrs=sourceFilter?{type:'button','data-action':'mrh-native-source','data-source':sourceFilter.source,'aria-pressed':sourceFilter.active}:{};
 return h(tag,{className:'ms-native-metric',...attrs},h('i',{'aria-hidden':true},icon?h(MaterialIcon,{name:icon}):symbol),
  h('div',null,h('small',null,label),financialKey?h(ControllerText,{as:'strong','data-ms-financial-value':financialKey,initial:value}):h('strong',null,value),note?h('small',null,note):null));
}
function Distribution({local,imported,unknown}){
 const total=local+imported+unknown,first=total?100*local/total:0,second=total?100*imported/total:0;
 const arc=(tone,length,offset)=>h('circle',{key:tone,className:'ms-native-ring-'+tone,cx:50,cy:50,r:36,pathLength:100,strokeDasharray:length+' '+(100-length),strokeDashoffset:-offset,transform:'rotate(-90 50 50)'});
 return h('article',{className:'ms-native-metric ms-native-distribution'},
  h('svg',{viewBox:'0 0 100 100',role:'img','aria-label':'Materials by source, by record count: Local '+local+', Import '+imported+', Unspecified '+unknown},
   h('circle',{className:'ms-native-ring-base',cx:50,cy:50,r:36}),total?[arc('local',first,0),arc('import',second,first)]:null),
  h('div',null,h('small',null,'Materials by source'),
   [['local','Local',local],['import','Import',imported],['unknown','Unspecified',unknown]].map(([tone,label,count])=>h('div',{key:tone,className:'ms-native-legend'},h('span',{className:'ms-native-dot-'+tone,'aria-hidden':true},'●'),' '+label+': ',h('b',null,fmt(count)))),
   h('small',null,'Record count, not cost')));
}
export function RegistryMetrics({model,filters,children}){
 const {features,heading,all,local,imported,unknown}=model;
 const sourceFilter=source=>({source,active:filters.source===source});
 const overview=materialOverview(model);
 return h('details',{className:'ms-native-metrics-panel',open:model.overviewOpen||undefined},
  h('summary',null,
   h('span',{className:'ms-ui-overview-title'},h(MaterialIcon,{name:'chart-no-axes-column'}),h('strong',null,overview.title)),
   h('span',{className:'ms-ui-overview-counts'},
    h('span',null,h('b',null,fmt(overview.total)),' '+overview.headline.toLowerCase()),
    h('span',null,h('b',null,fmt(overview.local)),' local'),h('span',null,h('b',null,fmt(overview.imported)),' import')),
   h('span',{className:'ms-ui-overview-chevron'},h(MaterialIcon,{name:'chevron-right'}))),
  h('div',{className:'ms-ui-overview-content'},h('div',{className:'ms-native-metrics'},
   h(Metric,{label:heading,value:fmt(all.length),icon:'clipboard-list'}),
   features.canViewCommercial?h(Metric,{label:'Total buying (PHP)',value:'—',symbol:'₱',note:'Current complete pricing only',financialKey:'buying'}):null,
   h(Metric,{label:'Local',value:fmt(local),icon:'map-pin',sourceFilter:sourceFilter('Local')}),
   h(Metric,{label:'Import',value:fmt(imported),icon:'truck',sourceFilter:sourceFilter('Import')}),
   features.canViewCommercial?h(Metric,{label:'USD / PHP',value:'—',symbol:'$',note:'FOREX board',financialKey:'usd'}):null,
   features.canViewCommercial?h(Metric,{label:'EUR / PHP',value:'—',symbol:'€',note:'FOREX board',financialKey:'eur'}):null,
   h(Distribution,{local,imported,unknown})),children));
}
