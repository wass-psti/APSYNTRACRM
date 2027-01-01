import "./board-update-rich.css";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Extension, Mark, type JSONContent, type Editor } from "@tiptap/core";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { AlignCenter, AlignJustify, AlignLeft, AlignRight, Ban, Bold, Check, Code2, Heading1, Heading2, Heading3, ImagePlus, Italic, Link, List, ListOrdered, Minus, MinusCircle, PilcrowLeft, PilcrowRight, Pilcrow, ArrowRightLeft, Plus, Quote, Strikethrough, Trash2, Underline, type LucideIcon } from "lucide-react";
import { BOARD_UPDATE_COLORS, BOARD_UPDATE_HIGHLIGHTS, BOARD_UPDATE_FONT_SIZES, BOARD_UPDATE_TABLE_LIMIT, normalizeBoardDoc, normalizeBoardUpdateDocument, inlineImageKeys, type BoardUpdateDocument } from "./board-update-document";

import {BoardUpdateEmojiPicker} from "./BoardUpdateEmojiPicker";
import {boardUpdateTableExtensions,editUpdateTable,insertUpdateTable,selectedTableSize} from "./BoardUpdateTable";
import {boardInlineImageExtension} from "./BoardInlineImage";
import {BoardMentionList,mentionKeys,mentionMatch,mentionNode,type MentionMatch,type MentionSource} from "./BoardUpdateMentionInput";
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

export type BoardUpdateEditorHandle = {
  /** Types "@" at the caret, which opens the people list. */
  openMentions(): void;
  insertText(text: string): void;
  insertImages(): void;
  focus(): void;
};
export type BoardUpdateRichEditorProps = {
  initialDocument?: JSONContent;
  disabled: boolean;
  autoFocus?: boolean;
  replyMode?: boolean;
  textLimit?: number;
  /** A document of a Doc column: long text, and every change is reported, empty included. */
  doc?: boolean;
  /** The surrounding composer shows its own @, attach and emoji buttons. */
  externalTools?: boolean;
  onReady?: (handle: BoardUpdateEditorHandle) => void;
  onInsertImages?: (files:File[])=>InlineImageAttrs[];
  resolveInlineImage?:InlineImageResolver;
  /** People with access to this board. Mentions are then written inline. */
  loadMentions?: ()=>Promise<MentionSource>;
  onMentionTrigger?:()=>void;
  onChange(value: BoardUpdateDocument | null, feedback: string): void;
  onRequestLink?: (apply: (href: string) => boolean) => void;
};
const emptyDocument: JSONContent = { type: "doc", content: [{ type: "paragraph" }] };
const COLOR_NAMES: Record<string,string> = { gray: "Gray", red: "Red", orange: "Orange", green: "Green", blue: "Blue", purple: "Purple" };

