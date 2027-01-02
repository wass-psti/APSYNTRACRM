/**
 * Formula columns in a spreadsheet are column recipes, never stored row values.
 * Pure authoring/review helpers; no database, workbook evaluation or UI wiring.
 */
import {FORMULA_LIMIT,formulaRefs,parseFormula,storeFormula} from '../columns/formula.js';
import {formulaValue} from '../columns/derived-values.js';

const scalarTypes=new Set(['text','long_text','number','status','email','date',
 'checkbox','url','timeline','dropdown','people']);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const fail=message=>{throw Error(message);};
const clean=value=>typeof value==='string'?value.trim():'';
const symbol=position=>'source-position-'+position;
// Preview IDs have the same length as native IDs, but never leave preview.
const previewId=position=>'00000000-0000-4000-8000-'+String(position+1).padStart(12,'0');
const own=(value,key)=>Object.hasOwn(value,key);
const referenceColumns=(primaryLabel,physical,targetPosition,refOf)=>[
 {ref:'record',name:primaryLabel,type:'text'},
 ...physical.filter(c=>c.position!==targetPosition)
  .map(c=>({ref:refOf(c.position),name:c.name,type:c.type}))
];

/** Input authoring is explicit, not inferred from saved worksheet formula results.
 * The scalarTypes output is the existing importer mapping: Formula -> skip.
 * A Text/Number selection retains the literal source data exactly as before.
 * @param {{headers:string[],types:string[],authoring?:Array<{sourceIndex:number,action:'configure'|'blank',expression?:string,reason?:string}>}} input
 */
export function reviewFormulaImport({headers,types,authoring=[]}){
 if(!Array.isArray(headers)||headers.length<2||headers.length>100||
  !Array.isArray(types)||types.length!==headers.length)
  fail('Review the spreadsheet headers and column types.');
 const names=headers.map(clean);
 if(names.some(name=>!name||name.length>80)||
  new Set(names.map(name=>name.toLowerCase())).size!==names.length)
  fail('Column names must be unique and unambiguous.');
 if(types.filter(type=>type==='item').length!==1||
  types.some(type=>!scalarTypes.has(type)&&!['item','skip','formula'].includes(type)))
  fail('Review the Item name and supported spreadsheet column types.');
 const primaryLabel=names[types.indexOf('item')];
 const physical=[];
 types.forEach((type,sourceIndex)=>{
  if(type==='item'||type==='skip')return;
  physical.push({sourceIndex,position:physical.length,name:names[sourceIndex],type});
 });
 if(physical.length>30)fail('A Board supports at most 30 physical columns.');
 const formulas=physical.filter(c=>c.type==='formula');
 if(!Array.isArray(authoring)||authoring.length!==formulas.length||
  new Set(authoring.map(a=>a?.sourceIndex)).size!==authoring.length)
  fail('Review every Formula column explicitly.');
 const recipes=formulas.map(column=>{
  const selected=authoring.find(a=>a?.sourceIndex===column.sourceIndex);
  if(!selected)fail('Review every Formula column explicitly.');
  if(selected.action==='blank'){
   const reason=clean(selected.reason);
   if(!reason||reason.length>500)fail('Give a reason to create an unconfigured Formula column.');
   return {...column,action:'blank',reason};
  }
  const expression=clean(selected.expression);
  if(selected.action!=='configure'||!expression||expression.length>FORMULA_LIMIT)
   fail('Write an author-defined native Formula of at most 4,000 characters.');
  const refs=referenceColumns(primaryLabel,physical,column.position,symbol);
  const stored=storeFormula(expression,refs);
  // Real ID expansion can exceed the native 4,000-character stored limit.
  // Catch this before creation without storing a preview UUID in the recipe.
  storeFormula(expression,referenceColumns(primaryLabel,physical,column.position,previewId));
  return {...column,action:'configure',expression,symbolic:stored.formula,
   references:[...formulaRefs(parseFormula(stored.formula))].sort()};
 });
 return {headers:names,types:[...types],primaryLabel,physical,
  scalarTypes:types.map(type=>type==='formula'?'skip':type),recipes};
}

