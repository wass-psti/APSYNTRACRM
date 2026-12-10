import {createElement as h,useEffect,useMemo,useRef,useState} from "react";
import {parseBoqClipboard} from "./boq-clipboard.js";

const text=v=>v??"";
const money=(v,c)=>v==null?"—":v+" "+(c??"");
const button=(name,onClick,disabled=false)=>h("button",{type:"button",onClick,disabled},name);
const choices=(rows,key="id",label="label")=>(rows??[]).map(row=>[row[key],row[label]??row.name??row[key]]);
function Field({label,value,onChange,options,type="text",required=false,busy=false,maxLength=120}){
 const attrs={"aria-label":label,value:text(value),required,disabled:busy,onChange:e=>onChange(e.target.value)};
 return h("label",{className:"pl-detail-field"},label,options?h("select",attrs,h("option",{value:""},"Select"),...options.map(([v,l])=>h("option",{key:v,value:v},l))):type==="textarea"?h("textarea",{...attrs,maxLength,rows:3}):h("input",{...attrs,type,maxLength,...(type==="number"?{min:0,max:3650,step:1}:{})}));
}
function Table({labels,rows}){
 return h("div",{className:"pl-table-scroll",tabIndex:0,role:"region","aria-label":labels[0]+" table"},h("table",{className:"pl-registry-table"},h("thead",null,h("tr",null,...labels.map(x=>h("th",{key:x,scope:"col"},x)))),h("tbody",null,...rows.map((r,i)=>h("tr",{key:i},...r.map((v,j)=>h("td",{key:j},v??"—")))))),rows.length?null:h("p",null,"No records found."));
}
function Pages({data,busy,onPage}){
 return h("div",{className:"pl-controls"},button("Previous page",()=>onPage(Math.max(0,data.offset-data.limit)),busy||data.offset===0),h("span",null,data.count+" records"),button("Next page",()=>onPage(data.offset+data.limit),busy||data.offset+data.limit>=data.count));
}
function CatalogForm({title,fields,initial,onSave,onCancel,busy}){
 const [values,setValues]=useState(initial);
 function change(k,v){setValues(old=>({...old,[k]:v}));}
 return h("form",{className:"pl-detail-panel","aria-label":title,onSubmit:e=>{e.preventDefault();onSave(values);}},
 h("h3",null,title),h("div",{className:"pl-detail-grid"},...fields.map(({key,...field})=>field.type==="checkbox"?h("label",{key},h("input",{type:"checkbox",checked:!!values[key],disabled:busy,onChange:e=>change(key,e.target.checked)}),field.label):h(Field,{key,...field,value:values[key],onChange:v=>change(key,v),busy}))),
 h("div",{className:"pl-controls"},h("button",{type:"submit",disabled:busy},"Save"),button("Cancel",onCancel,busy)));
}
const productInitial=row=>({partNo:row?.partNo??"",brand:row?.brand??"",description:row?.description??"",unit:row?.unit?.code??"",categoryId:row?.categoryId??"",defaultSupplierId:row?.defaultSupplierId??"",listBuyingPrice:row?.listBuyingPrice??"",currencyCode:row?.currencyCode??""});
const supplierInitial=row=>({name:row?.name??"",brands:row?.brands?.join(", ")??"",status:row?.status??"active",paymentTerms:row?.paymentTerms??"",leadTimeDays:row?.leadTimeDays??"",notes:row?.notes??""});
const productFields=data=>[{key:"partNo",label:"Part number",required:true,maxLength:100},{key:"brand",label:"Brand"},{key:"description",label:"Description",type:"textarea",required:true,maxLength:10000},{key:"unit",label:"Unit",options:choices(data.units,"code"),required:true},{key:"categoryId",label:"Category",options:choices(data.categories)},{key:"defaultSupplierId",label:"Default supplier",options:choices(data.suppliers,"id","name")},{key:"listBuyingPrice",label:"List buying price",maxLength:40},{key:"currencyCode",label:"Buying currency",options:choices(data.currencies,"code","code")}];
const supplierFields=[{key:"name",label:"Supplier name",required:true,maxLength:200},{key:"brands",label:"Brands (comma separated)",maxLength:12000},{key:"status",label:"Status",required:true,options:[["active","Active"],["inactive","Inactive"]]},{key:"paymentTerms",label:"Payment terms",type:"textarea",maxLength:2000},{key:"leadTimeDays",label:"Lead time (days)",type:"number"},{key:"notes",label:"Notes",type:"textarea",maxLength:10000}];
function CatalogImport({busy,run,onDone,onCancel,repository}){
 const [paste,setPaste]=useState(""),[header,setHeader]=useState(true),[mapping,setMapping]=useState({}),[preview,setPreview]=useState(null);
 const {rows,error}=useMemo(()=>{try{return {rows:parseBoqClipboard(paste),error:""};}catch(e){return {rows:[],error:e.message};}},[paste]);
 const columns=rows.reduce((max,row)=>Math.max(max,row.length),0),data=header?rows.slice(1):rows;
 const fields=[["partNo","Part number"],["brand","Brand"],["description","Description"],["unit","Unit"],["listBuyingPrice","List buying price"],["currencyCode","Buying currency"]];
 const valid=data.length>=1&&data.length<=200&&["partNo","description","unit"].every(k=>Object.hasOwn(mapping,k))&&new Set(Object.values(mapping)).size===Object.keys(mapping).length&&Object.values(mapping).every(i=>data.every(r=>i<r.length));
 return h("section",{className:"pl-detail-panel","aria-label":"Catalog import"},h("h3",null,"Import products"),
 h("p",null,"Paste up to 200 data rows and 80 columns from Excel."),
 h(Field,{label:"Spreadsheet cells",type:"textarea",maxLength:500000,value:paste,busy,onChange:v=>{setPaste(v);setPreview(null);}}),
 h("label",null,h("input",{type:"checkbox",checked:header,disabled:busy,onChange:e=>{setHeader(e.target.checked);setPreview(null);}}),"First row contains headings"),
 error?h("p",{role:"alert"},error):null,
 h("p",null,data.length+" data rows"),
 h("div",{className:"pl-detail-grid"},...fields.map(([key,label])=>h(Field,{key,label:"Map "+label,value:mapping[key]??"",busy,options:Array.from({length:columns},(_,i)=>[String(i),"Column "+(i+1)+(header&&rows[0]?.[i]?" — "+rows[0][i].slice(0,80):"")]),onChange:v=>{setMapping(old=>{const next={...old};if(v==="")delete next[key];else next[key]=Number(v);return next;});setPreview(null);}}))),
 button("Preview catalog import",()=>run(()=>repository.importCatalog({text:paste,mapping,hasHeader:header}),setPreview),busy||!valid),
 preview?h("div",null,h("p",{role:"status"},preview.count+" validated products"),h(Table,{labels:fields.map(f=>f[1]),rows:preview.rows.map(row=>fields.map(([key])=>row[key]))}),button("Import "+preview.count+" products",()=>run(async()=>{await repository.importCatalog({text:paste,mapping,hasHeader:header,commit:true});return {data:await repository.catalog("products")};},onDone),busy)):null,
 button("Cancel import",onCancel,busy));
}