export function safeUpdateLink(value: string): string | null {
  const text = value.trim();
  const href = /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text) ? "mailto:" + text : "https://" + text;
  try {
    const url = new URL(href);
    if (!text || !["https:", "http:", "mailto:"].includes(url.protocol) || url.username || url.password || /[\u0000-\u0020\u007f]/.test(href) ||
      (url.protocol !== "mailto:" && !/^https?:\/\/[^/?#]+/i.test(href))) return null;
    return href;
  } catch { return null; }
}

/** Toolbar glyphs that Lucide does not draw as the reference does (CP-BOARD-POLISH-03). */
type Glyph=(props:{size?:number;"aria-hidden"?:boolean|"true"})=>ReactNode;
const TextColorGlyph:Glyph=({size=17})=><svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" data-aps-dark-skip=""><rect x="3" y="3" width="18" height="18" rx="2.5" fill="currentColor"/><path d="M8.2 17 12 7l3.8 10M9.6 13.4h4.8" fill="none" stroke="var(--bu-glyph-on, #fff)" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"/></svg>;
const FontSizeGlyph:Glyph=({size=17})=><svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" data-aps-dark-skip=""><path d="M3 19 8.5 5 14 19M5 14.5h7"/><path d="M19 4v16M16.5 6.5 19 4l2.5 2.5M16.5 17.5 19 20l2.5-2.5"/></svg>;
const TableGlyph:Glyph=({size=17})=><svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" data-aps-dark-skip=""><path d="M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4H3z" fill="currentColor"/><rect x="3" y="3" width="18" height="18" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8"/><path d="M3 15h18M9 9v12M15 9v12" stroke="currentColor" strokeWidth="1.8"/></svg>;
const ChecklistGlyph:Glyph=({size=17})=><svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" data-aps-dark-skip=""><circle cx="12" cy="12" r="10" fill="currentColor"/><path d="m7.5 12.3 3 3 6-6.3" fill="none" stroke="var(--bu-glyph-on, #fff)" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round"/></svg>;

/** One toolbar button with a small panel under it, as in the reference. */
function ToolMenu({ name, label, icon, open, setOpen, disabled, pressed, wide, children }: {
  name: string; label: string; icon: ReactNode; open: string; setOpen: (name: string) => void; disabled: boolean; pressed?: boolean; wide?: boolean; children: ReactNode;
}) {
  const holder = useRef<HTMLSpanElement>(null), shown = open === name;
  useEffect(() => {
    if (!shown) return;
    const away = (event: PointerEvent) => { if (!holder.current?.contains(event.target as Node)) setOpen(""); };
    const keys = (event: KeyboardEvent) => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); setOpen(""); holder.current?.querySelector("button")?.focus(); } };
    document.addEventListener("pointerdown", away, true); document.addEventListener("keydown", keys, true);
    return () => { document.removeEventListener("pointerdown", away, true); document.removeEventListener("keydown", keys, true); };
  }, [shown]);
  return <span className="bu-tool-menu" ref={holder}>
    <button type="button" aria-label={label} title={label} aria-haspopup="true" aria-expanded={shown} aria-pressed={pressed} disabled={disabled}
      onMouseDown={event => event.preventDefault()} onClick={() => setOpen(shown ? "" : name)}>{icon}</button>
    {shown && <div className={"bu-tool-panel" + (wide ? " bu-tool-panel-wide" : "")} role="group" aria-label={label} data-aps-dark-skip="">{children}</div>}
  </span>;
}

/** Mount only when the signed Updates drawer asks for its composer. */
export function BoardUpdateRichEditor({ initialDocument, disabled, autoFocus, replyMode, textLimit, doc, externalTools, onReady, loadMentions, onMentionTrigger, onChange, onInsertImages, resolveInlineImage }: BoardUpdateRichEditorProps) {
  const [menu,setMenu]=useState("");
  const [colorTab,setColorTab]=useState<"text"|"highlight">("text");
  const [link,setLink]=useState(""),[linkError,setLinkError]=useState("");
  const [grid,setGrid]=useState({rows:0,columns:0});
  const [match,setMatch]=useState<MentionMatch|null>(null),[people,setPeople]=useState<MentionSource|null|"error">(null);
  const dismissed=useRef<number|null>(null),asked=useRef(false),alive=useRef(true);
  const mentionHandler=useRef<((event:KeyboardEvent)=>boolean)|null>(null);
  const loadRef=useRef(loadMentions);loadRef.current=loadMentions;
  const imageInput=useRef<HTMLInputElement>(null);
  const editorRef=useRef<Editor|null>(null);
  const imagePosition=useRef<{from:number;to:number}|null>(null);
  const insertRef=useRef(onInsertImages);insertRef.current=onInsertImages;
  const resolveRef=useRef(resolveInlineImage);resolveRef.current=resolveInlineImage;
  const inline=useMemo(()=>boardInlineImageExtension(key=>resolveRef.current?.(key)??null),[]);
  const keys=useMemo(()=>mentionKeys(mentionHandler),[]);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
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
  const trackMention=(current:Editor)=>{
    if(!loadRef.current)return;
    const next=current.isFocused?mentionMatch(current):null;
    if(!next){dismissed.current=null;setMatch(null);return;}
    if(dismissed.current===next.from){setMatch(null);return;}
    setMatch(next);
    if(!asked.current){
      asked.current=true;
      void loadRef.current().then(value=>{if(alive.current)setPeople(value);}).catch(()=>{asked.current=false;if(alive.current)setPeople("error");});
    }
  };
  const editor = useEditor({
    extensions: [
      StarterKit.configure({ document:false, heading: { levels: [1, 2, 3] }, link: { openOnClick: false, autolink: false } }),
      TaskList, TaskItem.configure({ nested: true }), textColor, highlight, textSize, alignment, inline, mentionNode, keys, ...boardUpdateTableExtensions
    ],
    content: initialDocument ?? emptyDocument,
    editable: !disabled,
    autofocus: autoFocus ? "end" : false,
    editorProps: {
      attributes: { role: "textbox", "aria-label": doc ? "Document text" : externalTools ? replyMode ? "Write a reply" : "Write an update" : replyMode ? "Write a formatted reply" : "Write a formatted update", "aria-multiline": "true" },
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
        if(loadRef.current||!onMentionTrigger||text!=="@"||from!==to)return false;
        const position=view.state.doc.resolve(from);
        if(position.parentOffset!==0&&!/\s$/.test(position.parent.textBetween(0,position.parentOffset)))return false;
        onMentionTrigger();
        return true;
      }
    },
    onUpdate({ editor: current }) {
      trackMention(current);
      if (doc) {
        try { onChange(normalizeBoardDoc(current.getJSON()), ""); } catch (error) { onChange(null, error instanceof Error ? error.message : "This text cannot be saved."); }
        return;
      }
      if (!current.getText().trim()&&!inlineImageKeys(current.getJSON()).length) { onChange(null, ""); return; }
      try { onChange(normalizeBoardUpdateDocument(current.getJSON(), textLimit), ""); }
      catch (error) { onChange(null, error instanceof Error ? error.message : "Invalid formatted update."); }
    },
    onSelectionUpdate({editor:current}){trackMention(current);},
    onBlur(){setMatch(null);}
  });
  editorRef.current=editor;
  useEffect(() => { editor?.setEditable(!disabled); if(disabled){setMenu("");setMatch(null);} }, [editor, disabled]);
  useEffect(()=>{
    if(!editor||!onReady)return;
    onReady({
      focus:()=>{editor.commands.focus();},
      insertText:text=>{editor.chain().focus().insertContent({type:"text",text}).run();},
      insertImages:()=>{imagePosition.current={from:editor.state.selection.from,to:editor.state.selection.to};imageInput.current?.click();},
      openMentions:()=>{
        const {$from}=editor.state.selection,before=$from.parent.textBetween(0,$from.parentOffset,undefined,"\ufffc");
        dismissed.current=null;
        editor.chain().focus().insertContent({type:"text",text:before&&!/\s$/.test(before)?" @":"@"}).run();
        trackMention(editor);
      }
    });
  },[editor]);
  const active = useEditorState({
    editor,
    selector: ({ editor: current }) => current ? {
      bold: current.isActive("bold"), italic: current.isActive("italic"), underline: current.isActive("underline"),
      strike: current.isActive("strike"), heading: Number(current.isActive("heading") ? current.getAttributes("heading").level : 0),
      bulletList: current.isActive("bulletList"), orderedList: current.isActive("orderedList"),
      taskList: current.isActive("taskList"), blockquote: current.isActive("blockquote"),
      codeBlock: current.isActive("codeBlock"), link: String(current.getAttributes("link").href ?? ""),
      table: selectedTableSize(current),
      color: String(current.getAttributes("textColor").color ?? ""),
      highlight: String(current.getAttributes("highlight").color ?? ""),
      fontSize: Number(current.getAttributes("textSize").size ?? 0),
      align: String(current.getAttributes(current.isActive("heading") ? "heading" : "paragraph").textAlign ?? "left"),
      direction: String(current.getAttributes(current.isActive("heading") ? "heading" : "paragraph").direction ?? "")
    } : null
  });
  if (!editor) return <p role="status">Loading editor…</p>;
  const chain = () => editor.chain().focus();
  const hold = { onMouseDown: (event: React.MouseEvent) => event.preventDefault() };
  const pick = (action: () => unknown) => () => { action(); setMenu(""); };
  const tool = (label: string, Icon: LucideIcon | Glyph, action: () => unknown, pressed?: boolean) =>
    <button type="button" aria-label={label} title={label} aria-pressed={pressed} disabled={disabled} {...hold} onClick={action}><Icon aria-hidden="true" size={17}/></button>;
  const row = (label: string, icon: ReactNode, action: () => unknown, selected?: boolean) =>
    <button type="button" className="bu-tool-row" aria-pressed={selected} disabled={disabled} {...hold} onClick={pick(action)}>{icon}<span>{label}</span>{selected && <Check size={14} aria-hidden="true"/>}</button>;
  const setBlock = (attribute: "textAlign" | "direction", value: string | null) =>
    chain().updateAttributes("paragraph", { [attribute]: value }).updateAttributes("heading", { [attribute]: value }).run();
  const paragraph = () => chain().clearNodes().run();
  const applyLink = () => {
    const href = safeUpdateLink(link);
    if (!href) { setLinkError("Enter a valid web or email address."); return; }
    if (editor.state.selection.empty && !active?.link) chain().insertContent({ type: "text", text: link.trim(), marks: [{ type: "link", attrs: { href } }] }).run();
    else chain().extendMarkRange("link").setLink({ href }).run();
    setMenu("");
  };
  const alignIcon = { left: AlignLeft, center: AlignCenter, right: AlignRight, justify: AlignJustify }[active?.align as "left"] ?? AlignLeft;
  const AlignIcon = alignIcon;
  const menuProps = { open: menu, setOpen: (name: string) => { if (name === "link") { setLink(active?.link ?? ""); setLinkError(""); } if (name === "table") setGrid({ rows: 0, columns: 0 }); setMenu(name); }, disabled };
  return <div className="bu-rich-editor">
    <div role="toolbar" aria-label="Update formatting" className="bu-rich-toolbar">
      <ToolMenu name="style" label="Text style" icon={<Pilcrow size={17} aria-hidden="true"/>} {...menuProps}>
        {row("Normal text", <Pilcrow size={16} aria-hidden="true"/>, paragraph, !active?.heading && !active?.blockquote && !active?.codeBlock)}
        {row("Large header", <Heading1 size={16} aria-hidden="true"/>, () => chain().clearNodes().setHeading({ level: 1 }).run(), active?.heading === 1)}
        {row("Header", <Heading2 size={16} aria-hidden="true"/>, () => chain().clearNodes().setHeading({ level: 2 }).run(), active?.heading === 2)}
        {row("Small header", <Heading3 size={16} aria-hidden="true"/>, () => chain().clearNodes().setHeading({ level: 3 }).run(), active?.heading === 3)}
        {row("Quote", <Quote size={16} aria-hidden="true"/>, () => chain().toggleBlockquote().run(), active?.blockquote)}
        {row("Code", <Code2 size={16} aria-hidden="true"/>, () => chain().toggleCodeBlock().run(), active?.codeBlock)}
      </ToolMenu>
      {tool("Bold", Bold, () => chain().toggleBold().run(), active?.bold)}
      {tool("Italic", Italic, () => chain().toggleItalic().run(), active?.italic)}
      {tool("Underline", Underline, () => chain().toggleUnderline().run(), active?.underline)}
      {tool("Strikethrough", Strikethrough, () => chain().toggleStrike().run(), active?.strike)}
      <ToolMenu name="color" label="Text color" icon={<TextColorGlyph size={17}/>} pressed={!!active?.color || !!active?.highlight} wide {...menuProps}>
        <div className="bu-color-tabs" role="tablist" aria-label="Color type">
          <button type="button" role="tab" aria-selected={colorTab === "text"} {...hold} onClick={() => setColorTab("text")}>Text</button>
          {textLimit !== 5000 && <button type="button" role="tab" aria-selected={colorTab === "highlight"} {...hold} onClick={() => setColorTab("highlight")}>Highlight</button>}
        </div>
        {colorTab === "text" || textLimit === 5000
          ? <div className="bu-swatches bu-swatches-text">{BOARD_UPDATE_COLORS.map(color => <button type="button" key={color} aria-label={COLOR_NAMES[color] + " text"} title={COLOR_NAMES[color]} aria-pressed={active?.color === color} data-bu-swatch={color} {...hold} onClick={pick(() => chain().setMark("textColor", { color }).run())}/>)}</div>
          : <div className="bu-swatches">{BOARD_UPDATE_HIGHLIGHTS.map(color => <button type="button" key={color} aria-label={"Highlight " + color} aria-pressed={active?.highlight === color} data-bu-highlight={color} {...hold} onClick={pick(() => chain().setMark("highlight", { color }).run())}/>)}</div>}
        <button type="button" className="bu-tool-row" {...hold} onClick={pick(() => chain().unsetMark(colorTab === "text" ? "textColor" : "highlight").run())}><Ban size={15} aria-hidden="true"/><span>None</span></button>
      </ToolMenu>
      <ToolMenu name="size" label="Font size" icon={<FontSizeGlyph size={17}/>} pressed={!!active?.fontSize} {...menuProps}>
        {row("Default", null, () => chain().unsetMark("textSize").run(), !active?.fontSize)}
        {BOARD_UPDATE_FONT_SIZES.map(size => <button type="button" key={size} className="bu-tool-row" aria-pressed={active?.fontSize === size} {...hold} onClick={pick(() => chain().setMark("textSize", { size }).run())}><span>{size} px</span>{active?.fontSize === size && <Check size={14} aria-hidden="true"/>}</button>)}
      </ToolMenu>
      <span className="bu-tool-gap" aria-hidden="true"/>
      {tool("Numbered list", ListOrdered, () => chain().toggleOrderedList().run(), active?.orderedList)}
      {tool("Bulleted list", List, () => chain().toggleBulletList().run(), active?.bulletList)}
      <span className="bu-tool-gap" aria-hidden="true"/>
      <ToolMenu name="table" label="Table" icon={<TableGlyph size={17}/>} pressed={!!active?.table} wide {...menuProps}>
        {active?.table ? <>
          <button type="button" className="bu-tool-row" disabled={active.table.rows >= BOARD_UPDATE_TABLE_LIMIT} {...hold} onClick={pick(() => editUpdateTable(editor, "addRow"))}><Plus size={15} aria-hidden="true"/><span>Add row</span></button>
          <button type="button" className="bu-tool-row" disabled={active.table.columns >= BOARD_UPDATE_TABLE_LIMIT} {...hold} onClick={pick(() => editUpdateTable(editor, "addColumn"))}><Plus size={15} aria-hidden="true"/><span>Add column</span></button>
          <button type="button" className="bu-tool-row" disabled={active.table.rows <= 1} {...hold} onClick={pick(() => editUpdateTable(editor, "deleteRow"))}><MinusCircle size={15} aria-hidden="true"/><span>Remove row</span></button>
          <button type="button" className="bu-tool-row" disabled={active.table.columns <= 1} {...hold} onClick={pick(() => editUpdateTable(editor, "deleteColumn"))}><MinusCircle size={15} aria-hidden="true"/><span>Remove column</span></button>
          <button type="button" className="bu-tool-row" {...hold} onClick={pick(() => editUpdateTable(editor, "deleteTable"))}><Trash2 size={15} aria-hidden="true"/><span>Remove table</span></button>
        </> : <>
          <p className="bu-table-size" role="status">{grid.rows ? grid.columns + " × " + grid.rows : "Insert table"}</p>
          <div className="bu-table-grid">{Array.from({ length: 36 }, (_, index) => {
            const rows = Math.floor(index / 6) + 1, columns = index % 6 + 1;
            return <button type="button" key={index} aria-label={"Insert table, " + columns + " columns by " + rows + " rows"} data-on={rows <= grid.rows && columns <= grid.columns || undefined}
              onMouseEnter={() => setGrid({ rows, columns })} onFocus={() => setGrid({ rows, columns })} {...hold} onClick={pick(() => insertUpdateTable(editor, rows, columns))}/>;
          })}</div>
        </>}
      </ToolMenu>
      <ToolMenu name="link" label="Link" icon={<Link size={17} aria-hidden="true"/>} pressed={!!active?.link} wide {...menuProps}>
        <label className="bu-link-field">Link address<input type="text" inputMode="url" autoFocus value={link} maxLength={2048} placeholder="https://" onChange={event => { setLink(event.target.value); setLinkError(""); }}
          onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); event.stopPropagation(); applyLink(); } }}/></label>
        {linkError && <p role="alert">{linkError}</p>}
        <div className="bu-link-actions">{active?.link && <button type="button" className="bu-secondary" {...hold} onClick={pick(() => chain().extendMarkRange("link").unsetLink().run())}>Remove link</button>}
          <button type="button" className="bu-primary" disabled={!link.trim()} {...hold} onClick={applyLink}>Apply</button></div>
      </ToolMenu>
      <ToolMenu name="align" label="Align" icon={<AlignIcon size={17} aria-hidden="true"/>} {...menuProps}>
        {row("Left", <AlignLeft size={16} aria-hidden="true"/>, () => setBlock("textAlign", null), active?.align === "left")}
        {row("Center", <AlignCenter size={16} aria-hidden="true"/>, () => setBlock("textAlign", "center"), active?.align === "center")}
        {row("Right", <AlignRight size={16} aria-hidden="true"/>, () => setBlock("textAlign", "right"), active?.align === "right")}
        {row("Justify", <AlignJustify size={16} aria-hidden="true"/>, () => setBlock("textAlign", "justify"), active?.align === "justify")}
      </ToolMenu>
      {tool("Line", Minus, () => chain().setHorizontalRule().run())}
      <ToolMenu name="direction" label="Text direction" icon={<ArrowRightLeft size={17} aria-hidden="true"/>} {...menuProps}>
        {row("Left to Right", <PilcrowRight size={16} aria-hidden="true"/>, () => setBlock("direction", active?.direction === "ltr" ? null : "ltr"), active?.direction !== "rtl")}
        {row("Right to Left", <PilcrowLeft size={16} aria-hidden="true"/>, () => setBlock("direction", "rtl"), active?.direction === "rtl")}
      </ToolMenu>
      {tool("Checklist", ChecklistGlyph, () => chain().toggleTaskList().run(), active?.taskList)}
      {onInsertImages&&<input ref={imageInput} type="file" accept={INLINE_IMAGE_TYPES.join(",")} multiple aria-label="Choose inline images" className="bu-sr" tabIndex={-1} disabled={disabled} onChange={e=>{insert(Array.from(e.target.files??[]),imagePosition.current??undefined);imagePosition.current=null;e.target.value="";}}/>}
      {onInsertImages&&!externalTools&&tool("Insert inline image",ImagePlus,()=>{imagePosition.current={from:editor.state.selection.from,to:editor.state.selection.to};imageInput.current?.click();})}
      {doc&&<BoardUpdateEmojiPicker disabled={disabled} label="Emojis" choose={emoji=>chain().insertContent(emoji).run()}/>}
    </div>
    {!externalTools&&!doc&&<BoardUpdateEmojiPicker disabled={disabled} label={replyMode?"Reply emojis":"Update emojis"} choose={emoji=>chain().insertContent(emoji).run()}/>}
    {/* The dark theme adapter must not add classes here: the editor would undo them, endlessly. */}
    <EditorContent editor={editor} className="bu-rich-surface" data-aps-dark-skip=""/>
    {match&&!disabled&&<BoardMentionList editor={editor} match={match} source={people} handler={mentionHandler} close={()=>{dismissed.current=match.from;setMatch(null);}}/>}
  </div>;
}
