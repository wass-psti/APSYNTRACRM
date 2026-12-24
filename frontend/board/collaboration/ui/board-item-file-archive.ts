import {zipSync} from "fflate";

export const workspaceArchiveLimit=100*1024*1024;
export type WorkspaceFileBytes={fileName:string;blob:Blob};
/** Keep user filenames without creating archive paths or overwriting duplicates. */
export function safeArchiveName(value:string){
 return value.replace(/[\\/\u0000-\u001f\u007f:]/g,"_").replace(/^\.+/,"").trim()||"attachment";
}
export async function workspaceFileArchive(files:WorkspaceFileBytes[]){
 if(!files.length||files.reduce((sum,file)=>sum+file.blob.size,0)>workspaceArchiveLimit)throw Error("Select a smaller batch (up to 100 MB at a time).");
 const entries:Record<string,Uint8Array>=Object.create(null),used=new Set<string>();
 for(const file of files){
  const base=safeArchiveName(file.fileName);let name=base,number=2;
  while(used.has(name.toLocaleLowerCase()))name=number+++"-"+base;
  used.add(name.toLocaleLowerCase());entries[name]=new Uint8Array(await file.blob.arrayBuffer());
 }
 return zipSync(entries,{level:0});
}
export function saveWorkspaceBlob(blob:Blob,name:string){
 const url=URL.createObjectURL(blob),link=document.createElement("a");
 link.href=url;link.download=safeArchiveName(name);link.rel="noopener";
 try{document.body.append(link);link.click();}
 finally{link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
}
