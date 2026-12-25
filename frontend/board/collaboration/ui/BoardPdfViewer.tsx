import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type MouseEvent,
} from "react";
import {
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  FileText,
  Download,
} from "lucide-react";
import {
  openPortablePdf,
  renderPortablePdfPage,
  type PortablePdf,
} from "../../../apps/Chatroom/ui/portable-pdf-preview";

export type PdfRenderState = { page: number; zoom: number };
type Props = {
  blob: Blob;
  assetsBase: string;
  url?: string;
  fileName: string;
  page: number;
  zoom: number;
  count: number;
  onCount: (count: number) => void;
  onPage: (page: number) => void;
  onZoom: (zoom: number) => void;
  onReady: (value: PdfRenderState | null) => void;
  onPoint: (event: MouseEvent<HTMLDivElement>) => void;
  annotate: boolean;
  children?: ReactNode;
};

function PdfPage({
  pdf,
  page,
  zoom,
  onReady,
}: {
  pdf: PortablePdf;
  page: number;
  zoom: number;
  onReady: Props["onReady"];
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">(
    "loading",
  );
  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const controller = new AbortController();
    onReady(null);
    void renderPortablePdfPage(pdf, page, zoom, element, controller.signal)
      .then(() => {
        if (!controller.signal.aborted) {
          setStatus("ready");
          onReady({ page, zoom });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setStatus("failed");
          onReady(null);
        }
      });
    return () => controller.abort();
  }, [pdf, page, zoom, onReady]);
  return (
    <>
      {status !== "ready" && (
        <p role="status">
          {status === "failed"
            ? "Could not render this PDF page. Download the original file."
            : "Rendering PDF page…"}
        </p>
      )}
      <canvas
        ref={canvas}
        role="img"
        aria-label={"PDF page " + page + " of " + pdf.document.numPages}
        data-rendered-page={status === "ready" ? page : undefined}
        hidden={status !== "ready"}
      />
    </>
  );
}

/** Uses only the already verified file bytes; no separate PDF service or upload. */
export function BoardPdfViewer({
  blob,
  assetsBase,
  url,
  fileName,
  page,
  zoom,
  count,
  onCount,
  onPage,
  onZoom,
  onReady,
  onPoint,
  annotate,
  children,
}: Props) {
  const [pdf, setPdf] = useState<PortablePdf | null>(null),
    [error, setError] = useState(""),
    [fallback, setFallback] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    onCount(0);
    onReady(null);
    void openPortablePdf(blob, controller.signal, assetsBase)
      .then((opened) => {
        if (controller.signal.aborted) {
          opened.close();
          return;
        }
        setPdf(opened);
        onCount(opened.document.numPages);
      })
      .catch((reason) => {
        if (!controller.signal.aborted)
          setError(
            reason instanceof Error ? reason.message : "Could not load PDF.",
          );
      });
    return () => controller.abort();
  }, [blob, assetsBase, onCount, onReady]);
  return (
    <div className="bu-pdf-viewer">
      <div
        className="bu-pdf-controls"
        role="group"
        aria-label="PDF page and zoom controls"
      >
        <button
          type="button"
          className="bu-icon"
          aria-label="Previous PDF page"
          disabled={page <= 1 || !count}
          onClick={() => onPage(Math.min(count, page - 1))}
        >
          <ChevronLeft size={18} />
        </button>
        <span>
          Page {count ? page : "–"} of {count || "–"}
        </span>
        <button
          type="button"
          className="bu-icon"
          aria-label="Next PDF page"
          disabled={!count || page >= count}
          onClick={() => onPage(page + 1)}
        >
          <ChevronRight size={18} />
        </button>
        <button
          type="button"
          className="bu-icon"
          aria-label="Zoom out PDF"
          disabled={!count || zoom <= 75}
          onClick={() => onZoom(zoom - 25)}
        >
          <Minus size={17} />
        </button>
        <button
          type="button"
          className="bu-secondary"
          aria-label="Reset PDF zoom"
          onClick={() => onZoom(100)}
        >
          {zoom}%
        </button>
        <button
          type="button"
          className="bu-icon"
          aria-label="Zoom in PDF"
          disabled={!count || zoom >= 200}
          onClick={() => onZoom(zoom + 25)}
        >
          <Plus size={17} />
        </button>
        {url && (
          <a
            className="bu-icon"
            href={url}
            download={fileName}
            aria-label="Download original PDF"
          >
            <Download size={18} />
          </a>
        )}
      </div>
      {error ? (
        <div className="bu-pdf-error" role="status">
          <FileText size={30} />
          <p>{error}</p>
          <button
            type="button"
            className="bu-secondary"
            onClick={() => setFallback((v) => !v)}
          >
            {fallback
              ? "Close original PDF preview"
              : "Open original PDF preview"}
          </button>
          {fallback && url && (
            <iframe src={url} title="Original PDF preview" sandbox="" />
          )}
        </div>
      ) : !pdf ? (
        <p role="status">Opening verified PDF…</p>
      ) : page >= 1 && page <= count ? (
        <div className="bu-pdf-page-scroll" key={page}>
          <div
            className={"bu-pdf-page" + (annotate ? " bu-file-annotating" : "")}
            style={{ width: zoom + "%" }}
            onClick={onPoint}
          >
            <PdfPage
              key={page + "-" + zoom}
              pdf={pdf}
              page={page}
              zoom={zoom}
              onReady={onReady}
            />
            {children}
          </div>
        </div>
      ) : (
        <p role="status">This annotation page is unavailable in the PDF.</p>
      )}
    </div>
  );
}
