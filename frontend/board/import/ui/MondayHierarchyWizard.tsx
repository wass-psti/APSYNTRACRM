import React,{useState,useEffect,useMemo,useCallback,useRef} from 'react';
import {AlertCircle,Check,GitBranch,PauseCircle} from 'lucide-react';
import {HierarchyPreview} from './MondayHierarchyPreview';
import {fileHierarchyFingerprint,hierarchyParentSheet,hierarchySuggestedTypes,hierarchyChildFields,prepareHierarchyTypedReview} from '../monday-hierarchy-plan.js';
import {buildImportPeopleIndex,importPeopleCandidates} from '../import-native-identities.js';
import {spreadsheetBoardTypes} from '../spreadsheet-board.js';

type Props={raw:any;source:File;workspaceId:string;actorId:string;extendedReferences:boolean;
 loadPeople?:()=>Promise<any>;commitHierarchy?:(plan:any,progress:(p:any)=>void,signal:AbortSignal)=>Promise<any>;
 onBusy:(busy:boolean)=>void;onLocked:(locked:boolean)=>void;onComplete:(result:any)=>Promise<void>};
type ChildChoice={action:string;reason?:string;values?:Record<string,string>};
const prepareTyped=prepareHierarchyTypedReview as (input:any)=>any;
const text=(v:any)=>String(v??'').trim();
const structural=(name:string,i:number)=>i<2||name.toLowerCase()==='item id (auto generated)';
export function MondayHierarchyWizard(props:Props){
 const [model,setModel]=useState<any>(null),[decisions,setDecisions]=useState<any[]>([]);
 const receive=useCallback((next:any,review:any[])=>{setModel(next);setDecisions(review);},[]);
 const [stage,setStage]=useState(1),[types,setTypes]=useState<string[]>([]),[name,setName]=useState(''),[description,setDescription]=useState('');
 const [exclusions,setExclusions]=useState<Record<number,string>>({}),[childMappings,setChildMappings]=useState<Record<number,ChildChoice>>({});
 const [dateModes,setDateModes]=useState<Record<number,string>>({}),[dropdownLimits,setDropdownLimits]=useState<Record<number,boolean>>({}),[peopleLimits,setPeopleLimits]=useState<Record<number,number|null>>({});
 const [directory,setDirectory]=useState<any>(null),[approved,setApproved]=useState(''),[formula,setFormula]=useState(false);
 const [error,setError]=useState(''),[busy,setBusy]=useState(false),[locked,setLocked]=useState(false),[plan,setPlan]=useState<any>(null),[progress,setProgress]=useState<any>(null);
 const abort=useRef<AbortController|null>(null);
 const sheet=useMemo(()=>model?hierarchyParentSheet(model):null,[model]);
 const fields=useMemo(()=>model?hierarchyChildFields(model):[],[model]);
 const people=useMemo(()=>{
  if(!directory||!sheet)return [];
  const index=buildImportPeopleIndex(directory.people),tokens=new Set<string>();
  for(const row of sheet.rows)for(const [i,t] of types.entries())if(t==='people'&&text(row[i])&&text(row[i])!=='<NULL>')tokens.add(text(row[i]));
  return [...tokens].map(token=>({token,candidates:importPeopleCandidates(token,index),person:(()=>{const ids=importPeopleCandidates(token,index);return ids.length===1?index.ids.get(ids[0]):null;})()}));
 },[directory,sheet,types]);
 const pending=people.filter(p=>p.person&&p.token.toLowerCase()!==p.person.id);
 const identityKey=JSON.stringify(pending.map(p=>[p.token,p.person?.id]));
 const hasPeople=types.includes('people');
 const load=async()=>{setError('');setBusy(true);props.onBusy(true);try{if(!props.loadPeople)throw Error('Signed People directory unavailable.');setDirectory(await props.loadPeople());}
  catch(e:any){setError(e.message||'People directory failed.');}finally{setBusy(false);props.onBusy(false);}};
 const advance=()=>{
  if(!model?.hierarchyReviewComplete)return;
  setName(model.boardTitle);setTypes(hierarchySuggestedTypes(model));setStage(2);setError('');
 };
 const updateChild=(index:number,patch:Partial<ChildChoice>)=>setChildMappings(old=>({...old,[index]:{...old[index],...patch} as ChildChoice}));
 const review=async()=>{
  setBusy(true);props.onBusy(true);setError('');
  try{
   if(hasPeople&&(!directory||people.some(p=>p.candidates.length!==1)||pending.length&&approved!==identityKey))throw Error('Resolve and approve all People identities.');
   const workbookSha256=await fileHierarchyFingerprint(props.source);
   const typed=prepareTyped({raw:props.raw,decisions,workbookSha256,types,name,description,workspaceId:props.workspaceId,actorId:props.actorId,
    formulaConfirmed:formula,dateModes,peopleDirectory:directory,peopleMappings:new Map(pending.map(p=>[p.token,p.person!.id])),
    dropdownLimits,peopleLimits,childMappings,parentExclusions:exclusions,extendedReferences:props.extendedReferences});
   setPlan(typed);setStage(3);
  }catch(e:any){setError(e.message||'Typed hierarchy review failed.');}finally{setBusy(false);props.onBusy(false);}
 };
 const commit=async()=>{
  if(!props.commitHierarchy||!plan||busy)return;
  setBusy(true);setLocked(true);props.onBusy(true);props.onLocked(true);setError('');
  const controller=new AbortController();abort.current=controller;
  try{const result=await props.commitHierarchy(plan,setProgress,controller.signal);await props.onComplete(result);}
  catch(e:any){if(e.canEditReview){setLocked(false);props.onLocked(false);setStage(2);setProgress(null);}
   setError(e.message||'Import paused. Reopen the identical source to resume.');}
  finally{abort.current=null;setBusy(false);props.onBusy(false);}
 };
 useEffect(()=>()=>abort.current?.abort(),[]);
 return <section className="mh-integrated" aria-label="Hierarchy import workflow">
  <div className="mh-heading"><h2><GitBranch size={19}/> Preserve Monday hierarchy</h2><span className="mh-pill">Step {stage} of 3</span></div>
  {error&&<p role="alert" className="mh-error">{error}</p>}
  <div hidden={stage!==1} inert={stage!==1}><HierarchyPreview raw={props.raw} onReview={receive}/></div>
  {stage===1&&<button className="primary" disabled={!model?.hierarchyReviewComplete} onClick={advance}>Review column mappings</button>}
  {stage===2&&model&&sheet&&<div className="mh-typed">
   <h3>Configure parent columns and subitem fields</h3>
   <label>Board name<input value={name} maxLength={120} onChange={e=>setName(e.target.value)}/></label>
   <label>Description (optional)<textarea value={description} maxLength={1200} onChange={e=>setDescription(e.target.value)}/></label>
   <p>Group headers, subitem summaries and source IDs stay in the hierarchy receipt. File URLs are not uploaded files; choose Link or Text to preserve their literal values, never to retrieve bytes.</p>
   <div className="mh-fields">{sheet.headers.map((header:string,i:number)=><section key={i} className="mh-field">
    <strong>{header}</strong>
    {structural(header,i)?<p>{i===0?'Item name':'Hierarchy metadata · preserved in receipt'}</p>:<>
     <label>Column type<select aria-label={'Hierarchy type for '+header} value={types[i]} onChange={e=>{setTypes(old=>old.map((v,j)=>j===i?e.target.value:v));setApproved('');}}>
      {spreadsheetBoardTypes.map(t=><option key={t} value={t}>{t.replaceAll('_',' ')}</option>)}<option value="skip">Explicitly exclude</option></select></label>
     {types[i]==='skip'&&sheet.rows.some((r:any[])=>text(r[i]))&&<label>Exclusion reason<textarea aria-label={'Exclude parent '+header+' reason'} value={exclusions[i]||''} maxLength={500} onChange={e=>setExclusions(v=>({...v,[i]:e.target.value}))}/></label>}
     {types[i]==='date'&&<label>Date format<select value={dateModes[i]??''} onChange={e=>setDateModes(v=>({...v,[i]:e.target.value}))}><option value="">Choose if time present</option><option value="date-only">Calendar date only</option><option value="date-time">Date and wall-clock minute</option></select></label>}
     {types[i]==='dropdown'&&<label><input type="checkbox" checked={dropdownLimits[i]===true} onChange={e=>setDropdownLimits(v=>({...v,[i]:e.target.checked}))}/> Single selection</label>}
     {types[i]==='people'&&<label>People limit<select value={peopleLimits[i]??''} onChange={e=>setPeopleLimits(v=>({...v,[i]:e.target.value?Number(e.target.value):null}))}><option value="">Default</option>{Array.from({length:50},(_,n)=><option key={n} value={n+1}>{n+1}</option>)}</select></label>}
    </>}
   </section>)}</div>
   {hasPeople&&<section className="mh-field"><h4>Parent People review</h4>{!directory?<button className="secondary" disabled={busy} onClick={()=>void load()}>Load signed People directory</button>:<>
    <p>{people.length} distinct source identities · {people.filter(x=>x.candidates.length!==1).length} unresolved</p>
    <div className="mh-identity-list" tabIndex={0}>{people.map(p=><p key={p.token}>{p.token} → {p.person?.name||'Unresolved'}</p>)}</div>
    {pending.length>0&&<label><input type="checkbox" checked={approved===identityKey} disabled={people.some(p=>p.candidates.length!==1)} onChange={e=>setApproved(e.target.checked?identityKey:'')}/> Approve {pending.length} exact mappings</label>}
   </>}</section>}
   <h3>Subitem column review</h3><p>Native subitems support name, owner, status, date and time. Custom subitem cells or files cannot be silently dropped. The creator is the only guaranteed member of a new Board.</p>
   {fields.filter((f:any)=>f.values.length).map((field:any)=>{const choice=childMappings[field.index];return <section className="mh-field" key={field.index}>
    <strong>{field.name} · {field.values.length} distinct values</strong>
    <label>Destination<select aria-label={'Subitem mapping for '+field.name} value={choice?.action||''} onChange={e=>setChildMappings(old=>({...old,[field.index]:{action:e.target.value}}))}>
     <option value="">Choose explicitly</option><option value="owner_id">Owner (creator only)</option><option value="status">Status</option><option value="due_date">Calendar date</option><option value="due_time">Wall-clock minute</option><option value="exclude">Explicitly exclude</option></select></label>
    {choice?.action==='exclude'&&<label>Exclusion reason<textarea value={choice.reason||''} maxLength={500} onChange={e=>updateChild(field.index,{reason:e.target.value})}/></label>}
    {(choice?.action==='status'||choice?.action==='owner_id')&&<div className="mh-identity-list" tabIndex={0}>{field.values.map((v:string)=><label key={v}>{v}<select aria-label={field.name+" value "+v} value={choice.values?.[v]||''} onChange={e=>updateChild(field.index,{values:{...choice.values,[v]:e.target.value}})}><option value="">Choose</option>{choice.action==='status'?['none','working','done','stuck'].map(x=><option key={x} value={x}>{x}</option>):<option value={props.actorId}>Signed Board creator</option>}</select></label>)}</div>}
   </section>;})}
   {!!model.original.formulaWarnings.length&&<label><input type="checkbox" checked={formula} onChange={e=>setFormula(e.target.checked)}/> Explicitly import uncached formulas as blank ({model.original.formulaWarnings.length})</label>}
   <div className="mh-actions"><button className="secondary" disabled={busy} onClick={()=>setStage(1)}>Back to hierarchy review</button><button className="primary" disabled={busy} onClick={()=>void review()}>Review exact typed plan</button></div>
  </div>}
  {stage===3&&plan&&<section className="mh-field" aria-label="Exact typed hierarchy plan">
   <h3><Check size={18}/> Exact typed plan ready</h3><p>{plan.groups.length} groups · {plan.parents.length} parent items · {plan.children.length} subitems · {plan.columns.length} columns</p>
   <p>{plan.sourceRowCount} classified source rows, {plan.review.decisions.length} explicit unresolved-row decisions. Original source IDs are bound to physical rows.</p>
   <p>Signed creation must verify exact receipts. Existing data is never overwritten; after pausing, reselect the same workbook and review.</p>
   {progress&&<p role="status"><progress value={progress.completed} max={progress.rows}/>{progress.completed} / {progress.rows} verified</p>}
   {!props.commitHierarchy?<p role="status"><AlertCircle size={16}/> Signed hierarchy creation is not released. Preview only; no Board has been created.</p>:<div className="mh-actions">
    <button className="primary" disabled={busy} onClick={()=>void commit()}>{locked?'Resume exact import':'Create hierarchy Board'}</button>
    {busy&&<button className="secondary" onClick={()=>abort.current?.abort()}><PauseCircle size={16}/> Pause after current request</button>}</div>}
   {!locked&&<button className="secondary" disabled={busy} onClick={()=>setStage(2)}>Back to mapping</button>}
  </section>}
 </section>;
}