export function CatalogWorkspace({repository,kind,actor}){
 const [data,setData]=useState(null),[query,setQuery]=useState(""),[filter,setFilter]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState(""),[editor,setEditor]=useState(null),[selected,setSelected]=useState(null),[related,setRelated]=useState(null),[history,setHistory]=useState(null),[pick,setPick]=useState(null),[chosen,setChosen]=useState([]);
 const mounted=useRef(false),locked=useRef(false);
 const commercial=actor?.commercial===true;
 async function run(action,accept){
  if(locked.current)return;locked.current=true;setBusy(true);setError("");
  try{const result=await action();if(mounted.current)accept(result);}
  catch(e){if(mounted.current)setError(e.message||"Catalog request failed.");}
  finally{locked.current=false;if(mounted.current)setBusy(false);}
 }
 function load(offset=0,q=query,category=filter){return run(()=>repository.catalog(kind,{query:q,offset,id:kind==="products"?(category||null):null}),result=>{setData(result);setSelected(null);setRelated(null);setHistory(null);setEditor(null);});}
 useEffect(()=>{mounted.current=true;void load(0,"","");return()=>{mounted.current=false;};},[repository,kind]);
 function selectSupplier(row){return run(()=>repository.catalog("supplierProducts",{id:row.id}),result=>{setSelected(row);setRelated(result);setEditor(null);setHistory(null);});}
 async function refreshSupplier(id,offset=0){
  const current=await repository.catalog("suppliers",{id});const row=current.items[0];
  if(!row)return {row:null,related:null,data:await repository.catalog("suppliers",{query,offset:data?.offset??0})};
  return {row,related:await repository.catalog("supplierProducts",{id,offset}),data:await repository.catalog("suppliers",{query,offset:data?.offset??0})};
 }
 function savedSupplier(result){setData(result.data);setSelected(result.row);setRelated(result.related);setEditor(null);setHistory(null);setPick(null);setChosen([]);}
 function save(op,id,version,fields){
  return run(async()=>{await repository.writeCatalog(op,{id,version,fields});return kind==="suppliers"&&id&&op!=="supplier.archive"?refreshSupplier(id):{data:await repository.catalog(kind,{query,offset:0,id:kind==="products"?(filter||null):null}),row:null,related:null};},savedSupplier);
 }
 function editProduct(row=null){setEditor({kind:"product",row});}
 function editSupplier(row=null){setEditor({kind:"supplier",row});}
 function openProducts(purpose){return run(()=>repository.catalog("products",{productId:purpose==="reassign"?selected.id:null}),result=>{setPick(result);setChosen([]);setEditor({kind:purpose});});}
 function renderEditor(){
  if(!editor||!data)return null;const row=editor.row;
  const cancel=()=>{setEditor(null);setPick(null);setChosen([]);};
  if(editor.kind==="import")return h(CatalogImport,{repository,busy,run,onCancel:cancel,onDone:result=>{setEditor(null);setQuery("");setFilter("");setData(result.data);}});
  if(editor.kind==="product")return h(CatalogForm,{key:row?.id??"new",title:row?"Edit product":"Add product",initial:productInitial(row),fields:productFields(data),busy,onCancel:cancel,onSave:values=>save(row?"product.update":"product.create",row?.id??null,row?.version??null,values)});
  if(editor.kind==="supplier")return h(CatalogForm,{key:row?.id??"new",title:row?"Edit supplier":"Add supplier",initial:supplierInitial(row),fields:supplierFields,busy,onCancel:cancel,onSave:values=>save(row?"supplier.update":"supplier.create",row?.id??null,row?.version??null,{...values,brands:values.brands.split(",").map(x=>x.trim()).filter(Boolean),leadTimeDays:values.leadTimeDays===""?null:Number(values.leadTimeDays)})});
  if(editor.kind==="category")return h(CatalogForm,{key:row?.id??"new",title:row?"Edit category":"Add category",initial:{key:row?.key??"",label:row?.label??""},fields:[...(!row?[{key:"key",label:"Category key",required:true,maxLength:64}]:[]),{key:"label",label:"Category label",required:true}],busy,onCancel:cancel,onSave:values=>save(row?"category.update":"category.create",row?.id??null,row?.version??null,values)});
  if(editor.kind==="contact")return h(CatalogForm,{key:row?.id??"new",title:row?"Edit contact":"Add contact",initial:{name:row?.name??"",roleTitle:row?.roleTitle??"",email:row?.email??"",phone:row?.phone??"",isPrimary:row?.isPrimary??false},fields:[{key:"name",label:"Contact name",required:true,maxLength:160},{key:"roleTitle",label:"Role title"},{key:"email",label:"Email",type:"email",maxLength:320},{key:"phone",label:"Phone",maxLength:60},{key:"isPrimary",label:"Primary contact",type:"checkbox"}],busy,onCancel:cancel,onSave:values=>save(row?"contact.update":"contact.create",selected.id,selected.version,{...values,...(row?{contactId:row.id,contactVersion:row.version}:{})})});
  if(editor.kind==="mapping")return h(CatalogForm,{key:row?.id??"new",title:row?"Edit supplier price":"Associate product",initial:{productId:row?.productId??editor.product.id,supplierSku:row?.supplierSku??"",leadTimeDays:row?.leadTimeDays??"",lastPrice:row?.lastPrice??"",currencyCode:row?.currencyCode??""},fields:[{key:"supplierSku",label:"Supplier SKU",maxLength:100},{key:"leadTimeDays",label:"Lead time (days)",type:"number"},{key:"lastPrice",label:"Buying price",maxLength:40},{key:"currencyCode",label:"Buying currency",options:choices(data.currencies,"code","code")}],busy,onCancel:cancel,onSave:values=>save("supplierProduct.save",selected.id,selected.version,{...values,leadTimeDays:values.leadTimeDays===""?null:Number(values.leadTimeDays)})});
  if(editor.kind==="archive")return h("section",{className:"pl-detail-panel"},h("p",null,"Archive "+(row.name??row.partNo??row.label)+"? Historical references are retained."),button("Confirm archive",()=>save(editor.operation,row.id,row.version,{}),busy),button("Cancel",cancel,busy));
  if(editor.kind==="choose"||editor.kind==="reassign"){
   const reassign=editor.kind==="reassign";
   return h("section",{className:"pl-detail-panel","aria-label":"Choose catalog products"},h("h3",null,reassign?"Reassign default supplier":"Associate catalog product"),
   h("div",{className:"pl-controls"},h(Field,{label:"Find product",value:editor.query??"",busy,onChange:v=>setEditor(old=>({...old,query:v}))}),button("Find",()=>run(()=>repository.catalog("products",{query:editor.query??"",productId:reassign?selected.id:null}),setPick),busy)),
   h(Table,{labels:["Part number","Description","Select"],rows:(pick?.items??[]).map(p=>[p.partNo,p.description,reassign?h("input",{type:"checkbox","aria-label":"Select "+p.partNo,checked:chosen.includes(p.id),disabled:busy,onChange:e=>setChosen(old=>e.target.checked?[...old,p.id]:old.filter(id=>id!==p.id))}):button("Select "+p.partNo,()=>setEditor({kind:"mapping",product:p}),busy)])}),
   pick?h(Pages,{data:pick,busy,onPage:offset=>run(()=>repository.catalog("products",{query:editor.query??"",productId:reassign?selected.id:null,offset}),setPick)}):null,
   reassign?h(CatalogForm,{title:"Target supplier",initial:{targetSupplierId:""},fields:[{key:"targetSupplierId",label:"Target supplier",required:true,options:choices(data.suppliers.filter(s=>s.id!==selected.id),"id","name")}],busy:busy||!chosen.length,onCancel:cancel,onSave:values=>run(async()=>{const target=(await repository.catalog("suppliers",{id:values.targetSupplierId})).items[0];if(!target)throw Error("Supplier unavailable.");await repository.writeCatalog("supplier.reassign",{id:selected.id,version:selected.version,fields:{targetSupplierId:target.id,targetVersion:target.version,productIds:chosen}});return refreshSupplier(selected.id);},savedSupplier)}):button("Cancel",cancel,busy));
  }
  return null;
 }
 return h("section",{"aria-label":kind==="products"?"Product catalog workspace":"Supplier workspace","aria-busy":busy},error?h("p",{role:"alert"},error):null,busy?h("p",{role:"status"},"Loading catalog…"):null,
 h("form",{className:"pl-controls",onSubmit:e=>{e.preventDefault();void load(0);}},h(Field,{label:"Search",value:query,busy,onChange:setQuery}),kind==="products"&&data?h("label",null,"Category filter",h("select",{"aria-label":"Category filter",value:filter,disabled:busy,onChange:e=>{setFilter(e.target.value);void load(0,query,e.target.value);}},h("option",{value:""},"All categories"),...choices(data.categories).map(([v,l])=>h("option",{key:v,value:v},l)))):null,h("button",{type:"submit",disabled:busy},"Search"),button("Refresh",()=>load(0),busy)),
 data? h("div",null,
 commercial?h("div",{className:"pl-controls"},button(kind==="products"?"Add product":"Add supplier",()=>kind==="products"?editProduct():editSupplier(),busy||!!editor),kind==="products"?button("Import products",()=>setEditor({kind:"import"}),busy||!!editor):null,kind==="products"?button("Add category",()=>setEditor({kind:"category",row:null}),busy||!!editor):null):null,
 kind==="products"?h("div",null,h(Table,{labels:["Part number","Brand","Description","Unit","Category","Supplier",...(commercial?["List buying price","Actions"]:[])],rows:data.items.map(p=>[p.partNo,p.brand,p.description,p.unit.code,p.category?.label,p.defaultSupplier?.name,...(commercial?[money(p.listBuyingPrice,p.currencyCode),h("div",null,button("Edit "+p.partNo,()=>editProduct(p),busy||!!editor),button("Archive "+p.partNo,()=>setEditor({kind:"archive",row:p,operation:"product.archive"}),busy||!!editor))]:[])])}),
 commercial?h("details",null,h("summary",null,"Manage categories"),h(Table,{labels:["Category","Actions"],rows:data.categories.map(c=>[c.label,h("div",null,button("Edit "+c.label,()=>setEditor({kind:"category",row:c}),busy||!!editor),button("Archive "+c.label,()=>setEditor({kind:"archive",row:c,operation:"category.archive"}),busy||!!editor))])})):null):
 h(Table,{labels:["Supplier","Brands","Status","Lead time","Actions"],rows:data.items.map(s=>[button(s.name,()=>selectSupplier(s),busy||!!editor),s.brands.join(", "),s.status,s.leadTimeDays,h("div",null,button("Edit "+s.name,()=>editSupplier(s),busy||!!editor),button("Archive "+s.name,()=>setEditor({kind:"archive",row:s,operation:"supplier.archive"}),busy||!!editor))])}),
 h(Pages,{data,busy:busy||!!editor,onPage:offset=>load(offset)}),
 selected?h("section",{className:"pl-detail-panel","aria-label":"Supplier details"},h("h3",null,selected.name),h("p",null,selected.paymentTerms??"No payment terms"),h("p",null,selected.notes??""),
 button("Add contact",()=>setEditor({kind:"contact",row:null}),busy||!!editor),h(Table,{labels:["Contact","Email","Phone","Primary","Actions"],rows:(selected.contacts??[]).map(c=>[c.name,c.email,c.phone,c.isPrimary?"Yes":"No",button("Edit "+c.name,()=>setEditor({kind:"contact",row:c}),busy||!!editor)])}),
 button("Associate product",()=>openProducts("choose"),busy||!!editor),button("Reassign default products",()=>openProducts("reassign"),busy||!!editor),
 related?h("div",null,h(Table,{labels:["Product","SKU","Buying price","Price date","Actions"],rows:related.items.map(r=>[r.product.partNo,r.supplierSku,money(r.lastPrice,r.currencyCode),r.priceDate,h("div",null,button("Edit price "+r.product.partNo,()=>setEditor({kind:"mapping",row:r}),busy||!!editor),button("Price history "+r.product.partNo,()=>run(()=>repository.catalog("priceHistory",{id:selected.id,productId:r.productId}),result=>setHistory({...result,productId:r.productId})),busy||!!editor))])}),h(Pages,{data:related,busy:busy||!!editor,onPage:offset=>run(()=>repository.catalog("supplierProducts",{id:selected.id,offset}),setRelated)})):null,
 history?h("section",{"aria-label":"Supplier price history"},h("h4",null,"Price history"),h(Table,{labels:["Recorded","Buying price","Price date"],rows:history.items.map(r=>[r.createdAt,money(r.lastPrice,r.currencyCode),r.priceDate])}),h(Pages,{data:history,busy,onPage:offset=>run(()=>repository.catalog("priceHistory",{id:selected.id,productId:history.productId,offset}),result=>setHistory({...result,productId:history.productId}))})):null):null,
 renderEditor()):null);
}

