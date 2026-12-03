/**
 * Original Light-Fantasy Parallax Landscapes for Realm II — Aurelheim.
 * Crafted to evoke sunlit 16-bit alpine valley kingdoms:
 *   - aurelheim-sky.png     Bright blue sunlit sky, golden sun, rays & horizon glow
 *   - aurelheim-far.png     Faceted snow-capped alpine peaks, cliff waterfalls & Grand Royal Palace
 *   - aurelheim-mid.png     Smooth rolling emerald meadows, terraced golden wheat, windmills, aqueduct & woodland
 *   - aurelheim-palace.png  Monumental ornate Ivory & Gold Royal Palace crowning cliffside terraces (Areas IV & V)
 */
import { Pixmap, bayer, rng, valueNoise, fbm, withAlpha, type Color } from '../lib/pixmap.ts';
import { A } from './aurelheim-palette.ts';

export const AU_W = 960;
export const AU_H = 270;

const SKY_RAMP: Color[] = [A.sky0, A.sky1, A.sky2, A.sky3, A.sky4, A.sky5, A.sky6, A.sun3];

function ramp(colors: Color[], t: number, x: number, y: number): Color {
  const f = Math.max(0, Math.min(0.9999, t)) * (colors.length - 1);
  const i = Math.floor(f);
  return bayer(x, y) < f - i ? colors[i + 1] : colors[i];
}

/** Smooth periodic low-frequency height curve (no high-frequency spikes!). */
function smoothWave(x: number, w: number, harmonics: ReadonlyArray<readonly [number, number, number]>): number {
  const a = (x / w) * Math.PI * 2;
  let sum = 0;
  for (const [freq, amp, phase] of harmonics) sum += Math.sin(a * freq + phase) * amp;
  return sum;
}

// ── 1. Bright Sunlit Sky ──────────────────────────────────────────────────

export function paintAurelheimSky(): Pixmap {
  const img = new Pixmap(AU_W, AU_H);
  const sunX = 720;
  const sunY = 54;

  for (let y = 0; y < AU_H; y++) {
    for (let x = 0; x < AU_W; x++) {
      const ty = Math.pow(Math.min(1, y / 238), 1.25);
      const ds = Math.hypot((x - sunX) * 0.85, (y - sunY) * 1.15);
      const glow = Math.max(0, 1 - ds / 280) * 0.28;
      img.put(x, y, ramp(SKY_RAMP, ty * 0.92 + glow, x, y));
    }
  }

  // Soft diagonal sunlit shafts
  for (let y = 0; y < 230; y++) {
    for (let x = 320; x < AU_W; x++) {
      const dx = x - sunX;
      const dy = y - sunY;
      const dist = Math.hypot(dx, dy);
      if (dist < 18 || dist > 390) continue;
      const ang = Math.atan2(dy, dx);
      if (ang < 0.08 || ang > Math.PI - 0.15) continue;
      const wave = Math.sin(ang * 8 + 0.4) * 0.5 + 0.5;
      const falloff = (1 - dist / 390) * (wave ** 3);
      if (falloff > 0.14 && bayer(x, y) < falloff * 0.42) {
        img.set(x, y, withAlpha(A.sun3, 44));
      }
    }
  }

  // Warm solar disc + dithered golden corona
  for (let y = Math.max(0, sunY - 76); y < Math.min(AU_H, sunY + 76); y++) {
    for (let x = Math.max(0, sunX - 76); x < Math.min(AU_H < 0 ? 0 : AU_W, sunX + 76); x++) {
      const d = Math.hypot(x - sunX, y - sunY);
      if (d <= 15) {
        img.put(x, y, d < 9 ? A.sun4 : d < 13 ? A.sun3 : A.sun2);
      } else if (d < 74) {
        const k = (1 - (d - 15) / 59) ** 2;
        if (bayer(x, y) < k * 0.65) {
          img.set(x, y, withAlpha(d < 34 ? A.sun3 : A.sun2, d < 34 ? 120 : 62));
        }
      }
    }
  }

  // High distant soft cumulus clouds along the horizon band
  const noise = valueNoise(401);
  for (let y = 26; y < 132; y++) {
    for (let x = 0; x < AU_W; x++) {
      const n = fbm(noise, x / 105, y / 18, 3);
      const band = Math.exp(-(((y - 78) / 36) ** 2));
      const d = n * band - 0.46;
      if (d <= 0) continue;
      if (bayer(x, y) < d * 2.2) {
        img.set(x, y, withAlpha(d > 0.13 ? A.cloud4 : A.cloud3, 130));
      }
    }
  }
  return img;
}

