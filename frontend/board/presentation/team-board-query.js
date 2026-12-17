import {visibleValue} from '../inline/inline-items.js';

const scalarTypes=new Set(['text','long_text','number','date','status','dropdown',
 'people','checkbox','timeline','phone','rating','percentage','email']);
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
 for(const cell of board.values||[]){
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
  if(field.type==='number'&&typeof raw==='number'&&Number.isFinite(raw))return raw;
  const display=visibleValue(raw,field.type,field.config);
  return display==='—'?'':display;
 };
 const index=new Map((board.items||[]).map(item=>[
  item.id,new Map(fields.map(field=>[field.key,fieldValue(item,field)]))
 ]));
 function searchText(item,field=''){
  const row=index.get(item.id);
  if(!row)return String(item.title||'');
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
  sort(rows,key,direction){
   if(!fields.some(field=>field.key===key)||!['asc','desc'].includes(direction))return rows;
   const sign=direction==='asc'?1:-1;
   return [...rows].sort((a,b)=>{
    const x=index.get(a.id)?.get(key), y=index.get(b.id)?.get(key);
    const xEmpty=x==null||x==='',yEmpty=y==null||y==='';
    if(xEmpty||yEmpty)return Number(xEmpty)-Number(yEmpty);
    return sign*(typeof x==='number'&&typeof y==='number'
     ?x-y:String(x).localeCompare(String(y),undefined,{numeric:true,sensitivity:'base'}));
   });
  }
 };
}
