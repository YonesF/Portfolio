/**
 * Original Light-Fantasy Tiles, Architecture, Flora & Props for Aurelheim.
 * Also provides the Ancient Golden Memory Portal sprite that awakens in Feilheim.
 */
import { Pixmap, bayer, rng, valueNoise, fbm, type Color } from '../lib/pixmap.ts';
import { A } from './aurelheim-palette.ts';

const T = 16;

function ellipse(img: Pixmap, cx: number, cy: number, rx: number, ry: number, c: Color): void {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++)
      if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) img.set(x, y, c);
}

function archHole(img: Pixmap, cx: number, bottom: number, w: number, h: number, c: Color, rim?: Color): void {
  const r = w / 2;
  for (let y = bottom - h; y < bottom; y++)
    for (let x = Math.floor(cx - r); x < Math.ceil(cx + r); x++) {
      const top = bottom - h + r;
      if (y < top && Math.hypot((x + 0.5 - cx) / r, (y + 0.5 - top) / r) > 1) continue;
      img.put(x, y, c);
    }
  if (rim) {
    for (let y = bottom - h - 1; y < bottom; y++)
      for (let x = Math.floor(cx - r) - 1; x <= Math.ceil(cx + r); x++) {
        if (img.get(x, y) === c) continue;
        const n = img.get(x - 1, y) === c || img.get(x + 1, y) === c || img.get(x, y + 1) === c;
        if (n) img.put(x, y, rim);
      }
  }
}

// ── Ancient Golden Memory Portal (for Feilheim Crypt → Aurelheim) ─────────

export function portalFrames(): Pixmap[] {
  return [0, 1, 2, 3].map((f) => {
    const img = new Pixmap(36, 48);
    const cx = 18;
    const cy = 26;
    // Carved ancient ivory-gold rune arch framing the dimensional opening
    for (let y = 2; y < 48; y++) {
      for (let x = 2; x < 34; x++) {
        const dx = (x - cx) / 14;
        const dy = y < 18 ? (y - 18) / 15 : 0;
        const outer = y < 18 ? Math.hypot(dx, dy) <= 1 : Math.abs(x - cx) <= 14;
        const inner = y < 19 ? Math.hypot((x - cx) / 9.5, (y - 19) / 11) <= 1 : Math.abs(x - cx) <= 9;
        if (outer && !inner) {
          const lit = x > cx + 5 ? A.ivory4 : x < cx - 8 ? A.ivory1 : A.ivory3;
          const joint = (y % 7 === 0) && (x < cx - 9 || x > cx + 9);
          img.put(x, y, joint ? A.ivory0 : lit);
        }
      }
    }
    // Plinth steps at bottom
    img.rect(1, 44, 34, 4, A.ivory2);
    img.hline(1, 34, 44, A.ivory5);
    img.hline(0, 35, 47, A.ivory0);
    // Illuminated ancient golden runes along the arch pillars & crown
    const runeCoords: Array<[number, number]> = [
      [5, 36], [5, 28], [6, 20], [10, 10], [18, 5], [26, 10], [30, 20], [30, 28], [30, 36],
    ];
    runeCoords.forEach(([rx, ry], idx) => {
      const bright = (idx + f) % 2 === 0;
      img.rect(rx - 1, ry - 1, 2, 3, bright ? A.gold6 : A.gold3);
      if (bright) img.set(rx, ry, A.sun4);
    });
    // Swirling golden & ivory dimensional vortex inside the arch
    for (let y = 9; y < 44; y++) {
      for (let x = 9; x <= 27; x++) {
        const dx = (x - cx) / 9.5;
        const dy = (y - cy) / 17.5;
        const d = Math.hypot(dx, dy);
        if (y < 19 && Math.hypot((x - cx) / 9.5, (y - 19) / 11) > 1) continue;
        const ang = Math.atan2(dy, dx);
        const swirl = Math.sin(ang * 3 - d * 6 + f * (Math.PI / 2));
        const val = 1 - d * 0.72 + swirl * 0.2;
        let c: Color;
        if (val > 0.85) c = A.sun4;
        else if (val > 0.62) c = A.gold5;
        else if (val > 0.42) c = A.gold3;
        else if (val > 0.24) c = A.ivory3;
        else c = A.gold1;
        img.put(x, y, c);
      }
    }
    img.outline(A.ink);
    return img;
  });
}

// ── Outdoor Tiles (16x16) ─────────────────────────────────────────────────

function grassTile(v: number, edge: 'none' | 'l' | 'r' = 'none'): Pixmap {
  const img = new Pixmap(T, T);
  const r = rng(500 + v * 17 + (edge === 'l' ? 1 : edge === 'r' ? 2 : 0));
  // Rich warm earth underneath emerald turf
  for (let y = 0; y < T; y++) {
    for (let x = 0; x < T; x++) {
      if (y < 5) {
        const wave = y === 4 && (x + v * 3) % 3 === 0;
        img.put(x, y, y === 0 ? A.leaf6 : y === 1 ? A.leaf5 : y < 4 ? A.leaf4 : wave ? A.leaf2 : A.leaf3);
      } else if (y === 5) {
        img.put(x, y, (x + v) % 4 === 0 ? A.leaf2 : A.earth1);
      } else {
        const c = y > 12 && bayer(x, y) < 0.45 ? A.earth0 : bayer(x, y) < 0.3 ? A.earth2 : A.earth1;
        img.put(x, y, c);
      }
    }
  }
  // Tiny embedded ivory pebbles in soil
  for (let i = 0; i < 3; i++) {
    const px = 2 + Math.floor(r() * 11);
    const py = 7 + Math.floor(r() * 6);
    img.rect(px, py, 2, 2, A.earth3);
    img.set(px, py, A.ivory2);
  }
  // Wildflower specks on grass lip
  if (v === 1) {
    img.set(4, 1, A.ivory5);
    img.set(11, 2, A.gold5);
  } else if (v === 2) {
    img.set(7, 1, A.blossom3);
    img.set(13, 1, A.lav2);
  }
  if (edge !== 'none') {
    const ex = edge === 'l' ? 0 : T - 1;
    const ix = edge === 'l' ? 1 : T - 2;
    img.put(ex, 0, 0);
    img.put(ex, 1, 0);
    img.put(ix, 0, 0);
    for (let y = 2; y < T; y++) img.put(ex, y, y < 7 ? A.leaf2 : A.earth0);
  }
  return img;
}

