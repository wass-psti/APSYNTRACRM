import type { ReactNode } from "react";
import { normalizeBoardUpdateDocument, type BoardUpdateNode, type BoardUpdateMark } from "./board-update-document";

import {BoardInlineImage,type InlineImageAttrs,type InlineImageResolver} from "./BoardInlineImageDisplay";
function markContent(content: ReactNode, mark: BoardUpdateMark): ReactNode {
  switch (mark.type) {
    case "bold": return <strong>{content}</strong>;
    case "italic": return <em>{content}</em>;
    case "underline": return <u>{content}</u>;
    case "strike": return <s>{content}</s>;
    case "code": return <code>{content}</code>;
    case "textSize": return <span data-bu-size={String(mark.attrs?.size)}>{content}</span>;
    case "highlight": return <span data-bu-highlight={String(mark.attrs?.color)}>{content}</span>;
    case "textColor": return <span data-bu-color={String(mark.attrs?.color)}>{content}</span>;
    case "link": return <a href={String(mark.attrs?.href)} target="_blank" rel="noopener noreferrer">{content}</a>;
    default: return content;
  }
}
type ToggleTask = (path: number[], checked: boolean) => void;
function displayNode(node: BoardUpdateNode, key: number, path: number[], toggle?: ToggleTask, resolveImage?:InlineImageResolver): ReactNode {
  const content = node.content?.map((child, index) => displayNode(child, index, [...path, index], toggle,resolveImage));
  const align = typeof node.attrs?.textAlign === "string" ? node.attrs.textAlign : undefined;
  const direction = node.attrs?.direction === "ltr" || node.attrs?.direction === "rtl" ? node.attrs.direction : undefined;
  switch (node.type) {
    case "attachmentImage": return <BoardInlineImage key={key} attrs={node.attrs as InlineImageAttrs} resolve={resolveImage}/>;
    case "text": return <span key={key}>{(node.marks ?? []).reduce<ReactNode>(markContent, node.text ?? "")}</span>;
    case "mention": {
      // A person's mention shows their contact card (frontend/organization/person-card.js).
      const id=String(node.attrs?.id??""),person=/^[0-9a-f-]{36}$/.test(id)?{"data-person-id":id,tabIndex:0,role:"button","aria-haspopup":"dialog" as const}:{};
      return <span key={key} className="bu-mention" {...person}>@{String(node.attrs?.label??"")}</span>;
    }
    case "hardBreak": return <br key={key}/>;
    case "horizontalRule": return <hr key={key}/>;
    case "paragraph": return <p key={key} data-bu-align={align} dir={direction}>{content}</p>;
    case "heading": {
      const Tag = node.attrs?.level === 1 ? "h3" : node.attrs?.level === 2 ? "h4" : "h5";
      return <Tag key={key} data-bu-align={align} dir={direction}>{content}</Tag>;
    }
    case "table": return <div key={key} className="bu-table-scroll"><table><tbody>{content}</tbody></table></div>;
    case "tableRow": return <tr key={key}>{content}</tr>;
    case "tableCell": return <td key={key}>{content}</td>;
    case "tableHeader": return <th key={key} scope="col">{content}</th>;
    case "blockquote": return <blockquote key={key}>{content}</blockquote>;
    case "codeBlock": return <pre key={key}><code>{content}</code></pre>;
    case "bulletList": return <ul key={key}>{content}</ul>;
    case "orderedList": return <ol key={key} start={Number(node.attrs?.start ?? 1)}>{content}</ol>;
    case "taskList": return <ul key={key} className="bu-rich-checklist">{content}</ul>;
    case "listItem": return <li key={key}>{content}</li>;
    case "taskItem": {
      const checked = node.attrs?.checked === true;
      return <li key={key} className="bu-rich-task"><input type="checkbox" checked={checked} disabled={!toggle} onChange={event=>toggle?.(path,event.target.checked)} aria-label={checked ? "Completed task" : "Incomplete task"}/><div>{content}</div></li>;
    }
    default: return <div key={key}>{content}</div>;
  }
}
/** Untrusted rich data is validated before rendering; plain text is the reliable fallback. */
export function BoardUpdateRichContent({ document, body, toggle, resolveImage }: { document: unknown; body: string; toggle?: ToggleTask;resolveImage?:InlineImageResolver }) {
  try {
    const value = normalizeBoardUpdateDocument(document);
    if (value.plainText !== body) throw new Error("Rich update and plain fallback differ.");
    return <div className="bu-rich-content">{value.document.content?.map((node,index)=>displayNode(node,index,[index],toggle,resolveImage))}</div>;
  } catch {
    return <p className="bu-body">{body}</p>;
  }
}
