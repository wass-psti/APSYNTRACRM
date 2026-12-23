import React from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { BoardCellEditor, type CellEditorProps } from "./BoardCellEditor";
export function mountBoardInlineReact(
  form: HTMLFormElement,
  props: CellEditorProps,
) {
  const host = createRoot(form);
  flushSync(() => host.render(<BoardCellEditor {...props} />));
  form.dataset.boardInlineReactReady = "true";
  return () => {
    host.unmount();
    delete form.dataset.boardInlineReactReady;
  };
}