function earthTile(v: number): Pixmap {
  const img = new Pixmap(T, T);
  const r = rng(530 + v * 13);
  for (let y = 0; y < T; y++)
    for (let x = 0; x < T; x++)
      img.put(x, y, bayer(x, y) < 0.35 ? A.earth0 : A.earth1);
  for (let i = 0; i < 4; i++) {
    const px = 1 + Math.floor(r() * 12);
    const py = 1 + Math.floor(r() * 12);
    img.rect(px, py, 3, 2, A.earth2);
    img.set(px, py, A.earth3);
  }
  return img;
}

function cobbleTop(v: number): Pixmap {
  const img = new Pixmap(T, T);
  const r = rng(560 + v * 19);
  // White/ivory stone paved road over limestone earth
  img.rect(0, 0, T, 6, A.ivory3);
  img.hline(0, T - 1, 0, A.ivory5);
  img.hline(0, T - 1, 1, A.ivory4);
  img.hline(0, T - 1, 5, A.ivory1);
  for (const sx of [4 + (v % 3), 11 + (v % 2)]) {
    img.vline(sx % T, 1, 4, A.ivory1);
    img.set((sx + 1) % T, 1, A.ivory5);
  }
  for (let y = 6; y < T; y++)
    for (let x = 0; x < T; x++)
      img.put(x, y, bayer(x, y) < 0.35 ? A.ivory1 : A.ivory2);
  // Subtle masonry joints
  img.hline(0, T - 1, 11, A.ivory0);
  img.vline((6 + v * 4) % T, 6, 10, A.ivory0);
  img.vline((12 + v * 3) % T, 12, 15, A.ivory0);
  if (r() > 0.5) img.set(2, 6, A.leaf3); // tiny moss/grass sprig
  return img;
}

function marbleFloor(v: number): Pixmap {
  const img = new Pixmap(T, T);
  // Polished royal ivory marble with gold trim inlay
  img.rect(0, 0, T, T, A.ivory3);
  img.hline(0, T - 1, 0, A.ivory5);
  img.hline(0, T - 1, 1, A.ivory4);
  img.hline(0, T - 1, 3, A.gold4);
  img.hline(0, T - 1, 4, A.gold2);
  img.hline(0, T - 1, 5, A.ivory1);
  img.vline(v === 1 ? 8 : 0, 5, 15, A.ivory2);
  // Subtle diagonal marble veining
  for (let k = 0; k < 6; k++) img.set((k * 2 + v * 4) % T, 7 + k, A.ivory2);
  img.hline(0, T - 1, 15, A.ivory1);
  return img;
}

function ivoryWallSheet(): Pixmap {
  const S = 32;
  const img = new Pixmap(S, S);
  const r = rng(601);
  const courses = [[0, 10], [10, 21], [21, 32]] as const;
  const joints = [[0, 14, 24], [6, 18, 28], [3, 12, 23]];
  img.rect(0, 0, S, S, A.ivory3);
  courses.forEach(([y0, y1], k) => {
    img.hline(0, S - 1, y1 - 1, A.ivory1);
    for (const jx of joints[k]) img.vline(jx, y0, y1 - 1, A.ivory1);
    for (let x = 0; x < S; x++) if (!joints[k].includes(x) && r() > 0.2) img.set(x, y0, A.ivory5);
    for (const jx of joints[k]) img.set((jx + 1) % S, y0 + 1, A.ivory4);
  });
  // Delicate creeping green ivy tendrils on the sunlit stone
  for (let i = 0; i < 6; i++) {
    const cx = Math.floor(r() * S);
    const cy = Math.floor(r() * S);
    for (let k = 0; k < 5; k++) {
      img.set((cx + k) % S, (cy + (k % 2)) % S, k % 2 ? A.leaf4 : A.leaf2);
    }
  }
  return img;
}

