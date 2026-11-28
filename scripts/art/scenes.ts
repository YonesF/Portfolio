/**
 * Procedural painters for the moonlit kingdom. Each function returns one
 * parallax layer (960x270 art pixels). The composition keeps the important
 * pieces (cathedral, moon, ledge) inside x 470..720 so they stay visible from
 * phones to ultrawide monitors.
 */
import { Pixmap, bayer, rng, valueNoise, fbm, type Color } from '../lib/pixmap.ts';
import { P } from './palette.ts';

export const SCENE_W = 960;
export const SCENE_H = 270;

export const MOON = { x: 652, y: 66, r: 29 };
export const LEDGE = { x0: 648, x1: 772, top: 212, heroX: 684 };

const SKY_RAMP: Color[] = [P.sky0, P.sky1, P.sky2, P.sky3, P.sky4, P.sky5, P.sky6, P.sky7];

function ramp(colors: Color[], t: number, x: number, y: number): Color {
  const f = Math.max(0, Math.min(0.9999, t)) * (colors.length - 1);
  const i = Math.floor(f);
  return bayer(x, y) < f - i ? colors[i + 1] : colors[i];
}

/** Ridge height helper: periodic 1D fbm so layers can tile horizontally. */
function ridge(noise: (x: number, y: number) => number, x: number, scale: number, seedY: number): number {
  const a = (x / SCENE_W) * Math.PI * 2;
  const r = SCENE_W / (scale * Math.PI * 2);
  return fbm(noise, Math.cos(a) * r + 50, Math.sin(a) * r + seedY, 4);
}

export function paintSky(): Pixmap {
  const img = new Pixmap(SCENE_W, SCENE_H);
  const noise = valueNoise(7);
  const rand = rng(11);

  // Gradient: deep abyss at the zenith, cold slate haze at the horizon.
  for (let y = 0; y < SCENE_H; y++) {
    for (let x = 0; x < SCENE_W; x++) {
      const t = Math.pow(Math.min(1, y / 232), 1.35);
      // A gentle lift of the whole sky towards the moon side.
      const lift = Math.max(0, 1 - Math.hypot(x - MOON.x, (y - MOON.y) * 1.6) / 420) * 0.22;
      img.put(x, y, ramp(SKY_RAMP, t + lift, x, y));
    }
  }

  // Moon halo.
  for (let y = 0; y < 170; y++)
    for (let x = MOON.x - 110; x < MOON.x + 110; x++) {
      const d = Math.hypot(x - MOON.x, y - MOON.y);
      if (d <= MOON.r) continue;
      const k = 1 - (d - MOON.r) / 78;
      if (k <= 0) continue;
      if (bayer(x, y) < k * k * 0.85) img.put(x, y, k > 0.62 ? P.halo1 : k > 0.3 ? P.halo0 : P.sky7);
    }

  // Stars, denser towards the zenith and away from the moon.
  for (let i = 0; i < 520; i++) {
    const x = Math.floor(rand() * SCENE_W);
    const y = Math.floor(Math.pow(rand(), 1.7) * 190);
    if (Math.hypot(x - MOON.x, y - MOON.y) < 92) continue;
    const b = rand();
    img.put(x, y, b > 0.93 ? P.par3 : b > 0.7 ? P.cloud4 : P.cloud3);
    if (b > 0.975) {
      img.put(x - 1, y, P.cloud3);
      img.put(x + 1, y, P.cloud3);
      img.put(x, y - 1, P.cloud3);
      img.put(x, y + 1, P.cloud3);
    }
  }

  // Moon disc with limb darkening and soft maria.
  const maria = valueNoise(23);
  for (let y = MOON.y - MOON.r; y <= MOON.y + MOON.r; y++)
    for (let x = MOON.x - MOON.r; x <= MOON.x + MOON.r; x++) {
      const dx = x - MOON.x;
      const dy = y - MOON.y;
      const d = Math.hypot(dx, dy) / MOON.r;
      if (d > 1) continue;
      let c: Color = P.moon1;
      const m = fbm(maria, x / 9, y / 9, 3);
      if (m > 0.6) c = bayer(x, y) < (m - 0.6) * 4 ? P.moon3 : P.moon2;
      else if (m > 0.52) c = bayer(x, y) < 0.5 ? P.moon2 : P.moon1;
      if (d > 0.86) c = bayer(x, y) < (d - 0.86) * 6 ? P.moon2 : c;
      if (dx < -6 && dy < -8 && d < 0.8 && m < 0.5) c = P.moon0;
      img.put(x, y, c);
    }

  // Moonlit clouds: stretched fbm, shaded by height and by distance to the moon.
  const isCloud = (x: number, y: number) => {
    if (y < 30 || y > 205) return 0;
    const band = Math.exp(-(((y - 118) / 58) ** 2));
    const n = fbm(noise, x / 70 + 3, y / 15, 5);
    const v = n * (0.62 + band * 0.55) - 0.47;
    return v;
  };
  for (let y = 28; y < 210; y++)
    for (let x = 0; x < SCENE_W; x++) {
      const v = isCloud(x, y);
      if (v <= 0) continue;
      const dm = Math.hypot(x - MOON.x, y - MOON.y);
      // Keep the face of the moon clear.
      if (dm < MOON.r + 3) continue;
      const near = Math.max(0, 1 - dm / 260);
      const topEdge = isCloud(x, y - 1) <= 0 || isCloud(x, y - 2) <= 0;
      let shade = Math.min(1, v * 3.2) * 0.55 + near * 0.7;
      if (topEdge) shade += 0.35;
      const c = ramp([P.cloud0, P.cloud1, P.cloud2, P.cloud3, P.cloud4, P.cloud5], shade, x, y);
      img.put(x, y, c);
    }

  return img;
}

