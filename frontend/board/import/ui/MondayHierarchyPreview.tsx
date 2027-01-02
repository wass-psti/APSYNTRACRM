import React, {useMemo,useState,useEffect} from 'react';
import {AlertCircle,ChevronDown,ChevronRight,FileSpreadsheet,FolderOpen,GitBranch,Rows3,CheckCircle2} from 'lucide-react';
import {detectMondayHierarchy} from '../monday-export-hierarchy.js';
import {buildMondayHierarchyReviewModel,availableHierarchyReviewTargets} from '../monday-hierarchy-review-model.js';
type RawEntry={number:number;values:unknown[]};
type RawSheet={name?:string;worksheet?:string;entries:RawEntry[];formulaWarnings?:unknown[]};
type Row={row:number;sourceId:string;title:string;children?:Row[];cells:unknown[];columns:string[]};
type Group={row:number;title:string;parents:Row[]};
type Origin={index:number;value:unknown};
type Pending={row:number;code:string;allowedActions:string[];sourceCells:Origin[]};
type Mapping={sourceColumn:number;targetSourceId:string;targetColumn:number};
type Decision={row:number;action:'exclude'|'retain';reason:string;mappings?:Mapping[]};
type Model={counts:{groups:number;parents:number;subitems:number;unknown:number;uniqueSourceIds:number};groups:Group[];parents:Row[];children:Row[];pendingRows:Pending[];
 reviewedDecisions:Decision[];unresolvedIssues:{row:number;code:string}[];hierarchyReviewComplete:boolean;requiresTypedReview:boolean};