export function aurelheimTiles(): Record<string, Pixmap> {
  const out: Record<string, Pixmap> = {};
  for (let v = 0; v < 3; v++) {
    out[`au.grass-${v}`] = grassTile(v);
    out[`au.earth-${v}`] = earthTile(v);
    out[`au.cobble-${v}`] = cobbleTop(v);
    out[`au.marble-${v}`] = marbleFloor(v);
  }
  out['au.grass-l'] = grassTile(0, 'l');
  out['au.grass-r'] = grassTile(1, 'r');

  const wall = ivoryWallSheet();
  for (let i = 0; i < 4; i++) out[`au.wall-${i}`] = wall.crop((i & 1) * T, (i >> 1) * T, T, T);

  // White stone arched bridge deck with carved ivory piers extending down to the river surface
  const bridge = new Pixmap(T, T);
  bridge.rect(0, 0, T, 7, A.ivory3);
  bridge.hline(0, T - 1, 0, A.ivory5);
  bridge.hline(0, T - 1, 1, A.ivory4);
  bridge.hline(0, T - 1, 5, A.gold3);
  bridge.hline(0, T - 1, 6, A.ivory1);
  // Sculpted masonry arch spandrel & piers meeting the water cleanly
  bridge.rect(0, 7, T, 9, A.ivory2);
  bridge.vline(0, 7, 15, A.ivory1);
  bridge.vline(T - 1, 7, 15, A.ivory4);
  bridge.hline(0, T - 1, 11, A.ivory1);
  // Shadowed arch opening underneath
  for (let y = 9; y < T; y++) {
    for (let x = 2; x <= 13; x++) {
      const dx = (x - 7.5) / 5.5;
      const dy = (y - 15) / 6;
      if (dx * dx + dy * dy <= 1) bridge.put(x, y, y > 13 ? A.water1 : A.water0);
    }
  }
  out['au.bridge'] = bridge;

  // One-way marble terrace / garden balcony ledge
  const ledge = new Pixmap(T, 8);
  ledge.rect(0, 0, T, 5, A.ivory3);
  ledge.hline(0, T - 1, 0, A.ivory5);
  ledge.hline(0, T - 1, 2, A.gold3);
  ledge.hline(0, T - 1, 4, A.ivory1);
  ledge.rect(2, 5, 3, 3, A.ivory2);
  ledge.rect(11, 5, 3, 3, A.ivory2);
  out['au.ledge'] = ledge;

  // Animated clear sunlit river water (4 flowing frames)
  for (let f = 0; f < 4; f++) {
    const w = new Pixmap(T, T);
    for (let y = 0; y < T; y++) {
      for (let x = 0; x < T; x++) {
        const wave = Math.sin(((x + f * 4) / T) * Math.PI * 2);
        const top = y < 2 + (wave > 0.35 ? 1 : 0);
        if (top) w.put(x, y, y === 0 ? A.water5 : A.water4);
        else {
          const glint = ((x + f * 4 + y * 3) % 16) < 3 && y % 4 === 2;
          w.put(x, y, glint ? A.water4 : y < 7 ? A.water3 : y < 12 ? A.water2 : A.water1);
        }
      }
    }
    out[`au.water-${f}`] = w;
  }

  // Animated waterfall column tile (4 frames)
  for (let f = 0; f < 4; f++) {
    const wf = new Pixmap(T, T);
    for (let y = 0; y < T; y++) {
      for (let x = 0; x < T; x++) {
        const yy = (y - f * 4 + T * 4) % T;
        const streak = (x === 2 || x === 7 || x === 12) && yy % 5 < 3;
        const foam = (x === 0 || x === T - 1 || ((x * 5 + yy) % 11 === 0));
        wf.put(x, y, foam ? A.water5 : streak ? A.water4 : A.water3);
      }
    }
    out[`au.waterfall-${f}`] = wf;
  }

  // Breakable royal barricade (timber + gold/burgundy shield plating, 3 damage states)
  for (let f = 0; f < 3; f++) {
    const bar = new Pixmap(T, T);
    bar.rect(1, 0, 14, T, A.wood2);
    bar.vline(1, 0, 15, A.wood0);
    bar.vline(14, 0, 15, A.wood0);
    for (let y = 0; y < T; y += 4) {
      bar.hline(2, 13, y, A.wood3);
      bar.hline(2, 13, y + 3, A.wood1);
    }
    // Cross brace with gilded royal emblem
    bar.line(2, 1, 13, 14, A.gold2);
    bar.line(13, 1, 2, 14, A.gold3);
    bar.rect(6, 6, 4, 4, A.burg2);
    bar.set(7, 7, A.gold4);
    bar.set(8, 8, A.gold5);
    if (f >= 1) {
      bar.line(3, 4, 9, 10, A.ink);
      bar.put(7, 8, 0);
    }
    if (f === 2) {
      bar.line(12, 3, 5, 13, A.ink);
      bar.put(4, 5, 0);
      bar.put(10, 11, 0);
      bar.put(11, 4, 0);
    }
    out[`au.barricade-${f}`] = bar;
  }

  // Ornate Gilded Gate bars (for timed pressure-plate gate & Sunlit Court barrier)
  const gate = new Pixmap(T, T);
  for (const x of [2, 7, 12]) {
    gate.vline(x, 0, T - 1, A.gold4);
    gate.vline(x + 1, 0, T - 1, A.gold1);
    gate.set(x, 4, A.gold6);
  }
  gate.hline(0, T - 1, 6, A.ivory4);
  gate.hline(0, T - 1, 7, A.gold2);
  out['au.gate'] = gate;

  // Floor pressure plate (0 = raised golden switch, 1 = depressed glowing switch)
  for (let f = 0; f < 2; f++) {
    const plate = new Pixmap(20, 6);
    plate.rect(0, 3, 20, 3, A.ivory2);
    plate.hline(0, 19, 3, A.ivory4);
    const top = f ? 2 : 0;
    plate.rect(2, top, 16, 3, f ? A.gold5 : A.gold3);
    plate.hline(2, 17, top, f ? A.sun4 : A.gold5);
    plate.hline(2, 17, top + 2, A.gold1);
    out[`au.plate-${f}`] = plate;
  }

  // Swaying grass & wildflower tufts (2 frames each for gentle non-synchronized sway)
  for (let v = 0; v < 3; v++) {
    for (let f = 0; f < 2; f++) {
      const r = rng(640 + v * 11);
      const tuft = new Pixmap(T, 10);
      for (let x = 1; x < 15; x += 2) {
        const h = 3 + Math.floor(r() * 5);
        const lean = f === 0 ? 0 : 1;
        for (let k = 0; k < h; k++) {
          const xx = x + (k > h * 0.55 ? lean : 0);
          tuft.set(xx, 9 - k, k === h - 1 ? A.leaf6 : k > h * 0.45 ? A.leaf4 : A.leaf2);
        }
        if (v > 0 && x % 6 === 1) {
          const flowerC = v === 1 ? (x > 7 ? A.ivory5 : A.gold5) : (x > 7 ? A.blossom3 : A.lav2);
          tuft.set(x + lean, 9 - h, flowerC);
          tuft.set(x + lean + 1, 9 - h, A.sun4);
        }
      }
      out[`au.tuft-${v}-${f}`] = tuft;
    }
  }

  return out;
}

