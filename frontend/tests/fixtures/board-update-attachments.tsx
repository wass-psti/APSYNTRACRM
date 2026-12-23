import "../../board/collaboration/ui/board-update-attachments.css";
import {createRoot} from "react-dom/client";
import {useState} from "react";
import {BoardUpdateAttachmentPicker,BoardUpdateAttachmentList,type SelectedUpdateFile} from "../../board/collaboration/ui/BoardUpdateAttachments";
function Fixture(){
 const [files,setFiles]=useState<SelectedUpdateFile[]>([]);
 const [downloads,setDownloads]=useState(0);
 const [fail,setFail]=useState(false);
 return <main>
  <BoardUpdateAttachmentPicker files={files} busy={false} onChoose={chosen=>setFiles(current=>[...current,...chosen.map(file=>({id:crypto.randomUUID(),file,fileName:file.name,mimeType:file.type,sizeBytes:file.size}))])}
   onRemove={id=>setFiles(current=>current.filter(file=>file.id!==id))}/>
  <BoardUpdateAttachmentList files={[{id:"fixture",storagePath:"not-a-live-path",fileName:"Signed proof.pdf",mimeType:"application/pdf",sizeBytes:5120,sha256:"a".repeat(64)}]}
   onDownload={async()=>{if(fail)throw Error("fixture failure");setDownloads(count=>count+1);}}/>
  <button type="button" onClick={()=>setFail(true)}>Fail downloads</button><output id="downloads">{downloads}</output>
 </main>;
}
createRoot(document.getElementById("app")!).render(<Fixture/>);