/** Draws a pointed spire: a narrow triangle with a moonlit right flank. */
function spire(img: Pixmap, cx: number, baseY: number, halfW: number, tipY: number, body: Color, rim: Color): void {
  const h = baseY - tipY;
  for (let y = tipY; y <= baseY; y++) {
    const t = (y - tipY) / h;
    const w = Math.max(0, Math.round(halfW * t));
    img.hline(cx - w, cx + w, y, body);
    if (w > 0) img.set(cx + w, y, rim);
  }
  img.set(cx, tipY - 1, body);
  img.set(cx, tipY - 2, body);
}

function tower(img: Pixmap, x: number, y: number, w: number, h: number, body: Color, rim: Color): void {
  img.rect(x, y, w, h, body);
  img.vline(x + w - 1, y, y + h - 1, rim);
}

function slit(img: Pixmap, x: number, y: number, h: number, c: Color): void {
  img.vline(x, y + 1, y + h, c);
  img.vline(x + 1, y + 1, y + h, c);
  img.set(x, y, c);
}

export interface FarLayers {
  far: Pixmap;
  lights: Pixmap;
}

export function paintFar(): FarLayers {
  const far = new Pixmap(SCENE_W, SCENE_H);
  const lights = new Pixmap(SCENE_W, SCENE_H);
  const noise = valueNoise(31);
  const rand = rng(41);

  // Two distant ridges, hazier with distance.
  for (let x = 0; x < SCENE_W; x++) {
    const a = 190 + Math.round(ridge(noise, x, 2.2, 10) * 46 - 18);
    for (let y = a; y < SCENE_H; y++) far.put(x, y, y === a ? P.far4 : bayer(x, y) < 0.15 ? P.far4 : P.far3);
  }
  for (let x = 0; x < SCENE_W; x++) {
    const b = 208 + Math.round(ridge(noise, x, 4, 70) * 34 - 12);
    for (let y = b; y < SCENE_H; y++) far.put(x, y, y === b ? P.far3 : P.far2);
  }

  const body = P.far1;
  const rim = P.far3;
  const dark = P.far0;
  const base = 222;

  // A small ruined keep on a distant hill to the left.
  tower(far, 318, 168, 10, 50, P.far2, P.far3);
  tower(far, 330, 180, 16, 40, P.far2, P.far3);
  spire(far, 323, 168, 6, 150, P.far2, P.far3);
  for (let x = 330; x < 346; x += 3) far.rect(x, 177, 2, 3, P.far2);
  tower(far, 352, 188, 7, 30, P.far2, P.far3);
  slit(lights, 334, 190, 3, P.fire2);

  // Distant towers on the right horizon.
  tower(far, 808, 176, 9, 40, P.far2, P.far3);
  spire(far, 812, 176, 6, 156, P.far2, P.far3);
  tower(far, 822, 188, 12, 30, P.far2, P.far3);
  for (let x = 822; x < 834; x += 3) far.rect(x, 185, 2, 3, P.far2);

  // ── The cathedral ──────────────────────────────────────────────
  // Nave and aisles.
  far.rect(488, 150, 154, base - 150, body);
  far.rect(470, 176, 190, base - 176, body);
  // Pitched nave roof.
  for (let y = 132; y < 150; y++) {
    const inset = Math.round((150 - y) * 1.1);
    far.hline(500 + inset, 630 - inset, y, body);
  }
  // Flying buttresses on both flanks.
  for (let i = 0; i < 4; i++) {
    const px = 474 + i * 2;
    far.rect(px - 8 - i * 6, 168 + i * 4, 4, base - 168 - i * 4, body);
    far.line(px - 6 - i * 6, 168 + i * 4, 492, 152 + i * 3, body);
    far.line(px - 6 - i * 6, 169 + i * 4, 492, 153 + i * 3, body);
    const qx = 652 + i * 6;
    far.rect(qx, 168 + i * 4, 4, base - 168 - i * 4, body);
    far.vline(qx + 3, 168 + i * 4, base, rim);
    far.line(qx, 168 + i * 4, 640, 152 + i * 3, body);
    far.line(qx, 169 + i * 4, 640, 153 + i * 3, rim);
  }
  // Western towers (left) and eastern towers (right) of the facade.
  tower(far, 496, 92, 24, base - 92, body, rim);
  tower(far, 610, 92, 24, base - 92, body, rim);
  spire(far, 507, 92, 12, 46, body, rim);
  spire(far, 621, 92, 12, 46, body, rim);
  // Corner pinnacles on the towers.
  for (const [x, y] of [
    [496, 92], [519, 92], [610, 92], [633, 92],
  ] as const) {
    spire(far, x, y, 2, y - 14, body, rim);
  }
  // The crossing tower and its great spire.
  tower(far, 552, 98, 26, 60, body, rim);
  spire(far, 565, 98, 13, 22, body, rim);
  spire(far, 553, 98, 2, 80, body, rim);
  spire(far, 577, 98, 2, 80, body, rim);
  // Crockets: little notches climbing the great spire.
  for (let y = 34; y < 96; y += 7) {
    const w = Math.round(13 * ((y - 22) / 76));
    far.set(565 - w - 1, y, body);
    far.set(565 + w + 1, y, rim);
  }
  // A forest of pinnacles along the roof line.
  for (let x = 528; x <= 600; x += 9) spire(far, x, 140, 2, 124 - ((x * 7) % 5), body, rim);
  for (let x = 476; x <= 652; x += 12) if (x < 494 || x > 640) spire(far, x, 176, 2, 164, body, rim);

  // Rose window between the towers.
  for (let y = -7; y <= 7; y++)
    for (let x = -7; x <= 7; x++) {
      const d = Math.hypot(x, y);
      if (d > 7) continue;
      const spoke = Math.abs(Math.atan2(y, x) * 4 / Math.PI % 1) < 0.22;
      far.put(565 + x, 150 + y, d > 6 ? dark : spoke || d < 2 ? P.far2 : dark);
      if (d <= 6 && !spoke && d >= 2 && bayer(x, y) < 0.35) lights.put(565 + x, 150 + y, P.mys3);
    }
  // Great portal.
  for (let y = 186; y < base; y++)
    for (let x = 556; x < 575; x++) {
      const cy = 194;
      if (y < cy && Math.hypot((x - 565.5) / 9.5, (y - cy) / 9) > 1) continue;
      far.put(x, y, dark);
    }
  lights.rect(560, 205, 11, 17, P.fire1);
  lights.rect(562, 208, 7, 14, P.fire2);

  // Lancet windows: most dark, a few warm.
  const windows: Array<[number, number, number]> = [];
  for (const tx of [500, 506, 512, 614, 620, 626]) for (const ty of [108, 128, 158]) windows.push([tx, ty, 9]);
  for (let x = 494; x < 548; x += 7) windows.push([x, 180, 12]);
  for (let x = 584; x < 640; x += 7) windows.push([x, 180, 12]);
  for (const x of [556, 562, 568, 574]) windows.push([x, 108, 10]);
  windows.forEach(([x, y, h], i) => {
    slit(far, x, y, h, dark);
    const lit = rand();
    if (lit > 0.62 || i % 9 === 0) {
      const c = lit > 0.9 ? P.fire4 : lit > 0.75 ? P.fire3 : P.fire2;
      slit(lights, x, y + Math.floor(h / 3), Math.ceil((h * 2) / 3), c);
    }
  });

  // Masonry: string courses and pilasters so the mass reads as carved stone.
  for (let y = 60; y < base; y++)
    for (let x = 466; x < 680; x++) {
      if (far.get(x, y) !== body) continue;
      if (y === 118 || y === 141 || y === 170 || y === 199) far.put(x, y, dark);
      else if (y === 119 || y === 142 || y === 171 || y === 200) far.put(x, y, P.far2);
      else if (x === 503 || x === 511 || x === 617 || x === 625 || x === 559 || x === 571) far.put(x, y, bayer(x, y) < 0.5 ? dark : body);
    }
  // Moonlight catches the eastern faces of the buttress piers and towers.
  for (let y = 40; y < base; y++)
    for (let x = 470; x < 680; x++) {
      if (far.get(x, y) !== body) continue;
      if ((far.get(x + 1, y) & 255) === 0 && bayer(x, y) < 0.8) far.put(x, y, rim);
    }

  return { far, lights };
}

