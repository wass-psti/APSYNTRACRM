import React from "react";
import { Check, ChevronRight, FileUp, X } from "lucide-react";

export interface ImportChromeProps {
  step: number;
  busy: boolean;
}
export function BoardImportChrome({step,busy}:ImportChromeProps){
  const steps=["Upload","Map columns","Handle matches"];
  return <div className="aps-import-dialog" role="dialog" aria-modal="true" aria-label="Import board data" data-import-react="">
    <header className="aps-import-head">
      <strong>Import file</strong>
      <nav className="aps-import-steps" aria-label="Import progress">
        {steps.map((label,index)=>{
          const number=index+1;
          return <React.Fragment key={label}>
            {index>0&&<ChevronRight aria-hidden="true" size={15} className="aps-import-step-arrow"/>}
            <span className={step===number?"active":step>number?"done":""} aria-current={step===number?"step":undefined}>
              <b aria-hidden="true">{step>number?<Check size={15}/>:number}</b>
              {label}
            </span>
          </React.Fragment>;
        })}
      </nav>
      <button className="aps-import-close" type="button" data-imp="close" aria-label="Close import" disabled={busy}><X size={22} aria-hidden="true"/></button>
    </header>
    <main className="aps-import-body" tabIndex={-1}/>
    <footer className="aps-import-footer"/>
  </div>;
}
export interface ImportUploadProps {busy:boolean; batchSize:number; recovery?:{completed:number;rows:number}|null}
export function BoardImportUpload({busy,batchSize,recovery}:ImportUploadProps){
  return <div className="aps-import-center"><div className="aps-import-drop" data-imp-drop="">
    <FileUp size={34} aria-hidden="true" className="aps-import-upload-icon"/>
    <input type="file" id="aps-import-file-input" accept=".csv,.xlsx,.xls" hidden disabled={busy}/>
    <button type="button" className="primary" data-imp="browse" disabled={busy}>{busy?"Reading file…":"Browse"}</button>
    <h2>or drag and drop your file</h2>
    <p>CSV, XLSX and XLS · Maximum 8 MB · 20,000 source rows</p>
    <p>Verified batches of up to {batchSize} rows</p>
    {recovery&&<><p>Previous import: {recovery.completed} of {recovery.rows} rows verified. Select the same workbook to continue.</p>
      <button type="button" className="secondary" data-imp="clear-recovery" disabled={busy}>Discard recovery marker</button></>}
  </div></div>;
}
export interface MappingCounts {mapped:number;create:number;excluded:number;pending:number}
export function BoardImportMappingCounts({mapped,create,excluded,pending}:MappingCounts){
  return <div className="aps-import-mapping-counts" role="status" aria-live="polite">
    <span>Mapped: <b>{mapped}</b></span><span>New columns: <b>{create}</b></span>
    <span>Excluded: <b>{excluded}</b></span>{pending>0&&<span>Needs review: <b>{pending}</b></span>}
  </div>;
}