type GateProps={raw:RawSheet;flatPreview:React.ReactNode};
const buildReview=buildMondayHierarchyReviewModel as unknown as (raw:RawSheet,options?:{decisions:Decision[]})=>Model;
const targetOptions=availableHierarchyReviewTargets as unknown as (model:Model,id:string)=>{index:number;name:string}[];
const pageSize=12;
const labelCode=(code:string)=>code.replaceAll('-',' ');
const text=(v:unknown)=>String(v??'');
function GroupPreview({group}:{group:Group}){
 const [open,setOpen]=useState(false),[page,setPage]=useState(0),[expanded,setExpanded]=useState<string[]>([]);
 const pages=Math.max(1,Math.ceil(group.parents.length/pageSize)),index=Math.min(page,pages-1);
 const childCount=group.parents.reduce((sum,row)=>sum+(row.children?.length||0),0);
 return <section className="mh-group">
  <button type="button" className="mh-group-toggle" aria-expanded={open} onClick={()=>setOpen(v=>!v)}>
   {open?<ChevronDown size={17}/>:<ChevronRight size={17}/>}<FolderOpen size={18}/>
   <span className="mh-group-title">{group.title}<small>Excel row {group.row}</small></span><span className="mh-pill">{group.parents.length} items</span><span className="mh-pill">{childCount} subitems</span>
  </button>
  {open&&<div className="mh-group-content">
   {group.parents.slice(index*pageSize,(index+1)*pageSize).map(row=>{
    const opened=expanded.includes(row.sourceId),children=row.children||[];
    return <div className="mh-row" key={row.sourceId}>
     <div className="mh-item-line">{children.length>0?<button type="button" className="mh-icon" aria-label={(opened?'Collapse':'Expand')+' subitems for Excel row '+row.row} aria-expanded={opened} onClick={()=>setExpanded(prev=>opened?prev.filter(x=>x!==row.sourceId):[...prev,row.sourceId])}>{opened?<ChevronDown size={16}/>:<ChevronRight size={16}/>}</button>:<span className="mh-indent"/>}
      <span className="mh-item-title">{row.title}<small>Excel row {row.row} · Source ID {row.sourceId}</small></span>
      {!!children.length&&<span className="mh-pill">{children.length} subitems</span>}
     </div>
     {opened&&<ul className="mh-children">{children.map(child=><li key={child.sourceId}><GitBranch size={15}/><span>{child.title}<small>Excel row {child.row} · Source ID {child.sourceId}</small></span></li>)}</ul>}
    </div>;
   })}
   {pages>1&&<div className="mh-paging"><button className="secondary" type="button" disabled={index===0} onClick={()=>setPage(index-1)}>Previous</button><span>Page {index+1} of {pages}</span><button className="secondary" type="button" disabled={index===pages-1} onClick={()=>setPage(index+1)}>Next</button></div>}
  </div>}
 </section>;
}
function PendingReview({row,model,onDecision}:{row:Pending;model:Model;onDecision:(decision:Decision)=>string}){
 const [action,setAction]=useState<''|'retain'|'exclude'>(''),[reason,setReason]=useState(''),[search,setSearch]=useState<Record<number,string>>({}),[targets,setTargets]=useState<Record<number,string>>({}),[columns,setColumns]=useState<Record<number,string>>({}),[error,setError]=useState('');
 const entries=useMemo(()=>model.groups.flatMap(group=>group.parents.flatMap(parent=>[{row:parent,group:group.title},...(parent.children||[]).map(child=>({row:child,group:group.title}))])),[model.groups]);
 const save=()=>{
  const decision:Decision={row:row.row,action:action as Decision['action'],reason};
  if(action==='retain')decision.mappings=row.sourceCells.map(origin=>({sourceColumn:origin.index,targetSourceId:targets[origin.index]||'',targetColumn:columns[origin.index]===undefined||columns[origin.index]===''?-1:Number(columns[origin.index])}));
  setError(onDecision(decision));
 };
 return <section className="mh-pending" aria-label={'Review Excel row '+row.row}>
  <h4>Excel row {row.row}</h4><p className="mh-muted">{labelCode(row.code)}</p>
  {row.sourceCells.map(cell=><div key={cell.index} className="mh-origin"><strong>Source column {cell.index+1}</strong><p>{text(cell.value)}</p></div>)}
  {!row.allowedActions.length?<p role="alert">This structural conflict needs source review. It cannot be excluded automatically.</p>:<>
   <label>Review action<select value={action} onChange={e=>{setAction(e.target.value as ''|'retain'|'exclude');setError('');}}><option value="">Choose an action</option><option value="retain">Retain as reviewed value</option><option value="exclude">Explicitly exclude</option></select></label>
   {action==='retain'&&<div className="mh-mappings">{row.sourceCells.map(origin=>{
    const needle=(search[origin.index]||'').toLowerCase(),selected=targets[origin.index]||'';
    const matches=entries.filter(({row:r,group})=>!needle||[r.title,r.row,r.sourceId,group].some(v=>String(v).toLowerCase().includes(needle)));
    const listed=matches.slice(0,50),chosen=entries.find(x=>x.row.sourceId===selected);
    const options=chosen&&!listed.some(x=>x.row.sourceId===selected)?[chosen,...listed]:listed;
    const destination=selected?targetOptions(model,selected):[];
    return <fieldset key={origin.index}><legend>Source column {origin.index+1}</legend>
     <label>Find target item<input type="search" value={search[origin.index]||''} onChange={e=>setSearch(v=>({...v,[origin.index]:e.target.value}))} placeholder="Search item, group or row"/></label>
     <label>Target item<select value={selected} onChange={e=>{setTargets(v=>({...v,[origin.index]:e.target.value}));setColumns(v=>({...v,[origin.index]:''}));}}><option value="">Choose an item or subitem</option>{options.map(({row:r,group})=><option value={r.sourceId} key={r.sourceId}>{group} · Row {r.row} · {r.title}</option>)}</select></label>
     {matches.length>50&&<small>Showing 50 of {matches.length}. Search to narrow.</small>}
     <label>Empty target column<select value={columns[origin.index]||''} disabled={!selected} onChange={e=>setColumns(v=>({...v,[origin.index]:e.target.value}))}><option value="">Choose a column</option>{destination.map(c=><option key={c.index} value={String(c.index)}>{c.name}</option>)}</select></label>
    </fieldset>;
   })}</div>}
   {action&&<><label>Review reason<textarea maxLength={500} value={reason} onChange={e=>setReason(e.target.value)} placeholder="Why retain or exclude this source row?"/></label>
    <button type="button" className="secondary" onClick={save} disabled={!reason.trim()}>Apply review decision</button></>}
   {error&&<p className="mh-error" role="alert">{error}</p>}
  </>}
 </section>;
}
export function HierarchyPreview({raw,onReview}:{raw:RawSheet;onReview?:(model:any,decisions:Decision[])=>void}){
 const [decisions,setDecisions]=useState<Decision[]>([]);
 const model=useMemo(()=>buildReview(raw,{decisions}),[raw,decisions]);
 useEffect(()=>{onReview?.(model,decisions);},[model,decisions,onReview]);
 const onDecision=(decision:Decision)=>{
  const next=[...decisions,decision];
  try{buildReview(raw,{decisions:next});setDecisions(next);return '';}
  catch(error){return error instanceof Error?error.message:'Review decision rejected.';}
 };
 return <section className="mh-review" aria-label="Monday export hierarchy preview">
  <div className="mh-heading"><div><h2>Review board hierarchy</h2><p>Preserve the groups, items and subitems from the selected worksheet.</p></div><span className="mh-pill">Read-only preview</span></div>
  <div className="mh-counts" aria-label="Hierarchy totals"><div><FolderOpen size={18}/><strong>{model.counts.groups}</strong><span>Groups</span></div><div><Rows3 size={18}/><strong>{model.counts.parents}</strong><span>Items</span></div><div><GitBranch size={18}/><strong>{model.counts.subitems}</strong><span>Subitems</span></div><div><AlertCircle size={18}/><strong>{model.pendingRows.length}</strong><span>Unresolved rows</span></div></div>
  <p className="mh-muted">Source IDs preserved: {model.counts.uniqueSourceIds}. Updates on other worksheets are not included.</p>
  <div className="mh-grid"><div className="mh-groups"><h3>Source hierarchy</h3>{model.groups.map(group=><GroupPreview key={group.row} group={group}/>)}</div>
   <aside className="mh-review-panel"><h3>Needs review</h3>{model.pendingRows.map(row=><PendingReview key={row.row} row={row} model={model} onDecision={onDecision}/>)}
    {model.unresolvedIssues.filter(issue=>!model.pendingRows.some(row=>row.row===issue.row)).map((issue,i)=><p role="alert" key={issue.row+':'+i}>Excel row {issue.row}: {labelCode(issue.code)}</p>)}
    {model.reviewedDecisions.map(decision=><div className="mh-reviewed" key={decision.row}><CheckCircle2 size={16}/><span>Row {decision.row}: {decision.action==='retain'?'Retained after review':'Explicitly excluded'}<small>{decision.reason}</small></span><button type="button" className="secondary" onClick={()=>setDecisions(list=>list.filter(x=>x.row!==decision.row))}>Undo</button></div>)}
    {model.hierarchyReviewComplete?<p className="mh-notice" role="status">Hierarchy review complete. Typed review and verified signed creation are still required.</p>:<p className="mh-notice" role="status">Resolve all listed issues before continuing to typed review.</p>}
   </aside>
  </div>
  <p className="mh-muted mh-readonly">No Board, item or file is created from this preview.</p>
 </section>;
}
/** Isolated explicit opt-in boundary. Flat preview untouched when disabled or
 * unsupported. Production wizard should mount this only at reviewed entry;
 * signed creation is intentionally not present anywhere in this component. */
