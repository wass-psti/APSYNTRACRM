import { createElement as h,useEffect,useState } from "react";
import { createProjectLeadsRepository } from "./native-repository.js";

export function ProjectLeadsRegistry({auth,api,workspaceId,onReady}){
 const [state,setState]=useState({loading:true,items:[],error:"",cursor:null});
 const [directory,setDirectory]=useState("registry");
 const [query,setQuery]=useState("");
 const [search,setSearch]=useState("");
 const [cursor,setCursor]=useState(null);
 useEffect(()=>{
  let active=true,repository;
  setState({loading:true,items:[],error:"",cursor:null});
  async function load(){
   try{
    repository=createProjectLeadsRepository({auth,api,workspaceId});
    const result=await repository[directory]({query:search,cursor});
    if(active)setState({loading:false,items:result.items,cursor:result.nextCursor,actor:result.actor,error:""});
   }catch{if(active)setState({loading:false,items:[],cursor:null,error:"Project Leads data unavailable. Reopen the application or retry."});}
   finally{if(active)onReady?.();}
  }
  void load();
  return ()=>{active=false;repository?.close();};
 },[auth,api,workspaceId,directory,search,cursor,onReady]);
 function select(value){setDirectory(value);setCursor(null);}
 return h("section",{"aria-label":"Project Leads registry",className:"project-leads-registry"},
 h("h2",null,"Project Leads Pre-Design Engineering"),
 h("p",null,state.actor?"Signed in · "+state.actor.role:"Native read-only qualification"),
 h("nav",{"aria-label":"Registry views"},h("button",{type:"button","aria-pressed":directory==="registry",onClick:()=>select("registry")},"Leads"),h("button",{type:"button","aria-pressed":directory==="clients",onClick:()=>select("clients")},"Clients")),
 h("form",{onSubmit:e=>{e.preventDefault();setCursor(null);setSearch(query.trim());}},h("label",null,"Search",h("input",{value:query,maxLength:120,onChange:e=>setQuery(e.target.value)})),h("button",{type:"submit"},"Search")),
 state.error?h("p",{role:"alert"},state.error):state.loading?h("p",{role:"status"},"Loading…"):h("div",{style:{overflowX:"auto"}},h("table",null,h("thead",null,h("tr",null,h("th",null,directory==="registry"?"Lead":"Client"),h("th",null,directory==="registry"?"Stage":"Industry"))),h("tbody",null,...state.items.map(row=>h("tr",{key:row.id},h("td",null,row.name),h("td",null,row.stage?.label??row.industry??"—"))))),state.items.length===0?h("p",null,"No records found."):null),
 h("button",{type:"button",disabled:state.loading||!cursor,onClick:()=>setCursor(null)},"First page"),
 h("button",{type:"button",disabled:state.loading||!state.cursor,onClick:()=>setCursor(state.cursor)},"Next page"));
}
