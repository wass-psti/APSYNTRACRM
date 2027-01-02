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

import {
 BoardImportChrome,BoardImportUpload,BoardImportMappingCounts,
 type ImportChromeProps,type ImportUploadProps,type MappingCounts
} from "../../import/ui/BoardImportChrome";

/** Render the reusable import shell without replacing the signed import controller. */
export function mountBoardImportReact(container:HTMLElement){
 const root=createRoot(container);
 let slots:ReturnType<typeof createRoot>[]=[];
 function clearSlots(){for(const slot of slots)slot.unmount();slots=[];}
 return {
  render(props:ImportChromeProps){clearSlots();flushSync(()=>root.render(<BoardImportChrome {...props}/>));},
  upload(container:HTMLElement,props:ImportUploadProps){
   const slot=createRoot(container);slots.push(slot);flushSync(()=>slot.render(<BoardImportUpload {...props}/>));
  },
  counts(container:HTMLElement,props:MappingCounts){
   const slot=createRoot(container);slots.push(slot);flushSync(()=>slot.render(<BoardImportMappingCounts {...props}/>));
  },
  dispose(){clearSlots();root.unmount();}
 };
}

import {SpreadsheetBoardWizard} from "../../import/ui/SpreadsheetBoardWizard";
export function mountSpreadsheetBoardReact(container:HTMLElement,props:React.ComponentProps<typeof SpreadsheetBoardWizard>){
 const root=createRoot(container);
 flushSync(()=>root.render(<SpreadsheetBoardWizard {...props}/>));
 return ()=>root.unmount();
}

import {BoardFileCard,BoardFileViewer,type FileViewerProps} from "../../collaboration/ui/BoardFileViewer";
/** CP-BOARD-FILE-VIEWER-15: the Files column viewer and the card over a file. */
export function mountBoardFileViewerReact(container:HTMLElement,props:FileViewerProps){
 const root=createRoot(container);
 flushSync(()=>root.render(<BoardFileViewer {...props}/>));
 return ()=>root.unmount();
}
export function mountBoardFileCardReact(container:HTMLElement,props:React.ComponentProps<typeof BoardFileCard>){
 const root=createRoot(container);
 const render=(next:React.ComponentProps<typeof BoardFileCard>)=>flushSync(()=>root.render(<BoardFileCard {...next}/>));
 render(props);
 return {render,dispose:()=>root.unmount()};
}

import {BoardDocViewer,type DocViewerProps} from "../../collaboration/ui/BoardDocViewer";
/** CP-BOARD-COLUMN-TYPES-16: a document of a Doc column. */
export function mountBoardDocReact(container:HTMLElement,props:DocViewerProps){
 const root=createRoot(container);
 flushSync(()=>root.render(<BoardDocViewer {...props}/>));
 return ()=>root.unmount();
}

// Share the existing native editor's pure document review with the importer.
export {reviewAuthorSuppliedDoc} from '../../import/spreadsheet-doc-review.ts';
