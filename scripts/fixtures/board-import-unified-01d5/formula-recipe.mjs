// Staged adapter only. Uses the actual native parser/storeFormula, no fake IDs
// leave the client. Stable source positions are reviewed, then server binds actual
// persisted UUIDs after one unified Board creation.
import {storeFormula,parseFormula,formulaRefs} from './native-formula-exact.mjs';
const reject=m=>{throw Error(m)};
const placeholder=position=>'00000000-0000-0000-0000-'+String(position+1).padStart(12,'0');
export function recipeForFormula(expression,columns,formulaPosition,primaryLabel){
 if(!Array.isArray(columns)||columns.length>30||!columns.every((c,i)=>c.position===i&&typeof c.name==='string'&&c.name.trim()===c.name&&c.name)||columns[formulaPosition]?.type!=='formula'||!primaryLabel)reject('Exact reviewed schema required');
 const names=[primaryLabel,...columns.map(c=>c.name)].map(x=>x.trim().toLowerCase());if(new Set(names).size!==names.length)reject('Ambiguous reviewed names');
 const mapped=[{ref:'record',name:primaryLabel},...columns.map(c=>({ref:placeholder(c.position),name:c.name}))];
 const native=storeFormula(expression,mapped);const deps=formulaRefs(parseFormula(native.formula));const segments=[];
 let at=0;
 // Same quote/reference token grammar as native outsideText; quoted braces
 // explicitly unsupported in this version's server-side segments.
 const token=/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\{([^{}]*)\}/g;
 const literal=text=>{if(!text)return;if(/[{}]/.test(text))reject('Literal braces require a separate reviewed expression');const prev=segments.at(-1);if(prev?.literal!==undefined)prev.literal+=text;else segments.push({literal:text})};
 for(const match of native.formula.matchAll(token)){
  literal(native.formula.slice(at,match.index));at=match.index+match[0].length;
  if(match[1]===undefined){literal(match[0]);continue;}
  const [key,suffix]=match[1].split('#');
  if(key==='record'){if(suffix)reject('Invalid primary reference');segments.push({record:true});continue;}
  const position=columns.findIndex(c=>placeholder(c.position)===key),c=columns[position];
  if(!c||position===formulaPosition||['doc','files','connect'].includes(c.type)||suffix&&c.type!=='timeline'||suffix&&!['start','end'].includes(suffix))reject('Unsupported or circular reference');
  segments.push({position,...(suffix?{suffix}:{})});
 }
 literal(native.formula.slice(at));
 if(segments.length>256||!segments.length)reject('Formula recipe limit');
 return {recipe:{contract:'wm-spreadsheet-formula-recipe-v2',segments},dependencies:[...deps].filter(x=>x!=='record').map(x=>columns.findIndex(c=>placeholder(c.position)===x.split('#')[0]))};
}
