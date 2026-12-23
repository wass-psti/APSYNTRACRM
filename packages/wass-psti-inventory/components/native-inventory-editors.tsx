"use client";
import {useState,useRef,type FormEvent,type ReactNode} from "react";
import {Button} from "@/components/ui/button";
import {Dialog} from "@/components/ui/dialog";
import {Select} from "@/components/ui/select";
import {IdentifierPreview} from "@/components/identifier-preview";
import {referencePath,type Company,type CompanyFilter,type Item,type ItemInput,type ReferenceKind,type ReferenceRecord,type ReferenceInput,type Snapshot} from "@/lib/native-inventory";

export function Field({label,children}:{label:string;children:ReactNode}) {
  return <label className="block min-w-0 space-y-1 text-sm"><span className="font-medium">{label}</span>{children}</label>;
}
const value=(data:FormData,key:string)=>String(data.get(key)??"").trim();
const optional=(data:FormData,key:string)=>value(data,key)||null;
const numeric=(data:FormData,key:string)=>value(data,key)===""?null:Number(value(data,key));
export function ItemEditor({snapshot,company,existing,busy,error,onClose,onSave}:{snapshot:Snapshot;company:CompanyFilter;existing?:Item;busy:boolean;error:string;onClose:()=>void;onSave:(id:string,version:number|null,record:ItemInput)=>void}) {
  const [owner,setOwner]=useState<Company>(existing?.company_code??(company==="PSTI"?"PSTI":"WASS"));
  const [sku,setSku]=useState(existing?.sku??"");
  const [barcode,setBarcode]=useState(existing?.identifiers.find(i=>i.kind==="barcode")?.value??"");
  const [qr,setQr]=useState(existing?.identifiers.find(i=>i.kind==="qr")?.value??"");
  const id=useRef(existing?.id??crypto.randomUUID());
  function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(busy)return;
    const data=new FormData(event.currentTarget);
    onSave(id.current,existing?.version??null,{company_code:owner,sku:value(data,"sku"),name:value(data,"name"),
      description:value(data,"description"),category_id:value(data,"category_id"),unit_id:value(data,"unit_id"),
      supplier_id:optional(data,"supplier_id"),default_location_id:optional(data,"default_location_id"),
      minimum_quantity:Number(value(data,"minimum_quantity")),unit_cost:numeric(data,"unit_cost"),selling_price:numeric(data,"selling_price"),
      barcode:barcode.trim()||null,qr:qr.trim()||null});
  }
  return <Dialog title={existing?"Edit item":"New item"} onClose={onClose}><form className="space-y-4" onSubmit={submit}>
    <p className="text-sm text-muted-foreground">Item master data only. Stock quantities become available in the transaction phase.</p>
    <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
      <Field label="Item company"><Select aria-label="Item company" value={owner} disabled={!!existing||company!=="ALL"} onChange={e=>setOwner(e.target.value as Company)}>{snapshot.companies.map(c=><option key={c.id} value={c.code}>{c.code} — {c.name}</option>)}</Select></Field>
      <Field label="SKU"><input className="control" name="sku" maxLength={100} required value={sku} onChange={e=>setSku(e.target.value)}/></Field>
      <Field label="Item name"><input className="control" name="name" maxLength={200} required defaultValue={existing?.name}/></Field>
      <Field label="Category"><Select aria-label="Category" name="category_id" required defaultValue={existing?.category_id??""}><option value="">Select category</option>{snapshot.categories.map(c=><option key={c.id} value={c.id}>{referencePath(snapshot.categories,c.id)}</option>)}</Select></Field>
      <Field label="Unit"><Select aria-label="Unit" name="unit_id" required defaultValue={existing?.unit_id??""}><option value="">Select unit</option>{snapshot.units.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</Select></Field>
      <Field label="Supplier"><Select aria-label="Supplier" name="supplier_id" defaultValue={existing?.supplier_id??""}><option value="">Not assigned</option>{snapshot.suppliers.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field>
      <Field label="Warehouse / location"><Select aria-label="Warehouse / location" name="default_location_id" key={owner} defaultValue={existing?.default_location_id??""}><option value="">Not assigned</option>{snapshot.locations.filter(l=>l.company_code===owner).map(l=><option key={l.id} value={l.id}>{referencePath(snapshot.locations,l.id)}</option>)}</Select></Field>
      <Field label="Minimum stock"><input className="control" name="minimum_quantity" type="number" min="0" step=".001" defaultValue={existing?.minimum_quantity??0} required/></Field>
      <Field label="Unit cost (PHP)"><input className="control" name="unit_cost" type="number" min="0" step=".0001" defaultValue={existing?.unit_cost??""}/></Field>
      <Field label="Selling price (PHP)"><input className="control" name="selling_price" type="number" min="0" step=".0001" defaultValue={existing?.selling_price??""}/></Field>
      <Field label="Barcode"><input className="control" name="barcode" maxLength={512} value={barcode} onChange={e=>setBarcode(e.target.value)}/></Field>
      <div className="flex flex-wrap gap-2 sm:col-span-2"><Button type="button" variant="outline" disabled={!sku.trim()} onClick={()=>setBarcode(sku.trim())}>Use SKU as barcode</Button><Button type="button" variant="outline" disabled={!sku.trim()} onClick={()=>setQr("APSYNTRA-INV:"+owner+":"+sku.trim())}>Generate QR payload</Button></div>
      <Field label="QR identifier"><input className="control" name="qr" maxLength={512} value={qr} onChange={e=>setQr(e.target.value)}/></Field>
      <div className="sm:col-span-2"><IdentifierPreview barcode={barcode} qr={qr}/></div>
      <div className="sm:col-span-2"><Field label="Description"><textarea className="control" name="description" maxLength={4000} rows={3} defaultValue={existing?.description??""}/></Field></div>
    </fieldset>
    {(!snapshot.categories.length||!snapshot.units.length)&&<p role="note" className="text-sm">Create a category and unit in Reference directories first.</p>}
    {error&&<p role="alert" className="text-sm font-semibold">{error}</p>}
    <Button type="submit" disabled={busy||!snapshot.categories.length||!snapshot.units.length}>{busy?"Saving…":"Save item"}</Button>
  </form></Dialog>;
}
export const referenceLabels:Record<ReferenceKind,string>={category:"Category",unit:"Unit",supplier:"Supplier",location:"Location"};
export function ReferenceEditor({kind,snapshot,company,existing,busy,error,onClose,onSave}:{kind:ReferenceKind;snapshot:Snapshot;company:CompanyFilter;existing?:ReferenceRecord;busy:boolean;error:string;onClose:()=>void;onSave:(id:string,version:number|null,record:ReferenceInput)=>void}) {
  const id=useRef(existing?.id??crypto.randomUUID());
  const [owner,setOwner]=useState<Company>(existing?.company_code??(company==="PSTI"?"PSTI":"WASS"));
  const [parent,setParent]=useState(existing?.parent_id??"");
  const options=kind==="category"?snapshot.categories.filter(c=>c.depth===1):snapshot.locations.filter(l=>l.company_code===owner&&(l.depth??4)<4);
  function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();if(busy)return;
    const data=new FormData(event.currentTarget);
    const record:ReferenceInput={name:value(data,"name")};
    if(kind==="category")record.parent_id=parent||null;
    if(kind==="location"){
      record.company_code=owner;record.parent_id=parent||null;
      record.depth=existing?.depth??(parent?(options.find(x=>x.id===parent)?.depth??0)+1:1);
    }
    if(kind==="supplier"){record.contact_email=optional(data,"contact_email");record.contact_phone=optional(data,"contact_phone");}
    onSave(id.current,existing?.version??null,record);
  }
  return <Dialog title={(existing?"Edit ":"New ")+referenceLabels[kind].toLowerCase()} onClose={onClose}><form className="space-y-4" onSubmit={submit}>
    <fieldset disabled={busy} className="space-y-3">
      {kind==="location"&&<Field label="Location company"><Select aria-label="Location company" value={owner} disabled={!!existing||company!=="ALL"} onChange={e=>{setOwner(e.target.value as Company);setParent("");}}>{snapshot.companies.map(c=><option key={c.id} value={c.code}>{c.code} — {c.name}</option>)}</Select></Field>}
      {(kind==="category"||kind==="location")&&<Field label={kind==="category"?"Parent category":"Parent location"}><Select aria-label={kind==="category"?"Parent category":"Parent location"} value={parent} disabled={!!existing} onChange={e=>setParent(e.target.value)}><option value="">{kind==="category"?"Root category":"Warehouse (root)"}</option>{options.map(r=><option key={r.id} value={r.id}>{referencePath(kind==="category"?snapshot.categories:snapshot.locations,r.id)}</option>)}</Select></Field>}
      <Field label={referenceLabels[kind]+" name"}><input className="control" name="name" required maxLength={kind==="unit"?80:kind==="supplier"?200:160} defaultValue={existing?.name}/></Field>
      {kind==="supplier"&&<><Field label="Contact email"><input className="control" type="email" name="contact_email" maxLength={254} defaultValue={existing?.contact_email??""}/></Field><Field label="Contact phone"><input className="control" name="contact_phone" maxLength={80} defaultValue={existing?.contact_phone??""}/></Field></>}
    </fieldset>
    {kind==="location"&&<p className="text-sm text-muted-foreground">Register the warehouse, storeroom, shelf and bin in parent-first order. Existing parent and company remain unchanged.</p>}
    {error&&<p role="alert" className="text-sm font-semibold">{error}</p>}
    <Button type="submit" disabled={busy}>{busy?"Saving…":"Save "+referenceLabels[kind].toLowerCase()}</Button>
  </form></Dialog>;
}
