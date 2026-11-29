/**
 * Raster pixel-art processing for the hero scene.
 *
 * Source art (painted, generated or downloaded at any size) is turned into
 * real pixel art: snapped to a coarse pixel grid, reduced to one shared
 * palette, dithered only where a gradient needs it and cleaned of stray
 * pixels. Colour work happens in OKLab so palette decisions follow
 * perceived lightness and hue rather than raw RGB.
 */
import type { RGBAImage } from '../lib/png-decode.ts';
import { Pixmap } from '../lib/pixmap.ts';

// ── Colour ──────────────────────────────────────────────────────────────────

const LIN = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  const v = i / 255;
  LIN[i] = v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

function fromLinear(v: number): number {
  const c = v <= 0.0031308 ? v * 12.92 : 1.055 * Math.max(v, 0) ** (1 / 2.4) - 0.055;
  return Math.max(0, Math.min(255, Math.round(c * 255)));
}

export type Lab = [number, number, number];

export function linearToLab(r: number, g: number, b: number): Lab {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

export function labToRgb8(L: number, a: number, b: number): [number, number, number] {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    fromLinear(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    fromLinear(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    fromLinear(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
}

export function hexToLab(hex: string): Lab {
  const v = parseInt(hex.replace('#', ''), 16);
  return linearToLab(LIN[(v >> 16) & 255], LIN[(v >> 8) & 255], LIN[v & 255]);
}

const dist2 = (L1: number, a1: number, b1: number, L2: number, a2: number, b2: number): number =>
  (L1 - L2) ** 2 + (a1 - a2) ** 2 + (b1 - b2) ** 2;

// ── Source preparation (full resolution, RGBA) ─────────────────────────────

/** Finds letterbox bars: uniform near-black rows/columns at the edges. */
export function findBars(img: RGBAImage): [number, number, number, number] {
  const dark = (x: number, y: number): boolean => {
    const o = (y * img.w + x) * 4;
    return img.data[o] < 14 && img.data[o + 1] < 14 && img.data[o + 2] < 14;
  };
  const rowDark = (y: number): boolean => {
    let n = 0;
    for (let x = 0; x < img.w; x += 2) if (dark(x, y)) n++;
    return n >= (img.w / 2) * 0.985;
  };
  const colDark = (x: number, y0: number, y1: number): boolean => {
    let n = 0;
    for (let y = y0; y < y1; y += 2) if (dark(x, y)) n++;
    return n >= ((y1 - y0) / 2) * 0.985;
  };
  let top = 0;
  while (top < img.h / 4 && rowDark(top)) top++;
  let bottom = img.h;
  while (bottom > (img.h * 3) / 4 && rowDark(bottom - 1)) bottom--;
  let left = 0;
  while (left < img.w / 4 && colDark(left, top, bottom)) left++;
  let right = img.w;
  while (right > (img.w * 3) / 4 && colDark(right - 1, top, bottom)) right--;
  return [left, top, right - left, bottom - top];
}

export function cropImage(img: RGBAImage, [x0, y0, w, h]: readonly [number, number, number, number]): RGBAImage {
  x0 = Math.max(0, Math.round(x0));
  y0 = Math.max(0, Math.round(y0));
  w = Math.min(img.w - x0, Math.round(w));
  h = Math.min(img.h - y0, Math.round(h));
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) data.set(img.data.subarray(((y0 + y) * img.w + x0) * 4, ((y0 + y) * img.w + x0 + w) * 4), y * w * 4);
  return { w, h, data };
}

export function mirrorImage(img: RGBAImage): RGBAImage {
  const data = new Uint8Array(img.data.length);
  for (let y = 0; y < img.h; y++)
    for (let x = 0; x < img.w; x++) {
      const s = (y * img.w + x) * 4;
      const d = (y * img.w + (img.w - 1 - x)) * 4;
      data[d] = img.data[s];
      data[d + 1] = img.data[s + 1];
      data[d + 2] = img.data[s + 2];
      data[d + 3] = img.data[s + 3];
    }
  return { w: img.w, h: img.h, data };
}

/** Removes a flat background colour (chroma key) and the fringe next to it. */
export function chromaKey(img: RGBAImage, keyHex: string, tolerance: number): void {
  const v = parseInt(keyHex.replace('#', ''), 16);
  const kr = (v >> 16) & 255;
  const kg = (v >> 8) & 255;
  const kb = v & 255;
  const n = img.w * img.h;
  const d = new Float32Array(n);
  for (let p = 0; p < n; p++) {
    const o = p * 4;
    d[p] = Math.hypot(img.data[o] - kr, img.data[o + 1] - kg, img.data[o + 2] - kb);
    if (d[p] <= tolerance) img.data[o + 3] = 0;
  }
  // Anti-aliased edge pixels are a blend of subject and key: drop the ones
  // touching the keyed area that are still close to the key colour.
  const soft = tolerance * 1.7;
  for (let pass = 0; pass < 2; pass++) {
    const clear: number[] = [];
    for (let y = 0; y < img.h; y++)
      for (let x = 0; x < img.w; x++) {
        const p = y * img.w + x;
        if (img.data[p * 4 + 3] === 0 || d[p] > soft) continue;
        const touches =
          (x > 0 && img.data[(p - 1) * 4 + 3] === 0) ||
          (x < img.w - 1 && img.data[(p + 1) * 4 + 3] === 0) ||
          (y > 0 && img.data[(p - img.w) * 4 + 3] === 0) ||
          (y < img.h - 1 && img.data[(p + img.w) * 4 + 3] === 0);
        if (touches) clear.push(p);
      }
    for (const p of clear) img.data[p * 4 + 3] = 0;
  }
}

// ── Resampling onto the pixel grid ──────────────────────────────────────────

/** A layer at its final pixel size: OKLab colour plus hard (0/1) alpha. */
export interface LabImage {
  w: number;
  h: number;
  L: Float32Array;
  A: Float32Array;
  B: Float32Array;
  alpha: Uint8Array;
}

function emptyLab(w: number, h: number): LabImage {
  const n = w * h;
  return { w, h, L: new Float32Array(n), A: new Float32Array(n), B: new Float32Array(n), alpha: new Uint8Array(n) };
}

/**
 * Area-average resampling in linear light with premultiplied alpha. A target
 * pixel becomes opaque when at least half of its source area is opaque.
 */
export function resampleArea(img: RGBAImage, ow: number, oh: number): LabImage {
  const sx = img.w / ow;
  const sy = img.h / oh;
  // Horizontal pass into (ow × img.h) premultiplied linear RGBA.
  const tmp = new Float32Array(ow * img.h * 4);
  for (let y = 0; y < img.h; y++) {
    for (let x = 0; x < ow; x++) {
      const x0 = x * sx;
      const x1 = x0 + sx;
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let ix = Math.floor(x0); ix < Math.ceil(x1); ix++) {
        const wgt = Math.min(x1, ix + 1) - Math.max(x0, ix);
        if (wgt <= 0) continue;
        const o = (y * img.w + Math.min(ix, img.w - 1)) * 4;
        const al = (img.data[o + 3] / 255) * wgt;
        r += LIN[img.data[o]] * al;
        g += LIN[img.data[o + 1]] * al;
        b += LIN[img.data[o + 2]] * al;
        a += al;
      }
      const t = (y * ow + x) * 4;
      tmp[t] = r / sx;
      tmp[t + 1] = g / sx;
      tmp[t + 2] = b / sx;
      tmp[t + 3] = a / sx;
    }
  }
  const out = emptyLab(ow, oh);
  for (let y = 0; y < oh; y++) {
    const y0 = y * sy;
    const y1 = y0 + sy;
    for (let x = 0; x < ow; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let iy = Math.floor(y0); iy < Math.ceil(y1); iy++) {
        const wgt = Math.min(y1, iy + 1) - Math.max(y0, iy);
        if (wgt <= 0) continue;
        const t = (Math.min(iy, img.h - 1) * ow + x) * 4;
        r += tmp[t] * wgt;
        g += tmp[t + 1] * wgt;
        b += tmp[t + 2] * wgt;
        a += tmp[t + 3] * wgt;
      }
      const p = y * ow + x;
      const cover = a / sy;
      if (cover < 0.5 || a <= 0) continue;
      const [L, A, B] = linearToLab(r / a, g / a, b / a);
      out.L[p] = L;
      out.A[p] = A;
      out.B[p] = B;
      out.alpha[p] = 1;
    }
  }
  return out;
}

/**
 * Median resampling: each target pixel takes the per-channel median of the
 * opaque source pixels it covers. It keeps edges crisp because it never
 * invents in-between colours, which suits art that is already pixel-styled.
 */
export function resampleMedian(img: RGBAImage, ow: number, oh: number): LabImage {
  const sx = img.w / ow;
  const sy = img.h / oh;
  const out = emptyLab(ow, oh);
  const Ls: number[] = [];
  const As: number[] = [];
  const Bs: number[] = [];
  const cache = new Map<number, Lab>();
  const labOf = (o: number): Lab => {
    const key = (img.data[o] << 16) | (img.data[o + 1] << 8) | img.data[o + 2];
    let lab = cache.get(key);
    if (!lab) {
      lab = linearToLab(LIN[img.data[o]], LIN[img.data[o + 1]], LIN[img.data[o + 2]]);
      cache.set(key, lab);
    }
    return lab;
  };
  const median = (v: number[]): number => {
    v.sort((p, q) => p - q);
    return v[v.length >> 1];
  };
  for (let y = 0; y < oh; y++) {
    const y0 = Math.floor(y * sy);
    const y1 = Math.max(y0 + 1, Math.floor((y + 1) * sy));
    for (let x = 0; x < ow; x++) {
      const x0 = Math.floor(x * sx);
      const x1 = Math.max(x0 + 1, Math.floor((x + 1) * sx));
      Ls.length = As.length = Bs.length = 0;
      let total = 0;
      for (let iy = y0; iy < Math.min(y1, img.h); iy++)
        for (let ix = x0; ix < Math.min(x1, img.w); ix++) {
          total++;
          const o = (iy * img.w + ix) * 4;
          if (img.data[o + 3] < 128) continue;
          const [L, A, B] = labOf(o);
          Ls.push(L);
          As.push(A);
          Bs.push(B);
        }
      if (Ls.length * 2 < total || !Ls.length) continue;
      const p = y * ow + x;
      out.L[p] = median(Ls);
      out.A[p] = median(As);
      out.B[p] = median(Bs);
      out.alpha[p] = 1;
    }
  }
  return out;
}

/** Fills transparent pixels from their neighbours so a back plate has no holes. */
export function fillHoles(img: LabImage): void {
  const { w, h } = img;
  let missing = img.alpha.reduce((n, a) => n + (a ? 0 : 1), 0);
  for (let pass = 0; missing > 0 && pass < w + h; pass++) {
    const add: Array<[number, number, number, number]> = [];
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const p = y * w + x;
        if (img.alpha[p]) continue;
        let n = 0;
        let L = 0;
        let A = 0;
        let B = 0;
        for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const q = ny * w + nx;
          if (!img.alpha[q]) continue;
          L += img.L[q];
          A += img.A[q];
          B += img.B[q];
          n++;
        }
        if (n) add.push([p, L / n, A / n, B / n]);
      }
    for (const [p, L, A, B] of add) {
      img.L[p] = L;
      img.A[p] = A;
      img.B[p] = B;
      img.alpha[p] = 1;
    }
    missing -= add.length;
    if (!add.length) break;
  }
}

