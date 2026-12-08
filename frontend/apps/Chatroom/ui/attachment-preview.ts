import { createElement as h, useEffect, useRef, useState } from "react";
import {
  attachmentPreviewFormat,
  isPdfDocument,
  parsePreviewCsv,
  readPreviewText,
  PREVIEW_ZOOM_LEVELS,
  type PreviewZoom,
} from "./preview-contract.ts";
import {
  createPortableImagePreview,
  isPortableImageMime,
} from "./portable-image-preview.ts";
import { openPortablePdf, type PortablePdf } from "./portable-pdf-preview.ts";
import { PdfPreviewPage } from "./pdf-preview-page.ts";
import type { ChatroomMedia } from "./media-contract.ts";
import type { AuthClientPort } from "../../../react/platform/contracts.ts";
import { requestLegacyOfficePreview } from "./legacy-office-preview.ts";
import { readOfficePreview, type OfficeSection } from "./office-preview.ts";

type Prepared =
  | { kind: "image"; url: string }
  | { kind: "pdf"; pdf: PortablePdf; browserUrl?: string }
  | { kind: "text"; text: string; truncated: boolean }
  | { kind: "csv"; rows: string[][]; truncated: boolean }
  | { kind: "office"; sections: OfficeSection[] }
  | { kind: "fallback"; reason: string };

const unavailable =
  "This format requires a compatible local preview converter. Download the original file.";