// ── Shared Ornate Royal Palace Painter ────────────────────────────────────

function paintPalaceStructure(img: Pixmap, cx: number, baseY: number, scale: number, detail = false): void {
  const S = (v: number) => Math.max(1, Math.round(v * scale));
  const Ss = (v: number) => Math.round(v * scale);

  const spire = (x: number, y: number, hw: number, h: number) => {
    for (let dy = 0; dy <= h; dy++) {
      const t = dy / Math.max(1, h);
      const w = Math.max(0, Math.round(t * hw));
      for (let xx = x - w; xx <= x + w; xx++) {
        const u = w === 0 ? 0 : (xx - x) / w;
        const c = u > 0.45 ? A.gold5 : u > 0 ? A.gold4 : u > -0.45 ? A.gold3 : A.gold1;
        img.put(xx, y - h + dy, c);
      }
      if (w > 1 && dy % S(5) === 0) img.hline(x - w, x + w, y - h + dy, A.gold2);
    }
    // Finial needle & tiny burgundy pennant
    img.vline(x, y - h - S(5), y - h, A.gold4);
    img.set(x, y - h - S(6), A.gold6);
    if (detail) {
      img.hline(x + 1, x + S(5), y - h - S(4), A.burg3);
      img.hline(x + 1, x + S(3), y - h - S(3), A.gold4);
    }
  };

  const dome = (x: number, y: number, rx: number, ry: number) => {
    for (let dy = 0; dy <= ry; dy++) {
      const k = Math.sqrt(Math.max(0, 1 - ((ry - dy) / Math.max(1, ry)) ** 2));
      const hw = Math.round(rx * k);
      for (let xx = x - hw; xx <= x + hw; xx++) {
        const u = hw === 0 ? 0 : (xx - x) / hw;
        const rib = detail && Math.abs(Math.round(u * 4) - u * 4) < 0.14;
        const c = rib ? A.gold2 : u > 0.35 ? A.gold5 : u > -0.15 ? A.gold4 : u > -0.55 ? A.gold3 : A.gold1;
        img.put(xx, y - ry + dy, c);
      }
    }
    img.hline(x - rx, x + rx, y, A.gold2);
    img.vline(x, y - ry - S(7), y - ry, A.gold4);
    img.disc(x, y - ry - S(4), Math.max(1, S(1.4)), A.gold5);
    img.set(x, y - ry - S(8), A.gold6);
  };

  const archedWindow = (wx: number, wy: number, w: number, h: number, lit = false) => {
    const r = w / 2;
    const mid = wx + r;
    for (let y = wy; y < wy + h; y++) {
      for (let x = wx; x < wx + w; x++) {
        if (y < wy + r && Math.hypot((x + 0.5 - mid) / r, (y + 0.5 - (wy + r)) / r) > 1) continue;
        img.put(x, y, lit ? (y < wy + h * 0.45 ? A.gold5 : A.sun2) : (x > mid ? A.sky2 : A.sky0));
      }
    }
    img.hline(wx - 1, wx + w, wy + h, A.gold3);
  };

  const tower = (x: number, topY: number, w: number, h: number, withBanner = false) => {
    // Ivory body with left shadow, right sunlit highlight, cornice bands
    img.rect(x, topY, w, h, A.ivory3);
    img.rect(x, topY, Math.max(1, Math.floor(w * 0.28)), h, A.ivory2);
    img.vline(x, topY, topY + h - 1, A.ivory1);
    img.rect(x + w - Math.max(1, Math.floor(w * 0.18)), topY, Math.max(1, Math.floor(w * 0.18)), h, A.ivory4);
    img.vline(x + w - 1, topY, topY + h - 1, A.ivory5);
    // Decorative gold & ivory cornices
    for (const bandY of [topY, topY + S(4), topY + Math.floor(h * 0.45)]) {
      img.hline(x - 1, x + w, bandY, A.gold3);
      img.hline(x - 1, x + w, bandY + 1, A.ivory5);
    }
    // Crenellated turret parapet
    for (let cx2 = x - 1; cx2 <= x + w - 1; cx2 += S(3)) img.rect(cx2, topY - S(2), S(2), S(2), A.ivory4);
    // Tall arched lancets
    const ww = Math.max(2, S(3));
    const wh = Math.max(4, S(7));
    const wx = x + Math.floor((w - ww) / 2);
    for (let wy = topY + S(8); wy < topY + h - S(10); wy += S(13)) {
      archedWindow(wx, wy, ww, wh, false);
    }
    if (withBanner && w >= S(12)) {
      const bw = Math.max(4, S(6));
      const bh = Math.max(10, S(16));
      const bx = x + Math.floor((w - bw) / 2);
      const by = topY + S(12);
      img.rect(bx, by, bw, bh, A.burg2);
      img.vline(bx + bw - 1, by, by + bh - 1, A.burg3);
      img.vline(bx, by, by + bh - 1, A.gold3);
      img.hline(bx - 1, bx + bw, by, A.gold4);
      img.rect(bx + Math.floor(bw / 2) - 1, by + Math.floor(bh * 0.32), 2, 3, A.gold5);
      // Swallowtail notch
      img.put(bx + Math.floor(bw / 2), by + bh - 1, A.ivory3);
    }
  };

  // Grand terraced ivory foundation & colonnade arches
  const wallW = Ss(196);
  const wallH = Ss(26);
  const wx0 = cx - Math.floor(wallW / 2);
  img.rect(wx0, baseY - wallH, wallW, wallH, A.ivory2);
  img.rect(wx0, baseY - wallH, wallW, S(4), A.ivory4);
  img.hline(wx0, wx0 + wallW - 1, baseY - wallH, A.ivory5);
  img.hline(wx0, wx0 + wallW - 1, baseY - wallH + S(2), A.gold3);
  for (let ax = wx0 + S(6); ax < wx0 + wallW - S(10); ax += S(13)) {
    archedWindow(ax, baseY - S(15), S(6), S(14), false);
    // Flanking pillar highlight
    img.vline(ax - 1, baseY - S(16), baseY - 1, A.ivory4);
  }
  // Creeping vines along terrace base
  if (detail) {
    for (let x = wx0; x < wx0 + wallW; x += S(5)) {
      if ((x * 7) % 11 < 4) img.rect(x, baseY - S(4), S(3), S(4), A.leaf3);
    }
  }

  // Far outer slender curtain towers
  const wingW = Ss(152);
  const wingH = Ss(36);
  const wingTop = baseY - wallH - wingH;
  img.rect(cx - Math.floor(wingW / 2), wingTop, wingW, wingH, A.ivory3);
  img.rect(cx - Math.floor(wingW / 2), wingTop, Ss(20), wingH, A.ivory2);
  // Sloped golden gallery roofs along wings
  for (let y = 0; y < S(6); y++) {
    img.hline(cx - Math.floor(wingW / 2) + y, cx + Math.floor(wingW / 2) - y, wingTop - y, y < S(2) ? A.gold3 : A.gold4);
  }
  // Wing arched windows
  for (const ox of [-52, -42, 36, 46]) {
    archedWindow(cx + Ss(ox), wingTop + S(10), S(4), S(11), false);
  }

  // Four tiered ivory & gold towers framing the central cathedral keep
  tower(cx - Ss(82), wingTop - Ss(18), Ss(13), wingH + Ss(18), false);
  spire(cx - Ss(76), wingTop - Ss(18), Ss(8), Ss(22));
  tower(cx + Ss(69), wingTop - Ss(18), Ss(13), wingH + Ss(18), false);
  spire(cx + Ss(75), wingTop - Ss(18), Ss(8), Ss(22));

  tower(cx - Ss(54), wingTop - Ss(38), Ss(19), wingH + Ss(38), true);
  spire(cx - Ss(45), wingTop - Ss(38), Ss(11), Ss(28));
  tower(cx + Ss(35), wingTop - Ss(38), Ss(19), wingH + Ss(38), true);
  spire(cx + Ss(44), wingTop - Ss(38), Ss(11), Ss(28));

  // Rear high twin spirelets peeking behind central nave
  tower(cx - Ss(24), wingTop - Ss(48), Ss(10), Ss(30), false);
  spire(cx - Ss(19), wingTop - Ss(48), Ss(6), Ss(20));
  tower(cx + Ss(14), wingTop - Ss(48), Ss(10), Ss(30), false);
  spire(cx + Ss(19), wingTop - Ss(48), Ss(6), Ss(20));

  // Central Great Ivory Keep + Gilded Gable + Radiant Golden Dome
  const naveW = Ss(48);
  const naveTop = wingTop - Ss(28);
  img.rect(cx - Math.floor(naveW / 2), naveTop, naveW, wingH + Ss(28), A.ivory4);
  img.rect(cx - Math.floor(naveW / 2), naveTop, S(7), wingH + Ss(28), A.ivory2);
  img.vline(cx + Math.floor(naveW / 2) - 1, naveTop, baseY - wallH, A.ivory5);
  // Decorative vertical pilasters
  img.vline(cx - Ss(14), naveTop + S(2), baseY - wallH, A.ivory2);
  img.vline(cx + Ss(14), naveTop + S(2), baseY - wallH, A.ivory5);
  img.hline(cx - Math.floor(naveW / 2) - 1, cx + Math.floor(naveW / 2), naveTop, A.gold4);
  // Great Golden Dome crowning the palace
  dome(cx, naveTop, Ss(20), Ss(18));
  // Pointed gilded cathedral pediment over the great sunlit window
  for (let dy = 0; dy < Ss(14); dy++) {
    const hw = Math.round(((dy + 1) / Math.max(1, Ss(14))) * Ss(22));
    img.hline(cx - hw, cx + hw, naveTop - Ss(2) + dy, dy < S(3) ? A.gold5 : A.ivory4);
    img.set(cx - hw, naveTop - Ss(2) + dy, A.gold3);
    img.set(cx + hw, naveTop - Ss(2) + dy, A.gold5);
  }
  // Great Radiant Sunburst Portal Window
  const winW = Ss(18);
  const winH = Ss(30);
  const winTop = naveTop + Ss(14);
  archedWindow(cx - Math.floor(winW / 2), winTop, winW, winH, true);
  // Intricate golden tracery mullions & rose sunburst inside portal
  img.vline(cx, winTop + S(2), winTop + winH - 1, A.gold2);
  img.vline(cx - S(4), winTop + S(8), winTop + winH - 1, A.gold3);
  img.vline(cx + S(4), winTop + S(8), winTop + winH - 1, A.gold3);
  img.hline(cx - Math.floor(winW / 2) + 1, cx + Math.floor(winW / 2) - 1, winTop + S(10), A.gold2);
  img.disc(cx, winTop + S(7), S(2.5), A.gold4);
  img.disc(cx, winTop + S(7), S(1.2), A.sun4);

  // Sweeping Grand Marble Staircase with golden railings
  const stairW = Ss(30);
  for (let sy = 0; sy < wallH; sy++) {
    const sw = Math.round(stairW * (0.68 + (sy / Math.max(1, wallH)) * 0.55));
    const sx0 = cx - Math.floor(sw / 2);
    const sx1 = cx + Math.floor(sw / 2);
    img.hline(sx0, sx1, baseY - wallH + sy, sy % S(3) === 0 ? A.ivory5 : A.ivory3);
    // Burgundy royal carpet runner up the stairs
    const cw = Math.max(2, Math.round(sw * 0.28));
    img.hline(cx - Math.floor(cw / 2), cx + Math.floor(cw / 2), baseY - wallH + sy, A.burg2);
    img.set(cx - Math.floor(cw / 2), baseY - wallH + sy, A.gold4);
    img.set(cx + Math.floor(cw / 2), baseY - wallH + sy, A.gold4);
    // Marble banisters
    img.set(sx0, baseY - wallH + sy, A.ivory1);
    img.set(sx0 + 1, baseY - wallH + sy, A.ivory5);
    img.set(sx1, baseY - wallH + sy, A.ivory2);
    img.set(sx1 - 1, baseY - wallH + sy, A.ivory5);
  }
}

