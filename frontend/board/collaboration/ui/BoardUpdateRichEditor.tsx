import "./board-update-rich.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { Extension, Mark, type JSONContent, type Editor } from "@tiptap/core";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { Bold, Italic, Underline, Strikethrough, Heading2, List, ListOrdered, ListChecks, Quote, Code2, Link2, Minus, Undo2, Redo2, ImagePlus, Table2, Plus, MinusCircle, Trash2, type LucideIcon } from "lucide-react";
import { BOARD_UPDATE_COLORS, BOARD_UPDATE_HIGHLIGHTS, BOARD_UPDATE_FONT_SIZES, BOARD_UPDATE_TABLE_LIMIT, normalizeBoardUpdateDocument, inlineImageKeys, type BoardUpdateDocument } from "./board-update-document";

import {BoardUpdateEmojiPicker} from "./BoardUpdateEmojiPicker";
import {boardUpdateTableExtensions,editUpdateTable,insertUpdateTable,selectedTableSize} from "./BoardUpdateTable";
import {boardInlineImageExtension} from "./BoardInlineImage";
import {INLINE_IMAGE_TYPES,type InlineImageResolver,type InlineImageAttrs} from "./BoardInlineImageDisplay";
const textColor = Mark.create({
  name: "textColor",
  addAttributes() { return { color: { default: null, renderHTML: attrs => ({ "data-bu-color": attrs.color }) } }; },
  parseHTML() { return [{ tag: "span[data-bu-color]", getAttrs: el => BOARD_UPDATE_COLORS.includes(el.getAttribute("data-bu-color") as typeof BOARD_UPDATE_COLORS[number]) ? { color: el.getAttribute("data-bu-color") } : false }]; },
  renderHTML({ HTMLAttributes }) { return ["span", HTMLAttributes, 0]; }
});
const highlight = Mark.create({
  name: "highlight",
  addAttributes() { return { color: { default: null, renderHTML: attrs => ({ "data-bu-highlight": attrs.color }) } }; },
  parseHTML() { return [{ tag: "span[data-bu-highlight]", getAttrs: el => BOARD_UPDATE_HIGHLIGHTS.includes(el.getAttribute("data-bu-highlight") as typeof BOARD_UPDATE_HIGHLIGHTS[number]) ? { color: el.getAttribute("data-bu-highlight") } : false }]; },
  renderHTML({ HTMLAttributes }) { return ["span", HTMLAttributes, 0]; }
});
const textSize = Mark.create({
  name: "textSize",
  addAttributes() { return { size: { default: null, renderHTML: attrs => ({ "data-bu-size": attrs.size }) } }; },
  parseHTML() {
    return [{tag:"span[data-bu-size]",getAttrs:el=>{
      const size=Number(el.getAttribute("data-bu-size"));
      return (BOARD_UPDATE_FONT_SIZES as readonly number[]).includes(size)?{size}:false;
    }}];
  },
  renderHTML({ HTMLAttributes }) { return ["span", HTMLAttributes, 0]; }
});
const alignment = Extension.create({
  name: "boardUpdateAlignment",
  addGlobalAttributes() {
    return [{
      types: ["paragraph", "heading"],
      attributes: {
        textAlign: {
          default: null,
          parseHTML: el => ["center", "right", "justify"].includes(el.getAttribute("data-bu-align") ?? "") ? el.getAttribute("data-bu-align") : null,
          renderHTML: attrs => attrs.textAlign ? { "data-bu-align": attrs.textAlign } : {}
        },
        direction: {
          default: null,
          parseHTML: el => ["ltr","rtl"].includes(el.getAttribute("dir")??"") ? el.getAttribute("dir") : null,
          renderHTML: attrs => attrs.direction ? {dir:attrs.direction} : {}
        }
      }
    }];
  }
});

export type BoardUpdateRichEditorProps = {
  initialDocument?: JSONContent;
  disabled: boolean;
  autoFocus?: boolean;
  replyMode?: boolean;
  textLimit?: number;
  onInsertImages?: (files:File[])=>InlineImageAttrs[];
  resolveInlineImage?:InlineImageResolver;
  onMentionTrigger?:()=>void;
  onChange(value: BoardUpdateDocument | null, feedback: string): void;
  onRequestLink?: (apply: (href: string) => boolean) => void;
};
const emptyDocument: JSONContent = { type: "doc", content: [{ type: "paragraph" }] };

