// Reading and writing PNG images (8 bits per channel, RGB or RGBA, not
// interlaced), with Node's zlib and nothing else. Enough for the census tiles
// and for the rasters embedded in figures.

import { deflateSync, inflateSync } from "node:zlib";

export interface Image {
  readonly width: number;
  readonly height: number;
  /** 3 (RGB) or 4 (RGBA) bytes per pixel. */
  readonly channels: 3 | 4;
  readonly data: Uint8Array;
}

/** Decode a PNG file. */
export function decodePng(file: Uint8Array): Image {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  let width = 0, height = 0, channels: 3 | 4 = 3;
  const idat: Uint8Array[] = [];
  for (let at = 8; at < file.length;) {
    const length = view.getUint32(at), type = String.fromCharCode(...file.subarray(at + 4, at + 8));
    const body = file.subarray(at + 8, at + 8 + length);
    if (type === "IHDR") {
      width = view.getUint32(at + 8); height = view.getUint32(at + 12);
      const depth = body[8], color = body[9], interlace = body[12];
      if (depth !== 8 || (color !== 2 && color !== 6) || interlace !== 0) throw new Error(`unsupported PNG (depth ${depth}, color type ${color}, interlace ${interlace})`);
      channels = color === 2 ? 3 : 4;
    } else if (type === "IDAT") idat.push(body);
    at += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(idat)), stride = width * channels;
  const data = new Uint8Array(stride * height);
  // Each row starts with a filter byte: the row is stored as differences from
  // the pixel to the left (a), the one above (b), or a mix of them.
  for (let r = 0; r < height; r++) {
    const filter = raw[r * (stride + 1)]!, src = r * (stride + 1) + 1, dst = r * stride;
    for (let i = 0; i < stride; i++) {
      const a = i >= channels ? data[dst + i - channels]! : 0;
      const b = r > 0 ? data[dst + i - stride]! : 0;
      const c = i >= channels && r > 0 ? data[dst + i - stride - channels]! : 0;
      let predicted = 0;
      if (filter === 1) predicted = a;
      else if (filter === 2) predicted = b;
      else if (filter === 3) predicted = (a + b) >> 1;
      else if (filter === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); predicted = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      data[dst + i] = (raw[src + i]! + predicted) & 255;
    }
  }
  return { width, height, channels, data };
}

const CRC = new Int32Array(256).map((_, k) => { let c = k; for (let i = 0; i < 8; i++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
function chunk(type: string, body: Uint8Array): Buffer {
  const b = Buffer.alloc(12 + body.length);
  b.writeUInt32BE(body.length, 0); b.write(type, 4, "ascii"); b.set(body, 8);
  let c = -1;
  for (let i = 4; i < 8 + body.length; i++) c = CRC[(c ^ b[i]!) & 255]! ^ (c >>> 8);
  b.writeUInt32BE((c ^ -1) >>> 0, 8 + body.length);
  return b;
}

/** Encode an image as a PNG file. */
export function encodePng(image: Image): Buffer {
  const { width, height, channels, data } = image, stride = width * channels;
  const raw = Buffer.alloc(height * (stride + 1));
  for (let r = 0; r < height; r++) raw.set(data.subarray(r * stride, (r + 1) * stride), r * (stride + 1) + 1); // filter 0
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0); header.writeUInt32BE(height, 4); header[8] = 8; header[9] = channels === 3 ? 2 : 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", header), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", new Uint8Array())]);
}
