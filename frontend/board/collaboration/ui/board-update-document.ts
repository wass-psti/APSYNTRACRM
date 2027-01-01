/**
 * CP-BOARD-UPDATES-02A: canonical, bounded rich document for Board updates.
 * Plain text remains the existing body; formatting does not use raw HTML.
 * This client validator is not an authorization or database validation boundary.
 */
import {BOARD_UPDATE_TEXT_LIMIT,BOARD_UPDATE_RICH_BYTES} from "../board-update-limits.js";
export {BOARD_UPDATE_TEXT_LIMIT};
export const BOARD_UPDATE_DOCUMENT_BYTES = 409600;
export const BOARD_UPDATE_COLORS = ["gray", "red", "orange", "green", "blue", "purple"] as const;
export const BOARD_UPDATE_HIGHLIGHTS = ["#000000", "#ffffff", "#11dd80", "#00c875", "#00a359", "#207245", "#ff642e", "#ff7575", "#f65f7c", "#f74875", "#df2f4a", "#ff3e59", "#fb275d", "#ff007f", "#ff5ac4", "#f279f2", "#9d50dd", "#893dc5", "#784bd1", "#595ad4", "#597bfc", "#579bfc", "#2ea2e9", "#00cff4", "#00a9ff", "#0085ff", "#0071d9", "#2a5699", "#575c96", "#5d6387", "#757575", "#9699a6", "#d8d8d8", "#ffcb00", "#fcb800", "#e4901c", "#fdab3d", "#cab641"] as const;
export const BOARD_UPDATE_FONT_SIZES = [12, 14, 16, 18, 20, 24, 28, 32] as const;
export const BOARD_UPDATE_TABLE_LIMIT = 10;
export const BOARD_UPDATE_DIRECTIONS = ["ltr", "rtl"] as const;
const ALIGNMENTS = ["left", "center", "right", "justify"] as const;
const SIMPLE_MARKS = ["bold", "italic", "underline", "strike", "code"] as const;
type RecordValue = Record<string, unknown>;
export type BoardUpdateMark = { type: string; attrs?: RecordValue };
export type BoardUpdateNode = {
  type: string;
  attrs?: RecordValue;
  text?: string;
  marks?: BoardUpdateMark[];
  content?: BoardUpdateNode[];
};
export type BoardUpdateDocument = { version: 1; document: BoardUpdateNode; plainText: string };

const object = (value: unknown): value is RecordValue =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const oneOf = (value: unknown, choices: readonly string[]): value is string =>
  typeof value === "string" && choices.includes(value);
const only = (record: RecordValue, keys: string[]) => {
  if (Object.keys(record).some(key => !keys.includes(key))) throw new Error("Unknown rich document property.");
};
const integer = (value: unknown, min: number, max: number): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;