export function CatalogBoqPicker({repository,busy,run,onSelect,onCancel}){
 const [data,setData]=useState(null),[query,setQuery]=useState(""),[product,setProduct]=useState(""),[includePrice,setIncludePrice]=useState(false);
 function load(offset=0){return run(()=>repository.catalog("products",{query,offset}),result=>{setData(result);setProduct("");});}
 useEffect(()=>{void load();},[repository]);
 return h("section",{className:"pl-detail-panel","aria-label":"Catalog BOQ picker"},h("h4",null,"Add catalog product"),
 h("div",{className:"pl-controls"},h(Field,{label:"Find catalog product",value:query,busy,onChange:setQuery}),button("Find products",()=>load(0),busy)),
 data?h("div",null,h(Field,{label:"Catalog product",value:product,onChange:setProduct,busy,options:data.items.map(p=>[p.id,p.partNo+" — "+p.description.slice(0,100)])}),h(Pages,{data,busy,onPage:load})):null,
 h("label",null,h("input",{type:"checkbox",checked:includePrice,disabled:busy,onChange:e=>setIncludePrice(e.target.checked)}),"Include catalog list price"),h("p",null,"Quantity defaults to one. Catalog price age is unknown until refreshed."),
 button("Add selected product",()=>onSelect(product,includePrice),busy||!product),button("Cancel catalog selection",onCancel,busy));
}
