// Decode the HEIF primary image or first TIFF image directory.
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
async function heif(buffer) {
  // This independently replaceable module is built from pinned upstream
  // sources, rather than an npm distribution with an older embedded codec.
  const { default: buildLibheif } =
    await import("./generated/chatroom-heif-decoder.js");
  const lib = await buildLibheif();
  if (lib.heif_get_version() !== "1.23.7")
    throw new Error("Unexpected HEIF decoder version.");
  const decoder = new lib.HeifDecoder();
  let images = [];
  try {
    images = decoder.decode(new Uint8Array(buffer));
    if (!images.length) throw new Error("No readable HEIF image.");
    const image = images.find((entry) => entry.is_primary()) || images[0];
    const width = image.get_width(),
      height = image.get_height();
    dimensions(width, height);
    // Copy only the interleaved RGBA channel while its native image is alive.
    // The HEIF decoder applies its container rotation/mirroring transforms.
    const decoded = await lib.heif_js_decode_image2(
      image.handle,
      lib.heif_colorspace.heif_colorspace_RGB,
      lib.heif_chroma.heif_chroma_interleaved_RGBA,
    );
    try {
      if (!decoded || decoded.code || !decoded.image)
        throw new Error("HEIF decoding failed.");
      const channel = decoded.channels?.find(
        (entry) => entry.id === lib.heif_channel.heif_channel_interleaved,
      );
      if (
        !channel ||
        channel.width !== width ||
        channel.height !== height ||
        !Number.isSafeInteger(channel.stride) ||
        channel.stride < width * 4 ||
        channel.data.length < channel.stride * height
      )
        throw new Error("Invalid HEIF pixels.");
      const pixels = new ImageData(width, height);
      for (let row = 0; row < height; row++) {
        const offset = row * channel.stride;
        pixels.data.set(
          channel.data.subarray(offset, offset + width * 4),
          row * width * 4,
        );
      }
      return { image: pixels, orientation: 1 };
    } finally {
      if (decoded?.image) lib.heif_image_release(decoded.image);
    }
  } finally {
    for (const image of images) image.free();
    if (decoder.decoder) lib.heif_context_free(decoder.decoder);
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
    const decoded =
      mime === "image/tiff"
        ? await tiff(buffer)
        : ["image/heic", "image/heif"].includes(mime)
          ? await heif(buffer)
          : null;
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
