import {renderAsync} from "docx-preview";
import {unzipSync} from "fflate";

/** CP-BOARD-FILE-VIEWER-15: draws a Word document with its own layout, in the browser.
 * It is drawn inside a shadow root, so its styles never touch the app. Nothing in the
 * document can run: no scripts, embedded pages or fonts, and only web and mail links. */
const LIMIT=20*1024*1024,INFLATED=200*1024*1024;
const PAPER=`:host{display:block}
.apx-docx-wrapper{display:flex;flex-direction:column;align-items:center;gap:14px;background:transparent!important;padding:0!important}
.apx-docx-wrapper>section.apx-docx{margin:0!important;background:#fff;box-shadow:0 1px 6px rgba(0,0,0,.18);color:#000}
a{color:#0563c1}`;
export async function renderBoardDocx(blob:Blob,host:HTMLElement,signal:AbortSignal):Promise<HTMLElement[]>{
 if(!blob.size||blob.size>LIMIT)throw Error("This document is too large to show.");
 const bytes=new Uint8Array(await blob.arrayBuffer());let total=0,parts=0;
 unzipSync(bytes,{filter:file=>{total+=file.originalSize;parts++;return false;}});
 if(!parts||total>INFLATED||parts>5000)throw Error("This document is too large to show.");
 const root=host.shadowRoot??host.attachShadow({mode:"open"}),styles=document.createElement("div"),body=document.createElement("div"),paper=document.createElement("style");
 paper.textContent=PAPER;
 await renderAsync(bytes,body,styles,{className:"apx-docx",inWrapper:true,ignoreFonts:true,renderAltChunks:false,renderComments:false,renderChanges:false,experimental:false,useBase64URL:true,breakPages:true,ignoreLastRenderedPageBreak:false});
 if(signal.aborted)throw Error("Closed.");
 for(const node of [...body.querySelectorAll("script,iframe,object,embed,form,link,meta")])node.remove();
 for(const link of [...body.querySelectorAll("a")]){
  const href=link.getAttribute("href")??"";
  if(href.startsWith("#")){link.removeAttribute("href");continue;}
  if(!/^(?:https?:|mailto:)/i.test(href)){link.removeAttribute("href");continue;}
  link.target="_blank";link.rel="noopener noreferrer";
 }
 for(const node of [...body.querySelectorAll("*")])for(const name of node.getAttributeNames())if(/^on/i.test(name))node.removeAttribute(name);
 root.replaceChildren(styles,paper,body);
 const pages=[...body.querySelectorAll<HTMLElement>("section.apx-docx")];
 if(!pages.length)throw Error("Nothing to show.");
 return pages;
}
