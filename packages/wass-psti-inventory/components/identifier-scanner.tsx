"use client";
import {useEffect,useRef,useState,type FormEvent} from "react";
import {Button} from "@/components/ui/button";
import {Dialog} from "@/components/ui/dialog";
import {Field} from "@/components/native-inventory-editors";
import type {CompanyFilter,Item,NativeInventoryRepository} from "@/lib/native-inventory";

type Detection={rawValue:string};
type DetectorInstance={detect(source:HTMLVideoElement):Promise<Detection[]>};
type DetectorConstructor={new(options?:{formats:string[]}):DetectorInstance;getSupportedFormats?:()=>Promise<string[]>};

export function IdentifierScanner({open,company,repository,onClose,onSelect}:{open:boolean;company:CompanyFilter;repository:NativeInventoryRepository;onClose:()=>void;onSelect:(item:Item)=>void}){
  const [value,setValue]=useState(""),[matches,setMatches]=useState<Item[]>([]),[truncated,setTruncated]=useState(false);
  const [loading,setLoading]=useState(false),[error,setError]=useState(""),[cameraError,setCameraError]=useState(""),[cameraActive,setCameraActive]=useState(false);
  const video=useRef<HTMLVideoElement|null>(null),stream=useRef<MediaStream|null>(null),frame=useRef<number|null>(null),scanning=useRef(false),mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;scanning.current=false;if(frame.current!==null)cancelAnimationFrame(frame.current);stream.current?.getTracks().forEach(track=>track.stop());};},[]);
  function stopCamera(){
    scanning.current=false;
    if(frame.current!==null){cancelAnimationFrame(frame.current);frame.current=null;}
    stream.current?.getTracks().forEach(track=>track.stop());stream.current=null;
    if(video.current){video.current.pause();video.current.srcObject=null;}
    setCameraActive(false);
  }
  async function lookup(raw:string){
    const identifier=raw.trim();if(!identifier)return;
    stopCamera();setLoading(true);setError("");setMatches([]);setTruncated(false);setValue(identifier);
    try{
      const result=await repository.lookupIdentifier(company,identifier);
      if(!mounted.current)return;
      setMatches(result.records);setTruncated(result.truncated);
      if(result.records.length===1&&!result.truncated){onSelect(result.records[0]);onClose();}
      else if(!result.records.length)setError("No item matched this code. Check the company filter or try another identifier.");
    }catch(e){if(mounted.current)setError(e instanceof Error?e.message:"Identifier lookup failed.");}
    finally{if(mounted.current)setLoading(false);}
  }
  async function submit(event:FormEvent<HTMLFormElement>){event.preventDefault();if(!loading)await lookup(value);}
  async function startCamera(){
    stopCamera();setCameraError("");
    const Detector=(window as unknown as {BarcodeDetector?:DetectorConstructor}).BarcodeDetector;
    if(!Detector){setCameraError("Camera barcode detection is not supported in this browser. A handheld scanner or manual entry still works.");return;}
    if(!navigator.mediaDevices?.getUserMedia){setCameraError("Camera access is unavailable in this browser context. Use a handheld scanner or manual entry.");return;}
    try{
      const formats=["qr_code","code_128","code_39","ean_13","ean_8","upc_a","upc_e","itf"];
      const supported=Detector.getSupportedFormats?await Detector.getSupportedFormats():formats;
      const available=formats.filter(format=>supported.includes(format));
      if(!available.length){setCameraError("This camera API exposes no supported inventory barcode formats. Use a handheld scanner or manual entry.");return;}
      const media=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false});
      if(!mounted.current){media.getTracks().forEach(track=>track.stop());return;}
      stream.current=media;
      if(!video.current){media.getTracks().forEach(track=>track.stop());stream.current=null;return;}
      video.current.srcObject=media;await video.current.play();scanning.current=true;setCameraActive(true);
      const detector=new Detector({formats:available});
      const scan=async()=>{
        if(!scanning.current||!video.current)return;
        try{
          const found=await detector.detect(video.current);
          if(!scanning.current||!mounted.current)return;
          const code=found.find(x=>x.rawValue?.trim())?.rawValue?.trim();
          if(code){scanning.current=false;stopCamera();await lookup(code);return;}
        }catch{
          if(!mounted.current)return;
          setCameraError("The camera could not decode this frame. Move closer or use a handheld scanner.");
          stopCamera();return;
        }
        if(scanning.current)frame.current=requestAnimationFrame(()=>void scan());
      };
      frame.current=requestAnimationFrame(()=>void scan());
    }catch(e){
      stopCamera();
      if(!mounted.current)return;
      const message=e instanceof Error?e.message:"Camera access failed.";
      setCameraError(message.includes("NotAllowed")||message.includes("Permission")?"Camera permission was not granted. Use a handheld scanner or manual entry.":message);
    }
  }
  if(!open)return null;
  return <Dialog title="Scan barcode or QR" onClose={()=>{stopCamera();onClose();}}>
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">Use a camera when supported, a USB/Bluetooth keyboard-wedge scanner, or enter the code manually.</p>
      <form className="space-y-2" onSubmit={submit}>
        <Field label="Barcode or QR value"><input className="control" autoFocus maxLength={512} value={value} onChange={e=>setValue(e.target.value)} placeholder="Scan or enter SKU / barcode / QR"/></Field>
        <Button type="submit" disabled={loading||!value.trim()}>{loading?"Looking up…":"Find item"}</Button>
      </form>
      <div className="space-y-2"><Button type="button" variant="outline" disabled={loading||cameraActive} onClick={()=>void startCamera()}>{cameraActive?"Camera scanning…":"Start camera scanner"}</Button>
        <video ref={video} playsInline muted className={cameraActive?"w-full max-h-64 rounded-lg bg-black":"absolute h-px w-px opacity-0"} aria-label="Live barcode camera"/>
        {cameraError&&<p role="status" className="text-sm">{cameraError}</p>}
      </div>
      {error&&<p role="alert" className="text-sm">{error}</p>}
      {truncated&&<p role="status" className="text-sm">More than 10 matches were found. Select WASS or PSTI in the Inventory company filter to narrow the lookup.</p>}
      {matches.length>0&&<div className="space-y-2" aria-label="Matching inventory items"><h3 className="font-semibold">Matching items</h3>
        {matches.map(item=><div key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-border p-2">
          <div><p className="font-medium">{item.company_code} · {item.sku}</p><p className="text-sm text-muted-foreground">{item.name}</p></div>
          <Button type="button" variant="outline" onClick={()=>{onSelect(item);onClose();}}>Open item</Button>
        </div>)}
      </div>}
    </div>
  </Dialog>;
}