function redTree(img: Pixmap, rand: () => number, trunkX: number, groundY: number, canopy: { x0: number; x1: number; y0: number; y1: number }, lean: number): void {
  const bark = P.st1;
  const barkLit = P.st3;
  const forkY = canopy.y1 + 34;
  // Gnarled trunk: flared roots, a slight S-curve, bark grooves.
  for (let y = forkY; y <= groundY; y++) {
    const t = (groundY - y) / (groundY - forkY);
    const flare = y > groundY - 12 ? (y - (groundY - 12)) ** 1.6 * 0.5 : 0;
    const w = Math.round(5 + (1 - t) * 3 + flare);
    const cx = Math.round(trunkX + lean * t * 14 + Math.sin(t * 3.2) * 3);
    img.hline(cx - w, cx + w, y, bark);
    img.set(cx + w, y, barkLit);
    img.set(cx + w - 1, y, bayer(cx, y) < 0.5 ? barkLit : bark);
    if ((y + Math.floor(cx / 3)) % 7 < 3) img.set(cx - Math.floor(w / 3), y, P.st0);
    if ((y * 3) % 11 < 4) img.set(cx + Math.floor(w / 3), y, P.st0);
  }
  // Thick limbs that fork into twisting branches.
  const tipX = Math.round(trunkX + lean * 14);
  const limb = (sx: number, sy: number, ex: number, ey: number, thick: number) => {
    const steps = Math.max(Math.abs(ex - sx), Math.abs(ey - sy));
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const x = sx + (ex - sx) * u + Math.sin(u * 5 + sx) * 2;
      const y = sy + (ey - sy) * u;
      const w = Math.max(1, Math.round(thick * (1 - u * 0.75)));
      img.hline(Math.round(x - w / 2), Math.round(x + w / 2), Math.round(y), bark);
      img.set(Math.round(x + w / 2), Math.round(y), barkLit);
    }
  };
  for (let i = 0; i < 7; i++) {
    const tx = canopy.x0 + 10 + ((i + rand() * 0.6) / 7) * (canopy.x1 - canopy.x0 - 20);
    const ty = canopy.y0 + 8 + rand() * (canopy.y1 - canopy.y0) * 0.6;
    limb(tipX + Math.round((rand() - 0.5) * 4), forkY, Math.round(tx), Math.round(ty), 6);
  }
  // Foliage: clumps of noise-shaped red leaves, lit from the moon side.
  const leaf = valueNoise(Math.floor(trunkX * 13));
  const cx = (canopy.x0 + canopy.x1) / 2;
  const cy = (canopy.y0 + canopy.y1) / 2;
  const rx = (canopy.x1 - canopy.x0) / 2;
  const ry = (canopy.y1 - canopy.y0) / 2;
  for (let y = canopy.y0 - 10; y <= canopy.y1 + 6; y++)
    for (let x = canopy.x0 - 10; x <= canopy.x1 + 10; x++) {
      const d = Math.hypot((x - cx) / rx, (y - cy) / ry);
      const n = fbm(leaf, x / 7, y / 6, 4);
      const v = n * 1.25 - d * 0.75;
      if (v < 0.12) continue;
      // Sparse leaves at the edges, dense in the middle.
      if (v < 0.22 && bayer(x, y) > (v - 0.12) * 9) continue;
      const lightSide = (x - cx) / rx * 0.35 + (cy - y) / ry * 0.4;
      const s = v * 1.4 + lightSide + (rand() - 0.5) * 0.25;
      const c = s > 1.05 ? P.red5 : s > 0.82 ? P.red4 : s > 0.6 ? P.red3 : s > 0.38 ? P.red2 : P.red1;
      img.put(x, y, c);
    }
  // A few dark gaps where branches show through.
  for (let i = 0; i < 40; i++) {
    const x = Math.round(canopy.x0 + rand() * (canopy.x1 - canopy.x0));
    const y = Math.round(canopy.y0 + rand() * (canopy.y1 - canopy.y0));
    if (img.get(x, y) & 255) img.put(x, y, P.red0);
  }
}

