import {storeFormula,parseFormula,formulaRefs} from '../columns/formula.js';

const nativeTypes=new Set(['text','long_text','number','status','email','date','checkbox','url','timeline','dropdown','people','formula']);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Review expressions using stable temporary references; bind against persisted columns again.
export function reviewImportFormulas(columns, expressions, primaryLabel=null) {
 const available=columns.map(c=>({ref:c.id,name:c.name,type:c.data_type}));
 if(primaryLabel)available.push({ref:'record',name:primaryLabel,type:'item'});
 const names=new Set();
 for(const column of available){
  const name=column.name.trim().toLowerCase();
  if(!name||names.has(name))throw Error('Formula column names must be unique.');
  names.add(name);
 }
 const configs=new Map();
 for(const column of columns.filter(c=>c.data_type==='formula')){
  const text=Object.hasOwn(expressions,column.name)?expressions[column.name]:undefined;
  if(typeof text!=='string'||!text.trim())throw Error('Enter a formula for '+column.name+'.');
  const config=storeFormula(text,available);
  for(const ref of formulaRefs(parseFormula(config.formula))){
   const [id,suffix]=ref.split('#');
   const target=available.find(c=>c.ref===id);
   if(!target||(target.type!=='item'&&!nativeTypes.has(target.type)))throw Error('Formula references an unsupported column.');
   if(suffix&&target.type!=='timeline')throw Error('Timeline endpoints require a Timeline column.');
  }
  configs.set(column.id,config);
 }
 const visiting=new Set(),done=new Set(),ordered=new Map();
 function visit(id){
  if(visiting.has(id))throw Error('Circular Formula dependency.');
  if(done.has(id)||!configs.has(id))return;
  visiting.add(id);
  for(const ref of formulaRefs(parseFormula(configs.get(id).formula)))visit(ref.split('#')[0]);
  visiting.delete(id);done.add(id);ordered.set(id,configs.get(id));
 }
 for(const id of configs.keys())visit(id);
 return ordered;
}

// The atomic creation API accepts source positions, not temporary UUIDs.
export function createImportFormulaManifest(columns,expressions,primaryLabel){
 const configs=reviewImportFormulas(columns,expressions,primaryLabel);
 return [...configs].map(([id,{formula}])=>{
  const parts=[];let end=0;
  const tokens=/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\{([^{}]*)\}/g;
  for(const match of formula.matchAll(tokens)){
   if(match[1]===undefined)continue;
   if(match.index>end)parts.push(formula.slice(end,match.index));
   const [ref,suffix]=match[1].split('#');
   if(ref==='record')parts.push({record:true});
   else{
    const position=columns.findIndex(c=>c.id===ref);
    if(position<0)throw Error('Formula creation has an unresolved reference.');
    parts.push({position,...(suffix?{suffix}:{})});
   }
   end=match.index+match[0].length;
  }
  if(end<formula.length)parts.push(formula.slice(end));
  return {position:columns.findIndex(c=>c.id===id),parts};
 });
}

// Verify the real schema and rebind the reviewed expressions to exact destination IDs.
export function bindImportFormulas(columns,actualColumns,expressions,primaryLabel){
 if(!Array.isArray(actualColumns)||actualColumns.length!==columns.length)throw Error('Destination schema differs from the review.');
 const ordered=[...actualColumns].sort((a,b)=>a.position-b.position),ids=new Set();
 for(const [i,c] of columns.entries()){
  const actual=ordered[i];
  if(actual.position!==i||actual.name!==c.name||actual.data_type!==c.data_type||actual.visible===false||
     !uuid.test(actual.id)||ids.has(actual.id))throw Error('Destination column differs from the review.');
  ids.add(actual.id);
 }
 return reviewImportFormulas(ordered,expressions,primaryLabel);
}
