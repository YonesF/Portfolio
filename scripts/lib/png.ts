/**
 * Minimal PNG encoder. Pixel art rarely needs more than 256 colours, so the
 * image is written as an indexed PNG (PLTE + tRNS) whenever it fits, which
 * keeps the sprite sheets and parallax layers very small.
 */
import { deflateSync } from 'node:zlib';
import type { Pixmap } from './pixmap.ts';

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), Buffer.from(data)]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function header(w: number, h: number, colorType: number, bitDepth: number): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = bitDepth;
  ihdr[9] = colorType;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  return chunk('IHDR', ihdr);
}

export function encodePNG(img: Pixmap): Buffer {
  const { w, h, data } = img;
  const index = new Map<number, number>();
  const colors: number[] = [];
  const indices = new Uint8Array(w * h);
  let indexed = true;
  for (let p = 0; p < w * h; p++) {
    const i = p * 4;
    const a = data[i + 3];
    const key = a === 0 ? 0 : ((data[i] << 24) | (data[i + 1] << 16) | (data[i + 2] << 8) | a) >>> 0;
    let idx = index.get(key);
    if (idx === undefined) {
      if (colors.length >= 256) {
        indexed = false;
        break;
      }
      idx = colors.length;
      index.set(key, idx);
      colors.push(key);
    }
    indices[p] = idx;
  }

  if (indexed) {
    const depth = colors.length <= 2 ? 1 : colors.length <= 4 ? 2 : colors.length <= 16 ? 4 : 8;
    const perByte = 8 / depth;
    const stride = Math.ceil(w / perByte);
    const raw = Buffer.alloc((stride + 1) * h);
    for (let y = 0; y < h; y++) {
      const row = y * (stride + 1);
      raw[row] = 0;
      for (let x = 0; x < w; x++) {
        const v = indices[y * w + x];
        const byte = row + 1 + Math.floor(x / perByte);
        const shift = 8 - depth * ((x % perByte) + 1);
        raw[byte] |= v << shift;
      }
    }
    const plte = Buffer.alloc(colors.length * 3);
    const trns = Buffer.alloc(colors.length);
    let needsAlpha = false;
    colors.forEach((c, i) => {
      plte[i * 3] = c >>> 24;
      plte[i * 3 + 1] = (c >>> 16) & 255;
      plte[i * 3 + 2] = (c >>> 8) & 255;
      trns[i] = c & 255;
      if ((c & 255) !== 255) needsAlpha = true;
    });
    return Buffer.concat([
      SIGNATURE,
      header(w, h, 3, depth),
      chunk('PLTE', plte),
      ...(needsAlpha ? [chunk('tRNS', trns)] : []),
      chunk('IDAT', deflateSync(raw, { level: 9 })),
      chunk('IEND', new Uint8Array(0)),
    ]);
  }

  // Truecolour + alpha with per-row adaptive filtering.
  const stride = w * 4;
  const raw = Buffer.alloc((stride + 1) * h);
  const prev = new Uint8Array(stride);
  const cur = new Uint8Array(stride);
  const out = new Uint8Array(stride);
  for (let y = 0; y < h; y++) {
    cur.set(data.subarray(y * stride, (y + 1) * stride));
    let bestFilter = 0;
    let bestScore = Infinity;
    let best = new Uint8Array(stride);
    for (let f = 0; f < 5; f++) {
      let score = 0;
      for (let x = 0; x < stride; x++) {
        const a = x >= 4 ? cur[x - 4] : 0;
        const b = prev[x];
        const c = x >= 4 ? prev[x - 4] : 0;
        let v: number;
        if (f === 0) v = cur[x];
        else if (f === 1) v = cur[x] - a;
        else if (f === 2) v = cur[x] - b;
        else if (f === 3) v = cur[x] - ((a + b) >> 1);
        else {
          const pa = Math.abs(b - c);
          const pb = Math.abs(a - c);
          const pc = Math.abs(a + b - 2 * c);
          v = cur[x] - (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
        }
        out[x] = v & 255;
        score += out[x] < 128 ? out[x] : 256 - out[x];
      }
      if (score < bestScore) {
        bestScore = score;
        bestFilter = f;
        best = out.slice();
      }
    }
    raw[y * (stride + 1)] = bestFilter;
    raw.set(best, y * (stride + 1) + 1);
    prev.set(cur);
  }
  return Buffer.concat([
    SIGNATURE,
    header(w, h, 6, 8),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', new Uint8Array(0)),
  ]);
}
