/**
 * Living Light-Fantasy Renderer for Realm II — Aurelheim.
 * Smooth, restrained, naturally-paced outdoor animations (all viewport-culled,
 * individually phased so nothing moves in lockstep, and anchored cleanly at base):
 *   - Drifting pixel clouds across bright blue sky
 *   - Distant birds gliding across the valley
 *   - Layered parallax: sky, snow-capped peaks + distant Royal Palace, rolling hills/windmills,
 *     and close-up monumental Royal Palace looming progressively in Areas IV & V
 *   - Flowing rivers & waterfalls with gentle sunlit water reflections
 *   - Swaying grass/wildflowers, fluttering butterflies, sunlit golden pollen shafts
 *   - Light-magic boss attacks (Royal Judgment beams, Crown of Radiance orbs, Sacred Dominion runes, Sovereign slashes)
 *   - Floating brief knight barks & Cinematic Defeat dimming veil
 */
import type { Renderer } from '../engine/core.ts';
import type { AreaDef } from '../world/types.ts';
import type { AuBark, AuBarricade, AuBeam, AuProjectile, AuRuneZone, AuSlashArc, AurelheimImages, AuTimedGate } from './types.ts';

const T = 16;

/** 0 below `a`, 1 above `b`, a smooth S-curve between: eases scenery changes with no visible jump. */
function smoothstep(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

const CLOUDS: ReadonlyArray<{ x: number; y: number; speed: number; key: string }> = [
  { x: 40, y: 16, speed: 4.5, key: 'au.cloud-0.0' },
  { x: 185, y: 34, speed: 3.1, key: 'au.cloud-1.0' },
  { x: 340, y: 12, speed: 5.4, key: 'au.cloud-2.0' },
  { x: 520, y: 30, speed: 3.8, key: 'au.cloud-0.0' },
  { x: 690, y: 20, speed: 4.9, key: 'au.cloud-1.0' },
  { x: 840, y: 38, speed: 3.4, key: 'au.cloud-2.0' },
];

const BIRDS: ReadonlyArray<{ x: number; y: number; speed: number; phase: number }> = [
  { x: 90, y: 46, speed: 15, phase: 0 },
  { x: 102, y: 50, speed: 15, phase: 0.7 },
  { x: 410, y: 38, speed: 12, phase: 1.4 },
  { x: 620, y: 56, speed: 17, phase: 2.1 },
  { x: 632, y: 52, speed: 17, phase: 2.8 },
];

const BUTTERFLIES: ReadonlyArray<{ x: number; y: number; phase: number }> = [
  { x: 145, y: 168, phase: 0.2 },
  { x: 425, y: 164, phase: 1.9 },
  { x: 1010, y: 152, phase: 3.4 },
  { x: 1380, y: 166, phase: 5.1 },
  { x: 1620, y: 160, phase: 2.7 },
];

export function drawAurelheimBackdrop(
  r: Renderer,
  imgs: AurelheimImages,
  camX: number,
  camY: number,
  time: number,
  reduced: boolean,
): void {
  const { ctx, w, h } = r;
  ctx.fillStyle = '#437CA6';
  ctx.fillRect(0, 0, w, h);

  const groundY = 12 * T - camY;
  const top = groundY - 228;
  const layer = (img: HTMLImageElement, factor: number, alpha = 1, yOff = 0) => {
    const off = ((camX * factor) % img.width + img.width) % img.width;
    if (alpha !== 1) ctx.globalAlpha = alpha;
    for (let x = -off; x < w; x += img.width) ctx.drawImage(img, Math.round(x), Math.round(top + yOff));
    if (alpha !== 1) ctx.globalAlpha = 1;
  };

  // Bright sky + golden sun
  layer(imgs.sky, 0.03);

  // Drifting fluffy clouds across bright blue sky (restrained independent speeds)
  const driftT = reduced ? 0 : time;
  for (const cl of CLOUDS) {
    const span = 960;
    const x = (((cl.x + driftT * cl.speed - camX * 0.06) % span) + span) % span - 70;
    if (x < -80 || x > w + 20) continue;
    r.draw(cl.key, x, cl.y);
  }

  // Distant birds gliding peacefully across the sky
  for (const b of BIRDS) {
    const span = 820;
    const x = (((b.x + driftT * b.speed - camX * 0.08) % span) + span) % span - 20;
    if (x < -16 || x > w + 16) continue;
    const y = b.y + (reduced ? 0 : Math.sin(time * 2.2 + b.phase) * 2.5);
    const frame = reduced ? 0 : Math.floor(time * 4.5 + b.phase) % 2;
    r.draw(`au.bird.${frame}`, x, y);
  }

  // Far snow-capped mountains, waterfalls & distant kingdom valley.
  // Approaching the Sunlit Court the skyline eases further along so the far layer's distant
  // palace stays out of the duel. Eased over 520 px (it used to jump 240 px at camX 3820).
  const ease = smoothstep(3500, 4020, camX);
  const farCam = camX * 0.12 + 240 * ease;
  const farOff = ((farCam % imgs.far.width) + imgs.far.width) % imgs.far.width;
  for (let x = -farOff; x < w; x += imgs.far.width) ctx.drawImage(imgs.far, Math.round(x), Math.round(top));

  // Midground rolling hills, wheat fields, windmills, aqueduct & woodland.
  layer(imgs.mid, 0.28);

  // The Royal Palace: always solid, and nearer than the hills (parallax 0.5). It rises over the
  // parapet as you climb the Crown's Approach (its base hidden by the foreground masonry), then
  // slides away to the left as you step onto the Sunlit Court, leaving King Aldric against open
  // sky. It used to fade by alpha, which left hills and windmills showing through its walls.
  if (camX > 2300) {
    const rise = smoothstep(2300, 3300, camX);
    const px = Math.round(w * 0.56 - (camX - 3300) * 0.5 - imgs.palace.width / 2);
    const py = Math.round(groundY - imgs.palace.height + 28 + (1 - rise) * 76);
    if (px < w && px + imgs.palace.width > 0) ctx.drawImage(imgs.palace, px, py);
  }

  // Soft diagonal golden sunlight shafts gently illuminating the outdoor world
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const shaftAlpha = 0.045 + (reduced ? 0 : Math.sin(time * 0.7) * 0.012);
  ctx.fillStyle = `rgba(245, 221, 160, ${shaftAlpha.toFixed(3)})`;
  for (let i = 0; i < 4; i++) {
    const sx = ((i * 155 - camX * 0.14) % (w + 180) + (w + 180)) % (w + 180) - 90;
    ctx.beginPath();
    ctx.moveTo(sx, 0);
    ctx.lineTo(sx + 38, 0);
    ctx.lineTo(sx - 44, h);
    ctx.lineTo(sx - 82, h);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export function drawAurelheimDynamicTiles(
  r: Renderer,
  area: AreaDef,
  camX: number,
  camY: number,
  time: number,
  reduced: boolean,
  barricades: readonly AuBarricade[],
  timedGate: AuTimedGate | null,
  courtGates: Map<number, { closed: boolean; k: number }>,
): void {
  const { ctx, w } = r;
  const c0 = Math.max(0, Math.floor(camX / T) - 1);
  const c1 = Math.min(area.cols - 1, Math.ceil((camX + w) / T) + 1);
  const waterF = reduced ? 0 : Math.floor(time * 5.5) % 4;
  const fallF = reduced ? 0 : Math.floor(time * 8.5) % 4;

  for (let row = 0; row < area.rows; row++) {
    for (let col = c0; col <= c1; col++) {
      const ch = area.tiles[row][col];
      const x = col * T - camX;
      const y = row * T - camY;
      if (ch === 'W') {
        r.draw(`au.water-${waterF}`, x, y);
        // Gentle sunlit specular reflection dash on surface water
        if (row > 0 && area.tiles[row - 1][col] !== 'W') {
          const shimmer = Math.round(Math.sin(time * 2.2 + col * 1.3) * 2);
          ctx.fillStyle = 'rgba(255, 249, 232, 0.55)';
          ctx.fillRect(Math.round(x + 4 + shimmer), Math.round(y + 3), 5, 1);
        }
      } else if (ch === 'F') {
        r.draw(`au.waterfall-${fallF}`, x, y);
      } else if (ch === '#' && row > 0 && area.tiles[row - 1][col] === '.') {
        // Anchored, non-synchronized swaying grass & wildflowers along open grass surfaces!
        if ((col * 11 + row) % 3 !== 0) {
          const variant = (col * 5) % 3;
          const phase = reduced ? 0 : Math.sin(time * 2.1 + col * 0.9) > 0.25 ? 1 : 0;
          r.draw(`au.tuft-${variant}-${phase}`, x, y - 9);
        }
      }
    }
  }

  // Breakable royal barricades
  for (const b of barricades) {
    if (b.broken || b.col < c0 || b.col > c1) continue;
    const jitter = b.shake > 0 && !reduced ? Math.round(Math.sin(time * 75)) : 0;
    const state = Math.min(2, b.hits);
    for (let row = b.rows[0]; row <= b.rows[1]; row++) {
      r.draw(`au.barricade-${state}`, b.col * T - camX + jitter, row * T - camY);
    }
  }

  // Timed gilded gate & floor pressure plate (Area IV)
  if (timedGate) {
    if (timedGate.plateCol >= c0 - 1 && timedGate.plateCol <= c1 + 1) {
      const px = timedGate.plateCol * T + 8 - camX;
      const py = timedGate.plateRow * T - camY;
      r.drawFeet(`au.plate-${timedGate.pressed || timedGate.openTimer > 0 ? 1 : 0}`, px, py + 1);
      // Subtle golden glow indicator showing remaining open time
      if (timedGate.openTimer > 0) {
        r.glow('glow.sun', px, py - 4, 0.25 + Math.sin(time * 7) * 0.08);
      }
    }
    if (timedGate.gateCol >= c0 && timedGate.gateCol <= c1 && timedGate.k > 0.02) {
      const gx = timedGate.gateCol * T - camX;
      const topY = timedGate.rows[0] * T - camY;
      const totalH = (timedGate.rows[1] - timedGate.rows[0] + 1) * T;
      const shown = Math.round(totalH * timedGate.k);
      ctx.save();
      ctx.beginPath();
      ctx.rect(gx, topY, T, shown);
      ctx.clip();
      for (let yy = topY + shown - totalH; yy < topY + shown; yy += T) r.draw('au.gate', gx, yy);
      ctx.restore();
    }
  }

  // Sunlit Court luminous golden barrier pillars (only visible during King Aldric's confrontation)
  const a = area.arena;
  if (a) {
    for (const [col, g] of courtGates) {
      if (col < c0 || col > c1 || g.k <= 0.02) continue;
      const gx = col * T - camX;
      const topY = a.rows[0] * T - camY;
      const totalH = (a.rows[1] - a.rows[0] + 1) * T;
      const shown = Math.round(totalH * g.k);
      ctx.save();
      ctx.globalAlpha = Math.min(0.82, g.k * 0.82);
      ctx.fillStyle = '#F5DDA0';
      ctx.fillRect(Math.round(gx + 5), Math.round(topY + totalH - shown), 6, shown);
      ctx.fillStyle = '#FFF9E8';
      ctx.fillRect(Math.round(gx + 7), Math.round(topY + totalH - shown), 2, shown);
      ctx.restore();
    }
  }
}

export function drawAurelheimAmbientLife(r: Renderer, camX: number, camY: number, time: number, reduced: boolean): void {
  // Occasional gentle fluttering butterflies in the Crossing & Royal Gardens (Areas I & II)
  for (const bf of BUTTERFLIES) {
    const bx = bf.x + (reduced ? 0 : Math.sin(time * 0.9 + bf.phase) * 18);
    if (bx < camX - 20 || bx > camX + r.w + 20) continue;
    const by = bf.y + (reduced ? 0 : Math.sin(time * 2.4 + bf.phase * 2) * 5);
    const frame = reduced ? 0 : Math.floor(time * 8 + bf.phase * 3) % 2;
    r.drawFeet(`au.butterfly.${frame}`, bx - camX, by - camY, Math.cos(time * 0.9 + bf.phase) < 0);
  }
}

export function drawAurelheimCombatFx(
  r: Renderer,
  camX: number,
  camY: number,
  time: number,
  projectiles: readonly AuProjectile[],
  beams: readonly AuBeam[],
  runes: readonly AuRuneZone[],
  slashes: readonly AuSlashArc[],
  barks: readonly AuBark[],
): void {
  const { ctx, w } = r;

  // Sacred Dominion glowing floor rune zones & vertical light needle eruptions
  for (const z of runes) {
    if (z.done || z.x < camX - 40 || z.x > camX + w + 40) continue;
    const sx = z.x - camX;
    const sy = z.y - camY;
    const active = z.t >= z.delay;
    const f = active ? 2 : z.t > z.delay * 0.65 ? 1 : 0;
    r.drawFeet(`fx.rune.${f}`, sx, sy + 2);
    if (!active) {
      // Clear warning shimmer before eruption
      const warnAlpha = 0.25 + (z.t / z.delay) * 0.45;
      ctx.fillStyle = z.crimson ? `rgba(212, 50, 72, ${warnAlpha.toFixed(2)})` : `rgba(245, 221, 160, ${warnAlpha.toFixed(2)})`;
      ctx.fillRect(Math.round(sx - 1), Math.round(sy - 36 * (z.t / z.delay)), 2, Math.round(36 * (z.t / z.delay)));
    } else {
      // Erupting golden/crimson light spire with luminous tapered tip
      const k = 1 - (z.t - z.delay) / z.activeDur;
      const beamH = Math.round(54 * Math.min(1, k * 2));
      const key = z.crimson ? 'fx.cbeam.1' : 'fx.beam.1';
      ctx.save();
      ctx.beginPath();
      ctx.rect(Math.round(sx - 12), Math.round(sy - beamH), 24, beamH);
      ctx.clip();
      for (let yy = sy - beamH; yy < sy; yy += 32) r.draw(key, sx - 12, yy);
      ctx.restore();
      r.glow(z.crimson ? 'glow.crimson' : 'glow.sun', sx, sy - beamH, 0.55);
      r.glow('glow.sun', sx, sy - 6, 0.45);
    }
  }

  // Royal Judgment descending golden/crimson pillars
  for (const b of beams) {
    if (b.done || b.x < camX - 40 || b.x > camX + w + 40) continue;
    const sx = b.x - camX;
    const sy = b.y - camY;
    if (b.t < b.delay) {
      // Telegraphed vertical sighting ray & ground seal
      const frac = b.t / b.delay;
      r.drawFeet(`fx.rune.${frac > 0.65 ? 1 : 0}`, sx, sy + 2);
      ctx.fillStyle = b.crimson ? `rgba(212, 50, 72, ${(0.22 + frac * 0.5).toFixed(2)})` : `rgba(255, 245, 212, ${(0.25 + frac * 0.5).toFixed(2)})`;
      ctx.fillRect(Math.round(sx - 1), 0, 2, Math.round(sy));
      if (frac > 0.65) {
        ctx.fillStyle = 'rgba(255, 249, 232, 0.45)';
        ctx.fillRect(Math.round(sx - 5), 0, 10, Math.round(sy));
      }
    } else {
      const f = Math.floor((b.t - b.delay) * 18) % 3;
      const key = `${b.crimson ? 'fx.cbeam' : 'fx.beam'}.${f}`;
      for (let yy = 0; yy < sy; yy += 32) r.draw(key, sx - 12, yy);
      r.glow(b.crimson ? 'glow.crimson' : 'glow.sun', sx, sy - 8, 0.65);
    }
  }

  // Sovereign / Champion golden sword slash arcs
  for (const s of slashes) {
    const f = Math.min(2, Math.floor(s.t * 15));
    const key = `${s.crimson ? 'fx.cslash' : 'fx.gslash'}.${f}`;
    r.drawFeet(key, s.x - camX, s.y - camY + 18, s.dir < 0);
  }

  // Dawn Arrows & Crown of Radiance Orbs
  for (const p of projectiles) {
    if (p.gone || p.x < camX - 24 || p.x > camX + w + 24) continue;
    const sx = p.x - camX;
    const sy = p.y - camY;
    if (p.kind === 'arrow') {
      const f = Math.floor(time * 14) % 2;
      r.drawFeet(`fx.arrow.${f}`, sx, sy + 3, p.vx < 0);
    } else {
      const f = Math.floor(time * 12 + p.x) % 3;
      r.drawFeet(`${p.crimson ? 'fx.corb' : 'fx.orb'}.${f}`, sx, sy + 6);
      r.glow(p.crimson ? 'glow.crimson' : 'glow.sun', sx, sy, 0.38);
    }
  }

  // Subtle floating knight whispers clamped cleanly inside the viewport with crisp pill backing
  if (barks.length) {
    ctx.save();
    ctx.font = 'bold 7px monospace';
    ctx.textAlign = 'center';
    for (const bk of barks) {
      if (bk.x < camX - 80 || bk.x > camX + w + 80) continue;
      const alpha = Math.min(1, bk.t * 4) * Math.min(1, (bk.maxT - bk.t) * 2.5);
      if (alpha <= 0.02) continue;
      const tw = Math.ceil(ctx.measureText(bk.text).width);
      const pad = 4;
      const bx = Math.round(Math.max(tw / 2 + pad + 4, Math.min(w - tw / 2 - pad - 4, bk.x - camX)));
      const by = Math.round(Math.max(36, bk.y - camY - bk.t * 5));
      ctx.globalAlpha = alpha * 0.78;
      ctx.fillStyle = '#1C1A24';
      ctx.fillRect(Math.round(bx - tw / 2 - pad), by - 7, tw + pad * 2, 10);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#FFF9E8';
      ctx.fillText(bk.text, bx, by);
    }
    ctx.restore();
  }
}
