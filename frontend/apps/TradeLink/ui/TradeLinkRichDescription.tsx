import {
  useEffect, useId, useLayoutEffect, useRef, useState,
  type ComponentProps, type KeyboardEvent, type ReactNode
} from "react";
import { Extension, Mark, mergeAttributes, type Editor } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import { ListItem as BaseListItem } from "@tiptap/extension-list";
import StarterKit from "@tiptap/starter-kit";
import {
  AlignCenter, AlignJustify, AlignLeft, AlignRight, Baseline, Bold, Heading1, Heading2,
  Italic, List, ListOrdered, Maximize2, Minimize2, Redo2, RemoveFormatting,
  Strikethrough, Underline, Undo2, type LucideIcon
} from "lucide-react";
import {
  RICH_ALIGNMENTS, RICH_COLORS, tradeLinkDescriptionFromDoc, tradeLinkDescriptionToDoc,
  tradeLinkPlainDescription
} from "../../../tradelink/rich-description.js";
import { transformPastedHtml } from "./rich-paste";

const colorIds = RICH_COLORS.map(([id]) => id);

/** Colour and alignment use attributes, not inline styles: the CSP forbids those. */
const TextColor = Mark.create({
  name: "textColor",
  addAttributes() {
    return {
      color: {
        default: null,
        parseHTML: element => element.getAttribute("data-tl-color"),
        renderHTML: attributes => ({ "data-tl-color": attributes.color })
      }
    };
  },
  parseHTML() {
    return [{
      tag: "span[data-tl-color]",
      getAttrs: element => colorIds.includes(element.getAttribute("data-tl-color") || "") && null
    }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["span", mergeAttributes(HTMLAttributes), 0];
  }
});

const Alignment = Extension.create({
  name: "alignment",
  addGlobalAttributes() {
    return [{
      types: ["paragraph", "heading"],
      attributes: {
        textAlign: {
          default: null,
          parseHTML: element => {
            const value = element.getAttribute("data-tl-align") || "";
            return RICH_ALIGNMENTS.includes(value) ? value : null;
          },
          renderHTML: attributes => attributes.textAlign
            ? { "data-tl-align": attributes.textAlign }
            : {}
        }
      }
    }];
  }
});

/** One paragraph per list entry, optionally followed by nested lists. */
const ListItem = BaseListItem.extend({ content: "paragraph (bulletList | orderedList)*" });

const serialize = (doc: ProseMirrorNode) => tradeLinkDescriptionFromDoc(doc.toJSON());

function capacity(limit: number, onRefused: () => void) {
  return Extension.create({
    name: "descriptionCapacity",
    addProseMirrorPlugins() {
      return [new Plugin({
        filterTransaction(transaction, state) {
          if (!transaction.docChanged || transaction.getMeta("tlSync")) return true;
          const next = serialize(transaction.doc).length;
          if (next <= limit || next <= serialize(state.doc).length) return true;
          onRefused();
          return false;
        }
      })];
    }
  });
}

type ToolProps = {
  icon: LucideIcon;
  label: string;
  shortcut?: string;
  active?: boolean;
  disabled?: boolean;
  onClick(): void;
} & Pick<ComponentProps<"button">, "aria-expanded" | "aria-controls">;

function Tool({ icon: Icon, label, shortcut, active, ...props }: ToolProps) {
  return (
    <button
      type="button" className="tl-rich-tool" aria-label={label}
      title={shortcut ? `${label} (${shortcut})` : label}
      aria-pressed={active} tabIndex={-1}
      // Keep the text selection while a tool is pressed.
      onMouseDown={event => event.preventDefault()}
      {...props}
    >
      <Icon size={17} strokeWidth={2} aria-hidden="true" />
    </button>
  );
}
const Group = ({ label, children }: { label: string; children: ReactNode }) =>
  <div className="tl-rich-group" role="group" aria-label={label}>{children}</div>;

const alignments: [string, string, LucideIcon][] = [
  ["left", "Align left", AlignLeft], ["center", "Align center", AlignCenter],
  ["right", "Align right", AlignRight], ["justify", "Justify", AlignJustify]
];

function align(editor: Editor, value: string) {
  const textAlign = value === "left" ? null : value;
  editor.chain().focus()
    .updateAttributes("paragraph", { textAlign })
    .updateAttributes("heading", { textAlign }).run();
}

function Toolbar({ editor, expanded, onExpand }: {
  editor: Editor; expanded: boolean; onExpand(): void;
}) {
  const [palette, setPalette] = useState(false);
  const paletteId = useId();
  const bar = useRef<HTMLDivElement>(null);
  const state = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      bold: current.isActive("bold"),
      italic: current.isActive("italic"),
      underline: current.isActive("underline"),
      strike: current.isActive("strike"),
      h2: current.isActive("heading", { level: 2 }),
      h3: current.isActive("heading", { level: 3 }),
      bullet: current.isActive("bulletList"),
      ordered: current.isActive("orderedList"),
      align: RICH_ALIGNMENTS.find(value => current.isActive({ textAlign: value })) || "left",
      color: (current.getAttributes("textColor").color as string | undefined) || "",
      undo: current.can().undo(),
      redo: current.can().redo()
    })
  });
  const run = () => editor.chain().focus();

  // One tab stop for the whole toolbar; arrow keys move between tools.
  useLayoutEffect(() => {
    const tools = [...bar.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") || []];
    if (tools.length && !tools.some(tool => tool.tabIndex === 0)) tools[0].tabIndex = 0;
  });
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape" && palette) {
      event.preventDefault();
      event.stopPropagation();
      setPalette(false);
      bar.current?.querySelector<HTMLButtonElement>("[aria-expanded]")?.focus();
      return;
    }
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const tools = [...bar.current!.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];
    const current = tools.indexOf(event.target as HTMLButtonElement);
    const next = tools[(current + step + tools.length) % tools.length];
    bar.current!.querySelectorAll("button").forEach(tool => { tool.tabIndex = -1; });
    next.tabIndex = 0;
    next.focus();
  }

  return (
    <div className="tl-rich-toolbar" role="toolbar" aria-label="Text formatting" ref={bar} onKeyDown={onKeyDown}>
      <Group label="History">
        <Tool icon={Undo2} label="Undo" shortcut="Ctrl+Z" disabled={!state.undo} onClick={() => run().undo().run()} />
        <Tool icon={Redo2} label="Redo" shortcut="Ctrl+Y" disabled={!state.redo} onClick={() => run().redo().run()} />
      </Group>
      <Group label="Headings">
        <Tool icon={Heading1} label="Heading" active={state.h2} onClick={() => run().toggleHeading({ level: 2 }).run()} />
        <Tool icon={Heading2} label="Subheading" active={state.h3} onClick={() => run().toggleHeading({ level: 3 }).run()} />
      </Group>
      <Group label="Text">
        <Tool icon={Bold} label="Bold" shortcut="Ctrl+B" active={state.bold} onClick={() => run().toggleBold().run()} />
        <Tool icon={Italic} label="Italic" shortcut="Ctrl+I" active={state.italic} onClick={() => run().toggleItalic().run()} />
        <Tool icon={Underline} label="Underline" shortcut="Ctrl+U" active={state.underline} onClick={() => run().toggleUnderline().run()} />
        <Tool icon={Strikethrough} label="Strikethrough" active={state.strike} onClick={() => run().toggleStrike().run()} />
        <span className="tl-rich-color" data-tl-color={state.color || undefined}
          onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setPalette(false); }}>
          <Tool icon={Baseline} label="Text color" aria-expanded={palette} aria-controls={paletteId}
            onClick={() => setPalette(open => !open)} />
          <span className="tl-rich-palette" id={paletteId} role="group" aria-label="Text color" hidden={!palette}>
            {[["", "Default"] as const, ...RICH_COLORS].map(([id, label]) => (
              <button key={id} type="button" className="tl-rich-swatch" data-tl-color={id || undefined}
                aria-label={label} title={label} aria-pressed={state.color === id} disabled={!palette} tabIndex={-1}
                onMouseDown={event => event.preventDefault()}
                onClick={() => {
                  setPalette(false);
                  if (id) run().setMark("textColor", { color: id }).run();
                  else run().unsetMark("textColor").run();
                }}>
                <span aria-hidden="true">A</span>
              </button>
            ))}
          </span>
        </span>
      </Group>
      <Group label="Lists">
        <Tool icon={List} label="Bulleted list" active={state.bullet} onClick={() => run().toggleBulletList().run()} />
        <Tool icon={ListOrdered} label="Numbered list" active={state.ordered} onClick={() => run().toggleOrderedList().run()} />
      </Group>
      <Group label="Alignment">
        {alignments.map(([id, label, icon]) =>
          <Tool key={id} icon={icon} label={label} active={state.align === id} onClick={() => align(editor, id)} />)}
      </Group>
      <Group label="Clear">
        <Tool icon={RemoveFormatting} label="Clear formatting"
          onClick={() => {
            run().unsetAllMarks().clearNodes().run();
            align(editor, "left");
          }} />
      </Group>
      <button type="button" className="tl-rich-expand" tabIndex={-1} aria-pressed={expanded}
        onMouseDown={event => event.preventDefault()} onClick={onExpand}>
        {expanded ? <Minimize2 size={16} aria-hidden="true" /> : <Maximize2 size={16} aria-hidden="true" />}
        <span>{expanded ? "Done" : "Full page"}</span>
      </button>
    </div>
  );
}

