import React,{useMemo,useState,useRef,useEffect} from "react";
import {Check,ChevronLeft,ChevronRight,FileUp,FileSpreadsheet,X} from "lucide-react";
import {MondayHierarchyWizard} from "./MondayHierarchyWizard";
import {inspectMondayHierarchy} from "../monday-export-hierarchy.js";
import {buildImportPeopleIndex,importPeopleCandidates} from "../import-native-identities.js";

type Props={
 workspaceLabel:string;folderLabel?:string;workspaceId:string;
 parse:(file:File)=>Promise<any>;headers:(sheet:any)=>{row:number;headers:string[]}[];
 selectHeader:(sheet:any,row:number)=>any;suggest:(sheet:any,index:number)=>string[];
 stagedFormulaReview?:boolean;formulaCreationEnabled?:boolean;stagedDocReview?:boolean;docCreationEnabled?:boolean;loadPeople?:()=>Promise<any>;review:(data:any)=>any;commit:(review:any,progress:(p:any)=>void)=>Promise<any>;
 hierarchyActorId?:string;hierarchyExtendedReferences?:boolean;commitHierarchy?:(plan:any,progress:(p:any)=>void,signal:AbortSignal)=>Promise<any>;
 onClose:()=>void;onComplete:(result:any)=>Promise<void>;
};
const options=[["text","Text"],["long_text","Long Text"],["number","Number"],["status","Status"],["email","Email"],["date","Date"],["checkbox","Checkbox"],["url","Link"],["timeline","Timeline"],["dropdown","Dropdown"],["people","People"],["formula","Formula"],["doc","Doc"],["skip","Don't import"]];
function columnLetter(index:number){
 let letter="";
 for(let n=index+1;n>0;n=Math.floor((n-1)/26))letter=String.fromCharCode(65+(n-1)%26)+letter;
 return letter;
}
const previewCell=(value:any)=>String(value??"").slice(0,150);

