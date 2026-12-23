import { createRoot } from "react-dom/client";
import { useState } from "react";
import { BoardUpdateRichEditor } from "../../board/collaboration/ui/BoardUpdateRichEditor";
import { BoardUpdateRichContent } from "../../board/collaboration/ui/BoardUpdateRichContent";
import type { BoardUpdateDocument } from "../../board/collaboration/ui/board-update-document";
function Fixture() {
  const [draft, setDraft] = useState<BoardUpdateDocument | null>(null);
  const [feedback, setFeedback] = useState("");
  return <main>
    <BoardUpdateRichEditor disabled={false} onChange={(value, reason) => { setDraft(value); setFeedback(reason); }}/>
    <output id="draft">{JSON.stringify(draft)}</output><output id="feedback">{feedback}</output>
    <section id="preview"><BoardUpdateRichContent document={draft?.document} body={draft?.plainText ?? ""}/></section>
  </main>;
}
createRoot(document.getElementById("app")!).render(<Fixture/>);
