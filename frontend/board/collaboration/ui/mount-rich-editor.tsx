import { createRoot } from "react-dom/client";
import { BoardUpdateRichEditor, type BoardUpdateRichEditorProps } from "./BoardUpdateRichEditor";
export function mountBoardUpdateRichEditor(container: HTMLElement, options: BoardUpdateRichEditorProps) {
  const root = createRoot(container);
  let disposed = false;
  const render = (disabled: boolean) => {
    if (!disposed) root.render(<BoardUpdateRichEditor {...options} disabled={disabled}/>);
  };
  render(options.disabled);
  return { setDisabled: render, dispose() { if (!disposed) { disposed = true; root.unmount(); } } };
}
