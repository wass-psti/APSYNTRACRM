import React,{useMemo,useState,useRef,useEffect} from "react";
import {ChevronLeft,ChevronRight,FileUp,FileSpreadsheet,X} from "lucide-react";

type Props={
 workspaceLabel:string;folderLabel?:string;workspaceId:string;
 parse:(file:File)=>Promise<any>;headers:(sheet:any)=>{row:number;headers:string[]}[];
 selectHeader:(sheet:any,row:number)=>any;suggest:(sheet:any,index:number)=>string[];
 review:(data:any)=>any;commit:(review:any,progress:(p:any)=>void)=>Promise<any>;
 onClose:()=>void;onComplete:(result:any)=>Promise<void>;
};
const options=[["text","Text"],["number","Number"],["status","Status"],["email","Email"],["date","Date"],["skip","Don't import"]];
export function SpreadsheetBoardWizard(props:Props){
 const [file,setFile]=useState<any>(null),[sheetIndex,setSheetIndex]=useState(0);
 const [header,setHeader]=useState(0),[item,setItem]=useState(0),[types,setTypes]=useState<string[]>([]);
 const [name,setName]=useState(""),[description,setDescription]=useState("");
 const [step,setStep]=useState(1),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const [formula,setFormula]=useState(false),[locked,setLocked]=useState(false),[progress,setProgress]=useState<any>(null);
 const [review,setReview]=useState<any>(null);
 const ref=useRef<HTMLInputElement>(null),dialog=useRef<HTMLDivElement>(null);
 const focusBefore=useRef<Element|null>(document.activeElement);
 useEffect(()=>{dialog.current?.focus();return()=>{(focusBefore.current as HTMLElement)?.focus?.();};},[]);
 const raw=file?.sheets[sheetIndex];
 const choices=useMemo(()=>raw?props.headers(raw):[],[raw]);
 const sheet=useMemo(()=>{if(!raw||!header)return null;try{return props.selectHeader(raw,header);}catch{return null;}},[raw,header]);
 const pickHeader=(source:any,row:number)=>{
  setHeader(row);setItem(0);setTypes([]);setFormula(false);setError("");
  if(!row){setError("No valid header rows in this worksheet. Choose another worksheet.");return;}
  try{
   const selected=props.selectHeader(source,row);
   const next=selected.headers.findIndex((x:string)=>/^(item|name|title|item name|record)$/i.test(x));
   const primary=next<0?0:next;
   setItem(primary);setTypes(props.suggest(selected,primary));
  }catch(e:any){setError(e.message||"Select a valid header row.");}
 };
 const selectSheet=(index:number)=>{
  const source=file.sheets[index];setSheetIndex(index);
  pickHeader(source,props.headers(source)[0]?.row||0);
 };
 const read=async(next:File)=>{
  if(busy||locked)return;
  setBusy(true);setError("");
  try{const parsed=await props.parse(next);const raw=parsed.sheets[0];const rows=props.headers(raw);
   setFile(parsed);setSheetIndex(0);
   pickHeader(raw,rows[0]?.row||0);
   setName(next.name.replace(/\.[^.]+$/,"").slice(0,120));
   setStep(2);
  }catch(e:any){setError(e.message||"File could not be read.");}
  finally{setBusy(false);}
 };
 const next=()=>{
  try{
   if(step===2){if(!sheet)throw Error("Select a valid header row.");setStep(3);return;}
   if(step===3){const verified=props.review({sheet,types,name,description,workspaceId:props.workspaceId,formulaConfirmed:formula});setReview(verified);setStep(4);setError("");}
  }catch(e:any){setError(e.message);}
 };
 const commit=async()=>{
  setBusy(true);setLocked(true);setError("");
  try{const result=await props.commit(review,setProgress);await props.onComplete(result);}
  catch(e:any){
   if(e.canEditReview){setLocked(false);setProgress(null);setStep(3);setError((e.message||"Board creation was rejected.")+" Review your configuration and try again.");}
   else setError((e.message||"Import could not be verified.")+" Reselect the same file and mapping to resume without duplicate records.");
  }
  finally{setBusy(false);}
 };
 return <div className="aps-import-dialog spreadsheet-board-dialog" ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Create board from spreadsheet" onKeyDown={e=>{
  if(e.key==='Escape'&&!busy){e.preventDefault();props.onClose();}
  if(e.key==='Tab'){const nodes=Array.from(dialog.current?.querySelectorAll<HTMLElement>("button:not([disabled]),input:not([disabled]):not([hidden]),select:not([disabled]),textarea:not([disabled])")||[]); const first=nodes[0],last=nodes.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}}
 }}>
  <header className="aps-import-head"><strong><FileSpreadsheet size={18}/> Import a new Board</strong>
   <nav className="aps-import-steps" aria-label="Import progress">{["Upload","Header & item","Column types","Review"].map((label,i)=><span key={label} className={step===i+1?"active":step>i+1?"done":""} aria-current={step===i+1?"step":undefined}><b>{i+1}</b>{label}</span>)}</nav>
   <button className="aps-import-close" aria-label="Close import" disabled={busy} onClick={props.onClose}><X size={22}/></button></header>
  <main className="aps-import-body">
  <p className="aps-import-source-info">Workspace: {props.workspaceLabel}{props.folderLabel?" · Folder: "+props.folderLabel:""}</p>
  {error&&<p className="aps-import-error" role="alert">{error}</p>}
  {step===1&&<div className="aps-import-center"><div className="aps-import-drop" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(e.dataTransfer.files.length===1)void read(e.dataTransfer.files[0]);}}>
   <FileUp size={34}/><input data-spreadsheet-file ref={ref} hidden type="file" accept=".csv,.xlsx" onChange={e=>e.target.files?.[0]&&void read(e.target.files[0])}/>
   <button className="primary" disabled={busy} onClick={()=>ref.current?.click()}>{busy?"Reading file…":"Browse"}</button>
   <h2>or drag and drop your spreadsheet</h2><p>CSV and XLSX · Up to 8 MB · Up to 8,000 data rows · 30 destination columns</p></div></div>}
  {step===2&&<section className="aps-import-config">
   <h2>Select the header row and item names</h2>
   <label>Worksheet<select value={sheetIndex} onChange={e=>selectSheet(Number(e.target.value))}>{file.sheets.map((x:any,i:number)=><option value={i} key={i}>{x.name}</option>)}</select></label>
   <label>Header row<select value={header} disabled={!choices.length} onChange={e=>pickHeader(raw,Number(e.target.value))}>{!choices.length&&<option value={0}>No valid headers</option>}{choices.map(c=><option value={c.row} key={c.row}>Row {c.row}: {c.headers.join(" · ").slice(0,240)}</option>)}</select></label>
   <label>Item name column<select value={item} disabled={!sheet} onChange={e=>{const i=Number(e.target.value);setItem(i);setTypes(props.suggest(sheet,i));}}>{sheet?.headers.map((h:string,i:number)=><option value={i} key={h}>{h}</option>)}</select></label>
   {sheet&&<p>{sheet.rows.length} rows below header {sheet.headerRow}. {sheet.omittedAbove.length} populated row(s) above it will not import.</p>}
   {sheet&&<div className="spreadsheet-table-wrap"><table><thead><tr>{sheet.headers.map((h:string,i:number)=><th key={h}>{h}{i===item?" (Item)":""}</th>)}</tr></thead><tbody>{sheet.rows.slice(0,5).map((row:any[],i:number)=><tr key={i}>{row.map((v,j)=><td key={j}>{String(v??"").slice(0,150)}</td>)}</tr>)}</tbody></table></div>}
  </section>}
  {step===3&&<section className="aps-import-config">
   <h2>Configure the new Board</h2><label>Board name<input value={name} maxLength={120} onChange={e=>setName(e.target.value)}/></label>
   <label>Description (optional)<textarea value={description} maxLength={1200} onChange={e=>setDescription(e.target.value)}/></label>
   {sheet.headers.map((h:string,i:number)=><div className="aps-import-map-grid aps-import-map-row" key={h}><b>{h}</b>{i===item?<span>Item name</span>:<select aria-label={"Type for "+h} value={types[i]} onChange={e=>setTypes(types.map((t,j)=>j===i?e.target.value:t))}>{options.map(([value,label])=><option value={value} key={value}>{label}</option>)}</select>}</div>)}
   {sheet.formulaWarnings.length>0&&<label><input type="checkbox" checked={formula} onChange={e=>setFormula(e.target.checked)}/> Import {sheet.formulaWarnings.length} uncached formula cells as blank</label>}
  </section>}
  {step===4&&review&&<section className="aps-import-config">
   <h2>Review before creating the Board</h2><p>Board: <strong>{review.name}</strong></p>
   <p>{review.preview.newItems} items · {review.columns.length} columns · {review.types.filter((t:string)=>t==="skip").length} excluded columns</p>
   <p>Item names from {review.primaryLabel}. No Board is created until you confirm.</p>
   {review.columns.map((c:any)=><p key={c.name}>{c.name} — {c.data_type}{c.data_type==="status"?" ("+c.config.labels.length+" labels)":""}</p>)}
   {progress&&<div role="status"><progress max={progress.rows} value={progress.completed}/>{progress.completed} / {progress.rows} verified</div>}
   {locked&&!busy&&<p role="status">Resume uses the same reviewed creation request. Existing verified rows are checked before remaining ones are imported.</p>}
  </section>}
  </main>
  <footer className="aps-import-footer">
   <button type="button" className="secondary" disabled={busy} onClick={props.onClose}>{locked?"Close":"Cancel"}</button>
   {step>1&&!locked&&<button className="secondary" disabled={busy} onClick={()=>{setStep(step-1);setError("");}}><ChevronLeft size={16}/> Back</button>}
   {step>1&&step<4&&<button className="primary" disabled={busy||(step===2&&!sheet)} onClick={next}>Next <ChevronRight size={16}/></button>}
   {step===4&&<button className="primary" disabled={busy} onClick={()=>void commit()}>{busy?"Importing…":locked?"Resume import":"Create Board"}</button>}
  </footer>
 </div>;
}