// ── 2. Far Layer: Crisp Faceted Snow-Capped Alps, Cliffs & Distant Palace ──

function paintMountainRange(img: Pixmap, peaks: ReadonlyArray<readonly [number, number, number]>, baseLine: number): void {
  // Draw overlapping angular faceted mountain silhouettes with sunlit right faces & cool shadowed left faces!
  for (const [px, py, hw] of peaks) {
    const h = baseLine - py;
    for (let y = py; y < AU_H; y++) {
      const t = (y - py) / Math.max(1, h);
      const span = Math.round(hw * Math.min(1.5, t));
      // Slight organic ridge spine swaying gently from summit downward
      const ridgeX = px + Math.round(Math.sin(t * 5.2 + px * 0.05) * (hw * 0.09));
      const x0 = Math.max(0, px - span);
      const x1 = Math.min(AU_W - 1, px + span);
      for (let x = x0; x <= x1; x++) {
        const rightFace = x >= ridgeX;
        const distRidge = Math.abs(x - ridgeX) / Math.max(1, span);
        const snowLine = 0.28 + Math.sin(x * 0.14 + px) * 0.07 - (rightFace ? -0.06 : 0.04);
        let c: Color;
        if (t < snowLine) {
          c = rightFace ? (distRidge < 0.35 ? A.mtn5 : A.mtn4) : A.mtn3;
        } else if (t < snowLine + 0.1) {
          const u = (t - snowLine) / 0.1;
          c = bayer(x, y) < u ? (rightFace ? A.mtn2 : A.mtn1) : (rightFace ? A.mtn4 : A.mtn3);
        } else {
          // Subtle diagonal rock facet striations
          const facet = ((x + (rightFace ? -y : y)) & 15) < 4;
          c = rightFace ? (facet ? A.mtn3 : A.mtn2) : (facet ? A.mtn0 : A.mtn1);
        }
        // Soft sunlit valley mist at base
        if (y > 186 && bayer(x, y) < (y - 186) / 62) c = A.mtn3;
        img.put(x, y, c);
      }
    }
  }
}

