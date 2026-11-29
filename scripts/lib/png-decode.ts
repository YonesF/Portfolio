/**
 * Minimal PNG decoder for the hero-art pipeline. Handles what image tools
 * export by default: 8- or 16-bit greyscale, RGB, palette and alpha images,
 * non-interlaced. Output is always 8-bit RGBA.
 */
import { inflateSync } from 'node:zlib';

export interface RGBAImage {
  w: number;
  h: number;
  /** RGBA, 4 bytes per pixel, row-major. */
  data: Uint8Array;
}

const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
const CHANNELS: Record<number, number> = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

export function decodePNG(buf: Uint8Array): RGBAImage {
  for (let i = 0; i < 8; i++) if (buf[i] !== SIGNATURE[i]) throw new Error('Not a PNG file');
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let pos = 8;
  let w = 0;
  let h = 0;
  let depth = 0;
  let type = 0;
  let interlace = 0;
  let palette: Uint8Array | null = null;
  let trns: Uint8Array | null = null;
  const idat: Uint8Array[] = [];
  while (pos + 8 <= buf.length) {
    const len = view.getUint32(pos);
    const name = String.fromCharCode(buf[pos + 4], buf[pos + 5], buf[pos + 6], buf[pos + 7]);
    const body = buf.subarray(pos + 8, pos + 8 + len);
    if (name === 'IHDR') {
      w = view.getUint32(pos + 8);
      h = view.getUint32(pos + 12);
      depth = body[8];
      type = body[9];
      interlace = body[12];
    } else if (name === 'PLTE') palette = body;
    else if (name === 'tRNS') trns = body;
    else if (name === 'IDAT') idat.push(body);
    else if (name === 'IEND') break;
    pos += 12 + len;
  }
  if (interlace) throw new Error('Interlaced PNGs are not supported: export the image again without interlacing');
  const channels = CHANNELS[type];
  if (!channels) throw new Error(`Unsupported PNG colour type ${type}`);
  if (type === 3 && !palette) throw new Error('Palette PNG without a PLTE chunk');

  const bitsPerPixel = channels * depth;
  const bpp = Math.max(1, bitsPerPixel >> 3);
  const stride = Math.ceil((w * bitsPerPixel) / 8);
  const raw = inflateSync(Buffer.concat(idat));
  if (raw.length < (stride + 1) * h) throw new Error('PNG image data is truncated');

  // Undo the per-row filters.
  const px = new Uint8Array(stride * h);
  let prev = new Uint8Array(stride);
  for (let y = 0; y < h; y++) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const out = px.subarray(y * stride, (y + 1) * stride);
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? out[x - bpp] : 0;
      const b = prev[x];
      const c = x >= bpp ? prev[x - bpp] : 0;
      let v = line[x];
      if (filter === 1) v += a;
      else if (filter === 2) v += b;
      else if (filter === 3) v += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      } else if (filter !== 0) throw new Error(`Unknown PNG filter ${filter}`);
      out[x] = v & 255;
    }
    prev = out;
  }

  // Sample i of row y, as 8 bits (palette indices are returned unscaled).
  const max = (1 << depth) - 1;
  const sample = (y: number, i: number): number => {
    const row = y * stride;
    if (depth === 8) return px[row + i];
    if (depth === 16) return px[row + i * 2];
    const bit = i * depth;
    const v = (px[row + (bit >> 3)] >> (8 - depth - (bit & 7))) & max;
    return type === 3 ? v : Math.round((v * 255) / max);
  };
  // 16-bit samples compared at full precision for tRNS colour keys.
  const sample16 = (y: number, i: number): number =>
    depth === 16 ? (px[y * stride + i * 2] << 8) | px[y * stride + i * 2 + 1] : sample(y, i);
  const keyAt = (i: number): number => (trns ? (trns[i * 2] << 8) | trns[i * 2 + 1] : -1);

  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      if (type === 3) {
        const idx = sample(y, x);
        data[o] = palette![idx * 3];
        data[o + 1] = palette![idx * 3 + 1];
        data[o + 2] = palette![idx * 3 + 2];
        data[o + 3] = trns && idx < trns.length ? trns[idx] : 255;
      } else if (type === 0 || type === 4) {
        const g = sample(y, x * channels);
        data[o] = data[o + 1] = data[o + 2] = g;
        if (type === 4) data[o + 3] = sample(y, x * 2 + 1);
        else data[o + 3] = trns && sample16(y, x) === keyAt(0) ? 0 : 255;
      } else {
        const r = sample(y, x * channels);
        const g = sample(y, x * channels + 1);
        const b = sample(y, x * channels + 2);
        data[o] = r;
        data[o + 1] = g;
        data[o + 2] = b;
        if (type === 6) data[o + 3] = sample(y, x * 4 + 3);
        else {
          const keyed =
            trns &&
            sample16(y, x * 3) === keyAt(0) &&
            sample16(y, x * 3 + 1) === keyAt(1) &&
            sample16(y, x * 3 + 2) === keyAt(2);
          data[o + 3] = keyed ? 0 : 255;
        }
      }
    }
  }
  return { w, h, data };
}