/** Mount only when the signed Updates drawer asks for its composer. */
export function BoardUpdateRichEditor({ initialDocument, disabled, autoFocus, replyMode, textLimit, onMentionTrigger, onChange, onRequestLink, onInsertImages, resolveInlineImage }: BoardUpdateRichEditorProps) {
  const [tableOpen,setTableOpen]=useState(false);
  const [tableRows,setTableRows]=useState(2),[tableColumns,setTableColumns]=useState(2);
  const imageInput=useRef<HTMLInputElement>(null);
  const editorRef=useRef<Editor|null>(null);
  const imagePosition=useRef<{from:number;to:number}|null>(null);
  const insertRef=useRef(onInsertImages);insertRef.current=onInsertImages;
  const resolveRef=useRef(resolveInlineImage);resolveRef.current=resolveInlineImage;
  const inline=useMemo(()=>boardInlineImageExtension(key=>resolveRef.current?.(key)??null),[]);
  const insert=(files:File[],position?:number|{from:number;to:number})=>{
    const editor=editorRef.current;
    if(!insertRef.current||!editor?.isEditable)return false;
    const images=files.filter(file=>INLINE_IMAGE_TYPES.includes(file.type));
    if(!images.length)return false;
    const nodes=insertRef.current(images).map(attrs=>({type:"attachmentImage",attrs:{...attrs,alt:Array.from(attrs.alt.replace(/[\u0000-\u001f\u007f]/g,"")).slice(0,240).join("")}}));
    if(nodes.length){
      // Capture the current editor selection before focus returns from the
      // file picker. insertContentAt keeps the document position explicit.
      const at=position??{from:editor.state.selection.from,to:editor.state.selection.to};
      editor.chain().insertContentAt(at,nodes).focus().run();
    }
    return true;
  };
  const editor = useEditor({
    extensions: [
      StarterKit.configure({ document:false, heading: { levels: [1, 2, 3] }, link: { openOnClick: false, autolink: false } }),
      TaskList, TaskItem.configure({ nested: true }), textColor, highlight, textSize, alignment, inline, ...boardUpdateTableExtensions
    ],
    content: initialDocument ?? emptyDocument,
    editable: !disabled,
    autofocus: autoFocus ? "end" : false,
    editorProps: {
      attributes: { role: "textbox", "aria-label": replyMode ? "Write a formatted reply" : "Write a formatted update", "aria-multiline": "true" },
      handlePaste(view,event){
        const files=Array.from(event.clipboardData?.files??[]);
        if(insert(files,{from:view.state.selection.from,to:view.state.selection.to})){event.preventDefault();return true;}return false;
      },
      handleDrop(view,event,_slice,moved){
        if(moved)return false;
        const files=Array.from(event.dataTransfer?.files??[]);
        const pos=view.posAtCoords({left:event.clientX,top:event.clientY})?.pos;
        if(insert(files,pos)){event.preventDefault();return true;}return false;
      },
      handleTextInput(view,from,to,text){
        if(!onMentionTrigger||text!=="@"||from!==to)return false;
        const position=view.state.doc.resolve(from);
        if(position.parentOffset!==0&&!/\s$/.test(position.parent.textBetween(0,position.parentOffset)))return false;
        onMentionTrigger();
        return true;
      }
    },
    onUpdate({ editor: current }) {
      if (!current.getText().trim()&&!inlineImageKeys(current.getJSON()).length) { onChange(null, ""); return; }
      try { onChange(normalizeBoardUpdateDocument(current.getJSON(), textLimit), ""); }
      catch (error) { onChange(null, error instanceof Error ? error.message : "Invalid formatted update."); }
    }
  });
  editorRef.current=editor;
  useEffect(() => { editor?.setEditable(!disabled); }, [editor, disabled]);
  const active = useEditorState({
    editor,
    selector: ({ editor: current }) => current ? {
      bold: current.isActive("bold"), italic: current.isActive("italic"), underline: current.isActive("underline"),
      strike: current.isActive("strike"), heading: current.isActive("heading", { level: 2 }),
      bulletList: current.isActive("bulletList"), orderedList: current.isActive("orderedList"),
      taskList: current.isActive("taskList"), blockquote: current.isActive("blockquote"),
      codeBlock: current.isActive("codeBlock"), link: current.isActive("link"),
      table: selectedTableSize(current),
      highlight: current.getAttributes("highlight").color??"",
      fontSize: current.getAttributes("textSize").size??"",
      direction: current.getAttributes(current.isActive("heading")?"heading":"paragraph").direction??""
    } : null
  });
  if (!editor) return <p role="status">Loading editor…</p>;
  type Tool = { label: string; icon: LucideIcon; selected?: boolean; action: () => unknown };
  const chain = () => editor.chain().focus();
  const tools: Tool[] = [
    { label: "Bold", icon: Bold, selected: active?.bold, action: () => chain().toggleBold().run() },
    { label: "Italic", icon: Italic, selected: active?.italic, action: () => chain().toggleItalic().run() },
    { label: "Underline", icon: Underline, selected: active?.underline, action: () => chain().toggleUnderline().run() },
    { label: "Strikethrough", icon: Strikethrough, selected: active?.strike, action: () => chain().toggleStrike().run() },
    { label: "Heading", icon: Heading2, selected: active?.heading, action: () => chain().toggleHeading({ level: 2 }).run() },
    { label: "Bulleted list", icon: List, selected: active?.bulletList, action: () => chain().toggleBulletList().run() },
    { label: "Numbered list", icon: ListOrdered, selected: active?.orderedList, action: () => chain().toggleOrderedList().run() },
    { label: "Checklist", icon: ListChecks, selected: active?.taskList, action: () => chain().toggleTaskList().run() },
    { label: "Quote", icon: Quote, selected: active?.blockquote, action: () => chain().toggleBlockquote().run() },
    { label: "Code block", icon: Code2, selected: active?.codeBlock, action: () => chain().toggleCodeBlock().run() },
    { label: "Horizontal line", icon: Minus, action: () => chain().setHorizontalRule().run() },
    { label: "Undo", icon: Undo2, action: () => chain().undo().run() },
    { label: "Redo", icon: Redo2, action: () => chain().redo().run() }
  ];
  if (onRequestLink) tools.splice(10, 0, {
    label: "Link", icon: Link2, selected: active?.link, action: () => onRequestLink(href => {
      try {
        const url = new URL(href);
        if (!["https:", "http:", "mailto:"].includes(url.protocol) || url.username || url.password || /[\u0000-\u0020\u007f]/.test(href)) return false;
        return chain().extendMarkRange("link").setLink({ href }).run();
      } catch { return false; }
    })
  });
  return <div className="bu-rich-editor">
    <div role="toolbar" aria-label="Update formatting" className="bu-rich-toolbar">
      {onInsertImages&&<><input ref={imageInput} type="file" accept={INLINE_IMAGE_TYPES.join(",")} multiple aria-label="Choose inline images" className="bu-sr" tabIndex={-1} disabled={disabled} onChange={e=>{insert(Array.from(e.target.files??[]),imagePosition.current??undefined);imagePosition.current=null;e.target.value="";}}/>
      <button type="button" aria-label="Insert inline image" title="Insert inline image" disabled={disabled} onMouseDown={e=>e.preventDefault()} onClick={()=>{imagePosition.current={from:editor.state.selection.from,to:editor.state.selection.to};imageInput.current?.click();}}><ImagePlus size={17}/></button></>}
      {tools.map(({ label, icon: Icon, selected, action }) => <button key={label} type="button"
        aria-label={label} title={label} aria-pressed={selected} disabled={disabled}
        onMouseDown={event => event.preventDefault()} onClick={action}><Icon aria-hidden="true" size={17}/></button>)}
      <label><span className="bu-tool-label">Color </span><select aria-label="Text color" disabled={disabled} defaultValue="" onChange={event => {
        const color = event.target.value;
        if (color) chain().setMark("textColor", { color }).run();
        else chain().unsetMark("textColor").run();
      }}><option value="">Default</option>{BOARD_UPDATE_COLORS.map(color => <option key={color} value={color}>{color}</option>)}</select></label>
      {textLimit!==5000&&<label><span className="bu-tool-label">Highlight </span><select aria-label="Text highlight" disabled={disabled} value={String(active?.highlight??"")} onChange={event => {
        const color = event.target.value;
        if (color) chain().setMark("highlight", { color }).run();
        else chain().unsetMark("highlight").run();
      }}><option value="">None</option>{BOARD_UPDATE_HIGHLIGHTS.map(color => <option key={color} value={color} data-bu-highlight={color}>{color}</option>)}</select></label>}
      <label><span className="bu-tool-label">Align </span><select aria-label="Text alignment" disabled={disabled} defaultValue="left" onChange={event => {
        const textAlign = event.target.value === "left" ? null : event.target.value;
        chain().updateAttributes("paragraph", { textAlign }).updateAttributes("heading", { textAlign }).run();
      }}><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option><option value="justify">Justify</option></select></label>
      <label><span className="bu-tool-label">Size </span><select aria-label="Font size" disabled={disabled} value={String(active?.fontSize??"")} onChange={event=>{
        const size=Number(event.target.value);
        if(size)chain().setMark("textSize",{size}).run();
        else chain().unsetMark("textSize").run();
      }}><option value="">Default</option>{BOARD_UPDATE_FONT_SIZES.map(size=><option key={size} value={size}>{size}</option>)}</select></label>
      <label><span className="bu-tool-label">Direction </span><select aria-label="Text direction" disabled={disabled} value={active?.direction??""} onChange={event=>{
        const direction=event.target.value||null;
        chain().updateAttributes("paragraph",{direction}).updateAttributes("heading",{direction}).run();
      }}><option value="">Default</option><option value="ltr">Left to right</option><option value="rtl">Right to left</option></select></label>
      <button type="button" aria-label="Table" title="Table" aria-expanded={tableOpen} disabled={disabled||!!active?.table} onMouseDown={e=>e.preventDefault()} onClick={()=>setTableOpen(value=>!value)}><Table2 size={17}/></button>
    </div>
    <BoardUpdateEmojiPicker disabled={disabled} label={replyMode?"Reply emojis":"Update emojis"} choose={emoji=>chain().insertContent(emoji).run()}/>
    {tableOpen&&!active?.table&&<div className="bu-table-tools" role="group" aria-label="Insert table">
      <label>Rows <select aria-label="Table rows" value={tableRows} disabled={disabled} onChange={e=>setTableRows(Number(e.target.value))}>{Array.from({length:BOARD_UPDATE_TABLE_LIMIT},(_,i)=><option key={i+1}>{i+1}</option>)}</select></label>
      <label>Columns <select aria-label="Table columns" value={tableColumns} disabled={disabled} onChange={e=>setTableColumns(Number(e.target.value))}>{Array.from({length:BOARD_UPDATE_TABLE_LIMIT},(_,i)=><option key={i+1}>{i+1}</option>)}</select></label>
      <button className="bu-secondary" type="button" disabled={disabled} onMouseDown={e=>e.preventDefault()} onClick={()=>{if(insertUpdateTable(editor,tableRows,tableColumns))setTableOpen(false);}}>Insert table</button>
    </div>}
    {active?.table&&<div className="bu-table-tools" role="group" aria-label="Table editing">
      <button className="bu-secondary" type="button" disabled={disabled||active.table.rows>=BOARD_UPDATE_TABLE_LIMIT} onMouseDown={e=>e.preventDefault()} aria-label="Add table row" onClick={()=>editUpdateTable(editor,"addRow")}><Plus size={16}/> Row</button>
      <button className="bu-secondary" type="button" disabled={disabled||active.table.columns>=BOARD_UPDATE_TABLE_LIMIT} onMouseDown={e=>e.preventDefault()} aria-label="Add table column" onClick={()=>editUpdateTable(editor,"addColumn")}><Plus size={16}/> Column</button>
      <button className="bu-secondary" type="button" disabled={disabled||active.table.rows<=1} onMouseDown={e=>e.preventDefault()} aria-label="Remove table row" onClick={()=>editUpdateTable(editor,"deleteRow")}><MinusCircle size={16}/> Row</button>
      <button className="bu-secondary" type="button" disabled={disabled||active.table.columns<=1} onMouseDown={e=>e.preventDefault()} aria-label="Remove table column" onClick={()=>editUpdateTable(editor,"deleteColumn")}><MinusCircle size={16}/> Column</button>
      <button className="bu-secondary" type="button" disabled={disabled} onMouseDown={e=>e.preventDefault()} aria-label="Remove table" onClick={()=>editUpdateTable(editor,"deleteTable")}><Trash2 size={16}/> Table</button>
    </div>}
    <EditorContent editor={editor} className="bu-rich-surface"/>
  </div>;
}
