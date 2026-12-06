"use client";
import {useEffect,useRef,useState} from "react";
import {QRCodeSVG} from "qrcode.react";

export function IdentifierPreview({barcode,qr}:{barcode:string;qr:string}){
  const barcodeRef=useRef<SVGSVGElement|null>(null);
  const [barcodeError,setBarcodeError]=useState("");
  useEffect(()=>{
    let active=true;
    if(!barcode.trim()){barcodeRef.current?.replaceChildren();setBarcodeError("");return;}
    if(!/^[\x20-\x7E]{1,80}$/.test(barcode.trim())){
      barcodeRef.current?.replaceChildren();setBarcodeError("Code 128 preview supports up to 80 printable ASCII characters.");return;
    }
    setBarcodeError("");barcodeRef.current?.replaceChildren();
    void import("jsbarcode").then(module=>{
      if(!active||!barcodeRef.current)return;
      try{module.default(barcodeRef.current,barcode.trim(),{format:"CODE128",displayValue:true,height:56,margin:8,fontSize:12});}
      catch{setBarcodeError("This value cannot be rendered as a Code 128 barcode.");}
    }).catch(()=>{if(active)setBarcodeError("Barcode preview could not be loaded.");});
    return()=>{active=false;};
  },[barcode]);
  if(!barcode.trim()&&!qr.trim())return null;
  return <div className="sm:col-span-2 flex flex-wrap items-start gap-6 rounded-lg border border-border p-3">
    {barcode.trim()&&<div className="min-w-0"><p className="mb-2 text-xs font-medium text-muted-foreground">Code 128 barcode preview</p><svg ref={barcodeRef} role="img" aria-label="Barcode preview" className="max-w-full bg-white"/>{barcodeError&&<p role="status" className="mt-1 text-xs">{barcodeError}</p>}</div>}
    {qr.trim()&&<div><p className="mb-2 text-xs font-medium text-muted-foreground">QR code preview</p><div className="inline-block bg-white p-2"><QRCodeSVG value={qr.trim()} size={168} level="M" includeMargin aria-label="QR code preview"/></div></div>}
    <p className="w-full text-xs text-muted-foreground">QR payload contains only the inventory lookup token. Save the item to register the generated identifier.</p>
  </div>;
}
