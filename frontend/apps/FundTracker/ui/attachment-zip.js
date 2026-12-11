import {zipSync} from 'fflate';
export function zipFRTAttachmentFiles(files){
 const entries=Object.create(null),seen=new Set();
 for(const file of files){
  const base=String(file.name||'attachment').replace(/[\/\\]/g,'_').replace(/^\.+/,'')||'attachment';
  let name=base,n=2;
  while(seen.has(name))name=n+++'-'+base;
  seen.add(name);entries[name]=new Uint8Array(file.bytes);
 }
 return zipSync(entries,{level:0});
}