export function AttachmentPreview({
  media,
  auth,
  blob,
  downloadUrl,
  onClose,
}: {
  media: ChatroomMedia;
  auth: AuthClientPort;
  blob: Blob;
  downloadUrl: string;
  onClose: () => void;
}) {
  const { name, contentType, kind, objectPath, sizeBytes } = media;
  const dialog = useRef<HTMLDialogElement>(null);
  const [prepared, setPrepared] = useState<Prepared | null>(null);
  const [zoom, setZoom] = useState<PreviewZoom>(100);
  const [expanded, setExpanded] = useState(false);
  const [sectionIndex, setSectionIndex] = useState(0);
  const [rowPage, setRowPage] = useState(0);
  const [pdfPage, setPdfPage] = useState(1);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => {
      if (element?.open) element.close();
    };
  }, []);
  useEffect(() => {
    let active = true,
      previewUrl = "";
    const conversion = new AbortController();
    async function prepare() {
      try {
        const format = attachmentPreviewFormat({ name, contentType, kind });
        let result: Prepared;
        if (format.kind === "image") {
          const image = isPortableImageMime(format.mime)
            ? await createPortableImagePreview(
                blob,
                format.mime,
                conversion.signal,
              )
            : new Blob([blob], { type: format.mime });
          if (!active) return;
          previewUrl = URL.createObjectURL(image);
          result = { kind: "image", url: previewUrl };
        } else if (format.kind === "pdf") {
          if (!(await isPdfDocument(blob)))
            throw new Error("This file does not contain a valid PDF header.");
          const pdf = await openPortablePdf(blob, conversion.signal);
          if (!active) {
            pdf.close();
            return;
          }
          result = { kind: "pdf", pdf };
        } else if (format.kind === "conversion") {
          const converted = await requestLegacyOfficePreview(
            auth,
            { name, contentType, kind, objectPath, sizeBytes },
            conversion.signal,
          );
          const pdf = await openPortablePdf(converted, conversion.signal);
          if (!active) {
            pdf.close();
            return;
          }
          previewUrl = URL.createObjectURL(converted);
          result = { kind: "pdf", pdf, browserUrl: previewUrl };
        } else if (format.kind === "text" || format.kind === "csv") {
          const content = await readPreviewText(blob);
          if (format.kind === "text") result = { kind: "text", ...content };
          else {
            const table = parsePreviewCsv(content.text);
            result = {
              kind: "csv",
              rows: table.rows,
              truncated: table.truncated || content.truncated,
            };
          }
        } else if (format.kind === "office") {
          result = {
            kind: "office",
            sections: await readOfficePreview(blob, name),
          };
        } else result = { kind: "fallback", reason: unavailable };
        if (active) setPrepared(result);
      } catch (error) {
        if (active)
          setPrepared({
            kind: "fallback",
            reason:
              error instanceof Error ? error.message : "Preview unavailable.",
          });
      }
    }
    void prepare();
    return () => {
      active = false;
      conversion.abort();
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [blob, name, contentType, kind, auth, objectPath, sizeBytes]);
  function shiftZoom(direction: number) {
    setZoom(
      (current) =>
        PREVIEW_ZOOM_LEVELS[
          Math.max(
            0,
            Math.min(
              PREVIEW_ZOOM_LEVELS.length - 1,
              PREVIEW_ZOOM_LEVELS.indexOf(current) + direction,
            ),
          )
        ],
    );
  }
  function failedImage() {
    setPrepared({
      kind: "fallback",
      reason:
        "This image cannot be decoded by your browser. Download the original file.",
    });
  }
  const canZoom =
    prepared?.kind === "pdf" ||
    prepared?.kind === "image" ||
    prepared?.kind === "text" ||
    prepared?.kind === "csv" ||
    prepared?.kind === "office";
  const tableRows =
    prepared?.kind === "csv"
      ? prepared.rows
      : prepared?.kind === "office"
        ? prepared.sections[sectionIndex].rows
        : undefined;
  const rowStart = rowPage * 50;
  const rowEnd = Math.min(rowStart + 50, tableRows?.length || 0);
  const pageRows = tableRows?.slice(rowStart, rowEnd) || [];
  return h(
    "dialog",
    {
      ref: dialog,
      className: "chatroom-preview-dialog",
      "aria-label": "Attachment preview: " + media.name,
      "data-expanded": expanded ? "true" : "false",
      onCancel: (event: { preventDefault(): void }) => {
        event.preventDefault();
        onClose();
      },
    },
    h(
      "header",
      { className: "chatroom-preview-header" },
      h("strong", null, media.name),
      h(
        "button",
        {
          type: "button",
          onClick: onClose,
          autoFocus: true,
          "aria-label": "Close preview",
        },
        "Close",
      ),
    ),
    h(
      "div",
      {
        className: "chatroom-preview-toolbar",
        role: "group",
        "aria-label": "Preview controls",
      },
      canZoom
        ? h(
            "button",
            {
              type: "button",
              disabled: zoom === 50,
              onClick: () => shiftZoom(-1),
              "aria-label": "Zoom out",
            },
            "−",
          )
        : null,
      canZoom
        ? h(
            "button",
            {
              type: "button",
              onClick: () => setZoom(100),
              "aria-label": "Reset zoom",
            },
            zoom + "%",
          )
        : null,
      canZoom
        ? h(
            "button",
            {
              type: "button",
              disabled: zoom === 400,
              onClick: () => shiftZoom(1),
              "aria-label": "Zoom in",
            },
            "+",
          )
        : null,
      prepared?.kind === "pdf"
        ? h(
            "button",
            {
              type: "button",
              disabled: pdfPage === 1,
              onClick: () => setPdfPage((p) => p - 1),
              "aria-label": "Previous page",
            },
            "Previous",
          )
        : null,
      prepared?.kind === "pdf"
        ? h(
            "span",
            { role: "status" },
            "Page " + pdfPage + " / " + prepared.pdf.document.numPages,
          )
        : null,
      prepared?.kind === "pdf"
        ? h(
            "button",
            {
              type: "button",
              disabled: pdfPage >= prepared.pdf.document.numPages,
              onClick: () => setPdfPage((p) => p + 1),
              "aria-label": "Next page",
            },
            "Next",
          )
        : null,
      prepared?.kind === "office" && prepared.sections.length > 1
        ? h(
            "button",
            {
              type: "button",
              disabled: sectionIndex === 0,
              onClick: () => {
                setSectionIndex((i) => i - 1);
                setRowPage(0);
              },
              "aria-label": "Previous section",
            },
            "Previous",
          )
        : null,
      prepared?.kind === "office" && prepared.sections.length > 1
        ? h(
            "span",
            { role: "status" },
            sectionIndex + 1 + " / " + prepared.sections.length,
          )
        : null,
      prepared?.kind === "office" && prepared.sections.length > 1
        ? h(
            "button",
            {
              type: "button",
              disabled: sectionIndex + 1 >= prepared.sections.length,
              onClick: () => {
                setSectionIndex((i) => i + 1);
                setRowPage(0);
              },
              "aria-label": "Next section",
            },
            "Next",
          )
        : null,
      h(
        "button",
        {
          type: "button",
          onClick: () => setExpanded((value) => !value),
          "aria-pressed": expanded,
        },
        expanded ? "Exit full screen" : "Full screen",
      ),
      tableRows && tableRows.length > 50
        ? h(
            "button",
            {
              type: "button",
              disabled: rowPage === 0,
              onClick: () => setRowPage((i) => i - 1),
              "aria-label": "Previous rows",
            },
            "Previous rows",
          )
        : null,
      tableRows && tableRows.length > 50
        ? h(
            "span",
            { role: "status" },
            "Rows " + (rowStart + 1) + "–" + rowEnd + " of " + tableRows.length,
          )
        : null,
      tableRows && tableRows.length > 50
        ? h(
            "button",
            {
              type: "button",
              disabled: rowEnd >= tableRows.length,
              onClick: () => setRowPage((i) => i + 1),
              "aria-label": "Next rows",
            },
            "Next rows",
          )
        : null,
      prepared?.kind === "pdf"
        ? h(
            "a",
            {
              href: prepared.browserUrl || downloadUrl,
              target: "_blank",
              rel: "noopener noreferrer",
            },
            "Open in browser",
          )
        : null,
      h("a", { href: downloadUrl, download: media.name }, "Download original"),
    ),
    h(
      "div",
      { className: "chatroom-preview-body", "data-zoom": zoom },
      !prepared
        ? h("p", { role: "status" }, "Preparing preview…")
        : prepared.kind === "image"
          ? h("img", {
              src: prepared.url,
              alt: media.name,
              onError: failedImage,
            })
          : prepared.kind === "pdf"
            ? h(PdfPreviewPage, {
                key: pdfPage + ":" + zoom,
                pdf: prepared.pdf,
                page: pdfPage,
                zoom,
              })
            : prepared.kind === "text"
              ? h(
                  "div",
                  { className: "chatroom-preview-text" },
                  prepared.truncated
                    ? h(
                        "p",
                        { role: "status" },
                        "Preview limited to the first 1 MiB. Download for the complete file.",
                      )
                    : null,
                  h("pre", null, prepared.text),
                )
              : prepared.kind === "csv"
                ? h(
                    "div",
                    { className: "chatroom-preview-text" },
                    prepared.truncated
                      ? h(
                          "p",
                          { role: "status" },
                          "Preview limited to 1 MiB, 1,000 rows and 100 columns. Download for the complete file.",
                        )
                      : null,
                    h(
                      "table",
                      { "aria-label": "CSV preview" },
                      h(
                        "tbody",
                        null,
                        pageRows.map((row, i) =>
                          h(
                            "tr",
                            { key: i },
                            row.map((cell, j) => h("td", { key: j }, cell)),
                          ),
                        ),
                      ),
                    ),
                  )
                : prepared.kind === "office"
                  ? h(
                      "div",
                      { className: "chatroom-preview-text" },
                      h(
                        "p",
                        { role: "status" },
                        "Local content preview. Formatting, charts, images, page layout and uncached calculations may differ. Preview limits: 40 sections, 1,000 rows, 100 columns and 1 MiB of text. Download the original for full fidelity.",
                      ),
                      h("h3", null, prepared.sections[sectionIndex].title),
                      ...prepared.sections[sectionIndex].paragraphs.map(
                        (text, i) => h("p", { key: i }, text),
                      ),
                      prepared.sections[sectionIndex].rows
                        ? h(
                            "table",
                            { "aria-label": "Spreadsheet content preview" },
                            h(
                              "tbody",
                              null,
                              pageRows.map((row, i) =>
                                h(
                                  "tr",
                                  { key: i },
                                  row.map((cell, j) =>
                                    h("td", { key: j }, cell),
                                  ),
                                ),
                              ),
                            ),
                          )
                        : null,
                    )
                  : h("p", { role: "status" }, prepared.reason),
    ),
  );
}
