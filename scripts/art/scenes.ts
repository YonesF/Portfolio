/**
 * Procedural painters for the moonlit kingdom. Each function returns one
 * parallax layer (960x270 art pixels). The composition keeps the important
 * pieces (cathedral, moon, road, ledge) inside x 470..720 so they stay
 * visible from phones to ultrawide monitors.
 */
import { Pixmap, bayer, rng, valueNoise, fbm, withAlpha, type Color } from '../lib/pixmap.ts';
import { P } from './palette.ts';

export const SCENE_W = 960;
export const SCENE_H = 270;

export const MOON = { x: 652, y: 66, r: 29 };
export const LEDGE = { x0: 648, x1: 772, top: 212, heroX: 684 };
/** Where the road meets the cathedral door, and where it leaves the frame. */
const DOOR = { x: 565, y: 223 };

const SKY_RAMP: Color[] = [P.sky0, P.sky1, P.sky2, P.sky3, P.sky4, P.sky5, P.sky6, P.sky7];
const CLOUD_RAMP: Color[] = [P.cloud0, P.cloud1, P.cloud2, P.cloud3, P.cloud4, P.cloud5];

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

// ── Sky ───────────────────────────────────────────────────────────────────

export function paintSky(): Pixmap {
  const img = new Pixmap(SCENE_W, SCENE_H);
  const rand = rng(11);

  // Gradient: deep abyss at the zenith, cold slate haze at the horizon.
  for (let y = 0; y < SCENE_H; y++)
    for (let x = 0; x < SCENE_W; x++) {
      const t = Math.pow(Math.min(1, y / 232), 1.35);
      const lift = Math.max(0, 1 - Math.hypot(x - MOON.x, (y - MOON.y) * 1.6) / 420) * 0.22;
      img.put(x, y, ramp(SKY_RAMP, t + lift, x, y));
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
  for (let i = 0; i < 560; i++) {
    const x = Math.floor(rand() * SCENE_W);
    const y = Math.floor(Math.pow(rand(), 1.7) * 190);
    if (Math.hypot(x - MOON.x, y - MOON.y) < 92) continue;
    const b = rand();
    img.put(x, y, b > 0.93 ? P.par3 : b > 0.7 ? P.cloud4 : P.cloud3);
    if (b > 0.978) {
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

  // Clouds: a domain-warped density field, lit from the moon's direction.
  const base = valueNoise(7);
  const warp = valueNoise(13);
  const dens = new Float32Array(SCENE_W * SCENE_H).fill(-1);
  for (let y = 24; y < 218; y++)
    for (let x = 0; x < SCENE_W; x++) {
      const wx = x + (fbm(warp, x / 90, y / 40, 2) - 0.5) * 46;
      const wy = y + (fbm(warp, x / 90 + 7, y / 40 + 3, 2) - 0.5) * 18;
      const band = Math.exp(-(((y - 124) / 60) ** 2)) + 0.45 * Math.exp(-(((y - 58) / 16) ** 2));
      dens[y * SCENE_W + x] = fbm(base, wx / 118, wy / 30, 5) * (0.5 + band * 0.62) - 0.47;
    }
  const at = (x: number, y: number) => (x < 0 || x >= SCENE_W || y < 0 || y >= SCENE_H ? -1 : dens[y * SCENE_W + x]);
  for (let y = 24; y < 218; y++)
    for (let x = 0; x < SCENE_W; x++) {
      const d = at(x, y);
      if (d <= 0) continue;
      const dm = Math.hypot(x - MOON.x, y - MOON.y);
      if (dm < MOON.r + 3) continue;
      // Edge facing the moon: density falls away in the moon's direction.
      const ang = Math.atan2(MOON.y - y, MOON.x - x);
      const toward = at(Math.round(x + Math.cos(ang) * 3), Math.round(y + Math.sin(ang) * 3));
      const lit = d - toward;
      const near = Math.max(0, 1 - dm / 300);
      let shade = 0.32 + Math.min(0.32, d * 1.6) + Math.max(-0.25, Math.min(0.55, lit * 7)) * (0.55 + near) + near * 0.25;
      if (at(x, y + 2) <= 0) shade -= 0.22; // darker underside
      img.put(x, y, ramp(CLOUD_RAMP, shade, x, y));
    }
  return img;
}

// ── Far layer: ridges, distant keeps, the cathedral ───────────────────────

function spire(img: Pixmap, cx: number, baseY: number, halfW: number, tipY: number, body: Color, rim: Color, hi?: Color): void {
  const h = baseY - tipY;
  for (let y = tipY; y <= baseY; y++) {
    const t = (y - tipY) / h;
    const w = Math.max(0, Math.round(halfW * t));
    img.hline(cx - w, cx + w, y, body);
    if (w > 0) img.set(cx + w, y, hi && y < tipY + h * 0.45 && bayer(cx, y) < 0.5 ? hi : rim);
  }
  img.set(cx, tipY - 1, body);
  img.set(cx, tipY - 2, rim);
}

function tower(img: Pixmap, x: number, y: number, w: number, h: number, body: Color, rim: Color): void {
  img.rect(x, y, w, h, body);
  img.vline(x + w - 1, y, y + h - 1, rim);
}

/** A pointed-arch window: dark glass in a stone frame, optionally lit. */
function lancet(far: Pixmap, lights: Pixmap, x: number, y: number, w: number, h: number, lit: number, frame: Color): void {
  const cx = x + (w - 1) / 2;
  const r = w / 2;
  for (let yy = y; yy < y + h; yy++)
    for (let xx = x; xx < x + w; xx++) {
      const top = y + r;
      if (yy < top && Math.hypot((xx - cx) / r, (yy - top) / r) > 1.02) continue;
      far.put(xx, yy, P.far0);
      if (lit > 0) {
        const core = Math.abs(xx - cx) < 0.6 && yy > top;
        const c = lit > 0.85 ? (core ? P.fire5 : P.fire4) : lit > 0.6 ? (core ? P.fire4 : P.fire3) : core ? P.fire3 : P.fire2;
        lights.put(xx, yy, c);
      }
    }
  // Stone mullion splitting wider windows.
  if (w >= 4)
    for (let yy = y + Math.round(r); yy < y + h; yy++) {
      far.put(Math.round(cx), yy, P.far2);
      lights.put(Math.round(cx), yy, 0);
    }
  far.hline(x - 1, x + w, y + h, frame);
}

function softGlow(img: Pixmap, cx: number, cy: number, r: number, c: Color, strength: number): void {
  for (let y = Math.floor(cy - r); y <= cy + r; y++)
    for (let x = Math.floor(cx - r); x <= cx + r; x++) {
      const d = Math.hypot(x - cx, y - cy) / r;
      if (d >= 1 || (img.get(x, y) & 255) === 255) continue;
      const k = (1 - d) ** 2 * strength;
      if (bayer(x, y) < k) img.set(x, y, withAlpha(c, 70));
    }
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

  // A small ruined keep on a distant hill to the left.
  tower(far, 318, 168, 10, 50, P.far2, P.far3);
  tower(far, 330, 180, 16, 40, P.far2, P.far3);
  spire(far, 323, 168, 6, 150, P.far2, P.far3);
  for (let x = 330; x < 346; x += 3) far.rect(x, 177, 2, 3, P.far2);
  tower(far, 352, 188, 7, 30, P.far2, P.far3);
  lights.put(336, 192, P.fire2);
  lights.put(336, 193, P.fire2);

  // Distant towers on the right horizon.
  tower(far, 808, 176, 9, 40, P.far2, P.far3);
  spire(far, 812, 176, 6, 156, P.far2, P.far3);
  tower(far, 822, 188, 12, 30, P.far2, P.far3);
  for (let x = 822; x < 834; x += 3) far.rect(x, 185, 2, 3, P.far2);
  lights.put(826, 196, P.fire2);

  // ── The cathedral ──────────────────────────────────────────────────
  const body = P.far1;
  const back = P.far2; // farther masses read lighter through the haze
  const rim = P.far3;
  const hi = P.far4;
  const base = 222;

  // Crossing tower and great spire sit behind the west front.
  tower(far, 552, 96, 26, 70, back, rim);
  spire(far, 565, 96, 13, 18, back, rim, hi);
  spire(far, 553, 96, 2, 80, back, rim);
  spire(far, 577, 96, 2, 80, back, rim);
  for (let y = 32; y < 94; y += 6) {
    const w = Math.round(13 * ((y - 18) / 78));
    far.set(565 - w - 1, y, back);
    far.set(565 + w + 1, y, rim);
  }
  for (const wx of [557, 563, 569]) lancet(far, lights, wx, 104, 3, 12, wx === 563 ? 0.7 : 0, back);

  // Aisles, nave and flying buttresses.
  far.rect(470, 178, 190, base - 178, back);
  far.rect(488, 152, 154, base - 152, body);
  for (let i = 0; i < 4; i++) {
    const lx = 474 - i * 6;
    far.rect(lx, 170 + i * 4, 4, base - 170 - i * 4, body);
    far.line(lx + 2, 170 + i * 4, 490, 156 + i * 3, body);
    far.line(lx + 2, 171 + i * 4, 490, 157 + i * 3, body);
    spire(far, lx + 1, 170 + i * 4, 2, 160 + i * 4, body, rim);
    const rx = 654 + i * 6;
    far.rect(rx, 170 + i * 4, 4, base - 170 - i * 4, body);
    far.vline(rx + 3, 170 + i * 4, base, rim);
    far.line(rx, 170 + i * 4, 641, 156 + i * 3, body);
    far.line(rx, 171 + i * 4, 641, 157 + i * 3, rim);
    spire(far, rx + 1, 170 + i * 4, 2, 160 + i * 4, body, rim);
  }

  // West front: two towers framing a gabled centre.
  for (const tx of [494, 610]) {
    tower(far, tx, 90, 26, base - 90, body, rim);
    spire(far, tx + 13, 90, 13, 42, body, rim, hi);
    // Corner pinnacles and crockets.
    spire(far, tx, 90, 2, 74, body, rim);
    spire(far, tx + 25, 90, 2, 74, body, rim, hi);
    for (let y = 50; y < 88; y += 6) {
      const w = Math.round(13 * ((y - 42) / 48));
      far.set(tx + 13 - w - 1, y, body);
      far.set(tx + 13 + w + 1, y, rim);
    }
    // Buttresses in relief: a lit edge and a shadow line.
    for (const bx of [tx + 3, tx + 21]) {
      far.vline(bx, 96, base, P.far0);
      far.vline(bx + 1, 96, base, back);
    }
    // Belfry openings and tall lancets.
    lancet(far, lights, tx + 8, 98, 4, 13, 0, rim);
    lancet(far, lights, tx + 14, 98, 4, 13, tx === 610 ? 0.9 : 0, rim);
    lancet(far, lights, tx + 9, 124, 8, 20, tx === 494 ? 0.65 : 0.4, rim);
    lancet(far, lights, tx + 10, 156, 6, 16, tx === 610 ? 0.7 : 0, rim);
    // Gargoyles leaning out of the corners.
    far.rect(tx - 3, 118, 3, 2, body);
    far.set(tx - 4, 119, body);
    far.rect(tx + 26, 118, 3, 2, body);
    far.set(tx + 29, 119, rim);
  }
  // Gable between the towers.
  for (let y = 116; y < 152; y++) {
    const half = Math.round(((y - 116) / 36) * 45);
    far.hline(565 - half, 565 + half, y, body);
    far.set(565 + half, y, rim);
  }
  far.rect(520, 152, 90, base - 152, body);
  spire(far, 565, 116, 2, 104, body, rim, hi);

  // Rose window: radial tracery with a cold inner glow.
  const roseY = 137;
  for (let y = -10; y <= 10; y++)
    for (let x = -10; x <= 10; x++) {
      const d = Math.hypot(x, y);
      if (d > 10.4) continue;
      const a = Math.atan2(y, x);
      const spoke = Math.abs(((a * 6) / Math.PI) % 1) < 0.18 || Math.abs(((a * 6) / Math.PI) % 1) > 0.82;
      if (d > 9.2) far.put(565 + x, roseY + y, rim);
      else if (d < 2.2 || spoke || Math.abs(d - 5.5) < 0.6) far.put(565 + x, roseY + y, back);
      else {
        far.put(565 + x, roseY + y, P.far0);
        lights.put(565 + x, roseY + y, d < 5 ? (bayer(x, y) < 0.5 ? P.mys4 : P.mys3) : bayer(x, y) < 0.35 ? P.fire2 : P.mys2);
      }
    }
  softGlow(lights, 565, roseY, 16, P.mys4, 0.5);

  // A gallery of niches above the portals.
  for (let x = 523; x < 608; x += 5) {
    far.rect(x, 160, 3, 6, P.far0);
    far.set(x + 1, 159, P.far0);
    far.set(x + 2, 166, rim);
  }
  far.hline(520, 609, 168, rim);
  far.hline(520, 609, 169, P.far0);

  // Portals: three nested arches; the great door is open and lit.
  const portal = (cx: number, w: number, top: number, open: boolean) => {
    for (let ring = 0; ring < 3; ring++) {
      const ww = w - ring * 4;
      const r = ww / 2;
      const archTop = top + ring * 3 + r;
      for (let y = top + ring * 3; y < base; y++)
        for (let x = Math.round(cx - r); x <= Math.round(cx + r); x++) {
          if (y < archTop && Math.hypot((x - cx) / r, (y - archTop) / r) > 1) continue;
          far.put(x, y, ring === 2 ? P.far0 : ring === 1 ? P.far0 : back);
          if (ring === 0 && (x === Math.round(cx + r) || (y < archTop && Math.hypot((x + 1 - cx) / r, (y - archTop) / r) > 1))) far.put(x, y, rim);
        }
      if (ring === 2 && open) {
        const ir = r - 1;
        const iTop = top + ring * 3 + 1;
        const archY = iTop + ir;
        for (let y = iTop; y < base; y++)
          for (let x = Math.round(cx - ir); x <= Math.round(cx + ir); x++) {
            if (y < archY && Math.hypot((x - cx) / ir, (y - archY) / ir) > 0.98) continue;
            const t = (y - iTop) / (base - iTop);
            const v = t * 1.1 + (bayer(x, y) - 0.5) * 0.28;
            lights.put(x, y, v > 0.82 ? P.fire5 : v > 0.55 ? P.fire4 : v > 0.3 ? P.fire3 : P.fire2);
          }
        // The open door leaf, in shadow against the light.
        for (let y = Math.round(archY) + 1; y < base; y++) {
          lights.put(Math.round(cx - ir), y, 0);
          lights.put(Math.round(cx - ir) + 1, y, 0);
          far.put(Math.round(cx - ir), y, P.far0);
          far.put(Math.round(cx - ir) + 1, y, P.wood1);
        }
      }
    }
  };
  portal(565, 24, 176, true);
  portal(534, 14, 190, false);
  portal(596, 14, 190, false);

  // Lower lancets along the aisles; a few burn late.
  for (const x of [474, 482, 641, 649]) lancet(far, lights, x, 186, 4, 12, rand() > 0.5 ? 0.55 : 0, rim);

  // Moonlight catches every right-facing edge; brighter higher up.
  for (let y = 18; y < base; y++)
    for (let x = 460; x < 690; x++) {
      const c = far.get(x, y);
      if (c !== body && c !== back) continue;
      if ((far.get(x + 1, y) & 255) === 0) far.put(x, y, y < 120 && bayer(x, y) < 0.5 ? hi : rim);
    }
  // Haze pools at the base, softening the cathedral into the field.
  for (let y = 196; y < base; y++)
    for (let x = 460; x < 690; x++) {
      const c = far.get(x, y);
      if (!(c & 255) || lights.get(x, y) & 255) continue;
      const t = (y - 196) / (base - 196);
      if (bayer(x, y) < t * 0.55) far.put(x, y, c === P.far0 ? P.far1 : P.far3);
    }

  // Warm halos around the lit windows and the open door.
  softGlow(lights, 565, 212, 22, P.fire3, 0.55);
  softGlow(lights, 623, 105, 9, P.fire3, 0.45);
  softGlow(lights, 507, 134, 10, P.fire3, 0.4);
  return { far, lights };
}

// ── Mid layer: graveyard, ruins, red trees, the road ──────────────────────

function redTree(img: Pixmap, rand: () => number, trunkX: number, groundY: number, canopy: { x0: number; x1: number; y0: number; y1: number }, lean: number): void {
  const bark = P.st1;
  const barkLit = P.st3;
  const forkY = canopy.y1 + 30;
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
  }
  // Limbs reaching into the canopy.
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
    const tx = canopy.x0 + 12 + ((i + rand() * 0.6) / 7) * (canopy.x1 - canopy.x0 - 24);
    const ty = canopy.y0 + 10 + rand() * (canopy.y1 - canopy.y0) * 0.55;
    limb(tipX + Math.round((rand() - 0.5) * 4), forkY, Math.round(tx), Math.round(ty), 6);
  }
  // Foliage as clustered leaf masses: back clusters dark, front clusters lit
  // from the upper right, with a lacy edge instead of speckle.
  const edge = valueNoise(Math.floor(trunkX * 13));
  const clusters: Array<{ x: number; y: number; r: number; depth: number }> = [];
  const cx = (canopy.x0 + canopy.x1) / 2;
  const cy = (canopy.y0 + canopy.y1) / 2;
  const rx = (canopy.x1 - canopy.x0) / 2;
  const ry = (canopy.y1 - canopy.y0) / 2;
  for (let i = 0; i < 72; i++) {
    const a = rand() * Math.PI * 2;
    const d = Math.sqrt(rand());
    clusters.push({ x: cx + Math.cos(a) * rx * d, y: cy + Math.sin(a) * ry * d * 0.9, r: 5 + rand() * 8, depth: rand() });
  }
  clusters.sort((a, b) => a.depth - b.depth);
  for (const cl of clusters) {
    const tones = cl.depth < 0.4 ? [P.red0, P.red1, P.red2, P.red2] : cl.depth < 0.75 ? [P.red1, P.red2, P.red3, P.red4] : [P.red2, P.red3, P.red4, P.red5];
    for (let y = Math.floor(cl.y - cl.r - 2); y <= cl.y + cl.r + 2; y++)
      for (let x = Math.floor(cl.x - cl.r - 2); x <= cl.x + cl.r + 2; x++) {
        const dx = (x - cl.x) / cl.r;
        const dy = (y - cl.y) / cl.r;
        const d = Math.hypot(dx, dy) + (fbm(edge, x / 2.6, y / 2.6, 3) - 0.5) * 0.9;
        if (d > 1) continue;
        // Light from the moon (upper right): normal estimate from the cluster centre.
        const light = (dx * 0.55 - dy * 0.75) * 0.5 + 0.5 - d * 0.25;
        const s = light + (bayer(x, y) - 0.5) * 0.18;
        img.put(x, y, s > 0.72 ? tones[3] : s > 0.5 ? tones[2] : s > 0.3 ? tones[1] : tones[0]);
      }
  }
  // Sky holes through the canopy, so it reads as leaves and not a blob.
  for (let i = 0; i < 26; i++) {
    const x = Math.round(canopy.x0 + rand() * (canopy.x1 - canopy.x0));
    const y = Math.round(canopy.y0 + 6 + rand() * (canopy.y1 - canopy.y0 - 6));
    const s = 1 + Math.round(rand());
    for (let yy = 0; yy < s; yy++) for (let xx = 0; xx < s + 1; xx++) img.put(x + xx, y + yy, 0);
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

/** The road from the viewer to the cathedral door: centre and half-width at a given y. */
export function roadAt(y: number): { cx: number; half: number } | null {
  if (y < DOOR.y || y >= SCENE_H) return null;
  const t = (y - DOOR.y) / (SCENE_H - DOOR.y);
  return { cx: DOOR.x + 46 * t ** 1.5 + Math.sin(t * 3) * 6, half: 1.5 + 34 * t ** 1.7 };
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

  // The road: packed earth with ruts, narrowing to the lit door.
  for (let y = DOOR.y; y < SCENE_H; y++) {
    const r = roadAt(y)!;
    for (let x = Math.floor(r.cx - r.half); x <= Math.ceil(r.cx + r.half); x++) {
      const u = (x - r.cx) / Math.max(1, r.half); // -1..1 across the road
      const t = (y - DOOR.y) / (SCENE_H - DOOR.y);
      let c: Color = Math.abs(u) > 0.86 ? P.st2 : Math.abs(u) > 0.6 ? P.st3 : bayer(x, y) < 0.35 ? P.st5 : P.st4;
      if (Math.abs(Math.abs(u) - 0.38) < 0.08 && t > 0.25) c = P.st3; // cart ruts
      if (bayer(x + 1, y) < 0.05 && Math.abs(u) < 0.7) c = P.st6;
      // Warm spill from the open door, fading down the road.
      if (t < 0.4 && bayer(x, y) < (0.4 - t) * 1.6) c = t < 0.14 ? P.fire3 : t < 0.26 ? P.fire2 : P.fire1;
      img.put(x, y, c);
    }
  }
  // Lanterns along the road's left verge.
  for (const t of [0.22]) {
    const y = Math.round(DOOR.y + t * (SCENE_H - DOOR.y));
    const r = roadAt(y)!;
    const x = Math.round(r.cx - r.half - 3 - t * 5);
    const h = Math.round(6 + t * 18);
    img.vline(x, y - h, y, P.st0);
    if (t > 0.4) img.vline(x - 1, y - h, y, P.st1);
    img.rect(x, y - h - 1, 3, 1, P.st0);
    img.put(x + 1, y - h, P.fire5);
    img.put(x + 2, y - h, P.fire4);
    if (t > 0.4) {
      img.put(x + 1, y - h + 1, P.fire4);
      img.put(x + 2, y - h + 1, P.fire3);
    }
    softGlow(img, x + 1.5, y - h, 5 + t * 9, P.fire3, 0.85);
  }

  // Ruined arcade west of the cathedral: three standing arches.
  const arcBase = groundAt(420);
  for (let i = 0; i < 4; i++) {
    const px = 400 + i * 16;
    const top = arcBase - 34 + (i === 3 ? 12 : i * 2);
    img.rect(px, top, 5, arcBase - top, P.st2);
    img.vline(px + 4, top, arcBase, P.st4);
    img.rect(px - 1, top, 7, 2, P.st3);
    if (i < 3 && i !== 1) {
      for (let x = px + 5; x < px + 16; x++) {
        const ax = (x - (px + 10.5)) / 5.5;
        const ay = Math.round(top + 4 - Math.sqrt(Math.max(0, 1 - ax * ax)) * 6);
        img.rect(x, ay, 1, 3, P.st2);
        img.set(x, ay, P.st4);
      }
    }
  }
  for (let i = 0; i < 14; i++) img.rect(398 + Math.floor(rand() * 70), arcBase - 2, 2 + Math.floor(rand() * 3), 2, rand() > 0.5 ? P.st2 : P.st3);

  // Bare trees and graves.
  deadTree(img, rand, 372, groundAt(372), 26, P.st2);
  deadTree(img, rand, 905, groundAt(905), 30, P.st2);
  deadTree(img, rand, 60, groundAt(60), 34, P.st2);
  for (const [x, kind] of [
    [252, 'c'], [279, 't'], [300, 'c'], [338, 't'], [356, 'c'], [476, 't'], [492, 'c'], [520, 't'],
    [628, 'c'], [742, 't'], [760, 'c'], [846, 't'], [870, 'c'], [118, 't'], [150, 'c'],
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
  redTree(img, rand, 186, groundAt(186) + 2, { x0: 140, x1: 360, y0: -6, y1: 74 }, 0.5);
  redTree(img, rand, 802, groundAt(802) + 2, { x0: 712, x1: 930, y0: -8, y1: 62 }, -0.6);
  return img;
}

// ── Ground layer: foreground field, the ledge, framing silhouettes ────────

export function paintGround(): Pixmap {
  const img = new Pixmap(SCENE_W, SCENE_H);
  const noise = valueNoise(71);
  const rand = rng(73);
  const tops: number[] = [];

  const groundAt = (x: number) => 243 + Math.round(ridge(noise, x, 5, 9) * 12 - 5);
  // Craggy outcrop: big stone planes, flat where the wanderer stands.
  const crag = (x: number) => {
    if (x < LEDGE.x0 || x > LEDGE.x1) return SCENE_H;
    const u = (x - LEDGE.x0) / (LEDGE.x1 - LEDGE.x0);
    const hill = Math.sin(Math.min(1, u * 1.15) * Math.PI) ** 0.55;
    const steps = Math.round((fbm(noise, x / 14, 80, 2) - 0.5) * 12) + Math.round((fbm(noise, x / 4, 90, 1) - 0.5) * 3);
    let top = Math.round(246 - hill * (246 - LEDGE.top) + steps * hill);
    if (x > LEDGE.heroX - 9 && x < LEDGE.heroX + 14) top = LEDGE.top;
    return top;
  };
  const onRoad = (x: number, y: number) => {
    const r = roadAt(y);
    return Boolean(r && Math.abs(x - r.cx) <= r.half);
  };

  for (let x = 0; x < SCENE_W; x++) {
    const g = groundAt(x);
    const c0 = crag(x);
    tops.push(Math.min(g, c0));
    for (let y = Math.min(g, c0); y < SCENE_H; y++) {
      if (y >= c0 && y < g + 4) {
        // Rock: a lit top plane, faces split by a few deep cracks.
        const plane = Math.floor((x + (y - c0) * 0.6) / 13);
        const shade = fbm(noise, plane * 3.1, 7, 1);
        let c: Color = shade > 0.55 ? P.st3 : shade > 0.38 ? P.st2 : P.st1;
        if ((x + Math.round((y - c0) * 0.6)) % 13 === 0) c = P.st0;
        if (y - c0 < 2) c = y === c0 ? P.st6 : P.st5;
        else if (y - c0 < 4) c = bayer(x, y) < 0.5 ? P.st4 : c;
        img.put(x, y, c);
      } else if (!onRoad(x, y)) img.put(x, y, y < g + 3 ? P.st1 : P.abyss);
    }
  }
  // Moonlight from the left rims the slopes that face it.
  for (let x = LEDGE.x0; x <= LEDGE.x1; x++) {
    const c0 = crag(x);
    if (crag(x - 1) > c0 + 1) for (let y = c0; y < Math.min(crag(x - 1), c0 + 7); y++) img.put(x, y, P.st5);
  }
  // A small cairn beside the wanderer.
  for (const [x, y, w] of [[700, LEDGE.top - 3, 6], [701, LEDGE.top - 5, 4], [702, LEDGE.top - 7, 2]] as const) {
    img.rect(x, y, w, 2, P.st4);
    img.hline(x, x + w - 1, y, P.st6);
    img.set(x + w - 1, y + 1, P.st2);
  }

  // Blood-red grass: taller near the viewer, moonlit tips, parted by the road.
  for (let x = 0; x < SCENE_W; x++) {
    const g = tops[x];
    const onLedge = x >= LEDGE.x0 + 6 && x <= LEDGE.x1 - 6;
    if (onRoad(x, g + 1)) continue;
    const clump = fbm(noise, x / 9, 300, 2);
    const density = onLedge ? 0.35 : 0.55 + clump * 0.45;
    if (rand() > density) continue;
    const tall = onLedge ? 2 + rand() * 4 : 3 + rand() * 7 + clump * 6;
    const h = Math.round(tall);
    const lean = rand() < 0.5 ? -1 : 1;
    for (let k = 0; k < h; k++) {
      const t = k / h;
      const xx = x + (k > h * 0.6 ? lean : 0);
      const tip = t > 0.85;
      const c = tip ? (rand() > 0.55 ? P.red5 : P.red4) : t > 0.5 ? P.red3 : t > 0.2 ? P.red2 : P.red1;
      img.put(xx, g - k, c);
    }
  }
  // Pebbles in the foreground, off the road.
  for (let i = 0; i < 40; i++) {
    const x = Math.floor(rand() * SCENE_W);
    if (x >= LEDGE.x0 && x <= LEDGE.x1) continue;
    const y = tops[x] + 3 + Math.floor(rand() * 10);
    if (onRoad(x, y)) continue;
    const w = 2 + Math.floor(rand() * 4);
    img.rect(x, y, w, 2, P.st2);
    img.hline(x, x + w - 1, y, P.st4);
  }

  // Dark grass and thorn stalks right in front of the viewer, framing the edges.
  const stalks = (x0: number, x1: number) => {
    for (let x = x0; x < x1; x++) {
      if (rand() > 0.42) continue;
      const h = Math.round(10 + rand() * 30 * (1 - Math.abs((x - (x0 + x1) / 2) / ((x1 - x0) / 2)) * 0.4));
      const bend = (rand() - 0.5) * 8;
      for (let k = 0; k < h; k++) {
        const t = k / h;
        const xx = Math.round(x + bend * t * t);
        img.put(xx, SCENE_H - 1 - k, t > 0.9 && rand() > 0.6 ? P.red1 : P.abyss);
      }
    }
  };
  stalks(0, 250);
  stalks(790, 960);

  // The two near lanterns, casting warm pools onto the dark field and road.
  for (const t of [0.5, 0.84]) {
    const y = Math.round(DOOR.y + t * (SCENE_H - DOOR.y));
    const r = roadAt(y)!;
    const x = Math.round(r.cx - r.half - 4 - t * 5);
    const h = Math.round(9 + t * 20);
    const reach = 7 + t * 14;
    for (let yy = Math.floor(y - h - reach); yy <= y + reach * 0.5; yy++)
      for (let xx = Math.floor(x - reach); xx <= x + reach; xx++) {
        const d = Math.hypot(xx - x, (yy - (y - h)) * 0.9) / reach;
        if (d >= 1) continue;
        const k = (1 - d) ** 1.8;
        const cur = img.get(xx, yy);
        if (!(cur & 255)) {
          if (bayer(xx, yy) < k * 0.8) img.set(xx, yy, withAlpha(P.fire3, 70));
        } else if (bayer(xx, yy) < k * 0.9) img.put(xx, yy, k > 0.5 ? P.fire1 : P.fire0);
      }
    img.vline(x, y - h, y, P.st0);
    img.vline(x + 1, y - h + 2, y, P.st1);
    img.rect(x - 1, y - h - 1, 4, 1, P.st0);
    img.rect(x - 1, y - h + 3, 4, 1, P.st0);
    img.rect(x, y - h, 2, 3, P.fire4);
    img.put(x, y - h + 1, P.fire5);
    img.put(x + 1, y - h, P.fire5);
  }
  return img;
}

export function paintFog(): Pixmap {
  const w = SCENE_W;
  const h = 70;
  const img = new Pixmap(w, h);
  const noise = valueNoise(97);
  // Low horizontal wisps; cross-faded at the seam so the strip tiles forever.
  const wisp = (x: number, y: number) => fbm(noise, x / 72, y / 6, 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const t = x / w;
      const n = wisp(x, y) * (1 - t) + wisp(x - w, y) * t;
      const vertical = Math.sin((y / h) * Math.PI) ** 1.2;
      const d = n * vertical * 1.45 - 0.56;
      if (d <= 0) continue;
      if (bayer(x, y) < d * 2.2) img.put(x, y, d > 0.14 ? 0x8a8eaa30 : 0x6e728f22);
    }
  return img;
}
