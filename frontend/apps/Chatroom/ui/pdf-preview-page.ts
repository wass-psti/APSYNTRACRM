import { createElement as h, useEffect, useRef, useState } from "react";
import {
  renderPortablePdfPage,
  type PortablePdf,
} from "./portable-pdf-preview.ts";

export function PdfPreviewPage({
  pdf,
  page,
  zoom,
}: {
  pdf: PortablePdf;
  page: number;
  zoom: number;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">(
    "loading",
  );
  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const controller = new AbortController();
    void renderPortablePdfPage(pdf, page, zoom, element, controller.signal)
      .then(() => {
        if (!controller.signal.aborted) setStatus("ready");
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus("failed");
      });
    return () => controller.abort();
  }, [pdf, page, zoom]);
  return h(
    "div",
    { className: "chatroom-preview-pdf-page" },
    status !== "ready"
      ? h(
          "p",
          { role: "status" },
          status === "failed"
            ? "This PDF page could not be rendered. Download the original file."
            : "Rendering PDF page…",
        )
      : null,
    h("canvas", {
      ref: canvas,
      role: "img",
      "aria-label": "PDF page " + page + " of " + pdf.document.numPages,
      "data-rendered-page": status === "ready" ? page : undefined,
      hidden: status !== "ready",
    }),
  );
}
