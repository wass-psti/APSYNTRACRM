import {useRef,useState,type PointerEvent} from "react";
import {Node} from "@tiptap/core";
import {NodeViewWrapper,ReactNodeViewRenderer,type NodeViewProps} from "@tiptap/react";
import {GripVertical,X,ImageOff,ArrowLeft,ArrowRight} from "lucide-react";
import {useImageURL,type InlineImageAttrs,type InlineImageResolver} from "./BoardInlineImageDisplay";
function InlineImageView({node,extension,updateAttributes,deleteNode,editor,selected,getPos}:NodeViewProps){
 const attrs=node.attrs as InlineImageAttrs;
 const resolve=extension.options.resolve as InlineImageResolver|undefined;
 const {url,failed,setFailed}=useImageURL(attrs.fileKey,resolve,true);
 const wrapper=useRef<HTMLSpanElement>(null);
 const [draftWidth,setDraftWidth]=useState<number|null>(null),drag=useRef<{x:number;start:number;parent:number}|null>(null);
 const width=draftWidth??attrs.width;
 const [moving,setMoving]=useState(false),moveActive=useRef(false);
 const change=(value:number)=>{if(editor.isEditable)updateAttributes({width:Math.max(25,Math.min(100,Math.round(value)))});};
 function reposition(direction:-1|1){
  if(!editor.isEditable)return;
  const pos=getPos();if(typeof pos!=="number")return;
  editor.commands.command(({tr,dispatch})=>{
   const current=tr.doc.resolve(pos),offset=current.parentOffset;
   if(direction<0&&offset===0||direction>0&&offset+node.nodeSize>=current.parent.content.size)return false;
   const before=current.nodeBefore,after=tr.doc.resolve(pos+node.nodeSize).nodeAfter;
   const neighbor=direction<0?before:after;
   if(!neighbor)return false;
   const distance=neighbor.isText?(direction<0?Array.from(neighbor.text??"").at(-1):Array.from(neighbor.text??"")[0])?.length??1:neighbor.nodeSize;
   if(dispatch)tr.delete(pos,pos+node.nodeSize).insert(pos+direction*distance,node);
   return true;
  });
 }
 function beginMove(event:PointerEvent<HTMLSpanElement>){
  if(!editor.isEditable)return;
  event.preventDefault();event.stopPropagation();
  event.currentTarget.setPointerCapture(event.pointerId);moveActive.current=true;setMoving(true);
 }
 function endMove(event:PointerEvent<HTMLSpanElement>){
  if(!moveActive.current)return;event.preventDefault();event.stopPropagation();moveActive.current=false;setMoving(false);
  if(!editor.isEditable)return;
  const source=getPos(),target=editor.view.posAtCoords({left:event.clientX,top:event.clientY})?.pos;
  if(typeof source!=="number"||target==null||target>=source&&target<=source+node.nodeSize)return;
  editor.commands.command(({tr,dispatch})=>{
   const destination=tr.doc.resolve(target);
   if(!destination.parent.isTextblock||!destination.parent.canReplaceWith(destination.index(),destination.index(),node.type))return false;
   if(dispatch){tr.delete(source,source+node.nodeSize);tr.insert(tr.mapping.map(target),node);}
   return true;
  });
 }
 function start(event:PointerEvent<HTMLButtonElement>){
  if(!editor.isEditable||!wrapper.current)return;event.preventDefault();event.stopPropagation();
  const parent=wrapper.current.closest("p,h1,h2,h3")?.getBoundingClientRect().width??0;
  if(!parent)return;drag.current={x:event.clientX,start:attrs.width,parent};event.currentTarget.setPointerCapture(event.pointerId);
 }
 function move(event:PointerEvent<HTMLButtonElement>){
  const state=drag.current;if(!state)return;event.preventDefault();setDraftWidth(Math.max(25,Math.min(100,Math.round(state.start+(event.clientX-state.x)*100/state.parent))));
 }
 function finish(event:PointerEvent<HTMLButtonElement>){
  const state=drag.current;if(!state)return;event.preventDefault();event.stopPropagation();drag.current=null;
  change(state.start+(event.clientX-state.x)*100/state.parent);setDraftWidth(null);
 }
 return <NodeViewWrapper as="span" className={"bu-inline-image bu-inline-image-editor"+(selected?" is-selected":"")+(moving?" is-moving":"")} ref={wrapper} style={{width:width+"%"}} data-inline-image={attrs.fileKey} contentEditable={false}>
  {url&&!failed?<img src={url} alt={attrs.alt||"Inline image"} draggable={false} onError={()=>setFailed(true)}/>:<span className="bu-inline-image-placeholder"><ImageOff size={17}/>{attrs.alt||"Image"}</span>}
  {editor.isEditable&&<span className="bu-inline-image-tools" contentEditable={false} onMouseDown={event=>{event.preventDefault();event.stopPropagation();}}>
   <span className="bu-inline-grip" data-drag-handle draggable={false} title="Drag inline image" aria-label="Drag inline image" onPointerDown={beginMove} onPointerUp={endMove} onPointerCancel={()=>{moveActive.current=false;setMoving(false);}}><GripVertical size={16}/></span>
   <button type="button" aria-label="Shrink inline image" disabled={attrs.width<=25} onClick={()=>change(attrs.width-10)}>−</button>
   <span aria-label="Image width">{width}%</span>
   <button type="button" aria-label="Enlarge inline image" disabled={attrs.width>=100} onClick={()=>change(attrs.width+10)}>+</button>
   <button type="button" aria-label="Move image earlier" onClick={()=>reposition(-1)}><ArrowLeft size={14}/></button>
   <button type="button" aria-label="Move image later" onClick={()=>reposition(1)}><ArrowRight size={14}/></button>
   <button type="button" aria-label="Remove inline image" onClick={()=>{if(editor.isEditable)deleteNode();}}><X size={14}/></button>
   <button className="bu-inline-resize" type="button" aria-label="Drag to resize inline image" onPointerDown={start} onPointerMove={move} onPointerUp={finish} onPointerCancel={()=>{drag.current=null;setDraftWidth(null);}}>↔</button>
  </span>}
 </NodeViewWrapper>;
}
export function boardInlineImageExtension(resolve?:InlineImageResolver){
 return Node.create({
  name:"attachmentImage",inline:true,group:"inline",atom:true,selectable:true,draggable:false,
  addOptions(){return {resolve};},
  addAttributes(){return {fileKey:{default:null},width:{default:75},alt:{default:""}};},
  // Never interpret an external image src, raw HTML or data URL as an attachment.
  parseHTML(){return [];},
  renderHTML({node}){return ["span",{"data-board-inline-image":node.attrs.fileKey},"[Image]"];},
  renderText(){return "[Image]";},
  addNodeView(){return ReactNodeViewRenderer(InlineImageView,{as:"span",stopEvent:({event})=>event.target instanceof Element&&!!event.target.closest(".bu-inline-image-tools")});}
 });
}
