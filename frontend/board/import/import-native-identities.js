/** Reviewed spreadsheet choice/identity conversion. No I/O, grants or fuzzy matching.
 * A scalar is one literal cell. Only explicit typed arrays represent multiple picks.
 */
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const choiceId=/^[A-Za-z0-9_:-]{1,96}$/;
const color=/^#[0-9a-f]{6}$/i;
const colors=['#579bfc','#a25ddc','#00c875','#fdab3d','#e2445c','#037f4c','#0086c0','#784bd1'];
const fail=message=>{throw Error(message);};
const literal=value=>{
 if(value==null)return '';
 if(typeof value==='string'||typeof value==='number'||typeof value==='boolean')return String(value).trim();
 fail('Review an explicit literal or mapped selection.');
};
const folded=s=>s.toLowerCase();
const uniq=values=>[...new Set(values)];
const typedTokens=value=>Array.isArray(value)?value.map(literal):[literal(value)];
function validateLabel(label){
 if(!label||[...label].length>80||/[\u0000-\u001f\u007f]/u.test(label))fail('Dropdown labels must contain 1–80 characters.');
 return label;
}
export function normalizeImportDropdown(config={}){
 if(!Array.isArray(config.options)||config.options.length<1||config.options.length>50)fail('Review 1–50 configured Dropdown options.');
 if(config.limit_one!==undefined&&typeof config.limit_one!=='boolean')fail('Invalid Dropdown limit setting.');
 const ids=new Map(),labels=new Map();
 for(const [position,raw] of config.options.entries()){
  const legacy=typeof raw==='string';
  if(!legacy&&(!raw||typeof raw!=='object'||Array.isArray(raw)))fail('Invalid Dropdown option.');
  const id=legacy?'dd_local_'+position:raw.id;
  const label=validateLabel(literal(legacy?raw:raw.label??raw.name));
  if(typeof id!=='string'||!choiceId.test(id)||ids.has(id))fail('Duplicate or invalid Dropdown option ID.');
  const normalized={id,label,color:legacy?colors[position%colors.length]:raw.color,position};
  if(!legacy&&(!color.test(String(raw.color??''))||raw.position!==undefined&&raw.position!==position))
   fail('Invalid or reordered Dropdown option configuration.');
  if(labels.has(folded(label)))fail('Ambiguous Dropdown option labels; review the column.');
  ids.set(id,normalized);labels.set(folded(label),normalized);
 }
 return {ids,labels,limitOne:config.limit_one===true};
}
export function resolveImportDropdown(value,index){
 const tokens=typedTokens(value);
 if(tokens.every(t=>!t))return null;
 if(tokens.some(t=>!t))fail('Empty combined Dropdown selection.');
 const ids=uniq(tokens.map(token=>{
  // Exact option ID wins, matching the authoritative server order.
  const found=index.ids.get(token)||index.labels.get(folded(token));
  if(!found)fail('Dropdown value does not match a reviewed option.');
  return found.id;
 }));
 if(index.limitOne&&ids.length>1)fail('Dropdown permits only one option.');
 if(ids.length>50)fail('Dropdown supports at most 50 options.');
 return ids;
}
export function createImportDropdownConfig(values,{limitOne=false}={}){
 if(!Array.isArray(values)||typeof limitOne!=='boolean')fail('Invalid Dropdown source.');
 const labels=[],seen=new Map();
 for(const raw of values){
  for(const token of typedTokens(raw)){
   if(!token)continue;
   const label=validateLabel(token),key=folded(label);
   if(seen.has(key)){
    if(seen.get(key)!==label)fail('Case-distinct source labels require explicit reconciliation.');
    continue;
   }
   seen.set(key,label);labels.push(label);
   if(labels.length>50)fail('Dropdown supports at most 50 distinct labels.');
  }
 }
 if(!labels.length)fail('Review at least one nonblank Dropdown option or choose Text.');
 // IDs are deterministic but cannot collide with ANY source option label
 // (even case-insensitively). Never allow ID preference to redirect a literal.
 const reserved=new Set(labels.map(folded));
 let prefix='import_dd_';
 while(labels.some((_,i)=>reserved.has(prefix+(i+1))))prefix='_'+prefix;
 return {options:labels.map((label,position)=>({id:prefix+(position+1),label,color:colors[position%colors.length],position})),limit_one:limitOne};
}
export function buildImportPeopleIndex(rows){
 if(!Array.isArray(rows))fail('A verified signed people directory is required.');
 const ids=new Map(),tokens=new Map();
 for(const row of rows){
  const id=row?.user_id??row?.id;
  if(typeof id!=='string'||!uuid.test(id)||ids.has(folded(id)))fail('Invalid or repeated directory identity.');
  const person={id:folded(id),name:literal(row.display_name??row.name),email:literal(row.email)};
  ids.set(person.id,person);
  for(const token of uniq([person.name,person.email].filter(Boolean).map(folded))){
   const matches=tokens.get(token)||new Set();matches.add(person.id);tokens.set(token,matches);
  }
 }
 return {ids,tokens};
}
/** Returns exact candidates for explicit review; nothing is assigned here. */
export function importPeopleCandidates(value,index){
 const token=literal(value);
 if(!token)return [];
 if(uuid.test(token))return index.ids.has(folded(token))?[folded(token)]:[];
 return [...(index.tokens.get(folded(token))||[])];
}
export function resolveImportPeople(value,index,{approvedMappings=new Map(),max=null}={}){
 if(max!==null&&(!Number.isInteger(max)||max<1||max>50))fail('Invalid People limit.');
 if(!(approvedMappings instanceof Map))fail('Reviewed People mapping is required.');
 const tokens=typedTokens(value);
 if(tokens.every(t=>!t))return null;
 if(tokens.some(t=>!t))fail('Empty combined People selection.');
 const ids=uniq(tokens.map(token=>{
  const candidates=importPeopleCandidates(token,index);
  if(candidates.length!==1)fail(candidates.length?'Ambiguous People identity; select an explicit UUID.':'Person is not in the verified directory.');
  if(uuid.test(token))return candidates[0];
  // Match names/emails for review only, never silently assign them.
  if(approvedMappings.get(token)!==candidates[0])fail('Review and explicitly map the People identity.');
  return candidates[0];
 }));
 if(ids.length>(max??50))fail('People selection exceeds the supported limit.');
 return ids;
}
/** Canonical singleton exact ID for duplicate matching only. Multiselect cells
 * have no one-value identity: never treat overlap, CSV splitting or ordering as a match.
 */
export function dropdownImportMatchKey(value,index){
 const ids=resolveImportDropdown(value,index);
 if(ids===null)return null;
 return ids.length===1?ids[0]:null;
}

/** Scope-check the existing signed Teams projection before discarding all
 * unrelated team, department and profile metadata. */
export function verifyImportPeopleDirectory(raw,{actorId,workspaceId}={}){
 if(!uuid.test(actorId||'')||!uuid.test(workspaceId||'')||
    raw?.contract!=='apsyntra-teams-v2'||raw.actorId!==actorId||raw.workspaceId!==workspaceId||
    !Array.isArray(raw.people)||raw.people.length>10000||raw.people.some(p=>!p||typeof p.name!=='string'||(p.email!==undefined&&typeof p.email!=='string')))fail('Signed People directory could not be verified.');
 const index=buildImportPeopleIndex(raw.people);
 return {actorId,workspaceId,people:[...index.ids.values()]};
}
