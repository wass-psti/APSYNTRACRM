import { Extension, Node, type Editor, type JSONContent } from "@tiptap/core";
import { addColumnAfter, addRowAfter, deleteColumn, deleteRow, deleteTable, goToNextCell, tableEditing } from "@tiptap/pm/tables";
import { BOARD_UPDATE_TABLE_LIMIT } from "./board-update-document.ts";

// Tables are top-level blocks only. Cells contain paragraphs and use PM's
// standard rectangular-cell attributes internally, never persisted styles.
const root = Node.create({
  name: "doc",
  topNode: true,
  content: "(block|table)+",
});
const table = Node.create({
  name: "table",
  content: "tableRow+",
  isolating: true,
  parseHTML: () => [{ tag: "table" }],
  renderHTML: () => ["table", ["tbody", 0]],
});
const row = Node.create({
  name: "tableRow",
  content: "(tableCell|tableHeader)+",
  parseHTML: () => [{ tag: "tr" }],
  renderHTML: () => ["tr", 0],
});
function cell(name: "tableCell" | "tableHeader", tag: "td" | "th") {
  return Node.create({
    name,
    content: "paragraph+",
    isolating: true,
    addAttributes: () => ({
      colspan: { default: 1 },
      rowspan: { default: 1 },
      colwidth: { default: null },
    }),
    parseHTML: () => [{ tag }],
    renderHTML: () => [tag, 0],
  });
}
const roles: Record<string, string> = {
  table: "table",
  tableRow: "row",
  tableCell: "cell",
  tableHeader: "header_cell",
};
const tableCommands = Extension.create({
  name: "boardUpdateTableCommands",
  extendNodeSchema(extension) {
    return roles[extension.name] ? { tableRole: roles[extension.name] } : {};
  },
  addProseMirrorPlugins: () => [tableEditing()],
  addKeyboardShortcuts() {
    return {
      Tab: () => this.editor.isActive("table") && goToNextCell(1)(this.editor.state, this.editor.view.dispatch),
      "Shift-Tab": () => this.editor.isActive("table") && goToNextCell(-1)(this.editor.state, this.editor.view.dispatch),
    };
  },
});

export const boardUpdateTableExtensions = [root, table, row, cell("tableCell", "td"), cell("tableHeader", "th"), tableCommands];

export function selectedTableSize(editor: Editor) {
  const { $from } = editor.state.selection;
  for (let depth = $from.depth; depth > 0; depth--) {
    const node = $from.node(depth);
    if (node.type.name === "table") return { rows: node.childCount, columns: node.firstChild?.childCount ?? 0 };
  }
  return null;
}

export function insertUpdateTable(editor: Editor, rows: number, columns: number) {
  if (
    selectedTableSize(editor) ||
    ![rows, columns].every(value => Number.isInteger(value) && value >= 1 && value <= BOARD_UPDATE_TABLE_LIMIT)
  ) return false;
  const document: JSONContent = {
    type: "table",
    content: Array.from({ length: rows }, (_, index) => ({
      type: "tableRow",
      content: Array.from({ length: columns }, () => ({
        type: index === 0 ? "tableHeader" : "tableCell",
        content: [{ type: "paragraph" }],
      })),
    })),
  };
  return editor.chain().focus().insertContent(document).run();
}

export type TableAction = "addRow" | "addColumn" | "deleteRow" | "deleteColumn" | "deleteTable";
const commands = { addRow: addRowAfter, addColumn: addColumnAfter, deleteRow, deleteColumn, deleteTable };
export function editUpdateTable(editor: Editor, action: TableAction) {
  const size = selectedTableSize(editor);
  if (!size || action === "addRow" && size.rows >= BOARD_UPDATE_TABLE_LIMIT || action === "addColumn" && size.columns >= BOARD_UPDATE_TABLE_LIMIT) return false;
  const changed = commands[action](editor.state, editor.view.dispatch);
  if (changed) editor.commands.focus();
  return changed;
}
