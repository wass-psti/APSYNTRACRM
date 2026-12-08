// The worker is served as a separate static asset next to the generated host.
// No original attachment is rewritten or sent to another service.
export function isPortableImageMime(mime: string) {
  return ["image/heic", "image/heif", "image/tiff"].includes(mime);
}

type DecodedImage = {
  width: number;
  height: number;
  pixels: Uint8ClampedArray;
  orientation?: number;
  error?: string;
};

export async function createPortableImagePreview(
  blob: Blob,
  mime: string,
  signal: AbortSignal,
): Promise<Blob> {
  if (
    !isPortableImageMime(mime) ||
    blob.size < 1 ||
    blob.size > 20 * 1024 * 1024
  )
    throw new Error("Image exceeds the local preview file limit.");
  const buffer = await blob.arrayBuffer();
  if (signal.aborted) throw new Error("Preview closed.");
  const directory = new URL(".", import.meta.url);
  const workerUrl = new URL("../image-preview-worker.js", directory);
  const image = await new Promise<DecodedImage>((resolve, reject) => {
    const worker = new Worker(workerUrl, { type: "module" });
    function cleanup() {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
      worker.terminate();
    }
    function abort() {
      cleanup();
      reject(new Error("Preview closed."));
    }
    const timer = setTimeout(() => {
      cleanup();
      reject(
        new Error("Image conversion timed out. Download the original file."),
      );
    }, 30_000);
    signal.addEventListener("abort", abort, { once: true });
    worker.onmessage = ({ data }: MessageEvent<DecodedImage>) => {
      cleanup();
      if (data.error) reject(new Error(data.error));
      else resolve(data);
    };
    worker.onerror = () => {
      cleanup();
      reject(
        new Error(
          "Local image converter unavailable. Download the original file.",
        ),
      );
    };
    try {
      worker.postMessage({ buffer, mime }, [buffer]);
    } catch (error) {
      cleanup();
      reject(error);
    }
  });
  if (signal.aborted) throw new Error("Preview closed.");
  const { width, height, pixels } = image;
  if (
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width < 1 ||
    height < 1 ||
    width > 16384 ||
    height > 16384 ||
    width * height > 24_000_000 ||
    !(pixels instanceof Uint8ClampedArray) ||
    pixels.length !== width * height * 4
  )
    throw new Error("Invalid decoded image.");
  const source = document.createElement("canvas");
  const canvas = document.createElement("canvas");
  source.width = width;
  source.height = height;
  const orientation = image.orientation || 1;
  canvas.width = orientation >= 5 ? height : width;
  canvas.height = orientation >= 5 ? width : height;
  try {
    const sourceContext = source.getContext("2d");
    const context = canvas.getContext("2d");
    if (!sourceContext || !context)
      throw new Error("Image canvas unavailable.");
    sourceContext.putImageData(
      new ImageData(new Uint8ClampedArray(pixels), width, height),
      0,
      0,
    );
    // TIFF stores orientation as metadata.
    switch (orientation) {
      case 2:
        context.transform(-1, 0, 0, 1, width, 0);
        break;
      case 3:
        context.transform(-1, 0, 0, -1, width, height);
        break;
      case 4:
        context.transform(1, 0, 0, -1, 0, height);
        break;
      case 5:
        context.transform(0, 1, 1, 0, 0, 0);
        break;
      case 6:
        context.transform(0, 1, -1, 0, height, 0);
        break;
      case 7:
        context.transform(0, -1, -1, 0, height, width);
        break;
      case 8:
        context.transform(0, -1, 1, 0, 0, width);
        break;
    }
    context.drawImage(source, 0, 0);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (result) =>
          result
            ? resolve(result)
            : reject(new Error("Unable to prepare image preview.")),
        "image/png",
      ),
    );
  } finally {
    source.width = source.height = canvas.width = canvas.height = 1;
  }
}
