import { createRoot } from "react-dom/client";
import { BoardUpdateRichEditor, type BoardUpdateEditorHandle, type BoardUpdateRichEditorProps } from "./BoardUpdateRichEditor";
import "./board-file-viewer.css";
import "./board-doc.css";
export function mountBoardUpdateRichEditor(container: HTMLElement, options: BoardUpdateRichEditorProps) {
  const root = createRoot(container);
  let disposed = false;
  let handle: BoardUpdateEditorHandle | null = null;
  const ready = (value: BoardUpdateEditorHandle) => { handle = value; options.onReady?.(value); };
  const render = (disabled: boolean) => {
    if (!disposed) root.render(<BoardUpdateRichEditor {...options} onReady={ready} disabled={disabled}/>);
  };
  render(options.disabled);
  return {
    setDisabled: render,
    openMentions() { handle?.openMentions(); },
    insertText(text: string) { handle?.insertText(text); },
    insertImages() { handle?.insertImages(); },
    focus() { handle?.focus(); },
    dispose() { if (!disposed) { disposed = true; root.unmount(); } }
  };
}
