/**
 * Tiny RGBA pixel buffer with the handful of drawing primitives the art
 * pipeline needs. Colours are packed 0xRRGGBBAA numbers.
 *
 * Only erasable TypeScript syntax is used so Node can run it directly.
 */

export type Color = number;

export const CLEAR: Color = 0;

export function hex(h: string, alpha = 255): Color {
  const v = parseInt(h.replace('#', ''), 16);
  return ((v << 8) | (alpha & 255)) >>> 0;
}

export function withAlpha(c: Color, alpha: number): Color {
  return ((c & 0xffffff00) | (alpha & 255)) >>> 0;
}

export function mix(a: Color, b: Color, t: number): Color {
  const ch = (c: Color, s: number) => (c >>> s) & 255;
  const lerp = (s: number) => Math.round(ch(a, s) + (ch(b, s) - ch(a, s)) * t) & 255;
  return ((lerp(24) << 24) | (lerp(16) << 16) | (lerp(8) << 8) | lerp(0)) >>> 0;
}

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** Ordered-dither threshold in (0, 1) for pixel (x, y). */
export function bayer(x: number, y: number): number {
  return (BAYER4[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
}

/** Deterministic PRNG (mulberry32) so every build paints identical art. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 2D value noise in [0, 1). */
export function valueNoise(seed: number): (x: number, y: number) => number {
  const r = rng(seed);
  const table = new Float32Array(1024);
  for (let i = 0; i < table.length; i++) table[i] = r();
  const at = (ix: number, iy: number) => table[((ix * 374761393 + iy * 668265263) >>> 0) % 1021];
  const smooth = (t: number) => t * t * (3 - 2 * t);
  return (x: number, y: number) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = smooth(x - ix);
    const fy = smooth(y - iy);
    const a = at(ix, iy);
    const b = at(ix + 1, iy);
    const c = at(ix, iy + 1);
    const d = at(ix + 1, iy + 1);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
}

export function fbm(noise: (x: number, y: number) => number, x: number, y: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += noise(x * freq, y * freq) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

export class Pixmap {
  w: number;
  h: number;
  data: Uint8Array;

  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.data = new Uint8Array(w * h * 4);
  }

  get(x: number, y: number): Color {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return CLEAR;
    const i = (y * this.w + x) * 4;
    const d = this.data;
    return ((d[i] << 24) | (d[i + 1] << 16) | (d[i + 2] << 8) | d[i + 3]) >>> 0;
  }

  /** Writes a pixel, alpha-compositing translucent colours over what is there. */
  set(x: number, y: number, c: Color): void {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const a = c & 255;
    if (a === 0) return;
    const i = (y * this.w + x) * 4;
    const d = this.data;
    if (a === 255 || d[i + 3] === 0) {
      d[i] = c >>> 24;
      d[i + 1] = (c >>> 16) & 255;
      d[i + 2] = (c >>> 8) & 255;
      d[i + 3] = a;
      return;
    }
    const sa = a / 255;
    const da = d[i + 3] / 255;
    const oa = sa + da * (1 - sa);
    const blend = (src: number, dst: number) => Math.round((src * sa + dst * da * (1 - sa)) / oa);
    d[i] = blend(c >>> 24, d[i]);
    d[i + 1] = blend((c >>> 16) & 255, d[i + 1]);
    d[i + 2] = blend((c >>> 8) & 255, d[i + 2]);
    d[i + 3] = Math.round(oa * 255);
  }

  /** Overwrites a pixel without blending (used to punch holes). */
  put(x: number, y: number, c: Color): void {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4;
    this.data[i] = c >>> 24;
    this.data[i + 1] = (c >>> 16) & 255;
    this.data[i + 2] = (c >>> 8) & 255;
    this.data[i + 3] = c & 255;
  }

  rect(x: number, y: number, w: number, h: number, c: Color): void {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) this.set(xx, yy, c);
  }

  hline(x0: number, x1: number, y: number, c: Color): void {
    for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) this.set(x, y, c);
  }

  vline(x: number, y0: number, y1: number, c: Color): void {
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) this.set(x, y, c);
  }

  line(x0: number, y0: number, x1: number, y1: number, c: Color): void {
    x0 = Math.round(x0);
    y0 = Math.round(y0);
    x1 = Math.round(x1);
    y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.set(x0, y0, c);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x0 += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y0 += sy;
      }
    }
  }

  disc(cx: number, cy: number, r: number, c: Color): void {
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++)
      for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++)
        if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) this.set(x, y, c);
  }

  /** Fills a rect with an ordered dither between two colours; t=0 is all a, t=1 all b. */
  dither(x: number, y: number, w: number, h: number, a: Color, b: Color, t: number): void {
    for (let yy = y; yy < y + h; yy++)
      for (let xx = x; xx < x + w; xx++) this.set(xx, yy, bayer(xx, yy) < t ? b : a);
  }

  /** Copies another pixmap onto this one (with alpha). */
  blit(src: Pixmap, dx: number, dy: number, flipX = false): void {
    for (let y = 0; y < src.h; y++)
      for (let x = 0; x < src.w; x++) {
        const c = src.get(flipX ? src.w - 1 - x : x, y);
        if (c & 255) this.set(dx + x, dy + y, c);
      }
  }

  /** Paints an ASCII sprite: one character per pixel, '.' or ' ' is transparent. */
  ascii(rows: readonly string[], pal: Record<string, Color>, dx = 0, dy = 0, flipX = false): void {
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        const ch = row[flipX ? row.length - 1 - x : x];
        if (ch === '.' || ch === ' ') continue;
        const c = pal[ch];
        if (c === undefined) throw new Error(`No palette entry for '${ch}'`);
        this.set(dx + x, dy + y, c);
      }
    });
  }

  /** Adds a 1px outline around every opaque pixel cluster. */
  outline(c: Color): void {
    const copy = new Pixmap(this.w, this.h);
    copy.data.set(this.data);
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        if (copy.get(x, y) & 255) continue;
        const near =
          (copy.get(x - 1, y) & 255) || (copy.get(x + 1, y) & 255) || (copy.get(x, y - 1) & 255) || (copy.get(x, y + 1) & 255);
        if (near) this.put(x, y, c);
      }
  }

  crop(x: number, y: number, w: number, h: number): Pixmap {
    const out = new Pixmap(w, h);
    for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) out.put(xx, yy, this.get(x + xx, y + yy));
    return out;
  }

  scale(f: number): Pixmap {
    const out = new Pixmap(this.w * f, this.h * f);
    for (let y = 0; y < out.h; y++) for (let x = 0; x < out.w; x++) out.put(x, y, this.get(Math.floor(x / f), Math.floor(y / f)));
    return out;
  }

  /** Replaces every pixel of colour `from` with `to`. */
  recolor(map: Map<Color, Color>): Pixmap {
    const out = new Pixmap(this.w, this.h);
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        const c = this.get(x, y);
        out.put(x, y, map.get(c) ?? c);
      }
    return out;
  }
}