function deadTree(img: Pixmap, rand: () => number, x: number, groundY: number, h: number, c: Color): void {
  const branch = (sx: number, sy: number, angle: number, len: number, depth: number) => {
    const ex = sx + Math.cos(angle) * len;
    const ey = sy - Math.sin(angle) * len;
    img.line(sx, sy, ex, ey, c);
    if (depth > 0) {
      branch(ex, ey, angle + 0.45 + rand() * 0.3, len * 0.68, depth - 1);
      branch(ex, ey, angle - 0.45 - rand() * 0.3, len * 0.68, depth - 1);
    }
  };
  img.rect(x - 1, groundY - h, 3, h, c);
  branch(x, groundY - h, Math.PI / 2, h * 0.45, 3);
}

function cross(img: Pixmap, x: number, groundY: number, h: number, c: Color, rim: Color): void {
  img.rect(x, groundY - h, 2, h, c);
  img.rect(x - 3, groundY - h + 3, 8, 2, c);
  img.set(x + 1, groundY - h, rim);
  img.set(x + 4, groundY - h + 3, rim);
}

function tomb(img: Pixmap, x: number, groundY: number, w: number, h: number, c: Color, rim: Color): void {
  for (let y = groundY - h; y < groundY; y++)
    for (let xx = x; xx < x + w; xx++) {
      const top = groundY - h + Math.round(w / 2);
      if (y < top && Math.hypot((xx - x - (w - 1) / 2) / (w / 2), (y - top) / (w / 2)) > 1) continue;
      img.put(xx, y, xx === x + w - 1 ? rim : c);
    }
}