/**
 * Formatting editor for one Quotation item. The original textarea stays in the
 * form as the single source of truth, so save, recovery, reorder and
 * validation keep reading the same `lineDescription` value as before.
 */
export function TradeLinkRichDescription({ source }: { source: ComponentProps<"textarea"> }) {
  const field = useRef<HTMLTextAreaElement>(null);
  const shell = useRef<HTMLDivElement>(null);
  const known = useRef(String(source.defaultValue ?? ""));
  const [text, setText] = useState(known.current);
  const [expanded, setExpanded] = useState(false);
  const [missing, setMissing] = useState(false);
  const [refused, setRefused] = useState(false);
  const label = String(source["aria-label"] || "Item description");
  const limit = Number(source.maxLength) || 20000;
  const statusId = useId();

  const editor = useEditor({
    injectCSS: false,
    shouldRerenderOnTransaction: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        blockquote: false, code: false, codeBlock: false, horizontalRule: false,
        link: false, trailingNode: false, listItem: false
      }),
      ListItem, TextColor, Alignment, capacity(limit, () => setRefused(true))
    ],
    content: tradeLinkDescriptionToDoc(known.current),
    parseOptions: { preserveWhitespace: "full" },
    editorProps: {
      transformPastedHTML: transformPastedHtml,
      attributes: {
        class: "tl-rich tl-rich-surface", role: "textbox", "aria-multiline": "true",
        "aria-label": label, "aria-required": "true", "aria-describedby": statusId
      }
    },
    onUpdate({ editor: current }) {
      const value = serialize(current.state.doc);
      setRefused(false);
      if (value === known.current) return;
      known.current = value;
      setText(value);
      if (value) setMissing(false);
      if (!field.current) return;
      field.current.value = value;
      field.current.dispatchEvent(new Event("input", { bubbles: true }));
    },
    onBlur() {
      if (!known.current) setMissing(true);
    }
  });

  // Saved or recovered values are written to the field from outside.
  useEffect(() => {
    const control = field.current;
    if (!editor || !control) return;
    const sync = () => {
      if (editor.isDestroyed || control.value === known.current) return;
      known.current = control.value;
      setText(control.value);
      editor.chain().setMeta("tlSync", true).setMeta("addToHistory", false)
        .setContent(tradeLinkDescriptionToDoc(control.value), { emitUpdate: false }).run();
    };
    const invalid = () => setMissing(!control.value);
    control.addEventListener("tl-rich-sync", sync);
    control.addEventListener("invalid", invalid);
    sync();
    return () => {
      control.removeEventListener("tl-rich-sync", sync);
      control.removeEventListener("invalid", invalid);
    };
  }, [editor]);
  useLayoutEffect(() => {
    const editable = !field.current?.matches(":disabled, [readonly]");
    if (editor && editor.isEditable !== editable) editor.setEditable(editable, false);
  });
  useEffect(() => {
    editor?.view.dom.setAttribute("aria-label", label);
    editor?.view.dom.setAttribute("aria-invalid", String(missing));
  }, [editor, label, missing]);

  // Keep the toolbar in reach below the sticky document bar while scrolling.
  useEffect(() => {
    const bar = shell.current?.closest(".tl-reference-editor")
      ?.querySelector<HTMLElement>(".tl-reference-document-topcard");
    if (!bar || typeof ResizeObserver !== "function") return;
    const observer = new ResizeObserver(() => {
      const style = getComputedStyle(bar);
      const offset = style.position === "sticky" ? (parseFloat(style.top) || 0) + bar.offsetHeight : 0;
      shell.current?.style.setProperty("--tl-rich-sticky-top", `${offset}px`);
    });
    observer.observe(bar);
    return () => observer.disconnect();
  }, []);

  // The top layer covers the CRM shell without moving the editor in the DOM.
  useLayoutEffect(() => {
    const node = shell.current;
    if (!expanded || !node?.showPopover) return;
    node.setAttribute("popover", "manual");
    node.showPopover();
    editor?.commands.focus(undefined, { scrollIntoView: false });
    return () => {
      node.hidePopover();
      node.removeAttribute("popover");
      editor?.commands.focus();
    };
  }, [expanded, editor]);
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!expanded) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      setExpanded(false);
    } else if (event.key === "Tab" && !event.defaultPrevented) {
      // Two stops: the toolbar and the page.
      event.preventDefault();
      if (editor?.isFocused) shell.current?.querySelector<HTMLButtonElement>('.tl-rich-toolbar [tabindex="0"]')?.focus();
      else editor?.commands.focus();
    }
  }

  const plain = tradeLinkPlainDescription(text);
  const words = plain.trim() ? plain.trim().split(/\s+/).length : 0;
  const { className, ...fieldProps } = source;
  return (
    <div className="tl-rich-editor" ref={shell} data-expanded={expanded || undefined}
      data-invalid={missing || undefined} onKeyDown={onKeyDown}
      {...(expanded ? { role: "dialog", "aria-modal": true, "aria-label": label } : {})}>
      <textarea {...fieldProps} className={`${className || ""} tl-rich-source`} ref={field} tabIndex={-1}
        onFocus={() => {
          // Hand over at once: commands.focus waits a frame and could drop the first key.
          if (!editor?.isEditable) return;
          editor.commands.setTextSelection(editor.state.doc.content.size);
          editor.view.focus();
        }} />
      {editor && <Toolbar editor={editor} expanded={expanded} onExpand={() => setExpanded(open => !open)} />}
      <div className="tl-rich-page" data-empty={!text || undefined} data-placeholder={source.placeholder}
        onMouseDown={event => {
          if (event.target !== event.currentTarget) return;
          event.preventDefault();
          editor?.commands.focus("end");
        }}>
        <EditorContent editor={editor} />
      </div>
      <div className="tl-rich-status" id={statusId}>
        <span role="status" className="tl-rich-message">
          {refused ? `That does not fit. An item description holds up to ${limit.toLocaleString("en-PH")} characters.`
            : missing ? "Enter a description for this item." : ""}
        </span>
        <span>{words.toLocaleString("en-PH")} {words === 1 ? "word" : "words"} · {text.length.toLocaleString("en-PH")} / {limit.toLocaleString("en-PH")} characters</span>
      </div>
    </div>
  );
}