export function MondayHierarchyPreviewGate({raw,flatPreview}:GateProps){
 const detected=useMemo(()=>detectMondayHierarchy(raw),[raw]);
 const [selection,setSelection]=useState<{raw:RawSheet;mode:'flat'|'hierarchy';opened:boolean}>({raw,mode:'flat',opened:false});
 const mode=selection.raw===raw?selection.mode:'flat',opened=selection.raw===raw&&selection.opened;
 if(!detected)return <>{flatPreview}</>;
 return <div className="mh-gate"><div className="mh-mode" aria-label="Import preview mode">
  <button className="secondary" type="button" aria-pressed={mode==='flat'} onClick={()=>setSelection({raw,mode:'flat',opened})}><FileSpreadsheet size={16}/>Flat spreadsheet</button>
  <button className="secondary" type="button" aria-pressed={mode==='hierarchy'} onClick={()=>setSelection({raw,mode:'hierarchy',opened:true})}><GitBranch size={16}/>Preserve Monday hierarchy</button>
 </div><div hidden={mode!=='flat'} inert={mode!=='flat'}>{flatPreview}</div>
 {opened&&<div hidden={mode!=='hierarchy'} inert={mode!=='hierarchy'}><HierarchyPreview raw={raw}/></div>}</div>;
}