export function paintMid(): Pixmap {
  const img = new Pixmap(SCENE_W, SCENE_H);
  const noise = valueNoise(53);
  const rand = rng(59);
  const groundAt = (x: number) => 226 + Math.round(ridge(noise, x, 3, 5) * 14 - 6);

  // Graveyard hill.
  for (let x = 0; x < SCENE_W; x++) {
    const g = groundAt(x);
    for (let y = g; y < SCENE_H; y++) img.put(x, y, y === g ? P.st3 : bayer(x, y) < 0.08 ? P.st3 : P.st1);
  }

  // Ruined arcade in front of the cathedral's west side.
  const arcBase = groundAt(420);
  img.rect(398, arcBase - 40, 66, 40, P.st2);
  for (let i = 0; i < 4; i++) {
    const ax = 404 + i * 15;
    for (let y = arcBase - 30; y < arcBase; y++)
      for (let x = ax; x < ax + 9; x++) {
        const cy = arcBase - 25;
        if (y < cy && Math.hypot((x - ax - 4) / 4.5, (y - cy) / 5) > 1) continue;
        img.put(x, y, P.st0);
      }
  }
  // Broken top edge.
  for (let x = 398; x < 464; x++) {
    const bite = Math.round(fbm(noise, x / 5, 3, 2) * 18);
    for (let y = arcBase - 40; y < arcBase - 40 + bite; y++) img.put(x, y, 0);
    img.set(x, arcBase - 40 + bite, P.st4);
  }
  img.rect(462, arcBase - 22, 6, 22, P.st2);

  // Bare trees and graves.
  deadTree(img, rand, 372, groundAt(372), 26, P.st2);
  deadTree(img, rand, 690, groundAt(690) - 4, 20, P.st2);
  deadTree(img, rand, 905, groundAt(905), 30, P.st2);
  deadTree(img, rand, 60, groundAt(60), 34, P.st2);
  for (const [x, kind] of [
    [252, 'c'], [279, 't'], [300, 'c'], [338, 't'], [356, 'c'], [476, 't'], [492, 'c'], [520, 't'],
    [600, 'c'], [626, 't'], [742, 't'], [760, 'c'], [846, 't'], [870, 'c'], [118, 't'], [150, 'c'],
  ] as const) {
    const g = groundAt(x);
    if (kind === 'c') cross(img, x, g + 1, 11 + Math.round(rand() * 5), P.st3, P.st5);
    else tomb(img, x, g + 1, 7, 8 + Math.round(rand() * 4), P.st3, P.st5);
  }
  // A crooked iron fence.
  for (let x = 236; x < 380; x += 4) {
    const g = groundAt(x);
    const h = 9 + ((x * 3) % 3);
    img.vline(x, g - h, g, P.st2);
    img.set(x, g - h - 1, P.st4);
  }
  for (let x = 236; x < 380; x++) img.set(x, groundAt(x) - 6, P.st2);

  // Framing trees with blood-red canopies.
  redTree(img, rand, 186, groundAt(186) + 2, { x0: 150, x1: 372, y0: 0, y1: 72 }, 0.5);
  redTree(img, rand, 802, groundAt(802) + 2, { x0: 700, x1: 930, y0: 0, y1: 64 }, -0.6);

  return img;
}