function normalizeMark(raw: unknown): BoardUpdateMark {
  if (!object(raw)) throw new Error("Invalid rich text mark.");
  only(raw, ["type", "attrs"]);
  if (oneOf(raw.type, SIMPLE_MARKS)) {
    if (raw.attrs !== undefined && (!object(raw.attrs) || Object.keys(raw.attrs).length))
      throw new Error("Unexpected formatting attributes.");
    return { type: raw.type };
  }
  if (!object(raw.attrs)) throw new Error("Missing rich text attributes.");
  if (raw.type === "textColor") {
    only(raw.attrs, ["color"]);
    if (!oneOf(raw.attrs.color, BOARD_UPDATE_COLORS)) throw new Error("Unsupported color.");
    return { type: raw.type, attrs: { color: raw.attrs.color } };
  }
  if (raw.type === "highlight") {
    only(raw.attrs, ["color"]);
    if (!oneOf(raw.attrs.color, BOARD_UPDATE_HIGHLIGHTS)) throw new Error("Unsupported highlight.");
    return { type: raw.type, attrs: { color: raw.attrs.color } };
  }
  if (raw.type === "textSize") {
    only(raw.attrs, ["size"]);
    if (!(BOARD_UPDATE_FONT_SIZES as readonly unknown[]).includes(raw.attrs.size)) throw new Error("Unsupported font size.");
    return { type: raw.type, attrs: { size: raw.attrs.size } };
  }
  if (raw.type === "link") {
    // Tiptap may include default presentation-only link attributes; discard them.
    only(raw.attrs, ["href", "target", "rel", "class"]);
    const href = raw.attrs.href;
    if (typeof href !== "string" || href.length > 2048 || /[\u0000-\u0020\u007f]/.test(href))
      throw new Error("Invalid link.");
    let url: URL;
    try { url = new URL(href); } catch { throw new Error("Invalid link."); }
    if (!/^(https?:\/\/[^/?#]+|mailto:.+)/i.test(href) || !["https:", "http:", "mailto:"].includes(url.protocol) || url.username || url.password)
      throw new Error("Unsupported link.");
    return { type: "link", attrs: { href } };
  }
  throw new Error("Unsupported rich text mark.");
}

const BLOCKS = ["paragraph", "heading", "blockquote", "codeBlock", "bulletList", "orderedList", "taskList", "horizontalRule"];
const INLINE = ["text", "hardBreak", "attachmentImage", "mention"];
/** A person, everyone with access to the board, or everyone who follows the item. */
export const MENTION_ID=/^(board|item|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;
const FILE_KEY=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const ALLOWED_CHILDREN: Record<string, string[]> = {
  doc: [...BLOCKS, "table"], paragraph: INLINE, heading: INLINE, blockquote: BLOCKS,
  codeBlock: ["text"], bulletList: ["listItem"], orderedList: ["listItem"],
  taskList: ["taskItem"], listItem: ["paragraph", ...BLOCKS.filter(type => type !== "paragraph")],
  taskItem: ["paragraph", ...BLOCKS.filter(type => type !== "paragraph")],
  table: ["tableRow"], tableRow: ["tableCell", "tableHeader"],
  tableCell: ["paragraph"], tableHeader: ["paragraph"]
};

function normalizeAttributes(type: string, raw: unknown): RecordValue | undefined {
  if (raw === undefined || raw === null) raw = {};
  if (!object(raw)) throw new Error("Invalid node attributes.");
  if (type === "heading" || type === "paragraph") {
    only(raw, type === "heading" ? ["level", "textAlign", "direction"] : ["textAlign", "direction"]);
    const result: RecordValue = {};
    if (type === "heading") {
      if (!integer(raw.level, 1, 3)) throw new Error("Invalid heading level.");
      result.level = raw.level;
    }
    if (raw.textAlign != null) {
      if (!oneOf(raw.textAlign, ALIGNMENTS)) throw new Error("Invalid alignment.");
      if (raw.textAlign !== "left") result.textAlign = raw.textAlign;
    }
    if (raw.direction != null) {
      if (!oneOf(raw.direction, BOARD_UPDATE_DIRECTIONS)) throw new Error("Invalid text direction.");
      result.direction = raw.direction;
    }
    return Object.keys(result).length ? result : undefined;
  }
  if (type === "tableCell" || type === "tableHeader") {
    // The existing ProseMirror table commands require these default schema
    // attributes. Strip them from stored JSON and reject merged/resized cells.
    only(raw, ["colspan", "rowspan", "colwidth"]);
    if ((raw.colspan !== undefined && raw.colspan !== 1) ||
        (raw.rowspan !== undefined && raw.rowspan !== 1) ||
        raw.colwidth != null) throw new Error("Only unmerged table cells are supported.");
    return undefined;
  }
  if(type==="attachmentImage"){
    only(raw,["fileKey","width","alt"]);
    if(typeof raw.fileKey!=="string"||!FILE_KEY.test(raw.fileKey)||!integer(raw.width,25,100)||typeof raw.alt!=="string"||Array.from(raw.alt).length>240||/[\u0000-\u001f\u007f]/.test(raw.alt))
      throw new Error("Invalid inline image.");
    return {fileKey:raw.fileKey,width:raw.width,alt:raw.alt};
  }
  if (type === "mention") {
    only(raw, ["id", "label"]);
    if (typeof raw.id !== "string" || !MENTION_ID.test(raw.id) || typeof raw.label !== "string" || raw.label !== raw.label.trim() ||
      !raw.label || Array.from(raw.label).length > 240 || /[\u0000-\u001f\u007f]/.test(raw.label)) throw new Error("Invalid mention.");
    return { id: raw.id, label: raw.label };
  }
  if (type === "taskItem") {
    only(raw, ["checked"]);
    if (typeof raw.checked !== "boolean") throw new Error("Invalid checklist state.");
    return { checked: raw.checked };
  }
  if (type === "orderedList") {
    only(raw, ["start", "type"]);
    const start = raw.start ?? 1;
    if (!integer(start, 1, 999999) || raw.type != null) throw new Error("Invalid ordered list.");
    return { start };
  }
  if (type === "codeBlock") {
    only(raw, ["language"]);
    if (raw.language != null) throw new Error("Only plain code blocks are supported.");
    return undefined;
  }
  only(raw, []);
  return undefined;
}

function decode(raw: unknown, type: string, depth: number, budget: { nodes: number; most?: number }): BoardUpdateNode {
  if (++budget.nodes > (budget.most ?? 1500) || depth > 12 || !object(raw) || raw.type !== type)
    throw new Error("Invalid or oversized rich document.");
  only(raw, ["type", "attrs", "text", "marks", "content"]);
  const attrs = normalizeAttributes(type, raw.attrs);
  const node: BoardUpdateNode = { type, ...(attrs ? { attrs } : {}) };
  if (type === "text") {
    if (typeof raw.text !== "string" || !raw.text || raw.content !== undefined || raw.text.includes("\u0000"))
      throw new Error("Invalid rich text.");
    node.text = raw.text;
    if (raw.marks !== undefined) {
      if (!Array.isArray(raw.marks) || raw.marks.length > 9) throw new Error("Invalid rich marks.");
      const marks = raw.marks.map(normalizeMark);
      if (new Set(marks.map(mark => mark.type)).size !== marks.length) throw new Error("Duplicate rich mark.");
      if (marks.length) node.marks = marks;
    }
    return node;
  }
  if (raw.text !== undefined || raw.marks !== undefined) throw new Error("Invalid block content.");
  if (type === "hardBreak" || type === "horizontalRule" || type === "attachmentImage" || type === "mention") {
    if (raw.content !== undefined) throw new Error("Invalid break.");
    return node;
  }
  const children = raw.content ?? [];
  const allowed = ALLOWED_CHILDREN[type];
  if (!allowed || !Array.isArray(children) || (type === "doc" && !children.length))
    throw new Error("Invalid block content.");
  if (["bulletList", "orderedList", "taskList", "blockquote", "table", "tableRow", "tableCell", "tableHeader"].includes(type) && !children.length)
    throw new Error("Empty list or quote.");
  if (["listItem", "taskItem"].includes(type) && (!object(children[0]) || children[0].type !== "paragraph"))
    throw new Error("List items require a paragraph.");
  if (["table", "tableRow"].includes(type) && children.length > BOARD_UPDATE_TABLE_LIMIT)
    throw new Error("Tables support up to 10 rows and 10 columns.");
  node.content = children.map(child => {
    if (!object(child) || !oneOf(child.type, allowed)) throw new Error("Unsupported rich document node.");
    const next = decode(child, child.type, depth + 1, budget);
    if (type === "codeBlock" && next.marks?.length) throw new Error("Code blocks cannot contain inline marks.");
    return next;
  });
  if (type === "table" && node.content.some(row => row.content?.length !== node.content?.[0]?.content?.length))
    throw new Error("Table rows must have equal column counts.");
  return node;
}

/** Deterministic text fallback for search, old clients and accessible summaries. */
export function boardUpdatePlainText(node: BoardUpdateNode): string {
  if (node.type === "text") return node.text ?? "";
  if (node.type === "hardBreak") return "\n";
  if (node.type === "horizontalRule") return "";
  if (node.type === "attachmentImage") return "[Image]";
  if (node.type === "mention") return "@" + String(node.attrs?.label ?? "");
  const inline = ["paragraph", "heading", "codeBlock"].includes(node.type);
  return (node.content ?? []).map(boardUpdatePlainText).join(inline ? "" : node.type === "tableRow" ? "\t" : "\n");
}

export function normalizeBoardUpdateDocument(raw: unknown, textLimit = BOARD_UPDATE_TEXT_LIMIT): BoardUpdateDocument {
  const document = decode(raw, "doc", 0, { nodes: 0 });
  const images=inlineImageKeys(document);
  if(images.length>20||new Set(images).size!==images.length)throw new Error("Use each inline image once, up to 20.");
  const plainText = boardUpdatePlainText(document).trim();
  if (!plainText || Array.from(plainText).length > textLimit)
    throw new Error("Update must contain 1–"+textLimit+" characters.");
  const result: BoardUpdateDocument = { version: 1, document, plainText };
  if ((textLimit!==5000 && new TextEncoder().encode(JSON.stringify({version:1,document})).length>BOARD_UPDATE_RICH_BYTES) || new TextEncoder().encode(JSON.stringify(result)).length > (textLimit===5000?65536:BOARD_UPDATE_DOCUMENT_BYTES))
    throw new Error("Formatted update is too large.");
  return result;
}

/** CP-BOARD-COLUMN-TYPES-16: a document of a Doc column. The same blocks as an update, with room for
 * long text, and it may be empty. The server keeps its own size limit. */
export const BOARD_DOC_BYTES = 1000000;
export function normalizeBoardDoc(raw: unknown): BoardUpdateDocument {
  const document = decode(raw, "doc", 0, { nodes: 0, most: 20000 }), images = inlineImageKeys(document);
  if (images.length > 60 || new Set(images).size !== images.length) throw new Error("Use each image once, up to 60.");
  if (new TextEncoder().encode(JSON.stringify(document)).length > BOARD_DOC_BYTES) throw new Error("This document is too long to save.");
  return { version: 1, document, plainText: boardUpdatePlainText(document).trim() };
}

/** Stable attachment identity, not an external URL or a persisted blob. */
export function inlineImageKeys(node:BoardUpdateNode|undefined|null):string[]{
 if(!node)return [];
 if(node.type==="attachmentImage"&&typeof node.attrs?.fileKey==="string")return [node.attrs.fileKey];
 return (node.content??[]).flatMap(inlineImageKeys);
}

/** Mentions in reading order, each target once. */
export function mentionTargets(node:BoardUpdateNode|undefined|null):{id:string;label:string}[]{
 const found=new Map<string,{id:string;label:string}>();
 const walk=(n:BoardUpdateNode|undefined|null)=>{
  if(!n)return;
  if(n.type==="mention"&&typeof n.attrs?.id==="string"&&!found.has(n.attrs.id))found.set(n.attrs.id,{id:n.attrs.id,label:String(n.attrs.label??"")});
  n.content?.forEach(walk);
 };
 walk(node);return [...found.values()];
}