// ── Palette ─────────────────────────────────────────────────────────────────

export interface PaletteOptions {
  colors: number;
  /** Art-direction colours, kept in the palette exactly as given. */
  anchors: Lab[];
  /** How far adaptive colours are pulled toward the nearest anchor (0–1). */
  harmonize: number;
}

/**
 * Weighted k-means in OKLab over every opaque pixel of every layer, so all
 * layers share one palette. Pixels are binned first (fast and stable), and
 * bins are weighted sub-linearly so small but important features — the
 * moon, lit windows, crimson highlights — still earn colours of their own.
 */
export function buildPalette(layers: LabImage[], opts: PaletteOptions): Lab[] {
  const bins = new Map<number, { L: number; A: number; B: number; n: number }>();
  for (const img of layers)
    for (let p = 0; p < img.alpha.length; p++) {
      if (!img.alpha[p]) continue;
      const key =
        Math.round(img.L[p] * 120) * 1_000_000 + (Math.round(img.A[p] * 160) + 500) * 1000 + (Math.round(img.B[p] * 160) + 500);
      const bin = bins.get(key);
      if (bin) {
        bin.L += img.L[p];
        bin.A += img.A[p];
        bin.B += img.B[p];
        bin.n++;
      } else bins.set(key, { L: img.L[p], A: img.A[p], B: img.B[p], n: 1 });
    }
  const pts = [...bins.values()].map((b) => ({ L: b.L / b.n, A: b.A / b.n, B: b.B / b.n, w: b.n ** 0.7 }));
  const fixed = opts.anchors.slice(0, opts.colors);
  const free = Math.max(0, Math.min(opts.colors, pts.length + fixed.length) - fixed.length);
  const cents: Lab[] = fixed.map((c) => [...c] as Lab);

  // k-means++ seeding (deterministic) for the adaptive colours.
  let seed = 0x9e3779b9;
  const rand = () => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const nearestD = new Float64Array(pts.length).fill(Infinity);
  const refresh = (c: Lab) => {
    for (let i = 0; i < pts.length; i++) nearestD[i] = Math.min(nearestD[i], dist2(pts[i].L, pts[i].A, pts[i].B, c[0], c[1], c[2]));
  };
  cents.forEach(refresh);
  for (let k = 0; k < free; k++) {
    let total = 0;
    for (let i = 0; i < pts.length; i++) total += (nearestD[i] === Infinity ? 1 : nearestD[i]) * pts[i].w;
    let r = rand() * total;
    let pick = 0;
    for (let i = 0; i < pts.length; i++) {
      r -= (nearestD[i] === Infinity ? 1 : nearestD[i]) * pts[i].w;
      if (r <= 0) {
        pick = i;
        break;
      }
    }
    const c: Lab = [pts[pick].L, pts[pick].A, pts[pick].B];
    cents.push(c);
    refresh(c);
  }

  // Lloyd iterations; anchors stay put.
  const assign = new Int32Array(pts.length);
  for (let iter = 0; iter < 24; iter++) {
    const sum = cents.map(() => [0, 0, 0, 0]);
    for (let i = 0; i < pts.length; i++) {
      let best = 0;
      let bd = Infinity;
      for (let c = 0; c < cents.length; c++) {
        const d = dist2(pts[i].L, pts[i].A, pts[i].B, cents[c][0], cents[c][1], cents[c][2]);
        if (d < bd) {
          bd = d;
          best = c;
        }
      }
      assign[i] = best;
      const s = sum[best];
      s[0] += pts[i].L * pts[i].w;
      s[1] += pts[i].A * pts[i].w;
      s[2] += pts[i].B * pts[i].w;
      s[3] += pts[i].w;
    }
    let moved = 0;
    for (let c = fixed.length; c < cents.length; c++) {
      const s = sum[c];
      if (!s[3]) continue;
      const next: Lab = [s[0] / s[3], s[1] / s[3], s[2] / s[3]];
      moved = Math.max(moved, dist2(next[0], next[1], next[2], cents[c][0], cents[c][1], cents[c][2]));
      cents[c] = next;
    }
    if (moved < 1e-7) break;
  }

  // Nudge adaptive colours toward the art direction.
  if (opts.harmonize > 0 && fixed.length)
    for (let c = fixed.length; c < cents.length; c++) {
      let best = fixed[0];
      let bd = Infinity;
      for (const f of fixed) {
        const d = dist2(cents[c][0], cents[c][1], cents[c][2], f[0], f[1], f[2]);
        if (d < bd) {
          bd = d;
          best = f;
        }
      }
      const t = opts.harmonize;
      cents[c] = [cents[c][0] + (best[0] - cents[c][0]) * t, cents[c][1] + (best[1] - cents[c][1]) * t, cents[c][2] + (best[2] - cents[c][2]) * t];
    }

  // Drop colours nothing maps to, and duplicates after 8-bit rounding.
  const used = new Set<number>(assign);
  const seen = new Set<string>();
  return cents.filter((c, i) => {
    if (i >= fixed.length && !used.has(i)) return false;
    const key = labToRgb8(c[0], c[1], c[2]).join(',');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// ── Mapping, selective dithering and clean-up ───────────────────────────────

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

export interface MapOptions {
  /** 0 = flat colour, 1 = full ordered dithering inside smooth gradients. */
  dither: number;
  /** Remove isolated low-contrast pixels. */
  cleanup: boolean;
}

/** Palette indices per pixel; -1 is transparent. */
export type Indexed = { w: number; h: number; px: Int16Array };

export function mapToPalette(img: LabImage, pal: Lab[], opts: MapOptions): Indexed {
  const { w, h } = img;
  const px = new Int16Array(w * h).fill(-1);
  const nearest2 = (L: number, A: number, B: number): [number, number, number, number] => {
    let i1 = 0;
    let d1 = Infinity;
    let i2 = 0;
    let d2 = Infinity;
    for (let c = 0; c < pal.length; c++) {
      const d = dist2(L, A, B, pal[c][0], pal[c][1], pal[c][2]);
      if (d < d1) {
        i2 = i1;
        d2 = d1;
        i1 = c;
        d1 = d;
      } else if (d < d2) {
        i2 = c;
        d2 = d;
      }
    }
    return [i1, d1, i2, d2];
  };
  // A pixel sits in a smooth gradient when its neighbours are close to it:
  // only there does dithering add information instead of noise.
  const smooth = (x: number, y: number): boolean => {
    const p = y * w + x;
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const q = ny * w + nx;
      if (!img.alpha[q]) return false;
      if (dist2(img.L[p], img.A[p], img.B[p], img.L[q], img.A[q], img.B[q]) > 0.035 ** 2) return false;
    }
    return true;
  };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      if (!img.alpha[p]) continue;
      const [i1, , i2] = nearest2(img.L[p], img.A[p], img.B[p]);
      let pick = i1;
      if (opts.dither > 0 && smooth(x, y)) {
        const c1 = pal[i1];
        const c2 = pal[i2];
        const seg = dist2(c1[0], c1[1], c1[2], c2[0], c2[1], c2[2]);
        // Only dither between neighbouring shades of one ramp.
        if (seg > 0 && seg < 0.11 ** 2) {
          const t =
            ((img.L[p] - c1[0]) * (c2[0] - c1[0]) + (img.A[p] - c1[1]) * (c2[1] - c1[1]) + (img.B[p] - c1[2]) * (c2[2] - c1[2])) / seg;
          const threshold = (BAYER4[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
          if (Math.max(0, Math.min(1, t)) * opts.dither > threshold) pick = i2;
        }
      }
      px[p] = pick;
    }
  const out = { w, h, px };
  if (opts.cleanup) removeStrays(out, pal);
  return out;
}

/** Replaces isolated pixels that are only noise, keeping deliberate highlights. */
export function removeStrays(img: Indexed, pal: Lab[]): void {
  const { w, h, px } = img;
  for (let pass = 0; pass < 2; pass++) {
    const fixes: Array<[number, number]> = [];
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const p = y * w + x;
        const c = px[p];
        if (c < 0) continue;
        const counts = new Map<number, number>();
        let same = 0;
        let opaque = 0;
        let brighter = true;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            if (!dx && !dy) continue;
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
            const q = px[ny * w + nx];
            if (q < 0) continue;
            opaque++;
            if (q === c) same++;
            counts.set(q, (counts.get(q) ?? 0) + 1);
            if (pal[q][0] > pal[c][0] - 0.07) brighter = false;
          }
        if (same || !opaque) {
          // An opaque speck in a transparent area (keying debris).
          if (!opaque && !same) fixes.push([p, -1]);
          continue;
        }
        if (brighter) continue; // a star, a glint, a lit window
        let major = c;
        let most = 0;
        for (const [q, n] of counts)
          if (n > most) {
            most = n;
            major = q;
          }
        const a = pal[c];
        const b = pal[major];
        if (dist2(a[0], a[1], a[2], b[0], b[1], b[2]) < 0.075 ** 2 && most >= 3) fixes.push([p, major]);
      }
    for (const [p, v] of fixes) px[p] = v;
    if (!fixes.length) break;
  }
}

// ── Derived art: lights, frames, tiles ──────────────────────────────────────

export function paletteRGBA(pal: Lab[]): number[] {
  return pal.map((c) => {
    const [r, g, b] = labToRgb8(c[0], c[1], c[2]);
    return ((r << 24) | (g << 16) | (b << 8) | 255) >>> 0;
  });
}

export function toPixmap(img: Indexed, rgba: number[]): Pixmap {
  const out = new Pixmap(img.w, img.h);
  for (let p = 0; p < img.px.length; p++) if (img.px[p] >= 0) out.put(p % img.w, Math.floor(p / img.w), rgba[img.px[p]]);
  return out;
}

/** Palette entries that read as warm light: bright, saturated, orange to yellow. */
export function warmLightEntries(pal: Lab[]): Set<number> {
  const set = new Set<number>();
  pal.forEach(([L, a, b], i) => {
    const chroma = Math.hypot(a, b);
    const hue = (Math.atan2(b, a) * 180) / Math.PI;
    if (L >= 0.6 && chroma >= 0.07 && hue >= 35 && hue <= 110) set.add(i);
  });
  return set;
}

/**
 * Builds an overlay holding just the warm lights of a layer, brightened and
 * with a two-pixel halo. Fading it in and out makes the windows flicker
 * without repainting the layer underneath.
 */
export function lightsOverlay(img: Indexed, pal: Lab[]): Pixmap | null {
  const warm = warmLightEntries(pal);
  const { w, h, px } = img;
  const out = new Pixmap(w, h);
  let count = 0;
  const lit = new Uint8Array(w * h);
  for (let p = 0; p < px.length; p++) if (px[p] >= 0 && warm.has(px[p])) lit[p] = 1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      if (!lit[p]) continue;
      count++;
      const [L, a, b] = pal[px[p]];
      const [r, g, bl] = labToRgb8(Math.min(0.97, L + 0.07), a * 1.08, b * 1.12);
      out.put(x, y, ((r << 24) | (g << 16) | (bl << 8) | 255) >>> 0);
    }
  if (!count) return null;
  const halo = (radius: number, alpha: number) => {
    const add: Array<[number, number]> = [];
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        if (out.get(x, y) & 255) continue;
        let near = false;
        for (let dy = -radius; dy <= radius && !near; dy++)
          for (let dx = -radius; dx <= radius && !near; dx++) if (Math.abs(dx) + Math.abs(dy) <= radius && lit[(y + dy) * w + (x + dx)] && y + dy >= 0 && y + dy < h && x + dx >= 0 && x + dx < w) near = true;
        if (near) add.push([x, y]);
      }
    for (const [x, y] of add) out.put(x, y, ((0xf2 << 24) | (0xb8 << 16) | (0x6a << 8) | alpha) >>> 0);
  };
  halo(1, 120);
  halo(2, 46);
  return out;
}

