import {visibleValue} from '../inline/inline-items.js';
import {boardValues} from '../columns/derived-values.js';

const scalarTypes=new Set(['text','long_text','number','date','status','dropdown',
 'people','checkbox','timeline','phone','rating','percentage','email','url','doc','connect','formula']);
const choices=new Map([['record','text'],['status','status'],['owner','people'],['due','date']]);

/** The view includes only visible, already-authorized fields, never file paths. */
export function teamBoardQueryFields(board,columns,layout){
 const definitions=new Map((board?.columns||[]).map(col=>['col:'+col.id,col]));
 const hidden=new Set(layout?.hidden||[]);
 return columns.flatMap(col=>{
  if(hidden.has(col.key))return [];
  if(choices.has(col.key))return [{key:col.key,title:col.title,type:choices.get(col.key),config:{}}];
  const source=definitions.get(col.key);
  if(!source||source.hidden===true||!scalarTypes.has(source.data_type))return [];
  return [{key:col.key,title:col.title,type:source.data_type,config:source.config||{}}];
 });
}

export function createTeamBoardQuery(board,fields){
 const members=new Map((board.members||[]).map(person=>[person.user_id,person.display_name||person.email||'']));
 const selected=new Set(fields.filter(f=>f.key.startsWith('col:')).map(f=>f.key.slice(4)));
 const values=new Map();
 for(const cell of boardValues(board)){
  if(!selected.has(cell.column_id))continue;
  let row=values.get(cell.item_id);
  if(!row)values.set(cell.item_id,row=new Map());
  row.set(cell.column_id,cell.value);
 }
 const people=value=>(Array.isArray(value)?value:[value]).map(id=>members.get(id)||'').filter(Boolean).join(' ');
 const fieldValue=(item,field)=>{
  switch(field.key){
   case 'record':return item.title;
   case 'status':return item.status;
   case 'owner':return people(item.assignee_id);
   case 'due':return item.due_date;
  }
  const raw=values.get(item.id)?.get(field.key.slice(4));
  if(field.type==='people')return people(raw);
  if(raw==null||raw==='')return '';
  if(['number','formula'].includes(field.type)&&typeof raw==='number'&&Number.isFinite(raw))return raw;
  const display=visibleValue(raw,field.type,field.config);
  return display==='—'?'':display;
 };
 const index=new Map((board.items||[]).map(item=>[
  item.id,new Map(fields.map(field=>[field.key,fieldValue(item,field)]))
 ]));
 function searchText(item,field=''){
  const row=index.get(item.id);
  if(!row)return String(item.title||'');
  if(Array.isArray(field)){
   const keys=field.filter(key=>row.has(key));if(keys.length)return keys.map(key=>String(row.get(key)??'')).join(' ␟ ');
  }
  if(field&&row.has(field))return String(row.get(field)??'');
  return [...row.values()].filter(value=>value!=null&&value!=='').join(' \u241f ');
 }
 return {
  searchText,
  filter(rows,field,term){
   const needle=String(term||'').trim().toLocaleLowerCase();
   if(!needle)return rows;
   return rows.filter(item=>searchText(item,field).toLocaleLowerCase().includes(needle));
  },
  group(rows,key){
   if(!fields.some(field=>field.key===key))return null;
   const buckets=new Map();
   for(const row of rows){
    const raw=index.get(row.id)?.get(key);
    const label=raw==null||raw===''?null:String(raw);
    if(!buckets.has(label))buckets.set(label,[]);
    buckets.get(label).push(row);
   }
   return [...buckets].sort(([a],[b])=>{
    if(a===null||b===null)return Number(a===null)-Number(b===null);
    return a.localeCompare(b,undefined,{numeric:true,sensitivity:'base'});
   }).map(([label,rows],index)=>({id:'team-field-group-'+index,title:label??'No value',rows}));
  },
  rules(rows,rules,mode='all'){
   const valid=(Array.isArray(rules)?rules:[]).filter(rule=>fields.some(field=>field.key===rule.field)&&
    ['contains','equals','empty','not-empty'].includes(rule.operator)&&
    (['empty','not-empty'].includes(rule.operator)||String(rule.value??'').trim())).slice(0,8);
   if(!valid.length)return rows;
   const match=(item,rule)=>{
    const raw=index.get(item.id)?.get(rule.field),value=String(raw??'').toLocaleLowerCase();
    const term=String(rule.value??'').trim().toLocaleLowerCase();
    if(rule.operator==='empty')return value==='';
    if(rule.operator==='not-empty')return value!=='';
    return rule.operator==='equals'?value===term:value.includes(term);
   };
   return rows.filter(item=>mode==='any'?valid.some(rule=>match(item,rule)):valid.every(rule=>match(item,rule)));
  },
  sort(rows,key,direction,secondary='',secondDirection='asc'){
   const sorts=[[key,direction],[secondary,secondDirection]].filter(([k,d],i)=>fields.some(field=>field.key===k)&&['asc','desc'].includes(d)&&(i===0||k!==key));
   if(!sorts.length)return rows;
   return [...rows].sort((a,b)=>{
    for(const [field,dir] of sorts){
     const x=index.get(a.id)?.get(field),y=index.get(b.id)?.get(field);
     const xEmpty=x==null||x==='',yEmpty=y==null||y==='';
     const cmp=xEmpty||yEmpty?Number(xEmpty)-Number(yEmpty):
      (dir==='asc'?1:-1)*(typeof x==='number'&&typeof y==='number'?x-y:String(x).localeCompare(String(y),undefined,{numeric:true,sensitivity:'base'}));
     if(cmp)return cmp;
    }
    return 0;
   });
  }
 };
}