// ── Rich Outdoor Props & Architecture ─────────────────────────────────────

function paintTree(blossom: boolean, sway: number): Pixmap {
  const img = new Pixmap(56, 68);
  const rand = rng(blossom ? 711 : 733);
  const cx = 28;
  // Anchored rooted trunk (never shifts!)
  for (let y = 30; y < 68; y++) {
    const t = (y - 30) / 38;
    const w = Math.round(3 + t * 2 + (y > 60 ? (y - 60) * 0.5 : 0));
    img.hline(cx - w, cx + w, y, A.wood1);
    img.vline(cx + w, y, y, A.wood3);
    if (w > 2) img.vline(cx - w + 1, y, y, A.wood0);
    if (y % 4 === 0) img.set(cx, y, A.wood2);
  }
  // Upper branches
  img.line(cx, 34, cx - 10, 22, A.wood1);
  img.line(cx, 34, cx + 11, 23, A.wood2);
  img.line(cx, 32, cx + 1, 18, A.wood1);

  // Layered lush sunlit crown puffs (subtly shifted ±1px by sway only near the top)
  const tones = blossom
    ? [A.blossom0, A.blossom1, A.blossom2, A.blossom3, A.blossom4]
    : [A.leaf1, A.leaf2, A.leaf3, A.leaf4, A.leaf5];
  const clusters: Array<[number, number, number, number]> = [
    [-14, 24, 11, 0], [14, 24, 11, 0], [0, 26, 13, 0],
    [-10, 15, 11, sway], [11, 16, 10, sway], [0, 11, 12, sway],
    [-4, 20, 9, 0], [6, 19, 9, sway],
  ];
  const edge = valueNoise(blossom ? 715 : 737);
  for (const [ox, oy, rad, sx] of clusters) {
    const px = cx + ox + sx;
    const py = oy;
    for (let y = Math.floor(py - rad - 1); y <= Math.ceil(py + rad + 1); y++) {
      for (let x = Math.floor(px - rad - 1); x <= Math.ceil(px + rad + 1); x++) {
        const dx = (x - px) / rad;
        const dy = (y - py) / rad;
        const d = Math.hypot(dx, dy) + (fbm(edge, x / 3.2, y / 3.2, 2) - 0.5) * 0.45;
        if (d > 1) continue;
        const lit = (dx * 0.45 - dy * 0.72) * 0.5 + 0.5 - d * 0.18;
        const s = lit + (bayer(x, y) - 0.5) * 0.16;
        const idx = s > 0.8 ? 4 : s > 0.62 ? 3 : s > 0.42 ? 2 : s > 0.24 ? 1 : 0;
        img.put(x, y, tones[idx]);
      }
    }
  }
  // Tiny golden sunlight glints / blossoms
  for (let i = 0; i < 12; i++) {
    const gx = 10 + Math.floor(rand() * 36) + sway;
    const gy = 5 + Math.floor(rand() * 20);
    if (img.get(gx, gy) & 255) img.set(gx, gy, blossom ? A.blossom4 : A.leaf6);
  }
  return img;
}

function paintHouse(variant: 0 | 1): Pixmap {
  const w = variant === 0 ? 84 : 96;
  const h = variant === 0 ? 96 : 104;
  const img = new Pixmap(w, h);
  const roofH = variant === 0 ? 30 : 34;
  const wallTop = roofH;

  // Warm ivory plaster half-timbered medieval walls
  img.rect(4, wallTop, w - 8, h - wallTop, A.ivory3);
  img.rect(4, wallTop, 6, h - wallTop, A.ivory2);
  img.vline(w - 5, wallTop, h - 1, A.ivory5);
  // Stone foundation plinth
  img.rect(2, h - 10, w - 4, 10, A.ivory2);
  img.hline(2, w - 3, h - 10, A.ivory5);
  img.hline(2, w - 3, h - 9, A.ivory1);
  // Half-timber oak beams
  for (let x = 4; x < w - 4; x += 18) img.rect(x, wallTop, 3, h - wallTop - 10, A.wood1);
  img.rect(4, wallTop, w - 8, 3, A.wood1);
  img.rect(4, wallTop + Math.floor((h - wallTop - 10) / 2), w - 8, 3, A.wood1);
  for (let x = 4; x < w - 22; x += 36) {
    img.line(x + 3, wallTop + 3, x + 20, wallTop + Math.floor((h - wallTop - 10) / 2), A.wood2);
    img.line(x + 4, wallTop + 3, x + 21, wallTop + Math.floor((h - wallTop - 10) / 2), A.wood1);
  }

  // Steep sunlit terracotta tiled gable roof
  for (let y = 0; y < roofH; y++) {
    const half = Math.round(((y + 1) / roofH) * (w / 2 + 2));
    for (let x = Math.round(w / 2 - half); x < Math.round(w / 2 + half); x++) {
      const tileEdge = (y % 4 === 3) || ((x + (Math.floor(y / 4) % 2) * 3) % 6 === 0);
      img.set(x, y, tileEdge ? A.roof0 : x > w / 2 ? A.roof3 : A.roof2);
    }
  }
  img.hline(0, w - 1, roofH - 1, A.wood0);
  // Gold finial & chimney
  img.rect(w - 22, 4, 7, 16, A.ivory2);
  img.hline(w - 23, w - 15, 4, A.ivory5);
  img.rect(Math.floor(w / 2) - 1, 0, 2, 4, A.gold4);

  // Shuttered closed windows (ominously quiet town!) with small flower boxes
  for (const wx of [Math.floor(w * 0.24), Math.floor(w * 0.76)]) {
    const wy = wallTop + 10;
    img.rect(wx - 6, wy, 12, 14, A.wood0);
    img.rect(wx - 5, wy + 1, 4, 12, A.wood2); // closed left shutter
    img.rect(wx + 1, wy + 1, 4, 12, A.wood2); // closed right shutter
    img.vline(wx - 5, wy + 1, wy + 12, A.wood3);
    img.vline(wx + 4, wy + 1, wy + 12, A.wood3);
    // Flower box beneath window
    img.rect(wx - 6, wy + 14, 12, 3, A.wood1);
    img.set(wx - 4, wy + 13, A.leaf4);
    img.set(wx - 2, wy + 13, A.blossom3);
    img.set(wx + 1, wy + 13, A.leaf5);
    img.set(wx + 3, wy + 13, A.gold4);
  }

  // Heavy closed wooden door (no one answers...)
  const dx = Math.floor(w / 2);
  archHole(img, dx, h - 6, 16, 26, A.wood1, A.ivory4);
  for (let y = h - 30; y < h - 6; y++)
    for (let x = dx - 7; x < dx + 7; x++)
      if (img.get(x, y) === A.wood1 && (x - dx + 7) % 4 !== 0) img.put(x, y, A.wood2);
  img.set(dx + 4, h - 18, A.gold4);

  // Small hanging burgundy royal loyalty pennant
  if (variant === 1) {
    img.rect(dx - 3, wallTop + 6, 7, 16, A.burg2);
    img.hline(dx - 4, dx + 4, wallTop + 5, A.gold3);
    img.set(dx, wallTop + 12, A.gold5);
    img.set(dx, wallTop + 13, A.gold4);
    img.put(dx, wallTop + 21, 0);
  }
  return img;
}

