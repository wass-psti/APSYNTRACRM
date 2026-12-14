import {createElement as h,useEffect,useState} from "react";
import {LeadDetailIcon} from "./LeadDrawerChrome.js";

export const leadRoles=["lead engineer","engineer","estimator","sales","support","project manager","contributor"];
export const textFields=[
 ["name","Lead name","text",240],["description","Description","textarea"],["designObjectives","Design objectives","textarea"],
 ["dueDate","Due date","date"],["timelineStart","Timeline start","date"],["timelineEnd","Timeline end","date"],
 ["scopeIn","Scope in","textarea"],["scopeOut","Scope out","textarea"],["standards","Applicable standards","textarea"]
];
export function initialLeadFields(lead){
 const fields=Object.fromEntries(textFields.map(([key])=>[key,lead?.[key]??""]));
 return {...fields,clientId:lead?.client?.id??"",contactId:lead?.contact?.id??"",siteId:lead?.site?.id??"",typeKey:lead?.type?.key??"",sourceKey:lead?.source?.key??"",priority:lead?.priority??"normal"};
}
export function cleanLeadFields(fields){return Object.fromEntries(Object.entries(fields).map(([key,value])=>[key,value===""?null:value]));}
export function TextField({label,value,onChange,required=false,disabled=false,type="text",maxLength,onKeyDown}){
 const props={"aria-label":label,value:value??"",required,disabled,maxLength,onKeyDown,
  ...(type==="search"?{"data-aps-search-native":"",autoComplete:"off"}:{}),onChange:event=>onChange(event.target.value)};
 return h("label",{className:"pl-detail-field"},label,type==="textarea"?h("textarea",{...props,rows:3}):h("input",{...props,type}));
}
export function SelectField({label,value,onChange,options,required=false,disabled=false,placeholder="Select…"}){
 return h("label",{className:"pl-detail-field"},label,h("select",{"aria-label":label,value:value??"",required,disabled,onChange:event=>onChange(event.target.value)},
  h("option",{value:""},placeholder),...options.map(item=>h("option",{key:item.value,value:item.value},item.label))));
}
export function definitions(items,valueKey="key"){return items.map(item=>({value:item[valueKey],label:item.label??item.name}));}

function DirectoryPicker({repository,kind,clientId,value,selectedName,onChange,required,disabled}){
 const [draft,setDraft]=useState(""),[query,setQuery]=useState(""),[cursor,setCursor]=useState(null);
 const [state,setState]=useState({items:[],nextCursor:null,loading:true,error:""});
 const label=kind==="clients"?"Client":kind==="contacts"?"Client contact":"Client site";
 useEffect(()=>{
  let current=true;
  setState({items:[],nextCursor:null,loading:true,error:""});
  async function load(){
   try{
    const result=kind==="clients"?await repository.clients({query,cursor}):await repository.clientRecords(clientId,kind,{cursor});
    if(current)setState({items:result.items,nextCursor:result.nextCursor,loading:false,error:""});
   }catch(error){if(current)setState({items:[],nextCursor:null,loading:false,error:error.message});}
  }
  void load();return ()=>{current=false;};
 },[repository,kind,clientId,query,cursor]);
 function findClients(){setCursor(null);setQuery(draft.trim());}
 const options=definitions(state.items,"id");
 if(value&&!options.some(item=>item.value===value))options.unshift({value,label:selectedName||"Current selection"});
 return h("div",{className:"pl-detail-picker"},
  kind==="clients"?h("div",{className:"pl-directory-search"},
   h(TextField,{label:"Client search",type:"search",value:draft,onChange:setDraft,disabled,maxLength:120,
    onKeyDown:event=>{if(event.key==="Enter"&&!event.nativeEvent.isComposing){event.preventDefault();findClients();}}}),
   h("button",{type:"button",disabled,onClick:findClients},h(LeadDetailIcon,{name:"search"}),"Find clients")):null,
  h(SelectField,{label,value,options,required,disabled:disabled||state.loading,onChange:id=>onChange(id,state.items.find(item=>item.id===id)?.name??selectedName)}),
  state.loading?h("small",{role:"status"},"Loading "+kind+"…"):null,
  state.error?h("p",{role:"alert"},state.error):null,
  cursor||state.nextCursor?h("div",{className:"pl-controls"},
   cursor?h("button",{type:"button",disabled:disabled||state.loading,onClick:()=>setCursor(null)},"First "+kind+" page"):null,
   state.nextCursor?h("button",{type:"button",disabled:disabled||state.loading,onClick:()=>setCursor(state.nextCursor)},"Next "+kind+" page"):null):null);
}