export function paintGround(): Pixmap {
  const img = new Pixmap(SCENE_W, SCENE_H);
  const noise = valueNoise(71);
  const rand = rng(73);
  const tops: number[] = [];

  const groundAt = (x: number) => 243 + Math.round(ridge(noise, x, 5, 9) * 12 - 5);
  // Craggy outcrop: a stack of irregular boulders, flat where the wanderer stands.
  const crag = (x: number) => {
    if (x < LEDGE.x0 || x > LEDGE.x1) return SCENE_H;
    const u = (x - LEDGE.x0) / (LEDGE.x1 - LEDGE.x0);
    const hill = Math.sin(Math.min(1, u * 1.15) * Math.PI) ** 0.55;
    const jag = (fbm(noise, x / 6, 80, 3) - 0.5) * 16 + (fbm(noise, x / 2, 90, 2) - 0.5) * 4;
    let top = Math.round(246 - hill * (246 - LEDGE.top) + jag * hill);
    if (x > LEDGE.heroX - 9 && x < LEDGE.heroX + 12) top = LEDGE.top;
    return top;
  };
  for (let x = 0; x < SCENE_W; x++) {
    const g = groundAt(x);
    const c0 = crag(x);
    tops.push(Math.min(g, c0));
    for (let y = Math.min(g, c0); y < SCENE_H; y++) {
      if (y >= c0 && y < g + 4) {
        // Rock face: blocky facets from coarse noise, lit from the upper left (moon).
        const facet = fbm(noise, Math.floor(x / 5) * 0.9, Math.floor(y / 4) * 0.9 + 300, 2);
        const crack = fbm(noise, x / 2.5, y / 3 + 500, 2);
        let c: Color = facet > 0.6 ? P.st3 : facet > 0.45 ? P.st2 : P.st1;
        if (crack > 0.66) c = P.st0;
        if (y === c0) c = P.st5;
        else if (y === c0 + 1 && bayer(x, y) < 0.6) c = P.st4;
        img.put(x, y, c);
      } else img.put(x, y, y < g + 3 ? P.st1 : P.abyss);
    }
  }
  // Moonlight rims the left-facing slopes; the right face falls into shadow.
  for (let x = LEDGE.x0; x <= LEDGE.x1; x++) {
    const c0 = crag(x);
    if (crag(x - 1) > c0 + 1) for (let y = c0; y < Math.min(crag(x - 1), c0 + 6); y++) img.put(x, y, P.st5);
  }

  // Blood-red grass: dense field of blades along every top edge.
  for (let x = 0; x < SCENE_W; x++) {
    const g = tops[x];
    const onLedge = x >= LEDGE.x0 + 6 && x <= LEDGE.x1 - 6;
    const density = onLedge ? 0.35 : 0.9;
    if (rand() > density) continue;
    const h = Math.round((onLedge ? 2 : 3) + rand() * (onLedge ? 4 : 9));
    const lean = rand() < 0.5 ? -1 : 1;
    for (let k = 0; k < h; k++) {
      const yy = g - k;
      const xx = x + (k > h * 0.6 ? lean : 0);
      const t = k / h;
      const c = t > 0.85 ? (rand() > 0.6 ? P.red5 : P.red4) : t > 0.5 ? P.red3 : t > 0.2 ? P.red2 : P.red1;
      img.put(xx, yy, c);
    }
  }
  // Pebbles and skull-sized rocks in the foreground.
  for (let i = 0; i < 40; i++) {
    const x = Math.floor(rand() * SCENE_W);
    if (x >= LEDGE.x0 && x <= LEDGE.x1) continue;
    const y = tops[x] + 3 + Math.floor(rand() * 10);
    const w = 2 + Math.floor(rand() * 4);
    img.rect(x, y, w, 2, P.st2);
    img.hline(x, x + w - 1, y, P.st4);
  }
  return img;
}

export function paintFog(): Pixmap {
  const w = SCENE_W;
  const h = 90;
  const img = new Pixmap(w, h);
  const noise = valueNoise(97);
  // Horizontal wisps; cross-faded at the seam so the strip tiles forever.
  const wisp = (x: number, y: number) => fbm(noise, x / 64, y / 7, 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const t = x / w;
      const n = wisp(x, y) * (1 - t) + wisp(x - w, y) * t;
      const vertical = Math.sin((y / h) * Math.PI) ** 0.8;
      const d = n * vertical * 1.45 - 0.5;
      if (d <= 0) continue;
      if (bayer(x, y) < d * 2.4) img.put(x, y, d > 0.16 ? 0x8a8eaa40 : 0x6e728f2c);
    }
  return img;
}
