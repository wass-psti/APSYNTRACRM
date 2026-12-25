import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { renderPdfWhileVisible } from "./pdf-render-visibility.ts";

const MAX_INPUT_BYTES = 20 * 1024 * 1024;
const MAX_PIXELS = 24_000_000;
const MAX_EDGE = 16384;
const TIMEOUT_MS = 30_000;

export type PortablePdf = {
  document: PDFDocumentProxy;
  close: () => void;
};

// A cancellation/timeout guard covers both asynchronous loading and rendering.
function operationGuard(signal: AbortSignal, onStop: () => void) {
  let rejectOperation: (error: Error) => void = () => {};
  let stopped = false;
  const promise = new Promise<never>((_, reject) => {
    rejectOperation = reject;
  });
  const stop = (error: Error) => {
    if (stopped) return;
    stopped = true;
    rejectOperation(error);
    onStop();
  };
  const abort = () => stop(new Error("Preview closed."));
  const timer = setTimeout(
    () => stop(new Error("PDF preview timed out. Download the original file.")),
    TIMEOUT_MS,
  );
  signal.addEventListener("abort", abort, { once: true });
  if (signal.aborted) abort();
  return {
    promise,
    stop,
    dispose() {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
    },
  };
}

export async function openPortablePdf(
  blob: Blob,
  signal: AbortSignal,
  assetsBase?: string,
): Promise<PortablePdf> {
  if (blob.size < 1 || blob.size > MAX_INPUT_BYTES)
    throw new Error("PDF exceeds the local preview file limit.");
  if (signal.aborted) throw new Error("Preview closed.");
  // The built React host and these pinned assets share the generated directory.
  const base = assetsBase
    ? new URL(assetsBase)
    : new URL("pdfjs/", new URL(".", import.meta.url));
  const moduleUrl = new URL("pdf.mjs", base).href;
  const pdfjs: typeof import("pdfjs-dist") = await import(
    /* @vite-ignore */ moduleUrl
  );
  const data = new Uint8Array(await blob.arrayBuffer());
  if (signal.aborted) throw new Error("Preview closed.");
  const worker = new Worker(new URL("pdf.worker.mjs", base), {
    type: "module",
  });
  const bridge = pdfjs.PDFWorker.create({ port: worker });
  const task = pdfjs.getDocument({
    data,
    worker: bridge,
    cMapUrl: new URL("cmaps/", base).href,
    cMapPacked: true,
    standardFontDataUrl: new URL("standard_fonts/", base).href,
    iccUrl: new URL("iccs/", base).href,
    disableFontFace: true,
    useSystemFonts: false,
    useWasm: false,
    disableWorkerRendering: true,
    enableXfa: false,
    stopAtErrors: true,
    maxImageSize: MAX_PIXELS,
    canvasMaxAreaInBytes: MAX_PIXELS * 4,
  });
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    signal.removeEventListener("abort", close);
    // Do not leave a failed/unresponsive worker alive indefinitely.
    const timer = setTimeout(() => worker.terminate(), 1000);
    void task
      .destroy()
      .catch(() => {})
      .finally(() => {
        clearTimeout(timer);
        bridge.destroy();
        worker.terminate();
      });
  };
  const guard = operationGuard(signal, close);
  task.onPassword = () =>
    guard.stop(
      new Error("This PDF is password protected. Download the original file."),
    );
  try {
    const document = await Promise.race([task.promise, guard.promise]);
    if (signal.aborted) throw new Error("Preview closed.");
    signal.addEventListener("abort", close, { once: true });
    return { document, close };
  } catch (error) {
    close();
    throw error;
  } finally {
    guard.dispose();
  }
}

// Limit raster resolution, not the number of pages or available zoom controls.
async function renderVisiblePdfPage(
  pdf: PortablePdf,
  pageNumber: number,
  zoom: number,
  canvas: HTMLCanvasElement,
  signal: AbortSignal,
) {
  if (signal.aborted) throw new Error("Preview closed.");
  let render: RenderTask | undefined;
  const guard = operationGuard(signal, () => render?.cancel());
  try {
    const page = await Promise.race([
      pdf.document.getPage(pageNumber),
      guard.promise,
    ]);
    if (signal.aborted) throw new Error("Preview closed.");
    const original = page.getViewport({ scale: 1 });
    const { width, height } = original;
    if (
      !Number.isFinite(width) ||
      !Number.isFinite(height) ||
      width <= 0 ||
      height <= 0
    )
      throw new Error("Invalid PDF page dimensions.");
    const scale = Math.min(
      (zoom / 100) * 1.5,
      (MAX_EDGE - 1) / width,
      (MAX_EDGE - 1) / height,
      Math.sqrt((MAX_PIXELS - MAX_EDGE * 2) / (width * height)),
    );
    const viewport = page.getViewport({ scale });
    canvas.width = Math.max(1, Math.ceil(viewport.width));
    canvas.height = Math.max(1, Math.ceil(viewport.height));
    const canvasContext = canvas.getContext("2d");
    if (!canvasContext) throw new Error("PDF canvas unavailable.");
    render = page.render({ canvas, canvasContext, viewport });
    await Promise.race([render.promise, guard.promise]);
  } finally {
    guard.dispose();
  }
}

export function renderPortablePdfPage(
  pdf: PortablePdf,
  pageNumber: number,
  zoom: number,
  canvas: HTMLCanvasElement,
  signal: AbortSignal,
) {
  if (signal.aborted) return Promise.reject(new Error("Preview closed."));
  return renderPdfWhileVisible(
    (attempt) => renderVisiblePdfPage(pdf, pageNumber, zoom, canvas, attempt),
    signal,
  );
}
