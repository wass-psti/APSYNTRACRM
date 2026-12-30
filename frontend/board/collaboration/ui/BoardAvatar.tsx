import {createContext,useContext,useEffect,useState} from "react";

export type AvatarLoader=(path:string,userId:string)=>Promise<string>;
type Directory={load?:AvatarLoader;paths?:Record<string,string|null|undefined>};
/** Signed picture lookup shared by every avatar in one panel. */
export const AvatarContext=createContext<Directory>({});
let shared:Directory={};
/** The editor is a separate React root, so it reads the panel's lookup here. */
export function shareAvatars(directory:Directory){shared=directory;(globalThis as {__apsBoardAvatars?:Directory}).__apsBoardAvatars=directory;}
const fallback=():Directory=>(globalThis as {__apsBoardAvatars?:Directory}).__apsBoardAvatars??shared;

export function initials(name:string){
 return name.trim().split(/\s+/).slice(0,2).map(part=>Array.from(part)[0]??"").join("").toUpperCase()||"U";
}
export function BoardAvatar({id,name,path,size}:{id:string;name:string;path?:string|null;size?:"small"}){
 const context=useContext(AvatarContext),directory=context.load?context:fallback();
 const source=path??directory.paths?.[id]??null;
 const [url,setUrl]=useState<string|null>(null);
 useEffect(()=>{
  let alive=true;setUrl(null);
  if(source&&directory.load)void directory.load(source,id).then(value=>{if(alive)setUrl(value);}).catch(()=>{/* Initials stay. */});
  return()=>{alive=false;};
 },[source,id,directory.load]);
 return <span className={"bu-avatar"+(size==="small"?" bu-avatar-small":"")} aria-hidden="true">
  {url?<img src={url} alt="" referrerPolicy="no-referrer" onError={()=>setUrl(null)}/>:initials(name)}</span>;
}
