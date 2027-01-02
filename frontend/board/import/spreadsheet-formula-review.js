/** Pure Formula import review. Source cells are never executable expressions.
 * Expressions must be supplied explicitly for each selected Formula column.
 * This module does not create boards, store values, or perform RPCs.
 */
import {storeFormula,parseFormula,formulaRefs} from '../columns/formula.js';

const scalarTypes=new Set(['text','long_text','number','status','email','date','checkbox','url','timeline','dropdown','people','formula']);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fail=message=>{throw new Error(message);};

function reviewColumns(headers,types){
 if(!Array.isArray(headers)||!Array.isArray(types)||headers.length!==types.length||
    types.filter(type=>type==='item').length!==1)fail('Choose one Item column.');
 const names=new Set();
 return headers.flatMap((header,position)=>{
  if(typeof header!=='string'||!header.trim())fail('Column names are required.');
  const name=header.trim(), key=name.toLowerCase(),type=types[position];
  if(names.has(key))fail('Column names must be unique.');
  names.add(key);
  if(type==='skip')return [];
  return [{position,name,type,ref:type==='item'?'record':'p'+position}];
 });
}

function inspect(expression,columns){
 const config=storeFormula(expression,columns);
 const references=[...formulaRefs(parseFormula(config.formula))];
 const dependencies=[];
 for(const reference of references){
  const [ref,suffix]=reference.split('#');
  const column=columns.find(candidate=>candidate.ref===ref);
  if(!column||column.type!=='item'&&!scalarTypes.has(column.type))fail('Formula references an unsupported column.');
  if(suffix&&column.type!=='timeline')fail('Timeline endpoints require a Timeline column.');
  if(column.type==='formula')dependencies.push(column.position);
 }
 return dependencies;
}

/** Review explicitly supplied expressions and return a deterministic dependency order. */
export function reviewSpreadsheetFormulas(headers,types,expressions){
 const columns=reviewColumns(headers,types);
 const formulas=columns.filter(column=>column.type==='formula');
 if(!(expressions instanceof Map)||expressions.size!==formulas.length||
    formulas.some(column=>!expressions.has(column.position)))fail('Supply exactly one reviewed expression per Formula column.');
 const byPosition=new Map(formulas.map(column=>{
  const expression=expressions.get(column.position);
  if(typeof expression!=='string')fail('Formula expression must be text.');
  return [column.position,{position:column.position,expression,dependencies:inspect(expression,columns)}];
 }));
 const result=[],visiting=new Set(),done=new Set();
 function visit(position){
  if(done.has(position))return;
  if(visiting.has(position))fail('Formula dependencies contain a cycle.');
  visiting.add(position);
  const formula=byPosition.get(position);
  if(!formula)fail('Formula dependency was not reviewed.');
  formula.dependencies.forEach(visit);
  visiting.delete(position);
  done.add(position);
  result.push(formula);
 }
 formulas.forEach(column=>visit(column.position));
 return {columns,formulas:result};
}

/** Bind reviewed source positions to the actual ordered native destination columns. */
export function bindSpreadsheetFormulas(review,actualColumns){
 const expected=review.columns.filter(column=>column.type!=='item');
 if(!Array.isArray(actualColumns)||actualColumns.length!==expected.length)fail('Destination schema differs from the review.');
 const ordered=[...actualColumns].sort((a,b)=>a.position-b.position);
 const ids=new Set();
 const columns=review.columns.filter(column=>column.type==='item').map(column=>({...column}));
 for(const [index,column] of expected.entries()){
  const actual=ordered[index];
  if(actual.position!==index||actual.name!==column.name||actual.data_type!==column.type||
     actual.visible===false||!uuid.test(actual.id)||ids.has(actual.id))fail('Destination column differs from the review.');
  ids.add(actual.id);
  columns.push({...column,ref:actual.id});
 }
 return review.formulas.map(formula=>{
  const column=columns.find(candidate=>candidate.position===formula.position);
  return {position:formula.position,columnId:column.ref,config:storeFormula(formula.expression,columns)};
 });
}

/** Build a positional creation manifest. Quoted brace text stays literal;
 * only native parser references become destination references. */
export function spreadsheetFormulaCreationManifest(review){
 const physical=review.columns.filter(column=>column.type!=='item');
 const columns=review.columns.map(column=>({...column,ref:column.type==='item'?'record':'p'+physical.indexOf(column)}));
 return review.formulas.map(formula=>{
  const stored=storeFormula(formula.expression,columns).formula;
  const tokens=/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\{([^{}]*)\}/g;
  const parts=[];let end=0;
  for(const match of stored.matchAll(tokens)){
   if(match[1]===undefined)continue;
   if(match.index>end)parts.push(stored.slice(end,match.index));
   const [ref,suffix='']=match[1].split('#');
   if(ref==='record')parts.push({record:true});
   else {
    const position=Number(ref.slice(1));
    if(!/^p\d+$/.test(ref)||!physical[position])fail('Unresolved Formula creation reference.');
    parts.push({position,...(suffix?{suffix}:{})});
   }
   end=match.index+match[0].length;
  }
  if(end<stored.length)parts.push(stored.slice(end));
  return {position:physical.findIndex(column=>column.position===formula.position),parts};
 });
}