export function SpreadsheetBoardWizard(props:Props){
 const [sourceFile,setSourceFile]=useState<File|null>(null),[hierarchyMode,setHierarchyMode]=useState(false),[hierarchyOpened,setHierarchyOpened]=useState(false);
 const [flatOverride,setFlatOverride]=useState(false);
 const [file,setFile]=useState<any>(null),[sheetIndex,setSheetIndex]=useState(0);
 const [rowPage,setRowPage]=useState(0);
 const [header,setHeader]=useState(0),[item,setItem]=useState(0),[types,setTypes]=useState<string[]>([]);
 const [dateModes,setDateModes]=useState<Record<number,string>>({});
 const [formulaExpressions,setFormulaExpressions]=useState<Record<string,string>>({}),[formulaResultsConfirmed,setFormulaResultsConfirmed]=useState(false);
 const [docChoices,setDocChoices]=useState<Record<string,{mode:string,title:string}>>({});
 const [dropdownLimits,setDropdownLimits]=useState<Record<number,boolean>>({});
 const [peopleLimits,setPeopleLimits]=useState<Record<number,number|null>>({});
 const [directory,setDirectory]=useState<any>(null),[directoryBusy,setDirectoryBusy]=useState(false),[directoryError,setDirectoryError]=useState("");
 const [approvedPeople,setApprovedPeople]=useState(""),[peoplePage,setPeoplePage]=useState(0);
 const [name,setName]=useState(""),[description,setDescription]=useState("");
 const [step,setStep]=useState(1),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const [formula,setFormula]=useState(false),[locked,setLocked]=useState(false),[progress,setProgress]=useState<any>(null);
 const [review,setReview]=useState<any>(null);
 const ref=useRef<HTMLInputElement>(null),dialog=useRef<HTMLDivElement>(null);
 const focusBefore=useRef<Element|null>(document.activeElement);
 const stepper=useRef<HTMLElement>(null);
 useEffect(()=>{
  const nav=stepper.current,current=nav?.querySelector<HTMLElement>('[aria-current="step"]');
  if(!nav||!current)return;
  const viewport=nav.getBoundingClientRect(),active=current.getBoundingClientRect();
  if(active.right>viewport.right)nav.scrollLeft+=active.right-viewport.right;
  else if(active.left<viewport.left)nav.scrollLeft-=viewport.left-active.left;
 },[step]);
 useEffect(()=>{dialog.current?.focus();return()=>{(focusBefore.current as HTMLElement)?.focus?.();};},[]);
 const raw=file?.sheets[sheetIndex];
 const hierarchyInfo=useMemo(()=>raw?inspectMondayHierarchy(raw):null,[raw]);
 const detectedHierarchy=!!props.hierarchyActorId&&hierarchyInfo?.recognized===true;
 const activeHierarchy=step===2&&hierarchyMode&&detectedHierarchy&&!!sourceFile;
 const flatBlocked=!!hierarchyInfo&&(hierarchyInfo.subitemRows.length>0||hierarchyInfo.recognized&&!detectedHierarchy);
 const flatAllowed=!flatBlocked&&(!detectedHierarchy||flatOverride);
 const hierarchyRows=hierarchyInfo?.subitemRows.slice(0,8).join(", ")||"";
 const choices=useMemo(()=>raw?props.headers(raw):[],[raw]);
 const validRows=useMemo(()=>new Set(choices.map(c=>c.row)),[choices]);
 const rawEntries=raw?.entries||[];
 const visibleEntries=rawEntries.slice(rowPage*20,rowPage*20+20);
 const previewColumns=Math.min(100,visibleEntries.reduce((n:number,entry:any)=>Math.max(n,entry.values.length),0));
 const pickItem=(i:number)=>{setItem(i);setTypes(props.suggest(sheet,i));setDateModes({});setDropdownLimits({});setPeopleLimits({});setApprovedPeople("");setFormulaExpressions({});setFormulaResultsConfirmed(false);setDocChoices({});setError("");};
 const sheet=useMemo(()=>{if(!raw||!header)return null;try{return props.selectHeader(raw,header);}catch{return null;}},[raw,header]);
 const hasPeople=types.includes("people");
 const loadDirectory=async()=>{
  if(directoryBusy||directory)return;
  if(!props.loadPeople){setDirectoryError("Signed People directory unavailable.");return;}
  setDirectoryBusy(true);setDirectoryError("");
  try{const result=await props.loadPeople();buildImportPeopleIndex(result.people);setDirectory(result);}
  catch(e:any){setDirectoryError(e.message||"Signed People directory unavailable.");}
  finally{setDirectoryBusy(false);}
 };
 useEffect(()=>{if(step===4&&hasPeople&&!directory&&!directoryBusy&&!directoryError)void loadDirectory();},[step,hasPeople,directory,directoryBusy,directoryError]);
 const identityReview=useMemo(()=>{
  if(!sheet||!hasPeople||!directory)return [];
  const idx=buildImportPeopleIndex(directory.people),tokens=new Set<string>();
  for(const row of sheet.rows)for(let c=0;c<types.length;c++)if(types[c]==="people"){
   const token=String(row[c]??"").trim();if(token&&token!=="<NULL>")tokens.add(token);
  }
  return [...tokens].map(token=>{
   const candidates=importPeopleCandidates(token,idx),person=candidates.length===1?idx.ids.get(candidates[0]):null;
   return {token,candidates,person,needsApproval:person!==null&&person!==undefined&&token.toLowerCase()!==person.id};
  });
 },[sheet,types,hasPeople,directory]);
 const pendingIdentities=identityReview.filter(x=>x.needsApproval),invalidIdentities=identityReview.filter(x=>x.candidates.length!==1);
 const identityKey=JSON.stringify(pendingIdentities.map(x=>[x.token,x.person?.id]));
 useEffect(()=>{setPeoplePage(0);},[identityKey]);
 const pickHeader=(source:any,row:number)=>{
  setHeader(row);setItem(0);setTypes([]);setDateModes({});setDropdownLimits({});setPeopleLimits({});setApprovedPeople("");setFormula(false);setFormulaExpressions({});setFormulaResultsConfirmed(false);setDocChoices({});setError("");
  if(!row){setError("No valid header rows in this worksheet. Choose another worksheet.");return;}
  try{
   const selected=props.selectHeader(source,row);
   const next=selected.headers.findIndex((x:string)=>/^(item|name|title|item name|record)$/i.test(x));
   const primary=next<0?0:next;
   setItem(primary);setTypes(props.suggest(selected,primary));
  }catch(e:any){setError(e.message||"Select a valid header row.");}
 };
 const chooseHierarchyDefault=(source:any)=>{
  const info=inspectMondayHierarchy(source),preserve=!!props.hierarchyActorId&&info?.recognized===true;
  setHierarchyMode(preserve);setHierarchyOpened(preserve);setFlatOverride(false);
  if(info)setError("");
 };
 const selectSheet=(index:number)=>{
  const source=file.sheets[index];setSheetIndex(index);setRowPage(0);
  pickHeader(source,props.headers(source)[0]?.row||0);chooseHierarchyDefault(source);
 };
 const read=async(next:File)=>{
  if(busy||locked)return;
  setBusy(true);setError("");
  try{const parsed=await props.parse(next);const raw=parsed.sheets[0];const rows=props.headers(raw);
   setFile(parsed);setSourceFile(next);setSheetIndex(0);setRowPage(0);
   pickHeader(raw,rows[0]?.row||0);chooseHierarchyDefault(raw);
   setName(next.name.replace(/\.[^.]+$/,"").slice(0,120));
   setStep(2);
  }catch(e:any){setError(e.message||"File could not be read.");}
  finally{setBusy(false);}
 };
 const next=()=>{
  try{
   if(step>=2&&!flatAllowed)throw Error("Use Preserve Monday hierarchy or choose a corrected worksheet before continuing.");
   if(step===2){if(!sheet)throw Error("Select a valid header row.");setStep(3);return;}
   if(step===3){setStep(4);setError("");return;}
   if(step===4){if(hasPeople&&(!directory||invalidIdentities.length||pendingIdentities.length&&approvedPeople!==identityKey))throw Error("Resolve and approve the People identities before reviewing.");const peopleMappings=new Map(pendingIdentities.map(x=>[x.token,x.person!.id]));const verified=props.review({sheet,types,name,description,workspaceId:props.workspaceId,formulaConfirmed:formula,dateModes,peopleDirectory:directory,peopleMappings,dropdownLimits,peopleLimits,formulaExpressions,formulaResultsConfirmed,docChoices});setReview(verified);setStep(5);setError("");}
  }catch(e:any){setError(e.message);}
 };
 const commit=async()=>{
  if(review?.formulaReview&&!props.formulaCreationEnabled){setError("Formula creation is not yet certified. No Board was created.");return;}
   if(review?.docReview&&!props.docCreationEnabled){setError("Doc creation is not yet certified. No Board was created.");return;}
  setBusy(true);setLocked(true);setError("");
  try{const result=await props.commit(review,setProgress);await props.onComplete(result);}
  catch(e:any){
   if(e.canEditReview){setLocked(false);setProgress(null);if(e.peopleReviewStale){setDirectory(null);setDirectoryError("");setApprovedPeople("");}setStep(4);setError((e.message||"Board creation was rejected.")+" Review your configuration and try again.");}
   else setError((e.message||"Import could not be verified.")+" Reselect the same file and mapping to resume without duplicate records.");
  }
  finally{setBusy(false);}
 };
 return <div className="aps-import-dialog spreadsheet-board-dialog" ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Create board from spreadsheet" onKeyDown={e=>{
  if(e.key==='Escape'&&!busy){e.preventDefault();props.onClose();}
  if(e.key==='Tab'){const nodes=Array.from(dialog.current?.querySelectorAll<HTMLElement>("button:not([disabled]),input:not([disabled]):not([hidden]),select:not([disabled]),textarea:not([disabled])")||[]).filter(node=>node.getClientRects().length>0&&!node.closest("[inert]")); const first=nodes[0],last=nodes.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}}
 }}>
  <header className="aps-import-head"><strong><FileSpreadsheet size={18}/> Import a new Board</strong>
   <nav ref={stepper} className="aps-import-steps" aria-label="Import progress">{["Upload","Header row","Item names","Column types","Review"].map((label,i)=><span key={label} className={step===i+1?"active":step>i+1?"done":""} aria-current={step===i+1?"step":undefined}><b>{i+1}</b>{label}</span>)}</nav>
   <button className="aps-import-close" aria-label="Close import" disabled={busy} onClick={props.onClose}><X size={22}/></button></header>
  <main className="aps-import-body">
  <p className="aps-import-source-info">Workspace: {props.workspaceLabel}{props.folderLabel?" · Folder: "+props.folderLabel:""}</p>
  {error&&<p className="aps-import-error" role="alert">{error}</p>}
  {step===1&&<div className="aps-import-center"><div className="aps-import-drop" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(e.dataTransfer.files.length===1)void read(e.dataTransfer.files[0]);}}>
   <FileUp size={34}/><input data-spreadsheet-file ref={ref} hidden type="file" accept=".csv,.xlsx,.xls" onChange={e=>e.target.files?.[0]&&void read(e.target.files[0])}/>
   <button className="primary" disabled={busy} onClick={()=>ref.current?.click()}>{busy?"Reading file…":"Browse"}</button>
   <h2>or drag and drop your spreadsheet</h2><p>CSV, XLSX and XLS · Up to 8 MB · Up to 8,000 data rows · 30 destination columns</p></div></div>}
  {step===2&&<section className="aps-import-config"><label>Worksheet<select aria-label="Worksheet" value={sheetIndex} disabled={busy||locked} onChange={e=>selectSheet(Number(e.target.value))}>{file.sheets.map((x:any,i:number)=><option value={i} key={i}>{x.name}</option>)}</select></label></section>}
  {step===2&&<div className="mh-mode" aria-label="Import mode">
   <button className="secondary" type="button" aria-pressed={!activeHierarchy} disabled={busy||locked} onClick={()=>{setHierarchyMode(false);setFlatOverride(false);setError("");}}>Flat spreadsheet</button>
   <button className="secondary" type="button" aria-pressed={activeHierarchy} disabled={busy||locked} onClick={()=>{if(!detectedHierarchy){setError(!props.hierarchyActorId?"Hierarchy review is unavailable in this import context.":"This worksheet does not contain the complete Monday export structure. Choose a worksheet or upload an export with the original Board, group, Name/Subitems and Item ID headers.");return;}setHierarchyMode(true);setHierarchyOpened(true);setFlatOverride(false);setError("");}}>Preserve Monday hierarchy</button>
  </div>}
  {step===2&&hierarchyInfo&&!activeHierarchy&&<section className="aps-import-config" aria-label="Hierarchy import guidance">
   {flatBlocked?<p role="alert">{detectedHierarchy?"This worksheet contains subitem rows that cannot be imported as ordinary item names. Choose Preserve Monday hierarchy to retain the original groups and subitems.":"This worksheet appears to contain a Monday hierarchy, but its complete export headers or hierarchy review are unavailable. Choose another worksheet or upload a complete Monday export with the original Board, group, Name/Subitems and Item ID headers."}{hierarchyRows?" Review physical rows "+hierarchyRows+".":""} No rows have been imported.</p>:<><p role="status">Flat mode does not preserve Monday groups or subitems. It uses your selected header and treats each populated row as one item. Use Preserve Monday hierarchy to retain the original structure.</p><label><input type="checkbox" checked={flatOverride} onChange={e=>setFlatOverride(e.target.checked)}/> I have reviewed this worksheet and want to import it as flat items.</label></>}
  </section>}
  {step===2&&detectedHierarchy&&hierarchyOpened&&sourceFile&&<div hidden={!activeHierarchy} inert={!activeHierarchy}><MondayHierarchyWizard key={sheetIndex} raw={raw} source={sourceFile!} workspaceId={props.workspaceId} actorId={props.hierarchyActorId!}
   extendedReferences={props.hierarchyExtendedReferences===true} loadPeople={props.loadPeople} commitHierarchy={props.commitHierarchy}
   onBusy={setBusy} onLocked={setLocked} onComplete={props.onComplete}/></div>}
  {step===2&&<section className="aps-import-config" hidden={activeHierarchy} inert={activeHierarchy}>
   <h2>Select the header row</h2><p>Choose the numbered row containing your column names.</p>

   <label>Jump to header row<select value={header} disabled={!choices.length} onChange={e=>{const row=Number(e.target.value);setRowPage(Math.floor(rawEntries.findIndex((entry:any)=>entry.number===row)/20));pickHeader(raw,row);}}>{!choices.length&&<option value={0}>No valid headers</option>}{choices.map(c=><option value={c.row} key={c.row}>Row {c.row}: {c.headers.join(" · ").slice(0,240)}</option>)}</select></label>
   <div className="spreadsheet-table-wrap spreadsheet-grid" tabIndex={0} aria-label="Spreadsheet header preview"><table><thead><tr><th scope="col">Row</th>{Array.from({length:previewColumns},(_,i)=><th scope="col" key={i}>{columnLetter(i)}</th>)}</tr></thead><tbody>{visibleEntries.map((entry:any)=><tr key={entry.number} data-selected={entry.number===header}><th scope="row"><button type="button" className="spreadsheet-grid-pick" aria-label={"Select header row "+entry.number} aria-pressed={entry.number===header} disabled={!validRows.has(entry.number)} onClick={()=>pickHeader(raw,entry.number)}>{entry.number}{entry.number===header&&<Check size={14} aria-hidden="true"/>}</button></th>{Array.from({length:previewColumns},(_,i)=><td key={i}>{previewCell(entry.values[i])}</td>)}</tr>)}</tbody></table></div>
   {rawEntries.length>20&&<div className="spreadsheet-grid-pages"><button className="secondary" disabled={!rowPage} onClick={()=>setRowPage(rowPage-1)}>Previous rows</button><span>{rowPage*20+1}–{Math.min((rowPage+1)*20,rawEntries.length)} of {rawEntries.length}</span><button className="secondary" disabled={(rowPage+1)*20>=rawEntries.length} onClick={()=>setRowPage(rowPage+1)}>Next rows</button></div>}
   {sheet&&<p>{sheet.rows.length} rows below header {sheet.headerRow}. {sheet.omittedAbove.length} populated row(s) above it will not import.</p>}
  </section>}
  {step===3&&sheet&&<section className="aps-import-config">
   <h2>Select the item name column</h2><p>Choose the lettered column that will identify each Board item.</p>
   <div className="spreadsheet-table-wrap spreadsheet-grid" tabIndex={0} aria-label="Item name column preview"><table><thead><tr><th scope="col">Row</th>{sheet.headers.map((h:string,i:number)=><th scope="col" key={i} data-selected={i===item}><button type="button" className="spreadsheet-grid-pick" aria-label={"Select item column "+columnLetter(i)+": "+h} aria-pressed={i===item} onClick={()=>pickItem(i)}>{columnLetter(i)}{i===item&&<Check size={14} aria-hidden="true"/>}</button></th>)}</tr><tr><th scope="row">{sheet.headerRow}</th>{sheet.headers.map((h:string,i:number)=><th scope="col" key={i} data-selected={i===item}>{h}</th>)}</tr></thead><tbody>{sheet.rows.slice(0,8).map((row:any[],i:number)=><tr key={i}><th scope="row">{sheet.rowNumbers[i]}</th>{row.map((v,j)=><td key={j} data-selected={j===item}>{previewCell(v)}</td>)}</tr>)}</tbody></table></div>
   <p role="status">Item name: <strong>{sheet.headers[item]}</strong></p>
  </section>}
  {step===4&&<section className="aps-import-config">
   <h2>Configure the new Board</h2><label>Board name<input value={name} maxLength={120} onChange={e=>setName(e.target.value)}/></label>
   <label>Description (optional)<textarea value={description} maxLength={1200} onChange={e=>setDescription(e.target.value)}/></label>
   <p>Review the suggested types, change them or exclude unneeded columns. Date and time stores the supplied wall-clock minute (no timezone conversion); seconds, fractions and offset timestamps need Text or source repair. Timeline uses start..end.</p>
   <p>Spreadsheet formulas are not recalculated; available saved results are imported. Choose Text for numbers that cannot be preserved without rounding.</p>
   <div className="spreadsheet-table-wrap spreadsheet-grid" tabIndex={0} aria-label="Column type preview"><table><thead><tr><th scope="col">Row</th>{sheet.headers.map((h:string,i:number)=><th key={i} scope="col" data-selected={i===item}>{columnLetter(i)} · {h}</th>)}</tr><tr><th scope="row">Type</th>{sheet.headers.map((h:string,i:number)=><td key={i} data-selected={i===item}>{i===item?<strong>Item name</strong>:<><select aria-label={"Type for "+h} value={types[i]} onChange={e=>{setTypes(types.map((t,j)=>j===i?e.target.value:t));setFormulaResultsConfirmed(false);setFormulaExpressions(prev=>{const next={...prev};delete next[h];return next;});setDocChoices(prev=>{const next={...prev};delete next[h];return next;});setDateModes(prev=>{const next={...prev};delete next[i];return next;});}}>{options.filter(([value])=>(value!=="formula"||props.stagedFormulaReview)&&(value!=="doc"||props.stagedDocReview)).map(([value,label])=><option value={value} key={value}>{label}</option>)}</select>{types[i]==="date"&&<select aria-label={"Date format for "+h} value={dateModes[i]??(sheet.rows.some((r:any[])=>/\d{2}:\d{2}/.test(String(r[i]??"")))?"":"date-only")} onChange={e=>setDateModes(prev=>({...prev,[i]:e.target.value}))}><option value="" disabled>Choose date format</option><option value="date-only">Date only (discard time)</option><option value="date-time">Date and time (minute)</option></select>}{types[i]==="dropdown"&&<label><input type="checkbox" checked={dropdownLimits[i]===true} onChange={e=>setDropdownLimits(prev=>({...prev,[i]:e.target.checked}))}/> Single selection</label>}{types[i]==="people"&&<select aria-label={"People limit for "+h} value={peopleLimits[i]??""} onChange={e=>setPeopleLimits(prev=>({...prev,[i]:e.target.value?Number(e.target.value):null}))}><option value="">Default limit</option>{Array.from({length:50},(_,n)=><option key={n} value={n+1}>{n+1} people</option>)}</select>}</>}</td>)}</tr></thead><tbody>{sheet.rows.slice(0,8).map((row:any[],i:number)=><tr key={i}><th scope="row">{sheet.rowNumbers[i]}</th>{row.map((v,j)=><td key={j} data-selected={j===item} data-excluded={types[j]==="skip"}>{previewCell(v)}</td>)}</tr>)}</tbody></table></div>
   {props.stagedFormulaReview&&types.includes("formula")&&<section aria-label="Native Formula configuration"><h3>Native Formula configuration</h3><p>Enter native expressions using column names in braces. Saved spreadsheet results are not written to calculated columns.</p>{sheet.headers.map((h:string,i:number)=>types[i]==="formula"?<label key={i}>{h}<input aria-label={"Formula for "+h} value={formulaExpressions[h]??""} maxLength={4000} onChange={e=>{setFormulaResultsConfirmed(false);setFormulaExpressions(prev=>({...prev,[h]:e.target.value}));}}/></label>:null)}<label><input type="checkbox" checked={formulaResultsConfirmed} onChange={e=>setFormulaResultsConfirmed(e.target.checked)}/> Use these native expressions instead of saved spreadsheet results</label></section>}
   {props.stagedDocReview&&types.includes("doc")&&<section aria-label="Native Doc configuration" className="aps-import-config"><h3>Native Doc configuration</h3><p>Choose an explicit source format and title per Doc column. Each nonblank cell becomes one native document in its own row. Spreadsheet filenames and links stay literal; images and mention references are not imported.</p>{sheet.headers.map((h:string,i:number)=>types[i]==="doc"?<fieldset key={i}><legend>{h}</legend><label>Doc source<select aria-label={"Doc source for "+h} value={Object.hasOwn(docChoices,h)?docChoices[h].mode:""} onChange={e=>setDocChoices(prev=>({...prev,[h]:{mode:e.target.value,title:Object.hasOwn(prev,h)?prev[h].title:""}}))}><option value="" disabled>Choose source format</option><option value="literal">Plain text</option><option value="native-json">Native document JSON</option><option value="skip">Leave Doc cells empty</option></select></label>{Object.hasOwn(docChoices,h)&&["literal","native-json"].includes(docChoices[h].mode)&&<label>Document title<input aria-label={"Document title for "+h} value={docChoices[h].title} maxLength={480} onChange={e=>setDocChoices(prev=>({...prev,[h]:{...prev[h],title:e.target.value}}))}/></label>}</fieldset>:null)}</section>}
   {hasPeople&&<section aria-label="Review People identities">
    <h3>Review People identities</h3><p>Each cell is one literal person identity. Names or email addresses require approval of their unique exact match. Commas and semicolons are not separators.</p>
    {directoryBusy&&<p role="status">Loading signed workspace People directory…</p>}
    {directoryError&&<p role="alert">{directoryError} <button className="secondary" onClick={()=>void loadDirectory()}>Retry People directory</button></p>}
    {directory&&<><p>{identityReview.length} distinct identities · {invalidIdentities.length} unresolved or ambiguous · {pendingIdentities.length} require approval</p>
     <div className="spreadsheet-table-wrap spreadsheet-grid"><table><thead><tr><th>Source value</th><th>Matched person</th></tr></thead><tbody>{identityReview.slice(peoplePage*20,peoplePage*20+20).map(x=><tr key={x.token}><td>{x.token}</td><td>{x.person?x.person.name+" · "+(x.person.email||x.person.id):x.candidates.length?"Ambiguous — use exact UUID":"Not in workspace — correct source"}</td></tr>)}</tbody></table></div>
     {identityReview.length>20&&<div className="spreadsheet-grid-pages"><button className="secondary" disabled={!peoplePage} onClick={()=>setPeoplePage(peoplePage-1)}>Previous identities</button><span>{peoplePage*20+1}–{Math.min((peoplePage+1)*20,identityReview.length)} of {identityReview.length}</span><button className="secondary" disabled={(peoplePage+1)*20>=identityReview.length} onClick={()=>setPeoplePage(peoplePage+1)}>Next identities</button></div>}
     {pendingIdentities.length>0&&<label><input type="checkbox" checked={approvedPeople===identityKey} disabled={invalidIdentities.length>0} onChange={e=>setApprovedPeople(e.target.checked?identityKey:"")}/> Approve all {pendingIdentities.length} unique People mappings</label>}
    </>}
   </section>}
   {types.includes("dropdown")&&<p>Dropdown cells use their whole literal value as one option. Commas and semicolons are preserved, not split.</p>}
   {sheet.formulaWarnings.length>0&&<label><input type="checkbox" checked={formula} onChange={e=>setFormula(e.target.checked)}/> Import {sheet.formulaWarnings.length} uncached formula cells as blank</label>}
  </section>}
  {step===5&&review&&<section className="aps-import-config">
   <h2>Review before creating the Board</h2><p>Board: <strong>{review.name}</strong></p>
   <p>{review.preview.newItems} items · {review.columns.length} columns · {review.types.filter((t:string)=>t==="skip").length} excluded columns</p>
   <p>Item names from {review.primaryLabel}. No Board is created until you confirm.</p>
   {review.columns.map((c:any)=><p key={c.name}>{c.name} — {c.data_type}{c.data_type==="status"?" ("+c.config.labels.length+" labels)":c.data_type==="date"?(c.config.include_time?" (wall-clock minute)":" (calendar date only)"):c.data_type==="dropdown"?" ("+c.config.options.length+" options)":c.data_type==="people"?" (reviewed identity mapping)": ""}</p>)}
   {review.docReview&&<section aria-label="Reviewed Doc columns"><h3>Reviewed native Docs</h3><p>{review.docReview.cells.length} nonblank documents. No source attachments or saved formulas will be executed.</p><p>Native plain-text preview (up to three documents per column; formatting is retained in the reviewed document).</p>{review.docReview.previews.map((entry:any)=><div key={entry.sourceIndex+":"+entry.row}><strong>{entry.name} · row {entry.row}</strong><pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{entry.text||"Empty document"}</pre>{entry.truncated&&<small>Preview shortened; full document retained.</small>}{entry.lineEndingsNormalized&&<small>Line endings normalized to native paragraphs.</small>}</div>)}{Object.entries(review.docReview.choices as Record<string,{mode:string,title?:string}>).map(([column,choice])=><p key={column}>{column} — {choice.mode==="skip"?"Empty cells":choice.title+" ("+choice.mode+")"}</p>)}{!props.docCreationEnabled&&<p role="status">Doc creation is not yet certified. This review cannot create a Board.</p>}</section>}
    {review.formulaReview&&<section aria-label="Reviewed Formula columns">{Object.entries(review.formulaReview.expressions).map(([column,expression])=><p key={column}>{column} — Formula: {String(expression)}</p>)}{!props.formulaCreationEnabled&&<p role="status">Formula creation is not yet certified. This review cannot create a Board.</p>}</section>}
   {progress&&<div role="status"><progress max={progress.rows} value={progress.completed}/>{progress.completed} / {progress.rows} rows verified{progress.docs!==undefined&&<p>{progress.docsCompleted} / {progress.docs} Docs verified</p>}</div>}
   {locked&&!busy&&<p role="status">Resume uses the same reviewed creation request. Existing verified rows are checked before remaining ones are imported.</p>}
  </section>}
  </main>
  <footer className="aps-import-footer">
   <button type="button" className="secondary" disabled={busy} onClick={props.onClose}>{locked?"Close":"Cancel"}</button>
   {step===2&&activeHierarchy&&!locked&&<button className="secondary" disabled={busy} onClick={()=>{setStep(1);setError("");}}>Choose another file</button>}
   {step>1&&!locked&&!activeHierarchy&&<button className="secondary" disabled={busy} onClick={()=>{setStep(step-1);setError("");}}><ChevronLeft size={16}/> Back</button>}
   {step>1&&step<5&&!activeHierarchy&&<button className="primary" disabled={busy||!flatAllowed||(step===2&&!sheet)} onClick={next}>Next <ChevronRight size={16}/></button>}
   {step===5&&<button className="primary" disabled={busy||!!review?.formulaReview&&!props.formulaCreationEnabled||!!review?.docReview&&!props.docCreationEnabled} onClick={()=>void commit()}>{busy?"Importing…":locked?"Resume import":"Create Board"}</button>}
  </footer>
 </div>;
}
