import "./board-update-rich.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { Extension, Mark, type JSONContent, type Editor } from "@tiptap/core";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { Bold, Italic, Underline, Strikethrough, Heading2, List, ListOrdered, ListChecks, Quote, Code2, Link2, Minus, Undo2, Redo2, SmilePlus, ImagePlus, type LucideIcon } from "lucide-react";
import { BOARD_UPDATE_COLORS, normalizeBoardUpdateDocument, inlineImageKeys, type BoardUpdateDocument } from "./board-update-document";

import {boardInlineImageExtension} from "./BoardInlineImage";
import {INLINE_IMAGE_TYPES,type InlineImageResolver,type InlineImageAttrs} from "./BoardInlineImageDisplay";
const textColor = Mark.create({
  name: "textColor",
  addAttributes() { return { color: { default: null, renderHTML: attrs => ({ "data-bu-color": attrs.color }) } }; },
  parseHTML() { return [{ tag: "span[data-bu-color]", getAttrs: el => BOARD_UPDATE_COLORS.includes(el.getAttribute("data-bu-color") as typeof BOARD_UPDATE_COLORS[number]) ? { color: el.getAttribute("data-bu-color") } : false }]; },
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
  onInsertImages?: (files:File[])=>InlineImageAttrs[];
  resolveInlineImage?:InlineImageResolver;
  onMentionTrigger?:()=>void;
  onChange(value: BoardUpdateDocument | null, feedback: string): void;
  onRequestLink?: (apply: (href: string) => boolean) => void;
};
const emptyDocument: JSONContent = { type: "doc", content: [{ type: "paragraph" }] };

/** Mount only when the signed Updates drawer asks for its composer. */
export function BoardUpdateRichEditor({ initialDocument, disabled, autoFocus, replyMode, onMentionTrigger, onChange, onRequestLink, onInsertImages, resolveInlineImage }: BoardUpdateRichEditorProps) {
  const [emojiOpen,setEmojiOpen]=useState(false);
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
      StarterKit.configure({ heading: { levels: [1, 2, 3] }, link: { openOnClick: false, autolink: false } }),
      TaskList, TaskItem.configure({ nested: true }), textColor, alignment, inline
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
      try { onChange(normalizeBoardUpdateDocument(current.getJSON()), ""); }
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
      codeBlock: current.isActive("codeBlock"), link: current.isActive("link")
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
      <label>Color <select aria-label="Text color" disabled={disabled} defaultValue="" onChange={event => {
        const color = event.target.value;
        if (color) chain().setMark("textColor", { color }).run();
        else chain().unsetMark("textColor").run();
      }}><option value="">Default</option>{BOARD_UPDATE_COLORS.map(color => <option key={color} value={color}>{color}</option>)}</select></label>
      <label>Align <select aria-label="Text alignment" disabled={disabled} defaultValue="left" onChange={event => {
        const textAlign = event.target.value === "left" ? null : event.target.value;
        chain().updateAttributes("paragraph", { textAlign }).updateAttributes("heading", { textAlign }).run();
      }}><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option><option value="justify">Justify</option></select></label>
    </div>
    {replyMode&&<div className="bu-reply-emoji"><button type="button" className="bu-secondary" disabled={disabled} aria-expanded={emojiOpen} onClick={()=>setEmojiOpen(v=>!v)}><SmilePlus size={16}/> Emoji</button>
      {emojiOpen&&<div role="group" aria-label="Reply emojis">{["😀","👍","❤️","🎉","🙏","✅","😊","👀"].map(emoji=><button className="bu-secondary" type="button" key={emoji} disabled={disabled} onClick={()=>{chain().insertContent(emoji).run();setEmojiOpen(false);}}>{emoji}</button>)}</div>}</div>}
    <EditorContent editor={editor} className="bu-rich-surface"/>
  </div>;
}
