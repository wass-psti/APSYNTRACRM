import {createElement as h,useEffect,useRef,useState} from "react";
const blank={deadline:"",status:"PREPARING",bidBondStatus:"",notes:"",submittedAt:""};
const statuses=["PREPARING","SUBMITTED","WON","LOST"];
const pht=value=>value?new Date(Date.parse(value)+8*3600000).toISOString().slice(0,16):"";
const utc=value=>value?new Date(value+"+08:00").toISOString():null;
const button=(label,action,disabled=false)=>h("button",{type:"button",onClick:action,disabled},label);
export function TenderWorkspace({repository,leadId,actor,onBusy=()=>{},documentsOnly=false}){
 const [rows,setRows]=useState([]),[form,setForm]=useState(blank),[editing,setEditing]=useState(null),[selected,setSelected]=useState(null),[file,setFile]=useState(null),[links,setLinks]=useState({}),[error,setError]=useState(""),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false);
 const alive=useRef(true),locked=useRef(false),fileInput=useRef(null);
 const writable=actor.commercial===true,tender=rows.find(row=>row.id===selected);
 const documents=repository.tenderDocuments??repository.documents;
 async function load(){const value=await repository.tenders(leadId);if(alive.current){setRows(value);if(documentsOnly)setSelected(previous=>value.some(row=>row.id===previous)?previous:value[0]?.id??null);}}
 async function run(action){if(locked.current)return;locked.current=true;setBusy(true);onBusy(true);setError("");setNotice("");try{await action();}catch(e){if(alive.current)setError(e.message||"Tender operation failed.");}finally{locked.current=false;if(alive.current){setBusy(false);onBusy(false);}}}
 useEffect(()=>{alive.current=true;void run(load);return()=>{alive.current=false;};},[repository,leadId]);
 function change(key,value){setForm(old=>({...old,[key]:value}));}
 function reset(){setEditing(null);setForm(blank);}
 function choose(row){setEditing(row);setForm({deadline:pht(row.deadline),status:row.status,bidBondStatus:row.bidBondStatus??"",notes:row.notes??"",submittedAt:pht(row.submittedAt)});}
 function select(row){setSelected(row.id);setFile(null);if(fileInput.current)fileInput.current.value="";}
 function save(e){e.preventDefault();void run(async()=>{const saved=await repository.writeTender(leadId,editing?.id??null,editing?.version??null,{...form,deadline:utc(form.deadline),submittedAt:utc(form.submittedAt)});await load();setSelected(saved.id);reset();setNotice("Tender saved.");});}
 function upload(e){e.preventDefault();if(!tender||!file)return;void run(async()=>{await documents.uploadTender(tender.id,tender.version,file);await load();setFile(null);if(fileInput.current)fileInput.current.value="";setNotice(repository.tenderDocuments?"Tender document uploaded and verified.":"Tender document uploaded and scanned.");});}
 function download(doc){void run(async()=>{const link=await documents.downloadTender(tender.id,doc.id);setLinks(old=>({...old,[doc.id]:link.url}));});}
 const input=(label,key,props={})=>h("label",{className:"pl-detail-field"},h("span",null,label),h("input",{...props,value:form[key],onChange:e=>change(key,e.target.value)}));
 return h("section",{className:"pl-detail-panel pl-collaboration","aria-label":documentsOnly?"Tender documents":"Tender workspace"},
 h("h3",null,documentsOnly?"Tender document versions":"Pre-bid and tender tracker"),button("Refresh tenders",()=>void run(load),busy),error?h("p",{role:"alert",className:"pl-detail-error"},error):null,notice?h("p",{role:"status"},notice):null,
 writable&&!documentsOnly?h("form",{className:"pl-collaboration-card","aria-label":"Tender editor",onSubmit:save},h("fieldset",{disabled:busy,className:"pl-collaboration-fields"},
 input("Submission deadline (PHT)","deadline",{type:"datetime-local"}),
 h("label",{className:"pl-detail-field"},h("span",null,"Tender status"),h("select",{value:form.status,onChange:e=>change("status",e.target.value)},...statuses.map(s=>h("option",{key:s},s)))),
 input("Bid bond status","bidBondStatus",{maxLength:40}),input("Actual submission time (PHT)","submittedAt",{type:"datetime-local",required:form.status!=="PREPARING"}),
 h("label",{className:"pl-detail-field"},h("span",null,"Tender notes"),h("textarea",{value:form.notes,maxLength:10000,onChange:e=>change("notes",e.target.value)}))),
 h("div",{className:"pl-collaboration-actions"},h("button",{type:"submit",disabled:busy},"Save tender"),editing?button("Cancel edit",reset,busy):null)):null,
 documentsOnly&&!busy&&!error&&rows.length===0?h("p",null,"No tenders recorded. Create a tender in the Tenders tab before uploading bid documents."):null,
 h("div",{className:"pl-collaboration-list"},...rows.map(row=>h("article",{key:row.id,className:"pl-collaboration-card"},h("strong",null,row.status+(row.overdue?" · Overdue":"")),h("p",null,"Deadline (PHT): "+(pht(row.deadline).replace("T"," ")||"—")),h("p",null,"Bid bond: "+(row.bidBondStatus||"—")),h("p",null,"Submitted (PHT): "+(pht(row.submittedAt).replace("T"," ")||"—")),h("p",null,row.notes??""),h("div",{className:"pl-collaboration-actions"},writable&&!documentsOnly?button("Edit tender",()=>choose(row),busy):null,button(documentsOnly?"View "+row.documents.length+" document version(s)":"Manage bid documents",()=>select(row),busy))))),
 tender?h("div",{className:"pl-collaboration-card",role:"region","aria-label":"Bid documents"},h("h4",null,"Bid documents"),
 !documents?h("p",null,"Private document service is not configured."):null,
 writable&&documents?h("form",{"aria-label":"Upload bid document",onSubmit:upload},h("label",{className:"pl-detail-field"},h("span",null,"Choose bid document"),h("input",{ref:fileInput,type:"file",accept:".pdf,.docx,.xlsx",disabled:busy,onChange:e=>setFile(e.target.files?.[0]??null)})),h("button",{type:"submit",disabled:busy||!file},"Upload bid document")):null,
 ...tender.documents.map(doc=>h("div",{key:doc.id,className:"pl-collaboration-card"},h("p",null,doc.filename+" · v"+doc.fileVersion+(doc.current?" · Current":"")+" · "+doc.sizeBytes+" bytes"),documents?button("Get "+doc.filename+" v"+doc.fileVersion,()=>download(doc),busy):null,links[doc.id]?h("a",{href:links[doc.id],download:doc.filename,rel:"noreferrer",referrerPolicy:"no-referrer"},"Download "+doc.filename+" v"+doc.fileVersion):null))):null);
}