function canonicalReview(review){
 const canonical=reviewFormulaImport({headers:review?.headers,types:review?.types,
  authoring:review?.recipes?.map(recipe=>recipe.action==='blank'?
   {sourceIndex:recipe.sourceIndex,action:'blank',reason:recipe.reason}:
   {sourceIndex:recipe.sourceIndex,action:'configure',expression:recipe.expression})});
 if(review.primaryLabel!==canonical.primaryLabel||
  JSON.stringify(canonical.scalarTypes)!==JSON.stringify(review.scalarTypes)||
  !Array.isArray(review.physical)||review.physical.length!==canonical.physical.length||
  canonical.physical.some((column,index)=>{
   const prior=review.physical[index];
   return !prior||column.sourceIndex!==prior.sourceIndex||column.position!==prior.position||
    column.name!==prior.name||column.type!==prior.type;
  }))fail('Formula source mapping changed after review. Review it again.');
 if(canonical.recipes.some((recipe,index)=>{
  const prior=review.recipes[index];
  return recipe.sourceIndex!==prior.sourceIndex||recipe.position!==prior.position||
   recipe.name!==prior.name||recipe.type!==prior.type||recipe.action!==prior.action||
   recipe.expression!==prior.expression||recipe.reason!==prior.reason||
   recipe.symbolic!==prior.symbolic||JSON.stringify(recipe.references)!==JSON.stringify(prior.references);
 }))fail('Formula recipe changed after review. Review it again.');
 return canonical;
}

/** Bind to an authoritative Board column read, not a guessed ID or a name-only
 * match. This is pure configuration preparation, not a receipt or a write.
 */
export function bindFormulaImport(review,actualColumns){
 const canonical=canonicalReview(review);
 if(!Array.isArray(actualColumns)||actualColumns.length!==canonical.physical.length)
  fail('Created Board columns differ from the reviewed source order.');
 if(actualColumns.some(column=>!column||typeof column!=='object'))
  fail('Created Board column identity or order differs from the reviewed source.');
 const ordered=[...actualColumns].sort((a,b)=>a.position-b.position);
 if(new Set(ordered.map(c=>c?.id)).size!==ordered.length||
  ordered.some((actual,index)=>{
   const expected=canonical.physical[index];
   return !actual||!uuid.test(actual.id)||actual.position!==expected.position||
    actual.name!==expected.name||actual.data_type!==expected.type||
    actual.system_key!=null||actual.visible===false;
  }))fail('Created Board column identity or order differs from the reviewed source.');
 return canonical.recipes.map(recipe=>{
  const columnId=ordered[recipe.position].id;
  if(recipe.action==='blank')return {...recipe,columnId,config:null};
  const nativeRefs=referenceColumns(canonical.primaryLabel,canonical.physical,
   recipe.position,position=>ordered[position].id);
  const config=storeFormula(recipe.expression,nativeRefs);
  const expectedRefs=recipe.references.map(token=>{
   const match=/^source-position-(\d+)(#(?:start|end))?$/.exec(token);
   return match?ordered[Number(match[1])].id+(match[2]||''):token;
  }).sort();
  const actualRefs=[...formulaRefs(parseFormula(config.formula))].sort();
  if(JSON.stringify(expectedRefs)!==JSON.stringify(actualRefs))
   fail('Native Formula reference mapping differs from the reviewed recipe.');
  return {...recipe,columnId,config};
 });
}

/** Preview the first three already-validated literal rows using native derived
 * values. Caller supplies reviewed scalar configs, not computed workbook cells.
 * Preview IDs, computed cell values and the synthetic detail never enter a
 * creation payload or an import row receipt.
 * @returns {Array<{sourceIndex:number,name:string,rows:Array<{title:string,value:unknown}>}>}
 */
export function previewFormulaImport(review,reviewedColumns,reviewedRows,members=[]){
 const canonical=canonicalReview(review);
 if(!Array.isArray(reviewedColumns)||reviewedColumns.length!==canonical.physical.length||
  !Array.isArray(reviewedRows))fail('Review the typed scalar columns and rows first.');
 const columns=canonical.physical.map((column,index)=>{
  const config=reviewedColumns[index];
  if(!config||config.name!==column.name||config.data_type!==column.type)
   fail('Preview columns differ from the reviewed source order.');
  return {id:previewId(index),name:column.name,data_type:column.type,
   position:index,config:column.type==='formula'?{}:(config.config||{}),visible:true};
 });
 const bound=bindFormulaImport(canonical,columns);
 for(const entry of bound)if(entry.config)columns[entry.position].config=entry.config;
 const rows=reviewedRows.slice(0,3);
 if(rows.some(row=>!row||typeof row.title!=='string'||
  !row.values||typeof row.values!=='object'||Array.isArray(row.values)))
  fail('Preview requires reviewed row titles and literal values.');
 const items=rows.map((row,index)=>({id:'preview-row-'+index,title:row.title}));
 const values=rows.flatMap((row,index)=>canonical.physical.flatMap(column=>
  column.type!=='formula'&&own(row.values,column.name)?
   [{item_id:items[index].id,column_id:columns[column.position].id,
     value:row.values[column.name]}]:[]));
 const detail={columns,items,values,members};
 return bound.map(entry=>({sourceIndex:entry.sourceIndex,name:entry.name,
  rows:items.map(item=>({title:item.title,value:formulaValue(detail,item,columns[entry.position])}))}));
}
