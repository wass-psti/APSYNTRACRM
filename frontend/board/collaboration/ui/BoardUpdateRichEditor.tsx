import "./board-update-rich.css";
import { useEffect, useState } from "react";
import { Extension, Mark, type JSONContent } from "@tiptap/core";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { Bold, Italic, Underline, Strikethrough, Heading2, List, ListOrdered, ListChecks, Quote, Code2, Link2, Minus, Undo2, Redo2, SmilePlus, type LucideIcon } from "lucide-react";
import { BOARD_UPDATE_COLORS, normalizeBoardUpdateDocument, type BoardUpdateDocument } from "./board-update-document";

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
  onMentionTrigger?:()=>void;
  onChange(value: BoardUpdateDocument | null, feedback: string): void;
  onRequestLink?: (apply: (href: string) => boolean) => void;
};
const emptyDocument: JSONContent = { type: "doc", content: [{ type: "paragraph" }] };

/** Mount only when the signed Updates drawer asks for its composer. */
export function BoardUpdateRichEditor({ initialDocument, disabled, autoFocus, replyMode, onMentionTrigger, onChange, onRequestLink }: BoardUpdateRichEditorProps) {
  const [emojiOpen,setEmojiOpen]=useState(false);
  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] }, link: { openOnClick: false, autolink: false } }),
      TaskList, TaskItem.configure({ nested: true }), textColor, alignment
    ],
    content: initialDocument ?? emptyDocument,
    editable: !disabled,
    autofocus: autoFocus ? "end" : false,
    editorProps: {
      attributes: { role: "textbox", "aria-label": replyMode ? "Write a formatted reply" : "Write a formatted update", "aria-multiline": "true" },
      handleTextInput(view,from,to,text){
        if(!onMentionTrigger||text!=="@"||from!==to)return false;
        const position=view.state.doc.resolve(from);
        if(position.parentOffset!==0&&!/\s$/.test(position.parent.textBetween(0,position.parentOffset)))return false;
        onMentionTrigger();
        return true;
      }
    },
    onUpdate({ editor: current }) {
      if (!current.getText().trim()) { onChange(null, ""); return; }
      try { onChange(normalizeBoardUpdateDocument(current.getJSON()), ""); }
      catch (error) { onChange(null, error instanceof Error ? error.message : "Invalid formatted update."); }
    }
  });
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