export function paintAurelheimFar(): Pixmap {
  const img = new Pixmap(AU_W, AU_H);
  const rockNoise = valueNoise(421);

  // Back range of crisp faceted snow-capped alpine peaks (clean, iconic pixel-art triangles, zero static noise!)
  paintMountainRange(
    img,
    [
      [75, 108, 120],
      [215, 86, 138],
      [350, 104, 128],
      [485, 118, 118],
      [855, 96, 130],
      [940, 114, 110],
    ],
    224,
  );

  // Smooth emerald alpine foothills & grand rocky cliff plateau supporting the Royal Palace
  for (let x = 0; x < AU_W; x++) {
    const wave = smoothWave(x, AU_W, [[2, 10, 0.3], [5, 5, 1.4], [9, 2.2, 2.7]]);
    const plateau = Math.exp(-(((x - 676) / 118) ** 4)) * 34;
    const topY = Math.round(182 - plateau + wave);
    for (let y = topY; y < AU_H; y++) {
      const d = y - topY;
      // Organic rocky limestone bluff beneath the palace plateau (no diagonal stripes!)
      const isCliff = plateau > 14 && d > 5 && d < 46;
      if (isCliff) {
        const crag = fbm(rockNoise, x / 18, y / 12, 3);
        const c = crag > 0.62 ? A.ivory3 : crag > 0.48 ? A.ivory2 : crag > 0.34 ? A.ivory1 : A.ivory0;
        img.put(x, y, d < 8 && bayer(x, y) < 0.5 ? A.leaf3 : c);
      } else {
        const treeEdge = d < 3 + ((x * 5) % 3);
        const c = treeEdge ? A.leaf4 : d < 16 ? (bayer(x, y) < d / 16 ? A.leaf2 : A.leaf3) : d < 32 ? A.leaf1 : A.leaf0;
        img.put(x, y, c);
      }
    }
  }

  // Natural winding valley river/lake gleaming in the left valley (x = 220..420)
  for (let y = 190; y < 236; y++) {
    const t = (y - 190) / 46;
    const cx = 310 + Math.sin(t * 3.8) * 32 + t * 24;
    const hw = 18 + t * 44;
    for (let x = Math.round(cx - hw); x <= Math.round(cx + hw); x++) {
      if (x < 0 || x >= AU_W) continue;
      const bank = Math.abs(x - cx) > hw - 2;
      const glint = (x + y * 7) % 19 === 0;
      img.put(x, y, bank ? A.leaf4 : glint ? A.water5 : y < 206 ? A.water3 : A.water2);
    }
  }

  // Sparkling waterfalls cascading naturally down the rocky palace cliff plateau
  for (const [wx, wy, ww, wh] of [[580, 158, 7, 52], [760, 156, 11, 56]] as const) {
    for (let y = wy; y < wy + wh; y++) {
      for (let x = wx; x < wx + ww; x++) {
        const edge = x === wx || x === wx + ww - 1;
        const streak = (x + Math.floor(y / 3)) % 3 === 0;
        img.put(x, y, edge ? A.water2 : streak ? A.water5 : A.water4);
      }
    }
    for (let dx = -5; dx <= ww + 5; dx++) {
      for (let dy = -3; dy <= 4; dy++) {
        const d = Math.hypot(dx - ww / 2, dy * 1.4) / (ww * 0.9);
        if (d < 1 && bayer(wx + dx, wy + wh + dy) < (1 - d) * 0.85) img.set(wx + dx, wy + wh + dy, withAlpha(A.water5, 190));
      }
    }
  }

  // Grand Distant Royal Palace firmly anchored atop the cliff plateau at x = 676
  paintPalaceStructure(img, 676, 159, 0.72, false);

  return img;
}

