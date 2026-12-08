import { createElement as h,useEffect,useRef,useState } from "react";
import { PROJECT_LEADS_APPLICATION } from "./registration.js";
export const roleLabels=Object.freeze({admin:"Admin",sales_estimator:"Sales Estimator",engineer:"Engineer",viewer:"Viewer"});

export function ProjectLeadsRoleEditor({repository,actorUserId}){
 const [rows,setRows]=useState([]);
 const [target,setTarget]=useState("");
 const [role,setRole]=useState("");
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const active=useRef(false);
 const request=useRef(0);
 async function refresh(){
  const current=++request.current;
  setLoading(true);setError("");setNotice("");setTarget("");setRole("");
  try{
   const result=await repository.roleSnapshot();
   if(active.current&&current===request.current)setRows(result);
  }catch{
   if(active.current&&current===request.current){setRows([]);setError("Role assignments could not be loaded. Retry to refresh.");}
  }finally{if(active.current&&current===request.current)setLoading(false);}
 }
 useEffect(()=>{
  active.current=true;void refresh();
  return ()=>{active.current=false;request.current++;};
 },[repository]);
 const selected=rows.find(row=>row.userId===target&&row.userId!==actorUserId);
 async function save(event){
  event.preventDefault();
  if(!selected||busy||loading||!PROJECT_LEADS_APPLICATION.roles.includes(role)||role===selected.role)return;
  const current=++request.current;
  setBusy(true);setError("");setNotice("");
  try{
   const receipt=await repository.setRole(selected,role);
   if(!active.current||current!==request.current)return;
   const refreshed=await repository.roleSnapshot();
   if(!active.current||current!==request.current)return;
   const persisted=refreshed.find(row=>row.userId===selected.userId);
   if(!persisted||persisted.projectUserId!==selected.projectUserId||persisted.role!==receipt.role||
      persisted.enabled!==selected.enabled||persisted.revision!==receipt.revision)
    throw Error("Role readback mismatch");
   setRows(refreshed);setNotice("Role saved and verified. Application access unchanged.");
  }catch{
   if(active.current&&current===request.current){
    setRows([]);setTarget("");setRole("");setError("Role change could not be verified. Refresh assignments before retrying.");
   }
  }finally{if(active.current&&current===request.current)setBusy(false);}
 }
 return h("section",{"aria-label":"Role Configuration",className:"pl-role-editor"},
  h("h3",null,"Role Configuration"),
  h("p",null,"Manage Project Leads roles only. Grant or revoke access in Native Application Access."),
  h("button",{type:"button",disabled:busy||loading,onClick:()=>void refresh()},"Refresh assignments"),
  error?h("p",{role:"alert"},error):null,
  notice?h("p",{role:"status"},notice):null,
  loading?h("p",{role:"status"},"Loading assignments…"):h("form",{className:"pl-controls",onSubmit:save},
   h("label",null,"Workspace member",h("select",{"aria-label":"Workspace member",value:target,disabled:busy,onChange:e=>{const value=e.target.value;setTarget(value);setRole(rows.find(row=>row.userId===value)?.role||"");}},
    h("option",{value:""},"Choose member"),...rows.filter(row=>row.userId!==actorUserId).map(row=>h("option",{key:row.userId,value:row.userId},row.name||row.userId)))),
   h("label",null,"Application role",h("select",{"aria-label":"Application role",value:role,disabled:busy||!selected,onChange:e=>setRole(e.target.value)},
    h("option",{value:""},"Choose role"),...PROJECT_LEADS_APPLICATION.roles.map(value=>h("option",{key:value,value},roleLabels[value])))),
   h("button",{type:"submit",disabled:busy||!selected||!role||role===selected.role},busy?"Saving…":"Save application role")),
  h("div",{className:"pl-table-scroll",tabIndex:0,role:"region","aria-label":"Application member assignments"},
   h("table",{className:"board-table"},h("thead",null,h("tr",null,...["Member","Role","Access"].map(title=>h("th",{key:title,scope:"col"},title)))),
    h("tbody",null,...rows.map(row=>h("tr",{key:row.userId},h("td",null,row.name||row.userId),h("td",null,roleLabels[row.role]),h("td",null,row.enabled?"Granted":"Revoked")))))));
}