export function aurelheimProps(): Record<string, Pixmap[]> {
  const out: Record<string, Pixmap[]> = {};

  // Flowering cherry tree & sunlit emerald oak (2 gentle breeze frames each)
  out['au.cherry'] = [paintTree(true, 0), paintTree(true, 1)];
  out['au.oak'] = [paintTree(false, 0), paintTree(false, 1)];

  // Medieval houses
  out['au.house-0'] = [paintHouse(0)];
  out['au.house-1'] = [paintHouse(1)];

  // Ivy-covered white stone ruin arch (iconic foreground framing from reference art!)
  {
    const img = new Pixmap(48, 56);
    img.rect(2, 12, 11, 44, A.ivory3);
    img.rect(35, 14, 11, 42, A.ivory3);
    img.rect(2, 6, 44, 12, A.ivory3);
    // Weathering & stone joints
    for (let y = 14; y < 56; y += 7) {
      img.hline(2, 12, y, A.ivory1);
      img.hline(35, 45, y, A.ivory1);
    }
    img.vline(12, 12, 55, A.ivory5);
    img.vline(45, 14, 55, A.ivory5);
    img.vline(2, 12, 55, A.ivory1);
    archHole(img, 24, 56, 22, 42, 0, A.ivory5);
    // Ruined chipped top blocks
    img.rect(4, 3, 12, 4, A.ivory4);
    img.rect(24, 4, 14, 3, A.ivory3);
    img.put(18, 6, 0);
    img.put(19, 6, 0);
    // Creeping green ivy & tiny pink blossoms
    const r = rng(751);
    for (let i = 0; i < 42; i++) {
      const ix = 3 + Math.floor(r() * 42);
      const iy = 4 + Math.floor(r() * 34);
      if (img.get(ix, iy) & 255) {
        img.set(ix, iy, i % 7 === 0 ? A.blossom3 : i % 2 ? A.leaf4 : A.leaf2);
      }
    }
    out['au.ruin-arch'] = [img];
  }

  // Ornate Ivory Garden Fountain (3 animated sparkling water frames!)
  out['au.fountain'] = [0, 1, 2].map((f) => {
    const img = new Pixmap(44, 38);
    // Wide sculpted marble basin
    img.rect(2, 29, 40, 9, A.ivory3);
    img.rect(0, 27, 44, 3, A.ivory4);
    img.hline(0, 43, 27, A.ivory5);
    img.hline(2, 41, 37, A.ivory1);
    img.hline(4, 39, 31, A.gold3);
    // Shimmering basin water
    img.rect(4, 26, 36, 2, A.water3);
    for (let x = 6 + f * 3; x < 38; x += 9) img.set(x, 26, A.water5);
    // Tiered central marble pedestal
    img.rect(19, 13, 6, 14, A.ivory3);
    img.vline(24, 13, 26, A.ivory5);
    img.rect(13, 16, 18, 3, A.ivory4);
    img.hline(14, 29, 19, A.ivory1);
    img.rect(17, 10, 10, 3, A.gold3);
    // Animated water arcs spouting from finial & spilling into basin
    const lift = f === 1 ? -1 : 0;
    img.vline(21, 3 + lift, 10, A.water4);
    img.vline(22, 2 + lift, 10, A.water5);
    for (const dir of [-1, 1]) {
      for (let k = 1; k <= 7; k++) {
        const ax = 22 + dir * k;
        const ay = 3 + lift + Math.floor((k * k) / 4);
        img.set(ax, ay, (k + f) % 2 ? A.water5 : A.water4);
      }
      // Lower tier spill
      for (let y = 18; y < 26; y++) {
        img.set(22 + dir * 9, y, (y + f) % 2 ? A.water4 : A.water3);
        img.set(22 + dir * 8, y, A.water5);
      }
    }
    img.outline(A.inkSoft);
    return img;
  });

  // Royal Burgundy & Gold Banner (3 gentle waving breeze frames!)
  out['au.banner'] = [0, 1, 2].map((f) => {
    const img = new Pixmap(16, 36);
    img.rect(1, 0, 14, 2, A.gold3);
    img.hline(1, 14, 0, A.gold5);
    img.set(0, 0, A.gold4);
    img.set(15, 0, A.gold4);
    for (let y = 2; y < 34; y++) {
      const wave = y > 10 ? Math.round(Math.sin(y * 0.25 + f * 2.1) * (y > 22 ? 1.2 : 0.6)) : 0;
      const x0 = 3 + wave;
      const x1 = 12 + wave;
      const swallow = y > 28 && Math.abs((x0 + x1) / 2 - (x0 + 4.5)) < (y - 28);
      for (let x = x0; x <= x1; x++) {
        if (y > 28 && Math.abs(x - (x0 + x1) / 2) < (y - 28) * 0.9) continue;
        const trim = x === x0 || x === x1;
        img.put(x, y, trim ? A.gold3 : x > x0 + 6 ? A.burg3 : A.burg2);
      }
      void swallow;
    }
    // Golden sunburst crest in center
    const cx = 7 + (f === 1 ? 1 : 0);
    img.rect(cx - 1, 12, 3, 3, A.gold5);
    img.set(cx, 10, A.gold4);
    img.set(cx, 16, A.gold4);
    img.set(cx - 3, 13, A.gold4);
    img.set(cx + 3, 13, A.gold4);
    return img;
  });

  // Abandoned Market Stall (Area III — colorful striped awning, empty wooden counter)
  {
    const img = new Pixmap(46, 36);
    // Wooden posts
    img.rect(3, 10, 3, 26, A.wood1);
    img.rect(40, 10, 3, 26, A.wood1);
    // Counter & spilled goods crate
    img.rect(2, 24, 42, 12, A.wood2);
    img.hline(2, 43, 24, A.wood4);
    img.hline(2, 43, 25, A.wood3);
    img.rect(8, 21, 8, 4, A.wheat2); // bread/cloth left behind
    img.rect(28, 20, 9, 5, A.ivory3); // basket
    img.set(31, 19, A.blossom2);
    img.set(34, 19, A.gold4);
    // Striped burgundy & ivory awning
    for (let y = 2; y < 13; y++) {
      const inset = Math.floor((12 - y) * 0.35);
      for (let x = inset; x < 46 - inset; x++) {
        const stripe = Math.floor(x / 6) % 2 === 0;
        img.put(x, y, stripe ? (y < 6 ? A.burg3 : A.burg2) : (y < 6 ? A.ivory5 : A.ivory3));
      }
    }
    // Scalloped gold trim along awning hem
    for (let x = 0; x < 46; x++) if (x % 3 !== 0) img.set(x, 13, A.gold3);
    img.outline(A.inkSoft);
    out['au.stall'] = [img];
  }

  // Golden Wheat Sheaves (2 gently swaying frames)
  out['au.wheat'] = [0, 1].map((f) => {
    const img = new Pixmap(24, 18);
    const r = rng(761);
    for (let x = 2; x < 22; x += 2) {
      const h = 11 + Math.floor(r() * 5);
      for (let k = 0; k < h; k++) {
        const bend = k > h * 0.5 ? (f ? 2 : 1) : 0;
        img.set(x + bend, 17 - k, k > h - 4 ? A.wheat3 : k > h * 0.45 ? A.wheat2 : A.wheat0);
      }
    }
    return img;
  });

  // Abandoned Personal Belongings (knapsack, torn sun-ribbon cloak, fallen lantern)
  {
    const img = new Pixmap(22, 13);
    // Leather travel pack
    img.rect(2, 5, 9, 7, A.wood2);
    img.hline(3, 9, 5, A.wood4);
    img.rect(5, 7, 3, 2, A.gold3);
    // Dropped folded ivory-burgundy cloak & letter
    img.rect(11, 8, 9, 4, A.burg2);
    img.hline(12, 18, 8, A.burg3);
    img.rect(14, 9, 4, 3, A.ivory4); // dropped folded note
    img.set(16, 10, A.crim2); // red wax seal
    img.outline(A.ink);
    out['au.belongings'] = [img];
  }

  // Damaged Statue of a Forgotten Warrior (defaced face, chipped blade — environmental clue!)
  {
    const img = new Pixmap(26, 44);
    img.rect(3, 38, 20, 6, A.ivory2);
    img.hline(3, 22, 38, A.ivory5);
    img.rect(5, 35, 16, 3, A.ivory3);
    // Armored noble legs & torso
    img.rect(9, 22, 4, 13, A.ivory3);
    img.rect(14, 22, 4, 13, A.ivory4);
    img.rect(7, 11, 12, 12, A.ivory3);
    img.vline(18, 11, 22, A.ivory5);
    // Broken sword planted in front
    img.rect(12, 16, 2, 18, A.ivory4);
    img.hline(9, 16, 16, A.gold3);
    // Chiselled / defaced head (deliberately erased from memory!)
    img.rect(10, 5, 6, 6, A.ivory2);
    img.put(13, 6, 0);
    img.put(14, 7, 0);
    img.line(11, 7, 14, 10, A.ivory0);
    // Subtle crimson wildflower/petal at its base
    img.set(6, 37, A.crim2);
    img.set(7, 37, A.crim3);
    img.outline(A.inkSoft);
    out['au.statue-broken'] = [img];
  }

  // Imposing Colossal Sculpted Marble Statue of King Aldric (Areas II & IV)
  {
    const img = new Pixmap(34, 58);
    // Pedestal with golden wreath & plinth moulding
    img.rect(3, 46, 28, 12, A.ivory2);
    img.vline(30, 46, 57, A.ivory4);
    img.rect(5, 42, 24, 5, A.ivory3);
    img.hline(3, 30, 46, A.ivory5);
    img.hline(5, 28, 42, A.ivory5);
    img.rect(13, 49, 8, 5, A.gold3);
    img.rect(15, 50, 4, 3, A.gold5);
    // Flowing sculpted marble robes with deep carved drapery folds
    img.rect(9, 18, 16, 24, A.ivory3);
    img.rect(9, 18, 4, 24, A.ivory2);
    img.vline(24, 18, 41, A.ivory5);
    img.vline(14, 23, 41, A.ivory1);
    img.vline(19, 23, 41, A.ivory2);
    img.vline(15, 23, 41, A.ivory4);
    img.vline(20, 23, 41, A.ivory5);
    // Mantle shoulders & royal sash
    img.rect(7, 18, 20, 6, A.ivory4);
    img.hline(7, 26, 18, A.ivory5);
    img.hline(9, 24, 24, A.gold3);
    img.rect(15, 24, 4, 17, A.ivory2);
    img.vline(16, 24, 40, A.gold4);
    // Ornate golden scepter raised in right hand
    img.vline(28, 7, 41, A.gold2);
    img.vline(29, 7, 41, A.gold5);
    img.rect(26, 5, 5, 3, A.gold4);
    img.set(28, 4, A.gold6);
    // Sculpted bearded noble head + gilded crown
    img.rect(13, 8, 8, 10, A.ivory3);
    img.vline(20, 8, 17, A.ivory5);
    img.rect(14, 14, 6, 7, A.ivory4); // sculpted flowing beard
    img.vline(16, 15, 20, A.ivory2);
    img.vline(18, 15, 20, A.ivory5);
    img.rect(12, 4, 10, 4, A.gold3);
    img.hline(12, 21, 7, A.gold5);
    img.set(13, 3, A.gold5);
    img.set(17, 2, A.gold6);
    img.set(20, 3, A.gold5);
    img.set(15, 11, A.ivory1);
    img.set(18, 11, A.ivory1);
    img.outline(A.inkSoft);
    out['au.statue-king'] = [img];
  }

  // Royal Decree Stele (ivory marble proclamation pillar with burgundy/gold seal)
  {
    const img = new Pixmap(18, 26);
    img.rect(2, 22, 14, 4, A.ivory2);
    img.rect(3, 4, 12, 18, A.ivory3);
    img.hline(3, 14, 4, A.ivory5);
    img.rect(2, 2, 14, 2, A.gold3);
    img.rect(5, 7, 8, 11, A.ivory5); // scroll notice
    for (let y = 9; y <= 15; y += 2) img.hline(6, 11, y, A.ivory1);
    img.rect(8, 15, 3, 3, A.crim2); // crimson wax royal seal
    img.outline(A.inkSoft);
    out['au.decree'] = [img];
  }

  // Crimson-Eyed Royal Portrait of King Aldric (Area III — unmistakable clue!)
  {
    const img = new Pixmap(26, 32);
    // Ornate golden frame
    img.rect(0, 0, 26, 32, A.gold2);
    img.rect(1, 1, 24, 30, A.gold4);
    img.rect(3, 3, 20, 26, A.gold1);
    img.rect(4, 4, 18, 24, A.burg1);
    // Portrait bust: white hair, crown, noble face, long white beard, ivory robes
    img.rect(8, 6, 10, 3, A.gold4);
    img.set(13, 5, A.gold6);
    img.rect(7, 9, 12, 10, A.ivory5); // silver-white hair framing face
    img.rect(9, 9, 8, 7, A.skin2);
    // UNMISTAKABLE GLOWING CRIMSON EYES
    img.set(11, 11, A.crim4);
    img.set(15, 11, A.crim4);
    img.set(11, 12, A.crim2);
    img.set(15, 12, A.crim2);
    // Long white beard
    img.rect(9, 15, 8, 7, A.ivory5);
    img.rect(10, 21, 6, 3, A.ivory4);
    // Ivory & gold shoulders
    img.rect(5, 21, 16, 7, A.ivory3);
    img.hline(6, 19, 21, A.gold3);
    img.outline(A.ink);
    out['au.portrait'] = [img];
  }

  // Hidden Resistance Note / Carved Memorial Stone
  {
    const img = new Pixmap(14, 16);
    img.rect(2, 4, 10, 12, A.ivory2);
    img.rect(3, 2, 8, 3, A.ivory3);
    img.hline(3, 10, 2, A.ivory5);
    // Hidden parchment pinned under stone with crimson-crossed crown mark
    img.rect(4, 6, 6, 6, A.sun3);
    img.hline(5, 8, 8, A.inkSoft);
    img.hline(5, 8, 10, A.inkSoft);
    img.set(7, 7, A.crim2);
    img.outline(A.inkSoft);
    out['au.note'] = [img];
  }

  // Sunlit Resting Shrine (marble pedestal with golden sun-chalice, 0=calm, 1..2=kindled)
  out['au.shrine'] = [0, 1, 2].map((f) => {
    const img = new Pixmap(22, 32);
    img.rect(3, 27, 16, 5, A.ivory2);
    img.hline(3, 18, 27, A.ivory5);
    img.rect(7, 15, 8, 12, A.ivory3);
    img.vline(14, 15, 26, A.ivory5);
    img.rect(5, 12, 12, 3, A.gold3);
    img.hline(5, 16, 12, A.gold5);
    // Golden sun chalice
    img.rect(7, 8, 8, 4, A.gold4);
    img.hline(8, 13, 11, A.gold2);
    if (f > 0) {
      // Warm golden light flame
      img.rect(9, 4 - (f === 2 ? 1 : 0), 4, 5, A.gold4);
      img.rect(10, 3 - (f === 2 ? 1 : 0), 2, 4, A.sun4);
    }
    img.outline(A.inkSoft);
    return img;
  });

  // Grand Ivory & Gold Palace Column (Area IV & Area V Sunlit Court)
  {
    const img = new Pixmap(20, 96);
    img.rect(2, 88, 16, 8, A.ivory2);
    img.hline(2, 17, 88, A.ivory5);
    img.rect(4, 10, 12, 78, A.ivory3);
    img.vline(5, 10, 87, A.ivory2);
    img.vline(9, 10, 87, A.ivory2);
    img.vline(13, 10, 87, A.ivory4);
    img.vline(15, 10, 87, A.ivory5);
    // Ornate golden capital
    img.rect(1, 0, 18, 6, A.ivory4);
    img.rect(2, 6, 16, 4, A.gold3);
    img.hline(1, 18, 0, A.gold5);
    img.hline(2, 17, 6, A.gold5);
    out['au.pillar'] = [img];
  }

  // Ornate Royal Ceremonial Throne Platform (Area V — The Sunlit Court)
  {
    const img = new Pixmap(52, 64);
    // Carpeted ivory marble dais steps
    img.rect(0, 56, 52, 8, A.ivory3);
    img.rect(6, 50, 40, 6, A.ivory4);
    img.rect(16, 50, 20, 14, A.burg2);
    img.vline(16, 50, 63, A.gold4);
    img.vline(35, 50, 63, A.gold4);
    // High-backed Golden & Ivory Royal Throne
    img.rect(15, 14, 22, 36, A.ivory4);
    img.rect(17, 16, 18, 30, A.burg2);
    img.rect(14, 10, 24, 5, A.gold3);
    // Sunburst crest behind throne
    for (let a = 0; a < 7; a++) {
      const ang = -Math.PI + (a / 6) * Math.PI;
      img.line(26, 14, 26 + Math.cos(ang) * 14, 14 + Math.sin(ang) * 12, A.gold4);
    }
    img.disc(26, 14, 4, A.gold5);
    img.disc(26, 14, 2, A.sun4);
    // Armrests & seat
    img.rect(12, 34, 5, 16, A.gold3);
    img.rect(35, 34, 5, 16, A.gold3);
    img.rect(16, 38, 20, 4, A.gold4);
    img.outline(A.inkSoft);
    out['au.throne'] = [img];
  }

  // Marble Balustrade rail (for gardens, bridges & Sunlit Court)
  {
    const img = new Pixmap(32, 14);
    img.rect(0, 0, 32, 3, A.ivory4);
    img.hline(0, 31, 0, A.ivory5);
    img.hline(0, 31, 2, A.gold3);
    img.rect(0, 11, 32, 3, A.ivory2);
    for (let x = 3; x < 30; x += 6) {
      img.rect(x, 3, 3, 8, A.ivory3);
      img.vline(x + 2, 3, 10, A.ivory5);
    }
    out['au.balustrade'] = [img];
  }

  // Drifting Fluffy Pixel Clouds (3 distinct cloud shapes for smooth outdoor sky animation)
  const makeCloud = (w: number, h: number, puffs: Array<[number, number, number]>) => {
    const img = new Pixmap(w, h);
    for (const [cx, cy, r] of puffs) ellipse(img, cx, cy, r, r * 0.72, A.cloud2);
    for (const [cx, cy, r] of puffs) ellipse(img, cx, cy - 1.5, r * 0.88, r * 0.62, A.cloud3);
    for (const [cx, cy, r] of puffs) ellipse(img, cx + 1, cy - 2.5, r * 0.62, r * 0.44, A.cloud4);
    // Flat soft sunlit cloud base shadow
    for (let x = 2; x < w - 2; x++) {
      for (let y = h - 4; y < h; y++) {
        if (img.get(x, y) & 255) img.put(x, y, y === h - 1 ? A.cloud0 : A.cloud1);
      }
    }
    return img;
  };
  out['au.cloud-0'] = [makeCloud(56, 20, [[14, 13, 9], [26, 9, 11], [39, 12, 9], [46, 14, 6]])];
  out['au.cloud-1'] = [makeCloud(42, 16, [[11, 11, 7], [21, 8, 9], [31, 11, 7]])];
  out['au.cloud-2'] = [makeCloud(68, 22, [[15, 14, 10], [29, 10, 12], [44, 11, 11], [55, 14, 8]])];

  // Distant flying birds (2 wing frames)
  out['au.bird'] = [0, 1].map((f) => {
    const img = new Pixmap(9, 5);
    img.set(4, 2, A.ivory5);
    if (f === 0) {
      img.line(1, 0, 4, 2, A.ivory4);
      img.line(7, 0, 4, 2, A.ivory4);
    } else {
      img.line(1, 3, 4, 2, A.ivory4);
      img.line(7, 3, 4, 2, A.ivory4);
    }
    return img;
  });

  // Occasional sunlit butterflies (2 gentle flutter frames)
  out['au.butterfly'] = [0, 1].map((f) => {
    const img = new Pixmap(7, 6);
    img.vline(3, 2, 4, A.inkSoft);
    if (f === 0) {
      img.rect(1, 1, 2, 3, A.gold5);
      img.rect(4, 1, 2, 3, A.gold5);
      img.set(1, 1, A.sun4);
      img.set(5, 1, A.sun4);
    } else {
      img.rect(2, 2, 1, 2, A.blossom3);
      img.rect(4, 2, 1, 2, A.blossom3);
    }
    return img;
  });

  // Royal Chest (ivory & gold reliquary chest, 3 states: closed, opening, open)
  out['au.chest'] = [0, 1, 2].map((f) => {
    const img = new Pixmap(18, 15);
    img.rect(1, 6, 16, 9, A.ivory3);
    img.rect(1, 6, 16, 2, A.gold3);
    img.vline(1, 6, 14, A.gold2);
    img.vline(16, 6, 14, A.gold2);
    img.rect(8, 8, 2, 3, A.gold5);
    if (f === 0) {
      img.rect(1, 2, 16, 5, A.ivory4);
      img.hline(2, 15, 2, A.gold4);
      img.hline(1, 16, 6, A.gold2);
    } else if (f === 1) {
      img.rect(1, 0, 16, 4, A.ivory4);
      img.rect(2, 4, 14, 3, A.sun3);
    } else {
      img.rect(2, 4, 14, 3, A.gold1);
      img.hline(2, 15, 4, A.gold4);
    }
    img.outline(A.ink);
    return img;
  });

  return out;
}
