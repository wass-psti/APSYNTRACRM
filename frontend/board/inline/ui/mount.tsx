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

import { BoardUpdatesDrawer, type BoardUpdatesProps } from "../../collaboration/ui/BoardUpdatesDrawer";

/** Share the existing lazy Board React runtime instead of adding a second bundle. */
export function mountBoardUpdatesReact(container: HTMLElement, props: BoardUpdatesProps) {
  const root = createRoot(container);
  flushSync(() => root.render(<BoardUpdatesDrawer {...props} />));
  return () => root.unmount();
}

import {BoardUpdateFeed,type FeedProps} from "../../collaboration/ui/BoardUpdateFeed";
export function mountBoardUpdateFeedReact(container:HTMLElement,props:FeedProps){
 const root=createRoot(container);
 flushSync(()=>root.render(<BoardUpdateFeed {...props}/>));
 return ()=>root.unmount();
}
