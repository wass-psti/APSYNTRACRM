"use client";
import {useEffect,useRef,useState,type FormEvent} from "react";
import {Button} from "@/components/ui/button";
import {Field} from "@/components/native-inventory-editors";
import {inventoryErrorMessage,normalizeCount,type NativeInventoryRepository,type Item,type ReplenishmentPolicy} from "@/lib/native-inventory";
import type {OperationState} from "@/components/native-inventory-operations";
export function ReplenishmentEditor({repository,item,operation,onOperation,onSaved}:{repository:NativeInventoryRepository;item:Item;operation:OperationState;onOperation:(x:OperationState)=>void;onSaved:()=>void}){
  const [policy,setPolicy]=useState<ReplenishmentPolicy|null>(null),[reorder,setReorder]=useState(""),[maximum,setMaximum]=useState(""),[loading,setLoading]=useState(true),[error,setError]=useState(""),[notice,setNotice]=useState("");
  const writing=useRef(false);
  const pending=useRef<{command:string;policy:ReplenishmentPolicy;reorder:string|null;maximum:string|null}|null>(null);
  function apply(p:ReplenishmentPolicy){setPolicy(p);setReorder(p.reorder??"");setMaximum(p.maximum??"");}
  useEffect(()=>{
    let active=true;setLoading(true);setPolicy(null);
    void repository.replenishmentPolicy(item.company_code,item.id).then(p=>{if(active)apply(p);}).catch(e=>{if(active)setError(inventoryErrorMessage(e));}).finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[repository,item.id,item.company_code,item.version]);
  async function execute(input:NonNullable<typeof pending.current>){
    if(writing.current)return;writing.current=true;pending.current=input;setError("");setNotice("");
    const run=()=>repository.saveReplenishmentPolicy(input.command,input.policy,input.reorder,input.maximum);
    onOperation({pending:{label:"Replenishment policy",run},busy:true});
    try{const p=await run();apply(p);pending.current=null;onOperation({pending:null,busy:false});setNotice("Replenishment policy saved.");onSaved();}
    catch(e){
      const x=e as {code?:string;status?:number}|null;
      if(x&&(["22023","22P02","23503","23514","PT409","42501"].includes(x.code??"")||[400,401,403,409,422].includes(x.status??0))){
        pending.current=null;onOperation({pending:null,busy:false});setError(inventoryErrorMessage(e));
        try{apply(await repository.replenishmentPolicy(item.company_code,item.id));}catch{}
      }else{onOperation({pending:{label:"Replenishment policy",run},busy:false});setError("Policy outcome is uncertain. Retry the same command.");}
    }finally{writing.current=false;}
  }
  function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();if(!policy||operation.busy||operation.pending)return;
    try{
      const r=reorder.trim()===""?null:normalizeCount(reorder),m=maximum.trim()===""?null:normalizeCount(maximum);
      if((r===null)!==(m===null))throw Error("Enter both reorder and maximum, or leave both blank to disable.");
      if(r!==null&&m!==null&&(BigInt(r.replace(".",""))<BigInt(policy.minimum.replace(".",""))||BigInt(m.replace(".",""))<BigInt(r.replace(".",""))))
        throw Error("Require minimum ≤ reorder point ≤ maximum.");
      void execute({command:crypto.randomUUID(),policy,reorder:r,maximum:m});
    }catch(e){setError(e instanceof Error?e.message:"Invalid replenishment policy.");}
  }
  return <div className="mt-4 space-y-2 border-t border-border pt-3">
    <h3 className="font-semibold">Replenishment policy</h3>
    {loading&&<p role="status">Loading policy…</p>}{error&&<p role="alert" className="text-sm">{error}</p>}{notice&&<p role="status" className="text-sm">{notice}</p>}
    {pending.current&&!operation.busy&&<Button onClick={()=>void execute(pending.current!)}>Retry original policy command</Button>}
    {policy&&<><p className="text-sm">Minimum stock: {policy.minimum}. {policy.reorder!==null&&!policy.valid?"Existing policy needs review after a unit or minimum change.":""}</p>
      <form className="space-y-2" onSubmit={submit}><fieldset disabled={item.archived_at!==null||policy.archived||operation.busy||!!operation.pending} className="grid gap-2 sm:grid-cols-2">
        <Field label="Reorder point"><input className="control" inputMode="decimal" value={reorder} onChange={e=>setReorder(e.target.value)}/></Field>
        <Field label="Maximum stock"><input className="control" inputMode="decimal" value={maximum} onChange={e=>setMaximum(e.target.value)}/></Field>
      </fieldset><p className="text-xs text-muted-foreground">Both blank disables the optional policy. Suggestions are available in Reports and never submit a purchase.</p>
        {!item.archived_at&&<Button type="submit" variant="outline" disabled={operation.busy||!!operation.pending||policy.archived}>Save replenishment policy</Button>}
      </form></>}
  </div>;
}