/** Copies an indexed image with some rows shifted, for idle and sway frames. */
function shifted(img: Indexed, fn: (y: number) => [number, number]): Indexed {
  const { w, h } = img;
  const px = new Int16Array(w * h).fill(-1);
  for (let y = 0; y < h; y++) {
    const [dx, dy] = fn(y);
    for (let x = 0; x < w; x++) {
      const v = img.px[y * w + x];
      if (v < 0) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      px[ny * w + nx] = v;
    }
  }
  return { w, h, px };
}

/**
 * Four idle frames from one still: the body above `bob` breathes down one
 * pixel and the hem below `sway` drifts one pixel in the wind.
 */
export function idleFrames(img: Indexed, bob: number | undefined, sway: number | undefined): Indexed[] {
  const breathe = (y: number): [number, number] => [0, bob !== undefined && y < bob ? 1 : 0];
  const wind = (y: number): [number, number] => [sway !== undefined && y >= sway ? 1 : 0, 0];
  const both = (y: number): [number, number] => [wind(y)[0], breathe(y)[1]];
  return [img, shifted(img, breathe), shifted(img, both), shifted(img, wind)];
}

/** Two frames for grass and foliage: everything above `line` leans one pixel. */
export function swayFrames(img: Indexed, line: number): Indexed[] {
  return [img, shifted(img, (y) => [y < line ? 1 : 0, 0])];
}

