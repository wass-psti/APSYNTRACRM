/** Named view payloads are untrusted, even when returned by a signed RPC.
 * Use only current, authorized column keys; never reintroduce deleted/hidden ACL columns. */
import {defaultFilters,rootFilterOrder,conditions} from './toolbar-filter.js';
import {defaultDisplay,PALETTE,CONDITIONS} from './toolbar-display-options.js';
const obj=v=>v&&typeof v==='object'&&!Array.isArray(v)?v:{};
const arr=v=>Array.isArray(v)?v:[];
const str=v=>typeof v==='string'?v.slice(0,4000):'';
const dir=v=>v==='desc'?'desc':'asc';
const yes=(xs,k)=>typeof k==='string'&&xs.includes(k);
const unique=xs=>[...new Set(xs)];
export function normalizeBoardSavedView(source,keys){
 const x=obj(source),f=obj(x.filters),filter=arr(keys.filter),sortKeys=arr(keys.sort),layoutKeys=arr(keys.layout),groups=arr(f.groups).slice(0,10).map(g=>({
  join:g?.join==='or'?'or':'and',rules:arr(g?.rules).slice(0,20).map(r=>yes(filter,r?.key)&&conditions.some(c=>c[0]===r.op)?{key:r.key,op:r.op,value:str(r.value)}:{key:'',op:'',value:''})
 }));
 const base=defaultFilters();
 if(!groups.length)groups.push(...base.groups);
 for(const g of groups)if(!g.rules.length)g.rules.push({key:'',op:'',value:''});
 const filters={quick:arr(f.quick).slice(0,100).filter(r=>yes(filter,r?.key)&&typeof r.value==='string').map(r=>({key:r.key,value:str(r.value)})),groups,rootOrder:[]};
 filters.rootOrder=rootFilterOrder({...filters,rootOrder:arr(f.rootOrder).slice(0,220).filter(r=>Number.isInteger(r?.group)&&Number.isInteger(r?.rule))});
 const sort=arr(x.sort).slice(0,20).filter(r=>yes(sortKeys,r?.key)).map(r=>({key:r.key,direction:dir(r.direction)}));
 const grouping=obj(x.grouping), key=yes(arr(keys.group),grouping.key)?grouping.key:'';
 const g={key,direction:dir(grouping.direction),showEmpty:!!key&&grouping.showEmpty===true,scope:grouping.scope==='column'?'column':'board'};
 const l=obj(x.layout);let layout=null;
 if(Array.isArray(l.columns)){
  const columns=unique([...l.columns.filter(k=>yes(layoutKeys,k)),...layoutKeys]);
  const hidden=unique(arr(l.hidden).filter(k=>yes(layoutKeys,k)&&!['record','actions'].includes(k)));
  const widths=Object.fromEntries(layoutKeys.filter(k=>Number.isFinite(obj(l.widths)[k])).map(k=>[k,Math.min(600,Math.max(60,Math.round(l.widths[k])))]));
  layout={columns,hidden,widths};
 }
 const d=obj(x.display),height=v=>[1,2,3].includes(v)?v:1;
 const rules=arr(d.rules).slice(0,20).filter(r=>yes(sortKeys,r?.key)&&CONDITIONS.some(c=>c[0]===r.condition)&&PALETTE.includes(r.color)).map(r=>({scope:r.scope==='row'?'row':'cell',key:r.key,condition:r.condition,value:str(r.value),color:r.color}));
 return {filters,sort,grouping:g,layout,pin:yes(arr(keys.pin),x.pin)?x.pin:'',display:{header:height(d.header),item:height(d.item),rules:rules.length?rules:defaultDisplay().rules}};
}