// ── 3. Mid Layer: Smooth Rolling Emerald Hills, Terraced Wheat, Windmills & Aqueduct

function paintBgTree(img: Pixmap, cx: number, baseY: number, r: number, kind: 'oak' | 'cherry' | 'pine'): void {
  if (kind === 'pine') {
    img.rect(cx - 1, baseY - Math.round(r * 0.6), 3, Math.round(r * 0.6), A.wood0);
    for (let tier = 0; tier < 3; tier++) {
      const ty = baseY - Math.round(r * (0.5 + tier * 0.55));
      const th = Math.round(r * 0.9);
      const tw = Math.round(r * (0.75 - tier * 0.16));
      for (let dy = 0; dy <= th; dy++) {
        const hw = Math.round((dy / th) * tw);
        img.hline(cx - hw, cx + hw, ty - th + dy, A.leaf1);
        if (hw > 0) img.hline(cx, cx + hw, ty - th + dy, A.leaf2);
        if (hw > 1) img.set(cx + hw, ty - th + dy, A.leaf3);
      }
    }
    return;
  }
  img.rect(cx - 2, baseY - r, 4, r, A.wood1);
  img.vline(cx + 1, baseY - r, baseY - 1, A.wood2);
  const tones = kind === 'cherry' ? [A.blossom0, A.blossom1, A.blossom2, A.blossom3] : [A.leaf1, A.leaf2, A.leaf3, A.leaf4];
  const puffs = [
    [-r * 0.65, -r * 1.0, r * 0.65],
    [r * 0.65, -r * 0.95, r * 0.6],
    [0, -r * 1.4, r * 0.74],
    [0, -r * 0.85, r * 0.68],
  ];
  for (const [ox, oy, pr] of puffs) {
    const px = cx + ox;
    const py = baseY + oy;
    for (let y = Math.floor(py - pr); y <= Math.ceil(py + pr); y++) {
      for (let x = Math.floor(px - pr); x <= Math.ceil(px + pr); x++) {
        const d = Math.hypot((x - px) / pr, (y - py) / pr);
        if (d > 1) continue;
        const lit = ((x - px) / pr) * 0.4 - ((y - py) / pr) * 0.65 + 0.5;
        const s = lit + (bayer(x, y) - 0.5) * 0.18;
        img.put(x, y, s > 0.74 ? tones[3] : s > 0.48 ? tones[2] : s > 0.25 ? tones[1] : tones[0]);
      }
    }
  }
}

