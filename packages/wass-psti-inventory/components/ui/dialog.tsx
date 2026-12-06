"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function Dialog({title,onClose,children,variant="dialog"}:{title:string;onClose:()=>void;children:ReactNode;variant?:"dialog"|"sheet"}) {
  const ref=useRef<HTMLDialogElement>(null);
  const previousFocus=useRef<HTMLElement|null>(null);
  useEffect(()=>{
    const el=ref.current;
    if(!el)return;
    const root=el.getRootNode() as Document|ShadowRoot;
    previousFocus.current=root.activeElement instanceof HTMLElement?root.activeElement:null;
    if(!el.open)el.showModal();
    return()=>{if(el.open)el.close();previousFocus.current?.focus();};
  },[]);
  return <dialog ref={ref} aria-label={title} onCancel={event=>{event.preventDefault();onClose();}} className={cn("inventory-dialog",variant==="sheet"&&"inventory-sheet")}><div className="flex items-center justify-between gap-3 border-b border-border pb-3"><h2 className="text-lg font-semibold">{title}</h2><Button variant="outline" onClick={onClose}>Close</Button></div><div className="pt-4">{children}</div></dialog>;
}
