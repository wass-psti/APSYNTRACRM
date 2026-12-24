import { createRoot } from "react-dom/client";
import { useState, useRef } from "react";
import { BoardUpdateRichEditor } from "../../board/collaboration/ui/BoardUpdateRichEditor";
import { BoardUpdateRichContent } from "../../board/collaboration/ui/BoardUpdateRichContent";
import type { BoardUpdateDocument } from "../../board/collaboration/ui/board-update-document";
function Fixture() {
  const [draft, setDraft] = useState<BoardUpdateDocument | null>(null);
  const [feedback, setFeedback] = useState("");
  const images=useRef(new Map<string,File>());
  const resolve=(key:string)=>images.current.get(key)??null;
  return <main style={{maxWidth:560}}>
    <BoardUpdateRichEditor disabled={false} resolveInlineImage={resolve} onInsertImages={files=>files.map(file=>{const fileKey=crypto.randomUUID();images.current.set(fileKey,file);return {fileKey,width:75,alt:file.name};})} onChange={(value, reason) => { setDraft(value); setFeedback(reason); }}/>
    <output id="draft">{JSON.stringify(draft)}</output><output id="feedback">{feedback}</output>
    <section id="preview"><BoardUpdateRichContent resolveImage={resolve} document={draft?.document} body={draft?.plainText ?? ""}/></section>
  </main>;
}
createRoot(document.getElementById("app")!).render(<Fixture/>);