export function LeadFields({repository,config,fields,change,lead,disabled}){
 const [names,setNames]=useState({client:lead?.client?.name,contact:lead?.contact?.name,site:lead?.site?.name});
 const requiredFields=config.types.find(item=>item.key===fields.typeKey)?.requiredFields??[];
 const required=key=>["name","clientId","typeKey","sourceKey"].includes(key)||requiredFields.includes(key);
 const textInput=([key,label,type,maxLength])=>h(TextField,{key,label,type,maxLength,value:fields[key],required:required(key),disabled,onChange:value=>change(key,value)});
 const field=key=>textInput(textFields.find(item=>item[0]===key));
 const group=(label,...children)=>h("fieldset",{className:"pl-lead-form-group"},h("legend",null,label),
  h("div",{className:"pl-lead-form-layout"},...children));
 return h("div",{className:"pl-lead-overview-fields"},
  group("Lead identity",
   h("div",{className:"pl-lead-form-wide"},field("name")),
   h(SelectField,{label:"Lead type",value:fields.typeKey,onChange:value=>change("typeKey",value),options:definitions(config.types),required:true,disabled}),
   h(SelectField,{label:"Lead source",value:fields.sourceKey,onChange:value=>change("sourceKey",value),options:definitions(config.sources),required:true,disabled})),
  group("Client and site",
   h("div",{className:"pl-lead-form-wide"},
    h(DirectoryPicker,{repository,kind:"clients",value:fields.clientId,selectedName:names.client,required:true,disabled,
     onChange:(id,name)=>{setNames({client:name,contact:"",site:""});change("clientId",id);}})),
   fields.clientId?h(DirectoryPicker,{key:fields.clientId+"-contacts",repository,kind:"contacts",clientId:fields.clientId,value:fields.contactId,selectedName:names.contact,required:required("contactId"),disabled,onChange:(id,name)=>{setNames(previous=>({...previous,contact:name}));change("contactId",id);}}):null,
   fields.clientId?h(DirectoryPicker,{key:fields.clientId+"-sites",repository,kind:"sites",clientId:fields.clientId,value:fields.siteId,selectedName:names.site,required:required("siteId"),disabled,onChange:(id,name)=>{setNames(previous=>({...previous,site:name}));change("siteId",id);}}):null),
  group("Scope and design",
   field("description"),field("designObjectives"),field("scopeIn"),field("scopeOut"),
   h("div",{className:"pl-lead-form-wide"},field("standards"))),
  group("Schedule and priority",
   field("dueDate"),
   h(SelectField,{label:"Priority",value:fields.priority,onChange:value=>change("priority",value),options:["low","normal","high","urgent"].map(value=>({value,label:value[0].toUpperCase()+value.slice(1)})),required:true,disabled}),
   field("timelineStart"),field("timelineEnd")));
}

export function AssigneeFields({config,assignees,onChange,disabled}){
 const [query,setQuery]=useState("");
 const users=new Map(config.assignees.map(user=>[user.id,user]));
 for(const item of assignees)if(!users.has(item.userId))users.set(item.userId,{id:item.userId,name:item.name??"Current assignee"});
 const term=query.trim().toLowerCase();
 const visible=[...users.values()].filter(user=>!term||user.name.toLowerCase().includes(term));
 return h("fieldset",{className:"pl-detail-assignees",disabled},h("legend",null,"Assignees"),
  h("div",{className:"pl-assignee-head"},h("span",null,assignees.length+" selected"),
   users.size>1?h(TextField,{label:"Filter assignees",type:"search",value:query,onChange:setQuery,maxLength:120,disabled,onKeyDown:event=>{if(event.key==="Enter"&&!event.nativeEvent.isComposing)event.preventDefault();}}):null),
  h("div",{className:"pl-assignee-list",role:"region","aria-label":"Assignee list",tabIndex:0},
  ...visible.map(user=>{
   const selected=assignees.find(item=>item.userId===user.id);
   const choices=selected&&!leadRoles.includes(selected.roleOnLead)?[...leadRoles,selected.roleOnLead]:leadRoles;
   return h("div",{key:user.id,className:"pl-detail-assignee"},
    h("label",{className:"pl-assignee-option"},h("input",{type:"checkbox",checked:!!selected,onChange:event=>onChange(event.target.checked?[...assignees,{userId:user.id,roleOnLead:"contributor"}]:assignees.filter(item=>item.userId!==user.id))}),h("span",null,user.name)),
    selected?h(SelectField,{label:"Role on lead for "+user.name,value:selected.roleOnLead,options:choices.map(value=>({value,label:value})),required:true,disabled,onChange:value=>onChange(assignees.map(item=>item.userId===user.id?{...item,roleOnLead:value}:item))}):null);
  }),visible.length?null:h("p",{role:"status"},term?"No matching assignees.":"No assignees available.")));
}