function paintWindmill(img: Pixmap, cx: number, baseY: number): void {
  for (let y = 0; y < 32; y++) {
    const hw = 4 + Math.floor((y / 32) * 4);
    img.hline(cx - hw, cx + hw, baseY - 32 + y, A.ivory3);
    img.set(cx - hw, baseY - 32 + y, A.ivory1);
    img.set(cx + hw, baseY - 32 + y, A.ivory5);
  }
  img.rect(cx - 2, baseY - 8, 4, 8, A.wood1); // tiny mill doorway
  for (let y = 0; y < 9; y++) {
    const hw = Math.round((y / 8) * 6);
    img.hline(cx - hw, cx + hw, baseY - 41 + y, A.roof1);
    if (hw > 0) img.hline(cx, cx + hw, baseY - 41 + y, A.roof2);
  }
  const hx = cx;
  const hy = baseY - 32;
  for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
    img.line(hx, hy, hx + dx * 15, hy + dy * 15, A.wood1);
    for (let k = 4; k < 15; k += 2) {
      img.line(hx + dx * k, hy + dy * k, hx + dx * k + dy * 4, hy + dy * k - dx * 4, A.ivory4);
    }
  }
  img.disc(hx, hy, 1.5, A.wood0);
}

export function paintAurelheimMid(): Pixmap {
  const img = new Pixmap(AU_W, AU_H);
  const rand = rng(439);
  void rand;

  // Back gentle rolling emerald hill line
  const backY = (x: number) => Math.round(196 + smoothWave(x, AU_W, [[2, 9, 0.7], [4, 4, 2.2]]));
  for (let x = 0; x < AU_W; x++) {
    const top = backY(x);
    for (let y = top; y < AU_H; y++) {
      const d = y - top;
      img.put(x, y, d < 2 ? A.leaf4 : d < 12 ? A.leaf3 : A.leaf2);
    }
  }

  // Sunlit ivory stone aqueduct spanning the green valley (x = 344..504)
  const aqTop = 180;
  img.rect(344, aqTop, 160, 5, A.ivory3);
  img.hline(344, 503, aqTop, A.ivory5);
  img.hline(344, 503, aqTop + 4, A.ivory1);
  for (let x = 344; x < 504; x += 20) {
    img.rect(x, aqTop + 5, 5, 42, A.ivory2);
    img.vline(x + 4, aqTop + 5, aqTop + 46, A.ivory4);
    for (let ax = 5; ax < 20; ax++) {
      const u = (ax - 12.5) / 7.5;
      const archH = Math.round((1 - Math.sqrt(Math.max(0, 1 - u * u))) * 6);
      img.rect(x + ax, aqTop + 5, 1, archH, A.ivory2);
      img.set(x + ax, aqTop + 5 + archH, A.ivory1);
    }
  }

  // Foreground rolling meadow hill with softly sculpted golden wheat terraces (curved boundaries, not vertical cuts!)
  const hillY = (x: number) => Math.round(212 + smoothWave(x, AU_W, [[3, 8, 1.1], [6, 3.2, 0.2]]));
  for (let x = 0; x < AU_W; x++) {
    const top = hillY(x);
    for (let y = top; y < AU_H; y++) {
      const d = y - top;
      const wheatL = Math.exp(-(((x - 148) / 86) ** 2)) * 22;
      const wheatR = Math.exp(-(((x - 825) / 76) ** 2)) * 22;
      const wheatDepth = Math.max(wheatL, wheatR);
      if (wheatDepth > 4 && d < wheatDepth) {
        const stripe = ((x * 2 + Math.floor(y * 0.5)) % 5 === 0);
        img.put(x, y, d < 3 ? A.wheat3 : stripe ? A.wheat2 : d < wheatDepth - 4 ? A.wheat1 : A.wheat0);
      } else {
        const c = d < 2 ? A.leaf5 : d < 9 ? (bayer(x, y) < 0.45 ? A.leaf4 : A.leaf3) : d < 22 ? A.leaf3 : A.leaf2;
        img.put(x, y, c);
      }
    }
  }

  // Charming wooden windmills beside the golden wheat terraces
  paintWindmill(img, 184, hillY(184) + 3);
  paintWindmill(img, 842, hillY(842) + 3);

  // Distant royal garden gazebo dome & sunlit town village
  const gzX = 540;
  const gzY = hillY(gzX) + 1;
  img.rect(gzX - 9, gzY - 14, 18, 14, A.ivory3);
  for (let px = gzX - 7; px <= gzX + 7; px += 4) img.rect(px, gzY - 12, 2, 12, A.sky3);
  for (let dy = 0; dy < 9; dy++) {
    const hw = Math.round(10 * Math.sqrt(Math.max(0, 1 - ((9 - dy) / 9) ** 2)));
    img.hline(gzX - hw, gzX + hw, gzY - 23 + dy, dy < 4 ? A.gold4 : A.gold3);
  }
  img.vline(gzX, gzY - 27, gzY - 23, A.gold5);

  // Distant picturesque sunlit Aurelheim cottages
  for (const [hx, hw, hh] of [
    [592, 18, 16], [612, 22, 22], [636, 16, 15], [654, 24, 20], [680, 18, 17],
  ] as const) {
    const gy = hillY(hx + Math.floor(hw / 2)) + 3;
    img.rect(hx, gy - hh, hw, hh, A.ivory3);
    img.rect(hx, gy - hh, 3, hh, A.ivory2);
    img.hline(hx, hx + hw - 1, gy - Math.floor(hh / 2), A.wood1); // timber beam
    const rh = Math.round(hw * 0.46);
    for (let dy = 0; dy < rh; dy++) {
      const rw = Math.round(((dy + 1) / rh) * (hw / 2 + 2));
      img.hline(hx + Math.floor(hw / 2) - rw, hx + Math.floor(hw / 2) + rw, gy - hh - rh + dy, A.roof2);
      img.hline(hx + Math.floor(hw / 2), hx + Math.floor(hw / 2) + rw, gy - hh - rh + dy, A.roof3);
    }
    img.rect(hx + 5, gy - hh + 4, 3, 4, A.wood1);
    img.rect(hx + hw - 8, gy - hh + 4, 3, 4, A.wood1);
  }

  // Woodland silhouettes: mixed pines, sunlit oaks & flowering cherry trees
  const trees: Array<[number, number, 'oak' | 'cherry' | 'pine']> = [
    [26, 12, 'pine'], [42, 11, 'oak'], [68, 9, 'cherry'],
    [252, 12, 'pine'], [270, 12, 'oak'], [298, 10, 'cherry'], [326, 13, 'oak'],
    [486, 10, 'cherry'], [512, 12, 'oak'], [568, 11, 'cherry'],
    [714, 13, 'pine'], [732, 12, 'oak'], [754, 10, 'cherry'],
    [914, 13, 'pine'], [934, 12, 'oak'],
  ];
  for (const [tx, tr, kind] of trees) {
    paintBgTree(img, tx, hillY(tx) + 4, tr, kind);
  }

  return img;
}

// ── 4. Close-Up Monumental Ornate Royal Palace (for Areas IV & V) ─────────

export function paintAurelheimPalace(): Pixmap {
  const img = new Pixmap(480, 224);
  paintPalaceStructure(img, 240, 218, 1.46, true);
  return img;
}
