/**
 * Build-time pixel-accurate segmentation & background reconstruction for a
 * single-plate dark-fantasy hero artwork (`1024×576`).
 *
 * Isolates movable environmental components directly from the original master
 * artwork so the GPU shader animates the ACTUAL painted grass, tree branches,
 * crimson foliage, knight's cloak, waterfalls, and sky clouds — while keeping
 * rigid architecture (cathedral, moon, rocks, stone arches, tree trunks,
 * knight body) 100% stationary with zero duplicate silhouettes.
 */
import type { RGBAImage } from '../lib/png-decode.ts';

export interface SegmentedRegion {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  rgba: RGBAImage;
  /** Single-channel bend weight stored in R of an RGBA image (0 = anchored, 255 = full sway). */
  mask: RGBAImage;
}

export interface AutoSegmentResult {
  /** Reconstructed static backplate with moving cloak/canopy/grass-tips cleanly inpainted. */
  cleanPlate: RGBAImage;
  /** RGBA control map at scene resolution: R = open cloud flow, G = waterfall flow, B = waterfall foam crest. */
  flowMask: RGBAImage;
  /** Isolated movable foreground layers with exact per-pixel anchor masks. */
  cloak: SegmentedRegion | null;
  treeLeft: SegmentedRegion | null;
  treeRight: SegmentedRegion | null;
  grass: SegmentedRegion | null;
}

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

/** Supports both ascending (e0 < e1) and descending (e0 > e1) edges safely. */
const smoothstep = (e0: number, e1: number, x: number): number => {
  if (Math.abs(e1 - e0) < 1e-5) return x >= e1 ? 1 : 0;
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

function rgbAt(img: RGBAImage, x: number, y: number): [number, number, number] {
  const o = (y * img.w + x) * 4;
  return [img.data[o], img.data[o + 1], img.data[o + 2]];
}

function luma(r: number, g: number, b: number): number {
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

function isCrimson(r: number, g: number, b: number): boolean {
  return r >= 54 && r > g * 1.32 && r > b * 1.14 && r - g >= 16;
}

/**
 * Multi-pass harmonic diffusion inpainting for masked regions: fills masked
 * pixels cleanly from surrounding unmasked background pixels.
 */
function inpaintMasked(
  img: RGBAImage,
  mask: Uint8Array,
  bbox: readonly [number, number, number, number],
  filter?: (x: number, y: number, r: number, g: number, b: number) => boolean,
): void {
  const { w, h, data } = img;
  const [x0, y0, bw, bh] = bbox;
  const x1 = Math.min(w - 1, x0 + bw - 1);
  const y1 = Math.min(h - 1, y0 + bh - 1);

  const known = new Uint8Array(w * h);
  for (let y = Math.max(0, y0 - 3); y <= Math.min(h - 1, y1 + 3); y++) {
    for (let x = Math.max(0, x0 - 3); x <= Math.min(w - 1, x1 + 3); x++) {
      const p = y * w + x;
      if (mask[p]) continue;
      const o = p * 4;
      if (!filter || filter(x, y, data[o], data[o + 1], data[o + 2])) known[p] = 1;
    }
  }

  let remaining = 0;
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) if (mask[y * w + x]) remaining++;

  const dirs = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ] as const;

  for (let pass = 0; remaining > 0 && pass < 96; pass++) {
    const filled: Array<[number, number, number, number]> = [];
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const p = y * w + x;
        if (!mask[p] || known[p]) continue;
        let sr = 0;
        let sg = 0;
        let sb = 0;
        let sw = 0;
        for (const [dx, dy] of dirs) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const q = ny * w + nx;
          if (!known[q]) continue;
          const wgt = dx === 0 || dy === 0 ? 2 : 1;
          const o = q * 4;
          sr += data[o] * wgt;
          sg += data[o + 1] * wgt;
          sb += data[o + 2] * wgt;
          sw += wgt;
        }
        if (sw > 0) filled.push([p, Math.round(sr / sw), Math.round(sg / sw), Math.round(sb / sw)]);
      }
    }
    if (!filled.length) break;
    for (const [p, r, g, b] of filled) {
      const o = p * 4;
      data[o] = r;
      data[o + 1] = g;
      data[o + 2] = b;
      known[p] = 1;
    }
    remaining -= filled.length;
  }

  // Smooth strictly inside masked region for clean gradient continuity.
  const tmp = new Uint8Array(data.length);
  for (let iter = 0; iter < 10; iter++) {
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const p = y * w + x;
        if (!mask[p]) continue;
        let sr = 0;
        let sg = 0;
        let sb = 0;
        let n = 0;
        for (const [dx, dy] of [
          [-1, 0],
          [1, 0],
          [0, -1],
          [0, 1],
        ] as const) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const o = (ny * w + nx) * 4;
          sr += data[o];
          sg += data[o + 1];
          sb += data[o + 2];
          n++;
        }
        const o = p * 4;
        tmp[o] = Math.round(sr / n);
        tmp[o + 1] = Math.round(sg / n);
        tmp[o + 2] = Math.round(sb / n);
      }
    }
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const p = y * w + x;
        if (!mask[p]) continue;
        const o = p * 4;
        data[o] = tmp[o];
        data[o + 1] = tmp[o + 1];
        data[o + 2] = tmp[o + 2];
      }
    }
  }
}

