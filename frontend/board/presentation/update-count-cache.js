/** CP-BOARD-SHARING-13: the last confirmed update counts of a board.
 * A board is read again after a save, a live change or a page refresh. Until its
 * counts arrive, rows keep the numbers that were confirmed last, so the chat icon
 * never turns into "+" and back. Only item ids and counts are kept, per person. */
const PREFIX='apsyntra:board-update-counts:v1',LIMIT=2000,ID=/^[0-9a-f-]{36}$/i,COUNT=/^[1-9][0-9]{0,18}$/;
const memory=new Map();
const store=()=>{try{return globalThis.localStorage||null;}catch{return null;}};
const nameOf=({userId,workspaceId,boardId}={})=>[userId,workspaceId,boardId].every(id=>ID.test(id||''))?[PREFIX,userId,workspaceId,boardId].join(':'):null;

/** @returns {{counts:Map<string,string>,latest:Map<string,string>,checklists:Map<string,object>}|null} null when this board was never counted. */
export function recallUpdateCounts(scope){
 const name=nameOf(scope);if(!name)return null;
 if(memory.has(name))return memory.get(name);
 try{
  const saved=JSON.parse(store()?.getItem(name)||'null');
  if(!saved||typeof saved!=='object'||Array.isArray(saved))return null;
  const counts=new Map(Object.entries(saved).filter(([id,count])=>ID.test(id)&&COUNT.test(count)).slice(0,LIMIT));
  const record={counts,latest:new Map(),checklists:new Map()};
  memory.set(name,record);return record;
 }catch{return null;}
}
export function keepUpdateCounts(scope,{counts=new Map(),latest=new Map(),checklists=new Map()}={}){
 const name=nameOf(scope);if(!name)return;
 const record=recallUpdateCounts(scope)||{counts:new Map(),latest:new Map(),checklists:new Map()};
 let changed=!memory.has(name);
 for(const [id,count] of counts){
  if(COUNT.test(count)){if(record.counts.get(id)!==count){record.counts.set(id,count);changed=true;}}
  else if(count==='0'&&record.counts.delete(id))changed=true;
 }
 for(const [id,at] of latest)if(at)record.latest.set(id,at);else record.latest.delete(id);
 for(const [id,progress] of checklists)if(progress)record.checklists.set(id,progress);
 memory.set(name,record);
 if(!changed)return;
 try{store()?.setItem(name,JSON.stringify(Object.fromEntries([...record.counts].slice(-LIMIT))));}catch{/* The memory copy is enough. */}
}
