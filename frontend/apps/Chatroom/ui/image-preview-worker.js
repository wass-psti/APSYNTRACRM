// Decode only the first TIFF image directory.
// This same-origin worker is disposable; the caller terminates it on timeout.
const MAX_PIXELS = 24_000_000;
function dimensions(width, height) {
  if (
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width < 1 ||
    height < 1 ||
    width > 16384 ||
    height > 16384 ||
    width * height > MAX_PIXELS
  ) {
    throw new Error("Image exceeds the local preview dimension limit.");
  }
}
async function tiff(buffer) {
  const header = new DataView(buffer);
  if (buffer.byteLength < 8) throw new Error("Invalid TIFF header.");
  const order = header.getUint16(0);
  if (
    (order !== 0x4949 && order !== 0x4d4d) ||
    header.getUint16(2, order === 0x4949) !== 42
  )
    throw new Error("Unsupported TIFF header.");
  await import("./generated/chatroom-pako-inflate.js");
  await import("./generated/chatroom-utif-decoder.js");
  const ifds = self.UTIF.decode(buffer);
  const image = ifds.find((ifd) => ifd.t256?.[0] && ifd.t257?.[0]);
  if (!image) throw new Error("No readable TIFF image.");
  const width = image.t256[0],
    height = image.t257[0];
  dimensions(width, height);
  const bits = image.t258 || [1];
  const samples = image.t277?.[0] || bits.length;
  if (
    !Number.isInteger(samples) ||
    samples < 1 ||
    samples > 4 ||
    bits.length > 4 ||
    bits.some((value) => !Number.isInteger(value) || value < 1 || value > 16)
  )
    throw new Error("Unsupported TIFF sample layout.");
  const compression = image.t259?.[0] || 1;
  const photometric = image.t262?.[0] ?? 2;
  // UTIF silently produces blank pixels for unimplemented codec/color combinations.
  if (
    ![1, 3, 4, 5, 8, 32773].includes(compression) ||
    ![0, 1, 2, 3, 5].includes(photometric) ||
    image.t284?.[0] === 2 ||
    bits.some((value) => value !== bits[0])
  ) {
    throw new Error("Unsupported TIFF encoding.");
  }
  const validLayout =
    (photometric === 0 && samples === 1 && [1, 4, 8].includes(bits[0])) ||
    (photometric === 1 && samples === 1 && [1, 2, 8, 16].includes(bits[0])) ||
    (photometric === 2 &&
      [3, 4].includes(samples) &&
      [8, 16].includes(bits[0]) &&
      bits.length === samples) ||
    (photometric === 3 &&
      samples === 1 &&
      bits[0] === 8 &&
      image.t320?.length === 768) ||
    (photometric === 5 && samples === 4 && bits[0] === 8 && bits.length === 4);
  if (!validLayout) throw new Error("Unsupported TIFF color layout.");
  const offsets = image.t273 || image.t324;
  const counts = image.t279 || image.t325;
  if (
    !offsets?.length ||
    offsets.length !== counts?.length ||
    offsets.some(
      (offset, index) =>
        !Number.isSafeInteger(offset) ||
        offset < 8 ||
        !Number.isSafeInteger(counts[index]) ||
        counts[index] < 1 ||
        offset + counts[index] > buffer.byteLength,
    )
  )
    throw new Error("Invalid TIFF image offsets.");
  const tiled = !!image.t322;
  const rowBytes = Math.ceil((width * bits[0] * samples) / 8);
  const tileWidth = tiled ? image.t322[0] : width;
  const tileHeight = tiled
    ? image.t323?.[0]
    : Math.min(image.t278?.[0] || height, height);
  dimensions(tileWidth, tileHeight);
  const expectedChunks =
    Math.ceil(width / tileWidth) * Math.ceil(height / tileHeight);
  if (offsets.length !== expectedChunks)
    throw new Error("Incomplete TIFF image data.");
  const chunkLimit =
    Math.ceil((tileWidth * bits[0] * samples) / 8) * tileHeight;
  if (
    compression === 1 &&
    counts.some((count, index) => {
      const required = tiled
        ? chunkLimit
        : rowBytes * Math.min(tileHeight, height - index * tileHeight);
      return count < required;
    })
  )
    throw new Error("Truncated TIFF pixels.");
  // UTIF calls pako.inflate; cap its streaming output before accumulating it.
  // The worker is one-use, so this adapter cannot affect any other application.
  self.pako.inflate = (bytes) => {
    const inflater = new self.pako.Inflate({ chunkSize: 65536 });
    const chunks = [];
    let size = 0;
    inflater.onData = (chunk) => {
      size += chunk.length;
      if (size > chunkLimit)
        throw new Error("TIFF inflated data exceeds dimensions.");
      chunks.push(chunk);
    };
    inflater.push(bytes, true);
    if (inflater.err || !inflater.ended)
      throw new Error("Invalid TIFF compressed data.");
    const output = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      output.set(chunk, offset);
      offset += chunk.length;
    }
    return output;
  };
  self.UTIF.decodeImage(buffer, image, ifds);
  if (image.width !== width || image.height !== height || !image.data)
    throw new Error("TIFF decoding failed.");
  const rgba = self.UTIF.toRGBA8(image);
  if (rgba.length !== width * height * 4)
    throw new Error("Invalid TIFF pixel data.");
  return {
    image: new ImageData(new Uint8ClampedArray(rgba), width, height),
    orientation: [1, 2, 3, 4, 5, 6, 7, 8].includes(image.t274?.[0])
      ? image.t274[0]
      : 1,
  };
}
self.onmessage = async ({ data }) => {
  try {
    const { buffer, mime } = data;
    if (
      !(buffer instanceof ArrayBuffer) ||
      buffer.byteLength === 0 ||
      buffer.byteLength > 20 * 1024 * 1024
    )
      throw new Error("Image exceeds the local preview file limit.");
    const decoded = mime === "image/tiff" ? await tiff(buffer) : null;
    if (!decoded) throw new Error("Unsupported portable image format.");
    const { image, orientation } = decoded;
    self.postMessage(
      {
        width: image.width,
        height: image.height,
        pixels: image.data,
        orientation,
      },
      [image.data.buffer],
    );
  } catch {
    self.postMessage({
      error:
        "This image cannot be converted locally. Download the original file.",
    });
  }
};