export function mirrorIndexed(img: Indexed): Indexed {
  const px = new Int16Array(img.px.length);
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) px[y * img.w + x] = img.px[y * img.w + (img.w - 1 - x)];
  return { w: img.w, h: img.h, px };
}

export function stripOf(frames: Indexed[]): Indexed {
  const { w, h } = frames[0];
  const px = new Int16Array(w * frames.length * h).fill(-1);
  frames.forEach((f, i) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px[y * w * frames.length + i * w + x] = f.px[y * w + x];
  });
  return { w: w * frames.length, h, px };
}

/** Three tumbling frames of a small crimson leaf, in the scene's own colours. */
export function leafFrames(pal: Lab[]): Pixmap {
  const pick = (hex: string): number => {
    const t = hexToLab(hex);
    let best = 0;
    let bd = Infinity;
    pal.forEach((c, i) => {
      const d = dist2(c[0], c[1], c[2], t[0], t[1], t[2]);
      if (d < bd) {
        bd = d;
        best = i;
      }
    });
    return best;
  };
  const rgba = paletteRGBA(pal);
  const light = rgba[pick('#c4564b')];
  const mid = rgba[pick('#a33c3d')];
  const dark = rgba[pick('#64282d')];
  const frames = [
    ['.l.', 'lmm', '.md'],
    ['..l', '.lm', 'md.'],
    ['...', 'lmd', '...'],
  ];
  const out = new Pixmap(9, 3);
  frames.forEach((rows, f) => out.ascii(rows, { l: light, m: mid, d: dark }, f * 3, 0));
  return out;
}