function dilateBinary(src: Uint8Array, w: number, h: number, radius: number, bbox: readonly [number, number, number, number]): Uint8Array {
  let cur = new Uint8Array(src);
  const [x0, y0, bw, bh] = bbox;
  const x1 = Math.min(w - 1, x0 + bw - 1);
  const y1 = Math.min(h - 1, y0 + bh - 1);
  for (let step = 0; step < radius; step++) {
    const next = new Uint8Array(cur);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const p = y * w + x;
        if (cur[p]) continue;
        if (
          (x > 0 && cur[p - 1]) ||
          (x < w - 1 && cur[p + 1]) ||
          (y > 0 && cur[p - w]) ||
          (y < h - 1 && cur[p + w])
        ) {
          next[p] = 1;
        }
      }
    }
    cur = next;
  }
  return cur;
}

function erodeBinary(src: Uint8Array, w: number, h: number, radius: number): Uint8Array {
  let cur = new Uint8Array(src);
  for (let step = 0; step < radius; step++) {
    const next = new Uint8Array(cur);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const p = y * w + x;
        if (!cur[p]) continue;
        if (
          (x > 0 && !cur[p - 1]) ||
          (x < w - 1 && !cur[p + 1]) ||
          (y > 0 && !cur[p - w]) ||
          (y < h - 1 && !cur[p + w])
        ) {
          next[p] = 0;
        }
      }
    }
    cur = next;
  }
  return cur;
}

function blurFloat(src: Float32Array, w: number, h: number, radius: number): Float32Array {
  const tmp = new Float32Array(w * h);
  const dst = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let s = 0;
      let n = 0;
      for (let dx = -radius; dx <= radius; dx++) {
        const nx = x + dx;
        if (nx >= 0 && nx < w) {
          s += src[y * w + nx];
          n++;
        }
      }
      tmp[y * w + x] = s / n;
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let s = 0;
      let n = 0;
      for (let dy = -radius; dy <= radius; dy++) {
        const ny = y + dy;
        if (ny >= 0 && ny < h) {
          s += tmp[ny * w + x];
          n++;
        }
      }
      dst[y * w + x] = s / n;
    }
  }
  return dst;
}

function extractRegion(
  src: RGBAImage,
  id: string,
  sel: Uint8Array,
  weights: Float32Array,
  bbox: readonly [number, number, number, number],
  pad = 8,
): SegmentedRegion {
  const [bx, by, bw, bh] = bbox;
  const x0 = Math.max(0, bx - pad);
  const y0 = Math.max(0, by - pad);
  const x1 = Math.min(src.w, bx + bw + pad);
  const y1 = Math.min(src.h, by + bh + pad);
  const rw = x1 - x0;
  const rh = y1 - y0;
  const rgba = new Uint8Array(rw * rh * 4);
  const mask = new Uint8Array(rw * rh * 4);

  for (let y = 0; y < rh; y++) {
    for (let x = 0; x < rw; x++) {
      const gx = x0 + x;
      const gy = y0 + y;
      const gp = gy * src.w + gx;
      const lp = (y * rw + x) * 4;
      const wVal = Math.round(clamp(weights[gp], 0, 1) * 255);
      mask[lp] = wVal;
      mask[lp + 1] = wVal;
      mask[lp + 2] = wVal;
      mask[lp + 3] = 255;

      if (sel[gp]) {
        const so = gp * 4;
        rgba[lp] = src.data[so];
        rgba[lp + 1] = src.data[so + 1];
        rgba[lp + 2] = src.data[so + 2];
        rgba[lp + 3] = 255;
      }
    }
  }

  return {
    id,
    x: x0,
    y: y0,
    w: rw,
    h: rh,
    rgba: { w: rw, h: rh, data: rgba },
    mask: { w: rw, h: rh, data: mask },
  };
}

