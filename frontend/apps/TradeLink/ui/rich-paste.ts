/** Turn Word, Excel and Google Docs clipboard HTML into the few structures
 * a Quotation description supports. The editor schema drops everything else. */
let canvas: CanvasRenderingContext2D | null = null;
function paletteColor(value: string): string {
  canvas ||= document.createElement("canvas").getContext("2d");
  if (!canvas) return "";
  canvas.fillStyle = "#000";
  canvas.fillStyle = value;
  const hex = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/.exec(String(canvas.fillStyle));
  if (!hex) return "";
  const [r, g, b] = hex.slice(1).map(channel => parseInt(channel, 16));
  const max = Math.max(r, g, b), min = Math.min(r, g, b), spread = max - min;
  if (spread < 40) return max > 80 && max < 200 ? "gray" : "";
  const hue = 60 * (max === r ? ((g - b) / spread + 6) % 6 : max === g ? (b - r) / spread + 2 : (r - g) / spread + 4);
  if (hue < 15 || hue >= 330) return "red";
  if (hue < 65) return "orange";
  if (hue < 170) return "green";
  if (hue < 250) return "blue";
  return "purple";
}

/** The CSP empties `element.style` on parsed markup, so read the attribute text. */
function declared(node: Element, property: string): string {
  const match = new RegExp(`(?:^|;)\\s*${property}\\s*:\\s*([^;]+)`, "i").exec(node.getAttribute("style") || "");
  return match ? match[1].trim().toLowerCase() : "";
}
const isBlock = (node: Element) => /^(P|DIV|H[1-6]|LI|UL|OL|BODY|TABLE|TBODY|TR|TD)$/.test(node.tagName);

/** Replace inline CSS with the equivalent tags the editor understands. */
function convertStyles(document: Document) {
  for (const node of document.querySelectorAll<HTMLElement>("[style], font[color]")) {
    const wrap = (tag: string, color = "") => {
      const wrapper = document.createElement(tag);
      if (color) wrapper.setAttribute("data-tl-color", color);
      wrapper.append(...node.childNodes);
      node.append(wrapper);
    };
    if (isBlock(node)) {
      const align = declared(node, "text-align");
      if (/^(center|right|justify)$/.test(align)) node.setAttribute("data-tl-align", align);
    } else if (node.textContent && !node.closest("a")) {
      const heading = !!node.closest("h1, h2, h3, h4, h5, h6");
      if (!heading && /^(bold|[6-9]00)/.test(declared(node, "font-weight"))) wrap("strong");
      if (/^italic/.test(declared(node, "font-style"))) wrap("em");
      const line = declared(node, "text-decoration") + declared(node, "text-decoration-line");
      if (line.includes("underline")) wrap("u");
      if (line.includes("line-through")) wrap("s");
      const color = heading ? "" : paletteColor(declared(node, "color") || node.getAttribute("color") || "#000");
      if (color) wrap("span", color);
    }
    node.removeAttribute("style");
  }
}

function wordLists(document: Document) {
  let open: { level: number; list: HTMLElement }[] = [];
  let previous: Element | null = null;
  for (const paragraph of document.querySelectorAll<HTMLElement>('p[style*="mso-list"]')) {
    const style = paragraph.getAttribute("style") || "";
    if (/mso-list:\s*none/i.test(style)) continue;
    const level = Number(/level(\d+)/i.exec(style)?.[1] || 1);
    const marker = paragraph.querySelector('[style*="mso-list:Ignore"], [style*="mso-list: Ignore"]');
    const ordered = /^\s*\(?[\da-z]{1,3}[.)]/i.test(marker?.textContent || "");
    marker?.remove();
    if (paragraph.previousElementSibling !== previous) open = [];
    open = open.filter(entry => entry.level <= level);
    const tag = ordered ? "OL" : "UL";
    let current = open.at(-1);
    if (!current || current.level < level || current.list.tagName !== tag) {
      if (current?.level === level) open.pop();
      const parent = open.at(-1)?.list.lastElementChild;
      const list = document.createElement(tag);
      if (parent) parent.append(list);
      else paragraph.before(list);
      current = { level, list };
      open.push(current);
    }
    const item = document.createElement("li");
    paragraph.removeAttribute("style");
    item.append(paragraph);
    current.list.append(item);
    previous = open[0].list;
  }
}

export function transformPastedHtml(html: string): string {
  const document = new DOMParser().parseFromString(html, "text/html");
  document.querySelectorAll("style, script, meta, link, title, img").forEach(node => node.remove());
  // Google Docs wraps the whole selection in a non-bold <b>.
  document.querySelectorAll<HTMLElement>("b").forEach(node => {
    if (/^(normal|400)$/.test(declared(node, "font-weight"))) node.replaceWith(...node.childNodes);
  });
  wordLists(document);
  convertStyles(document);
  // One line per table row: "Voltage: 400 V", or cells separated by bars.
  document.querySelectorAll("table").forEach(table => {
    table.replaceWith(...[...table.rows].map(row => {
      const line = document.createElement("p");
      const cells = [...row.cells].map(cell => (cell.textContent || "").replace(/\s+/g, " ").trim()).filter(Boolean);
      line.textContent = cells.length === 2 ? cells.join(cells[0].endsWith(":") ? " " : ": ") : cells.join(" | ");
      return line;
    }));
  });
  for (const [from, to] of [["h1", "h2"], ["h4, h5, h6", "h3"]]) {
    document.querySelectorAll<HTMLElement>(from).forEach(node => {
      const heading = document.createElement(to);
      const align = node.getAttribute("data-tl-align");
      if (align) heading.setAttribute("data-tl-align", align);
      heading.append(...node.childNodes);
      node.replaceWith(heading);
    });
  }
  return document.body.innerHTML;
}
