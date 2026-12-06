"use client";
import { useId, useRef, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
export function Tabs({label,items,value,onChange,children}:{label:string;items:string[];value:string;onChange:(value:string)=>void;children:ReactNode}) {
 const id=useId();
 const list=useRef<HTMLDivElement>(null);
 const selected=Math.max(0,items.indexOf(value));
 return <><div ref={list} role="tablist" aria-label={label} className="mt-3 flex flex-wrap gap-2">{items.map((item,index)=><Button key={item} id={id+"-tab-"+index} role="tab" aria-selected={index===selected} aria-controls={id+"-panel"} tabIndex={index===selected?0:-1} variant={index===selected?"default":"outline"} onClick={()=>onChange(item)} onKeyDown={event=>{
  let target=index;
  if(event.key==="ArrowRight")target=(index+1)%items.length;else if(event.key==="ArrowLeft")target=(index+items.length-1)%items.length;else if(event.key==="Home")target=0;else if(event.key==="End")target=items.length-1;else return;
  event.preventDefault();onChange(items[target]);list.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[target]?.focus();
 }}>{item}</Button>)}</div><div id={id+"-panel"} role="tabpanel" aria-labelledby={id+"-tab-"+selected} tabIndex={0} className="mt-4">{children}</div></>;
}