export interface AutoSegmentOptions {
  moon: { x: number; y: number; r: number } | null;
  skipCloak?: boolean;
  skipTreeLeft?: boolean;
  skipTreeRight?: boolean;
  skipGrass?: boolean;
}

export function autoSegmentHeroPlate(plate: RGBAImage, opts: AutoSegmentOptions): AutoSegmentResult {
  const W = plate.w;
  const H = plate.h;
  const cleanPlate: RGBAImage = { w: W, h: H, data: new Uint8Array(plate.data) };

  // ── 1. Knight's flowing cloak (body/helmet/staff/boots stay 100% anchored) ──
  let cloak: SegmentedRegion | null = null;
  if (!opts.skipCloak) {
    const bbox: readonly [number, number, number, number] = [928, 338, 96, 98];
    const sel = new Uint8Array(W * H);
    const weights = new Float32Array(W * H);

    const isCloakPx = (x: number, y: number): boolean => {
      if (x < 933 || x > 1022 || y < 340 || y > 432) return false;
      // Keep knight's boots & lower legs locked to the cliff ledge
      if (x < 956 && y > 410) return false;
      if (x < 946 && y > 398) return false;
      // Exclude bottom-right cliff crimson grass tips
      if (x > 994 && y > 418) return false;
      const [r, g, b] = rgbAt(plate, x, y);
      const isSky = b >= 76 && g >= 58 && b >= r + 10 && !isCrimson(r, g, b);
      if (isSky) return false;
      return luma(r, g, b) < 78 || isCrimson(r, g, b);
    };

    const queue: number[] = [];
    for (const [sx, sy] of [
      [976, 392],
      [964, 376],
      [996, 400],
      [956, 362],
    ] as const) {
      if (sx < W && sy < H && isCloakPx(sx, sy) && !sel[sy * W + sx]) {
        sel[sy * W + sx] = 1;
        queue.push(sy * W + sx);
      }
    }
    for (let head = 0; head < queue.length; head++) {
      const p = queue[head];
      const cx = p % W;
      const cy = Math.floor(p / W);
      for (const [dx, dy] of [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ] as const) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 933 || nx > 1022 || ny < 340 || ny > 432) continue;
        const np = ny * W + nx;
        if (sel[np]) continue;
        if (isCloakPx(nx, ny)) {
          sel[np] = 1;
          queue.push(np);
        }
      }
    }

    // Tightly anchor the knight's upper shoulders, armor, torso and boots;
    // let the lower hanging folds and trailing tattered hem respond smoothly,
    // tapering cleanly to 0 before the boot cutout (x=956, y=410) so no seam can ever open.
    for (let y = 330; y <= 442; y++) {
      for (let x = 922; x < W; x++) {
        const spineX = 938 + Math.max(0, y - 356) * 0.08;
        const reach = smoothstep(spineX, spineX + 44, x);
        const drop = smoothstep(352, 396, y);
        const bootLock = 1 - smoothstep(400, 412, y) * smoothstep(968, 956, x);
        const raw = clamp(reach * (0.14 + 0.86 * drop) * bootLock, 0, 1);
        weights[y * W + x] = Math.pow(raw, 1.25);
      }
    }

    const removeMask = new Uint8Array(W * H);
    for (let y = 340; y <= 432; y++) {
      for (let x = 933; x <= 1022; x++) {
        const p = y * W + x;
        if (sel[p] && weights[p] > 0.06) removeMask[p] = 1;
      }
    }
    const dilatedRemove = dilateBinary(removeMask, W, H, 1, [934, 340, 90, 95]);
    for (let y = 340; y <= 432; y++) {
      const spineX = Math.floor(942 + Math.max(0, y - 356) * 0.08);
      for (let x = 932; x <= spineX; x++) dilatedRemove[y * W + x] = 0;
      if (y >= 404) {
        for (let x = 932; x <= 960; x++) dilatedRemove[y * W + x] = 0;
      }
    }
    inpaintMasked(cleanPlate, dilatedRemove, [936, 338, 88, 98], (_x, _y, r, _g, b) => b >= 68 && b >= r + 6);

    cloak = extractRegion(plate, 'auto-cloak', sel, weights, bbox, 10);
  }

  // ── 2. Left overhanging tree branches & crimson foliage (trunk stays stationary) ──
  let treeLeft: SegmentedRegion | null = null;
  if (!opts.skipTreeLeft) {
    const bbox: readonly [number, number, number, number] = [56, 0, 526, 214];
    const sel = new Uint8Array(W * H);
    const weights = new Float32Array(W * H);

    // Strictly distinguish dark brown-black tree bark & crimson leaves from midnight-blue sky (b - r >= 9).
    const isLeftBranchOrLeaf = (x: number, y: number): boolean => {
      if (x < 58 || x > 580 || y < 0 || y > 212) return false;
      // Stay cleanly clear of gothic cathedral spires & upper towers
      if (x > 365 && y > 96) return false;
      if (x > 250 && y > 132) return false;
      const [r, g, b] = rgbAt(plate, x, y);
      if (isCrimson(r, g, b)) return true;
      const lum = luma(r, g, b);
      // Dark woody bark/twigs: very low luminance AND not saturated midnight-blue sky.
      if (lum < 21 && b - r <= 8 && b < 28) return true;
      if (lum < 32 && r >= b - 2 && r >= g) return true;
      return false;
    };

    for (let y = 0; y <= 212; y++) {
      for (let x = 58; x <= 580; x++) {
        if (isLeftBranchOrLeaf(x, y)) sel[y * W + x] = 1;
      }
    }
    // Include 1px dark edge halo immediately touching crimson leaves or woody twigs (not blue sky).
    for (let y = 1; y < 211; y++) {
      for (let x = 59; x < 579; x++) {
        const p = y * W + x;
        if (sel[p]) continue;
        if ((x > 365 && y > 96) || (x > 250 && y > 132)) continue;
        const [r, g, b] = rgbAt(plate, x, y);
        if (luma(r, g, b) < 34 && b - r <= 10 && (sel[p - 1] || sel[p + 1] || sel[p - W] || sel[p + W])) {
          sel[p] = 1;
        }
      }
    }

    // Keep heavy left trunk and thick inner bough junction completely stationary;
    // branches sway far less than outer crimson foliage.
    for (let y = 0; y <= 220; y++) {
      for (let x = 48; x <= 588; x++) {
        const distFromTrunk = Math.hypot((x - 74) / 260, (y - 116) / 195);
        const reach = smoothstep(0.14, 0.94, distFromTrunk);
        const [r, g, b] = rgbAt(plate, Math.min(W - 1, x), Math.min(H - 1, y));
        const leafBoost = isCrimson(r, g, b) ? 1.0 : 0.38;
        const trunkLock = smoothstep(92, 160, x);
        weights[y * W + x] = Math.pow(clamp(reach * trunkLock, 0, 1), 1.25) * leafBoost;
      }
    }

    const removeMask = new Uint8Array(W * H);
    for (let y = 0; y <= 212; y++) {
      for (let x = 58; x <= 580; x++) {
        const p = y * W + x;
        if (sel[p] && weights[p] > 0.04) removeMask[p] = 1;
      }
    }
    const dilatedRemove = dilateBinary(removeMask, W, H, 2, bbox);
    for (let y = 0; y <= 212; y++) for (let x = 56; x <= 94; x++) dilatedRemove[y * W + x] = 0;
    inpaintMasked(cleanPlate, dilatedRemove, bbox, (_x, _y, r, g, b) => !isCrimson(r, g, b) && b >= r + 7 && b >= 24 && luma(r, g, b) < 95);

    treeLeft = extractRegion(plate, 'auto-tree-left', sel, weights, bbox, 8);
  }

  // ── 3. Right crimson foliage (cleanly separated from moon & right-edge anchor) ──
  let treeRight: SegmentedRegion | null = null;
  if (!opts.skipTreeRight) {
    const bbox: readonly [number, number, number, number] = [854, 0, 170, 176];
    const sel = new Uint8Array(W * H);
    const weights = new Float32Array(W * H);
    const moon = opts.moon;

    // Select crimson foliage and dark twigs strictly outside the moon (and only the upper-right twig overlapping the moon).
    for (let y = 0; y <= 174; y++) {
      for (let x = 856; x < W; x++) {
        const [r, g, b] = rgbAt(plate, x, y);
        const inMoon = moon ? (x - moon.x) ** 2 + (y - moon.y) ** 2 <= (moon.r + 3) ** 2 : false;
        if (isCrimson(r, g, b)) {
          sel[y * W + x] = 1;
        } else if (inMoon) {
          // Only catch the actual dark twig extending onto the upper-right moon quadrant (x >= 875, y <= 94).
          if (x >= 875 && y <= 94 && luma(r, g, b) < 115 && b - r <= 6) sel[y * W + x] = 1;
        } else if (luma(r, g, b) < 24 && b - r <= 8 && b < 32) {
          sel[y * W + x] = 1;
        }
      }
    }
    // 1px dark woody edge touching crimson leaves (excluding moon rim & blue sky).
    for (let y = 1; y < 173; y++) {
      for (let x = 857; x < W - 1; x++) {
        const p = y * W + x;
        if (sel[p]) continue;
        const [r, g, b] = rgbAt(plate, x, y);
        const inMoon = moon ? (x - moon.x) ** 2 + (y - moon.y) ** 2 <= (moon.r + 3) ** 2 : false;
        if (!inMoon && luma(r, g, b) < 36 && b - r <= 10 && (sel[p - 1] || sel[p + 1] || sel[p - W] || sel[p + W])) {
          sel[p] = 1;
        }
      }
    }

    for (let y = 0; y <= 182; y++) {
      for (let x = 848; x < W; x++) {
        const distFromRight = Math.hypot((W - 1 - x) / 160, Math.max(0, y - 14) / 175);
        const reach = smoothstep(0.14, 0.92, distFromRight);
        const edgeLock = smoothstep(W - 16, W - 54, x);
        const [r, g, b] = rgbAt(plate, Math.min(W - 1, x), Math.min(H - 1, y));
        const leafBoost = isCrimson(r, g, b) ? 1.0 : 0.42;
        weights[y * W + x] = Math.pow(clamp(reach * edgeLock, 0, 1), 1.3) * leafBoost;
      }
    }

    const removeSky = new Uint8Array(W * H);
    const removeMoon = new Uint8Array(W * H);
    for (let y = 0; y <= 174; y++) {
      for (let x = 856; x < W; x++) {
        const p = y * W + x;
        if (!sel[p] || weights[p] <= 0.04) continue;
        const inMoon = moon ? (x - moon.x) ** 2 + (y - moon.y) ** 2 <= (moon.r - 1) ** 2 : false;
        if (inMoon) removeMoon[p] = 1;
        else removeSky[p] = 1;
      }
    }
    if (moon) {
      const moonBox: readonly [number, number, number, number] = [872, 42, 54, 56];
      const dilMoon = dilateBinary(removeMoon, W, H, 1, moonBox);
      for (let y = 42; y < 98; y++)
        for (let x = 872; x < 926; x++)
          if ((x - moon.x) ** 2 + (y - moon.y) ** 2 > (moon.r - 1) ** 2) dilMoon[y * W + x] = 0;
      inpaintMasked(
        cleanPlate,
        dilMoon,
        moonBox,
        (x, y, r, g, b) => (x - moon.x) ** 2 + (y - moon.y) ** 2 <= (moon.r - 1) ** 2 && luma(r, g, b) > 175,
      );
    }
    const dilSky = dilateBinary(removeSky, W, H, 2, bbox);
    for (let y = 0; y <= 174; y++) {
      for (let x = 856; x < W; x++) {
        if (moon && (x - moon.x) ** 2 + (y - moon.y) ** 2 <= (moon.r + 2) ** 2) dilSky[y * W + x] = 0;
        if (x > W - 14) dilSky[y * W + x] = 0;
      }
    }
    inpaintMasked(cleanPlate, dilSky, bbox, (_x, _y, r, g, b) => !isCrimson(r, g, b) && b >= r + 7 && b >= 24);

    treeRight = extractRegion(plate, 'auto-tree-right', sel, weights, bbox, 8);
  }

  // ── 4. Foreground crimson grass (roots anchored, stones/arches/cliffs stationary) ──
  let grass: SegmentedRegion | null = null;
  if (!opts.skipGrass) {
    const startY = 416;
    const bbox: readonly [number, number, number, number] = [0, startY, W, H - startY];
    const sel = new Uint8Array(W * H);
    const weights = new Float32Array(W * H);

    for (let y = startY; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (x >= 902 && y <= 438) continue;
        if (x < 170 && y < 462) continue;
        const [r, g, b] = rgbAt(plate, x, y);
        if (isCrimson(r, g, b)) sel[y * W + x] = 1;
      }
    }
    for (let y = startY + 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        const p = y * W + x;
        if (sel[p]) continue;
        if (x >= 902 && y <= 438) continue;
        const [r, g, b] = rgbAt(plate, x, y);
        if (r > b + 6 && luma(r, g, b) < 52 && (sel[p - 1] || sel[p + 1] || sel[p - W] || sel[p + W])) {
          sel[p] = 1;
        }
      }
    }

    // Per-column root-anchored height weights: 0 at blade base / soil / rock, rising smoothly to 1 at tips.
    const rawW = new Float32Array(W * H);
    for (let x = 0; x < W; x++) {
      let y = H - 1;
      while (y >= startY) {
        if (!sel[y * W + x]) {
          y--;
          continue;
        }
        const yBot = y;
        let gap = 0;
        let yTop = y;
        while (y >= startY) {
          if (sel[y * W + x]) {
            yTop = y;
            gap = 0;
          } else {
            const [r, g, b] = rgbAt(plate, x, y);
            const isRock = b >= r - 2 && luma(r, g, b) > 42;
            gap++;
            if (isRock || gap > 4) break;
          }
          y--;
        }
        const span = Math.max(14, yBot - yTop);
        for (let yy = yTop; yy <= yBot; yy++) {
          if (!sel[yy * W + x]) continue;
          const hNorm = clamp((yBot - yy) / span, 0, 1);
          // Firmly lock the rooted lower ~28% of each grass tuft; progress smoothly toward tips.
          const tipCurve = Math.pow(smoothstep(0.24, 1.0, hNorm), 1.35);
          const edgeLock = smoothstep(H - 1, H - 16, yy);
          rawW[yy * W + x] = tipCurve * edgeLock;
        }
      }
    }

    const smoothW = blurFloat(rawW, W, H, 2);
    for (let y = startY; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const p = y * W + x;
        const edgeLock = smoothstep(H - 1, H - 10, y);
        weights[p] = clamp(Math.max(rawW[p], smoothW[p] * 1.15) * edgeLock, 0, 1);
      }
    }

    // Reconstruct clean dark valley mist / soil behind swaying grass tips (avoiding bright rock highlights).
    const tipRemove = new Uint8Array(W * H);
    for (let y = startY; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const p = y * W + x;
        if (sel[p] && weights[p] > 0.24) tipRemove[p] = 1;
      }
    }
    inpaintMasked(cleanPlate, tipRemove, bbox, (_x, _y, r, g, b) => !isCrimson(r, g, b) && luma(r, g, b) < 62);

    grass = extractRegion(plate, 'auto-grass', sel, weights, bbox, 0);
  }

  // ── 5. Unified flow control map: R = open clouds, G = 5 waterfalls, B = waterfall foam ──
  const flowData = new Uint8Array(W * H * 4);
  for (let i = 3; i < flowData.length; i += 4) flowData[i] = 255;

  // 5a. Detect all 5 original waterfalls cleanly (G channel) + crest/plunge foam (B channel).
  const waterfallBoxes: Array<readonly [number, number, number, number]> = [
    [516, 298, 24, 58], // Upper central waterfall
    [526, 372, 24, 62], // Middle central waterfall
    [538, 444, 18, 40], // Lower-left waterfall
    [668, 370, 24, 40], // Mid-right cathedral waterfall
    [718, 430, 32, 60], // Lower-right stone bridge waterfall
  ];
  const wfRaw = new Float32Array(W * H);
  const wfFoam = new Float32Array(W * H);
  for (const [bx, by, bw, bh] of waterfallBoxes) {
    for (let y = by; y < Math.min(H, by + bh); y++) {
      const vNorm = (y - by) / Math.max(1, bh - 1);
      const vEnv = smoothstep(0, 0.1, vNorm) * smoothstep(1, 0.86, vNorm);
      for (let x = bx; x < Math.min(W, bx + bw); x++) {
        const [r, g, b] = rgbAt(plate, x, y);
        const coolWater = b >= r + 4 && g >= r - 2 && !isCrimson(r, g, b);
        const bright = smoothstep(66, 132, (g + b) * 0.5);
        if (coolWater && bright > 0.05) {
          wfRaw[y * W + x] = Math.max(wfRaw[y * W + x], bright * vEnv);
          if (vNorm < 0.2 || vNorm > 0.78) wfFoam[y * W + x] = Math.max(wfFoam[y * W + x], bright);
        }
      }
    }
  }
  const wfSmooth = blurFloat(wfRaw, W, H, 1);

  // 5b. Top-down sky flood fill + conservative erosion so ZERO cathedral spires, walls, moon, or mountains ever move!
  const skyBin = new Uint8Array(W * H);
  const moon = opts.moon;

  const isSkyCloudPx = (x: number, y: number): boolean => {
    if (x < 84 || x >= W || y < 0 || y >= 332) return false;
    // Protect knight & right cliff
    if (x >= 890 && y >= 292) return false;
    // Protect moon disk + halo rim
    if (moon && (x - moon.x) ** 2 + (y - moon.y) ** 2 <= (moon.r + 8) ** 2) return false;
    // Conservative gothic cathedral spire & tower keep-out envelope (cathedral stays 100% rigid!)
    if (x >= 638 && x <= 764 && y >= 6) return false; // Tallest central needle spire & nave
    if (x >= 502 && x <= 645 && y >= 72) return false; // Mid-left gothic spires
    if (x >= 760 && x <= 846 && y >= 178) return false; // Right spire & wing
    if (x >= 358 && x <= 510 && y >= 170) return false; // Left towers & flying buttresses
    if (x >= 260 && x <= 370 && y >= 235) return false; // Distant left viaduct & hills
    const [r, _g, b] = rgbAt(cleanPlate, x, y);
    if (isCrimson(r, _g, b)) return false;
    if (r > b + 14 && r > 90) return false;
    const lum = luma(r, _g, b);
    if (x < 350 && y > 245 && lum < 36) return false;
    return b >= r + 4 || (b >= 112 && b >= r - 2) || (y < 110 && x < 540 && b >= r);
  };

  // Flood-fill sky from top edge (y = 0..4) across unobstructed sky bands.
  const skyQ: number[] = [];
  for (let x = 90; x < W - 4; x++) {
    for (let y = 0; y < 5; y++) {
      const p = y * W + x;
      if (!skyBin[p] && isSkyCloudPx(x, y)) {
        skyBin[p] = 1;
        skyQ.push(p);
      }
    }
  }
  for (let head = 0; head < skyQ.length; head++) {
    const p = skyQ[head];
    const cx = p % W;
    const cy = Math.floor(p / W);
    for (const [dx, dy] of [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ] as const) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 84 || nx >= W || ny < 0 || ny >= 332) continue;
      const np = ny * W + nx;
      if (skyBin[np]) continue;
      if (isSkyCloudPx(nx, ny)) {
        skyBin[np] = 1;
        skyQ.push(np);
      }
    }
  }

  // Erode sky mask by 10px so a generous protective stationary cushion surrounds every spire & the moon!
  const safeSky = erodeBinary(skyBin, W, H, 10);
  const cloudRaw = new Float32Array(W * H);
  for (let y = 0; y < 332; y++) {
    for (let x = 84; x < W; x++) {
      const p = y * W + x;
      if (!safeSky[p]) continue;
      const [r, _g, b] = rgbAt(cleanPlate, x, y);
      const vis = smoothstep(18, 72, b);
      const leftFade = smoothstep(84, 124, x);
      const botFade = smoothstep(332, 290, y);
      cloudRaw[p] = leftFade * botFade * (0.45 + 0.55 * vis) * (b >= r + 4 ? 1 : 0.6);
    }
  }
  const cloudSmooth = blurFloat(cloudRaw, W, H, 7);

  for (let p = 0; p < W * H; p++) {
    const o = p * 4;
    flowData[o] = Math.round(clamp(cloudSmooth[p], 0, 1) * 255);
    flowData[o + 1] = Math.round(clamp(Math.max(wfRaw[p], wfSmooth[p]), 0, 1) * 255);
    flowData[o + 2] = Math.round(clamp(wfFoam[p], 0, 1) * 255);
  }

  return {
    cleanPlate,
    flowMask: { w: W, h: H, data: flowData },
    cloak,
    treeLeft,
    treeRight,
    grass,
  };
}
